// declare.mjs: "Declare an agent."
// Archetype: doors into one platform, and a fleet that fills. The ways in
// (agents over MCP, people in a console, services over an API) are doors on
// the panel's left edge. Each request leaves its door as a tilted snapshot
// card and holds; the next click folds it into the hexagon it creates, which
// pops with a ring. Agents on the platform create agents too. On the last
// click every tenant fills in a wave and the built-in rails light up.
//
// Held cards: a card that arrives on click A and folds on A+1 is
//   <g class="st sA x(A+1)">card</g>   shown from click A until A+1
//   <g class="st s(A+1)">ghost</g>     a copy that folds into its hexagon
// The ghost's base opacity is 0 and the held card is display:none in the base
// styles, so the final frame, print and no-JS show no cards at all.
import { esc, text, textMid, textEnd, r1, rng, markers } from "../kit.mjs";

const P = "dc";
const W = 1136, H = 420;
const R = rng(20261020), RB = rng(90210);

// ── geometry ───────────────────────────────────────────────────────────────
const hexPts = (x, y, r) => Array.from({ length: 6 }, (_, i) => { const t = (Math.PI / 3) * i; return `${r1(x + r * Math.cos(t))},${r1(y + r * Math.sin(t))}`; }).join(" ");
const DOOR_X = 272, PILL = { cx: 214, w: 46, h: 20 }, SOCK = { w: 12, h: 26 };
const ROW = 27, GAP = 52, LP = { x: 5, w: 28, h: 17 };
const SENDERS = [["Terminal agent", "lap", ">_"], ["Editor agent", "lap", "{}"], ["Review agent", "lap", "✓"], ["Docs agent", "lap", "¶"], ["Restock", "hex"], ["Concierge", "hex"]]
  .map(([name, kind, mark], i) => { const y = 28 + i * ROW; return { name, kind, mark, y, cy: y + LP.h / 2 }; });
const PEOPLE_Y = Math.round(SENDERS.at(-1).cy + GAP), UI_CY = PEOPLE_Y + 24, SERV_Y = UI_CY + GAP;
const SVC = [{ name: "REST API", y: SERV_Y + 15, cy: SERV_Y + 24, mark: "{ }" }, { name: "TypeScript SDK", y: SERV_Y + 43, cy: SERV_Y + 52, mark: "TS" }];
const DOORS = [
  { y: (SENDERS[0].cy + SENDERS.at(-1).cy) / 2, from: 160, pill: "MCP", brace: [154, SENDERS[0].cy, SENDERS.at(-1).cy], u: "u1" },
  { y: UI_CY, from: 168, pill: "UI", u: "u3", ud: 1.35 },
  { y: (SVC[0].cy + SVC[1].cy) / 2, from: 160, pill: "API", brace: [154, SVC[0].cy, SVC[1].cy], u: "u4", ud: 0.95 },
];
const doorPt = (d) => ({ x: DOOR_X, y: d.y });

const PANEL = { x: DOOR_X, y: 0, w: W - DOOR_X, h: 414 };
const TA = { x: 290, y: 64, w: 828, h: 270, gap: 12 };
const TW = (TA.w - 2 * TA.gap) / 3, TH = (TA.h - TA.gap) / 2;
const TEN = ["Catalog", "Developers", "Storefront", "Operations", "Logistics", "Support"].map((name, i) => {
  const c = i % 3, r = Math.floor(i / 3);
  return { name, x: r1(TA.x + c * (TW + TA.gap)), y: r1(TA.y + r * (TH + TA.gap)) };
});
const G = { dx: 19, dy: 17, r: 7.2, cols: 13, rows: 5, ox: 16, oy: 43.6 };
const slot = (t, c, r) => ({ t, c, r, k: `${t}:${c},${r}`, x: r1(TEN[t].x + G.ox + c * G.dx + (r % 2 ? G.dx / 2 : 0)), y: r1(TEN[t].y + G.oy + r * G.dy) });
const ALL = []; for (let t = 0; t < 6; t++) for (let c = 0; c < G.cols; c++) for (let r = 0; r < G.rows; r++) ALL.push(slot(t, c, r));
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) / G.dx;

