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
  id: string;
  heard: string;
  buttons: ToastButton[];
  rows: ToastRow[];
}

const BASE_CSS = `
:root { color-scheme: light dark; --bg: #ffffff; --text: #1d1d1f; --dim: #6e6e73; --line: #00000022; --btn: #0000000d; --warn: #9a4b00; --red: #ff453a; --coral: #ff8a5c; --pink: #ed5c9b; }
@media (prefers-color-scheme: dark) { :root { --bg: #262626; --text: #ececec; --dim: #a1a1a6; --line: #ffffff26; --btn: #ffffff17; --warn: #ffb35c; } }
* { box-sizing: border-box; margin: 0; }
html, body { background: transparent; overflow: hidden; }
body { font: 15px/1.45 -apple-system, sans-serif; color: var(--text); padding: 14px 16px 20px; user-select: none; }
.card { background: var(--bg); border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 3px 10px #00000040; }
button { font: 500 13px -apple-system, sans-serif; color: var(--text); background: var(--btn); border: 0; border-radius: 6px; padding: 4px 10px; }
button:hover { filter: brightness(1.15); }
button:focus-visible { outline: 2px solid #4c8dff; }
/* Set while the window is still hidden, so the first thing seen is the start of the movement. */
.before .card { opacity: 0; }`;

// Plays a short movement, or nothing when the Mac is set to reduce motion.
const MOTION = `
const still = matchMedia("(prefers-reduced-motion: reduce)");
const SPRING = "cubic-bezier(0.2, 1.35, 0.4, 1)";
function move(e, frames, duration, easing) { if (!still.matches) e.animate(frames, { duration, easing: easing || "ease-out" }); }
function before() { document.body.classList.add("before"); }
function appear(e, frames) { document.body.classList.remove("before"); move(e, frames, 260, SPRING); }`;

// Queues what the person did until the plugin asks for it.
const BRIDGE = `
const queue = []; let waiting = null;
function send(a) { if (waiting) { const w = waiting; waiting = null; w(a); } else queue.push(a); }
function nextAction() { return queue.length ? Promise.resolve(queue.shift()) : new Promise((r) => (waiting = r)); }`;

const page = (css: string, body: string, script: string) => `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'unsafe-eval'">
<style>${BASE_CSS}${css}</style></head><body>${body}<script>${MOTION}${BRIDGE}${script}</script></body></html>`;

