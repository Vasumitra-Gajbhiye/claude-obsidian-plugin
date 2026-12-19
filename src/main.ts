import { Notice, Platform, Plugin, TAbstractFile } from "obsidian";
import { isInside, looksSecret } from "./core/privacy";
import type { ToastRow } from "./desktop/pages";
import type { PageAction } from "./desktop/windows";
import { Filer, type DesktopTools, type Question } from "./filer";
import { DEFAULT_SETTINGS, type LogEntry, type PluginData } from "./settings";
import { CaptureModal } from "./ui/capture-modal";
import { NotePicker } from "./ui/note-picker";
import { QuestionsModal } from "./ui/questions-modal";
import { SettingsTab } from "./ui/settings-tab";

const CHECK_EVERY_MS = 60_000;
const noteName = (path: string) => path.replace(/\.md$/, "").split("/").pop()!;

export default class QuickCapturePlugin extends Plugin {
  data!: PluginData;
  isDesktop = Platform.isDesktopApp && Platform.isMacOS && !Platform.isMobile;
  private filer!: Filer;
  private windows: typeof import("./desktop/windows") | null = null;
  private box: import("./desktop/windows").CaptureBox | null = null;
  private toast: import("./desktop/windows").Toast | null = null;
  private status: HTMLElement | null = null;
  /** What the buttons on the current message refer to. */
  private entries = new Map<string, LogEntry>();
  private asked = new Map<string, Question>();

  async onload() {
    const saved = (await this.loadData()) as Partial<PluginData> | null;
    this.data = { settings: { ...DEFAULT_SETTINGS, ...saved?.settings }, log: saved?.log ?? [] };

    this.filer = new Filer(this.app, this.data, () => this.saveSettings(), {
      done: (entries, questions) => this.showResult(entries, questions),
      problem: (message) => this.showProblem(message),
    }, this.isDesktop ? desktopTools() : null);

    this.addRibbonIcon("inbox", "Quick capture", () => this.openCapture());
    this.addCommand({ id: "capture", name: "Capture", callback: () => this.openCapture() });
    this.addSettingTab(new SettingsTab(this.app, this));
    if (!this.isDesktop) return;

    this.addCommand({ id: "answer", name: "Answer waiting captures", callback: () => this.openQuestions() });
    this.status = this.addStatusBarItem();
    this.status.addClass("mod-clickable");
    this.registerDomEvent(this.status, "click", () => this.openQuestions());

    this.windows = require("./desktop/windows") as typeof import("./desktop/windows");
    this.box = new this.windows.CaptureBox((a) => void this.onBox(a));
    this.toast = new this.windows.Toast((a) => void this.onToast(a));
    const { hotkey } = this.data.settings;
    if (!this.windows.registerHotkey(hotkey, () => void this.box?.toggle())) {
      new Notice(`${hotkey} is already in use. Choose another hotkey in Quick Capture Filing settings.`);
    }
    // Reloading the window skips onunload, which would leave the hotkey pointing at nothing.
    this.registerDomEvent(window, "beforeunload", () => this.closeWindows());
    this.register(() => this.closeWindows());

    this.app.workspace.onLayoutReady(() => {
      // It fails only if the plugin is turned off while the window is still loading.
      this.box?.prepare().catch(() => {});
      const check = (f: TAbstractFile) => {
        if (isInside(f.path, [this.data.settings.capturesFolder])) this.check();
      };
      this.registerEvent(this.app.vault.on("create", check));
      this.registerEvent(this.app.vault.on("modify", check));
      this.registerInterval(window.setInterval(() => this.check(), CHECK_EVERY_MS));
      this.check();
    });
  }

  async saveSettings(): Promise<void> {
    // Only the Mac writes this file, so the two devices can't create iCloud conflicts.
    if (this.isDesktop) await this.saveData(this.data);
  }

  async changeHotkey(key: string): Promise<boolean> {
    const old = this.data.settings.hotkey;
    if (key === old) return true;
    if (!this.windows?.registerHotkey(key, () => void this.box?.toggle())) return false;
    this.windows.unregisterHotkey(old);
    this.data.settings.hotkey = key;
    await this.saveSettings();
    return true;
  }

  async undoEntry(entry: LogEntry): Promise<void> {
    const problem = await this.filer.undo(entry);
    new Notice(problem ?? `Removed from ${noteName(entry.path)}.`);
  }

  moveEntry(entry: LogEntry, after?: () => void): void {
    this.pickNote(async (path) => {
      const moved = await this.filer.move(entry, path);
      new Notice(`Moved to ${noteName(moved.path)}.`);
      after?.();
    });
  }

  private openCapture(): void {
    if (this.box) void this.box.toggle();
    else new CaptureModal(this.app, async (text) => void (await this.filer.capture(text, "phone"))).open();
  }

