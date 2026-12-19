import { isBareLink, urlsIn } from "./links";
import { isInside } from "./privacy";
import type { FilingItem, ItemAction, VaultIndex } from "./types";
import { CORRECTION, isFiller } from "./voice";

const ACTIONS: ItemAction[] = ["append", "create", "todo", "ask"];
const DUE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?$/;

/**
 * Turns the model's answer into items that are safe to act on. The model only suggests:
 * anything that breaks a rule becomes a question instead of a change to the vault.
 */
export function checkItems(
  raw: unknown,
  capture: string,
  index: VaultIndex,
  blocked: string[],
  voice = false,
): FilingItem[] {
  const ask = (reason: string, path = ""): FilingItem[] => [
    { action: "ask", path, text: capture.trim(), due: "", related: [], reason },
  ];

  const list = (raw as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) return ask("No usable answer came back.");
  const items = list.map(parseItem).filter((i): i is FilingItem => i !== null);
  if (items.length === 0 || items.length !== list.length) return ask("No usable answer came back.");
  if (!(voice ? isFaithfulToSpeech : isFaithful)(capture, items)) {
    return ask(`The suggested text didn't match what you ${voice ? "said" : "typed"}.`);
  }

  const byPath = new Map(index.notes.map((n) => [n.path.toLowerCase(), n.path]));
  const folders = new Map(index.folders.map((f) => [f.toLowerCase(), f]));
  const checked = items.map((i) => checkItem(i, byPath, folders, blocked));

  if (isBareLink(capture)) return ask("What is this link for?", checked[0]?.path ?? "");
  return checked;
}

function parseItem(value: unknown): FilingItem | null {
  const v = value as Record<string, unknown> | null;
  if (!v || typeof v.text !== "string" || !v.text.trim()) return null;
  if (!ACTIONS.includes(v.action as ItemAction)) return null;
  const due = typeof v.due === "string" && DUE.test(v.due) && !isNaN(Date.parse(v.due)) ? v.due : "";
  return {
    action: v.action as ItemAction,
    path: typeof v.path === "string" ? v.path : "",
    text: v.text.trim(),
    due: v.action === "todo" ? due : "",
    related: Array.isArray(v.related) ? v.related.filter((r) => typeof r === "string") : [],
  };
}

function checkItem(
  item: FilingItem,
  byPath: Map<string, string>,
  folders: Map<string, string>,
  blocked: string[],
): FilingItem {
  if (item.action === "todo") {
    // A checklist squeezed into one to-do line would be useless, so it gets its own note instead.
    const entries = item.text.split("\n").filter((l) => l.trim() !== "").length;
    if (entries > 1) {
      return { ...item, action: "ask", path: "", due: "", related: [], reason: "Which note should this list go in?" };
    }
    return { ...item, text: item.text.replace(/^[-+*] (?:\[[ xX]\] )?/, ""), path: "", related: [] };
  }

  const path = cleanPath(item.path);
  const ask = (reason: string, suggestion = path ?? ""): FilingItem => ({
    ...item,
    action: "ask",
    path: suggestion,
    related: [],
    reason,
  });
  if (!path) return ask("Where should this go?", "");
  if (isInside(path, blocked)) return ask("Where should this go?", "");

  const existing = byPath.get(path.toLowerCase());
  if (item.action === "ask") return ask("Where should this go?", existing ?? path);
  if (existing) return { ...item, action: "append", path: existing, related: [] };

  const slash = path.lastIndexOf("/");
  const folder = slash < 0 ? "" : path.slice(0, slash);
  const known = folder === "" ? "" : folders.get(folder.toLowerCase());
  if (known === undefined) return ask(`Create a new folder called "${folder}"?`);

  const related = item.related
    .map((r) => byPath.get((cleanPath(r) ?? "").toLowerCase()))
    .filter((r): r is string => r !== undefined)
    .slice(0, 2);
  const title = path.slice(slash + 1);
  return { ...item, action: "create", path: known ? `${known}/${title}` : title, related };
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
export function isFaithful(capture: string, items: FilingItem[]): boolean {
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
export function isFaithfulToSpeech(heard: string, items: FilingItem[]): boolean {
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
