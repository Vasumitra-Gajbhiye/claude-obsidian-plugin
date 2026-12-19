import { describe, expect, it } from "vitest";
import { checkItems, isFaithfulToSpeech } from "../src/core/check";
import { readCapture, writeCapture } from "../src/core/capture-file";
import { systemPrompt, SYSTEM_PROMPT } from "../src/core/prompt";
import { hintWords, loudness, saidNothing, wav } from "../src/core/voice";

const faithful = (heard: string, ...texts: string[]) =>
  isFaithfulToSpeech(heard, texts.map((text) => ({ action: "append", path: "", text, due: "", related: [] })));

describe("isFaithfulToSpeech", () => {
  it.each([
    ["fillers", "Um, so, you know, I was thinking, uh, the server should, like, restart every night", "I was thinking the server should restart every night"],
    ["a corrected day", "Submit the worksheet on Friday, no, Saturday morning", "Submit the worksheet on Saturday morning"],
    ["a corrected list", "Buy milk, eggs, no wait, not eggs, bread and coffee", "- [ ] milk\n- [ ] bread\n- [ ] coffee"],
    ["a joined time", "run the scheduler at 5 p.m. on weekdays", "run the scheduler at 5pm on weekdays"],
    ["a joined name", "the sun beam landing page needs a shorter headline", "the Sunbeam landing page needs a shorter headline"],
    ["a misheard name", "read more about Quillfethers by Tessa Vornholt", "read more about Quillfeathers by Tessa Vornholt"],
  ])("allows %s", (_, heard, text) => expect(faithful(heard, text)).toBe(true));

  it("allows a reminder to lose the words that became its date", () => {
    const heard = "Remind me to call the dentist tomorrow at 5 p.m.";
    const item = { action: "todo" as const, path: "", text: "call the dentist", due: "2026-01-02T17:00", related: [] };
    expect(isFaithfulToSpeech(heard, [item])).toBe(true);
    expect(isFaithfulToSpeech(heard, [{ ...item, text: "call the doctor" }])).toBe(false);
  });

  it.each([
    ["one added word", "add dark mode to the feeder", "add nice dark mode to the feeder"],
    ["an explanation", "buy a tent", "buy a tent for camping"],
    ["a changed word", "call the plumber on Monday", "call the electrician on Monday"],
    ["a summary", "one two three four five six seven eight nine ten eleven twelve", "one two"],
    ["losing most of it after a correction", "no I keep noticing that studying for hours means remembering very little because reading alone never tests anything", "studying"],
  ])("refuses %s", (_, heard, text) => expect(faithful(heard, text)).toBe(false));
});

it("uses the looser rules only for speech", () => {
  const heard = "um so you know um uh like I uh really um need a um new uh kettle";
  const raw = { items: [{ action: "create", path: "Kettle.md", text: "I need a new kettle", due: "", related: [] }] };
  const index = { notes: [], folders: [] };
  expect(checkItems(raw, heard, index, { hidden: [], todoNote: "To Do.md" }, true)[0]?.action).toBe("create");
  expect(checkItems(raw, heard, index, { hidden: [], todoNote: "To Do.md" })[0]?.action).toBe("ask");
});

it("leaves the prompt for typed captures as it was", () => {
  expect(systemPrompt(false)).toBe(SYSTEM_PROMPT);
  expect(systemPrompt(true)).toContain("Friday, no, Saturday");
});

it("remembers that a capture was spoken", () => {
  expect(readCapture(writeCapture({ text: "hello", device: "mac", voice: "yes" })).voice).toBe("yes");
});

describe("hintWords", () => {
  const dictionary = new Set(["email", "emily", "short", "road", "note", "bird", "feed", "plan"]);
  it("keeps names and leaves ordinary words out", () => {
    expect(hintWords(["BirdPlanner plan", "Zanzibarra notes", "Emily", "USSR", "Website shortcuts", "Bird feeders", "Zanzibarra again"], dictionary)).toEqual([
      "BirdPlanner", "Zanzibarra", "again",
    ]);
  });
});

describe("sound", () => {
  it("writes a WAV file", () => {
    const file = wav([new Float32Array([0, 1]), new Float32Array([-1])]);
    expect(file.length).toBe(50);
    expect(new TextDecoder().decode(file.slice(0, 4))).toBe("RIFF");
    expect([...new Int16Array(file.buffer.slice(44))]).toEqual([0, 32767, -32767]);
  });
  it("measures loudness", () => {
    expect(loudness(new Float32Array(100))).toBe(0);
    expect(loudness(new Float32Array(100).fill(0.5))).toBe(1);
    expect(loudness(new Float32Array(100).fill(0.01))).toBeCloseTo(0.44, 1);
  });
  it.each([["", true], ["Um.", true], ["uh, um", true], ["you know", true], ["buy milk", false], ["42", false]])(
    "%j says nothing: %s",
    (text, expected) => expect(saidNothing(text)).toBe(expected),
  );
});