// ── who is created where ───────────────────────────────────────────────────
const FIRST = slot(0, 2, 1);
const MORE = [[1, slot(1, 5, 2)], [2, slot(1, 10, 1)], [3, slot(5, 10, 1)], [4, slot(4, 9, 1)], [5, slot(5, 4, 3)]]
  .map(([lap, s], i) => ({ lap, s, t: 0.6 + i * 0.15 }));
const ITEMS = []; for (let c = 0; c < 8; c++) for (let r = 3; r < 5; r++) ITEMS.push(slot(0, c, r));
const SHELF = slot(3, 2, 2), ETA = slot(4, 4, 4), GIFT = slot(2, 3, 2);
const taken = new Set([FIRST, ...MORE.map((m) => m.s), ...ITEMS, SHELF, ETA, GIFT].map((s) => s.k));
const SPAWN = MORE.map((m, i) => {
  const kids = ALL.filter((s) => s.t === m.s.t && !taken.has(s.k) && dist(s, m.s) > 0.5 && dist(s, m.s) <= 2.05 && R() < 0.78);
  kids.forEach((s) => taken.add(s.k));
  return { parent: m.s, kids, t: 0.55 + i * 0.075 };
});
const CUT = [13, 12, 11, 11, 13, 12];
const FLEET = ALL.filter((s) => !taken.has(s.k) && R() < (s.c <= CUT[s.t] - 3 ? 0.96 : 0.96 - (s.c - (CUT[s.t] - 3)) * 0.21))
  .map((s) => ({ ...s, by: R() < 0.18 ? "p" : "a" }));
const filled = new Set([...taken, ...FLEET.map((s) => s.k)]);

// ── glyphs ─────────────────────────────────────────────────────────────────
const sec = (x) => `${(Math.round(x * 1000) / 1000)}s`;
const anim = (an, svg, d, t, ease = "") => `<g class="a-custom" style="--an:${an};--d:${sec(d)};--t:${sec(t)}${ease ? `;--ease:${ease}` : ""}">${svg}</g>`;
const agentP = (x, y, r) => `<polygon class="${P}-ag" points="${hexPts(x, y, r)}"/><polygon class="${P}-agi" points="${hexPts(x, y, r1(r * 0.56))}"/>`;
const agentA = (x, y, r) => `<polygon class="${P}-agb" points="${hexPts(x, y, r)}"/>`;
const ring = (s, d) => `<polygon class="${P}-ring a-custom" style="--an:${P}-ring;--d:${sec(d)};--t:.64s;--ease:ease-out" points="${hexPts(s.x, s.y, G.r)}"/>`;
// The pop: springs in, a ring flashes off it; about half of all agents then breathe.
function pop(s, kind, d, withRing = true) {
  let g = kind === "p" ? agentP(s.x, s.y, G.r) : agentA(s.x, s.y, G.r);
  if (RB() < 0.5) g = `<g class="${P}-br" style="--bd:${sec(d + 0.8 + RB() * 2.6)};--bt:${sec(3.6 + RB() * 2.2)}">${g}</g>`;
  return `<g class="a-custom ${P}-pop" style="--an:${P}-pop;--d:${sec(d)};--t:.52s">${g}</g>` + (withRing ? ring(s, d + 0.06) : "");
}
const glow = (x, y, w, h, d) => `<rect class="${P}-glow a-custom" style="--an:${P}-glow;--d:${sec(d)};--t:.8s;--ease:ease-out" x="${x - 3.5}" y="${y - 3.5}" width="${w + 7}" height="${h + 7}" rx="5.5"/>`;
const pulse = (door, d) => `<path class="${P}-pulse a-custom" style="--an:${P}-pulse;--d:${sec(d)};--t:.42s;--ease:linear" pathLength="1" d="M${door.from} ${door.y} H${DOOR_X - SOCK.w / 2}"/>`;
const hit = (door, d) => `<rect class="${P}-hit a-custom" style="--an:${P}-hit;--d:${sec(d)};--t:.52s;--ease:ease-out" x="${DOOR_X - SOCK.w / 2}" y="${door.y - SOCK.h / 2}" width="${SOCK.w}" height="${SOCK.h}" rx="4"/>`;
const brace = (x, y0, y1) => { const m = (y0 + y1) / 2; return `M${x - 6} ${y0} Q${x} ${y0} ${x} ${y0 + 6} V${m - 6} Q${x} ${m} ${x + 6} ${m} Q${x} ${m} ${x} ${m + 6} V${y1 - 6} Q${x} ${y1} ${x - 6} ${y1}`; };

