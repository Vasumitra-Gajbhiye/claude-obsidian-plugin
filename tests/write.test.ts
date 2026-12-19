import { describe, expect, it } from "vitest";
import { appendix, newNote, removeAdded, todoLine } from "../src/core/write";

const add = (note: string, text: string, date = "") => note + appendix(note, text, date);

describe("appendix", () => {
  it("copies the note's bullet style", () => {
    expect(add("+ one\n+ two", "three")).toBe("+ one\n+ two\n+ three\n");
    expect(add("- one\n", "two")).toBe("- one\n- two\n");
  });
  it("ignores nested bullets when picking the style", () => {
    expect(add("+ one\n\t- detail", "two")).toBe("+ one\n\t- detail\n+ two\n");
  });
  it("continues numbered lists", () => {
    expect(add("1. one\n2. two", "three")).toBe("1. one\n2. two\n3. three\n");
  });
  it("leaves plain link lists plain", () => {
    expect(add("https://a.com\nhttps://b.com", "https://c.com")).toBe("https://a.com\nhttps://b.com\nhttps://c.com\n");
  });
  it("keeps blank lines between paragraphs", () => {
    expect(add("First thought\n\nSecond thought", "Third")).toBe("First thought\n\nSecond thought\n\nThird\n");
  });
  it("does not double up checkboxes", () => {
    expect(add("- [x] old", "- [ ] new\n- [ ] newer")).toBe("- [x] old\n- [ ] new\n- [ ] newer\n");
  });
  it("adds an unticked box after a ticked one", () => {
    expect(add("- [x] old", "new")).toBe("- [x] old\n- [ ] new\n");
  });
  it("hides the date in a comment", () => {
    expect(add("+ one", "two", "2026-01-02")).toBe("+ one\n+ two %%2026-01-02%%\n");
  });
  it("starts an empty note cleanly", () => {
    expect(add("", "one")).toBe("one\n");
  });
});

describe("removeAdded", () => {
  it("restores the note exactly", () => {
    for (const note of ["", "+ one", "a\n\nb\n", "1. x\n2. y"]) {
      const added = appendix(note, "new", "2026-01-02");
      expect(removeAdded(note + added, added)).toBe(note);
    }
  });
  it("keeps anything written afterwards", () => {
    const added = appendix("+ one", "two", "");
    expect(removeAdded("+ one" + added + "+ three\n", added)).toBe("+ one\n+ three\n");
  });
  it("refuses when the text was edited", () => {
    expect(removeAdded("+ one\n+ tw\n", "\n+ two\n")).toBeNull();
  });
});

describe("new notes and to-dos", () => {
  it("adds the date and related links", () => {
    expect(
      newNote({ action: "create", path: "A.md", text: "hi", due: "", related: ["B/C.md"] }, "2026-01-02"),
    ).toBe("---\ncreated: 2026-01-02\n---\n\nhi\n\nRelated: [[B/C]]\n");
  });
  it("writes one checkbox line", () => {
    expect(todoLine("call\n mum", "2026-01-02T18:00")).toBe("- [ ] call mum (due 2026-01-02 18:00)");
  });
});
