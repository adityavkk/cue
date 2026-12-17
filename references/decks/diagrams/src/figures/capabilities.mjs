// capabilities.mjs: "Encapsulate a domain, share it, let it improve."
// Archetype: capability cells. Each domain is a cell with a lid (its name)
// and named ports on the lid's edge; client agents link to specific ports,
// never to the inside. Inside, an isometric floor holds the systems (cubes)
// and the agents that work them, with an owner standing on the edge. Beside
// the floor: a curve that rises with use, and a versioned document (the
// skill). The last port of every lid is feedback.
import { esc, text, textMid, r1, hexPts, entry, seq } from "../kit.mjs";

const P = "cp";
const W = 1136, H = 412;

// ── glyphs ────────────────────────────────────────────────────────────────
const who = (x, y, k = 1) => `<g class="${P}-who"><circle cx="${r1(x)}" cy="${r1(y - 6.5 * k)}" r="${r1(4.6 * k)}"/><path d="M${r1(x - 8 * k)},${r1(y + 9 * k)} v-2.6 a${r1(8 * k)},${r1(6.6 * k)} 0 0 1 ${r1(16 * k)},0 v2.6 z"/></g>`;
const hexF = (x, y, r) => `<polygon points="${hexPts(x, y, r)}" class="${P}-hex"/><circle cx="${x}" cy="${y}" r="${r1(r * 0.24)}" class="${P}-hexd"/>`;
const hexO = (x, y, r) => `<polygon points="${hexPts(x, y, r)}" class="${P}-hexo"/>`;
// an isometric cube centred on its top face's centre (x, y)
function cube(x, y, s = 20) {
  const h = s * 0.58, d = s * 0.95;
  return `<path d="M${x},${y - h} L${x + s},${y} L${x},${y + h} L${x - s},${y} Z" class="${P}-ctop"/>` +
    `<path d="M${x - s},${y} L${x},${y + h} V${y + h + d} L${x - s},${y + d} Z" class="${P}-cl"/>` +
    `<path d="M${x + s},${y} L${x},${y + h} V${y + h + d} L${x + s},${y + d} Z" class="${P}-cr"/>`;
}
// harness marks: small generic glyphs (spark, prompt, glasses, paw, w)
const marks = {
  spark: (x, y) => `<path d="M${x},${y - 6} V${y + 6} M${x - 6},${y} H${x + 6} M${x - 4.2},${y - 4.2} L${x + 4.2},${y + 4.2} M${x + 4.2},${y - 4.2} L${x - 4.2},${y + 4.2}" class="${P}-mk"/>`,
  prompt: (x, y) => `<rect x="${x - 6.5}" y="${y - 6}" width="13" height="12" rx="2.5" class="${P}-mk"/><path d="M${x - 3},${y - 2} l2.5,2 l-2.5,2 M${x + 0.5},${y + 3} h3" class="${P}-mk"/>`,
  ring: (x, y) => `<circle cx="${x - 3.4}" cy="${y}" r="3.2" class="${P}-mk"/><circle cx="${x + 3.4}" cy="${y}" r="3.2" class="${P}-mk"/><path d="M${x - 0.4},${y} h0.8" class="${P}-mk"/>`,
  paw: (x, y) => `<circle cx="${x}" cy="${y + 2}" r="2.6" class="${P}-mk"/>` + [[-4.5, -2], [-1.6, -5], [1.6, -5], [4.5, -2]].map(([dx, dy]) => `<circle cx="${x + dx}" cy="${y + dy}" r="1.3" class="${P}-mk"/>`).join(""),
  w: (x, y) => `<circle cx="${x}" cy="${y}" r="6.5" class="${P}-mk"/><path d="M${x - 3.6},${y - 2} l1.6,4.4 l2,-3.6 l2,3.6 l1.6,-4.4" class="${P}-mk"/>`,
};

