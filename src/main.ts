import { Notice, Platform, Plugin, TAbstractFile } from "obsidian";
import { pageFields } from "./core/capture-file";
import { noteName } from "./core/message";
import { cleanLink, keepSafe, pageFrom, type PageInfo } from "./core/page";
import { isInside, looksSecret } from "./core/privacy";
import type { PageAction } from "./desktop/windows";
import { hintWords } from "./core/voice";
import { Filer, type DesktopTools } from "./filer";
import { CornerMessage, type Shown } from "./message";
import { DEFAULT_SETTINGS, type LogEntry, type PluginData } from "./settings";
import { CaptureModal } from "./ui/capture-modal";
import { NotePicker } from "./ui/note-picker";
import { QuestionsModal } from "./ui/questions-modal";
import { SettingsTab } from "./ui/settings-tab";

const CHECK_EVERY_MS = 60_000;
/** A page that takes longer than this to read would turn up after the words are typed. */
const PAGE_MS = 3000;

export default class QuickCapturePlugin extends Plugin {
  data!: PluginData;
  isDesktop = Platform.isDesktopApp && Platform.isMacOS && !Platform.isMobile;
  private filer!: Filer;
  private windows: typeof import("./desktop/windows") | null = null;
  private box: import("./desktop/windows").CaptureBox | null = null;
  private toast: import("./desktop/windows").Toast | null = null;
  voice: import("./desktop/voice").Voice | null = null;
  private hints: string[] | null = null;
  private message: CornerMessage | null = null;
  /** The capture being corrected in the box. */
  private editing: Shown | null = null;
  private status: HTMLElement | null = null;
  /** Goes up whenever what is being read is no longer wanted, so a slow answer can't land in a later opening. */
  private looks = 0;
  /** The page the open box was offered. */
  private offered: PageInfo | null = null;

  async onload() {
    const saved = (await this.loadData()) as Partial<PluginData> | null;
    this.data = { settings: { ...DEFAULT_SETTINGS, ...saved?.settings }, log: saved?.log ?? [] };

    this.filer = new Filer(this.app, this.data, () => this.saveSettings(), {
      done: (items, capture, file) => this.message?.done(file, capture, items),
      problem: (message, file) => this.message?.problem(message, file),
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
    this.toast = new this.windows.Toast((a) => void this.message?.onAction(a));
    this.message = new CornerMessage(this.toast, this.filer, {
      pickNote: (onPick) => this.pickNote(onPick),
      edit: (capture) => {
        this.editing = capture;
        this.lookAway();
        void this.box?.put(capture.text, true, capture.page);
      },
      retry: () => void this.voice?.retry(),
      changed: () => void this.updateStatus(),
    });
    const { Voice } = require("./desktop/voice") as typeof import("./desktop/voice");
    this.voice = new Voice(this.box, {
      listening: () => this.lookAway(),
      writing: (on) => this.message?.writing(on),
      heard: (text, at) => this.onHeard(text, at),
      problem: (message, canRetry) => this.message?.problem(message, "", canRetry),
    }, {
      microphone: () => this.data.settings.microphone,
      idleMinutes: () => this.data.settings.idleMinutes,
      hints: () => this.spellingHints(),
    });
    const { hotkey } = this.data.settings;
    if (!this.windows.registerHotkey(hotkey, () => this.onHotkey())) {
      new Notice(`${hotkey} is already in use. Choose another hotkey in Quick Capture Filing settings.`);
    }
    // Reloading the window skips onunload, which would leave the hotkey pointing at nothing.
    this.registerDomEvent(window, "beforeunload", () => this.closeWindows());
    this.register(() => this.closeWindows());

    this.app.workspace.onLayoutReady(() => {
      // It fails only if the plugin is turned off while the window is still loading.
      this.box?.prepare().catch(() => {});
      this.toast?.prepare().catch(() => {});
      const check = (f: TAbstractFile) => {
        if (isInside(f.path, [this.data.settings.capturesFolder])) this.check();
      };
      this.registerEvent(this.app.vault.on("create", check));
      this.registerEvent(this.app.vault.on("modify", check));
      this.registerInterval(window.setInterval(() => this.check(), CHECK_EVERY_MS));
      this.check();
      // Anything left from last time, such as after a crash.
      if (this.data.settings.voice) void this.voice?.retry();
    });
  }

  async saveSettings(): Promise<void> {
    // Only the Mac writes this file, so the two devices can't create iCloud conflicts.
    if (this.isDesktop) await this.saveData(this.data);
  }

  async changeHotkey(key: string): Promise<boolean> {
    const old = this.data.settings.hotkey;
    if (key === old) return true;
    if (!this.windows?.registerHotkey(key, () => this.onHotkey())) return false;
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
      new Notice(typeof moved === "string" ? moved : `Moved to ${noteName(moved.path)}.`);
      after?.();
    });
  }

  /** A tap opens the box. Holding on turns it into the listening bar. */
  private onHotkey(): void {
    // Pressed again without letting go of Option. The bar must stay while the microphone is on.
    if (this.voice?.isListening()) return;
    const opening = !this.box?.isVisible();
    if (!opening) this.voice?.cancel();
    void this.toggleBox();
    // Letting go is noticed by Option, Command, Control or Shift coming up.
    const canHold = /alt|option|command|cmd|control|ctrl|shift|super|meta/i.test(this.data.settings.hotkey);
    if (opening && canHold && this.data.settings.voice) this.voice?.press();
  }

