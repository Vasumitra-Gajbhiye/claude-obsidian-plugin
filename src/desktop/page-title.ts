import { cleanLink, titleIn } from "../core/page";
import { isBlockedSite, isPublicAddress, linkLooksSecret } from "../core/privacy";
import { clearTimeout, setTimeout } from "./timers";

const TIME_MS = 5000;
const MOST_BYTES = 300_000;
const MOST_REDIRECTS = 4;

/** Says nothing about this Mac, its person or this plugin. No cookies, and no page it came from. */
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible)",
  Accept: "text/html",
  "Accept-Language": "en",
  "Accept-Encoding": "identity",
};

/** The checks use these to reach their own made-up site. */
export interface FetchRules {
  isAllowed(address: string): boolean;
  anyPort: boolean;
}
const ORDINARY: FetchRules = { isAllowed: isPublicAddress, anyPort: false };

/** Whether a site may be contacted at all. Asked again for every redirect. */
export function mayFetch(link: string, blockedSites: string[]): boolean {
  return !!cleanLink(link) && !linkLooksSecret(link) && !isBlockedSite(new URL(link).hostname, blockedSites);
}

/** The title of a web page, or "" for any reason at all. */
export async function fetchTitle(link: string, blockedSites: string[], rules = ORDINARY): Promise<string> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIME_MS);
  try {
    let next = link;
    for (let i = 0; i <= MOST_REDIRECTS; i++) {
      if (!mayFetch(next, blockedSites)) return "";
      const answer = await get(new URL(next), rules, stop.signal);
      if (answer.title !== undefined) return answer.title;
      next = new URL(answer.location, next).href;
    }
  } catch {
    // Not logged, because the error would hold the address.
  } finally {
    clearTimeout(timer);
  }
  return "";
}

type Answer = { title: string; location?: undefined } | { title?: undefined; location: string };

function get(url: URL, rules: FetchRules, signal: AbortSignal): Promise<Answer> {
  const dns = require("dns") as typeof import("dns");
  const { isIP } = require("net") as typeof import("net");
  const { request } = require(url.protocol === "https:" ? "https" : "http") as typeof import("https");
  url.username = url.password = url.hash = "";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (url.port && !rules.anyPort) throw new Error("Unusual port.");
  if (isIP(host) && !rules.isAllowed(host)) throw new Error("Private address.");

  // The address that was checked is the one that is used, so a name can't change its meaning in between.
  const lookup = (name: string, options: { all?: boolean }, done: (...a: any[]) => void) => {
    dns.lookup(name, { all: true }, (error, found) => {
      if (error) return done(error);
      if (found.length === 0 || !found.every((f) => rules.isAllowed(f.address))) return done(new Error("Private address."));
      if (options.all) done(null, found);
      else done(null, found[0]!.address, found[0]!.family);
    });
  };
  return new Promise((resolve, reject) => {
    const req = request(url, { headers: HEADERS, lookup: lookup as never, agent: false, signal }, (res) => {
      res.on("error", reject);
      const { location } = res.headers;
      const finish = (answer: Answer) => {
        resolve(answer);
        req.destroy();
      };
      if (location && res.statusCode! >= 300 && res.statusCode! < 400) return finish({ location });
      const type = res.headers["content-type"] ?? "";
      if (res.statusCode !== 200 || !/^(?:text\/html|application\/xhtml)/i.test(type)) return finish({ title: "" });
      const chunks: Buffer[] = [];
      let size = 0;
      const read = () => finish({ title: titleIn(decode(Buffer.concat(chunks).subarray(0, MOST_BYTES), type)) });
      res.on("data", (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        // The title is near the top, so the rest isn't waited for.
        if (size >= MOST_BYTES || Buffer.concat(chunks.slice(-2)).includes("</title")) read();
      });
      res.on("end", read);
    });
    req.on("error", reject);
    req.end();
  });
}

function decode(bytes: Uint8Array, type: string): string {
  const start = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const charset = (type.match(/charset=["']?([\w-]+)/i) ?? start.match(/<meta[^>]+charset=["']?([\w-]+)/i))?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
