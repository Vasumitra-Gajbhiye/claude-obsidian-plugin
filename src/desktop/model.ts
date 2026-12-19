import { resultSchema, systemPrompt } from "../core/prompt";
import { run } from "./run";

const TIMEOUT_MS = 90_000;

/** Asks the signed-in command-line tool where a capture belongs. Returns its unchecked answer. */
export async function askModel(message: string, voice: boolean, hasPage: boolean, model: string, binary: string): Promise<unknown> {
  const os = require("os") as typeof import("os");
  const env: Record<string, string | undefined> = { ...process.env };
  // With a key set, the tool would bill the API account instead of using the subscription.
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;

  const out = await run(
    findBinary(binary),
    [
      "-p",
      "--model", model,
      "--system-prompt", systemPrompt(voice, hasPage),
      "--output-format", "json",
      "--json-schema", JSON.stringify(resultSchema(hasPage)),
      // No tools, connectors or settings: it can only answer from the message it is given.
      "--tools", "",
      "--strict-mcp-config",
      "--setting-sources", "",
      "--no-session-persistence",
    ],
    { input: message, timeoutMs: TIMEOUT_MS, cwd: os.tmpdir(), env, isComplete: isJson },
  );
  const answer = JSON.parse(out) as { is_error?: boolean; result?: string; structured_output?: unknown };
  if (answer.is_error) throw new Error(answer.result?.slice(0, 300) || "The model returned an error.");
  return answer.structured_output;
}

function isJson(out: string): boolean {
  try {
    JSON.parse(out);
    return true;
  } catch {
    return false;
  }
}

/** Apps opened from the Dock don't get the terminal's PATH, so look in the usual places. */
function findBinary(configured: string): string {
  if (configured) return configured;
  const fs = require("fs") as typeof import("fs");
  const os = require("os") as typeof import("os");
  const places = [`${os.homedir()}/.local/bin`, "/opt/homebrew/bin", "/usr/local/bin"];
  const found = places.map((p) => `${p}/claude`).find((p) => fs.existsSync(p));
  if (!found) throw new Error("Couldn't find the command-line tool. Set its path in settings.");
  return found;
}
