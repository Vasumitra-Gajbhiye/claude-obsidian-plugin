import { describe, expect, it } from "vitest";
import { checkItems, cleanPath } from "../src/core/check";
import type { VaultIndex } from "../src/core/types";

const index: VaultIndex = {
  notes: [
    { path: "Work/Roadmap.md", excerpt: "" },
    { path: "Ideas/Inbox.md", excerpt: "" },
  ],
  folders: ["Work", "Ideas"],
};
const item = (o: object) => ({ action: "append", path: "Work/Roadmap.md", text: "", due: "", related: [], ...o });
const RULES = { hidden: ["Private", "Archive"], todoNote: "To Do.md" };
const run = (capture: string, ...items: object[]) => checkItems({ items }, capture, index, RULES);

describe("checkItems", () => {
  it("accepts a clear match and restores the note's real capitalisation", () => {
    expect(run("add dark mode", item({ path: "work/roadmap.md", text: "add dark mode" }))).toMatchObject([
      { action: "append", path: "Work/Roadmap.md" },
    ]);
  });

  it("treats creating a note that already exists as adding to it", () => {
    expect(run("add dark mode", item({ action: "create", text: "add dark mode" }))[0]?.action).toBe("append");
  });

  it("treats adding to a missing note as creating it", () => {
    expect(run("buy a tent", item({ path: "Ideas/Camping.md", text: "buy a tent" }))[0]?.action).toBe("create");
  });

  it("asks before making a folder", () => {
    const [r] = run("buy a tent", item({ action: "create", path: "Trips/Camping.md", text: "buy a tent" }));
    expect(r).toMatchObject({ action: "ask", path: "Trips/Camping.md" });
    expect(r?.reason).toContain("Trips");
  });

  it.each(["Private/Keys.md", "private/new.md", "Ideas/../Private/Keys.md", ".obsidian/app.md"])(
    "never files into %s",
    (path) => {
      const [r] = run("add dark mode", item({ path, text: "add dark mode" }));
      expect(r?.action).toBe("ask");
      expect(r?.path.toLowerCase()).not.toContain("private");
    },
  );

  it("asks about a link with no description, however sure the model was", () => {
    const [r] = run("https://example.com/", item({ text: "https://example.com/" }));
    expect(r).toMatchObject({ action: "ask", path: "Work/Roadmap.md", text: "https://example.com/" });
  });

  it("files a link that came with a description", () => {
    const [r] = run("https://example.com/ for the roadmap", item({ text: "https://example.com/" }));
    expect(r?.action).toBe("append");
  });

  it.each([
    ["changed link", "see https://a.com/x now", "see https://a.com/y now"],
    ["dropped link", "two https://a.com/x https://b.com/y links", "two https://a.com/x links"],
    ["invented text", "add dark mode", "add dark mode because users love themes and it saves battery"],
    ["lost text", "one two three four five six seven eight nine ten eleven twelve", "one two"],
  ])("keeps the original and asks on %s", (_, capture, text) => {
    expect(run(capture, item({ text }))).toMatchObject([{ action: "ask", text: capture }]);
  });

  it("allows typo fixes", () => {
    const [r] = run("recieve teh pakcage from shcool", item({ text: "receive the package from school" }));
    expect(r?.action).toBe("append");
  });

  it("never squeezes a list into one to-do", () => {
    const text = "- [ ] charger\n- [ ] laptop";
    expect(run("charger, laptop", item({ action: "todo", text }))[0]).toMatchObject({ action: "ask", text });
    expect(run("call mum", item({ action: "todo", text: "- [ ] call mum" }))[0]?.text).toBe("call mum");
  });

  it("keeps valid due dates and drops nonsense ones", () => {
    const due = (d: string) => run("call mum", item({ action: "todo", text: "call mum", due: d }))[0]?.due;
    expect(due("2026-12-20T18:00")).toBe("2026-12-20T18:00");
    expect(due("2026-12-20")).toBe("2026-12-20");
    expect(due("tomorrow")).toBe("");
    expect(due("2026-13-45")).toBe("");
  });

  it.each([null, {}, { items: [] }, { items: [{ action: "delete", text: "x" }] }, { items: "no" }])(
    "asks when the answer is unusable: %j",
    (bad) => expect(checkItems(bad, "hello there", index, RULES)).toMatchObject([{ action: "ask", text: "hello there" }]),
  );

  it("only links related notes that exist", () => {
    const [r] = run(
      "buy a tent",
      item({ action: "create", path: "Ideas/Camping.md", text: "buy a tent", related: ["ideas/inbox.md", "Nope.md"] }),
    );
    expect(r?.related).toEqual(["Ideas/Inbox.md"]);
  });
});

