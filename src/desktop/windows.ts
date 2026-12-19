import { BOX_HTML, TOAST_HTML, type ToastData, type ToastRow } from "./pages";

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

export type PageAction = { type: string; text?: string; id?: string; force?: boolean };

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

  async call(fn: string, data: unknown): Promise<void> {
    await (await this.ready()).webContents.executeJavaScript(`${fn}(${JSON.stringify(data)})`, true);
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
const TOAST_WIDTH = 400;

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
    this.opening = this.open();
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
  async put(text: string, editing: boolean): Promise<void> {
    await this.window.call("put", { text, editing });
    await this.open();
  }

  /** Turns the open box into a small bar with a level meter. */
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

  private async open(): Promise<void> {
    const win = await this.window.ready();
    const area = workArea();
    win.setBounds({
      x: Math.round(area.x + (area.width - BOX.width) / 2),
      y: Math.round(area.y + area.height * 0.22),
      ...BOX,
    });
    win.show();
    await this.window.call("opened", null);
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

/** Small message in the corner saying where things went. Never takes focus. */
export class Toast {
  private window: FloatingWindow;
  private timer = 0;

  constructor(onAction: (a: PageAction) => void) {
    this.window = new FloatingWindow(TOAST_HTML, false, (a) => {
      if (a.type === "enter") window.clearTimeout(this.timer);
      else if (a.type === "leave") this.hideIn(3000);
      else if (a.type === "close") this.window.hide();
      else onAction(a);
    });
  }

  async show(data: ToastData): Promise<void> {
    const win = await this.window.ready();
    const lines = (r: ToastRow) => (r.tall ? Math.min(4, Math.ceil(r.detail.length / 38)) : 1);
    const height = 60 + data.rows.reduce((sum, r) => sum + 48 + lines(r) * 19, 0);
    const area = workArea();
    win.setBounds({ x: area.x + area.width - TOAST_WIDTH - 8, y: area.y + 8, width: TOAST_WIDTH, height });
    await this.window.call("show", data);
    win.showInactive();
    this.hideIn(data.sticky ? 20_000 : 6000);
  }

  hide(): void {
    window.clearTimeout(this.timer);
    this.window.hide();
  }

  destroy(): void {
    window.clearTimeout(this.timer);
    this.window.destroy();
  }

  private hideIn(ms: number): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.window.hide(), ms);
  }
}
