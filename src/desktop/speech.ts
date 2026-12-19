import { helperPath, modelsFolder } from "./speech-model";
import { clearTimeout, setTimeout, type Timer } from "./timers";

type Child = import("child_process").ChildProcessWithoutNullStreams;
interface Answer {
  id?: number;
  ready?: boolean;
  text?: string;
  held?: boolean;
  error?: string;
}

// The first load on a Mac takes up to half a minute while macOS prepares the model.
const LOAD_MS = 120_000;
const ANSWER_MS = 90_000;

class Stopped extends Error {}

/** The program that turns speech into text. It runs only while voice is in use, and never goes online. */
export class Speech {
  private child: Child | null = null;
  private ready: Promise<void> | null = null;
  private waiting = new Map<number, { resolve(a: Answer): void; reject(e: Error): void }>();
  private next = 1;
  private idle: Timer | undefined;

  constructor(private idleMinutes: () => number) {}

  /** Starts loading the model if it isn't loaded. Safe to call at any time. */
  load(): Promise<void> {
    this.stayLoaded();
    this.ready ??= this.start();
    return this.ready;
  }

  async transcribe(path: string, hints: string[]): Promise<string> {
    try {
      return await this.listenTo(path, hints);
    } catch (e) {
      // If it crashed, a fresh start is worth one more try.
      if (!(e instanceof Stopped)) throw e;
      return await this.listenTo(path, hints);
    }
  }

  /** Whether Option, Command, Control or Shift is down, or null when that can't be told. */
  async keysHeld(): Promise<boolean | null> {
    if (!this.child) return null;
    this.stayLoaded();
    return this.ask({ keys: true }, 1000).then((a) => a.held ?? null, () => null);
  }

  stop(): void {
    clearTimeout(this.idle);
    this.child?.kill("SIGKILL");
    this.forget(this.child);
  }

  private async listenTo(path: string, hints: string[]): Promise<string> {
    await this.load();
    const answer = await this.ask({ audio: path, hints }, ANSWER_MS).catch((e) => {
      // One that has stopped answering is no use to the next recording either.
      this.stop();
      throw e;
    });
    this.stayLoaded();
    if (answer.error) throw new Error(answer.error);
    return (answer.text ?? "").trim();
  }

  private start(): Promise<void> {
    const { spawn } = require("child_process") as typeof import("child_process");
    const child: Child = spawn(helperPath(), [modelsFolder()]);
    this.child = child;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        end("The speech model took too long to load.");
      }, LOAD_MS);
      const end = (reason: string) => {
        clearTimeout(timer);
        reject(new Stopped(reason));
        this.forget(child);
      };
      child.on("error", (e) => end(e.message));
      child.on("close", () => end("The speech program stopped."));
      child.stdin.on("error", () => {}); // The close handler reports it.
      child.stderr.resume();
      let rest = "";
      child.stdout.setEncoding("utf8").on("data", (data: string) => {
        const lines = (rest + data).split("\n");
        rest = lines.pop()!;
        for (const line of lines) {
          const answer = JSON.parse(line) as Answer;
          if (answer.ready) {
            clearTimeout(timer);
            resolve();
          } else if (answer.id === undefined) end(answer.error ?? "The speech program stopped.");
          else {
            this.waiting.get(answer.id)?.resolve(answer);
            this.waiting.delete(answer.id);
          }
        }
      });
    });
  }

  private ask(request: object, ms: number): Promise<Answer> {
    const child = this.child;
    if (!child) return Promise.reject(new Stopped("The speech program stopped."));
    const id = this.next++;
    return new Promise<Answer>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new Error("The speech program took too long."));
      }, ms);
      const settle = <T>(then: (v: T) => void) => (v: T) => (clearTimeout(timer), then(v));
      this.waiting.set(id, { resolve: settle(resolve), reject: settle(reject) });
      child.stdin.write(`${JSON.stringify({ id, ...request })}\n`);
    });
  }

  private forget(child: Child | null): void {
    if (!child || this.child !== child) return;
    this.child = this.ready = null;
    const waiting = [...this.waiting.values()];
    this.waiting.clear();
    for (const w of waiting) w.reject(new Stopped("The speech program stopped."));
  }

  private stayLoaded(): void {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.stop(), this.idleMinutes() * 60_000);
  }
}
