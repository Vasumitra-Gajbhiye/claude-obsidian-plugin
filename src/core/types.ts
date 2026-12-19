export type ItemAction = "append" | "create" | "todo" | "ask";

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
  /** Why the plugin decided to ask instead of filing. */
  reason?: string;
}

export interface NoteSummary {
  path: string;
  excerpt: string;
}

export interface VaultIndex {
  notes: NoteSummary[];
  folders: string[];
}
