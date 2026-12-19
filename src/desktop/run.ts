/** Runs a program without a shell, so nothing typed can be read as a command. Desktop only. */
export function run(
  file: string,
  args: string[],
  options: {
    input?: string;
    timeoutMs: number;
    cwd?: string;
    env?: Record<string, string | undefined>;
    signal?: AbortSignal;
    /** Says when everything needed has arrived, so a program that is slow to close isn't waited for. */
    isComplete?(out: string): boolean;
  },
): Promise<string> {
  const { spawn } = require("child_process") as typeof import("child_process");
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd: options.cwd, env: options.env as NodeJS.ProcessEnv, signal: options.signal });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("It took too long to answer."));
    }, options.timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (d: string) => {
      out += d;
      if (options.isComplete?.(out)) resolve(out);
    });
    child.stderr.setEncoding("utf8").on("data", (d: string) => (err += d));
    child.stdin.on("error", () => {}); // The exit handler reports why it stopped reading.
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error((err.trim() || out.trim() || `Exited with code ${code}`).slice(0, 300)));
    });
    child.stdin.end(options.input ?? "");
  });
}