const screen = (x, y, w = LP.w, h = LP.h) => `<rect class="${P}-scr" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`;
const sender = (l) => (l.kind === "hex"
  ? agentP(LP.x + LP.w / 2, l.cy, 8.4)
  : screen(LP.x, l.y) + `<path class="${P}-base" d="M${LP.x - 4} ${l.y + LP.h + 1.5} H${LP.x + LP.w + 4} L${LP.x + LP.w + 1} ${l.y + LP.h + 5.5} H${LP.x - 1} Z"/>` +
    textMid(LP.x + LP.w / 2, l.cy + 3.8, esc(l.mark), `${P}-mark`)) +
  text(LP.x + LP.w + 11, l.cy + 4.8, esc(l.name), `${P}-lapn`);
const uiGlyph = () => { const x = LP.x, y = UI_CY - 9, w = 28, h = 18;
  return screen(x, y, w, h) + `<path class="${P}-wbar" d="M${x} ${y + 5.5} H${x + w}"/><circle class="${P}-wdot" cx="${x + 3.6}" cy="${y + 2.8}" r="1"/><circle class="${P}-wdot" cx="${x + 7}" cy="${y + 2.8}" r="1"/>` +
    `<path class="${P}-prm" d="M${x + 5} ${y + 9.5} H${x + 18} M${x + 5} ${y + 13.5} H${x + 13}"/><rect class="${P}-wbtn" x="${x + 19}" y="${y + 11.5}" width="5" height="4" rx="1"/>` +
    text(44, UI_CY + 4.8, "Platform console", `${P}-lapn`); };
const svcGlyph = (s) => (s.mark === "TS"
  ? `<rect class="${P}-tsb" x="${LP.x}" y="${s.y}" width="${LP.w}" height="18" rx="3"/>` + textMid(LP.x + LP.w / 2, s.cy + 4.4, "TS", `${P}-tst`)
  : screen(LP.x, s.y, LP.w, 18) + textMid(LP.x + LP.w / 2, s.cy + 4.4, "{ }", `${P}-brt`)) + text(44, s.cy + 4.8, esc(s.name), `${P}-lapn`);

// ── snapshot cards ─────────────────────────────────────────────────────────
// lines: arrays of [cls, text] spans. head: [tag, from, faint?].
const LH = 17, CW = 7.5;
function cardSvg(x, y, w, head, lines, { faint = false, footer = "" } = {}) {
  const h = 40 + lines.length * LH + (footer ? 26 : 0);
  const tagW = head[0].length * CW + 14;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" class="${P}-snap${faint ? ` ${P}-faint` : ""}"/>` +
    `<rect x="${x + 10}" y="${y + 9}" width="${r1(tagW)}" height="20" rx="4" class="${head[2] ? `${P}-tagi` : `${P}-tag`}"/>` +
    text(x + 17, y + 23, esc(head[0]), head[2] ? `${P}-tagti` : `${P}-tagt`) + text(x + 10 + tagW + 9, y + 23, esc(head[1]), `${P}-from`);
  lines.forEach((spans, i) => {
    s += `<text x="${x + 12}" y="${y + 50 + i * LH}" class="${P}-code">${spans.map(([c, t]) => `<tspan class="${P}-${c}">${esc(t)}</tspan>`).join("")}</text>`;
  });
  if (footer) s += `<rect x="${x + 12}" y="${y + h - 30}" width="${footer.length * CW + 14}" height="20" rx="4" class="${P}-okb"/>` + text(x + 19, y + h - 15.5, footer, `${P}-okt`);
  return { svg: s, h, cx: x + w / 2, cy: y + h / 2 };
}
// A held card (arrives on click a from `from`) and its ghost (folds on click a+1 into `to`).
function travel(a, x, y, w, rot, from, to, arriveAt, foldAt, head, lines, opts = {}) {
  const held = cardSvg(x, y, w, head, lines, opts);
  const ghost = cardSvg(x, y, w, head, lines, { ...opts, footer: opts.ghostFooter || "" });
  const rotT = `rotate(${rot} ${r1(held.cx)} ${r1(held.cy)})`;
  const arrive = `<g transform="${rotT}"><g class="a-custom ${P}-tbox" style="--an:${P}-arr;--d:${sec(arriveAt)};--t:.42s;--ox:${r1(from.x - held.cx)}px;--oy:${r1(from.y - held.cy)}px">${held.svg}</g></g>`;
  const fold = `<g transform="${rotT}"><g class="a-custom ${P}-tbox ${P}-ghost" style="--an:${P}-fld;--d:${sec(foldAt)};--t:.44s;--ease:cubic-bezier(.45,0,.55,1);--hx:${r1(to.x - held.cx)}px;--hy:${r1(to.y - held.cy)}px">${ghost.svg}</g></g>`;
  return { arrive, fold, landAt: foldAt + 0.39 };
}
const callLines = (tenant, cm) => [[["fn", "create_agent"], ["p", "({"]], [["p", "  tenant: "], ["str", `"${tenant}"`], ["p", ","]], [["p", "  spec,  "], ["cm", `// ${cm}`]], [["p", "})"]]];
const yamlLines = (rows) => rows.map(([k, v]) => [["k", `${k}: `], ["p", v]]);

