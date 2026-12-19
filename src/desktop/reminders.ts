import { run } from "./run";

const ADD = `function run([name, day, time, body]) {
  const app = Application("Reminders");
  const [y, m, d] = day.split("-").map(Number);
  const [h, min] = (time || "0:0").split(":").map(Number);
  const date = new Date(y, m - 1, d, h, min);
  const when = time ? { dueDate: date, remindMeDate: date } : { alldayDueDate: date };
  const reminder = app.Reminder({ name, ...when, ...(body ? { body } : {}) });
  app.defaultList().reminders.push(reminder);
  return reminder.id();
}`;

const REMOVE = `function run([id]) {
  Application("Reminders").reminders.byId(id).delete();
}`;

// Long enough to answer the permission prompt macOS shows the first time.
const TIMEOUT_MS = 60_000;

/** Adds to the default Reminders list and returns the new reminder's id. `notes` go under its name. */
export async function addReminder(name: string, due: string, notes = ""): Promise<string> {
  const [day = "", time = ""] = due.split("T");
  return (await script(ADD, [name, day, time, notes])).trim();
}

export async function removeReminder(id: string): Promise<void> {
  await script(REMOVE, [id]);
}

function script(source: string, args: string[]): Promise<string> {
  return run("/usr/bin/osascript", ["-l", "JavaScript", "-e", source, ...args], { timeoutMs: TIMEOUT_MS });
}
