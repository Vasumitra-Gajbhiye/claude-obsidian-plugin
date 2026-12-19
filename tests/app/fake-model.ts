import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface FakeItem {
  action: "append" | "create" | "todo" | "ask";
  path?: string;
  text: string;
  due?: string;
  related?: string[];
  others?: string[];
  page?: boolean;
}

/**
 * Stands in for the command-line model tool: a small program that records what it was sent and
 * gives the next prepared answer. With nothing prepared it fails, so no check passes by accident.
 */
export class FakeModel {
  readonly binary: string;

  constructor(private folder: string) {
    this.binary = join(folder, "model");
    mkdirSync(folder, { recursive: true });
    const script = `#!${process.execPath}
const fs = require("fs"), folder = ${JSON.stringify(folder)};
fs.appendFileSync(folder + "/requests", JSON.stringify(fs.readFileSync(0, "utf8")) + "\\n");
if (!fs.existsSync(folder + "/answer")) { console.error("Made-up failure"); process.exit(1); }
const answer = fs.readFileSync(folder + "/answer", "utf8");
const wait = setInterval(() => {
  if (fs.existsSync(folder + "/thinking")) return;
  clearInterval(wait);
  process.stdout.write(answer);
}, 20);`;
    writeFileSync(this.binary, script, { mode: 0o755 });
  }

  willAnswer(...items: FakeItem[]): void {
    const full = items.map((i) => ({ path: "", due: "", related: [], others: [], ...i }));
    writeFileSync(join(this.folder, "answer"), JSON.stringify({ structured_output: { items: full } }));
  }

  /** Holds every answer back until it is told to stop. */
  thinks(on: boolean): void {
    if (on) writeFileSync(join(this.folder, "thinking"), "");
    else rmSync(join(this.folder, "thinking"), { force: true });
  }

  willFail(): void {
    rmSync(join(this.folder, "answer"), { force: true });
  }

  /** Everything the plugin has sent so far. */
  requests(): string[] {
    const file = join(this.folder, "requests");
    if (!existsSync(file)) return [];
    return readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  }
}