// ── content ───────────────────────────────────────────────────────────────
const CLIENTS = [["Analyst", ["spark", "prompt"]], ["Planner", ["w", "ring"]], ["Merchant", ["ring", "w"]], ["Product lead", ["spark", "ring"]], ["Engineer", ["paw", "prompt", "spark"]]];
const CELLS = [
  { name: "Data analysis", ports: ["ask", "discover", "resolve", "execute", "feedback"], cubes: ["catalog", "semantic layer", "query engine"], v: "v3", curve: 0.95 },
  { name: "Knowledge", ports: ["ask", "search", "resolve", "cite", "feedback"], cubes: ["graph", "connectors", "index"], v: "v3", curve: 0.95 },
  { name: "Software", ports: ["plan", "find", "change", "review", "feedback"], cubes: ["CI", "code graph", "test suite"], v: "v2", curve: 0.7 },
];
// which ports each client calls: [cell, port] pairs
const LINKS = [[[0, 0], [0, 1]], [[0, 2], [1, 0]], [[1, 1], [1, 2]], [[2, 0], [2, 1]], [[2, 2], [2, 3]]];

// ── layout ────────────────────────────────────────────────────────────────
const LX = 150;                                   // legend column width
const CLW = 196, CLG = (W - LX - 5 * CLW) / 4;     // client boxes
const cellG = 20, cellW = (W - LX - 2 * cellG) / 3, cellY = 150, cellH = 240, lidH = 38;
const cellX = (i) => LX + i * (cellW + cellG);
const portGeom = CELLS.map((c, i) => {
  const ws = c.ports.map((p) => p.length * 7.4 + 14), x0 = cellX(i) + 10, x1 = cellX(i) + cellW - 10;
  const gap = (x1 - x0 - ws.reduce((a, b) => a + b, 0)) / (ws.length - 1);
  let x = x0;
  return ws.map((w) => { const g = { x, w, cx: x + w / 2 }; x += w + gap; return g; });
});

const tl = seq(0);
let legend = text(0, 22, "CLIENT", `${P}-cap`) + text(0, 38, "AGENTS", `${P}-cap`) + text(0, 62, "Local harnesses", `${P}-lg`);
["spark", "prompt", "ring", "paw", "w"].forEach((m, i) => { legend += marks[m](8, 78 + i * 16) + text(22, 82.5 + i * 16, ["Terminal agent", "Shell agent", "Pair agent", "Helper agent", "Writer agent"][i], `${P}-lgs`); });
legend += text(0, cellY + 34, "DOMAIN", `${P}-cap`) + text(0, cellY + 50, "CAPABILITIES", `${P}-cap`) +
  `<g transform="translate(10 ${cellY + 92})">${cube(0, -8, 9)}</g>` + text(26, cellY + 98, "systems", `${P}-lgs`) +
  hexF(10, cellY + 124, 8) + text(26, cellY + 129, "agents", `${P}-lgs`) +
  who(10, cellY + 156, 0.9) + text(26, cellY + 160, "owner", `${P}-lgs`);

// clients
let clients = "";
CLIENTS.forEach(([name, ms], i) => {
  const x = LX + i * (CLW + CLG);
  clients += `<g class="a-rise" style="--d:${(0.1 + i * 0.08).toFixed(2)}s"><rect x="${r1(x)}" y="6" width="${CLW}" height="38" rx="8" class="${P}-client"/>` +
    who(x + 18, 27, 0.95) + hexF(x + 36, 25, 8) + text(x + 52, 30, esc(name), `${P}-cn`) +
    ms.map((m, j) => marks[m](x + CLW - 18 - (ms.length - 1 - j) * 18, 25)).join("") + `</g>`;
});

