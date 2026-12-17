// wake.mjs: "Ten messages arrive. One wake goes out."
// Archetype: a timed mechanism that autoplays once. Pools hold the actors;
// one session's log fills cell by cell; a gate closes, one wake travels,
// the worker reads the rest in the same turn, the cursor advances, the gate
// reopens. Every animated element's base style is its final state.
import { esc, text, textEnd, textMid, box, zone, log, cursor, agent, person, event, timer, curve, route, headed, path, fade, entry, kf, badge } from "../kit.mjs";

const P = "wk";
const W = 1136, H = 470, TOTAL = 9000;
const k = kf(P, TOTAL);

// Rows inside the router: a label on the left, a mono status on the right.
const row = (x, y, w, label, status, cls = "o-card") =>
  box(x, y, w, 32, cls, 8) + text(x + 12, y + 21, esc(label), "t-gloss t-ink") + (status ? textEnd(x + w - 12, y + 21, status, "t-mono") : "");

// ── times (ms) ─────────────────────────────────────────────────────────────
const T = { first: 800, gate: 1100, wireA: 1300, wireB: 1500, run: 1950, burst: 2300, gapB: 260, plus: 4700, done: 5600, open: 6500, next: 7200 };
const appendAt = [T.first, ...Array.from({ length: 9 }, (_, i) => T.burst + i * T.gapB)]; // cells 2..11

let s = "";

// ── pools ──────────────────────────────────────────────────────────────────
const pools =
  box(80, 58, 420, 330, "o-pool", 14) +
  box(520, 8, 230, 380, "o-zone-q", 14) +
  box(770, 66, 366, 170, "o-pool", 14) +
  box(770, 254, 366, 134, "o-pool", 14) +
  text(96, 412, "store · session logs", "t-mono") +
  text(534, 412, "router", "t-mono") +
  text(786, 412, "workers · many sessions each", "t-mono");

// ── callers ────────────────────────────────────────────────────────────────
const callers =
  `<g>${person(30, 122, 1, "o-line")}</g>` + event(30, 205) + `<g opacity=".45">${timer(30, 290)}</g>` +
  path(curve([50, 116], [170, 38], 0.45), "l-feed") + path(curve([50, 200], [170, 38], 0.6), "l-feed") +
  path(headed(route([[170, 38], [530, 38]]), 6), "l-feed") +
  path(curve([532, 50], [486, 104], 0.6), "l-feed");

// ── the session log ───────────────────────────────────────────────────────
const L = log(200, 86, 12, {
  cellCls: (i) => "o-cell" + (i >= 2 ? ` ${P}-k-c${i}` : ""),
});
let logSvg = text(96, 109, "/order/4471", "t-mono t-ink") + L.svg;
// cell tracks: hidden until appended, pending fill until done acks them
appendAt.forEach((t, j) => {
  const i = j + 2;
  const pend = "fill:color-mix(in srgb,var(--accent) 22%,var(--card))";
  const ack = T.done + 200 + j * 40;
  k.track(`c${i}`, [[0, `opacity:0;transform:translateY(-6px);${pend}`], [t, `opacity:0;transform:translateY(-6px);${pend}`], [t + 180, `opacity:1;transform:none;${pend}`], [ack, pend], [ack + 300, "fill:var(--card)"]]);
});
const curEnd = L.cursorX(12), curStart = L.cursorX(2);
k.track("cur", [[0, `transform:translateX(${curStart - curEnd}px)`], [T.done, `transform:translateX(${curStart - curEnd}px)`], [T.done + 600, "transform:none"]]);
logSvg += `<g class="${P}-k-cur">${cursor(curEnd, 90, 28)}</g>`;

