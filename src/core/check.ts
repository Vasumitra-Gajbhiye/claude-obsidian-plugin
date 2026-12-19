import { isBareLink, urlsIn } from "./links";
import type { PageInfo } from "./page";
import { isInside } from "./privacy";
import type { FilingItem, ItemAction, Place, VaultIndex } from "./types";
import { CORRECTION, isFiller } from "./voice";
import { withoutBox } from "./write";

const ACTIONS: ItemAction[] = ["append", "create", "todo", "ask"];
const DUE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?$/;

/** How many places are offered for one item. */
export const MAX_PLACES = 3;

export interface Rules {
  /** Private, ignored and captures folders. Nothing is ever suggested inside them. */
  hidden: string[];
  todoNote: string;
}

/** What the model said about one item, before its places are checked. */
type Suggested = Omit<FilingItem, "places" | "page"> & { others: string[]; about: boolean };

/**
 * Turns the model's answer into items that are safe to act on. The model only suggests:
 * anything that breaks a rule becomes a question instead of a change to the vault.
 */
export function checkItems(
  raw: unknown,
  capture: string,
  index: VaultIndex,
  rules: Rules,
  voice = false,
  page?: PageInfo | null,
): FilingItem[] {
  const ask = (reason: string, path = "", places: Place[] = []): FilingItem[] => [
    { action: "ask", path, text: capture.trim(), due: "", related: [], places, reason, ...(page ? { page } : {}) },
  ];

  const list = (raw as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) return ask("No usable answer came back.");
  const parsed = list.map((v) => parseItem(v, !!page)).filter((i): i is Suggested => i !== null);
  if (parsed.length === 0 || parsed.length !== list.length) return ask("No usable answer came back.");
  const items = page ? aboutPage(parsed, capture.trim(), page) : parsed;

  const vault = new Places(index, rules);
  // When the whole capture becomes one question, everywhere that was suggested is still worth offering.
  const everywhere = () => vault.offer(items.flatMap((i) => [i.action === "todo" ? TODO : i.path, ...i.others]), capture);
  if (!(voice ? isFaithfulToSpeech : isFaithful)(capture, items)) {
    return ask(`The suggested text didn't match what you ${voice ? "said" : "typed"}.`, "", everywhere());
  }

  const checked = items.map((i): FilingItem => {
    const { about, ...item } = checkItem(i, vault);
    return page && about ? { ...item, page } : item;
  });
  if (isBareLink(capture)) return ask("What is this link for?", checked[0]?.path ?? "", everywhere());
  return checked;
}

function parseItem(value: unknown, hasPage: boolean): Suggested | null {
  const v = value as Record<string, unknown> | null;
  if (!v || typeof v.text !== "string") return null;
  const about = hasPage && v.page === true;
  // Only a page can be filed with nothing typed.
  if (!v.text.trim() && !about) return null;
  if (!ACTIONS.includes(v.action as ItemAction)) return null;
  const due = typeof v.due === "string" && DUE.test(v.due) && !isNaN(Date.parse(v.due)) ? v.due : "";
  const strings = (list: unknown) => (Array.isArray(list) ? list.filter((r) => typeof r === "string") : []);
  return {
    action: v.action as ItemAction,
    path: typeof v.path === "string" ? v.path : "",
    text: v.text.trim(),
    due: v.action === "todo" ? due : "",
    related: strings(v.related),
    others: strings(v.others),
    about,
  };
}

/**
 * Leaves only the person's own words in each item, since code adds the page itself. The page always
 * goes with at least one item, so the link can't be lost.
 */
function aboutPage(items: Suggested[], typed: string, page: PageInfo): Suggested[] {
  if (!typed) {
    // Nothing was typed, so there is nothing for the model to have kept, and nothing to do.
    const first = items[0]!;
    return [{ ...first, action: first.action === "todo" ? "ask" : first.action, text: "", due: "", about: true }];
  }
  const copied = [page.link && page.title && `[${page.title}](${page.link})`, page.link, page.title];
  const trimmed = items.map((i) => {
    const text = copied.filter((c) => c && !typed.includes(c)).reduce<string>((t, c) => t.replaceAll(c, ""), i.text).trim();
    return { ...i, text };
  });
  const kept = trimmed.filter((i) => i.text || i.about);
  const own = kept.length > 0 ? kept : trimmed.slice(0, 1);
  if (!own.some((i) => i.about)) own[0]!.about = true;
  const only = own[0]!;
  // "for my website" isn't worth keeping in the Website note, but a short remark is.
  if (own.length === 1 && !only.text && !onlySaysWhere(typed, only.path)) only.text = typed;
  return own;
}

