export interface ToastButton {
  label: string;
  type: string;
  id: string;
  /** The place a choice stands for. */
  path?: string;
}
/** One thing from a capture: where it went, and where else it could go. */
export interface ToastRow {
  /** Which part of the capture this is, when there are several. */
  text: string;
  title: string;
  detail: string;
  /** A second line, such as why something couldn't be done. */
  note: string;
  look: "busy" | "done" | "";
  buttons: ToastButton[];
  choices: ToastButton[];
  /** Goes before the choices, such as "Move to". */
  lead: string;
  /** While something is happening, its buttons can't be pressed again. */
  locked: boolean;
}
/** One capture. The message holds more than one when they come close together. */
export interface ToastGroup {
  heard: string;
  buttons: ToastButton[];
  rows: ToastRow[];
}

const BASE_CSS = `
:root { color-scheme: light dark; --bg: #ffffff; --text: #1d1d1f; --dim: #6e6e73; --line: #00000022; --btn: #0000000d; --warn: #9a4b00; }
@media (prefers-color-scheme: dark) { :root { --bg: #262626; --text: #ececec; --dim: #a1a1a6; --line: #ffffff26; --btn: #ffffff17; --warn: #ffb35c; } }
* { box-sizing: border-box; margin: 0; }
html, body { background: transparent; overflow: hidden; }
body { font: 15px/1.45 -apple-system, sans-serif; color: var(--text); padding: 14px 16px 20px; user-select: none; }
.card { background: var(--bg); border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 3px 10px #00000040; }
button { font: 500 13px -apple-system, sans-serif; color: var(--text); background: var(--btn); border: 0; border-radius: 6px; padding: 4px 10px; }
button:hover { filter: brightness(1.15); }
button:focus-visible { outline: 2px solid #4c8dff; }`;

// Queues what the person did until the plugin asks for it.
const BRIDGE = `
const queue = []; let waiting = null;
function send(a) { if (waiting) { const w = waiting; waiting = null; w(a); } else queue.push(a); }
function nextAction() { return queue.length ? Promise.resolve(queue.shift()) : new Promise((r) => (waiting = r)); }`;

const page = (css: string, body: string, script: string) => `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'unsafe-eval'">
<style>${BASE_CSS}${css}</style></head><body>${body}<script>${BRIDGE}${script}</script></body></html>`;

export const BOX_HTML = page(
  `
textarea { display: block; width: 100%; max-height: 280px; padding: 15px 18px; border: 0; outline: 0; resize: none; background: transparent; color: var(--text); font: 18px/1.45 -apple-system, sans-serif; user-select: text; }
textarea::placeholder { color: var(--dim); }
#warning { display: none; padding: 10px 18px 14px; border-top: 1px solid var(--line); color: var(--warn); font-size: 14px; }
#warning div { display: flex; gap: 8px; margin-top: 8px; }
#bar { display: none; align-items: center; gap: 14px; width: 380px; margin: 0 auto; padding: 14px 18px; }
.listening #bar { display: flex; } .listening main { display: none; }
#meter { display: flex; align-items: center; gap: 3px; height: 26px; }
#meter i { width: 4px; height: 100%; border-radius: 2px; background: #ff453a; transform: scaleY(0.12); transition: transform 80ms linear; }
#said { flex: 1; } #said small { display: block; color: var(--dim); font-size: 12px; }`,
  `<main class="card"><textarea id="t" rows="1" placeholder="A thought, link or to-do" aria-label="Capture"></textarea>
<section id="warning" role="alert"><p id="message"></p><div id="choices"><button id="pick">Choose a note</button><button id="force">It's not a secret, file it</button></div></section></main>
<section id="bar" class="card" role="status"><div id="meter" aria-hidden="true">${"<i></i>".repeat(9)}</div><div id="said"><span id="notice"></span><small>Let go to file it, Esc to cancel</small></div></section>`,
  `
const t = document.getElementById("t"), warning = document.getElementById("warning");
const fit = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; };
const bars = [...document.querySelectorAll("#meter i")], isListening = () => document.body.classList.contains("listening");
// While a correction is being typed, "draft" holds what was in the box before it.
let editing = false, draft = null;
function restore() { if (draft !== null) t.value = draft; draft = null; editing = false; warning.style.display = "none"; fit(); }
function close() { send({ type: "close" }); typing(); if (editing) restore(); }
const save = (force) => t.value.trim() && send({ type: "save", text: t.value, force });
t.addEventListener("input", () => { warning.style.display = "none"; fit(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") close();
  if (e.key === "Enter" && e.target === t && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(false); }
});
document.addEventListener("keyup", (e) => { if (["Alt", "Meta", "Control", "Shift"].includes(e.key)) send({ type: "release" }); });
// Clicking away closes the box, but never cuts off talking or loses a half-made correction.
const away = () => { if (!isListening() && !editing) close(); };
document.addEventListener("mousedown", (e) => { if (!e.target.closest(".card")) away(); });
window.addEventListener("blur", away);
document.getElementById("force").onclick = () => save(true);
document.getElementById("pick").onclick = () => send({ type: "pick", text: t.value });
function typing() { document.body.classList.remove("listening"); }
function opened() { typing(); fit(); t.focus(); t.select(); }
function clear() { draft ??= ""; restore(); }
function put(d) { draft ??= t.value; editing = d.editing; t.value = d.text; warning.style.display = "none"; fit(); }
function listen() { level(0); notice("Listening"); document.body.classList.add("listening"); }
function notice(text) { document.getElementById("notice").textContent = text; }
function level(n) { bars.forEach((b, i) => (b.style.transform = "scaleY(" + Math.max(0.12, n * (1 - Math.abs(i - 4) * 0.17)) + ")")); }
function warn(d) {
  document.getElementById("message").textContent = d.message;
  document.getElementById("choices").style.display = d.secret ? "flex" : "none";
  warning.style.display = "block";
}
fit();`,
);

