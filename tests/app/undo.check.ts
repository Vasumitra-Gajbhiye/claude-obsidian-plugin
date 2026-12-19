import { describe, expect, it } from "vitest";
import { capture, clickToast, pick, toastText } from "./actions";
import { PACKING, useObsidian } from "./made-up-vault";
import { until } from "./page";

const o = useObsidian();

describe("undo and move", () => {
  it("undo puts the note back exactly as it was", async () => {
    o().model.willAnswer({ action: "append", path: "Trips/Packing.md", text: "sleeping bag" });
    await capture(o(), "sleeping bag");
    await clickToast(o(), "Undo");
    await until("the undo", () => o().read("Trips/Packing.md") === PACKING);
  });

  it("undo removes a note it created", async () => {
    o().model.willAnswer({ action: "create", path: "Projects/Boat.md", text: "build a boat" });
    await capture(o(), "build a boat");
    expect(o().exists("Projects/Boat.md")).toBe(true);
    await clickToast(o(), "Undo");
    await until("the note to go", () => !o().exists("Projects/Boat.md"));
  });

  it("undo leaves text alone once it has been edited", async () => {
    o().model.willAnswer({ action: "append", path: "Trips/Packing.md", text: "sleeping bag" });
    await capture(o(), "sleeping bag");
    const edited = o().read("Trips/Packing.md").replace("sleeping bag", "two sleeping bags");
    await o().main.run(async (text) => {
      const { vault } = (window as any).app;
      await vault.modify(vault.getFileByPath("Trips/Packing.md"), text);
    }, edited);
    await clickToast(o(), "Undo");
    await until("the message", async () => (await toastText(o())).includes("left alone"));
    expect(o().read("Trips/Packing.md")).toBe(edited);
  });

  it("move takes the text to another note", async () => {
    o().model.willAnswer({ action: "append", path: "Trips/Packing.md", text: "cedar planks" });
    await capture(o(), "cedar planks");
    await clickToast(o(), "Other…");
    await pick(o(), "Bird feeder");
    await until("the move", () => o().read("Trips/Packing.md") === PACKING);
    expect(o().read("Projects/Bird feeder.md")).toContain("cedar planks");
  });
});
