// meadow.mjs: "Share the roots, keep the flowers."
// Archetype: a procedural illustration that carries an argument. Hundreds
// of seeded flowers (many agents) grow from one soil band (shared
// foundations), which sits on the systems below. A few named flowers get a
// label and a dotted root that runs down into the shared band. Seeded
// randomness keeps it organic and reproducible. Growth staggers by column
// on arrival.
import { esc, text, textMid, rng, r1, box, tag, fade, entry, markers, step, seq } from "../kit.mjs";

const P = "md";
const W = 1136, H = 440;
const R = rng(42);
const MX0 = 0, MX1 = 800, SOIL = 262;

// A flower: stem plus one of three heads. Size and tone vary by depth.
function flower(x, y, s, kind, tone) {
  const stem = `<path d="M${r1(x)},${SOIL} Q${r1(x + (R() - 0.5) * 6)},${r1((SOIL + y) / 2)} ${r1(x)},${r1(y)}" class="${P}-stem"/>`;
  let head = "";
  if (kind === 0) {
    head = `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(2.4 * s)}" class="${P}-h${tone}"/>`;
  } else if (kind === 1) {
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI / 3) * k;
      head += `<line x1="${r1(x)}" y1="${r1(y)}" x2="${r1(x + Math.cos(a) * 4.4 * s)}" y2="${r1(y + Math.sin(a) * 4.4 * s)}" class="${P}-ray${tone}"/>`;
    }
    head += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(1.3 * s)}" class="${P}-h${tone}"/>`;
  } else {
    for (let k = 0; k < 5; k++) {
      const a = (Math.PI * 2 * k) / 5 - Math.PI / 2;
      head += `<circle cx="${r1(x + Math.cos(a) * 2.6 * s)}" cy="${r1(y + Math.sin(a) * 2.6 * s)}" r="${r1(1.9 * s)}" class="${P}-p${tone}"/>`;
    }
    head += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(1.2 * s)}" class="${P}-c"/>`;
  }
  return stem + head;
}

// Back-to-front rows: far rows are small and quiet, near rows larger.
const cols = 9;
const colGroups = Array.from({ length: cols }, () => []);
const rows = [
  { n: 150, y0: 34, y1: 74, s: 0.75, tone: 3 },
  { n: 120, y0: 66, y1: 120, s: 0.95, tone: 2 },
  { n: 80, y0: 112, y1: 190, s: 1.2, tone: 1 },
  { n: 44, y0: 170, y1: 236, s: 1.5, tone: 0 },
];
for (const row of rows) {
  for (let i = 0; i < row.n; i++) {
    const x = MX0 + 8 + R() * (MX1 - MX0 - 16);
    // Leave a clearing in the middle-bottom for the named roots to read.
    if (row.tone <= 1 && x > 300 && x < 520 && R() < 0.75) continue;
    const y = row.y0 + R() * (row.y1 - row.y0);
    const kind = R() < 0.42 ? 0 : R() < 0.6 ? 1 : 2;
    colGroups[Math.min(cols - 1, Math.floor((x / MX1) * cols))].push(flower(x, y, row.s, kind, row.tone));
  }
}
let meadow = "";
colGroups.forEach((g, c) => {
  meadow += `<g class="a-grow" style="--d:${(0.1 + c * 0.07).toFixed(2)}s;--t:.8s">${g.join("")}</g>`;
});

// Named flowers with a label and a dotted root into the shared band.
const named = [[96, 128, "Support"], [232, 102, "Pricing"], [410, 120, "Planner"], [560, 96, "Catalog"], [706, 118, "Code review"]];
let tagsSvg = "", rootsSvg = "";
const tlR = seq(0);
named.forEach(([x, y, label], i) => {
  const big = `<circle cx="${x}" cy="${y + 26}" r="11" class="${P}-ring"/>` + flower(x, y + 26, 2.2, 1, 0).replace(/<path[^>]*class="md-stem"\/>/, "");
  const t = tag(x - (label.length * 7.4 + 20) / 2, y, label, { px: 13.5, h: 22, cls: "o-tag", tcls: "t-tag" });
  tagsSvg += big + t.svg;
  const tx = 120 + i * 140;
  rootsSvg += tlR.draw({ d: `M${x},${y + 38} C${x},${y + 110} ${tx},${SOIL - 30} ${tx},${SOIL + 30}`, len: 200 }, "l-link", { speed: 600, after: 0.35 });
});

// Soil band and the shared foundations.
const soil =
  `<rect x="${MX0}" y="${SOIL}" width="${MX1}" height="168" rx="8" class="${P}-soil"/>` +
  Array.from({ length: 80 }, (_, i) => `<line x1="${MX0 + 6 + i * 10}" y1="${SOIL + 2}" x2="${MX0 + 6 + i * 10}" y2="${SOIL + 12}" class="${P}-grass"/>`).join("");