  private openQuestions(): void {
    new QuestionsModal(
      this.app,
      this.filer,
      async (q, path) => void (await this.filer.answer(q, path)),
      () => void this.updateStatus(),
    ).open();
  }

  private check(): void {
    void this.filer.fileWaiting().then(() => this.updateStatus());
  }

  private async updateStatus(): Promise<void> {
    const count = (await this.filer.questions()).length;
    this.status?.setText(count === 0 ? "" : count === 1 ? "1 capture needs you" : `${count} captures need you`);
  }

  private async onBox(action: PageAction): Promise<void> {
    const text = action.text ?? "";
    if (action.type === "pick") {
      this.pickNote(async (path) => {
        const entry = await this.filer.fileDirectly(text, path);
        await this.box?.done();
        this.showResult([entry], []);
      });
      return;
    }
    if (action.type !== "save") return;
    if (looksSecret(text) && !action.force) {
      await this.box?.warn("This looks like a password or key, so it hasn't been saved or sent.", true);
      return;
    }
    try {
      await this.filer.capture(text, "mac", action.force);
      await this.box?.done();
    } catch (e) {
      console.error("Quick Capture Filing:", e);
      await this.box?.warn("Couldn't save that. Your text is still here, so try again.", false);
    }
  }

  private async onToast(action: PageAction): Promise<void> {
    const id = action.id ?? "";
    const entry = this.entries.get(id);
    const question = this.asked.get(id);
    this.toast?.hide();
    if (entry && action.type === "undo") {
      const problem = await this.filer.undo(entry);
      this.showProblem(problem ?? `Removed from ${noteName(entry.path)}`);
    } else if (entry && action.type === "move") {
      this.moveEntry(entry);
    } else if (question && action.type === "accept" && question.suggested) {
      this.showResult([await this.filer.answer(question, question.suggested)], []);
    } else if (question && action.type === "choose") {
      this.pickNote(async (path) => this.showResult([await this.filer.answer(question, path)], []));
    }
    await this.updateStatus();
  }

  /** The picker lives in Obsidian, so bring Obsidian forward first. */
  private pickNote(onPick: (path: string) => Promise<void>): void {
    window.focus();
    new NotePicker(this.app, (path) => {
      onPick(path).catch((e) => {
        console.error("Quick Capture Filing:", e);
        new Notice("Couldn't write to that note.");
      });
    }).open();
  }

  private showResult(entries: LogEntry[], questions: Question[]): void {
    this.entries = new Map(entries.map((e) => [e.id, e]));
    this.asked = new Map(questions.map((q) => [q.file.path, q]));
    const rows = [...questions.map((q) => this.questionRow(q)), ...entries.map(filedRow)].slice(0, 5);
    if (rows.length > 0) void this.toast?.show({ sticky: questions.length > 0, rows });
  }

  private questionRow(q: Question): ToastRow {
    const id = q.file.path;
    const choose = { label: "Choose", type: "choose", id };
    const text = q.status === "private" ? (q.reason ?? "") : firstLine(q.text);
    if (!q.suggested) return { title: "Where should this go?", detail: text, buttons: [choose] };
    const exists = this.app.vault.getFileByPath(q.suggested);
    return {
      title: `${exists ? "Add to" : "Create"} ${exists ? noteName(q.suggested) : q.suggested.replace(/\.md$/, "")}?`,
      detail: text,
      buttons: [{ label: exists ? "Add" : "Create", type: "accept", id }, choose],
    };
  }

  private showProblem(message: string): void {
    void this.toast?.show({ sticky: false, rows: [{ title: message, detail: "", buttons: [] }] });
  }

  private closeWindows(): void {
    this.windows?.unregisterHotkey(this.data.settings.hotkey);
    this.box?.destroy();
    this.toast?.destroy();
    this.box = this.toast = null;
  }
}

/** One line for a message: a list reads as "charger, laptop" instead of its raw checkboxes. */
function firstLine(text: string): string {
  const lines = text.split("\n").map((l) => l.replace(/^\s*[-+*] (?:\[[ xX]\] )?/, "").trim());
  return /^\s*[-+*] /.test(text) ? lines.filter(Boolean).join(", ") : lines[0]!;
}

function filedRow(e: LogEntry): ToastRow {
  const undo = { label: "Undo", type: "undo", id: e.id };
  return {
    title: `${e.kind === "create" ? "Created" : "Added to"} ${noteName(e.path)}`,
    detail: looksSecret(e.text) ? "Hidden" : firstLine(e.text),
    buttons: e.kind === "todo" ? [undo] : [undo, { label: "Move", type: "move", id: e.id }],
  };
}

function desktopTools(): DesktopTools {
  const { askModel } = require("./desktop/model") as typeof import("./desktop/model");
  const reminders = require("./desktop/reminders") as typeof import("./desktop/reminders");
  return { askModel, ...reminders };
}
