import { App, normalizePath, TFile } from "obsidian";
import { captureName, pageFields, pageOf, readCapture, writeCapture, type Capture } from "./core/capture-file";
import { checkItems, cleanPath, type Rules } from "./core/check";
import { cleanLink, keepSafe, pageName, type PageInfo } from "./core/page";
import { isInside, looksSecret } from "./core/privacy";
import { buildMessage, localDate, localIso } from "./core/prompt";
import type { NewText, Place, VaultIndex } from "./core/types";
import { addTo, appendix, newNote, removeAdded, todoLine, withDue, withoutBox, withPage } from "./core/write";
import type { LogEntry, PluginData, Settings } from "./settings";

export interface Question extends Capture {
  file: TFile;
}

/** What became of one thing in a capture. */
export interface Outcome {
  entry?: LogEntry;
  question?: Question;
  places: Place[];
}

export interface FilerEvents {
  /** One capture was dealt with: what was filed, what still needs an answer, and where else each could go. */
  done(items: Outcome[], capture: Capture, file: string): void;
  /** `file` is the capture it is about, if any. */
  problem(message: string, file?: string): void;
}

/** The parts that only exist on a computer, passed in so this file also loads on a phone. */
export interface DesktopTools {
  askModel(message: string, voice: boolean, hasPage: boolean, model: string, binary: string): Promise<unknown>;
  addReminder(name: string, due: string, notes?: string): Promise<string>;
  removeReminder(id: string): Promise<void>;
}

export interface CaptureOptions {
  notSecret?: boolean;
  voice?: boolean;
  /** When it was said or typed, if that wasn't just now. */
  at?: Date;
  /** The page that was showing in the box. */
  page?: PageInfo | null;
}

const flags = (o: CaptureOptions) => ({ notSecret: o.notSecret ? "yes" : undefined, voice: o.voice ? "yes" : undefined });

const RETRY_MINUTES = [1, 5, 15, 60];
const LOG_LIMIT = 300;
const EDITED = "That text has been edited since, so it was left alone.";

export class Filer {
  private running: Promise<void> | null = null;
  private again = false;
  private failures = new Map<string, { count: number; retryAt: number }>();

  constructor(
    private app: App,
    private data: PluginData,
    private save: () => Promise<void>,
    private events: FilerEvents,
    private tools: DesktopTools | null,
  ) {}

  private get settings(): Settings {
    return this.data.settings;
  }

  /** Saves what was typed straight away. Filing happens afterwards, so nothing is lost if it fails. */
  async capture(text: string, device: string, options: CaptureOptions = {}): Promise<TFile> {
    const now = options.at ?? new Date();
    await this.ensureFolder(this.settings.capturesFolder);
    const path = normalizePath(`${this.settings.capturesFolder}/${captureName(now)}`);
    const capture = { text: text.trim(), captured: localIso(now), device, ...flags(options), ...pageFields(keepSafe(options.page)) };
    return this.app.vault.create(path, writeCapture(capture));
  }

