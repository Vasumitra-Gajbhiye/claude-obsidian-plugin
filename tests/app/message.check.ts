import { describe, expect, it } from "vitest";
import { capture, clearToast, clickToast, FINDING, pick, toastNow, toastText, type, waiting, WRITING } from "./actions";
import { FEEDER, MARKER, PACKING, useObsidian } from "./made-up-vault";
import { PLUGIN } from "./obsidian";
import { until } from "./page";

const o = useObsidian();
const FEEDER_PATH = "Projects/Bird feeder.md";
const PACKING_PATH = "Trips/Packing.md";

const says = (text: string) => until(text, async () => (await toastNow(o())).includes(text));
const buttons = async () => (await o().toast()).run(() => [...document.querySelectorAll("button")].map((b) => b.textContent));
const plugin = <R>(fn: (p: any) => R) =>
  o().main.run((id, source) => new Function("p", `return (${source})(p)`)((window as any).app.plugins.plugins[id]), PLUGIN, String(fn)) as Promise<Awaited<R>>;

/** Both notes exactly as they began, and no to-do note left behind. */
async function allAsBefore(): Promise<void> {
  await until("every note to be as it was", () =>
    o().read(PACKING_PATH) === PACKING && o().read(FEEDER_PATH) === FEEDER && !o().exists("To Do.md"));
}

describe("one message", () => {
  it("shows the words at once, then where they went, without closing", async () => {
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "sleeping bag", others: [FEEDER_PATH, "To Do"] });
    o().model.thinks(true);
    await clearToast(o());
    await plugin((p) => {
      const win = p.toast.window, hide = win.hide.bind(win), open = win.open.bind(win);
      p.seen = { hidden: 0, opened: 0 };
      win.hide = () => (p.seen.hidden++, hide());
      win.open = () => (p.seen.opened++, open());
    });
    await type(o(), "sleeping bag");
    await says(`“sleeping bag” ✕ ${FINDING}`);
    expect(await plugin((p) => p.toast.window.isVisible())).toBe(true);
    o().model.thinks(false);
    expect(await toastText(o())).toBe("“sleeping bag” Edit ✕ Added to Packing in Trips Undo Move to Bird feeder To Do Other…");
    expect(await plugin((p) => p.seen)).toEqual({ hidden: 0, opened: 0 });
  });

  it("says the words are saved when there is no internet, and files them later", async () => {
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "sleeping bag" });
    const before = o().model.requests().length;
    const connection = (offline: boolean) =>
      o().main.send("Network.emulateNetworkConditions", { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await connection(true);
    try {
      expect(await capture(o(), "sleeping bag")).toContain("Saved. No internet, so it will be filed later.");
      expect(o().model.requests()).toHaveLength(before);
      expect((await waiting(o()))[0]).toContain("sleeping bag");
    } finally {
      await connection(false);
    }
    await plugin(async (p) => {
      for (const f of p.filer.failures.values()) f.retryAt = 0;
      await p.filer.fileWaiting();
    });
    await says("Added to Packing");
  });

  it("adds a second capture underneath", async () => {
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "sleeping bag" });
    await capture(o(), "sleeping bag");
    o().model.willAnswer({ action: "append", path: FEEDER_PATH, text: "wider perch" });
    await type(o(), "wider perch");
    await says("Added to Bird feeder");
    expect(await toastNow(o())).toMatch(/sleeping bag.*Added to Packing.*wider perch.*Added to Bird feeder/);
  });

  it("shows that speech is being written down, and closes if there were no words", async () => {
    await clearToast(o());
    await plugin((p) => p.message.writing(true));
    await says(WRITING);
    await until("it to open", () => plugin((p) => p.toast.window.isVisible()));
    const faded = async () => (await o().toast()).run(() => document.body.classList.contains("before"));
    await until("it to be seen", async () => !(await faded()));
    await plugin((p) => p.message.writing(false));
    expect(await plugin((p) => p.toast.window.isVisible())).toBe(false);
    await until("it to be empty", async () => (await toastNow(o())) === "");
  });

  it("doesn't open after being closed while it was still being drawn", async () => {
    await clearToast(o());
    await plugin((p) => {
      p.message.writing(true);
      p.message.writing(false);
    });
    await new Promise((r) => setTimeout(r, 500));
    expect(await plugin((p) => p.toast.window.isVisible())).toBe(false);
    expect(await toastNow(o())).toBe("");
  });

  it("moves only what is new when it is drawn again", async () => {
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "sleeping bag" });
    await capture(o(), "sleeping bag");
    const moving = async () => (await o().toast()).run(() =>
      document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target !== document.getElementById("rows")).length);
    await until("it to come to rest", async () => (await moving()) === 0);
    await plugin((p) => p.message.draw());
    await new Promise((r) => setTimeout(r, 50));
    expect(await moving()).toBe(0);
  });

  it("stays while the mouse is over it, and goes after", async () => {
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "sleeping bag" });
    await capture(o(), "sleeping bag");
    await plugin((p) => {
      p.toast.mouseIsOver = () => true;
      p.toast.hideIn(50);
    });
    await new Promise((r) => setTimeout(r, 2500));
    expect(await plugin((p) => p.toast.window.isVisible())).toBe(true);
    await plugin((p) => void (p.toast.mouseIsOver = () => false));
    await until("it to close", () => plugin((p) => !p.toast.window.isVisible()));
    await plugin((p) => void delete p.toast.mouseIsOver);
  });
});

