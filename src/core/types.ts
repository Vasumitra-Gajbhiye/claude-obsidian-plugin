import type { PageInfo } from "./page";

export type ItemAction = "append" | "create" | "todo" | "ask";

/** Somewhere an item could go. "folder" is a new note that needs a new folder too. */
export interface Place {
  kind: "note" | "new" | "folder" | "todo";
  path: string;
}

/** One thing to file. A capture can hold several. */
export interface FilingItem {
  action: ItemAction;
  /** Vault-relative path of the target note, e.g. "Ideas/Apps.md". For "ask" it is only a suggestion. */
  path: string;
  text: string;
  /** Local ISO date or date-time for to-dos, or "" when there is none. */
  due: string;
  /** Existing notes worth linking from a newly created note. */
  related: string[];
  /** The page this is about. Code adds it to the note, so the model can't change or lose it. */
  page?: PageInfo;
  /** Other places to offer, best first. For "ask" these are the best guesses. Already checked. */
  places: Place[];
  /** Why the plugin decided to ask instead of filing. */
  reason?: string;
}

/** What gets written. Where else it could have gone doesn't matter by then. */
export type NewText = Omit<FilingItem, "places">;

export interface NoteSummary {
  path: string;
  excerpt: string;
}

export interface VaultIndex {
  notes: NoteSummary[];
  folders: string[];
}
