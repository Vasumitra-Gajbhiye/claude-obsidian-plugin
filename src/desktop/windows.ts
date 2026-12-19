import type { PageInfo } from "../core/page";
import { BOX_HTML, TOAST_HTML, type ToastGroup } from "./pages";
import { clearTimeout, setTimeout, type Timer } from "./timers";

/** The few Electron features used here, reached through Obsidian's own window. */
interface Win {
  loadURL(url: string): Promise<void>;
  show(): void;
  showInactive(): void;
  hide(): void;
  destroy(): void;
  isDestroyed(): boolean;
  isVisible(): boolean;
  setBounds(b: { x: number; y: number; width: number; height: number }): void;
  setAlwaysOnTop(on: boolean, level: string): void;
  setVisibleOnAllWorkspaces(on: boolean, options: object): void;
  webContents: { executeJavaScript(code: string, userGesture?: boolean): Promise<any> };
}
interface Remote {
  BrowserWindow: new (options: object) => Win;
  globalShortcut: { register(key: string, run: () => void): boolean; unregister(key: string): void };
  screen: {
    getCursorScreenPoint(): { x: number; y: number };
    getDisplayNearestPoint(p: object): { workArea: { x: number; y: number; width: number; height: number } };
  };
  systemPreferences: {
    getMediaAccessStatus(type: string): string;
    askForMediaAccess(type: string): Promise<boolean>;
    isTrustedAccessibilityClient(prompt: boolean): boolean;
  };
}

export function remote(): Remote {
  return (require("electron") as { remote: Remote }).remote;
}

/** Registers a system-wide hotkey. Returns false if it is invalid or already taken. */
export function registerHotkey(key: string, run: () => void): boolean {
  const { globalShortcut } = remote();
  try {
    globalShortcut.unregister(key);
    return globalShortcut.register(key, run);
  } catch {
    return false;
  }
}

export function unregisterHotkey(key: string): void {
  try {
    remote().globalShortcut.unregister(key);
  } catch {
    // It was never valid, so there is nothing to release.
  }
}

export type PageAction = { type: string; text?: string; id?: string; path?: string; force?: boolean; page?: PageInfo };

/**
 * A small always-on-top window. Its page has no access to Node or the vault: it only hands back
 * what the person did, through a promise the plugin waits on.
 */
class FloatingWindow {
  private win: Win | null = null;
  /** The same window, known from the moment it exists, so one that is still loading can be closed. */
  private made: Win | null = null;
  private opening: Promise<Win> | null = null;

  constructor(
    private html: string,
    private focusable: boolean,
    private onAction: (a: PageAction) => void,
  ) {}

  async ready(): Promise<Win> {
    if (this.win && !this.win.isDestroyed()) return this.win;
    this.opening ??= this.open().finally(() => (this.opening = null));
    return this.opening;
  }

