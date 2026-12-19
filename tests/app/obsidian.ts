import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DEFAULT_SETTINGS, type Settings } from "../../src/settings";
import { FakeBrowser } from "./fake-browser";
import { FakeModel } from "./fake-model";
import { Page, until } from "./page";

const OBSIDIAN = "/Applications/Obsidian.app";
/** Set SHOW_WINDOWS=1 to watch the checks. They take over the keyboard while they run. */
const SHOW = !!process.env.SHOW_WINDOWS;
export const PLUGIN = "quick-capture-filing";
/** Not the default, which the person's own Obsidian is probably holding. Each copy running at once has its own. */
export const HOTKEY = `Control+Alt+Shift+F${process.env.VITEST_POOL_ID ?? 1}`;

/** A second Obsidian with its own profile and a made-up vault, both in a temporary folder. */
export class TestObsidian {
  readonly model: FakeModel;
  readonly browser: FakeBrowser;
  main!: Page;
  private pid = 0;
  private port = "";

  private constructor(readonly root: string) {
    this.model = new FakeModel(join(root, "model"));
    this.browser = new FakeBrowser(join(root, "browser"));
  }

  /** `flags` are extra options for the browser inside Obsidian, such as a made-up microphone. */
  static async start(
    notes: Record<string, string>,
    settings: Partial<Settings> = {},
    flags: (o: TestObsidian) => string[] = () => [],
  ): Promise<TestObsidian> {
    const test = new TestObsidian(mkdtempSync(join(tmpdir(), "quick-capture-")));
    try {
      test.prepare(notes, settings);
      await test.launch(flags(test));
      return test;
    } catch (e) {
      await test.stop();
      throw e;
    }
  }

  private prepare(notes: Record<string, string>, settings: Partial<Settings>): void {
    const plugin = `.obsidian/plugins/${PLUGIN}`;
    for (const [path, text] of Object.entries(notes)) this.write(path, text);
    // Deleted notes go to a folder in the test vault, not to the Mac's bin.
    this.write(".obsidian/app.json", JSON.stringify({ trashOption: "local" }));
    this.write(".obsidian/community-plugins.json", JSON.stringify([PLUGIN]));
    this.write(
      `${plugin}/data.json`,
      JSON.stringify({
        settings: {
          ...DEFAULT_SETTINGS,
          hotkey: HOTKEY,
          binary: this.model.binary,
          // Otherwise made-up to-dos would appear in the person's real Reminders.
          useReminders: false,
          // The person's real browser is never read, and no real site is contacted.
          pageReader: this.browser.program,
          fetchTitles: false,
          ...settings,
        },
        log: [],
      }),
    );
    for (const file of ["main.js", "manifest.json"]) cpSync(file, this.path(`${plugin}/${file}`));

    mkdirSync(join(this.root, "profile"), { recursive: true });
    const vaults = { test: { path: join(this.root, "vault"), ts: 1, open: true } };
    writeFileSync(join(this.root, "profile/obsidian.json"), JSON.stringify({ vaults, updateDisabled: true }));
  }

  private async launch(flags: string[]): Promise<void> {
    const profile = join(this.root, "profile");
    const args = [`--user-data-dir=${profile}`, "--remote-debugging-port=0", ...flags];
    // Without this, macOS can ask about reopening windows after a crash, and wait for an answer.
    args.push("-ApplePersistenceIgnoreState", "YES");
    // -n starts a separate copy. -g and -j keep it in the background and hidden.
    execFileSync("/usr/bin/open", ["-n", ...(SHOW ? [] : ["-g", "-j"]), "-a", OBSIDIAN, "--args", ...args]);
    this.pid = await until("the process id", () => processUsing(profile));
    this.cleanUpIfInterrupted();

    const portFile = join(profile, "DevToolsActivePort");
    await until("Obsidian to start", () => existsSync(portFile), 30_000);
    this.port = readFileSync(portFile, "utf8").split("\n")[0]!;
    this.main = await this.connect((t) => t.url.startsWith("app://"));
    await until("the first window", () =>
      this.main.run(() => !!(window as any).require?.("electron")?.remote?.app).catch(() => false),
    );
    await this.keepOutOfTheWay();
    await until("the vault to open", () => this.main.run(() => !!(window as any).app?.workspace?.layoutReady), 30_000);
    // Obsidian asks whether to trust any vault it hasn't seen. This one was made up a moment ago, so
    // answer once and reload. It then opens without the question, and loads the plugin as usual.
    await this.main.run(async () => {
      await (window as any).app.plugins.setEnable(true);
      (window as any).beforeReload = true;
      setTimeout(() => location.reload());
    });
    await until("the plugin to load", () =>
      this.main
        .run((id) => {
          const { app, beforeReload } = window as any;
          return !beforeReload && app?.workspace?.layoutReady && !!app.plugins.plugins[id];
        }, PLUGIN)
        .catch(() => false),
    );
  }

