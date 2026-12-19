/**
 * Node's timers. The browser's own run up to a second late while another app covers Obsidian's window,
 * which is exactly when the hotkey is used, and too late to tell a tap from a hold.
 */
const timers = require("timers") as typeof import("timers");
export const { setTimeout, clearTimeout, setInterval, clearInterval } = timers;
export type Timer = NodeJS.Timeout;