  private async toggleBox(): Promise<void> {
    this.lookAway();
    await this.box?.toggle();
    // Only now, so the box opens as fast as it would without this.
    await this.lookAtPage();
  }

  /** Offers the page in front, if there is one that may be read. The box decides nothing until Enter. */
  private async lookAtPage(): Promise<void> {
    const { readPages, blockedApps, blockedSites, pageReader } = this.data.settings;
    const wanted = () => !!this.box?.isVisible() && !this.voice?.isListening() && !this.editing;
    if (!readPages || !wanted()) return;
    const look = this.looks;
    const started = Date.now();
    const { readPage } = require("./desktop/context") as typeof import("./desktop/context");
    const page = pageFrom(await readPage(blockedApps, pageReader), blockedSites);
    if (!page || look !== this.looks || !wanted() || Date.now() - started > PAGE_MS) return;
    this.offered = page;
    await this.box?.offer(page);
  }

  private lookAway(): void {
    this.looks++;
    this.offered = null;
  }

  /** A link pasted on its own gets its page's title, shown in the box like any other page. */
  private async nameLink(typed: string): Promise<void> {
    const link = cleanLink(typed);
    const { fetchTitles, blockedSites } = this.data.settings;
    const { mayFetch } = require("./desktop/page-title") as typeof import("./desktop/page-title");
    if (!link || !mayFetch(typed, blockedSites)) return;
    const look = this.looks;
    // The page in front already has a title, so there is no need to ask its site.
    const known = this.offered?.link === link ? this.offered.title : "";
    const title = known || (fetchTitles ? await this.titleOf(link) : "");
    const page = keepSafe({ title, link, quote: "" });
    if (page?.title && look === this.looks) await this.box?.titled(typed, page);
  }

  /** On its own so the checks can stand in for the internet. */
  private titleOf(link: string): Promise<string> {
    const { fetchTitle } = require("./desktop/page-title") as typeof import("./desktop/page-title");
    return fetchTitle(link, this.data.settings.blockedSites);
  }

  /** Saves what was said. A possible secret goes back to the box instead, unsaved and unsent. */
  private async onHeard(text: string, at: Date): Promise<void> {
    if (looksSecret(text)) {
      await this.box?.put(text, false);
      await this.box?.warn("This looks like a password or key, so it hasn't been saved or sent.", true);
      return;
    }
    const file = await this.filer.capture(text, "mac", { voice: true, at });
    this.message?.finding(file.path, text, true);
  }

  /** Worked out once, since reading the dictionary takes a moment. */
  private spellingHints(): string[] {
    if (!this.hints) {
      const { dictionary } = require("./desktop/voice") as typeof import("./desktop/voice");
      const words = dictionary();
      this.hints = words.size === 0 ? [] : hintWords(this.filer.notes().map((f) => f.basename), words);
    }
    return this.hints;
  }

  private openCapture(): void {
    if (this.box) void this.toggleBox();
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
    const page = keepSafe(action.page);
    let text = action.text ?? "";
    // The same link isn't written twice.
    if (page?.link && cleanLink(text) === page.link) text = "";
    if (action.type === "release") return this.voice?.release();
    if (action.type === "link") return this.nameLink(text.trim());
    this.lookAway();
    if (action.type === "close") {
      this.editing = null;
      return this.voice?.cancel();
    }
    if (action.type === "pick") {
      const replaced = this.editing;
      this.pickNote(async (path) => {
        if (replaced) await this.takeBack(replaced);
        this.editing = null;
        const entry = await this.filer.fileDirectly(text, path, page);
        await this.box?.done();
        this.message?.done(entry.id, { text, ...pageFields(page) }, [{ entry, places: [] }], replaced);
      });
      return;
    }
    if (action.type !== "save" || (!text.trim() && !page)) return;
    if (looksSecret(text) && !action.force) {
      await this.box?.warn("This looks like a password or key, so it hasn't been saved or sent.", true);
      return;
    }
    try {
      const replaced = this.editing;
      if (replaced) await this.takeBack(replaced);
      this.editing = null;
      const voice = !!replaced?.voice;
      const file = await this.filer.capture(text, "mac", { notSecret: action.force, voice, page });
      this.message?.finding(file.path, text.trim(), voice, replaced, page);
      await this.box?.done();
    } catch (e) {
      console.error("Quick Capture Filing:", e);
      await this.box?.warn("Couldn't save that. Your text is still here, so try again.", false);
    }
  }

  /** Undoes everything a capture led to, so a corrected version can be filed instead. */
  private async takeBack({ items }: Shown): Promise<void> {
    const questions = items.filter((i) => !i.entry).flatMap((i) => i.question ?? []);
    await this.filer.undoCapture(items.flatMap((i) => i.entry ?? []), questions);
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

  private closeWindows(): void {
    this.windows?.unregisterHotkey(this.data.settings.hotkey);
    this.voice?.destroy();
    this.box?.destroy();
    this.toast?.destroy();
    this.box = this.toast = this.voice = this.message = null;
  }
}

function desktopTools(): DesktopTools {
  const { askModel } = require("./desktop/model") as typeof import("./desktop/model");
  const reminders = require("./desktop/reminders") as typeof import("./desktop/reminders");
  return { askModel, ...reminders };
}
