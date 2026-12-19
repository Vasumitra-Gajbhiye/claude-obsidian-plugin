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
const URL_WITH_KEY = /[?&](?:api_?key|access_token|token|secret|password|signature)=[^&\s]{8,}/i;
const URLS = /\bhttps?:\/\/\S+/gi;

/** Best-effort check for passwords, keys, backup codes and card numbers. */
export function looksSecret(text: string): boolean {
  if (KNOWN_KEYS.test(text) || LABELLED.test(text) || LABELLED_DIGITS.test(text)) return true;
  if (URL_WITH_KEY.test(text)) return true;

  const plain = text.replace(URLS, " ");
  if ((plain.match(/\b(?:\d[ -]?){13,19}\b/g) ?? []).some(isCardNumber)) return true;
  if (plain.split(/\s+/).some(isRandomToken)) return true;

  // Several lines that are nothing but codes, as in a list of 2FA backup codes.
  const codes = plain
    .split("\n")
    .filter((l) => /^\s*(?:\d+[.)]\s+)?(?=[\w -]*\d)[a-z0-9]{4,8}(?:[ -]?[a-z0-9]{4,8})\s*$/i.test(l));
  return codes.length >= 3;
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
