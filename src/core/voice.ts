/** The speech model expects this many samples a second. */
export const SAMPLE_RATE = 16_000;

/** Wraps samples between -1 and 1 as a mono 16-bit WAV file. */
export function wav(chunks: Float32Array[]): Uint8Array<ArrayBuffer> {
  const length = chunks.reduce((n, c) => n + c.length, 0);
  const view = new DataView(new ArrayBuffer(44 + length * 2));
  const word = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, length * 2, true);
  let at = 44;
  for (const chunk of chunks) {
    for (const s of chunk) {
      view.setInt16(at, Math.max(-1, Math.min(1, s)) * 0x7fff, true);
      at += 2;
    }
  }
  return new Uint8Array(view.buffer);
}

/** How loud a piece of sound is, from 0 to 1, on a scale that suits a level meter. */
export function loudness(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  const power = samples.reduce((sum, s) => sum + s * s, 0) / samples.length;
  const decibels = 10 * Math.log10(power + 1e-10);
  return Math.max(0, Math.min(1, (decibels + 60) / 45));
}

const FILLER = new Set(["um", "umm", "uh", "uhh", "uhm", "er", "erm", "ah", "hmm", "mm", "mhm", "you", "know", "like", "so", "well"]);

export function isFiller(word: string): boolean {
  return FILLER.has(word.toLowerCase());
}

/** Nothing worth filing: silence, or only "um". */
export function saidNothing(text: string): boolean {
  return (text.match(/[\p{L}\p{N}]+/gu) ?? []).every(isFiller);
}

/** Signs that someone changed their mind half way, as in "Friday, no, Saturday". */
export const CORRECTION =
  /[,.] no\b|\bno[,.]|\b(?:nope|no wait|wait|sorry|actually|or rather|scratch that|i mean|i meant|make that)\b/i;

const MAX_HINTS = 150;

/** Everyday words that are newer than the Mac's word list. */
const MODERN = new Set(
  ("app blog browser chatbot checklist codebase dashboard database dataset desktop download email emoji feedback firmware " +
    "freelance hackathon hashtag homepage inbox internet internship iphone laptop login lifestyle macbook meme metadata " +
    "microservice mindset offline online password playlist plugin podcast roadmap screenshot selfie shortcut signup " +
    "smartphone software spreadsheet startup storyboard timeline timetable todo tutorial upload username video voicemail " +
    "website webpage whiteboard wifi wishlist workflow workout worksheet workspace youtube").split(" "),
);

/** Shorter names sound too much like parts of other words. */
const MIN_HINT = 5;

/**
 * Words from note titles that a speech model is unlikely to know, such as names. Ordinary words are
 * left out on purpose: listening hard for "Emily" turns "email" into it.
 */
export function hintWords(titles: string[], dictionary: Set<string>): string[] {
  const listed = (w: string) => dictionary.has(w) || MODERN.has(w);
  const known = (w: string) => listed(w) || (w.endsWith("s") && listed(w.slice(0, -1))) || ENDINGS.some((e) => hasStem(w, e, dictionary));
  const found = new Map<string, string>();
  for (const word of titles.flatMap((t) => t.match(/\p{L}[\p{L}'’]+/gu) ?? [])) {
    const lower = word.toLowerCase();
    if (word.length < MIN_HINT) continue;
    if (!known(lower) && !found.has(lower)) found.set(lower, word);
  }
  return [...found.values()].slice(0, MAX_HINTS);
}

const ENDINGS = ["es", "ed", "ing", "ly", "er", "ers"];

function hasStem(word: string, ending: string, dictionary: Set<string>): boolean {
  if (!word.endsWith(ending)) return false;
  const stem = word.slice(0, -ending.length);
  return stem.length > 2 && (dictionary.has(stem) || dictionary.has(`${stem}e`) || dictionary.has(stem.slice(0, -1)));
}