export const TOAST_HTML = page(
  `
body { font-size: 13px; padding: 8px 14px 18px; }
#rows { max-height: calc(100vh - 26px); overflow-y: auto; }
p { overflow-wrap: anywhere; }
button { font-size: 12.5px; padding: 3px 9px; }
button:disabled { opacity: 0.5; }
button.quiet { background: transparent; color: var(--dim); padding: 3px 5px; }
.group + .group { border-top: 4px solid var(--line); }
.top { display: flex; gap: 4px; align-items: flex-start; padding: 9px 10px 8px 14px; color: var(--dim); }
.top p { flex: 1; min-width: 0; padding-top: 1px; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
.row { padding: 9px 10px 11px 14px; }
.row + .row, .top + .row { border-top: 1px solid var(--line); }
.main { display: flex; gap: 8px; align-items: center; }
.main p { flex: 1; min-width: 0; }
.title { font-weight: 600; } .detail, .note, .lead { color: var(--dim); }
.part { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.done::before { content: "✓ "; color: #2f9e5b; }
.busy::before { content: ""; display: inline-block; width: 10px; height: 10px; margin-right: 7px; border: 2px solid var(--line); border-top-color: var(--dim); border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.choices { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; }
.choices button { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asking .choices button:not(.quiet) { background: #4c8dff33; }`,
  `<main class="card" id="rows" role="status"></main>`,
  `
const rows = document.getElementById("rows");
let count = 0;
function el(tag, cls, text) { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; }
function button(b, cls, locked) {
  const e = el("button", cls, b.label);
  e.disabled = locked;
  e.onclick = () => send({ type: b.type, id: b.id, path: b.path });
  return e;
}
function row(r) {
  const e = el("div", r.lead || !r.choices.length ? "row" : "row asking", ""), main = el("div", "main", ""), words = el("p", "", "");
  if (r.text) e.append(el("p", "part", r.text));
  words.append(el("span", "title " + r.look, r.title), el("span", "detail", r.detail && " " + r.detail));
  main.append(words, ...r.buttons.map((b) => button(b, "", r.locked)));
  e.append(main);
  if (r.note) e.append(el("p", "note", r.note));
  if (r.choices.length) {
    const choices = el("div", "choices", "");
    if (r.lead) choices.append(el("span", "lead", r.lead));
    choices.append(...r.choices.map((b) => button(b, b.type === "other" ? "quiet" : "", r.locked)));
    e.append(choices);
  }
  return e;
}
// Returns how tall the message wants to be.
function show(groups) {
  rows.replaceChildren(...groups.map((g, i) => {
    const group = el("div", "group", ""), top = el("div", "top", "");
    top.append(el("p", "", g.heard), ...g.buttons.map((b) => button(b, "quiet", false)));
    if (i === 0) {
      const close = button({ label: "✕", type: "close" }, "quiet", false);
      close.setAttribute("aria-label", "Close");
      top.append(close);
    }
    group.append(top, ...g.rows.map(row));
    return group;
  }));
  if (groups.length > count) setTimeout(() => rows.lastChild && rows.lastChild.scrollIntoView(), 50);
  count = groups.length;
  return rows.scrollHeight;
}`,
);
