const URL_PATTERN = /\bhttps?:\/\/[^\s<>]+/gi;

export function urlsIn(text: string): string[] {
  return (text.match(URL_PATTERN) ?? []).map((u) => u.replace(/[)\].,;:!?'"]+$/, ""));
}

/** A capture that is only links, with nothing saying what they are for. */
export function isBareLink(text: string): boolean {
  return urlsIn(text).length > 0 && !/[\p{L}\p{N}]/u.test(text.replace(URL_PATTERN, ""));
}