// ── static layer ───────────────────────────────────────────────────────────
let base = `<rect class="${P}-panel" x="${PANEL.x}" y="${PANEL.y}" width="${PANEL.w}" height="${PANEL.h}" rx="14"/>` +
  text(TA.x, 33, "Agent platform", `${P}-pt`) + text(TA.x, 52, "In the cloud", `${P}-ps`);
TEN.forEach((T) => { base += `<rect class="${P}-ten" x="${T.x}" y="${T.y}" width="${r1(TW)}" height="${r1(TH)}" rx="10"/>` + text(T.x + 12, T.y + 23, T.name, `${P}-tenl`); });
for (const s of ALL) base += `<circle class="${P}-dot" cx="${s.x}" cy="${s.y}" r="1.5"/>`;
const left = text(0, 14, "AGENTS", `${P}-kick`) + text(0, PEOPLE_Y, "PEOPLE", `${P}-kick`) + text(0, SERV_Y, "SERVICES", `${P}-kick`) +
  SENDERS.map(sender).join("") + uiGlyph() + SVC.map(svcGlyph).join("");
const doorG = (d) => (d.brace ? `<path class="${P}-conn" d="${brace(...d.brace)}"/>` : "") +
  `<path class="${P}-conn" d="M${d.from} ${d.y} H${PILL.cx - PILL.w / 2} M${PILL.cx + PILL.w / 2} ${d.y} H${DOOR_X - SOCK.w / 2}"/>` +
  `<rect class="${P}-pill" x="${PILL.cx - PILL.w / 2}" y="${d.y - PILL.h / 2}" width="${PILL.w}" height="${PILL.h}" rx="${PILL.h / 2}"/>` +
  textMid(PILL.cx, d.y + 4.5, d.pill, `${P}-pillt`) +
  `<rect class="${P}-sock" x="${DOOR_X - SOCK.w / 2}" y="${d.y - SOCK.h / 2}" width="${SOCK.w}" height="${SOCK.h}" rx="4"/>` +
  `<rect class="${P}-sockb" x="${DOOR_X - 1.5}" y="${d.y - 7}" width="3" height="14" rx="1.5"/>`;
const doors = DOORS.map((d) => `<g class="${d.u}"${d.ud ? ` style="--ud:${d.ud}s"` : ""}>${doorG(d)}</g>`).join("");

const RAILS = ["Policy", "Identity", "Durable runtime", "Observability", "Cost", "Evals", "Context", "Memory"];
const RW = RAILS.map((l) => l.length * 7.1);
const rpad = (TA.w - 6 * 7 - RW.reduce((a, b) => a + b, 0)) / RAILS.length;
let rx = TA.x, rails = text(TA.x, 358, "BUILT IN FOR EVERY AGENT", `${P}-railk`);
RAILS.forEach((l, i) => { const w = RW[i] + rpad; rails += `<rect class="${P}-rail" x="${r1(rx)}" y="366" width="${r1(w)}" height="6" rx="3"/>` + textMid(rx + w / 2, 388, l, `${P}-raill`); rx += w + 6; });

