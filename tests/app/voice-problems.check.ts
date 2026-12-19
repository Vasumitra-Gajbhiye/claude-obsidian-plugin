import { describe, expect, it } from "vitest";
import { boxIsOpen, clearToast, clickToast, retryNow, toastText, waiting } from "./actions";
import { PLUGIN } from "./obsidian";
import { until } from "./page";
import { hold, isListening, microphoneAccess, microphoneIsOn, press, recordings, settled, useVoice } from "./voice-tools";

const { o, speech } = useVoice();

describe("when something goes wrong", () => {
  it("keeps the recording if the speech program keeps crashing, then files it once", async () => {
    speech().says("crash");
    const starts = speech().started().length;
    await hold(o(), 900);
    expect(await toastText(o())).toContain("The recording is kept");
    expect(recordings(o())).toHaveLength(1);
    expect(speech().started().length).toBeGreaterThan(starts);
    speech().says("add a sleeping bag");
    await clickToast(o(), "Try again");
    await until("it to be filed", () => o().read("Trips/Packing.md").includes("sleeping bag"));
    await settled(o());
    expect(recordings(o())).toEqual([]);
    expect(o().read("Trips/Packing.md").match(/sleeping bag/g)).toHaveLength(1);
  });

  it("keeps the words when they can't be filed, as with the internet off", async () => {
    o().model.willFail();
    await hold(o(), 900);
    expect(await toastText(o())).toContain("Saved, but not filed yet");
    expect((await waiting(o()))[0]).toContain("um add a sleeping bag");
    expect((await waiting(o()))[0]).toContain('voice: "yes"');
    expect(recordings(o())).toEqual([]);
    o().model.willAnswer({ action: "append", path: "Trips/Packing.md", text: "sleeping bag" });
    await retryNow(o());
    expect(await waiting(o())).toEqual([]);
  });

  it("files what was said before the microphone was unplugged", async () => {
    await press(o());
    await until("the listening bar", () => isListening(o()));
    await new Promise((r) => setTimeout(r, 900));
    await o().main.run(() => {
      for (const t of (navigator.mediaDevices as any).watched) {
        if (t.readyState === "live") (t.stop(), t.dispatchEvent(new Event("ended")));
      }
    });
    await until("it to be filed", () => o().read("Trips/Packing.md").includes("sleeping bag"));
    expect(await microphoneIsOn(o())).toBe(false);
  });

  it("stops at the limit and files everything", async () => {
    const limits = (warnMs: number, stopMs: number) =>
      o().main.run((id, l) => void ((window as any).app.plugins.plugins[id].voice.limits = l), PLUGIN, { warnMs, stopMs });
    await limits(400, 1400);
    await press(o());
    const box = await o().box();
    await until("the warning", () => box.run(() => document.getElementById("notice")!.textContent!.includes("left")));
    expect(await toastText(o())).toContain("Added to Packing");
    expect(await microphoneIsOn(o())).toBe(false);
    await limits(270_000, 300_000);
  });

  it("says how to allow the microphone, and typing still works", async () => {
    await microphoneAccess(o(), "denied");
    await hold(o(), 700);
    expect(await toastText(o())).toContain("System Settings");
    await hold(o(), 100);
    expect(await boxIsOpen(o())).toBe(true);
    await microphoneAccess(o(), "granted");
  });
});

describe("the speech program", () => {
  const alive = () => speech().started().filter((pid) => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  });

  it("unloads when idle, and loads again when needed", async () => {
    await hold(o(), 900);
    await toastText(o());
    expect(alive()).toHaveLength(1);
    await o().main.run((id) => {
      const { speech } = (window as any).app.plugins.plugins[id].voice;
      speech.idleMinutes = () => 0.002;
      speech.stayLoaded();
      speech.idleMinutes = () => 10;
    }, PLUGIN);
    await until("it to unload", () => alive().length === 0);
    await clearToast(o());
    await hold(o(), 900);
    expect(await toastText(o())).toContain("Added to Packing");
  });

  it("stops when the plugin is turned off", async () => {
    await o().main.run((id) => (window as any).app.plugins.disablePlugin(id), PLUGIN);
    await until("it to stop", () => alive().length === 0);
    await o().main.run((id) => (window as any).app.plugins.enablePlugin(id), PLUGIN);
  });

  it("stops when Obsidian is gone, even without warning", async () => {
    await hold(o(), 900);
    await until("it to run", () => alive().length === 1);
    await o().stop();
    await until("it to stop", () => alive().length === 0);
  });
});
