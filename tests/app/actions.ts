import { expect } from "vitest";
import { PLUGIN, type TestObsidian } from "./obsidian";
import { until, type Page } from "./page";

/** The things a person does, done through the same windows and buttons. */

/** Both windows are made see-through before anything shows in them. */
export async function openWindows(o: TestObsidian): Promise<void> {
  await o.main.run(async (id) => {
    const { box, toast } = (window as any).app.plugins.plugins[id];
    await Promise.all([box.prepare(), toast.window.ready()]);
  }, PLUGIN);
  await o.keepOutOfTheWay();
}

export async function openBox(o: TestObsidian): Promise<Page> {
  await openWindows(o);
  await o.main.run((id) => (window as any).app.commands.executeCommandById(`${id}:capture`), PLUGIN);
  const box = await o.box();
  await until("the box to show", () => boxIsOpen(o));
  return box;
}

export function boxIsOpen(o: TestObsidian): Promise<boolean> {
  return o.main.run((id) => (window as any).app.plugins.plugins[id].box.window.isVisible(), PLUGIN);
}

export async function closeBox(o: TestObsidian): Promise<void> {
  await (await o.box()).run(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  await until("the box to close", async () => !(await boxIsOpen(o)));
}

export async function type(o: TestObsidian, text: string): Promise<Page> {
  const box = await openBox(o);
  await box.run((value) => {
    const input = document.querySelector("textarea")!;
    input.value = value;
    input.dispatchEvent(new Event("input"));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  }, text);
  return box;
}

/** Types something and waits for it to be filed or asked about. Returns the corner message. */
export async function capture(o: TestObsidian, text: string, ms?: number): Promise<string> {
  await clearToast(o);
  await type(o, text);
  return toastText(o, ms);
}

export async function clearToast(o: TestObsidian): Promise<void> {
  await o.main.run((id) => {
    const { message, toast } = (window as any).app.plugins.plugins[id];
    message.captures = [];
    toast.hide();
    return toast.window.call("show", []);
  }, PLUGIN);
}

/** What the corner message says once nothing is still being filed. */
export async function toastText(o: TestObsidian, ms = 10_000): Promise<string> {
  return until("the corner message", async () => {
    const text = await toastNow(o);
    return text.includes(FINDING) || text.includes(WRITING) ? "" : text;
  }, ms);
}

export const FINDING = "Finding a place for it";
export const WRITING = "Writing down what you said";

export async function toastNow(o: TestObsidian): Promise<string> {
  return (await o.toast()).run(() => document.getElementById("rows")!.innerText.replace(/\s+/g, " ").trim());
}

export async function clickToast(o: TestObsidian, label: string): Promise<void> {
  const toast = await o.toast();
  const clicked = await toast.run((l) => {
    const button = [...document.querySelectorAll("button")].find((b) => b.textContent === l);
    button?.click();
    return !!button;
  }, label);
  expect(clicked, `a button called ${label}`).toBe(true);
}

/** Chooses a note in the picker that Obsidian shows. */
export async function pick(o: TestObsidian, name: string): Promise<void> {
  await until("the note picker", () => o.main.run(() => !!document.querySelector(".prompt-input")));
  await o.main.run((value) => {
    const input = document.querySelector<HTMLInputElement>(".prompt-input")!;
    input.value = value;
    input.dispatchEvent(new Event("input"));
  }, name);
  await until(`${name} in the picker`, () =>
    o.main.run((value) => {
      const first = document.querySelector<HTMLElement>(".prompt .suggestion-item");
      if (!first?.innerText.includes(value)) return false;
      first.click();
      return true;
    }, name),
  );
}

/** Captures still waiting, as their file contents. */
export function waiting(o: TestObsidian): Promise<string[]> {
  return o.main.run(async () => {
    const { vault } = (window as any).app;
    const files = vault.getFiles().filter((f: any) => f.path.startsWith("Captures/"));
    // Obsidian can still list a file for a moment after it has gone.
    const texts = await Promise.all(files.map((f: any) => vault.read(f).catch(() => "")));
    return texts.filter(Boolean);
  });
}

/** Skips the wait before a failed capture is tried again. */
export async function retryNow(o: TestObsidian): Promise<void> {
  await o.main.run(async (id) => {
    const { filer } = (window as any).app.plugins.plugins[id];
    for (const failure of filer.failures.values()) failure.retryAt = 0;
    await filer.fileWaiting();
  }, PLUGIN);
}