describe("one click", () => {
  it("moves from note to note and back, and Undo restores both", async () => {
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "cedar planks", others: [FEEDER_PATH] });
    await capture(o(), "cedar planks");
    await clickToast(o(), "Bird feeder");
    await says("Moved to Bird feeder in Projects Undo Move to Packing Other…");
    expect(o().read(PACKING_PATH)).toBe(PACKING);
    expect(o().read(FEEDER_PATH)).toContain("cedar planks");
    await clickToast(o(), "Packing");
    await says("Moved to Packing");
    expect(o().read(FEEDER_PATH)).toBe(FEEDER);
    await clickToast(o(), "Undo");
    await says("Removed from Packing");
    await allAsBefore();
  });

  it("moves a to-do to a note with its date, removes its reminder, and can put both back", async () => {
    await plugin((p) => {
      p.reminders = [];
      p.data.settings.useReminders = true;
      p.filer.tools.addReminder = async (name: string, due: string) => (p.reminders.push(`add ${name} ${due}`), `id${p.reminders.length}`);
      p.filer.tools.removeReminder = async (id: string) => void p.reminders.push(`remove ${id}`);
    });
    o().model.willAnswer({ action: "todo", text: "paint the feeder", due: "2030-01-31T17:00", others: [FEEDER_PATH] });
    expect(await capture(o(), "paint the feeder on 31 January at 5pm")).toContain("Added to To Do due Thu 31 Jan, 17:00");
    await clickToast(o(), "Bird feeder");
    await says("Moved to Bird feeder");
    expect(o().read(FEEDER_PATH)).toContain("paint the feeder (due 2030-01-31 17:00)");
    expect(o().exists("To Do.md")).toBe(false);
    await clickToast(o(), "To Do");
    await says("Moved to To Do due Thu 31 Jan, 17:00");
    expect(o().read("To Do.md")).toBe("- [ ] paint the feeder (due 2030-01-31 17:00)\n");
    await clickToast(o(), "Undo");
    await says("Removed from To Do");
    await allAsBefore();
    const add = "add paint the feeder 2030-01-31T17:00";
    expect(await plugin((p) => p.reminders)).toEqual([add, "remove id1", add, "remove id3"]);
    await plugin((p) => void (p.data.settings.useReminders = false));
  });

  it("moves a note's text to To Do without making up a date", async () => {
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "buy rope tomorrow", others: ["To Do"] });
    await capture(o(), "buy rope tomorrow");
    await clickToast(o(), "To Do");
    await says("Moved to To Do");
    expect(o().read("To Do.md")).toBe("- [ ] buy rope tomorrow\n");
    await clickToast(o(), "Undo");
    await says("Removed from To Do");
    await allAsBefore();
  });

  it("files something it wasn't sure about, without opening the search", async () => {
    o().model.willAnswer({ action: "ask", path: FEEDER_PATH, text: "the blue one", others: ["To Do", PACKING_PATH] });
    expect(await capture(o(), "the blue one")).toContain("Where should this go? Bird feeder To Do Packing Other…");
    await clickToast(o(), "Packing");
    await says("Added to Packing in Trips Undo Move to Bird feeder To Do Other…");
    expect(o().read(PACKING_PATH)).toContain("- the blue one");
    expect(await o().main.run(() => !!document.querySelector(".prompt"))).toBe(false);
    expect(await waiting(o())).toEqual([]);
    await clickToast(o(), "Undo");
    await says("Removed from Packing");
    await allAsBefore();
  });

  it("corrects each of several items on its own", async () => {
    o().model.willAnswer(
      { action: "append", path: PACKING_PATH, text: "rope", others: [FEEDER_PATH] },
      { action: "append", path: FEEDER_PATH, text: "wider perch", others: [PACKING_PATH] },
      { action: "ask", text: "the red one", others: ["To Do"] },
    );
    await capture(o(), "rope, wider perch, the red one");
    await clickToast(o(), "Bird feeder");
    await says("Moved to Bird feeder");
    expect(o().read(PACKING_PATH)).toBe(PACKING);
    await clickToast(o(), "To Do");
    await until("the to-do", () => o().exists("To Do.md") && o().read("To Do.md") === "- [ ] the red one\n");
    expect(o().read(FEEDER_PATH)).toMatch(/wider perch[^]*rope/);
    for (let left = 3; left > 0; left--) {
      await until("the Undo buttons", async () => (await buttons()).filter((b) => b === "Undo").length === left);
      await clickToast(o(), "Undo");
    }
    await allAsBefore();
  });

  it("works while something else is being filed, and only once however often it is clicked", async () => {
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "cedar planks", others: [FEEDER_PATH] });
    await capture(o(), "cedar planks");
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "tarp" });
    o().model.thinks(true);
    await type(o(), "tarp");
    await says(FINDING);
    const toast = await o().toast();
    await toast.run(() => {
      const button = [...document.querySelectorAll("button")].find((b) => b.textContent === "Bird feeder")!;
      for (let i = 0; i < 3; i++) button.click();
    });
    await says("Moved to Bird feeder");
    expect(await toastNow(o())).toContain(FINDING);
    o().model.thinks(false);
    await says("Added to Packing");
    expect(o().read(FEEDER_PATH).match(/cedar planks/g)).toHaveLength(1);
    expect(o().read(PACKING_PATH)).not.toContain("cedar planks");
  });
});

