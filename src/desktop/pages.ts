export interface ToastRow {
  title: string;
  detail: string;
  buttons: { label: string; type: string; id: string }[];
}
export interface ToastData {
  rows: ToastRow[];
  sticky: boolean;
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
#warning div { display: flex; gap: 8px; margin-top: 8px; }`,
  `<main class="card"><textarea id="t" rows="1" placeholder="A thought, link or to-do" aria-label="Capture"></textarea>
<section id="warning" role="alert"><p id="message"></p><div id="choices"><button id="pick">Choose a note</button><button id="force">It's not a secret, file it</button></div></section></main>`,
  `
const t = document.getElementById("t"), warning = document.getElementById("warning");
const fit = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; };
const save = (force) => t.value.trim() && send({ type: "save", text: t.value, force });
t.addEventListener("input", () => { warning.style.display = "none"; fit(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") send({ type: "close" });
  if (e.key === "Enter" && e.target === t && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(false); }
});
document.addEventListener("mousedown", (e) => { if (!e.target.closest(".card")) send({ type: "close" }); });
window.addEventListener("blur", () => send({ type: "close" }));
document.getElementById("force").onclick = () => save(true);
document.getElementById("pick").onclick = () => send({ type: "pick", text: t.value });
function opened() { fit(); t.focus(); t.select(); }
function clear() { t.value = ""; warning.style.display = "none"; fit(); }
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
.row { display: flex; align-items: center; gap: 10px; padding: 11px 12px 11px 14px; min-height: 58px; }
.row + .row { border-top: 1px solid var(--line); }
.words { flex: 1; min-width: 0; }
.words p { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.title { font-weight: 600; } .detail { color: var(--dim); }
.buttons { display: flex; gap: 6px; flex-shrink: 0; }`,
  `<main class="card" id="rows" role="status"></main>`,
  `
const rows = document.getElementById("rows");
rows.addEventListener("mouseenter", () => send({ type: "enter" }));
rows.addEventListener("mouseleave", () => send({ type: "leave" }));
function el(tag, cls, text) { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; }
function show(d) {
  rows.replaceChildren(...d.rows.map((r) => {
    const row = el("div", "row", ""), words = el("div", "words", ""), buttons = el("div", "buttons", "");
    words.append(el("p", "title", r.title), el("p", "detail", r.detail));
    for (const b of r.buttons) { const e = el("button", "", b.label); e.onclick = () => send({ type: b.type, id: b.id }); buttons.append(e); }
    row.append(words, buttons);
    return row;
  }));
}`,
);
