import { pageOf, type Capture } from "./core/capture-file";
import { MAX_PLACES } from "./core/check";
import { dueLabel, firstLine, inFolder, noteName, placeLabel, placesAfter } from "./core/message";
import { pageName, type PageInfo } from "./core/page";
import { looksSecret } from "./core/privacy";
import type { Place } from "./core/types";
import type { ToastButton, ToastGroup, ToastRow } from "./desktop/pages";
import type { PageAction, Toast } from "./desktop/windows";
import type { Filer, Outcome } from "./filer";

/** Long enough to read and click. */
const FILED_MS = 10_000;
const ASKING_MS = 20_000;
/** Longer than the model is ever given. */
const FINDING_MS = 100_000;
const MOST_CAPTURES = 3;

interface Item extends Outcome {
  id: string;
  moved?: boolean;
  /** Set while a click is being dealt with, so a second one can't file it twice. */
  busy?: boolean;
  note?: string;
}

/** One capture in the message. One with no id is only a problem to report. */
export interface Shown {
  id: string;
  text: string;
  voice: boolean;
  /** The page filed with it, for when it is corrected. */
  page?: PageInfo | null;
  finding: boolean;
  items: Item[];
  problem?: string;
  canRetry?: boolean;
}

export interface MessageActions {
  /** Opens the full search. */
  pickNote(onPick: (path: string) => Promise<void>): void;
  edit(capture: Shown): void;
  retry(): void;
  /** Something was filed or undone. */
  changed(): void;
}

/** The corner message: what was heard, where each part went, and one click to correct it. */
export class CornerMessage {
  private captures: Shown[] = [];
  /** Something said is being turned into text, so there are no words to show yet. */
  private isWriting = false;
  /** Closed by the person before filing finished. They come back only to ask something. */
  private closed = new Set<string>();

  constructor(
    private toast: Pick<Toast, "show" | "hide">,
    private filer: Filer,
    private actions: MessageActions,
  ) {}

  writing(on: boolean): void {
    if (this.isWriting === on) return;
    this.isWriting = on;
    this.draw();
  }

  /** The words are saved, and filing is about to start. `instead` is the capture this one corrects. */
  finding(id: string, text: string, voice: boolean, instead?: Shown | null, page?: PageInfo | null): void {
    if (this.captures.some((c) => c.id === id)) return;
    if (instead) instead.id = id;
    this.isWriting = false; // The words take its place.
    this.put({ id, text, voice, page, finding: true, items: [] });
  }

  done(id: string, capture: Capture, outcomes: Outcome[], instead?: Shown | null): void {
    if (instead) instead.id = id;
    const wasClosed = this.closed.delete(id);
    if (wasClosed && !outcomes.some((o) => o.question)) return;
    const items = outcomes.map((o) => ({ ...o, id: crypto.randomUUID() }));
    this.put({ id, text: capture.text, voice: !!capture.voice, page: pageOf(capture), finding: false, items });
  }

  problem(problem: string, id = "", canRetry = false): void {
    const { text = "", page } = this.captures.find((c) => c.id === id) ?? {};
    this.closed.delete(id);
    if (!id) this.isWriting = false;
    this.put({ id, text, page, voice: false, finding: false, items: [], problem, canRetry });
  }

  remove(capture: Shown): void {
    this.captures = this.captures.filter((c) => c !== capture);
    this.draw();
  }

  async onAction(action: PageAction): Promise<void> {
    if (action.type === "hidden" || action.type === "close") {
      if (action.type === "close") this.captures.filter((c) => c.finding).forEach((c) => this.closed.add(c.id));
      this.captures = [];
      this.isWriting = false;
      return;
    }
    const capture = this.captures.find((c) => c.id === action.id || c.items.some((i) => i.id === action.id));
    if (!capture) return;
    if (action.type === "edit" && !capture.items.some((i) => i.busy)) return this.actions.edit(capture);
    if (action.type === "retry") {
      this.remove(capture);
      return this.actions.retry();
    }
    const item = capture.items.find((i) => i.id === action.id);
    if (!item || item.busy) return;
    if (action.type === "undo") await this.change(capture, item, () => this.undo(item));
    if (action.type === "other") {
      this.actions.pickNote((path) => this.change(capture, item, () => this.send(item, path)));
    }
    const place = item.places.find((p) => p.path === action.path);
    if (action.type === "place" && place) {
      await this.change(capture, item, async () => {
        if (this.filer.isOpen(place)) return this.send(item, place.path);
        item.places = item.places.filter((p) => p !== place);
        return "That place is no longer there. Choose another.";
      });
    }
  }