// cells
let cells = "", links = "";
CELLS.forEach((c, i) => {
  const x = cellX(i), y = cellY;
  let s = `<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" rx="10" class="${P}-cell"/>` +
    `<path d="M${x + 0.75},${y + lidH} V${y + 10} Q${x + 0.75},${y + 0.75} ${x + 10},${y + 0.75} H${x + cellW - 10} Q${x + cellW - 0.75},${y + 0.75} ${x + cellW - 0.75},${y + 10} V${y + lidH} Z" class="${P}-lid"/>` +
    `<line x1="${x}" y1="${y + lidH}" x2="${x + cellW}" y2="${y + lidH}" class="${P}-lidl"/>` +
    text(x + 16, y + 30, esc(c.name), `${P}-lidt`);
  // ports on the lid's top edge
  portGeom[i].forEach((g, j) => { s += `<rect x="${r1(g.x)}" y="${y - 11}" width="${r1(g.w)}" height="22" rx="11" class="${j === c.ports.length - 1 ? `${P}-port ${P}-porthi` : `${P}-port`}"/>` + textMid(g.cx, y + 4.5, c.ports[j], `${P}-portt`); });
  // the floor: an iso diamond with an orbit, three cubes, two agents, an owner
  const fx = x + 114, fy = y + 152;
  s += `<ellipse cx="${fx}" cy="${fy + 6}" rx="102" ry="44" class="${P}-orbit"/>` + `<path d="M${fx - 28},${fy + 52} l8,-3 l-7,-4" class="${P}-orbith"/>` +
    `<path d="M${fx},${fy - 34} L${fx + 84},${fy + 4} L${fx},${fy + 42} L${fx - 84},${fy + 4} Z" class="${P}-floor"/>` +
    `<path d="M${fx - 84},${fy + 4} L${fx},${fy + 42} L${fx + 84},${fy + 4} V${fy + 10} L${fx},${fy + 48} L${fx - 84},${fy + 10} Z" class="${P}-flside"/>`;
  const cubes = [[fx - 52, fy - 2], [fx, fy - 28], [fx + 52, fy - 2]];
  const ctl = seq(0.7 + i * 0.25);
  let inner = "";
  cubes.forEach(([cx_, cy_], j) => { inner += ctl.show(cube(cx_, cy_ - 14, 17) + textMid(cx_ + (j === 0 ? -14 : j === 2 ? 22 : 0), cy_ - (j === 1 ? 54 : 38), esc(c.cubes[[0, 1, 2][j]]), `${P}-cl-t`), { kind: "pop", dur: 0.4, after: 0.4 }); });
  inner += ctl.show(hexF(fx - 27, fy + 16, 12) + hexF(fx + 27, fy + 16, 12), { kind: "pop", dur: 0.4 }) + ctl.show(who(fx + 62, fy + 32, 1), { kind: "pop", dur: 0.35 });
  // the curve: it gets better with use
  const gx = x + 232, gy = y + 160, gw = 60, gh = 70;
  const ty = gy - gh * c.curve;
  const curve = `M${gx},${gy} C${gx + 30},${gy} ${gx + 34},${ty + 6} ${gx + gw},${ty}`;
  inner += ctl.show(`<path d="${curve} V${gy} Z" class="${P}-area"/><path d="M${gx},${gy - gh} V${gy} H${gx + gw}" class="${P}-axis"/>`, { dur: 0.3 }) +
    ctl.draw({ d: curve, len: 120 }, `${P}-curve`, { speed: 260 }) + ctl.show(`<circle cx="${gx + gw}" cy="${r1(ty)}" r="3.5" class="${P}-dot"/>`, { kind: "pop", dur: 0.3 });
  // the skill: a versioned document
  inner += ctl.show(`<path d="M${gx + 6},${y + 186} h15 l7,7 v23 h-22 z" class="${P}-doc"/><path d="M${gx + 21},${y + 186} v7 h7 M${gx + 10},${y + 200} h13 M${gx + 10},${y + 206} h13 M${gx + 10},${y + 212} h9" class="${P}-docl"/>` + text(gx + 36, y + 209, c.v, `${P}-ver`), { kind: "rise", dur: 0.35 });
  cells += `<g class="a-fade" style="--d:${(0.3 + i * 0.12).toFixed(2)}s;--t:.6s">${s}</g>` + inner;
});
// links: clients to specific ports, drawn after the cells are up
const ltl = seq(2.2);
LINKS.forEach((pairs, i) => {
  const x = LX + i * (CLW + CLG);
  pairs.forEach(([ci, pi], j) => {
    const sx = x + CLW / 2 + (j - (pairs.length - 1) / 2) * 22, g = portGeom[ci][pi];
    links += ltl.draw({ d: `M${r1(sx)},44 C${r1(sx)},${cellY - 50} ${r1(g.cx)},${cellY - 60} ${r1(g.cx)},${cellY - 11}`, len: 140 }, `${P}-link`, { speed: 900, after: 0.25 });
  });
});