// ── subscription ──────────────────────────────────────────────────────────
k.track("shut", [[0, "opacity:0"], [T.gate, "opacity:0"], [T.gate + 150, "opacity:1"], [T.open, "opacity:1"], [T.open + 200, "opacity:0"]]);
k.track("opent", [[0, "opacity:1"], [T.gate, "opacity:1"], [T.gate + 150, "opacity:0"], [T.open, "opacity:0"], [T.open + 200, "opacity:1"]]);
k.track("arm", [[0, "transform:rotate(-70deg)"], [T.gate, "transform:rotate(-70deg)"], [T.gate + 260, "transform:none"], [T.open, "transform:none"], [T.open + 300, "transform:rotate(-70deg)"]]);
const sub =
  box(96, 140, 388, 120, "o-card", 12) + text(110, 162, "subscription", "t-mono") +
  row(108, 172, 144, "acked cursor", "") +
  box(262, 172, 210, 32, "o-card-sel", 8) +
  `<rect x="262" y="172" width="210" height="32" rx="8" class="${P}-shut" style="opacity:0;fill:color-mix(in srgb,var(--accent) 14%,var(--card));stroke:var(--accent);stroke-width:1.75"/>` +
  text(274, 193, "wake gate", "t-gloss t-ink") +
  `<text x="428" y="193" class="t-mono end ${P}-k-opent">open</text>` +
  `<text x="428" y="193" class="t-mono t-accent end ${P}-k-shut" style="opacity:0">shut</text>` +
  `<line x1="446" y1="181" x2="446" y2="197" class="l-ink" style="stroke-width:2"/>` +
  `<line x1="446" y1="183" x2="462" y2="183" class="l-route ${P}-k-arm" style="stroke-width:3;transform-box:view-box;transform-origin:446px 183px;transform:rotate(-70deg)"/>` +
  row(108, 214, 96, "gen 7", "") + row(212, 214, 112, "lease 30 s", "") +
  `<g opacity=".5">${row(332, 214, 140, "fence", "")}</g>`;
// The shut rect should follow the "shut" track: give it that class too.
const subFixed = sub.replace(`class="${P}-shut"`, `class="${P}-k-shut"`);

// ── quiet sessions ─────────────────────────────────────────────────────────
let quiet = "";
[["/packer/job-18", 7], ["/notify/ana", 4], ["/courier/van-12", 9]].forEach(([id, n], i) => {
  const y = 286 + i * 28;
  const q = log(236, y, n, { cw: 11, ch: 12, gap: 4, pad: 4, cls: "o-log-q", cellCls: () => "o-cell-q" });
  quiet += text(96, y + 14, id, "t-mono") + q.svg + `<line x1="${q.cursorX(n) + 6}" y1="${y + 2}" x2="${q.cursorX(n) + 6}" y2="${y + 18}" class="o-cursor" style="stroke-width:1.5;opacity:.6"/>`;
});
quiet = `<g opacity=".55">${quiet}</g>`;

// ── router ────────────────────────────────────────────────────────────────
let router = row(532, 22, 206, "admission", "");
// counter: "1 appended" … "10 appended", swapped in place
appendAt.forEach((t, j) => {
  const n = j + 1, last = n === 10, nextT = appendAt[j + 1];
  const st = last ? [[0, "opacity:0"], [t, "opacity:0"], [t + 20, "opacity:1"]]
    : [[0, "opacity:0"], [t, "opacity:0"], [t + 20, "opacity:1"], [nextT, "opacity:1"], [nextT + 20, "opacity:0"]];
  k.track(`n${n}`, st);
  router += `<text x="726" y="43" class="t-mono end ${P}-k-n${n}"${last ? "" : ' style="opacity:0"'}>${n} appended</text>`;
});
k.track("read", [[0, "opacity:0"], [T.burst + 200, "opacity:0"], [T.burst + 400, "opacity:1"], [T.done, "opacity:1"], [T.done + 200, "opacity:0"]]);
router +=
  row(532, 96, 206, "stream proxy", "read · done") +
  `<rect x="532" y="96" width="206" height="32" rx="8" class="${P}-k-read" style="opacity:0;fill:none;stroke:var(--accent);stroke-width:1.75"/>` +
  row(532, 172, 206, "wake relay", "") + `<text x="726" y="193" class="t-mono t-accent end">1 wake</text>` +
  `<g opacity=".6">${box(532, 296, 206, 78, "o-card", 8)}${text(544, 318, "claims", "t-mono")}${text(544, 340, "lease · status", "t-gloss")}${text(544, 360, "worker address", "t-gloss")}</g>`;

