import type { FilingItem } from "./types";

const CHECKBOX = /^\s*[-+*] \[[ xX]\] /;

/** The exact string to add to the end of a note so the new text matches how the note is written. */
export function appendix(note: string, text: string, date: string): string {
  const body = styled(note, text.trim());
  const stamped = date ? stamp(body, date) : body;
  if (note.trim() === "") return `${stamped}\n`;

  const gap = note.endsWith("\n") ? "" : "\n";
  // Notes made of paragraphs separated by blank lines keep that spacing.
  const spaced = !isListLine(lastLine(note)) && /\S\n\s*\n\s*\S/.test(note) && !isListLine(body);
  const blank = spaced && !/\n\s*\n$/.test(note + gap) ? "\n" : "";
  return `${gap}${blank}${stamped}\n`;
}

/** A hidden comment, so the date is kept without showing up when reading the note. */
function stamp(body: string, date: string): string {
  const lines = body.split("\n");
  lines[lines.length - 1] += ` %%${date}%%`;
  return lines.join("\n");
}

function styled(note: string, text: string): string {
  if (CHECKBOX.test(text)) return text;
  const marker = nextMarker(note);
  if (!marker) return text;
  const indent = " ".repeat(marker.length);
  return text
    .split("\n")
    .map((line, i) => (i === 0 ? marker + line : line.trim() ? indent + line : ""))
    .join("\n");
}

/** The bullet the next entry should use, judged by the last few top-level lines of the note. */
function nextMarker(note: string): string {
  const lines = note.split("\n").filter((l) => l.trim() !== "" && !/^\s/.test(l));
  const recent = lines.slice(-4);
  const last = recent[recent.length - 1] ?? "";
  if (CHECKBOX.test(last)) return `${last.trim()[0]} [ ] `;
  const bullet = last.match(/^([-+*]) /);
  if (bullet) return `${bullet[1]} `;
  const number = last.match(/^(\d+)([.)]) /);
  if (number && recent.filter((l) => /^\d+[.)] /.test(l)).length >= Math.min(2, recent.length)) {
    return `${Number(number[1]) + 1}${number[2]} `;
  }
  return "";
}

function isListLine(line: string): boolean {
  return /^\s*(?:[-+*]|\d+[.)]) /.test(line);
}

function lastLine(note: string): string {
  const lines = note.split("\n").filter((l) => l.trim() !== "");
  return lines[lines.length - 1] ?? "";
}

export function newNote(item: FilingItem, date: string): string {
  const links = item.related.map((p) => `[[${p.replace(/\.md$/, "")}]]`);
  return (
    (date ? `---\ncreated: ${date}\n---\n\n` : "") +
    `${item.text.trim()}\n` +
    (links.length > 0 ? `\nRelated: ${links.join(", ")}\n` : "")
  );
}

export function todoLine(text: string, due: string): string {
  const flat = text.replace(/\s*\n\s*/g, " ").trim();
  return `- [ ] ${flat}${due ? ` (due ${due.replace("T", " ")})` : ""}`;
}

/** Removes text added earlier. Returns null when it is no longer there exactly as written. */
export function removeAdded(note: string, added: string): string | null {
  const at = note.lastIndexOf(added);
  if (at < 0) return null;
  const before = note.slice(0, at);
  const after = note.slice(at + added.length);
  // The line break before our text may be all that separates it from lines written since.
  const joined = before !== "" && !before.endsWith("\n") && after !== "" && !after.startsWith("\n");
  return before + (joined ? "\n" : "") + after;
}
