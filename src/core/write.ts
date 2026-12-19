import { siteOf, type PageInfo } from "./page";
import type { NewText } from "./types";

const CHECKBOX = /^\s*[-+*] \[[ xX]\] /;

/**
 * Adds text where the next entry belongs, returning the new note and the exact string added.
 * That is the end of the note, unless the note is mainly a list with other sections after it.
 */
export function addTo(note: string, text: string, date: string): { note: string; added: string } {
  const at = endOfMainList(note);
  if (at === null) {
    const added = appendix(note, text, date);
    return { note: note + added, added };
  }
  const body = styled(note.slice(0, at), text.trim());
  const added = `${date ? stamp(body, date) : body}\n`;
  return { note: note.slice(0, at) + added + note.slice(at), added };
}

/**
 * Where the list that opens a note ends, when it is most of the note and other sections follow.
 * Null means new text should go at the very end.
 */
function endOfMainList(note: string): number | null {
  const lines = note.split("\n");
  const isTop = (l: string) => l.trim() !== "" && !/^\s/.test(l);
  const isBullet = (l: string) => /^[-+*] /.test(l);

  const first = lines.findIndex(isBullet);
  // One line before the list is allowed, for a title.
  if (first < 0 || lines.slice(0, first).filter(isTop).length > 1) return null;
  const next = lines.findIndex((l, i) => i > first && isTop(l) && !isBullet(l));
  if (next < 0) return null;

  const bullets = lines.slice(first, next).filter(isBullet).length;
  if (bullets < 3 || bullets / lines.filter(isTop).length < 0.5) return null;
  const end = lines.findLastIndex((l: string, i: number) => i < next && l.trim() !== "");
  return lines.slice(0, end + 1).join("\n").length + 1;
}

/** The exact string to add to the end of a note so the new text matches how the note is written. */
export function appendix(note: string, text: string, date: string): string {
  const body = styled(note, text.trim());
  const stamped = date ? stamp(body, date) : body;
  if (note.trim() === "") return `${stamped}\n`;

  const gap = note.endsWith("\n") ? "" : "\n";
  // If the note ends with paragraphs separated by blank lines, keep that spacing.
  const paragraphs = !isListLine(lastLine(note)) && /\n\s*\n[^\n]*\S\s*$/.test(note) && !isListLine(body);
  // Without a blank line, text after a quote would be shown as part of it.
  const spaced = paragraphs || lastLine(note).startsWith(">");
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

export function newNote(item: NewText, date: string): string {
  const links = item.related.map((p) => `[[${p.replace(/\.md$/, "")}]]`);
  return (
    (date ? `---\ncreated: ${date}\n---\n\n` : "") +
    `${item.text.trim()}\n` +
    (links.length > 0 ? `\nRelated: ${links.join(", ")}\n` : "")
  );
}

export function todoLine(text: string, due: string, page?: PageInfo): string {
  const flat = text.replace(/\s*\n\s*/g, " ").trim();
  return `- [ ] ${withPage(flat, due, page).replace(/\n/g, "\n  ")}`;
}

/** What goes in the note: the typed words, then the link and date, then the selected text as a quote. */
export function withPage(text: string, due: string, page?: PageInfo): string {
  if (!page) return withDue(text, due);
  const link = page.link ? markdownLink(page) : "";
  // After a list the link would look like part of its last entry.
  const isList = isListLine(text) && text.includes("\n");
  const first = [...(isList ? [link, text] : [text, link])].filter(Boolean).join(isList ? "\n" : " ");
  const quote = page.quote && page.quote.split("\n").map((l) => `> ${escapeLine(l)}`.trimEnd()).join("\n");
  return [withDue(first, due), quote].filter(Boolean).join("\n");
}

function markdownLink({ title, link }: PageInfo): string {
  const address = link
    .replace(/%(?![\da-f]{2})/gi, "%25")
    .replace(/[()<>[\]\\`$|\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
  return `[${escapeText(title || siteOf(link))}](${address})`;
}

/**
 * Keeps a stranger's words as plain text: no formatting, links, tags, comments, HTML or template code.
 * "<" becomes an entity because some plugins run anything that starts with "<%", even after a backslash.
 */
function escapeText(text: string): string {
  return text
    .replace(/[\\`*_[\]$~^|]/g, "\\$&")
    .replace(/&(?=#?\w+;)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/#(?=\S)/g, "\\#")
    .replace(/%%/g, "\\%\\%")
    .replace(/==/g, "\\=\\=")
    .replace(/::/g, ":\\:");
}

/** Also stops a line from starting a list, heading, quote or rule. */
function escapeLine(line: string): string {
  return escapeText(line)
    .replace(/^([-+>#=])/, "\\$1")
    .replace(/^(\d+)([.)])(?=\s|$)/, "$1\\$2");
}

/** Keeps the date of a to-do readable, also when it is moved to an ordinary note. */
export function withDue(text: string, due: string): string {
  return due ? `${text} (due ${due.replace("T", " ")})` : text;
}

/** A single checkbox line without its checkbox, as a to-do is kept. */
export function withoutBox(text: string): string {
  return text.replace(/^[-+*] (?:\[[ xX]\] )?/, "");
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