const WHERE = /^(?:a|add|an|and|for|file|in|into|it|keep|link|my|note|notes|on|our|page|put|save|the|this|that|to|under|with)$/;

/** Whether the words do nothing but name the note, as in "for my website". */
function onlySaysWhere(typed: string, path: string): boolean {
  const names = words(path.replace(/\.md$/i, ""));
  return urlsIn(typed).length === 0 && words(typed).every((w) => WHERE.test(w) || names.some((n) => similar(n, w)));
}

function checkItem({ others, ...item }: Suggested, vault: Places): FilingItem & { about: boolean } {
  if (item.action === "todo") {
    // A checklist squeezed into one to-do line would be useless, so it gets its own note instead.
    if (isList(item.text)) {
      const reason = "Which note should this list go in?";
      return { ...item, action: "ask", path: "", due: "", related: [], places: vault.offer(others, item.text), reason };
    }
    const text = withoutBox(item.text);
    return { ...item, text, path: "", related: [], places: vault.offer(others, text, vault.todo) };
  }

  const place = vault.find(item.path);
  const ask = (reason: string): FilingItem & { about: boolean } => ({
    ...item,
    action: "ask",
    path: place?.path ?? "",
    related: [],
    places: vault.offer([item.path, ...others], item.text),
    reason,
  });
  if (!place || item.action === "ask") return ask("Where should this go?");
  if (place.kind === "folder") {
    return ask(`Create a new folder called "${place.path.slice(0, place.path.lastIndexOf("/"))}"?`);
  }

  const places = vault.offer(others, item.text, place.path);
  if (place.kind === "note") return { ...item, action: "append", path: place.path, related: [], places };
  const related = item.related
    .map((r) => vault.find(r))
    .filter((r) => r?.kind === "note")
    .map((r) => r!.path)
    .slice(0, 2);
  return { ...item, action: "create", path: place.path, related, places };
}

/** How the model names the to-do list. */
const TODO = "To Do";

/** Checks suggested places against the notes and folders that really exist. */
class Places {
  readonly todo: string;
  private notes: Map<string, string>;
  private folders: Map<string, string>;

  constructor(index: VaultIndex, private rules: Rules) {
    this.todo = cleanPath(rules.todoNote) ?? "To Do.md";
    this.notes = new Map(index.notes.map((n) => [n.path.toLowerCase(), n.path]));
    this.folders = new Map(index.folders.map((f) => [f.toLowerCase(), f]));
  }

  /** The note this path means, with its real capitalisation. Null when it isn't allowed. */
  find(suggested: string): Place | null {
    const path = cleanPath(suggested);
    if (!path || isInside(path, this.rules.hidden)) return null;
    const existing = this.notes.get(path.toLowerCase());
    if (existing) return { kind: "note", path: existing };
    const slash = path.lastIndexOf("/");
    if (slash < 0) return { kind: "new", path };
    const folder = this.folders.get(path.slice(0, slash).toLowerCase());
    return folder ? { kind: "new", path: folder + path.slice(slash) } : { kind: "folder", path };
  }

  /**
   * The places worth offering as buttons, without repeats or the one already chosen. Only the first
   * suggestion may need a new folder, because that is what is being asked about.
   */
  offer(suggested: string[], text: string, chosen = ""): Place[] {
    const places: Place[] = [];
    for (const [i, name] of suggested.entries()) {
      const place = this.isTodo(name) ? this.todoPlace(text) : this.find(name);
      if (!place || (place.kind === "folder" && (chosen || i > 0))) continue;
      if ([chosen, ...places.map((p) => p.path)].some((p) => p.toLowerCase() === place.path.toLowerCase())) continue;
      places.push(place);
    }
    return places.slice(0, MAX_PLACES);
  }

