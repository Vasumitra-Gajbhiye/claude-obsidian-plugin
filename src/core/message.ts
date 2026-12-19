import type { Place } from "./types";

/** The words in the corner message. */

export const noteName = (path: string) => path.replace(/\.md$/, "").split("/").pop()!;
const folderOf = (path: string) => path.split("/").slice(0, -1).join(" / ");

/** "in Trips", or nothing for a note outside any folder. */
export function inFolder(path: string): string {
  const folder = folderOf(path);
  return folder && `in ${folder}`;
}

/** What a button for this place says. The folder is added when another place has the same name. */
export function placeLabel(place: Place, others: Place[] = []): string {
  const name = noteName(place.path);
  const full = [folderOf(place.path), name].filter(Boolean).join(" / ");
  if (place.kind === "folder") return `New folder: ${full}`;
  const twin = others.some((o) => o.path !== place.path && noteName(o.path).toLowerCase() === name.toLowerCase());
  return (place.kind === "new" ? "New note: " : "") + (twin ? full : name);
}

/** "due Fri 25 Dec, 17:00". */
export function dueLabel(due: string): string {
  const [day = "", time = ""] = due.split("T");
  const date = new Date(`${day}T12:00`);
  if (isNaN(date.getTime())) return "";
  const part = (o: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-GB", o);
  return `due ${part({ weekday: "short" })} ${date.getDate()} ${part({ month: "short" })}${time ? `, ${time}` : ""}`;
}

/** One line for a message: a list reads as "charger, laptop" instead of its raw checkboxes. */
export function firstLine(text: string): string {
  const lines = text.split("\n").map((l) => l.replace(/^\s*[-+*] (?:\[[ xX]\] )?/, "").trim());
  return /^\s*[-+*] /.test(text) ? lines.filter(Boolean).join(", ") : lines[0]!;
}

/**
 * The choices after a move: the place it came from takes the spot of the one it went to, so one
 * more click puts it back.
 */
export function placesAfter(places: Place[], chosen: string, from: Place | null, most: number): Place[] {
  const at = places.findIndex((p) => p.path === chosen);
  const rest = places.filter((p) => p.path !== chosen && p.path !== from?.path);
  if (from) rest.splice(at < 0 ? 0 : at, 0, from);
  return rest.slice(0, most);
}
