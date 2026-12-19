import type { PageInfo } from "./core/page";

export interface Settings {
  hotkey: string;
  model: string;
  /** Full path to the command-line tool, or "" to look in the usual places. */
  binary: string;
  blockedFolders: string[];
  ignoredFolders: string[];
  hints: string;
  todoNote: string;
  capturesFolder: string;
  addDates: boolean;
  useReminders: boolean;
  voice: boolean;
  /** Which microphone to use, or "" for the one the Mac is using. */
  microphone: string;
  /** How long the speech model stays in memory after it was last used. */
  idleMinutes: number;
}

export const DEFAULT_SETTINGS: Settings = {
  hotkey: "Alt+Space",
  model: "haiku",
  binary: "",
  blockedFolders: ["Bookmarks", "Passwords", "Secrets"],
  ignoredFolders: ["Archive"],
  hints: "",
  todoNote: "To Do.md",
  capturesFolder: "Captures",
  addDates: true,
  useReminders: true,
  voice: true,
  microphone: "",
  idleMinutes: 10,
};

/** One change made to the vault, kept so it can be undone or moved. */
export interface LogEntry {
  id: string;
  at: string;
  captureFile: string;
  text: string;
  path: string;
  kind: "append" | "create" | "todo";
  added: string;
  /** The page that was filed with it, so that it moves along. */
  page?: PageInfo;
  /** The date of a to-do, kept when it is moved to a note so it can come back. */
  due?: string;
  reminderId?: string;
  /** Set when the note itself was made for this, so undoing takes it away again. */
  madeNote?: boolean;
  undone?: boolean;
  /** Where the person moved it to, so later versions can learn from corrections. */
  movedTo?: string;
}

export interface PluginData {
  settings: Settings;
  log: LogEntry[];
}