  private async open(): Promise<Win> {
    const win = new (remote().BrowserWindow)({
      width: 10,
      height: 10,
      show: false,
      frame: false,
      transparent: true,
      hasShadow: false,
      resizable: false,
      movable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: this.focusable,
      // A panel takes typing without bringing the rest of Obsidian to the front.
      type: "panel",
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
    });
    this.made = win;
    win.setAlwaysOnTop(true, "screen-saver");
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(this.html)}`);
    this.win = win;
    void this.listen(win);
    return win;
  }

  private async listen(win: Win): Promise<void> {
    try {
      while (this.win === win && !win.isDestroyed()) {
        this.onAction((await win.webContents.executeJavaScript("nextAction()")) as PageAction);
      }
    } catch {
      // The window was closed while waiting.
    }
  }

  async call(fn: string, data: unknown): Promise<unknown> {
    return (await this.ready()).webContents.executeJavaScript(`${fn}(${JSON.stringify(data)})`, true);
  }

  isVisible(): boolean {
    return !!this.win && !this.win.isDestroyed() && this.win.isVisible();
  }

  hide(): void {
    if (this.isVisible()) this.win!.hide();
  }

  destroy(): void {
    const win = this.made;
    this.win = this.made = null;
    if (win && !win.isDestroyed()) win.destroy();
  }
}

function workArea() {
  const { screen } = remote();
  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
}

const BOX = { width: 660, height: 420 };
const TOAST_WIDTH = 428;
/** The see-through space above and below the message, and its border. */
const TOAST_EDGES = 28;

/** The box you type into, shown over whatever app is in front. */
export class CaptureBox {
  private window: FloatingWindow;
  private opening: Promise<void> = Promise.resolve();

  constructor(onAction: (a: PageAction) => void) {
    this.window = new FloatingWindow(BOX_HTML, true, (a) => {
      if (a.type === "close") this.window.hide();
      onAction(a);
    });
  }

  /** Opens the window ahead of time so the first press of the hotkey is instant. */
  async prepare(): Promise<void> {
    await this.window.ready();
  }

  async toggle(): Promise<void> {
    if (this.window.isVisible()) return this.window.hide();
    this.opening = this.open(true);
    await this.opening;
  }

  isVisible(): boolean {
    return this.window.isVisible();
  }

  hide(): void {
    this.window.hide();
    // Ready for typing, so the bar doesn't flash up the next time it opens.
    this.window.call("typing", null).catch(() => {});
  }

  /** Opens with this text in it. What was being typed comes back once it is dealt with. */
  async put(text: string, editing: boolean, page?: PageInfo | null): Promise<void> {
    await this.window.call("put", { text, editing, page });
    await this.open(false);
  }

  /** Shows what was in front when the box opened. */
  async offer(page: PageInfo): Promise<void> {
    await this.window.call("offer", page);
  }

  /** Shows the title of a link that was pasted, if it is still all there is in the box. */
  async titled(typed: string, page: PageInfo): Promise<void> {
    await this.window.call("titled", { typed, page });
  }

  /** Turns the open box into a small bar with waves that follow the voice. */
  async listen(): Promise<void> {
    await this.opening;
    await this.window.call("listen", null);
  }

  async notice(text: string): Promise<void> {
    await this.window.call("notice", text);
  }

  /** From 0 to 1. */
  level(level: number): void {
    this.window.call("level", level).catch(() => {});
  }

  /** `fresh` means opened by the person, so nothing shown last time comes back except their words. */
  private async open(fresh: boolean): Promise<void> {
    const win = await this.window.ready();
    const wasHidden = !this.window.isVisible();
    if (wasHidden) await this.window.call("before", null);
    const area = workArea();
    win.setBounds({
      x: Math.round(area.x + (area.width - BOX.width) / 2),
      y: Math.round(area.y + area.height * 0.22),
      ...BOX,
    });
    win.show();
    await this.window.call("opened", { wasHidden, fresh });
  }

  /** Call once the text is safely saved. Until then the box keeps it. */
  async done(): Promise<void> {
    this.window.hide();
    await this.window.call("clear", null);
  }

  async warn(message: string, secret: boolean): Promise<void> {
    await this.window.call("warn", { message, secret });
  }

  destroy(): void {
    this.window.destroy();
  }
}

/** How long the message takes to fade once its time is up. */
const LEAVE_MS = 200;

/** Small message in the corner saying where things went. Never takes focus. */
export class Toast {
  private window: FloatingWindow;
  private timer: Timer | undefined;
  /** Goes up each time it is closed, so a message still being drawn then doesn't open afterwards. */
  private closed = 0;
  private area = { x: 0, y: 0, width: 0, height: 0 };
  private height = 0;

  /** `onAction` also gets "close" when the person closes it, and "hidden" when its time is up. */
  constructor(private onAction: (a: PageAction) => void) {
    this.window = new FloatingWindow(TOAST_HTML, false, (a) => {
      if (a.type === "close") this.hide();
      onAction(a);
    });
  }

  /** Opens the window ahead of time, so the first message is instant. */
  async prepare(): Promise<void> {
    this.place(await this.window.ready(), 10);
  }

  /** Shows this for a while, or changes what is already showing without closing it. */
  async show(groups: ToastGroup[], ms: number): Promise<void> {
    clearTimeout(this.timer);
    const { closed } = this;
    const win = await this.window.ready();
    if (!this.window.isVisible()) {
      // It stays on the screen it opened on. The width has to be right before the height is measured.
      this.area = workArea();
      this.place(win, this.height);
      await this.window.call("before", null);
    }
    if (closed !== this.closed) return;
    const wanted = Number(await this.window.call("show", groups)) + TOAST_EDGES;
    this.place(win, Math.min(wanted, Math.round(this.area.height * 0.7)));
    if (closed !== this.closed) return;
    if (!this.window.isVisible()) {
      win.showInactive();
      void this.window.call("arrive", null).catch(() => {});
    }
    this.hideIn(ms);
  }

  hide(): void {
    clearTimeout(this.timer);
    this.closed++;
    this.window.hide();
    this.window.call("show", []).catch(() => {});
  }

  destroy(): void {
    clearTimeout(this.timer);
    this.closed++;
    this.window.destroy();
  }

  private place(win: Win, height: number): void {
    this.height = height;
    win.setBounds({ ...this.corner(), width: TOAST_WIDTH, height });
  }

  private corner(): { x: number; y: number } {
    return { x: this.area.x + this.area.width - TOAST_WIDTH - 8, y: this.area.y + 8 };
  }

  /** Never closes under the mouse, and leaves a moment after the mouse has gone. */
  private hideIn(ms: number, wasOver = false): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.mouseIsOver()) return this.hideIn(500, true);
      if (wasOver) return this.hideIn(3000);
      this.window.call("leave", null).catch(() => {});
      this.timer = setTimeout(() => {
        this.hide();
        this.onAction({ type: "hidden" });
      }, LEAVE_MS);
    }, ms);
  }

  private mouseIsOver(): boolean {
    const mouse = remote().screen.getCursorScreenPoint();
    const { x, y } = this.corner();
    return mouse.x >= x && mouse.x < x + TOAST_WIDTH && mouse.y >= y && mouse.y < y + this.height;
  }
}
