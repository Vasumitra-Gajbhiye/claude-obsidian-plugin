import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, truncateSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { MODEL_FILES } from "../../src/desktop/speech-files";
import { boxIsOpen, clearToast, closeBox, openWindows } from "./actions";
import { MARKER, PACKING } from "./made-up-vault";
import { PLUGIN, TestObsidian } from "./obsidian";
import { until } from "./page";

/** Browser options for a microphone that plays this sentence, in a computer-made voice, each time it is opened. */
export function madeUpMicrophone(o: TestObsidian, sentence: string): string[] {
  const file = join(o.root, "spoken.wav");
  execFileSync("/usr/bin/say", ["-v", "Rishi", "-o", file, "--file-format=WAVE", "--data-format=LEI16@48000", sentence]);
  return [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${file}%noloop`,
    // Otherwise the browser's audio process isn't allowed to read that file, and plays silence.
    "--disable-features=AudioServiceSandbox,AudioServiceOutOfProcess",
  ];
}

/**
 * Stands in for the speech program. What it hears is whatever `says` was last given, and "crash"
 * makes it stop in the middle of a recording.
 */
export class FakeSpeech {
  constructor(private o: TestObsidian) {
    mkdirSync(o.voiceFolder, { recursive: true });
    for (const file of MODEL_FILES) {
      const path = join(o.voiceFolder, "models", file.repo, file.path);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, "");
      // The right size without using any disk space.
      truncateSync(path, file.size);
    }
    const script = `#!${process.execPath}
const fs = require("fs"), folder = ${JSON.stringify(o.voiceFolder)};
const send = (a) => process.stdout.write(JSON.stringify(a) + "\\n");
fs.appendFileSync(folder + "/starts", process.pid + "\\n");
setTimeout(() => send({ ready: true }), 100);
require("readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const r = JSON.parse(line);
  if (r.keys) return send({ id: r.id, held: !fs.existsSync(folder + "/keys-up") });
  fs.appendFileSync(folder + "/requests", JSON.stringify({ ...r, bytes: fs.statSync(r.audio).size }) + "\\n");
  const text = fs.readFileSync(folder + "/says", "utf8");
  if (text === "crash") process.exit(1);
  send({ id: r.id, text });
}).on("close", () => process.exit(0));`;
    writeFileSync(join(o.voiceFolder, "quick-capture-speech"), script, { mode: 0o755 });
    this.says("");
  }

  says(text: string): void {
    writeFileSync(join(this.o.voiceFolder, "says"), text);
  }

  requests(): { audio: string; hints: string[]; bytes: number }[] {
    const file = join(this.o.voiceFolder, "requests");
    return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
  }

  /** Process ids of every copy started so far. */
  started(): number[] {
    const file = join(this.o.voiceFolder, "starts");
    return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map(Number) : [];
  }
}

/** Answers macOS's microphone question for the plugin, without changing anything on this Mac. */
export function microphoneAccess(o: TestObsidian, status: "granted" | "denied"): Promise<void> {
  return o.main.run((answer) => {
    const electron = (window as any).require("electron");
    const real = electron.realRemote ?? electron.remote;
    electron.realRemote = real;
    const systemPreferences = { getMediaAccessStatus: () => answer, askForMediaAccess: async () => answer === "granted" };
    const remote = new Proxy({}, { get: (_, name) => (name === "systemPreferences" ? systemPreferences : real[name]) });
    Object.defineProperty(electron, "remote", { value: remote, configurable: true, writable: true });
  }, status);
}

/** Presses the hotkey, holds it for a while, and lets go. */
export async function hold(o: TestObsidian, ms: number): Promise<void> {
  await press(o);
  await new Promise((r) => setTimeout(r, ms));
  await letGo(o);
}

export async function press(o: TestObsidian): Promise<void> {
  await openWindows(o);
  await o.main.run((id) => (window as any).app.plugins.plugins[id].onHotkey(), PLUGIN);
}

export async function letGo(o: TestObsidian): Promise<void> {
  const box = await o.box();
  await box.run(() => document.dispatchEvent(new KeyboardEvent("keyup", { key: "Alt" })));
}

export async function isListening(o: TestObsidian): Promise<boolean> {
  return (await o.box()).run(() => document.body.classList.contains("listening"));
}

/** Waits until nothing is being recorded or worked on. */
export async function settled(o: TestObsidian): Promise<void> {
  await until("voice to finish", () =>
    o.main.run((id) => {
      const { voice } = (window as any).app.plugins.plugins[id];
      return !voice.session && voice.busy.size === 0;
    }, PLUGIN),
  );
  await new Promise((r) => setTimeout(r, 300));
}

/** True while any microphone is open, as macOS would show with its orange dot. */
export function watchMicrophone(o: TestObsidian): Promise<void> {
  return o.main.run(() => {
    const devices = navigator.mediaDevices as any;
    if (devices.watched) return;
    devices.watched = [];
    const open = devices.getUserMedia.bind(devices);
    devices.getUserMedia = async (c: object) => {
      const stream = await open(c);
      devices.watched.push(...stream.getTracks());
      return stream;
    };
  });
}

export function microphoneIsOn(o: TestObsidian): Promise<boolean> {
  return o.main.run(() =>
    (navigator.mediaDevices as any).watched.some((t: MediaStreamTrack) => t.readyState === "live"),
  );
}

export function recordings(o: TestObsidian): string[] {
  const folder = join(o.voiceFolder, "recordings");
  return existsSync(folder) ? readdirSync(folder) : [];
}

/** One test Obsidian for a whole file of voice checks, put back to the same state before each. */
export function useVoice(): { o(): TestObsidian; speech(): FakeSpeech } {
  let o: TestObsidian;
  let speech: FakeSpeech;
  beforeAll(async () => {
    o = await TestObsidian.start(
      {
        "Trips/Packing.md": PACKING,
        "Trips/Zanzibarra.md": "An island.\n",
        [`Secrets/${MARKER} Quuxville.md`]: "hidden",
      },
      {},
      (o) => {
        speech = new FakeSpeech(o);
        return madeUpMicrophone(o, "Add a sleeping bag and a pillow to the packing list, and then a lantern.");
      },
    );
    await microphoneAccess(o, "granted");
    await watchMicrophone(o);
    // The first time it is opened, the microphone takes a moment longer than it ever does again.
    await hold(o, 700);
    await settled(o);
  });
  afterAll(() => o?.stop());
  beforeEach(async () => {
    await settled(o);
    if (await boxIsOpen(o)) await closeBox(o);
    await o.main.run(async (packing) => {
      const { vault } = (window as any).app;
      await vault.modify(vault.getFileByPath("Trips/Packing.md"), packing);
    }, PACKING);
    o.browser.shows(null);
    speech.says("um add a sleeping bag");
    o.model.willAnswer({ action: "append", path: "Trips/Packing.md", text: "sleeping bag" });
    await clearToast(o);
  });
  return { o: () => o, speech: () => speech };
}
