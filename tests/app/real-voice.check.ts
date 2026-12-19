import { copyFileSync, existsSync, mkdirSync, symlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { toastText } from "./actions";
import { PACKING } from "./made-up-vault";
import { PLUGIN, TestObsidian } from "./obsidian";
import { hold, madeUpMicrophone, microphoneAccess, recordings } from "./voice-tools";

// Uses the real speech program and model, with a computer-made voice. The model is the one Obsidian
// downloaded, or the folder in SPEECH_MODELS.
const models = process.env.SPEECH_MODELS ?? join(homedir(), "Library/Application Support/obsidian/quick-capture-filing/models");
const helper = "speech/.build/release/quick-capture-speech";

let o: TestObsidian;
beforeAll(async () => {
  if (!existsSync(models) || !existsSync(helper)) throw new Error("Build the speech program and download its model first.");
  o = await TestObsidian.start({ "Trips/Packing.md": PACKING }, {}, (o) => {
    mkdirSync(o.voiceFolder, { recursive: true });
    symlinkSync(models, join(o.voiceFolder, "models"));
    copyFileSync(helper, join(o.voiceFolder, "quick-capture-speech"));
    return madeUpMicrophone(
      o,
      "Add a sleeping bag and a pillow to the packing list, and then a lantern, some matches, two water bottles and the blue tent we used last summer.",
    );
  });
  await microphoneAccess(o, "granted");
  const text = "a sleeping bag and a pillow, and then a lantern, some matches, two water bottles and the blue tent we used last summer";
  o.model.willAnswer({ action: "append", path: "Trips/Packing.md", text });
});
afterAll(() => o?.stop());

it("turns ten seconds of speech into text within two seconds of letting go", async () => {
  expect(await o.main.run((id) => (window as any).app.plugins.plugins[id].voice.speech.load().then(() => true), PLUGIN)).toBe(true);
  await o.main.run((id) => {
    const { filer, voice, toast } = (window as any).app.plugins.plugins[id];
    // Nobody is really holding Option, and the program would notice.
    voice.speech.keysHeld = async () => true;
    const [capture, release] = [filer.capture.bind(filer), voice.release.bind(voice)];
    voice.release = () => ((window as any).released = performance.now(), release());
    filer.capture = (...a: unknown[]) => ((window as any).took = performance.now() - (window as any).released, capture(...a));
    const show = toast.show.bind(toast);
    toast.show = async (...a: unknown[]) => {
      await show(...a);
      (window as any).shown ??= performance.now() - (window as any).released;
    };
  }, PLUGIN);
  await hold(o, 10_000);
  const heard = (await toastText(o)).toLowerCase();
  const took = await o.main.run(() => (window as any).took as number);
  console.log(`Text ready ${Math.round(took)} ms after letting go`);
  expect(took).toBeLessThan(2000);
  const shown = await o.main.run(() => (window as any).shown as number);
  console.log(`Words on screen ${Math.round(shown)} ms after letting go`);
  expect(shown).toBeLessThan(1000);
  for (const word of ["sleeping bag", "pillow", "lantern", "matches", "water bottles", "blue tent"]) expect(heard).toContain(word);
  expect(recordings(o)).toEqual([]);
});
