import { run } from "./run";
import { MODEL_FILES, SOURCE, type ModelFile } from "./speech-files";
import { clearInterval, setInterval } from "./timers";

const HOUR_MS = 3_600_000;
export const MODEL_SIZE = MODEL_FILES.reduce((n, f) => n + f.size, 0);

/**
 * Everything voice needs lives next to Obsidian's own settings, not in the vault: the model is large,
 * and recordings must never be synced.
 */
export function voiceFolder(): string {
  const { remote } = require("electron") as { remote: { app: { getPath(name: string): string } } };
  return `${remote.app.getPath("userData")}/quick-capture-filing`;
}
export const modelsFolder = () => `${voiceFolder()}/models`;
export const helperPath = () => `${voiceFolder()}/quick-capture-speech`;

const pathOf = (f: ModelFile) => `${modelsFolder()}/${f.repo}/${f.path}`;

/** True when the file is there in full. Its contents were checked when it was downloaded. */
function isComplete(f: ModelFile): boolean {
  const fs = require("fs") as typeof import("fs");
  return fs.statSync(pathOf(f), { throwIfNoEntry: false })?.size === f.size;
}

export function hasModel(): boolean {
  return MODEL_FILES.every(isComplete);
}

export function hasHelper(): boolean {
  return (require("fs") as typeof import("fs")).existsSync(helperPath());
}

/** Downloads what is missing, so it can be stopped and started again. `progress` gets 0 to 1. */
export async function downloadModel(progress: (done: number) => void, signal: AbortSignal): Promise<void> {
  const fs = require("fs") as typeof import("fs");
  let done = 0;
  for (const file of MODEL_FILES) {
    if (!isComplete(file)) {
      const part = `${pathOf(file)}.part`;
      const size = () => fs.statSync(part, { throwIfNoEntry: false })?.size ?? 0;
      const timer = setInterval(() => progress((done + size()) / MODEL_SIZE), 500);
      try {
        const url = `${SOURCE}/${file.repo}/resolve/${file.version}/${file.path}`;
        await run(
          "/usr/bin/curl",
          ["--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--retry", "3", "--create-dirs", "--output", part, url],
          { timeoutMs: HOUR_MS, signal },
        );
      } finally {
        clearInterval(timer);
      }
      if ((await sha256(part)) !== file.sha256) {
        fs.rmSync(part, { force: true });
        throw new Error("A downloaded file was damaged. Try again.");
      }
      fs.renameSync(part, pathOf(file));
    }
    done += file.size;
    progress(done / MODEL_SIZE);
  }
}

export function deleteModel(): void {
  (require("fs") as typeof import("fs")).rmSync(modelsFolder(), { recursive: true, force: true });
}

async function sha256(path: string): Promise<string> {
  return (await run("/usr/bin/shasum", ["-a", "256", path], { timeoutMs: HOUR_MS })).split(" ")[0]!;
}
