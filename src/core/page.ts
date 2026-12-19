import { isBlockedSite, linkLooksSecret, looksSecret, quoteLooksSecret } from "./privacy";

/** What was on screen when the box opened. Any part can be "", and all of it was visible in the box. */
export interface PageInfo {
  title: string;
  link: string;
  /** Selected text. */
  quote: string;
}

const MAX_TITLE = 200;
const MAX_QUOTE = 1000;
const MAX_LINK = 2000;
/** Nothing longer is even looked at, so a strange page can't keep the Mac busy. */
const MAX_READ = 10_000;

/** Codes that only say how someone got to a page. The site shows the same thing without them. */
const TRACKING =
  /^(?:utm_\w+|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|twclid|ttclid|yclid|igshid|mc_[ce]id|_hsenc|_hsmi|__hs\w+|hsctatracking|mkt_tok|vero_id|oly_(?:anon|enc)_id|_openstat|_ga|_gl|srsltid|wickedid|ml_subscriber(?:_hash)?|ref_src|ref_url)$/i;
/** "si" and "igsh" mean something else on other sites. */
const TRACKING_ON: [string, RegExp][] = [
  ["youtube.com", /^(?:si|pp|feature)$/],
  ["youtu.be", /^(?:si|feature)$/],
  ["open.spotify.com", /^si$/],
  ["instagram.com", /^igsh$/],
];

/** A web link without a user name, password or tracking codes. Null for anything that isn't a web link. */
export function cleanLink(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  url.username = url.password = "";
  const extra = TRACKING_ON.filter(([site]) => isBlockedSite(url.hostname, [site])).map(([, names]) => names);
  // The rest is kept letter for letter, since rewriting a query can break a link.
  const kept = url.search.slice(1).split("&").filter((part) => {
    const name = part.split("=")[0]!;
    return !TRACKING.test(name) && !extra.some((names) => names.test(name));
  });
  url.search = kept.join("&");
  return url.href.length > MAX_LINK ? null : url.href;
}

/** "example.com", for showing in the box. */
export function siteOf(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// Characters that can't be seen, or that change the order text is shown in, could hide something.
const UNSEEN = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\u{e0000}-\u{e007f}]/gu;

const shorten = (text: string, most: number) => {
  const letters = [...text];
  return letters.length > most ? `${letters.slice(0, most - 1).join("").trim()}…` : text;
};

export function cleanTitle(title: string): string {
  return shorten(title.replace(/\s+/g, " ").replace(UNSEEN, "").trim(), MAX_TITLE);
}

export function cleanQuote(quote: string): string {
  const lines = quote.replace(/\r\n?|[\u2028\u2029\v\f]/g, "\n").replace(/\t/g, " ").replace(UNSEEN, "").split("\n");
  const text = lines.map((l) => l.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  // Some pages, such as Google Docs, report a stray letter instead of what is selected.
  return (text.match(/[\p{L}\p{N}]/gu) ?? []).length < 2 ? "" : shorten(text, MAX_QUOTE);
}

/**
 * What may be shown from a page, or null for nothing. A page that isn't on the web, or is on a blocked
 * site, gives nothing at all. A link or selection that looks like a secret is left out on its own.
 */
export function pageFrom(raw: unknown, blockedSites: string[]): PageInfo | null {
  const v = (raw ?? {}) as Record<string, unknown>;
  const part = (name: string) => (typeof v[name] === "string" ? (v[name] as string).slice(0, MAX_READ) : "");
  const cleaned = cleanLink(part("link"));
  if (!cleaned || isBlockedSite(new URL(cleaned).hostname, blockedSites)) return null;
  // The address as it was is checked too, in case cleaning hid what gives it away.
  const link = linkLooksSecret(cleaned) || linkLooksSecret(part("link")) ? "" : cleaned;
  return keepSafe({ title: part("title"), link, quote: part("quote") });
}

/** The same checks for something that was already in the box or in a capture file. */
export function keepSafe(page: PageInfo | null | undefined): PageInfo | null {
  if (!page) return null;
  const cleaned = page.link && cleanLink(page.link);
  const link = cleaned && !linkLooksSecret(cleaned) ? cleaned : "";
  const title = cleanTitle(page.title);
  const quote = cleanQuote(page.quote);
  const safe = {
    link,
    title: link && !looksSecret(title) ? title : "",
    quote: quoteLooksSecret(quote) ? "" : quote,
  };
  return safe.link || safe.quote ? safe : null;
}

/** What to call a page in a message. */
export function pageName(page: PageInfo | null | undefined): string {
  return page ? page.title || siteOf(page.link) || page.quote.split("\n")[0]! : "";
}

/** The title in the start of a web page's source, or "". */
export function titleIn(html: string): string {
  const raw = html.match(/<title(?:\s[^>]*)?>([^<]*)/i)?.[1] ?? "";
  return cleanTitle(
    raw.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|lt|gt|quot|apos|nbsp|ndash|mdash|hellip|middot|rsquo|lsquo|raquo|laquo));/gi, (all, dec, hex, name) => {
      if (name) return NAMED[name.toLowerCase()]!;
      const code = dec ? Number(dec) : parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    }),
  );
}

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", middot: "·",
  rsquo: "’", lsquo: "‘", raquo: "»", laquo: "«",
};
