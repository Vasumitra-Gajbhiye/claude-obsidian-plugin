import { describe, expect, it } from "vitest";
import { captureName, readCapture, writeCapture } from "../src/core/capture-file";

describe("capture files", () => {
  it.each(["hello", "two\nlines", "---\nstarts with dashes\n---\nmore", 'quotes " and : colons'])(
    "survives a round trip: %j",
    (text) => {
      const c = { text, captured: "2026-01-02T10:00", device: "phone", status: "question" as const, reason: 'a "b": c' };
      expect(readCapture(writeCapture(c))).toMatchObject(c);
    },
  );
  it("reads plain text dropped in by something else", () => {
    expect(readCapture("just text\n")).toEqual({ text: "just text" });
    expect(readCapture("---\nnote\n---\nbody")).toEqual({ text: "---\nnote\n---\nbody" });
  });
  it("gives captures in the same second different names", () => {
    const now = new Date(2026, 0, 2, 10, 5, 9);
    expect(captureName(now, 0.1)).toMatch(/^2026-01-02 100509 [a-z0-9]{4}\.md$/);
    expect(captureName(now, 0.1)).not.toBe(captureName(now, 0.2));
  });
});