  private isTodo(name: string): boolean {
    return /^to[ -]?do$/i.test(name.trim()) || cleanPath(name)?.toLowerCase() === this.todo.toLowerCase();
  }

  private todoPlace(text: string): Place | null {
    return isList(text) || isInside(this.todo, this.rules.hidden) ? null : { kind: "todo", path: this.todo };
  }
}

/** More than one line, so it can't be a single to-do. */
function isList(text: string): boolean {
  return text.split("\n").filter((l) => l.trim() !== "").length > 1;
}

/** Normalises a suggested path, or returns null when it can't be made safe. */
export function cleanPath(path: string): string | null {
  const parts = path
    .normalize("NFC")
    .split("/")
    .map((p) => p.replace(/[\\:*?"<>|#^[\]\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim())
    .filter((p) => p !== "");
  if (parts.length === 0 || parts.some((p) => p.startsWith("."))) return null;
  const title = parts.pop()!.replace(/\.md$/i, "").slice(0, 100).trim();
  return title ? [...parts, `${title}.md`].join("/") : null;
}

/**
 * Guards "keep my exact words": every link must survive untouched, most typed words must still
 * be there, and the result can't be padded with words that were never typed.
 */
export function isFaithful(capture: string, items: { text: string }[]): boolean {
  const output = items.map((i) => i.text).join("\n");
  const before = new Set(urlsIn(capture));
  const after = new Set(urlsIn(output));
  if (before.size !== after.size || [...before].some((u) => !after.has(u))) return false;

  const typed = words(capture);
  const written = words(output);
  if (typed.length === 0) return written.length === 0;
  const invented = written.filter((w) => !typed.some((t) => similar(t, w))).length;
  // Short captures legitimately lose labels and date words, so allow a few regardless of length.
  const lost = typed.filter((t) => !written.some((w) => similar(t, w))).length;
  return invented <= Math.max(1, written.length * 0.15) && lost <= Math.max(6, typed.length * 0.2);
}

const REMINDER_WORDS =
  /^(?:remind|reminder|me|to|on|at|in|by|the|today|tonight|tomorrow|morning|afternoon|evening|night|noon|next|this|week|weekend|month|(?:mon|tues|wednes|thurs|fri|satur|sun)day|o|clock|am|pm|a|p|m|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirty|fifteen|half|past|quarter)$/;

/**
 * The same guard for speech. Fillers may go, and more may go after a correction, but every word
 * written must be one that was heard.
 */
export function isFaithfulToSpeech(heard: string, items: { text: string; action: ItemAction }[]): boolean {
  const said = words(heard);
  const written = words(items.map((i) => i.text).join("\n"));
  if (said.length === 0) return written.length === 0;
  const joined = new Set(said.flatMap((w, i) => [w + (said[i + 1] ?? ""), w + (said[i + 1] ?? "") + (said[i + 2] ?? "")]));
  // "5 p.m." may become "5pm", and "sun beam" may become "Sunbeam".
  if (written.some((w) => !joined.has(w) && !said.some((s) => similar(s, w)))) return false;

  // "Remind me to" and "tomorrow at five" are not lost when they become a to-do with a date.
  const moved = items.some((i) => i.action === "todo") ? REMINDER_WORDS : null;
  const meant = said.filter((w) => !isFiller(w) && !moved?.test(w));
  const lost = meant.filter((s) => !written.some((w) => similar(s, w) || w.includes(s))).length;
  return CORRECTION.test(heard) ? lost <= Math.max(8, meant.length * 0.5) : lost <= Math.max(6, meant.length * 0.2);
}

function words(text: string): string[] {
  const withoutLinks = urlsIn(text).reduce((t, u) => t.replace(u, " "), text);
  return withoutLinks.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Equal, or close enough to be a fixed typo. */
function similar(a: string, b: string): boolean {
  if (a === b) return true;
  const longest = Math.max(a.length, b.length);
  if (longest < 4 || Math.abs(a.length - b.length) > 2) return false;
  return distance(a, b) <= (longest < 6 ? 1 : 2);
}

/** Edit distance where swapping two neighbouring letters counts as one change. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, d[i - 2]![j - 2]! + 1);
      }
      d[i]![j] = best;
    }
  }
  return d[a.length]![b.length]!;
}
