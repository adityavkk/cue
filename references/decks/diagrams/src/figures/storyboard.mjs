// storyboard.mjs: "Each worker keeps to itself. A supervisor restarts it."
// Archetype: a three-panel storyboard. The same objects sit in the same
// places in every panel, so the eye reads only what changed. Clicks reveal
// panel 2, panel 3, then the verdict and the model in symbols.
import { esc, text, textMid, textEnd, box, agent, badge, markers, step, seq, curve, headed, ok, no } from "../kit.mjs";

const P = "sb";
const W = 1136, H = 440, PW = 360, GAP = 28;

// An inbox: an open tray, optionally holding a letter.
const inbox = (x, y, letter = "") =>
  `<path d="M${x},${y} v14 h34 v-14" class="o-line o-ink" style="stroke-width:1.5"/>` +
  (letter === "unread" ? `<rect x="${x + 5}" y="${y - 6}" width="24" height="16" rx="2" class="o-line o-fillc"/><path d="M${x + 5},${y - 6} l12,9 l12,-9" class="o-line"/>` : "") +
  (letter === "lost" ? `<rect x="${x + 5}" y="${y - 6}" width="24" height="16" rx="2" class="l-no" style="fill:var(--no-tint)"/>` : "") +
  textMid(x + 17, y + 32, "inbox", "t-mono");

// A memory note: a card with a folded corner. torn = split by a zigzag.
function memory(x, y, value, { torn = false, blank = false } = {}) {
  const w = 150, h = 50, f = 10;
  let s = `<path d="M${x},${y} H${x + w} V${y + h - f} L${x + w - f},${y + h} H${x} Z" class="o-pool" style="stroke:var(--rule)"/>` +
    `<path d="M${x + w},${y + h - f} H${x + w - f} V${y + h}" class="l-rule"/>` +
    text(x + 12, y + 18, "memory · private", "t-mono") +
    text(x + 12, y + 39, esc(value), blank ? "t-gloss t-quiet" : "t-name");
  if (torn) {
    s = `<g transform="rotate(-3 ${x + w / 2} ${y + h / 2})">${s}</g>` +
      `<path d="M${x + 82},${y - 6} l-6,9 l7,8 l-7,8 l7,8 l-7,8 l6,9" class="l-no" style="stroke-dasharray:none;stroke-width:1.5"/>`;
  }
  return s;
}

function panel(i, title, { parent = "run", parentMem = "waiting for tests", parentLetter = "", sup = "", note = "" } = {}) {
  const x = i * (PW + GAP), y = 0;
  let s = box(x, y, PW, 300, "o-card", 14) + badge(x + 24, y + 28, i + 1, 10) + text(x + 42, y + 34, title, "t-h");
  // parent
  const px = x + 78, cx = x + 282, ay = y + 104;
  const pcls = parent === "crash" ? "o-agent-x" : "o-agent-o";
  s += agent(px, ay, 28, pcls) + inbox(px + 40, ay + 2, parentLetter) + textMid(px, ay + 54, "parent", "t-name");
  if (parent === "crash") s += no(px - 26, ay - 30, 10) + text(px + 42, ay - 12, "lost", "t-mono t-no");
  if (parent === "restarted") s += `<rect x="${px - 38}" y="${ay - 56}" width="76" height="22" rx="11" class="o-sticker"/>` + textMid(px, ay - 41, "restarted", "t-mono t-ok");
  // child
  s += agent(cx, ay, 28, "o-agent-o") + inbox(cx - 74, ay + 2) + textMid(cx, ay + 54, "child", "t-name");
  // memory
  s += memory(x + 14, y + 178, parentMem, { torn: parent === "crash", blank: parentMem === "blank" }) + memory(x + 196, y + 178, "done");
  // supervisor bar
  s += `<rect x="${x + 14}" y="${y + 246}" width="${PW - 28}" height="34" rx="9" class="${sup ? "o-band" : "o-card"}" ${sup ? "" : 'style="stroke:var(--rule)"'}/>` +
    text(x + 28, y + 268, "supervisor", "t-name") + (sup ? textEnd(x + PW - 28, y + 268, sup, "t-edge") : "");
  if (note) s += note;
  return s;
}

// Panel 1: running. The child's result is on its way to the parent.
const p1note = (() => {
  const x = 0, ay = 104;
  const a = headed(curve([x + 250, ay - 34], [x + 140, ay - 34], 0.5), 6);
  return `<path d="${a.d}" class="l-route-q"/>` + textMid(x + 196, ay - 44, "tests passed", "t-mono t-ink");
})();

const s1 = panel(0, "Running", { parentLetter: "unread", note: p1note });
const s2 = panel(1, "Crash", { parent: "crash", parentLetter: "lost" });
const s3 = panel(2, "Restart", { parent: "restarted", parentMem: "blank", sup: "restarts the parent" });

// Verdict and the model in symbols.
const vy = 336;
const verdict =
  ok(330, vy - 4, 9) + text(346, vy, "crash contained, auto-restart", "t-mono t-ok") +
  no(640, vy - 4, 9) + text(656, vy, "forgot it was waiting; result lost", "t-mono t-no");
const sym = [["A", ""], ["=", ""], ["(", ""], ["s", "memory"], [",", ""], ["M", "inbox"], [",", ""], ["δ", "handles one letter"], [",", ""], ["Π", "supervisor"], [")", ""]];
let fx = 180, formula = text(60, 392, "in symbols", "t-mono");
for (const [g, lab] of sym) {
  const w = lab ? Math.max(40, lab.length * 7.4) : g === "=" ? 30 : 16;
  formula += textMid(fx + w / 2, 392, g, "t-math") + (lab ? textMid(fx + w / 2, 416, lab, "t-mono") : "");
  fx += w + 8;
}
formula += text(fx + 30, 392, "(s, m)", "t-math") + `<path d="M${fx + 96},387 h52" class="l-ink" style="stroke-width:1.4"/><path d="M${fx + 142},382 l7,5 l-7,5" class="l-ink" style="stroke-width:1.4"/>` +
  textMid(fx + 122, 378, "δ", "t-math") + text(fx + 160, 392, "(s′, O)", "t-math") + textMid(fx + 58, 416, "letter", "t-mono") + textMid(fx + 196, 416, "letters sent", "t-mono");

const tl2 = seq(0), tl3 = seq(0), tl4 = seq(0);
const svg_ =
  markers(3) +
  `<g>${s1}</g>` +
  step(1, tl2.show(s2, { kind: "rise", dur: 0.5 })) +
  step(2, tl3.show(s3, { kind: "rise", dur: 0.5 })) +
  step(3, tl4.show(verdict, { dur: 0.35 }) + tl4.wait(0.2) + tl4.show(formula, { dur: 0.5 }));

export const css = "";
export const svg = `<figure class="fig ${P}" role="img" aria-label="Three panels. Running: a parent agent waits for tests while its child sends tests passed. Crash: the parent crashes, its unread letter and private memory are lost. Restart: the supervisor restarts the parent with blank memory. The crash is contained, but the parent forgot it was waiting and the result is lost.">
<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${svg_}</svg></figure>`;
export const recipe = ["same objects, same places", "one change per panel", "torn note = lost state", "verdict: mark + words", "symbols under prose"];
