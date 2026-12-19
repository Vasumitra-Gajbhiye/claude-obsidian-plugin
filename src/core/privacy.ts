/** True when `path` is one of `folders` or sits inside one. Case-insensitive, like macOS. */
export function isInside(path: string, folders: string[]): boolean {
  const p = clean(path);
  return folders.some((f) => {
    const folder = clean(f);
    return folder !== "" && (p === folder || p.startsWith(folder + "/"));
  });
}

function clean(path: string): string {
  return path
    .normalize("NFC")
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s !== "" && s !== ".")
    .join("/")
    .toLowerCase();
}

const KNOWN_KEYS =
  /\b(?:sk|pk|rk)[-_][A-Za-z0-9_-]{12,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_\w{20,}|\bxox[a-z]-[\w-]{10,}|\bAIza[\w-]{20,}|\bAKIA[A-Z0-9]{12,}|\beyJ[\w-]{10,}\.[\w-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY/;

// "wifi password is hunter2", "PIN: 4821". The value must follow directly.
const LABELLED =
  /\b(?:password|passwd|passcode|pwd|api[ _-]?key|secret[ _-]?key|access[ _-]?token|client[ _-]?secret|recovery code|backup code|cvv)s?\b\s*(?:is\b|[:=])\s*\S+/i;
const LABELLED_DIGITS = /\b(?:pin|otp|upi pin|atm pin)\b\s*(?:is\b|[:=]|-)?\s*\d{3,8}\b/i;

// Speech has no punctuation to go by, so "my password for the wifi is tiger one two three" counts, but
// "the password for the wifi is too weak" doesn't.
const SECRET_NAME = "(?:pass ?word|pass ?code|pass ?phrase|api key|secret key|access token|recovery code|backup code|security code|cvv)";
const ABOUT_IT =
  "(?:not|no|too|very|so|really|still|also|now|always|never|wrong|weak|strong|old|new|long|short|safe|saved|stored|written|kept|expired|expiring|needed|required|missing|incorrect|about|being|going|gone|due|broken|hard|easy|important|in|on|at|with|under|the|a|an|something|what|how|why|when|where|because|and|or|for|to)\\b";
const SPOKEN = new RegExp(`\\b${SECRET_NAME}s? (?:for|to|of|on) (?:[\\w'’-]+ ){1,5}?(?:is|equals)[:,]? (?!${ABOUT_IT})\\S`, "i");
const DIGIT = "(?:(?:double |triple )?(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)|\\d+)";
const DIGITS = `${DIGIT}(?:[\\s,-]+${DIGIT}){2,}`;
// "PIN is four eight two one", "the OTP for the bank is 5 5 1 2", "password tiger one two three".
const SPOKEN_DIGITS = new RegExp(
  `\\b(?:${SECRET_NAME}|pin|otp|one[- ]time code)s?(?: (?:code|number))?[:,]?(?: [\\w'’-]+){0,6}?[:,]? ${DIGITS}\\b`,
  "i",
);
const URL_WITH_KEY = /[?&](?:api_?key|access_token|token|secret|password|signature)=[^&\s]{8,}/i;
const URLS = /\bhttps?:\/\/\S+/gi;

/** Best-effort check for passwords, keys, backup codes and card numbers. */
export function looksSecret(text: string): boolean {
  if (KNOWN_KEYS.test(text) || LABELLED.test(text) || LABELLED_DIGITS.test(text)) return true;
  if (SPOKEN.test(text) || SPOKEN_DIGITS.test(text) || URL_WITH_KEY.test(text)) return true;

  const plain = spokenDigits(text.replace(URLS, " "));
  if ((plain.match(/\b(?:\d[ -]?){13,19}\b/g) ?? []).some(isCardNumber)) return true;
  if (plain.split(/\s+/).some(isRandomToken)) return true;

  // Several lines that are nothing but codes, as in a list of 2FA backup codes.
  const codes = plain
    .split("\n")
    .filter((l) => /^\s*(?:\d+[.)]\s+)?(?=[\w -]*\d)[a-z0-9]{4,8}(?:[ -]?[a-z0-9]{4,8})\s*$/i.test(l));
  return codes.length >= 3;
}

const DIGIT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

/** Writes a long run of spoken digits as numbers, so a card number read aloud is checked like a typed one. */
function spokenDigits(text: string): string {
  return text.replace(/\b(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)\b[\s,-]*){13,}/gi, (run) =>
    run.toLowerCase().match(/[a-z]+/g)!.map((w) => (w === "oh" ? 0 : DIGIT_WORDS.indexOf(w))).join("") + " ",
  );
}