describe("other places", () => {
  const places = (o: object, capture = "add dark mode") => run(capture, item({ text: capture, ...o }))[0]?.places;

  it("offers real notes, new ones in real folders, and To Do", () => {
    expect(places({ others: ["ideas/inbox.md", "work/Dark mode.md", "To Do"] })).toEqual([
      { kind: "note", path: "Ideas/Inbox.md" },
      { kind: "new", path: "Work/Dark mode.md" },
      { kind: "todo", path: "To Do.md" },
    ]);
  });

  it("offers at most three, without repeats or the one already chosen", () => {
    const others = ["Work/Roadmap.md", "Ideas/Inbox.md", "IDEAS/inbox", "To Do.md", "todo", "A.md", "B.md"];
    expect(places({ others })?.map((p) => p.path)).toEqual(["Ideas/Inbox.md", "To Do.md", "A.md"]);
    expect(places({ action: "todo", others: ["To Do", "Ideas/Inbox.md"] })?.map((p) => p.path)).toEqual(["Ideas/Inbox.md"]);
  });

  it.each(["Private/Keys.md", "archive/Old.md", "Ideas/../Private/x.md", ".obsidian/app.md", "", "Trips/New folder.md"])(
    "never offers %j",
    (path) => {
      expect(places({ others: [path] })).toEqual([]);
      expect(places({ action: "ask", others: [path] })?.map((p) => p.path)).toEqual(["Work/Roadmap.md"]);
    },
  );

  it("never offers a main suggestion in a hidden folder either", () => {
    const [r] = run("add dark mode", item({ path: "Archive/Old.md", text: "add dark mode" }));
    expect(r).toMatchObject({ action: "ask", path: "", places: [] });
  });

  it("puts the best guess first when asking, even if it needs a new folder", () => {
    expect(places({ action: "create", path: "Trips/Camping.md", others: ["Ideas/Inbox.md"] })).toEqual([
      { kind: "folder", path: "Trips/Camping.md" },
      { kind: "note", path: "Ideas/Inbox.md" },
    ]);
  });

  it("doesn't offer To Do for a list", () => {
    const text = "- [ ] charger\n- [ ] laptop";
    expect(run("charger, laptop", item({ text, others: ["To Do"] }))[0]?.places).toEqual([]);
  });

  it("still offers what was suggested when it has to ask about the whole capture", () => {
    expect(run("add dark mode", item({ text: "something else entirely", others: ["Ideas/Inbox.md"] }))).toMatchObject([
      { action: "ask", text: "add dark mode", places: [{ path: "Work/Roadmap.md" }, { path: "Ideas/Inbox.md" }] },
    ]);
  });

  it.each([undefined, "Ideas/Inbox.md", [3, null]])("copes with a bad list: %j", (others) => {
    expect(places({ others })).toEqual([]);
  });
});

describe("cleanPath", () => {
  it("removes characters that break files or links", () => {
    expect(cleanPath("Ideas/What: a [new] #idea?.md")).toBe("Ideas/What a new idea.md");
  });
  it("rejects hidden and parent folders", () => {
    expect(cleanPath("../secrets.md")).toBeNull();
    expect(cleanPath("")).toBeNull();
  });
});