  /** Makes every window see-through and unable to take the keyboard, so the person can keep working. */
  async keepOutOfTheWay(): Promise<void> {
    if (SHOW) return;
    await this.main.run(() => {
      const { app, BrowserWindow } = (window as any).require("electron").remote;
      app.dock?.hide();
      for (const win of BrowserWindow.getAllWindows()) {
        win.setOpacity(0);
        win.setIgnoreMouseEvents(true);
        win.setFocusable(false);
      }
    });
  }

  /** Stops only the copy started here, by its process id. */
  async stop(): Promise<void> {
    this.main?.close();
    // Asking it to quit while it is still starting can crash it, and macOS then shows a dialog.
    if (this.signal("SIGKILL")) await until("Obsidian to stop", () => !this.signal(0));
    rmSync(this.root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }

  /** A separate process that outlives this one, so stopping the checks half way leaves nothing running. */
  private cleanUpIfInterrupted(): void {
    const script = 'while kill -0 "$1"; do sleep 1; done; kill -9 "$2"; sleep 1; rm -rf "$3"';
    const args = ["-c", script, "sh", process.pid, this.pid, this.root].map(String);
    spawn("/bin/sh", args, { detached: true, stdio: "ignore" }).unref();
  }

  /** Returns false when the process is no longer there. */
  private signal(signal: NodeJS.Signals | 0): boolean {
    try {
      return this.pid > 0 && process.kill(this.pid, signal);
    } catch {
      return false;
    }
  }

  /** Finds a window by its address. The floating windows are `data:` pages told apart by their content. */
  async connect(matches: (target: { url: string }) => boolean): Promise<Page> {
    const target = await until("a window", async () => {
      const list = (await (await fetch(`http://127.0.0.1:${this.port}/json`)).json()) as {
        url: string;
        webSocketDebuggerUrl: string;
      }[];
      return list.find(matches);
    });
    return Page.connect(target.webSocketDebuggerUrl);
  }

  box(): Promise<Page> {
    return this.connect((t) => t.url.startsWith("data:") && decodeURIComponent(t.url).includes('id="t"'));
  }

  toast(): Promise<Page> {
    return this.connect((t) => t.url.startsWith("data:") && decodeURIComponent(t.url).includes('id="rows"'));
  }

  /** Where the plugin keeps what voice needs, outside the vault. */
  get voiceFolder(): string {
    return join(this.root, "profile/quick-capture-filing");
  }

  path(note: string): string {
    return join(this.root, "vault", note);
  }

  read(note: string): string {
    return readFileSync(this.path(note), "utf8");
  }

  exists(note: string): boolean {
    return existsSync(this.path(note));
  }

  write(note: string, text: string): void {
    mkdirSync(dirname(this.path(note)), { recursive: true });
    writeFileSync(this.path(note), text);
  }
}

/** The main process of the copy started with this profile, or 0. The profile's folder name is unique. */
function processUsing(profile: string): number {
  const list = execFileSync("/bin/ps", ["-Axo", "pid=,command="], { encoding: "utf8" });
  const line = list.split("\n").find((l) => l.includes("/MacOS/Obsidian ") && l.includes(`--user-data-dir=${profile}`));
  return Number(line?.trim().split(" ")[0] ?? 0);
}
