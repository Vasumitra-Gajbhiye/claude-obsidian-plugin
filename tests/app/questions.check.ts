import { describe, expect, it } from "vitest";
import { capture, clickToast, waiting } from "./actions";
import { FEEDER, useObsidian } from "./made-up-vault";
import { PLUGIN } from "./obsidian";
import { until } from "./page";

const o = useObsidian();

describe("questions", () => {
  it("asks when unsure, and files where it is told", async () => {
    o().model.willAnswer({ action: "ask", path: "Projects/Bird feeder.md", text: "the blue one" });
    expect(await capture(o(), "the blue one")).toContain("Where should this go? Bird feeder Other…");
    expect(o().read("Projects/Bird feeder.md")).toBe(FEEDER);
    expect(await waiting(o())).toHaveLength(1);
    await until("the status bar", () => o().main.run(() => document.body.innerText.includes("1 capture needs you")));

    await clickToast(o(), "Bird feeder");
    await until("it to be filed", () => o().read("Projects/Bird feeder.md").includes("the blue one"));
    await until("the capture to be cleared", async () => (await waiting(o())).length === 0);
  });

  it("asks about a bare link, and before making a folder", async () => {
    o().model.willAnswer({ action: "append", path: "Projects/Bird feeder.md", text: "https://example.com/" });
    expect(await capture(o(), "https://example.com/")).toContain("What is this link for? Bird feeder Other…");
    o().model.willAnswer({ action: "create", path: "Garden/Roses.md", text: "plant roses" });
    expect(await capture(o(), "plant roses")).toContain("Create a new folder called \"Garden\"? New folder: Garden / Roses Other…");
    expect(o().exists("Garden")).toBe(false);
  });

  it("lists waiting captures and discards them", async () => {
    await o().main.run((id) => (window as any).app.commands.executeCommandById(`${id}:answer`), PLUGIN);
    const rows = () => o().main.run(() => document.querySelectorAll(".modal .setting-item").length);
    await until("the list", async () => (await rows()) === 2);
    for (const left of [1, 0]) {
      await o().main.run(() => {
        const buttons = [...document.querySelectorAll<HTMLElement>(".modal button")];
        buttons.find((b) => b.textContent === "Discard")!.click();
      });
      await until("the row to go", async () => (await rows()) === left);
    }
    expect(await waiting(o())).toEqual([]);
    await o().main.run(() => document.querySelector<HTMLElement>(".modal-close-button")?.click());
  });

  it("still lists the rest when one capture has just gone", async () => {
    const count = await o().main.run(async (id) => {
      const { filer } = (window as any).app.plugins.plugins[id];
      const files = filer.captureFiles;
      filer.captureFiles = () => [{ path: "Captures/gone.md", extension: "md", stat: {}, vault: filer.app.vault }];
      try {
        return (await filer.questions()).length;
      } finally {
        filer.captureFiles = files;
      }
    }, PLUGIN);
    expect(count).toBe(0);
  });
});