const band = box(MX0 + 10, SOIL + 22, MX1 - 20, 82, "o-band", 12);
let found = band + text(MX0 + 26, SOIL + 51, "Shared", "t-cap-a") + text(MX0 + 26, SOIL + 85, "Deep", "t-cap-a");
let tx = MX0 + 104;
for (const w of ["Identity", "Model gateway", "Tool gateway", "Registry", "Policy", "Observability"]) { const t = tag(tx, SOIL + 46, w, { px: 13.5, h: 24 }); found += t.svg; tx += t.w + 8; }
tx = MX0 + 104;
for (const w of ["Durable runtime", "Schedules", "Sandboxes", "Sessions", "Memory", "Evals"]) { const t = tag(tx, SOIL + 80, w, { px: 13.5, h: 24 }); found += t.svg; tx += t.w + 8; }
// Systems below.
let sys = "";
tx = MX0 + 12;
const sysNames = ["Models", "Repos", "Tickets", "Mail", "Chat", "Docs", "Warehouse", "Catalog", "Inventory", "Orders"];
sysNames.forEach((w, i) => {
  const t = tag(tx, SOIL + 140, w, { px: 13.5, h: 26, cls: i >= 7 ? "o-tag-w" : "o-tag-a" });
  sys += `<line x1="${r1(tx + t.w / 2)}" y1="${SOIL + 104}" x2="${r1(tx + t.w / 2)}" y2="${SOIL + 127}" class="l-wire"/>` + t.svg;
  tx += t.w + 7;
});

// Side card: who owns what.
const CX = 836, CW = 300;
const own = [
  ["Teams keep the flowers", "A named owner for each agent:", "its purpose, outcomes and risk."],
  ["The platform runs the roots", "Built once. Enforces the controls", "and keeps the evidence."],
  ["Oversight keeps its authority", "Security, privacy, legal", "and audit."],
];
let card = box(CX, 0, CW, 430, "o-card", 14) + text(CX + 20, 34, "Who owns what", "t-h") + `<line x1="${CX + 20}" y1="50" x2="${CX + CW - 20}" y2="50" class="l-rule"/>`;
own.forEach(([h, a, b], i) => {
  const y = 92 + i * 118;
  card += text(CX + 20, y, h, "t-name") + text(CX + 20, y + 24, a, "t-gloss") + text(CX + 20, y + 44, b, "t-gloss") +
    (i < 2 ? `<line x1="${CX + 20}" y1="${y + 74}" x2="${CX + CW - 20}" y2="${y + 74}" class="l-rule"/>` : "");
});

const svg_ =
  markers(1) +
  entry(fade(soil + found + sys, 0, 0.5) + meadow + fade(tagsSvg, 0.9, 0.4) + fade(card, 0.3, 0.5)) +
  step(1, rootsSvg);

export const css = `
.${P}-stem{fill:none;stroke:color-mix(in srgb,var(--ok) 38%,var(--paper));stroke-width:.9}
.${P}-h0{fill:var(--accent)}.${P}-h1{fill:color-mix(in srgb,var(--accent) 80%,var(--paper))}.${P}-h2{fill:color-mix(in srgb,var(--sky) 80%,var(--paper))}.${P}-h3{fill:color-mix(in srgb,var(--accent-soft) 90%,var(--paper))}
.${P}-ray0,.${P}-ray1{stroke:var(--accent);stroke-width:1.3;stroke-linecap:round}.${P}-ray2,.${P}-ray3{stroke:color-mix(in srgb,var(--sky) 85%,var(--paper));stroke-width:1.1;stroke-linecap:round}
.${P}-p0,.${P}-p1{fill:color-mix(in srgb,var(--accent) 22%,var(--card));stroke:var(--accent);stroke-width:.8}.${P}-p2,.${P}-p3{fill:color-mix(in srgb,var(--sky) 20%,var(--card));stroke:color-mix(in srgb,var(--sky) 80%,var(--paper));stroke-width:.7}
.${P}-c{fill:var(--amber)}
.${P}-ring{fill:var(--card);stroke:var(--accent);stroke-width:1.5}
.${P}-soil{fill:color-mix(in srgb,var(--amber) 13%,var(--paper-warm))}
.${P}-grass{stroke:color-mix(in srgb,var(--warn) 30%,var(--paper-warm));stroke-width:1}
`;
export const svg = `<figure class="fig ${P}" role="img" aria-label="A meadow of several hundred flowers, one per agent, grows from a single soil band. In the band, shared roots: identity, model gateway, tool gateway, registry, policy, observability; and deep roots: durable runtime, schedules, sandboxes, sessions, memory, evals. Below are the systems agents use. Five named flowers send dotted roots into the shared band. A side card says teams keep the flowers, the platform runs the roots, and oversight keeps its authority.">
<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${svg_}</svg></figure>`;
export const recipe = ["seeded rng() · reproducible", "4 depth rows", "grows by column on arrival", "named few + dotted roots", "metaphor carries the claim"];