export const BOX_HTML = page(
  `
main { position: relative; overflow: hidden; }
main::before { content: ""; position: absolute; inset: auto 0 0; height: 2px; background: linear-gradient(90deg, var(--red), var(--coral), var(--pink)); opacity: 0.85; }
textarea { caret-color: var(--red); display: block; width: 100%; max-height: 280px; padding: 15px 18px; border: 0; outline: 0; resize: none; background: transparent; color: var(--text); font: 18px/1.45 -apple-system, sans-serif; user-select: text; }
textarea::placeholder { color: var(--dim); }
#chips { display: none; max-height: 132px; overflow-y: auto; padding: 0 14px 12px; }
.paged #chips { display: block; } .paged textarea { max-height: 180px; }
.chip { display: flex; gap: 8px; align-items: flex-start; padding: 5px 6px 5px 10px; border-radius: 8px; background: var(--btn); font-size: 13px; }
.chip + .chip { margin-top: 6px; }
.chip p { flex: 1; min-width: 0; overflow-wrap: anywhere; white-space: pre-line; }
.chip span { color: var(--dim); margin-left: 4px; }
.chip button { flex: none; padding: 1px 6px; background: transparent; color: var(--dim); }
#warning { display: none; padding: 10px 18px 14px; border-top: 1px solid var(--line); color: var(--warn); font-size: 14px; }
#warning div { display: flex; gap: 8px; margin-top: 8px; }
#bar { display: none; align-items: center; gap: 14px; width: 380px; margin: 0 auto; padding: 14px 18px; }
.listening #bar { display: flex; } .listening main { display: none; }
#bar { box-shadow: 0 3px 10px #00000040, 0 0 14px rgb(255 69 58 / calc(var(--loud, 0) * 55%)); }
#meter { flex: none; width: 172px; height: 44px; margin: -6px 0; }
#said { flex: 1; white-space: nowrap; } #said small { display: block; color: var(--dim); font-size: 12px; }`,
  `<main class="card"><textarea id="t" rows="1" placeholder="A thought, link or to-do" aria-label="Capture"></textarea>
<section id="chips" aria-label="From the page"></section>
<section id="warning" role="alert"><p id="message"></p><div id="choices"><button id="pick">Choose a note</button><button id="force">It's not a secret, file it</button></div></section></main>
<section id="bar" class="card" role="status"><canvas id="meter" aria-hidden="true"></canvas><div id="said"><span id="notice"></span><small>Let go to file it, Esc to cancel</small></div></section>`,
  `
const t = document.getElementById("t"), warning = document.getElementById("warning");
const fit = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; };
const main = document.querySelector("main"), bar = document.getElementById("bar"), isListening = () => document.body.classList.contains("listening");
// While a correction is being typed, "draft" holds what was in the box before it.
let editing = false, draft = null;
function restore() { if (draft !== null) t.value = draft; draft = null; editing = false; forget(); warning.style.display = "none"; fit(); }
function close() { send({ type: "close" }); typing(); if (editing) restore(); else forget(); }
const save = (force) => (t.value.trim() || shown()) && send({ type: "save", text: t.value, force, page: shown() || undefined });
t.addEventListener("input", () => { warning.style.display = "none"; fit(); chips(); });

// "page" is what was in front. "pasted" is the page of a link that was pasted, shown instead while that is all there is.
let page = null, pasted = null;
const onlyLink = () => (/^https?:\\/\\/\\S+$/i.test(t.value.trim()) ? t.value.trim() : "");
// Exactly what can be seen. Nothing else is ever handed over.
function shown() { return pasted && pasted.typed === onlyLink() ? pasted.page : page; }
function forget() { page = pasted = null; chips(); }
function offer(p) { if (!isListening() && !editing) { page = p; chips(); } }
function titled(d) { if (d.typed === onlyLink()) { pasted = d; chips(); } }
function drop(part) {
  const p = { ...shown(), ...(part === "quote" ? { quote: "" } : { title: "", link: "" }) };
  const left = p.link || p.quote ? p : null;
  if (shown() === page) page = left; else pasted.page = left;
  chips(); t.focus();
}
function chips() {
  const p = shown(), all = [];
  const add = (part, name, text, small, full) => {
    const chip = document.createElement("div"), words = document.createElement("p"), x = document.createElement("button");
    chip.className = "chip"; chip.title = full; words.textContent = text; x.textContent = "✕";
    if (small) { const s = document.createElement("span"); s.textContent = (text ? " " : "") + small; words.append(s); }
    x.setAttribute("aria-label", "Remove " + name); x.onclick = () => drop(part);
    chip.append(words, x); all.push(chip);
  };
  if (p && p.link) add("link", "link", p.title, new URL(p.link).hostname.replace(/^www\\./, ""), p.link);
  if (p && p.quote) add("quote", "selected text", "“" + p.quote + "”", "", "");
  document.getElementById("chips").replaceChildren(...all);
  document.body.classList.toggle("paged", all.length > 0);
}
t.addEventListener("paste", () => setTimeout(() => onlyLink() && send({ type: "link", text: onlyLink() })));
t.addEventListener("keydown", (e) => {
  // Not while the key is held down, or clearing the text would take the chips with it.
  if (e.key !== "Backspace" || t.value || e.repeat || !shown()) return;
  e.preventDefault(); drop(shown().quote ? "quote" : "link");
});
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
document.getElementById("pick").onclick = () => send({ type: "pick", text: t.value, page: shown() || undefined });
function typing() { document.body.classList.remove("listening"); }
function opened({ wasHidden, fresh }) {
  if (fresh && !editing) forget();
  typing(); fit(); t.focus(); t.select();
  if (wasHidden) appear(main, [{ opacity: 0, transform: "translateY(-8px) scale(0.96)" }, { opacity: 1, transform: "none" }]);
}
function clear() { draft ??= ""; restore(); }
function put(d) { draft ??= t.value; editing = d.editing; t.value = d.text; page = d.page || null; pasted = null; chips(); warning.style.display = "none"; fit(); }
function listen() {
  forget();
  const from = main.getBoundingClientRect();
  notice("Listening"); document.body.classList.add("listening");
  // The box draws in to become the bar.
  const to = bar.getBoundingClientRect();
  move(bar, [{ width: from.width + "px" }, { width: to.width + "px" }], 320, SPRING);
  for (const e of bar.children) move(e, [{ opacity: 0 }, { opacity: 1 }], 320);
  startWaves();
}
function notice(text) { document.getElementById("notice").textContent = text; }

// Three ribbons. Each follows the one before it, so a word runs through them instead of moving them as one.
const WIDE = 172, HIGH = 44, RIBBONS = [["#ff453a", "#ff8a5c"], ["#ff8a5c", "#ed5c9b"], ["#ed5c9b", "#ff453a"]];
const meter = document.getElementById("meter"), pen = meter.getContext("2d");
let loud = 0, swell = [0, 0, 0], drift = 0, last = 0, frame = 0;
function level(n) { loud = n; }
function startWaves() {
  cancelAnimationFrame(frame);
  const sharp = window.devicePixelRatio || 1;
  meter.width = WIDE * sharp; meter.height = HIGH * sharp; pen.scale(sharp, sharp);
  loud = 0; swell = [0, 0, 0]; last = performance.now();
  frame = requestAnimationFrame(waves);
}
function waves(now) {
  if (!isListening()) return;
  const passed = Math.min(0.1, (now - last) / 1000); last = now;
  // Up quickly and down slowly, at the same pace on any screen.
  swell = swell.map((s, i) => { const goal = i ? swell[i - 1] : loud; return s + (goal - s) * (1 - Math.exp(-passed * (goal > s ? 22 : 7))); });
  // Louder is also faster. With reduced motion they only swell.
  if (!still.matches) drift += passed * (2.2 + swell[0] * 6);
  bar.style.setProperty("--loud", swell[0].toFixed(3));
  pen.clearRect(0, 0, WIDE, HIGH);
  for (let i = RIBBONS.length - 1; i >= 0; i--) ribbon(i);
  frame = requestAnimationFrame(waves);
}
function ribbon(i) {
  const tall = 4 + swell[i] * (17 - i * 3), thick = 0.5 + swell[i] * 0.9, pace = drift * (1 + i * 0.28);
  const y = (x, twist) => HIGH / 2 + Math.sin(x * (0.062 + i * 0.017) - pace + i * 2.1 + twist) * tall * Math.sin((Math.PI * x) / WIDE) ** 2;
  const color = pen.createLinearGradient(0, 0, WIDE, 0);
  RIBBONS[i].forEach((c, at) => color.addColorStop(at, c));
  pen.beginPath();
  for (let x = 0; x <= WIDE; x += 2) pen.lineTo(x, y(x, 0));
  for (let x = WIDE; x >= 0; x -= 2) pen.lineTo(x, y(x, thick));
  pen.closePath();
  pen.fillStyle = pen.strokeStyle = color;
  pen.globalAlpha = 0.28; pen.fill();
  pen.globalAlpha = 1 - i * 0.2; pen.lineWidth = 1.6; pen.lineJoin = "round"; pen.stroke();
}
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
svg { fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.tick { width: 13px; height: 12px; margin-right: 5px; vertical-align: -1px; stroke: #2f9e5b; }
.wave { width: 28px; height: 14px; margin-right: 8px; vertical-align: -3px; stroke-width: 1.8; }
.wave path { stroke: var(--red); animation: flow 0.9s linear infinite; }
.wave path:first-child { stroke: var(--pink); opacity: 0.6; animation-duration: 1.5s; }
@keyframes flow { to { transform: translateX(-14px); } }
@media (prefers-reduced-motion: reduce) { .wave path { animation: none; } }
.choices { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; }
.choices button { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asking .choices button:not(.quiet) { background: #4c8dff33; }`,
  `<main class="card" id="rows" role="status"></main>`,
  `
const rows = document.getElementById("rows");
let count = 0, seen = new Set();
const WAVE = "M0 7" + "q3.5 -7 7 0t7 0".repeat(4);
const LOOKS = {
  done: '<svg class="tick" viewBox="0 0 13 12" aria-hidden="true"><path pathLength="1" stroke-dasharray="1" d="M1.5 6.5L5 10L11.5 2"/></svg>',
  busy: '<svg class="wave" viewBox="0 0 28 14" aria-hidden="true"><path d="' + WAVE.replaceAll("-7", "-4") + '"/><path d="' + WAVE + '"/></svg>',
};
function el(tag, cls, text) { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; }
function button(b, cls, locked) {
  const e = el("button", cls, b.label);
  e.disabled = locked;
  e.onclick = () => send({ type: b.type, id: b.id, path: b.path });
  return e;
}
// The message is drawn again on every change, so only what wasn't there before moves.
function isNew(key, now) { now.add(key); return !seen.has(key); }
function row(r, fresh) {
  const e = el("div", r.lead || !r.choices.length ? "row" : "row asking", ""), main = el("div", "main", ""), words = el("p", "", "");
  if (r.text) e.append(el("p", "part", r.text));
  if (r.look) words.insertAdjacentHTML("afterbegin", LOOKS[r.look]);
  words.append(el("span", "title", r.title), el("span", "detail", r.detail && " " + r.detail));
  main.append(words, ...r.buttons.map((b) => button(b, "", r.locked)));
  e.append(main);
  if (r.note) e.append(el("p", "note", r.note));
  if (r.choices.length) {
    const choices = el("div", "choices", "");
    if (r.lead) choices.append(el("span", "lead", r.lead));
    choices.append(...r.choices.map((b) => button(b, b.type === "other" ? "quiet" : "", r.locked)));
    e.append(choices);
  }
  if (fresh) {
    move(e, [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], 240);
    const tick = e.querySelector(".tick");
    if (tick) {
      move(tick, [{ transform: "scale(0.4)" }, { transform: "scale(1.25)", offset: 0.6 }, { transform: "none" }], 480);
      move(tick.firstChild, [{ strokeDashoffset: 1 }, { strokeDashoffset: 1, offset: 0.2 }, { strokeDashoffset: 0 }], 480);
    }
  }
  return e;
}
// Returns how tall the message wants to be.
function show(groups) {
  const now = new Set();
  rows.getAnimations().forEach((a) => a.id === "leaving" && a.cancel());
  rows.replaceChildren(...groups.map((g, i) => {
    const group = el("div", "group", ""), top = el("div", "top", "");
    const drawn = g.rows.map((r, at) => row(r, isNew([g.id, at, r.look, r.title].join("|"), now)));
    top.append(el("p", "", g.heard), ...g.buttons.map((b) => button(b, "quiet", false)));
    if (i === 0) {
      const close = button({ label: "✕", type: "close" }, "quiet", false);
      close.setAttribute("aria-label", "Close");
      // With no words to show there is no top line, so it goes beside the first row.
      (g.heard ? top : drawn[0].querySelector(".main")).append(close);
    }
    group.append(...(g.heard ? [top] : []), ...drawn);
    if (isNew(g.id, now) && count) move(group, [{ opacity: 0 }, { opacity: 1 }], 240);
    return group;
  }));
  if (groups.length > count) setTimeout(() => rows.lastChild && rows.lastChild.scrollIntoView(), 50);
  count = groups.length;
  seen = now;
  return rows.scrollHeight;
}
function arrive() { appear(rows, [{ opacity: 0, transform: "translateX(48px) scale(0.97)" }, { opacity: 1, transform: "none" }]); }
// It stays faded until the window is closed, or something new is shown.
function leave() { rows.animate([{ opacity: 1 }, { opacity: 0 }], { id: "leaving", duration: 180, fill: "forwards" }); }`,
);
