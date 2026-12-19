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
