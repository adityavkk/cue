// layers.mjs: "On the laptop, three layers."
// Archetype: nested enforcement boundaries. Each boundary is a frame with a
// numbered tab on its border; actions fan out from the subject and cross
// each boundary through a check. One action is refused, at the boundary
// that refuses it, with words beside the mark. A policy panel on the right
// feeds each layer.
import { esc, text, textEnd, textMid, zone, tabLabel, agent, curve, route, headed, path, ok, no, markers, step, seq, fade, entry } from "../kit.mjs";

const P = "ly";
const W = 1136, H = 440;

// Frames: gateway (outer), sandbox, hooks (inner).
const G = { x: 0, y: 14, w: 760, h: 412 }, S = { x: 22, y: 82, w: 718, h: 326 }, K = { x: 44, y: 150, w: 590, h: 240 };

const frames =
  zone(G.x, G.y, G.w, G.h, "o-zone-s") +
  zone(S.x, S.y, S.w, S.h, "o-zone-k") +
  zone(K.x, K.y, K.w, K.h, "o-card-sel", 10);

const tG = tabLabel(G.x + 16, G.y, 1, "Model gateway"), tS = tabLabel(S.x + 16, S.y, 3, "Sandbox"), tK = tabLabel(K.x + 16, K.y, 2, "Tool hooks");
const labels =
  tG.svg + text(G.x + 18, G.y + 38, "Checks every model call, prompt and response, against approved models and data rules.", "t-gloss") +
  tS.svg + text(S.x + 18, S.y + 38, "Wraps the whole harness. Checks every file, network and OS action.", "t-gloss") +
  `<rect x="${S.x + S.w - 228}" y="${S.y - 13}" width="214" height="26" rx="13" class="o-sticker"/>` +
  text(S.x + S.w - 214, S.y + 5, "stronger boundary", "t-tag t-ok") + text(S.x + S.w - 90, S.y + 5, "· than hooks", "t-note") +
  tK.svg + text(K.x + 18, K.y + 38, "Checks each tool call, if the harness is trusted.", "t-gloss");

// Subject and actions.
const ax = 128, ay = 318;
const subject = agent(ax, ay, 26, "o-agent") + textMid(ax, ay + 50, "Coding agent", "t-name") + textMid(ax, ay + 68, "on a developer laptop", "t-note");
const acts = [
  ["Read and write project files", true],
  ["Run the build and tests", true],
  ["Use a stand-in key · the gateway adds the real one", true],
  ["Upload code to an unknown site", false],
];
const xHook = K.x + K.w, xBox = S.x + S.w - 30;
let fan = "", rows = "";
const tl = seq(0);
let animRows = "";
acts.forEach(([label, pass], i) => {
  const y = 240 + i * 38;
  const c = curve([ax + 28, ay - 4 + (i - 1.5) * 6], [262, y], 0.45);
  fan += path(c, "l-edge");
  rows += `<circle cx="252" cy="${y}" r="3" class="o-badge"/>` + text(266, y + 5, esc(label), "t-gloss t-ink");
  if (pass) {
    rows += `<line x1="${266 + label.length * 7.3 + 12}" y1="${y}" x2="${xHook - 12}" y2="${y}" class="l-rule"/>` +
      ok(xHook, y, 9) + `<line x1="${xHook + 9}" y1="${y}" x2="${xBox - 9}" y2="${y}" class="l-rule"/>` + ok(xBox, y, 9);
  }
});
// The refused row: the agent changed its harness, so the hook never ran.
const yr = 240 + 3 * 38;
const xEnd = 266 + acts[3][0].length * 7.3 + 12;
const refusal =
  tl.draw({ d: `M${xEnd},${yr} L${xHook - 4},${yr}`, len: xHook - xEnd }, "l-no", { speed: 900 }) +
  tl.show(`<line x1="${xHook}" y1="${yr - 14}" x2="${xHook}" y2="${yr + 14}" class="l-no-s"/>` + textEnd(xHook - 12, yr + 26, "the agent changed its harness", "t-note t-no t-b")) +
  tl.draw({ d: `M${xHook + 4},${yr} L${xBox - 10},${yr}`, len: xBox - xHook }, "l-no", { speed: 900 }) +
  tl.show(no(xBox, yr, 10) + textMid(xBox, yr + 30, "blocked", "t-name t-no"), { kind: "pop", dur: 0.35 });

// Policy panel.
const PX = 800, PY = 14, PWd = 336;
const items = [["Decisions", "for each model call", G.y + 40], ["A policy bundle", "pulled and enforced locally", S.y + 40], ["Decisions", "for each tool call", K.y + 40]];
let policy = zone(PX, PY, PWd, 300, "o-zone-k", 14) + tabLabel(PX + 16, PY, 0, "Policy service").svg;
items.forEach(([h, g], i) => {
  const y = PY + 62 + i * 80;
  policy += text(PX + 22, y, h, "t-name") + text(PX + 22, y + 20, g, "t-gloss") + (i < 2 ? `<line x1="${PX + 22}" y1="${y + 40}" x2="${PX + PWd - 22}" y2="${y + 40}" class="l-rule"/>` : "");
});
let feeds = "";
const tlF = seq(0.2);
items.forEach(([, , fy], i) => {
  const y = [G.y + 58, S.y + 52, K.y + 58][i];
  const xs = [G.x + G.w, S.x + S.w, K.x + K.w][i];
  const r = headed(route([[PX, y], [xs + 10, y]]), 7);
  feeds += tlF.draw(r, i === 1 ? "l-plan" : "l-route-q", { speed: 1100, after: 0.5 });
});
const motto = text(PX + 4, 380, "If the harness changes,", "t-serif") + text(PX + 4, 410, "the sandbox still checks.", "t-serif");

const svg_ =
  markers(2) +
  entry(fade(frames, 0, 0.4) + fade(labels, 0.15) + fade(subject + fan + rows, 0.3) + fade(policy, 0.35)) +
  `<g class="s0">${feeds}</g>` +
  step(1, refusal) +
  step(2, seq(0).show(motto, { kind: "rise", dur: 0.5 }));

export const css = "";
export const svg = `<figure class="fig ${P}" role="img" aria-label="Three nested boundaries around a coding agent on a laptop: the model gateway outside, the sandbox around the harness, and tool hooks inside. Three actions pass the hook and sandbox checks. Uploading code to an unknown site gets past the hooks because the agent changed its harness, and the sandbox blocks it. A policy service feeds each layer: decisions for model calls, a bundle pulled and enforced locally by the sandbox, and decisions for tool calls.">
<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${svg_}</svg></figure>`;
export const recipe = ["nested zones · tabs on borders", "one heavy key boundary", "checks only at borders", "one refusal, with words", "dash = delivered ahead"];
