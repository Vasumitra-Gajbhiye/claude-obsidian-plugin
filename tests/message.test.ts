import { describe, expect, it } from "vitest";
import { dueLabel, firstLine, inFolder, placeLabel, placesAfter } from "../src/core/message";
import type { Place } from "../src/core/types";

const note = (path: string): Place => ({ kind: "note", path });

describe("the corner message", () => {
  it("names places, adding the folder only when two share a name", () => {
    expect(placeLabel(note("Trips/Packing.md"), [note("Trips/Packing.md"), note("Work/Plan.md")])).toBe("Packing");
    expect(placeLabel(note("Trips/Plan.md"), [note("Work/Plan.md")])).toBe("Trips / Plan");
    expect(placeLabel({ kind: "new", path: "Trips/Goa.md" })).toBe("New note: Goa");
    expect(placeLabel({ kind: "folder", path: "Garden/Roses.md" })).toBe("New folder: Garden / Roses");
    expect(placeLabel({ kind: "todo", path: "Lists/To Do.md" })).toBe("To Do");
  });

  it("shows folders and dates in words", () => {
    expect(inFolder("Trips/2026/Goa.md")).toBe("in Trips / 2026");
    expect(inFolder("Goa.md")).toBe("");
    expect(dueLabel("2026-12-25")).toBe("due Fri 25 Dec");
    expect(dueLabel("2026-12-25T17:00")).toBe("due Fri 25 Dec, 17:00");
    expect(dueLabel("")).toBe("");
  });

  it("reads a list as one line", () => {
    expect(firstLine("- [ ] charger\n- [ ] laptop")).toBe("charger, laptop");
    expect(firstLine("one\ntwo")).toBe("one");
  });

  it("swaps the place an item came from with the one it went to", () => {
    const places = [note("A.md"), note("B.md"), note("C.md")];
    const paths = (p: Place[]) => p.map((x) => x.path);
    expect(paths(placesAfter(places, "B.md", note("Old.md"), 3))).toEqual(["A.md", "Old.md", "C.md"]);
    expect(paths(placesAfter(places, "Z.md", note("Old.md"), 3))).toEqual(["Old.md", "A.md", "B.md"]);
    expect(paths(placesAfter(places, "B.md", null, 3))).toEqual(["A.md", "C.md"]);
  });
});