// ── wires ─────────────────────────────────────────────────────────────────
const wA = route([[472, 188], [532, 188]]), wB = curve([738, 188], [798, 146], 0.55);
const rA = route([[476, 104], [532, 112]]), rB = curve([738, 112], [798, 128], 0.55);
const wires = path(wA, "l-wire") + path(wB, "l-wire") + path(rA, "l-wire") + path(rB, "l-wire");
const live = (p, name, t0, t1, off) => {
  k.track(name, [[0, "opacity:1;stroke-dashoffset:1"], [t0, "stroke-dashoffset:1"], [t1, "stroke-dashoffset:0"], [off, "opacity:1"], [off + 300, "opacity:0"]]);
  return `<path d="${p.d}" pathLength="1" class="l-route ${P}-k-${name}" style="stroke-dasharray:1 1;opacity:0"/>`;
};
const lives = live(wA, "wa", T.wireA, T.wireB, T.open - 300) + live(wB, "wb", T.wireB, T.run, T.open - 300) +
  live(rA, "ra", T.burst + 100, T.burst + 300, T.done) + live(rB, "rb", T.burst + 300, T.burst + 700, T.done);

// ── workers ───────────────────────────────────────────────────────────────
k.track("run", [[0, "opacity:0"], [T.run, "opacity:0"], [T.run + 160, "opacity:1"], [T.done + 200, "opacity:1"], [T.done + 400, "opacity:0"]]);
k.track("plus", [[0, "opacity:0"], [T.plus, "opacity:0"], [T.plus + 240, "opacity:1"]]);
k.track("done", [[0, "opacity:0"], [T.done, "opacity:0"], [T.done + 240, "opacity:1"]]);
k.track("spare", [[0, "transform:none"], [T.next, "transform:none"], [T.next + 240, "transform:scale(1.25)"], [T.next + 600, "transform:none"]]);
const workers =
  text(786, 90, "pod 1", "t-mono") +
  agent(822, 136, 22, "o-agent-o") + `<g class="${P}-k-run" style="opacity:0">${agent(822, 136, 22, "o-agent")}</g>` +
  textMid(822, 180, "/order/4471", "t-mono t-ink") +
  `<g class="${P}-k-plus">${text(866, 134, "+9", "t-big")}${text(904, 133, "read in the same turn", "t-mono")}</g>` +
  `<g class="${P}-k-done">${text(868, 158, "done · cursor acked", "t-mono t-ok")}</g>` +
  `<line x1="786" y1="198" x2="1120" y2="198" class="l-rule"/>` +
  `<g opacity=".55">${agent(800, 218, 9, "o-agent-q")}${text(816, 222, "/notify/ana", "t-mono")}${agent(950, 218, 9, "o-agent-q")}${text(966, 222, "/courier/van-12", "t-mono")}</g>` +
  text(786, 278, "pod 2", "t-mono") +
  `<g opacity=".55">${agent(812, 330, 11, "o-agent-q")}${text(832, 335, "/packer/job-18", "t-mono")}</g>` +
  `<circle cx="1000" cy="330" r="13" class="l-hair ${P}-k-spare" style="stroke-dasharray:3 4;transform-box:fill-box;transform-origin:center"/>` +
  text(1022, 326, "next wake", "t-mono t-ink") + text(1022, 344, "any pod", "t-mono");

// ── phase rail ────────────────────────────────────────────────────────────
const phases = [[T.first, "the first message shuts the gate"], [T.wireA, "one wake goes to any worker"], [T.burst, "nine more are read in the same turn"], [T.done, "done acks the cursor; the gate reopens"]];
let rail = `<line x1="0" y1="440" x2="${W}" y2="440" class="l-rule"/>`;
phases.forEach(([t, label], i) => {
  const x = i * (W / 4);
  k.track(`p${i}`, [[0, "opacity:.3"], [t, "opacity:.3"], [t + 200, "opacity:1"]]);
  rail += `<g class="${P}-k-p${i}">${badge(x + 10, 458, i + 1)}${text(x + 26, 463, esc(label), "t-note")}</g>`;
});

s = entry(fade(pools, 0, 0.5) + fade(callers, 0.15) + fade(logSvg + subFixed, 0.2) + fade(quiet, 0.3) + fade(router, 0.25) + fade(wires, 0.35) + fade(workers, 0.4)) + lives + rail;

export const css = k.css() + `
.${P} .t-ink{fill:var(--ink)}`;

export const svg = `<figure class="fig ${P}" role="img" aria-label="Ten messages are appended to one session's log. The first shuts that session's wake gate, and one wake goes through the router's relay to a worker pod. The worker reads the other nine through the stream proxy in the same turn. Done moves the acked cursor to the end of the log and the gate reopens; the next wake can land on any pod.">
<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${s}</svg></figure>`;

export const recipe = ["kf() timed track · 9 s", "pools hold actors", "log + cursor", "one live route at a time", "phase rail names beats"];