  /** Runs one click. Filing other captures carries on meanwhile. */
  private async change(capture: Shown, item: Item, act: () => Promise<string | null>): Promise<void> {
    if (item.busy) return;
    item.busy = true;
    this.put(capture);
    try {
      item.note = (await act()) ?? "";
    } catch (e) {
      console.error("Quick Capture Filing:", e);
      item.note = "Couldn't write to that note.";
    }
    item.busy = false;
    this.put(capture);
    this.actions.changed();
  }

  private async undo(item: Item): Promise<string | null> {
    return item.entry ? this.filer.undo(item.entry) : null;
  }

  /** Files or moves an item. Returns a message when it couldn't. */
  private async send(item: Item, path: string): Promise<string | null> {
    const { entry, question } = item;
    const result = entry ? await this.filer.move(entry, path) : await this.filer.answer(question!, path);
    if (typeof result === "string") return result;
    if (result === entry) return null;
    item.places = placesAfter(item.places, result.path, entry ? this.filer.placeOf(entry) : null, MAX_PLACES);
    item.moved = !!entry;
    item.entry = result;
    item.question = undefined;
    return null;
  }

  /** Adds a capture underneath, so nothing already showing moves, or updates it where it is. */
  private put(capture: Shown): void {
    const at = this.captures.findIndex((c) => c.id === capture.id);
    if (at < 0) this.captures.push(capture);
    else this.captures[at] = capture;
    this.captures = this.captures.slice(-MOST_CAPTURES);
    this.draw();
  }

  private draw(): void {
    if (this.captures.length === 0 && !this.isWriting) return this.toast.hide();
    const asking = this.captures.some((c) => c.canRetry || c.items.some((i) => !i.entry));
    const ms = this.isWriting || this.captures.some((c) => c.finding) ? FINDING_MS : asking ? ASKING_MS : FILED_MS;
    void this.toast.show([...this.captures.map(group), ...(this.isWriting ? [WRITING] : [])], ms);
  }
}

const shown = (text: string) => (looksSecret(text) ? "Hidden" : text);

function group(c: Shown): ToastGroup {
  const rows = c.items.map((i) => itemRow(i, c.items.length > 1));
  if (c.finding) rows.push({ ...EMPTY, title: "Finding a place for it…", look: "busy" });
  if (c.problem) {
    const buttons = c.canRetry ? [{ label: "Try again", type: "retry", id: c.id }] : [];
    rows.push({ ...EMPTY, title: c.problem, buttons });
  }
  const edit = { label: "Edit", type: "edit", id: c.id };
  // With nothing typed, the page is what was saved.
  const heard = c.text ? `“${shown(c.text)}”` : shown(pageName(c.page));
  return { id: c.id, heard, buttons: c.items.length > 0 ? [edit] : [], rows };
}

const EMPTY: ToastRow = { text: "", title: "", detail: "", note: "", look: "", buttons: [], choices: [], lead: "", locked: false };
const WRITING: ToastGroup = {
  id: "writing",
  heard: "",
  buttons: [],
  rows: [{ ...EMPTY, title: "Writing down what you said…", look: "busy" }],
};

function itemRow(item: Item, several: boolean): ToastRow {
  const { id, entry, question, places } = item;
  const about = entry ? entry.page : question && pageOf(question);
  const text = several ? shown(firstLine((entry ?? question)!.text) || pageName(about)) : "";
  const button = (p: Place): ToastButton => ({ label: placeLabel(p, places), type: "place", id, path: p.path });
  const choices = [...places.map(button), { label: "Other…", type: "other", id }];
  const row = { ...EMPTY, text, choices, note: item.note ?? "", locked: !!item.busy };
  if (!entry) {
    const reason = question?.reason ?? "";
    const asks = reason.endsWith("?");
    return { ...row, title: asks ? reason : "Where should this go?", note: item.note || (asks ? "" : reason) };
  }
  const name = noteName(entry.path);
  if (entry.undone) return { ...row, title: `Removed from ${name}`, choices: [] };
  const isNew = entry.kind === "create";
  return {
    ...row,
    title: item.moved ? `Moved to ${isNew ? "new note " : ""}${name}` : `${isNew ? "New note" : "Added to"} ${name}`,
    detail: entry.kind === "todo" ? dueLabel(entry.due ?? "") : inFolder(entry.path),
    look: "done",
    buttons: [{ label: "Undo", type: "undo", id }],
    lead: "Move to",
  };
}
