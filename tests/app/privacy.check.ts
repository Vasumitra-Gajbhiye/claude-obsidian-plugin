import { describe, expect, it } from "vitest";
import { capture, clearToast, closeBox, toastText, type, waiting } from "./actions";
import { MARKER, useObsidian } from "./made-up-vault";
import { until } from "./page";

const o = useObsidian();

describe("privacy", () => {
  it("holds back a typed password before it is saved or sent", async () => {
    const before = o().model.requests().length;
    const box = await type(o(), "wifi password is hunter2");
    await until("the warning", () => box.run(() => document.getElementById("warning")!.style.display === "block"));
    expect(await waiting(o())).toEqual([]);
    expect(o().model.requests()).toHaveLength(before);
    await box.run(() => (window as any).clear());
    await closeBox(o());
  });

  it("holds back a password that arrives from a phone", async () => {
    const before = o().model.requests().length;
    await clearToast(o());
    await o().main.run(async () => {
      const { vault } = (window as any).app;
      if (!vault.getFolderByPath("Captures")) await vault.createFolder("Captures");
      await vault.create("Captures/from phone.md", "wifi password is hunter2");
    });
    expect(await toastText(o())).toContain("wasn't sent anywhere");
    expect(o().model.requests()).toHaveLength(before);
    expect((await waiting(o()))[0]).toContain('status: "private"');
    await o().main.run(async () => {
      const { vault } = (window as any).app;
      await vault.delete(vault.getFileByPath("Captures/from phone.md"));
    });
  });

  it("never sends private or ignored folders, even their names", async () => {
    o().model.willAnswer({ action: "append", path: "Trips/Packing.md", text: "sleeping bag" });
    await capture(o(), "sleeping bag");
    expect(o().model.requests().length).toBeGreaterThan(0);
    const sent = o().model.requests().join("\n");
    expect(sent).toContain("Trips/Packing.md");
    for (const hidden of [MARKER, "Secrets", "Archive"]) expect(sent).not.toContain(hidden);
  });
});