// ── the five clicks ────────────────────────────────────────────────────────
const D = DOORS;
const S = { 1: "", 2: "", 3: "", 4: "", 5: "" };
const HELD = { 1: "", 2: "", 3: "", 4: "" };

// 1: the terminal agent calls create_agent over MCP; the call and its spec hold.
const c1a = travel(1, 290, 76, 232, -4, doorPt(D[0]), FIRST, 0.3, 0, ["MCP", "from Terminal agent"], callLines("catalog", "agent.yaml"));
const c1b = travel(1, 536, 84, 236, 3, doorPt(D[0]), FIRST, 0.47, 0.09, ["agent.yaml", "from Terminal agent"],
  yamlLines([["agent", "stock-watch"], ["tenant", "catalog"], ["model", "via model gateway"], ["tools", "[inventory, search]"], ["policy", "catalog-default"]]));
S[1] += pulse(D[0], 0) + glow(LP.x, SENDERS[0].y, LP.w, LP.h, 0) + hit(D[0], 0.36);
HELD[1] = c1a.arrive + c1b.arrive;

// 2: both fold into stock-watch; five more agents send one each; stock-watch calls from inside.
S[2] += c1a.fold + c1b.fold + pop(FIRST, "p", c1a.landAt) + ring(FIRST, c1b.landAt);
MORE.forEach((m) => {
  const l = SENDERS[m.lap];
  S[2] += pulse(D[0], m.t) + (l.kind === "hex" ? glow(LP.x, l.y, LP.w, LP.h, m.t) : glow(LP.x, l.y, LP.w, LP.h, m.t)) + hit(D[0], m.t + 0.36) + pop(m.s, "p", m.t + 0.45);
});
S[2] += ring(FIRST, 1.65);
const c2 = travel(2, 372, 96, 270, 2, FIRST, ITEMS[0], 1.7, 0, ["MCP", "from stock-watch, on the platform", true], callLines("catalog", "item-agent.yaml"), { faint: true });
HELD[2] = c2.arrive;

// 3: the inner call folds in: item agents pop in a wave, others spawn theirs; a person's form holds.
S[3] += c2.fold;
ITEMS.forEach((s) => { S[3] += pop(s, "a", c2.landAt + dist(s, ITEMS[0]) * 0.045, s === ITEMS[0]); });
SPAWN.forEach((sp) => { S[3] += ring(sp.parent, sp.t - 0.15); sp.kids.forEach((s) => { S[3] += pop(s, "a", sp.t + dist(s, sp.parent) * 0.06, false); }); });
const lgx = TA.x + TA.w;
S[3] += anim("dg-fade", agentP(lgx - 384, 47.5, 6.4) + text(lgx - 372, 52, "From outside", `${P}-legt`) + agentA(lgx - 266, 47.5, 6.4) + textEnd(lgx, 52, "By agents on the platform, over MCP", `${P}-legt`), 1.0, 0.6);
S[3] += pulse(D[1], 1.35) + glow(LP.x, UI_CY - 9, 28, 18, 1.35) + hit(D[1], 1.71);
// The form card is drawn as UI, not code.
function formCard(x, y, pressed) {
  const w = 270, h = 150;
  const field = (i, label, value, mono) => { const fy = y + 38 + i * 24;
    return text(x + 12, fy + 14, label, `${P}-fl`) + `<rect x="${x + 92}" y="${fy}" width="${w - 104}" height="20" rx="4" class="${P}-fv"/>` + text(x + 99, fy + 14, esc(value), mono ? `${P}-code` : `${P}-fvt`); };
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" class="${P}-snap"/>` +
    text(x + 12, y + 24, "New agent", `${P}-ft`) + text(x + 90, y + 24, "in the platform console", `${P}-from`) +
    field(0, "Name", "shelf-audit", true) + field(1, "Tenant", "Operations ▾") + field(2, "Instructions", "Flag empty shelves daily") +
    text(x + 12, y + 124, "", "") +
    `<rect x="${x + w - 112}" y="${y + h - 32}" width="100" height="23" rx="5" class="${pressed ? `${P}-btnp` : `${P}-btn`}"/>` + textMid(x + w - 62, y + h - 16, "Create agent", `${P}-btnt`);
}
{
  const x = 298, y = 180, w = 270, h = 150, cx = x + w / 2, cy = y + h / 2, from = doorPt(D[1]);
  const rotT = `rotate(-2 ${cx} ${cy})`;
  HELD[3] = `<g transform="${rotT}"><g class="a-custom ${P}-tbox" style="--an:${P}-arr;--d:1.65s;--t:.42s;--ox:${r1(from.x - cx)}px;--oy:${r1(from.y - cy)}px">${formCard(x, y, false)}</g></g>`;
  S[4] += `<g transform="${rotT}"><g class="a-custom ${P}-tbox ${P}-ghost" style="--an:${P}-fld;--d:.26s;--t:.44s;--ease:cubic-bezier(.45,0,.55,1);--hx:${r1(SHELF.x - cx)}px;--hy:${r1(SHELF.y - cy)}px">${formCard(x, y, true)}</g></g>`;
  S[4] += pop(SHELF, "p", 0.65);
}

