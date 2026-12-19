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
  /** Whether the page in front comes along when the box opens. */
  readPages: boolean;
  /** By name or bundle id. Nothing is read while one of these is in front. */
  blockedApps: string[];
  blockedSites: string[];
  /** Whether a link pasted on its own gets its page's title, which contacts that site. */
  fetchTitles: boolean;
  /** A program to ask instead of the browser. Only the checks set this. */
  pageReader: string;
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
  readPages: true,
  blockedApps: ["1Password", "Bitwarden", "Passwords", "Keychain Access", "LastPass", "Dashlane", "KeePassXC"],
  blockedSites: [
    // Password managers
    "1password.com", "1password.eu", "1password.ca", "bitwarden.com", "bitwarden.eu", "lastpass.com", "dashlane.com",
    "keepersecurity.com", "nordpass.com", "pass.proton.me", "passwords.google.com",
    // Signing in
    "accounts.google.com", "myaccount.google.com", "account.apple.com", "appleid.apple.com", "idmsa.apple.com",
    "login.microsoftonline.com", "login.live.com", "account.microsoft.com",
    // Money
    "paypal.com", "wise.com", "revolut.com", "chase.com", "bankofamerica.com", "wellsfargo.com", "citi.com",
    "capitalone.com", "americanexpress.com", "hsbc.com", "hsbc.co.uk", "barclays.co.uk", "lloydsbank.com",
  ],
  fetchTitles: true,
  pageReader: "",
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
