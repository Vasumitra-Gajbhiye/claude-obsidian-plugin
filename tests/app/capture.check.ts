import { describe, expect, it } from "vitest";
import { boxIsOpen, capture, openBox, retryNow, waiting } from "./actions";
import { PACKING, useObsidian } from "./made-up-vault";
import { HOTKEY } from "./obsidian";
import { until } from "./page";

const o = useObsidian();

describe("capture", () => {
  it("holds the hotkey", async () => {
    const held = await o().main.run((key) => {
      return (window as any).require("electron").remote.globalShortcut.isRegistered(key);
    }, HOTKEY);
    expect(held).toBe(true);
  });

  it("adds to a note in that note's own style, then clears up", async () => {
    o().model.willAnswer({ action: "append", path: "Trips/Packing.md", text: "sleeping bag" });
    expect(await capture(o(), "sleeping bag")).toContain("Added to Packing");
    expect(o().read("Trips/Packing.md")).toMatch(/^- tent\n- stove\n- torch\n- sleeping bag %%\d{4}-\d\d-\d\d%%\n$/);
    expect(await waiting(o())).toEqual([]);
    expect(await boxIsOpen(o())).toBe(false);
  });

  it("files unrelated thoughts separately, including a to-do and a new note", async () => {
    o().model.willAnswer(
      { action: "todo", text: "call the plumber", due: "2030-01-31" },
      { action: "create", path: "Projects/Kite.md", text: "build a kite", related: ["Projects/Bird feeder.md"] },
    );
    const message = await capture(o(), "call the plumber on 31 January, and build a kite");
    expect(message).toContain("Added to To Do");
    expect(message).toContain("New note Kite in Projects");
    expect(o().read("To Do.md")).toContain("- [ ] call the plumber (due 2030-01-31)");
    expect(o().read("Projects/Kite.md")).toContain("Related: [[Projects/Bird feeder]]");
  });

  it("closes on Esc and keeps the unsent text", async () => {
    const box = await openBox(o());
    await box.run(() => {
      document.querySelector("textarea")!.value = "half a thought";
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    await until("the box to close", async () => !(await boxIsOpen(o())));
    expect(await box.run(() => document.querySelector("textarea")!.value)).toBe("half a thought");
    expect(await waiting(o())).toEqual([]);
  });
});

describe("when the model fails", () => {
  it("keeps the capture, and files it once when tried again", async () => {
    expect(await capture(o(), "sleeping bag")).toContain("Saved, but not filed yet");
    expect((await waiting(o()))[0]).toContain("sleeping bag");
    expect(o().read("Trips/Packing.md")).toBe(PACKING);

    o().model.willAnswer({ action: "append", path: "Trips/Packing.md", text: "sleeping bag" });
    await retryNow(o());
    await retryNow(o());
    expect(o().read("Trips/Packing.md").match(/sleeping bag/g)).toHaveLength(1);
    expect(await waiting(o())).toEqual([]);
  });
});