  /** Files everything that is waiting. Safe to call at any time; runs never overlap. */
  fileWaiting(): Promise<void> {
    if (!this.tools) return Promise.resolve();
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        for (const file of this.captureFiles()) await this.fileOne(file);
      } while (this.again);
    })().finally(() => (this.running = null));
    return this.running;
  }

  async questions(): Promise<Question[]> {
    const all = await Promise.all(
      // A capture that was just cleared can still be listed for a moment, and reads as empty.
      this.captureFiles().map(async (file) => ({ file, ...readCapture(await this.readQuietly(file)) })),
    );
    return all.filter((c) => c.status !== undefined);
  }

  /** Files an unanswered capture where the person said, then clears it. Returns a message if it can't. */
  async answer(q: Question, path: string): Promise<LogEntry | string> {
    if (!this.app.vault.getFileByPath(q.file.path)) return "That was already dealt with.";
    const page = pageOf(q);
    // Picking a note by hand is also a way to file a link that was held back.
    const safe = keepSafe(page) ?? (page && cleanLink(page.link) ? page : null);
    if (!q.text && !safe) return "There is nothing in it that can be filed.";
    const entry = await this.put(this.textFor(path, q.text, "", safe), q.file.path);
    await this.record([entry]);
    await this.clear(q.file);
    return entry;
  }

  async discard(q: Question): Promise<void> {
    await this.clear(q.file);
  }

  /** Puts text straight into a note the person picked, without the model seeing it. */
  async fileDirectly(text: string, path: string, page: PageInfo | null = null): Promise<LogEntry> {
    const entry = await this.put(this.textFor(path, text.trim(), "", keepSafe(page)), "");
    await this.record([entry]);
    return entry;
  }

  /** Why a change can't be taken back out, or null when it can. */
  private async stuck(entry: LogEntry): Promise<string | null> {
    if (entry.undone) return "That was already undone.";
    const file = this.app.vault.getFileByPath(entry.path);
    if (!file) return "That note has been moved or deleted.";
    return removeAdded(await this.app.vault.read(file), entry.added) === null ? EDITED : null;
  }

  /** Takes a change back out. Returns a message when it can't be done safely. */
  async undo(entry: LogEntry): Promise<string | null> {
    const problem = await this.stuck(entry);
    if (problem) return problem;
    const file = this.app.vault.getFileByPath(entry.path)!;

    if ((entry.kind === "create" || entry.madeNote) && (await this.app.vault.read(file)) === entry.added) {
      await this.app.fileManager.trashFile(file);
    } else {
      let found = true;
      await this.app.vault.process(file, (note) => {
        const without = removeAdded(note, entry.added);
        found = without !== null;
        return without ?? note;
      });
      if (!found) return EDITED;
    }
    entry.undone = true;
    await this.save();
    if (entry.reminderId && this.tools) {
      try {
        await this.tools.removeReminder(entry.reminderId);
      } catch {
        return "Removed from the note, but the reminder is still in Reminders.";
      }
    }
    return null;
  }

  /**
   * Moves an earlier change to another note. The new copy is written first, so text can't vanish.
   * Returns a message, with nothing changed, when the old copy can't be taken out.
   */
  async move(entry: LogEntry, path: string): Promise<LogEntry | string> {
    const stuck = await this.stuck(entry);
    if (stuck) return stuck;
    if (path === entry.path) return entry;
    const moved = await this.put(this.textFor(path, entry.text, entry.due, entry.page), entry.captureFile);
    const problem = await this.undo(entry);
    if (!entry.undone) {
      // It was edited in the moment between checking and moving.
      await this.undo(moved);
      return problem ?? EDITED;
    }
    if (problem) this.events.problem(problem);
    entry.movedTo = moved.path;
    await this.record([moved]);
    return moved;
  }

  /** Takes back everything one capture led to, so a corrected version can be filed instead. */
  async undoCapture(entries: LogEntry[], questions: Question[]): Promise<void> {
    for (const entry of [...entries].reverse()) {
      const problem = entry.undone ? null : await this.undo(entry);
      if (problem) this.events.problem(problem);
    }
    for (const q of questions) {
      if (this.app.vault.getFileByPath(q.file.path)) await this.clear(q.file);
    }
  }

  private get todoPath(): string {
    return cleanPath(this.settings.todoNote) ?? "To Do.md";
  }

  /** Text for a note the person picked. In the to-do note it becomes a to-do, unless it is a list. */
  private textFor(path: string, text: string, due = "", page?: PageInfo | null): NewText {
    const todo = path === this.todoPath && !text.trim().includes("\n");
    return { action: todo ? "todo" : "append", path, text: todo ? withoutBox(text) : text, due, related: [], page: page ?? undefined };
  }

  /** Whether a suggested place can still be used. Things may have changed since it was offered. */
  isOpen(place: Place): boolean {
    if (isInside(place.path, this.hiddenFolders())) return false;
    if (place.kind === "note") return !!this.app.vault.getFileByPath(place.path);
    const folder = place.path.split("/").slice(0, -1).join("/");
    return place.kind !== "new" || !folder || !!this.app.vault.getFolderByPath(folder);
  }

  /** Where an entry is, as a place it could go back to. Null if that is somewhere private. */
  placeOf(entry: LogEntry): Place | null {
    if (isInside(entry.path, this.hiddenFolders())) return null;
    if (entry.path === this.todoPath) return { kind: "todo", path: entry.path };
    return { kind: this.app.vault.getFileByPath(entry.path) ? "note" : "new", path: entry.path };
  }

  private hiddenFolders(): string[] {
    return [...this.settings.blockedFolders, ...this.settings.ignoredFolders, this.settings.capturesFolder];
  }

  private rules(): Rules {
    return { hidden: this.hiddenFolders(), todoNote: this.settings.todoNote };
  }

  /** The notes captures can go to, most recent first. Never private or ignored ones. */
  notes(): TFile[] {
    const hidden = this.hiddenFolders();
    return this.app.vault
      .getMarkdownFiles()
      .filter((f) => !isInside(f.path, hidden))
      .sort((a, b) => b.stat.mtime - a.stat.mtime);
  }

  async index(): Promise<VaultIndex> {
    const hidden = this.hiddenFolders();
    const files = this.notes();
    const notes = await Promise.all(
      files.map(async (f) => ({ path: f.path, excerpt: excerpt(await this.readQuietly(f)) })),
    );
    const folders = this.app.vault
      .getAllFolders()
      .map((f) => f.path)
      .filter((p) => !isInside(p, hidden))
      .sort();
    return { notes, folders };
  }

  private async fileOne(file: TFile): Promise<void> {
    const failed = this.failures.get(file.path);
    if (failed && Date.now() < failed.retryAt) return;
    try {
      const capture = readCapture(await this.app.vault.read(file));
      // An empty file is usually one that iCloud hasn't finished downloading.
      const hadPage = !!pageOf(capture);
      if (capture.status || (capture.text === "" && !hadPage)) return;
      // Already filed, but the app closed before the capture was cleared.
      if (this.data.log.some((e) => e.captureFile === file.path)) return await this.clear(file);

      if (looksSecret(capture.text) && !capture.notSecret) {
        const held = await this.hold(file, capture, {
          status: "private",
          reason: "This looks like a password or key, so it wasn't sent anywhere.",
        });
        return this.events.done([{ question: held, places: [] }], capture, file.path);
      }
      // Checked again here, because a capture file can come from anywhere.
      const page = keepSafe(pageOf(capture));
      if (!page && capture.text === "") {
        const held = await this.hold(file, capture, { status: "private", reason: "This link may be private, so it wasn't sent anywhere." });
        return this.events.done([{ question: held, places: [] }], capture, file.path);
      }

      // The model tool keeps trying for minutes without a connection, so don't start it.
      if (!navigator.onLine) throw new Error("No internet.");
      const index = await this.index();
      const message = buildMessage(capture.text, index, this.settings.hints, capturedAt(capture), page);
      const raw = await this.tools!.askModel(message, !!capture.voice, !!page, this.settings.model, this.settings.binary);
      const items = checkItems(raw, capture.text, index, this.rules(), !!capture.voice, page);

      const filed: Outcome[] = [];
      const unsure = items.filter((i) => i.action === "ask");
      for (const item of items) {
        if (item.action === "ask") continue;
        try {
          const entry = await this.put(item, file.path);
          await this.record([entry]);
          filed.push({ entry, places: item.places });
        } catch (e) {
          // Retrying the whole capture would file the other parts twice, so ask about this one.
          console.error("Quick Capture Filing:", e);
          unsure.push({ ...item, action: "ask", due: "", text: withDue(item.text, item.due), reason: `Couldn't write to "${item.path}".` });
        }
      }
      // Questions get their own files before the original is cleared.
      const asked: Outcome[] = [];
      for (const item of unsure) {
        const own = await this.capture(item.text, capture.device ?? "", { voice: !!capture.voice, page: item.page });
        const question = await this.hold(own, capture, {
          text: item.text,
          ...pageFields(item.page),
          status: "question",
          suggested: item.path,
          reason: item.reason,
        });
        asked.push({ question, places: item.places });
      }
      await this.clear(file);
      this.failures.delete(file.path);
      this.events.done([...asked, ...filed], capture, file.path);
    } catch (e) {
      const count = (failed?.count ?? 0) + 1;
      const offline = !navigator.onLine;
      const minutes = offline ? 1 : RETRY_MINUTES[Math.min(count, RETRY_MINUTES.length) - 1]!;
      this.failures.set(file.path, { count, retryAt: Date.now() + minutes * 60_000 });
      console.error("Quick Capture Filing:", e);
      const reason = `Saved, but not filed yet. ${e instanceof Error ? e.message : e}`;
      if (count === 1) this.events.problem(offline ? "Saved. No internet, so it will be filed later." : reason, file.path);
    }
  }

  private async hold(file: TFile, capture: Capture, change: Partial<Capture>): Promise<Question> {
    const held = { ...capture, ...change };
    await this.app.vault.modify(file, writeCapture(held));
    return { ...held, file };
  }

  private async put(item: NewText, captureFile: string): Promise<LogEntry> {
    const today = this.settings.addDates ? localDate(new Date()) : "";
    const entry = { id: crypto.randomUUID(), at: localIso(new Date()), captureFile, text: item.text, due: item.due || undefined, page: item.page };
    const text = withPage(item.text, item.due, item.page);

    if (item.action === "todo") {
      const path = this.todoPath;
      const added = await this.add(path, todoLine(item.text, item.due, item.page), "");
      const reminderId = item.due && this.settings.useReminders ? await this.remind(item) : undefined;
      return { ...entry, path, kind: "todo", ...added, reminderId };
    }
    if (!this.app.vault.getFileByPath(item.path)) {
      const content = newNote({ ...item, text }, today);
      await this.ensureFolder(item.path.split("/").slice(0, -1).join("/"));
      await this.app.vault.create(item.path, content);
      return { ...entry, path: item.path, kind: "create", added: content };
    }
    return { ...entry, path: item.path, kind: "append", ...(await this.add(item.path, text, today)) };
  }

  private async add(path: string, text: string, date: string): Promise<{ added: string; madeNote?: boolean }> {
    const file = this.app.vault.getFileByPath(path);
    if (file) {
      let added = "";
      await this.app.vault.process(file, (note) => {
        const result = addTo(note, text, date);
        added = result.added;
        return result.note;
      });
      return { added };
    }
    const added = appendix("", text, date);
    await this.ensureFolder(path.split("/").slice(0, -1).join("/"));
    await this.app.vault.create(path, added);
    return { added, madeNote: true };
  }

  private async remind(item: NewText): Promise<string | undefined> {
    try {
      return await this.tools?.addReminder(item.text.replace(/\s+/g, " ") || pageName(item.page), item.due, item.page?.link);
    } catch (e) {
      console.error("Quick Capture Filing:", e);
      this.events.problem(`Added to ${this.settings.todoNote}, but Reminders couldn't be reached.`);
      return undefined;
    }
  }

  private async record(entries: LogEntry[]): Promise<void> {
    // Undo still works on the entry itself, but secrets are never copied into the saved log.
    const safe = entries.filter((e) => !looksSecret(`${e.text}\n${e.page?.quote ?? ""}`) && !isInside(e.path, this.settings.blockedFolders));
    this.data.log.push(...safe);
    this.data.log.splice(0, Math.max(0, this.data.log.length - LOG_LIMIT));
    await this.save();
  }

  private async clear(file: TFile): Promise<void> {
    await this.app.fileManager.trashFile(file);
  }

  private captureFiles(): TFile[] {
    return this.app.vault
      .getFiles()
      .filter((f) => /^(md|txt)$/.test(f.extension) && isInside(f.path, [this.settings.capturesFolder]))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  private async ensureFolder(path: string): Promise<void> {
    if (path && !this.app.vault.getFolderByPath(normalizePath(path))) {
      await this.app.vault.createFolder(normalizePath(path));
    }
  }

  private async readQuietly(file: TFile): Promise<string> {
    try {
      return await this.app.vault.cachedRead(file);
    } catch {
      return "";
    }
  }
}

/** "Tomorrow" means the day after it was typed, not the day after it was filed. */
function capturedAt(capture: Capture): Date {
  const date = new Date(capture.captured ?? "");
  return isNaN(date.getTime()) ? new Date() : date;
}

function excerpt(note: string): string {
  const start = note.replace(/^---\n[\s\S]*?\n---\n/, "").slice(0, 600);
  return looksSecret(start) ? "" : start.replace(/\s+/g, " ").trim().slice(0, 140);
}
