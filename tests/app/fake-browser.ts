import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Stands in for the program that reads the browser in front. It gives a prepared page, or nothing as
 * for a private window, so no check ever looks at the person's real browser.
 */
export class FakeBrowser {
  readonly program: string;

  constructor(private folder: string) {
    this.program = join(folder, "reader");
    mkdirSync(folder, { recursive: true });
    const script = `#!${process.execPath}
const fs = require("fs"), folder = ${JSON.stringify(folder)};
fs.appendFileSync(folder + "/reads", "read\\n");
const page = fs.existsSync(folder + "/page") ? fs.readFileSync(folder + "/page", "utf8") : "";
const wait = setInterval(() => {
  if (fs.existsSync(folder + "/slow")) return;
  clearInterval(wait);
  process.stdout.write(page);
}, 10);`;
    writeFileSync(this.program, script, { mode: 0o755 });
  }

  /** The page in front from now on. Null is a private window, or an app that isn't a browser. */
  shows(page: { title?: string; link?: string; quote?: string } | string | null): void {
    this.isSlow(false);
    if (page === null) rmSync(join(this.folder, "page"), { force: true });
    else writeFileSync(join(this.folder, "page"), typeof page === "string" ? page : JSON.stringify(page));
  }

  /** Holds every answer back until it is told to stop. */
  isSlow(on: boolean): void {
    if (on) writeFileSync(join(this.folder, "slow"), "");
    else rmSync(join(this.folder, "slow"), { force: true });
  }

  /** How often something was read. */
  reads(): number {
    const file = join(this.folder, "reads");
    return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").length : 0;
  }
}
