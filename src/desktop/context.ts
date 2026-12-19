import { run } from "./run";

/**
 * Looks at the app in front, and answers with JSON or nothing. It runs outside Obsidian, so a slow
 * browser can't hold the box up.
 *
 * - Only a browser that is already in front is asked, by its process id, so none is ever started.
 * - A private window gives nothing. So does a window that can't be told from a private one.
 * - The box has the keyboard by now, so the browser itself is asked what is selected in it.
 */
const SCRIPT = `
ObjC.import("AppKit");
ObjC.import("ScriptingBridge");
ObjC.import("ApplicationServices");
ObjC.bindFunction("AXUIElementCreateApplication", ["id", ["int"]]);
ObjC.bindFunction("AXUIElementSetMessagingTimeout", ["int", ["id", "float"]]);
ObjC.bindFunction("AXUIElementCopyAttributeValue", ["int", ["id", "id", "id*"]]);
ObjC.bindFunction("AXUIElementCopyParameterizedAttributeValue", ["int", ["id", "id", "id", "id*"]]);
const MOST = 10000;

function get(el, name) {
  const found = Ref();
  return $.AXUIElementCopyAttributeValue(el, $(name), found) === 0 ? found[0] : null;
}
function words(value) {
  const text = value ? ObjC.unwrap(value) : "";
  return typeof text === "string" ? text.slice(0, MOST) : "";
}
function list(value) {
  const all = [];
  if (value) for (let i = 0; i < Number(value.count); i++) all.push(value.objectAtIndex(i));
  return all;
}

function selected(app) {
  const el = get(app, "AXFocusedUIElement");
  if (!el) return "";
  // Passwords, and the one-line boxes that also hold card numbers and shown passwords.
  if (words(get(el, "AXSubrole")) === "AXSecureTextField") return "";
  if (["AXTextField", "AXComboBox"].includes(words(get(el, "AXRole")))) return "";
  // Text selected in the browser's own address bar or menus isn't part of the page.
  let part = el, inPage = false;
  for (let i = 0; part && !inPage && i < 80; i++) {
    inPage = words(get(part, "AXRole")) === "AXWebArea";
    part = get(part, "AXParent");
  }
  if (!inPage) return "";
  const text = words(get(el, "AXSelectedText"));
  if (text) return text;
  const range = get(el, "AXSelectedTextMarkerRange"), found = Ref();
  if (!range) return "";
  return $.AXUIElementCopyParameterizedAttributeValue(el, $("AXStringForTextMarkerRange"), range, found) === 0 ? words(found[0]) : "";
}

/** Where the browser's front window really is on the screen, ignoring thin strips such as a toolbar. */
function onScreen(pid) {
  for (const w of list(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(17, 0)))) {
    const number = (d, key) => Number(d.objectForKey(key).js), box = w.objectForKey("kCGWindowBounds");
    if (number(w, "kCGWindowOwnerPID") !== pid || number(w, "kCGWindowLayer") !== 0 || number(box, "Height") < 200) continue;
    return [number(box, "X"), number(box, "Width"), number(box, "Height")].map(Math.round).join();
  }
  return "";
}

function chrome(pid, app) {
  const windows = $.SBApplication.applicationWithProcessIdentifier(pid).valueForKey("windows");
  const look = () => {
    if (!Number(windows.count)) return null;
    // Whether a window is private is fixed when it is made, so holding on to one window is enough.
    const id = windows.objectAtIndex(0).valueForKey("id"), window = windows.objectWithID(id);
    if (ObjC.unwrap(window.valueForKey("mode")) !== "normal") return null;
    const place = (w) => {
      const b = w.valueForKey("bounds").rectValue;
      return [b.origin.x, b.size.width, b.size.height].map(Math.round).join();
    };
    const here = place(window);
    if (here !== onScreen(pid)) return null;
    // A private window in the same place can't be told from this one on the screen, so it might be the one in front.
    if (list(windows).some((w) => ObjC.unwrap(w.valueForKey("mode")) !== "normal" && place(w) === here)) return null;
    const tab = window.valueForKey("activeTab");
    return { id: String(ObjC.unwrap(id)), link: words(tab.valueForKey("URL")), title: words(tab.valueForKey("title")) };
  };
  return twice(look, app);
}

/**
 * Apple doesn't say whether a Safari window is private. Only an ordinary one has the button that picks
 * a tab group, so a window without it counts as private. Checked on this version only.
 */
const SAFARI = 27;
function safari(pid, app, version) {
  if (!app || parseInt(version) !== SAFARI) return null;
  return twice(() => {
    const window = get(app, "AXFocusedWindow");
    if (!window) return null;
    let normal = false, page = null, count = 0;
    (function search(el, depth) {
      if (depth > 14 || count++ > 400) return;
      if (words(get(el, "AXRole")) === "AXWebArea") { page = page || el; return; }
      if (words(get(el, "AXIdentifier")).startsWith("TabGroupPickerButton")) normal = true;
      for (const child of list(get(el, "AXChildren"))) search(child, depth + 1);
    })(window, 0);
    const address = normal && page && get(page, "AXURL");
    if (!address) return null;
    const title = words(get(page, "AXTitle")) || words(get(page, "AXDescription")) || words(get(window, "AXTitle"));
    return { id: words(get(window, "AXIdentifier")), link: words(address.absoluteString), title };
  }, app);
}

/** Looks again after reading the selection. If the window or page changed meanwhile, nothing is used. */
function twice(look, app) {
  const first = look();
  if (!first) return null;
  const quote = app ? selected(app) : "";
  const second = look();
  if (!second || second.id !== first.id || second.link !== first.link) return null;
  return { title: second.title, link: second.link, quote };
}

function run([blocked]) {
  const front = $.NSWorkspace.sharedWorkspace.frontmostApplication, pid = Number(front.processIdentifier);
  const id = ObjC.unwrap(front.bundleIdentifier) || "", name = ObjC.unwrap(front.localizedName) || "";
  if (JSON.parse(blocked).some((b) => [id, name].some((n) => n.toLowerCase() === b.toLowerCase()))) return "";
  if (id !== "com.google.Chrome" && id !== "com.apple.Safari") return "";
  // This only asks whether the permission is there. It never shows a prompt.
  const app = $.AXIsProcessTrusted() ? $.AXUIElementCreateApplication(pid) : null;
  if (app) $.AXUIElementSetMessagingTimeout(app, 1);
  const version = () => ObjC.unwrap($.NSBundle.bundleWithURL(front.bundleURL).infoDictionary.objectForKey("CFBundleShortVersionString"));
  const page = id === "com.google.Chrome" ? chrome(pid, app) : safari(pid, app, version());
  return page ? JSON.stringify(page) : "";
}`;

// The first time, macOS asks whether Obsidian may control the browser, and this waits for the answer.
const TIMEOUT_MS = 60_000;

/**
 * The page in front, unchecked, or null. Nothing that goes wrong here is reported or logged, because an
 * error could hold a title or link. `reader` is another program to ask, which only the checks use.
 */
export async function readPage(blockedApps: string[], reader = ""): Promise<unknown> {
  try {
    const args = ["-l", "JavaScript", "-e", SCRIPT, JSON.stringify(blockedApps)];
    const out = await run(reader || "/usr/bin/osascript", args, { timeoutMs: TIMEOUT_MS });
    return out.trim() ? JSON.parse(out) : null;
  } catch {
    return null;
  }
}
