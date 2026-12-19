import type { PageInfo } from "./page";

/** A capture waiting in the captures folder. Plain text files without a header also work. */
export interface Capture {
  text: string;
  captured?: string;
  device?: string;
  /** "question": needs an answer. "private": looked like a secret, so it was never sent. */
  status?: "question" | "private";
  suggested?: string;
  reason?: string;
  /** Set when the person said that something that looks like a secret isn't one. */
  notSecret?: string;
  /** Set when the text was spoken, so filler words may be dropped. */
  voice?: string;
  /** The page that was in front, as far as it was still showing in the box. Parts that aren't there are left out. */
  title?: string;
  link?: string;
  quote?: string;
}

const FIELDS = ["captured", "device", "status", "suggested", "reason", "notSecret", "voice", "title", "link", "quote"] as const;

export function writeCapture(c: Capture): string {
  const head = FIELDS.filter((f) => c[f]).map((f) => `${f}: ${JSON.stringify(c[f])}`);
  return `---\n${head.join("\n")}\n---\n${c.text}\n`;
}

export function readCapture(content: string): Capture {
  const match = content.match(/^---\n([\s\S]*?)\n?---\n([\s\S]*)$/);
  const fields: Record<string, string> = {};
  for (const line of match?.[1]?.split("\n") ?? []) {
    const [, key, value] = line.match(/^(\w+): (.*)$/) ?? [];
    if (!key || value === undefined || !FIELDS.includes(key as (typeof FIELDS)[number])) continue;
    try {
      fields[key] = String(JSON.parse(value));
    } catch {
      fields[key] = value;
    }
  }
  // Without one of our own fields, the dashes belong to what was typed.
  if (!match || Object.keys(fields).length === 0) return { text: content.trim() };
  const status = fields.status === "question" || fields.status === "private" ? fields.status : undefined;
  return { ...fields, status, text: match[2]!.trim() };
}

export function pageOf(c: Capture): PageInfo | null {
  return c.link || c.quote ? { title: c.title ?? "", link: c.link ?? "", quote: c.quote ?? "" } : null;
}

/** How a page is written in a capture. Without one, all its fields are cleared. */
export function pageFields(page: PageInfo | null | undefined): Pick<Capture, "title" | "link" | "quote"> {
  return { title: page?.title || undefined, link: page?.link || undefined, quote: page?.quote || undefined };
}

export function captureName(now: Date, random = Math.random()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const stamp =
    `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ` +
    `${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  return `${stamp} ${Math.floor(random * 36 ** 4).toString(36).padStart(4, "0")}.md`;
}
