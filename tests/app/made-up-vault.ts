import { afterAll, beforeAll, beforeEach } from "vitest";
import { TestObsidian } from "./obsidian";
import { until } from "./page";

export const PACKING = "- tent\n- stove\n- torch\n";
export const FEEDER = "Plans for the bird feeder.\n";
/** Must never be sent: it is in the names and text of private and ignored notes. */
export const MARKER = "zebrafish-marker";

/** Starts a test copy for the checks in one file, and puts its notes back before each of them. */
export function useObsidian(): () => TestObsidian {
  let o: TestObsidian;
  beforeAll(async () => {
    o = await TestObsidian.start({
      "Trips/Packing.md": PACKING,
      "Projects/Bird feeder.md": FEEDER,
      [`Secrets/Hidden ${MARKER}.md`]: `${MARKER} inside`,
      [`Archive/Old ${MARKER}.md`]: `${MARKER} inside`,
    });
  });
  afterAll(() => o?.stop());
  beforeEach(async () => {
    o.write("Trips/Packing.md", PACKING);
    o.write("Projects/Bird feeder.md", FEEDER);
    o.model.thinks(false);
    o.model.willFail();
    o.browser.shows(null);
    await until("Obsidian to see the reset notes", () =>
      o.main.run(async (packing) => {
        const { vault } = (window as any).app;
        return (await vault.read(vault.getFileByPath("Trips/Packing.md"))) === packing;
      }, PACKING),
    );
  });
  return () => o;
}
