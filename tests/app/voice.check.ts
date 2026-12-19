import { describe, expect, it } from "vitest";
import { boxIsOpen, clearToast, clickToast, closeBox, toastText, waiting } from "./actions";
import { PACKING } from "./made-up-vault";
import { PLUGIN } from "./obsidian";
import { until } from "./page";
import { hold, isListening, letGo, microphoneIsOn, press, recordings, settled, useVoice } from "./voice-tools";

const { o, speech } = useVoice();

describe("tap or hold", () => {
  it("a tap opens the typing box and keeps no sound", async () => {
    const before = speech().requests().length;
    await hold(o(), 120);
    await settled(o());
    expect(await boxIsOpen(o())).toBe(true);
    expect(await isListening(o())).toBe(false);
    expect(await microphoneIsOn(o())).toBe(false);
    expect(speech().requests()).toHaveLength(before);
    expect(recordings(o())).toEqual([]);
  });

  it("a hold listens, then files what was said", async () => {
    await press(o());
    await until("the listening bar", () => isListening(o()));
    const box = await o().box();
    await until("the waves to swell", () =>
      box.run(() => Number(document.getElementById("bar")!.style.getPropertyValue("--loud")) > 0.3),
    );
    expect(await microphoneIsOn(o())).toBe(true);
    await new Promise((r) => setTimeout(r, 1000));
    await letGo(o());

    const message = await toastText(o());
    expect(message).toContain("um add a sleeping bag");
    expect(message).toContain("Added to Packing");
    expect(o().read("Trips/Packing.md")).toContain("- sleeping bag");
    expect(await boxIsOpen(o())).toBe(false);
    expect(await microphoneIsOn(o())).toBe(false);
    expect(recordings(o())).toEqual([]);
    expect(await waiting(o())).toEqual([]);
    // Recorded from the press, not from when the bar appeared: 16-bit at 16 kHz.
    expect(speech().requests().at(-1)!.bytes).toBeGreaterThan(1.3 * 32_000);
  });

  it("a hold throws away the page that was in front, and a tap keeps it", async () => {
    o().browser.shows({ title: "Kite building", link: "https://example.com/kites" });
    const box = await o().box();
    const chips = () => box.run(() => document.querySelectorAll(".chip").length);
    const before = o().model.requests().length;
    await press(o());
    await until("the chip", async () => (await chips()) === 1);
    await until("the listening bar", () => isListening(o()));
    expect(await chips()).toBe(0);
    await new Promise((r) => setTimeout(r, 700));
    await letGo(o());
    await toastText(o());
    expect(o().model.requests().slice(before).join()).not.toContain("example.com");
    expect(o().read("Trips/Packing.md")).not.toContain("example.com");
    // An answer that only comes once it is a hold is dropped too.
    o().browser.isSlow(true);
    await press(o());
    await until("the listening bar", () => isListening(o()));
    o().browser.isSlow(false);
    await new Promise((r) => setTimeout(r, 400));
    expect(await chips()).toBe(0);
    await letGo(o());
    await settled(o());
    await hold(o(), 120);
    await until("the chip after a tap", async () => (await chips()) === 1);
  });

  it("Undo works on what was said", async () => {
    await hold(o(), 900);
    await toastText(o());
    await clickToast(o(), "Undo");
    await until("the undo", () => o().read("Trips/Packing.md") === PACKING);
  });

  it("keeps the bar up while listening, and never listens once the box is closed", async () => {
    const again = () => o().main.run((id) => (window as any).app.plugins.plugins[id].onHotkey(), PLUGIN);
    await press(o());
    await until("the listening bar", () => isListening(o()));
    await again();
    expect(await boxIsOpen(o())).toBe(true);
    expect(await microphoneIsOn(o())).toBe(true);
    await letGo(o());
    await toastText(o());

    await press(o());
    await again();
    await new Promise((r) => setTimeout(r, 700));
    expect(await boxIsOpen(o())).toBe(false);
    expect(await microphoneIsOn(o())).toBe(false);
  });

  it("stops when the keys are up, even if the box never saw it", async () => {
    const { writeFileSync, rmSync } = await import("node:fs");
    await press(o());
    await until("the listening bar", () => isListening(o()));
    writeFileSync(`${o().voiceFolder}/keys-up`, "");
    expect(await toastText(o())).toContain("Added to Packing");
    rmSync(`${o().voiceFolder}/keys-up`);
  });

  it("does nothing new when voice is turned off", async () => {
    const set = (on: boolean) =>
      o().main.run((id, v) => void ((window as any).app.plugins.plugins[id].data.settings.voice = v), PLUGIN, on);
    await set(false);
    await hold(o(), 700);
    expect(await boxIsOpen(o())).toBe(true);
    expect(await isListening(o())).toBe(false);
    await set(true);
  });
});