// 4: REST and TypeScript calls unfold from the API door and hold.
S[4] += pulse(D[2], 0.95) + glow(LP.x, SVC[0].y, LP.w, 18, 0.95) + hit(D[2], 1.31) + pulse(D[2], 1.15) + glow(LP.x, SVC[1].y, LP.w, 18, 1.15) + hit(D[2], 1.51);
const c4a = travel(4, 470, 206, 244, 3, doorPt(D[2]), ETA, 1.25, 0.3, ["REST", "from a service"],
  [[["kw", "POST"], ["p", " /v1/agents"]], [["p", "{ "], ["k", '"tenant"'], ["p", ": "], ["str", '"logistics"'], ["p", ","]], [["p", "  "], ["k", '"spec"'], ["p", ": { … } }"]]], { ghostFooter: "201 Created" });
const c4b = travel(4, 806, 70, 312, -2, doorPt(D[2]), GIFT, 1.45, 0.38, ["TypeScript", "from a service · example SDK"],
  [[["kw", "import"], ["p", " { agents } "], ["kw", "from"], ["str", ' "platform-sdk"'], ["p", ";"]], [["kw", "await"], ["p", " agents."], ["fn", "create"], ["p", "({"]], [["p", "  tenant: "], ["str", '"storefront"'], ["p", ","]], [["p", "  spec,  "], ["cm", "// agent.yaml"]], [["p", "});"]]]);
HELD[4] = c4a.arrive + c4b.arrive;

// 5: both fold in, 201 Created; every tenant fills in a wave; the rails light.
S[5] += c4a.fold + c4b.fold + pop(ETA, "p", c4a.landAt) + pop(GIFT, "p", c4b.landAt);
const seeds = [FIRST, ...MORE.map((m) => m.s), ...ITEMS, ...SPAWN.flatMap((sp) => sp.kids), SHELF, ETA, GIFT];
const fleetT = (s) => 0.75 + Math.min(...seeds.filter((q) => q.t === s.t).map((q) => dist(s, q) * 0.042));
FLEET.forEach((s) => { S[5] += pop(s, s.by, fleetT(s), false); });
// past the frontier the wave runs on through the empty slots and dies out
ALL.filter((s) => !filled.has(s.k)).forEach((s) => { const t = fleetT(s) + 0.04; if (t < 1.9) S[5] += `<circle class="${P}-rip a-custom" style="--an:${P}-rip;--d:${sec(t)};--t:.62s;--ease:ease-in-out" cx="${s.x}" cy="${s.y}" r="1.5"/>`; });

// Everything created before step N stays visible in every later state: steps
// are cumulative, so the agents from click 2 stay in the panel through click 5.
const body = markers(5) +
  `<g>${base}</g>` + `<g>${left}</g>` + doors + `<g class="u5" style="--ud:1.3s">${rails}</g>` +
  [1, 2, 3, 4, 5].map((k) => `<g class="st s${k}">${S[k]}</g>`).join("") +
  [1, 2, 3, 4].map((k) => `<g class="st s${k} x${k + 1}">${HELD[k]}</g>`).join("");