const svg_ = entry(`<g class="a-fade" style="--d:0s">${legend}</g>` + clients + cells + links);

export const css = `
.${P} .${P}-cap{font:700 12.5px var(--sans);letter-spacing:.1em;fill:var(--ink-mute)}
.${P} .${P}-lg{font:700 13px var(--sans);fill:var(--ink-mute)}
.${P} .${P}-lgs{font:400 13px var(--sans);fill:var(--ink-mute)}
.${P} .${P}-cn{font:700 15px var(--sans);fill:var(--ink)}
.${P} .${P}-lidt{font:700 16px var(--sans);fill:var(--ink)}
.${P} .${P}-portt{font:500 12.5px var(--mono);fill:var(--accent)}
.${P} .${P}-cl-t{font:500 13.5px var(--sans);fill:var(--ink)}
.${P} .${P}-ver{font:700 15px var(--sans);fill:var(--accent)}
.${P}-who{fill:var(--ink)}
.${P}-hex{fill:var(--accent);stroke:var(--accent);stroke-width:1.2;stroke-linejoin:round}.${P}-hexd{fill:var(--card)}
.${P}-hexo{fill:var(--card);stroke:var(--accent);stroke-width:1.4}
.${P}-mk{fill:none;stroke:var(--ink-mute);stroke-width:1.1;stroke-linecap:round;stroke-linejoin:round}
.${P}-client{fill:var(--card);stroke:var(--accent);stroke-width:1.75}
.${P}-cell{fill:var(--card);stroke:var(--accent-70);stroke-width:1.5}
.${P}-lid{fill:var(--tint)}.${P}-lidl{stroke:var(--accent-70);stroke-width:1.25}
.${P}-port{fill:var(--card);stroke:var(--accent);stroke-width:1.3}.${P}-porthi{fill:color-mix(in srgb,var(--accent) 12%,var(--card))}
.${P}-orbit{fill:none;stroke:var(--accent-45);stroke-width:1.2}.${P}-orbith{fill:none;stroke:var(--accent-70);stroke-width:1.3;stroke-linecap:round}
.${P}-floor{fill:color-mix(in srgb,var(--accent) 5%,var(--card));stroke:var(--accent-45);stroke-width:1.1}
.${P}-flside{fill:color-mix(in srgb,var(--accent) 14%,var(--card));stroke:var(--accent-45);stroke-width:1}
.${P}-ctop{fill:color-mix(in srgb,var(--accent) 6%,var(--card));stroke:var(--ink-soft);stroke-width:1.2;stroke-linejoin:round}
.${P}-cl{fill:color-mix(in srgb,var(--ink-mute) 22%,var(--card));stroke:var(--ink-soft);stroke-width:1.2;stroke-linejoin:round}
.${P}-cr{fill:color-mix(in srgb,var(--ink-mute) 40%,var(--card));stroke:var(--ink-soft);stroke-width:1.2;stroke-linejoin:round}
.${P}-area{fill:color-mix(in srgb,var(--accent) 14%,var(--card))}
.${P}-axis{fill:none;stroke:var(--rule);stroke-width:1}
.${P}-curve{fill:none;stroke:var(--accent);stroke-width:2;stroke-linecap:round}
.${P}-dot{fill:var(--accent)}
.${P}-doc{fill:var(--card);stroke:var(--accent);stroke-width:1.3;stroke-linejoin:round}.${P}-docl{fill:none;stroke:var(--accent-70);stroke-width:1.1}
.${P}-link{fill:none;stroke:var(--accent-70);stroke-width:1.3;stroke-linecap:round}
`;
export const svg = `<figure class="fig ${P}" role="img" aria-label="Five client agents, each a person with an agent and the local harnesses they use, link to named ports on three capability cells: data analysis, knowledge and software. Each cell has a lid with ports, the last always feedback. Inside each, systems stand on a floor worked by agents, with an owner on the edge, a curve that rises with use, and a versioned skill document.">
<svg viewBox="0 -4 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${svg_}</svg></figure>`;
export const recipe = ["cell = lid + ports + floor", "clients link to ports, not insides", "isometric cubes on a floor", "curve + version = it learns", "feedback is always the last port"];