function isRandomToken(word: string): boolean {
  if (word.length < 24 || !/^[\w+/=-]+$/.test(word)) return false;
  return /\d/.test(word) && /[a-z]/i.test(word) && new Set(word).size >= 12;
}

function isCardNumber(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19 || new Set(digits).size < 2) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1 && (d *= 2) > 9) d -= 9;
    sum += d;
  }
  return sum % 10 === 0;
}

/** Names of things in a link that let whoever has it in, or stand in for a password. */
const KEY_NAME =
  "(?:[\\w-]*[_-])?(?:token|auth|authkey|api[_-]?key|access[_-]?key(?:[_-]?id)?|awsaccesskeyid|secret|pass(?:word|wd|code)?|pwd|sig|signature|jwt|hmac|credentials?|otp|pin|session[_-]?id|sessid|phpsessid|jsessionid|oobcode|key-pair-id|saml(?:response|request)|assertion|magic(?:[_-]?link)?)|\\w*token";
const KEY_IN_LINK = new RegExp(`[?&#;/](?:${KEY_NAME})=[^&#;\\s]{4,}`, "i");
/** These are often harmless, so they count only with a value that looks made up by a computer. */
const MAYBE_KEY = /[?&#;](?:key|code|hash|ticket|sid|session|invite|verification|verify|confirm(?:ation)?|activation|nonce|st|t|k|s|h|id|u|data|payload)=([^&#;\s]+)/gi;
/** Words in the address of a page that logs someone in, resets something or accepts an invitation. */
const DOOR =
  /^(?:reset|resets|password|passwords|passwd|forgot|magic|verify|verification|confirm|confirmation|activate|activation|login|signin|signup|logon|auth|oauth|oauth2|sso|token|tokens|invite|invites|invitation|invitations|recover|recovery|unlock|unsubscribe|session|sessions|callback|otp|onetime|webhook|webhooks|hooks|private|send|secret|secrets|access|join|email|welcome)$/i;
const DOOR_PAIR = /(?:^|[-_.])(?:sign|log)[-_](?:in|on|up)(?:$|[-_.])|one[-_]time/i;

/** Letters and digits in no readable order, such as a login token. A readable page name doesn't count. */
function looksMadeUp(text: string, least = 16): boolean {
  if (text.length < least || !/^[\w+/=.~:-]+$/.test(text)) return false;
  if (/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(text)) return true;
  const parts = text.split(/[-_.~]/).filter(Boolean);
  const words = parts.filter((p) => /^(?:[A-Z]?[a-z]+|[A-Z]+|\d{1,4})$/.test(p)).length;
  if (parts.length > 2 && words / parts.length >= 0.6) return parts.some((p) => p.length >= least && looksMadeUp(p, least));
  const changes = text.match(/[a-z][A-Z]|[A-Z][a-z]|[A-Za-z]\d|\d[A-Za-z]/g)?.length ?? 0;
  return changes >= 3 && new Set(text).size >= 8;
}

/** A link that could let someone in: login and reset links, signed links, and ones with a key in them. */
export function linkLooksSecret(link: string): boolean {
  const forms = [link];
  // A link can hold another one, written in code.
  for (let i = 0; i < 3; i++) {
    const next = decoded(forms[forms.length - 1]!);
    if (next === forms[forms.length - 1]) break;
    forms.push(next);
  }
  return forms.some((f) => KEY_IN_LINK.test(f) || looksSecret(f) || [...f.matchAll(MAYBE_KEY)].some(isKeyValue)) ||
    forms.some(leadsIn);
}

function isKeyValue([all, value]: RegExpMatchArray): boolean {
  // One-letter and very common names need a much longer value: "v", "id" and "t" are everywhere.
  const common = /^[?&#;](?:t|k|s|h|id|u|st|data|payload)=/i.test(all);
  return looksMadeUp(value!, common ? 80 : 16);
}

/** A long code in an address that also has a word like "reset", or a key after the "#". */
function leadsIn(link: string): boolean {
  const [, host = "", rest = ""] = link.match(/^https?:\/\/([^/?#]*)([\s\S]*)$/i) ?? [];
  const [address = "", ...after] = rest.split("#");
  const fragment = after.join("#");
  if (/\/bot\d+:[\w-]{20,}/.test(address)) return true;
  // Login tokens often start like this, which is how "{" looks once it is coded.
  if (/[/?&=#]eyJ[\w-]{15,}/.test(rest)) return true;
  // Some sites put the key to a file or message after the "#".
  const key = fragment.replace(/^[!/]+/, "");
  if (!/^(?:[a-z]+-)?[\da-f]+$/i.test(key) && !/[/=]/.test(key.replace(/=+$/, "")) && looksMadeUp(key, 20)) return true;

  const segments = `${address}/${fragment}`.split(/[/?&=#!;]/).filter(Boolean);
  const isDoor = (s: string) => DOOR_PAIR.test(s) || s.split(/[-_.]/).some((w) => DOOR.test(w));
  const doors = host.split(".").some(isDoor) || segments.some((s) => isDoor(s) && !looksMadeUp(s));
  return segments.some((s, i) => {
    const before = segments[i - 1] ?? "";
    // A version of a file or project, which anyone can be given.
    if (/^(?:commits?|blob|tree|raw|compare|blame|pull|d)$/.test(before)) return false;
    if (/^private-[\da-f]{16,}$/i.test(s)) return true;
    if (isDoor(before) && !looksMadeUp(before) && /^(?=.*\d)[A-Za-z\d]{6,}$/.test(s)) return true;
    return doors && looksMadeUp(s);
  });
}

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** The same check for selected text, which can also be a single password or a one-time code. */
export function quoteLooksSecret(text: string): boolean {
  if (looksSecret(text) || (text.match(URLS) ?? []).some(linkLooksSecret)) return true;
  if (/^\d[\d -]{3,9}$/.test(text) && !/^(?:19|20)\d\d$/.test(text)) return true;
  return /^\S{8,}$/.test(text) && !/^https?:/i.test(text) && /\d/.test(text) && /[a-z]/i.test(text) && /[A-Z]|[^\w.,-]/.test(text);
}

/** Whether a site is one of these or part of one: "bank.com" covers "www.bank.com", not "notbank.com". */
export function isBlockedSite(host: string, sites: string[]): boolean {
  const h = hostOf(host);
  return sites.some((s) => {
    const site = hostOf(s).replace(/^www\./, "");
    return site !== "" && (h === site || h.endsWith(`.${site}`));
  });
}

/** Reads "https://www.bank.com/login", "*.bank.com" and "Bank.com." alike. */
function hostOf(site: string): string {
  const name = site.trim().replace(/^[a-z]+:\/\//i, "").replace(/^\*?\./, "");
  try {
    return new URL(`http://${name}`).hostname.replace(/\.$/, "");
  } catch {
    return "";
  }
}

/** False for addresses on this Mac or a home or office network, and for anything unusual. */
export function isPublicAddress(address: string): boolean {
  const four = address.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)?.slice(1).map(Number);
  if (four) {
    const [a, b, c] = four as [number, number, number, number];
    if (four.some((n) => n > 255) || a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if ((a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32)) return false;
    if ((a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) || (a === 198 && (b === 18 || b === 19))) return false;
    return !((a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113));
  }
  // Only ordinary internet addresses start with 2 or 3. 2001:0 and 2002 can wrap a private one.
  return /^[23][\da-f]{3}:/i.test(address) && !/^(?:2002|2001:0*db8|2001:0{0,4}):/i.test(address);
}
