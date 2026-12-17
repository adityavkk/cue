// stack.mjs: "One platform, shared capabilities." then status stickers.
// Archetype: a layered architecture (L-1) as nested zones of numbered
// capability cards, then a status overlay: one sticker per card, one click
// per layer. Stickers carry words and a dot; colour never stands alone.
import { esc, text, textEnd, textMid, box, zone, tabLabel, markers, step, seq, fade, entry, r1 } from "../kit.mjs";

const P = "st";
const W = 1136, H = 450;

// A capability card: numbered badge, title, two short lines.
function card(x, y, w, h, n, title, lines, cls = "o-card") {
  let s = box(x, y, w, h, cls, 10) +
    `<rect x="${x + 10}" y="${y + 10}" width="${n.length * 8 + 14}" height="20" rx="5" class="o-card-sel" style="stroke-width:1.1"/>` +
    text(x + 17, y + 24, n, "t-mono t-ink t-b") +
    text(x + n.length * 8 + 34, y + 25, esc(title), "t-name");
  lines.forEach((l, i) => { s += text(x + 12, y + 52 + i * 18, esc(l), "t-note"); });
  return s;
}
// A status sticker hanging off a card's lower edge.
const kinds = { live: ["o-sticker", "t-ok", "var(--ok)"], building: ["o-sticker-b", "", "var(--warn)"], planned: ["o-sticker-p", "t-quiet", "var(--accent-45)"] };
function sticker(x, y, kind, label, when) {
  const [cls, tcls, dot] = kinds[kind];
  const w = Math.max(label.length, when.length) * 7.4 + 34;
  return `<g transform="rotate(-2.5 ${x} ${y})">` +
    `<rect x="${r1(x - w / 2)}" y="${y - 14}" width="${r1(w)}" height="38" rx="8" class="${cls}"/>` +
    `<circle cx="${r1(x - w / 2 + 13)}" cy="${y - 1}" r="4" style="fill:${dot}"/>` +
    text(x - w / 2 + 23, y + 3, esc(label), `t-mono t-b ${tcls}`) + text(x - w / 2 + 23, y + 18, esc(when), "t-mono") + `</g>`;
}

// Layout.
const L1 = { x: 0, y: 22, w: 1136, h: 250 }, L2 = { x: 0, y: 300, w: 1136, h: 132 };
let base = zone(L1.x, L1.y, L1.w, L1.h, "o-zone") + tabLabel(L1.x + 18, L1.y, 0, "Platform services").svg +
  zone(L2.x, L2.y, L2.w, L2.h, "o-zone") + tabLabel(L2.x + 18, L2.y, 0, "Infrastructure").svg;

// Hero card and its neighbour inside L1.
const hero = { x: 20, y: 46, w: 760, h: 72 };
base += box(hero.x, hero.y, hero.w, hero.h, "o-card-key", 12) + `<circle cx="${hero.x + 24}" cy="${hero.y + 26}" r="5" class="o-spark"/>` +
  text(hero.x + 40, hero.y + 32, "Agent runtime", "t-h") + text(hero.x + 40, hero.y + 54, "sessions · orchestration · routing · registry", "t-gloss") +
  textEnd(hero.x + hero.w - 18, hero.y + 32, "P1", "t-mono t-accent t-b");
base += card(800, 46, 316, 72, "P2", "Integrations", ["bring outside agents in"], "o-card-sel");

const pcards = [["P3", "Memory", ["versioned, governed", "context"]], ["P4", "Enterprise context", ["permission-aware", "retrieval"]], ["P5", "Data analysis", ["metrics with their", "definitions"]], ["P6", "Operations", ["observability", "and evals"]], ["P7", "Artifacts", ["what agents build,", "deployed and shared"]]];
const cw = (1096 - 4 * 14) / 5;
pcards.forEach(([n, t, l], i) => { base += card(20 + i * (cw + 14), 140, cw, 112, n, t, l); });
const icards = [["I1", "Compute", ["containers · sandboxes"]], ["I2", "Identity", ["workload and user"]], ["I3", "Models", ["gateway · quotas"]], ["I4", "Data", ["vector · stores · catalog"]]];
const iw = (1096 - 3 * 14) / 4;
icards.forEach(([n, t, l], i) => { base += card(20 + i * (iw + 14), 326, iw, 88, n, t, l); });

// Status overlay: three clicks, one per layer.
const st1 = seq(0), st2 = seq(0), st3 = seq(0);
const s1 = st1.show(sticker(hero.x + 640, hero.y + 60, "live", "live", "preview today"), { kind: "pop", dur: 0.35 }) +
  st1.show(sticker(1040, 106, "building", "building", "next quarter"), { kind: "pop", dur: 0.35 });
const pst = [["live", "live", "today"], ["building", "building", "Q1"], ["live", "live", "today"], ["building", "building", "Q2"], ["planned", "planned", "later"]];
const s2 = pst.map(([k, l, w], i) => st2.show(sticker(20 + i * (cw + 14) + cw - 52, 246, k, l, w), { kind: "pop", dur: 0.3, after: 0.45 })).join("");
const ist = [["live", "live", "today"], ["live", "live", "today"], ["building", "building", "Q1"], ["planned", "planned", "later"]];
const s3 = ist.map(([k, l, w], i) => st3.show(sticker(20 + i * (iw + 14) + iw - 56, 408, k, l, w), { kind: "pop", dur: 0.3, after: 0.45 })).join("");

const svg_ = markers(3) + entry(fade(base, 0, 0.5)) + step(1, s1) + step(2, s2) + step(3, s3);

export const css = "";
export const svg = `<figure class="fig ${P}" role="img" aria-label="A layered architecture. Platform services: agent runtime, integrations, memory, enterprise context, data analysis, operations, and artifacts. Infrastructure: compute, identity, models and data. A status sticker on each card says live, building or planned, with an illustrative date.">
<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${svg_}</svg></figure>`;
export const recipe = ["nested zones · tabs on border", "one hero: tint + spark", "stickers tilt −2.5°", "word + dot, never dot alone", "one click per layer"];