describe("nothing is kept", () => {
  it("when Esc is pressed", async () => {
    const before = speech().requests().length;
    await press(o());
    await until("the listening bar", () => isListening(o()));
    await closeBox(o());
    await letGo(o());
    await settled(o());
    expect(await microphoneIsOn(o())).toBe(false);
    expect(speech().requests()).toHaveLength(before);
    expect(recordings(o())).toEqual([]);
    expect(await waiting(o())).toEqual([]);
  });

  it.each(["", "Um."])("when the words are %j", async (text) => {
    speech().says(text);
    await hold(o(), 900);
    await settled(o());
    expect(await boxIsOpen(o())).toBe(false);
    expect(recordings(o())).toEqual([]);
    expect(await waiting(o())).toEqual([]);
    expect((await o().toast()) && (await (await o().toast()).run(() => document.getElementById("rows")!.innerText))).toBe("");
  });
});

describe("privacy", () => {
  it("holds back a spoken password, without saving or sending it", async () => {
    const before = o().model.requests().length;
    speech().says("my wifi password is tiger one two three");
    await hold(o(), 900);
    const box = await o().box();
    await until("the warning", () => box.run(() => document.getElementById("warning")!.style.display === "block"));
    await settled(o());
    expect(await waiting(o())).toEqual([]);
    expect(recordings(o())).toEqual([]);
    expect(o().model.requests()).toHaveLength(before);
    await box.run(() => (window as any).clear());
  });

  it("listens for names from note titles, but never private ones", async () => {
    await hold(o(), 900);
    await toastText(o());
    const { hints } = speech().requests().at(-1)!;
    expect(hints).toContain("Zanzibarra");
    expect(hints.join(" ")).not.toContain("Quuxville");
  });

  it("marks what it sends to the model as spoken only in how it is handled", async () => {
    await hold(o(), 900);
    await toastText(o());
    expect(o().model.requests().at(-1)).toContain("CAPTURE:\num add a sleeping bag");
  });
});

describe("Edit", () => {
  it("replaces what was filed with the corrected words", async () => {
    await hold(o(), 900);
    await toastText(o());
    await clickToast(o(), "Edit");
    const box = await o().box();
    await until("the box with the words", () => box.run(() => document.querySelector("textarea")!.value === "um add a sleeping bag"));
    o().model.willAnswer({ action: "append", path: "Trips/Packing.md", text: "sleeping mat" });
    await clearToast(o());
    await box.run(() => {
      const input = document.querySelector("textarea")!;
      input.value = "add a sleeping mat";
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(await toastText(o())).toContain("Added to Packing");
    expect(o().read("Trips/Packing.md")).toContain("- sleeping mat");
    expect(o().read("Trips/Packing.md")).not.toContain("sleeping bag");
  });

  it("changes nothing when closed, and gives back what was being typed", async () => {
    await (await o().box()).run(() => void (document.querySelector("textarea")!.value = "a draft"));
    await hold(o(), 900);
    await toastText(o());
    const filed = o().read("Trips/Packing.md");
    await clickToast(o(), "Edit");
    await until("the box", () => boxIsOpen(o()));
    await closeBox(o());
    expect(o().read("Trips/Packing.md")).toBe(filed);
    expect(await (await o().box()).run(() => document.querySelector("textarea")!.value)).toBe("a draft");
    await (await o().box()).run(() => (window as any).clear());
  });
});