describe("when things changed in the meantime", () => {
  const change = (path: string, text: string | null) =>
    o().main.run(async (p, t) => {
      const { vault } = (window as any).app;
      const file = vault.getFileByPath(p);
      if (t === null) await vault.delete(file);
      else if (file) await vault.modify(file, t);
      else await vault.create(p, t);
    }, path, text);

  it("leaves edited text alone and makes no second copy", async () => {
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "cedar planks", others: [FEEDER_PATH] });
    await capture(o(), "cedar planks");
    const edited = o().read(PACKING_PATH).replace("cedar planks", "ten cedar planks");
    await change(PACKING_PATH, edited);
    await clickToast(o(), "Bird feeder");
    await says("edited since, so it was left alone");
    expect(o().read(PACKING_PATH)).toBe(edited);
    expect(o().read(FEEDER_PATH)).toBe(FEEDER);
  });

  it("doesn't bring back a place that has been deleted", async () => {
    await change("Projects/Boat.md", "A boat.\n");
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "cedar planks", others: ["Projects/Boat.md"] });
    await capture(o(), "cedar planks");
    await change("Projects/Boat.md", null);
    await clickToast(o(), "Boat");
    await says("That place is no longer there");
    expect(await buttons()).not.toContain("Boat");
    expect(o().exists("Projects/Boat.md")).toBe(false);
    expect(o().read(PACKING_PATH)).toContain("cedar planks");
  });
});

describe("privacy and folders", () => {
  it("never offers or sends a private or ignored place", async () => {
    const hidden = [`Secrets/Hidden ${MARKER}.md`, `Archive/Old ${MARKER}.md`, "Secrets/New.md"];
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "rope", others: hidden });
    expect(await capture(o(), "rope")).toContain("Move to Other…");
    o().model.willAnswer({ action: "ask", path: hidden[1], text: "the blue one", others: [hidden[0]!] });
    expect(await capture(o(), "the blue one")).toContain("Where should this go? Other…");
    expect(o().model.requests().join()).not.toContain(MARKER);
    await clickToast(o(), "Other…");
    await pick(o(), "Packing");
    await says("Added to Packing");
  });

  it("makes a new folder only when that button is clicked", async () => {
    o().model.willAnswer({ action: "create", path: "Garden/Roses.md", text: "plant roses", others: ["Shed/Tools.md"] });
    await capture(o(), "plant roses");
    expect(o().exists("Garden")).toBe(false);
    expect(await buttons()).toEqual(["Edit", "✕", "New folder: Garden / Roses", "Other…"]);
    await clickToast(o(), "New folder: Garden / Roses");
    await says("New note Roses in Garden");
    expect(o().read("Garden/Roses.md")).toContain("plant roses");
  });

  it("Edit on typed words files the corrected ones instead, still as typed", async () => {
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "cedar planks", others: [FEEDER_PATH] });
    await capture(o(), "cedar planks");
    await clickToast(o(), "Bird feeder");
    await says("Moved to Bird feeder");
    await clickToast(o(), "Edit");
    const box = await o().box();
    await until("the words in the box", () => box.run(() => document.querySelector("textarea")!.value === "cedar planks"));
    o().model.willAnswer({ action: "append", path: PACKING_PATH, text: "oak planks" });
    await box.run(() => {
      const input = document.querySelector("textarea")!;
      input.value = "oak planks";
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    await says("“oak planks” Edit ✕ Added to Packing");
    expect(await toastNow(o())).not.toContain("cedar");
    expect(o().read(FEEDER_PATH)).toBe(FEEDER);
  });
});