export const css = `
.${P} text{font-family:var(--sans)}
.${P}-kick{font-size:12.5px;font-weight:700;letter-spacing:.08em;fill:var(--ink-mute)}
.${P}-lapn{font-size:13.5px;font-weight:700;fill:var(--ink)}
.${P}-scr{fill:var(--card);stroke:var(--ink-mute);stroke-width:1.4}
.${P}-base{fill:color-mix(in srgb,var(--ink-mute) 30%,var(--card));stroke:var(--ink-mute);stroke-width:1.1;stroke-linejoin:round}
.${P} .${P}-mark{font:700 9.5px var(--mono);fill:var(--accent)}
.${P}-wbar{fill:none;stroke:var(--ink-mute);stroke-width:1.1}.${P}-wdot{fill:var(--ink-mute)}
.${P}-prm{fill:none;stroke:var(--accent);stroke-width:1.6;stroke-linecap:round}.${P}-wbtn,.${P}-tsb{fill:var(--accent)}
.${P} .${P}-tst{font:700 12.5px var(--mono);fill:var(--card)}.${P} .${P}-brt{font:700 12.5px var(--mono);fill:var(--accent)}
.${P}-conn{fill:none;stroke:color-mix(in srgb,var(--accent) 58%,var(--card));stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
.${P}-pill{fill:color-mix(in srgb,var(--accent) 10%,var(--card));stroke:color-mix(in srgb,var(--accent) 50%,var(--card));stroke-width:1.2}
.${P} .${P}-pillt{font:700 12.5px var(--mono);fill:var(--accent)}
.${P}-sock{fill:var(--card);stroke:var(--accent);stroke-width:1.4}.${P}-sockb{fill:var(--accent)}
.${P}-panel{fill:color-mix(in srgb,var(--accent) 4%,var(--card));stroke:color-mix(in srgb,var(--accent) 45%,var(--card));stroke-width:1.5}
.${P}-pt{font-size:18px;font-weight:700;fill:var(--accent)}
.${P}-ps,.${P}-legt{font-size:13px;font-weight:600;fill:var(--ink-mute)}
.${P}-ten{fill:none;stroke:color-mix(in srgb,var(--accent) 55%,var(--card));stroke-width:1.6;stroke-linecap:round;stroke-dasharray:.01 4.6}
.${P}-tenl{font-size:13.5px;font-weight:700;fill:var(--ink)}
.${P}-dot{fill:color-mix(in srgb,var(--accent) 28%,var(--card))}
.${P}-railk{font-size:12.5px;font-weight:700;letter-spacing:.08em;fill:var(--accent)}
.${P}-rail{fill:color-mix(in srgb,var(--accent) 45%,var(--card))}
.${P}-raill{font-size:13px;font-weight:600;fill:var(--ink-mute)}
.${P}-ag{fill:var(--accent);stroke:var(--accent);stroke-width:1.4;stroke-linejoin:round}
.${P}-agi{fill:none;stroke:var(--card);stroke-width:1.4;stroke-linejoin:round}
.${P}-agb{fill:color-mix(in srgb,var(--accent) 14%,var(--card));stroke:var(--accent);stroke-width:1.3;stroke-linejoin:round}
.${P}-pop,.${P}-ring,.${P}-rip,.${P}-tbox{transform-box:fill-box;transform-origin:center}
.${P}-ring{fill:none;stroke:var(--accent);stroke-width:1.3;stroke-linejoin:round;opacity:0}
.${P}-rip{fill:var(--accent);opacity:0}
.${P}-glow{fill:none;stroke:var(--accent);stroke-width:2;opacity:0}
.${P}-hit{fill:var(--accent);opacity:0}
.${P}-pulse{fill:none;stroke:var(--accent);stroke-width:3;stroke-linecap:round;stroke-dasharray:.22 2;stroke-dashoffset:.22;opacity:0}
.${P}-ghost{opacity:0}
.${P}-snap{fill:var(--card);stroke:var(--rule);stroke-width:1;filter:drop-shadow(0 4px 14px rgba(20,33,61,.12))}
.${P}-faint{fill:color-mix(in srgb,var(--accent) 3%,var(--card))}
.${P}-tag{fill:var(--accent)}.${P}-tagi{fill:color-mix(in srgb,var(--accent) 12%,var(--card));stroke:color-mix(in srgb,var(--accent) 50%,var(--card))}
.${P} .${P}-tagt{font:600 12.5px var(--mono);fill:var(--card)}.${P} .${P}-tagti{font:600 12.5px var(--mono);fill:var(--accent)}
.${P} .${P}-from{font-size:13px;font-weight:600;fill:var(--ink-mute)}
.${P} .${P}-code{font:400 12.5px var(--mono);fill:var(--ink);white-space:pre}
.${P}-k{fill:var(--ink-mute)}.${P}-fn,.${P}-kw{fill:var(--accent);font-weight:600}.${P}-str{fill:var(--ink)}.${P}-cm{fill:var(--muted)}
.${P}-okb{fill:color-mix(in srgb,var(--ok) 12%,var(--card));stroke:color-mix(in srgb,var(--ok) 40%,var(--card))}
.${P} .${P}-okt{font:600 12.5px var(--mono);fill:var(--ok)}
.${P} .${P}-ft{font-size:14px;font-weight:700;fill:var(--ink)}
.${P} .${P}-fl{font-size:13px;font-weight:600;fill:var(--ink-mute)}
.${P}-fv{fill:var(--paper);stroke:var(--rule)}.${P} .${P}-fvt{font-size:13px;fill:var(--ink)}
.${P}-btn{fill:var(--accent)}.${P}-btnp{fill:var(--ink)}.${P} .${P}-btnt{font-size:13px;font-weight:700;fill:var(--card)}
@keyframes ${P}-pop{0.000%{opacity:0;transform:scale(.15)}45.000%{opacity:1;transform:scale(1.28)}72.000%{transform:scale(.94)}100.000%{opacity:1;transform:none}}
@keyframes ${P}-ring{0.000%{opacity:0;transform:scale(1)}6.000%{opacity:.7;transform:scale(1.05)}100.000%{opacity:0;transform:scale(2.6)}}
@keyframes ${P}-rip{0.000%{opacity:0;transform:scale(1)}38.000%{opacity:.9;transform:scale(2.2)}100.000%{opacity:0;transform:scale(1)}}
@keyframes ${P}-glow{0.000%{opacity:0}30.000%{opacity:1}100.000%{opacity:0}}
@keyframes ${P}-hit{0.000%{opacity:0}25.000%{opacity:.85}100.000%{opacity:0}}
@keyframes ${P}-pulse{0.000%{opacity:0;stroke-dashoffset:.22}10.000%{opacity:1}90.000%{opacity:1}100.000%{opacity:0;stroke-dashoffset:-1}}
@keyframes ${P}-arr{0.000%{opacity:0;transform:translate(var(--ox),var(--oy)) scale(.2)}70.000%{opacity:1;transform:scale(1.03)}100.000%{opacity:1;transform:none}}
@keyframes ${P}-fld{0.000%{opacity:1;transform:none}100.000%{opacity:0;transform:translate(var(--hx),var(--hy)) scale(.2)}}
@keyframes ${P}-br{0.000%{opacity:1}50.000%{opacity:.62}100.000%{opacity:1}}
/* The one ambient loop: created agents breathe while the slide is on screen. */
@media screen and (prefers-reduced-motion: no-preference){html:not([data-still]) .slide.is-active .${P}-br{animation:${P}-br var(--bt) ease-in-out var(--bd) infinite!important}}
`;

export const svg = `<figure class="fig ${P}" role="img" aria-label="An agent platform drawn as a panel holding six dotted tenants: Catalog, Developers, Storefront, Operations, Logistics and Support, each a grid of agent slots. Doors on its left edge are the ways in: agents over MCP, people in the platform console, and services over a REST API or a TypeScript SDK. A terminal agent calls create_agent with an agent.yaml spec, and stock-watch appears in Catalog. Five more agents each create one. Then agents on the platform create agents too: stock-watch creates item agents, and the others spawn theirs. A person fills in a New agent form for shelf-audit in Operations. A service calls POST /v1/agents and gets 201 Created, and another uses the SDK. Every tenant fills with agents, and the rails light up: policy, identity, durable runtime, observability, cost, evals, context and memory, built in for every agent.">
<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${body}</svg></figure>`;
export const recipe = ["doors on the panel edge", "held card → folds into its hexagon", "pop + ring", "fleet fills by wave", "5 clicks · one ambient breath"];
