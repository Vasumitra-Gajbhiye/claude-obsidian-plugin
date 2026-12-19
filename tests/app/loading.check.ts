import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { capture, waiting } from "./actions";
import { useObsidian } from "./made-up-vault";
import { HOTKEY, PLUGIN } from "./obsidian";
import { until } from "./page";

const o = useObsidian();

describe("loading", () => {
  it("lets go of the hotkey and windows when turned off, and works again when turned on", async () => {
    const state = (key: string) => {
      const { globalShortcut, BrowserWindow } = (window as any).require("electron").remote;
      const pages = BrowserWindow.getAllWindows().map((w: any) => w.webContents.getURL());
      return [globalShortcut.isRegistered(key), pages.filter((u: string) => u.startsWith("data:")).length];
    };
    await o().main.run((id) => (window as any).app.plugins.disablePlugin(id), PLUGIN);
    await until("the hotkey and windows to go", async () => {
      const [held, windows] = await o().main.run(state, HOTKEY);
      return !held && windows === 0;
    });
    await o().main.run((id) => (window as any).app.plugins.enablePlugin(id), PLUGIN);
    expect((await o().main.run(state, HOTKEY))[0]).toBe(true);
    o().model.willAnswer({ action: "append", path: "Trips/Packing.md", text: "sleeping bag" });
    expect(await capture(o(), "sleeping bag")).toContain("Added to Packing");
  });

  it("shows its settings", async () => {
    const text = await o().main.run((id) => {
      const { setting } = (window as any).app;
      setting.open();
      setting.openTabById(id);
      const shown = setting.activeTab.containerEl.innerText;
      setting.close();
      return shown;
    }, PLUGIN);
    expect(text).toContain("Private folders");
    expect(text).toContain("Recently filed");
    expect(text).toContain("Hold the hotkey to talk");
    expect(text).toContain("Speech model");
  });

  it("loads as on a phone, with only the obsidian module present", async () => {
    const used: string[] = [];
    const load = (name: string) => {
      used.push(name);
      if (name !== "obsidian") throw new Error(`${name} isn't available on a phone`);
      const Base = class {};
      const Platform = { isDesktopApp: false, isMacOS: false, isMobile: true };
      return { Platform, Plugin: PhonePlugin, Modal: Base, SuggestModal: Base, PluginSettingTab: Base };
    };
    const added: string[] = [];
    class PhonePlugin {
      loadData = async () => null;
      addRibbonIcon = () => added.push("icon");
      addCommand = (c: { id: string }) => added.push(c.id);
      addSettingTab = () => added.push("settings");
    }
    const module = { exports: {} as any };
    new Function("module", "exports", "require", readFileSync("main.js", "utf8"))(module, module.exports, load);
    await new module.exports.default().onload();
    expect(added).toEqual(["icon", "capture", "settings"]);
    expect(new Set(used)).toEqual(new Set(["obsidian"]));
  });

  it("shows the phone capture screen, and leaves filing to the Mac", async () => {
    const before = o().model.requests().length;
    await o().main.run(() => void setTimeout(() => (window as any).app.emulateMobile(true)));
    await until("the phone layout", () =>
      o().main
        .run((id) => {
          const { app } = window as any;
          return app?.isMobile && app.workspace?.layoutReady && app.plugins.plugins[id]?.isDesktop === false;
        }, PLUGIN)
        .catch(() => false),
    );
    await o().main.run((id) => (window as any).app.commands.executeCommandById(`${id}:capture`), PLUGIN);
    await until("the capture screen", () => o().main.run(() => !!document.querySelector(".modal textarea")));
    await o().main.run(() => {
      const input = document.querySelector<HTMLTextAreaElement>(".modal textarea")!;
      input.value = "from the phone";
      input.dispatchEvent(new Event("input"));
      const buttons = [...document.querySelectorAll<HTMLElement>(".modal button")];
      buttons.find((b) => b.textContent === "Save")!.click();
    });
    await until("the capture to be saved", async () => (await waiting(o())).some((c) => c.includes("from the phone")));
    expect(o().model.requests()).toHaveLength(before);

    const settings = await o().main.run((id) => {
      const { setting } = (window as any).app;
      setting.open();
      setting.openTabById(id);
      const text = setting.activeTab.containerEl.innerText;
      setting.close();
      return text as string;
    }, PLUGIN);
    expect(settings).toContain("Captures from this device");
    expect(settings).not.toContain("Microphone");
  });
});
