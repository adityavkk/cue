// lineage.mjs: "Ask for the metric. Keep its definition."
// Archetype: ribbons that collapse into one governed ribbon. First every
// agent runs its own query to every store: tangled amber ribbons, "own query
// each". A governed layer rises over them; the ribbons gather through one
// waist into a single blue ribbon, which meets five checks in turn (discover,
// rank, access, cost, lineage). Each check plays a short detail card below
// the ribbon, then leaves a small mark above it. The ribbon forks to the
// best-ranked asset; the result returns along an audit lane with its receipt.
// Autoplays once (about 26 s); the base styles are the final frame.
import { esc, text, textMid, textEnd, r1, kf } from "../kit.mjs";

const P = "ln";
const W = 1136, H = 384, TOTAL = 26000;
const k = kf(P, TOTAL, "cubic-bezier(.45,0,.2,1)");
let n = 0;
const tr = (states, ease) => k.track(`k${n++}`, states, ease);
const fadeIn = (t, d = 600, dy = 6) => tr([[0, `opacity:0;transform:translateY(${dy}px)`], [t, `opacity:0;transform:translateY(${dy}px)`], [t + d, "opacity:1;transform:none"]]);
const appear = (t, d = 400) => tr([[0, "opacity:0"], [t, "opacity:0"], [t + d, "opacity:1"]]);
const blink = (t0, t1, t2, t3) => tr([[0, "opacity:0"], [t0, "opacity:0"], [t1, "opacity:1"], [t2, "opacity:1"], [t3, "opacity:0"]]);
const gone = (t0, d = 600) => tr([[0, "opacity:1"], [t0, "opacity:1"], [t0 + d, "opacity:0"]]);
const draw = (t0, d) => tr([[0, "stroke-dashoffset:1"], [t0, "stroke-dashoffset:1"], [t0 + d, "stroke-dashoffset:0"]]);

// ribbon: stations {x, t, b} joined by horizontal-tangent curves, closed
function ribbon(st) {
  let d = `M${st[0].x},${r1(st[0].t)}`;
  for (let i = 1; i < st.length; i++) { const a = st[i - 1], b = st[i], m = r1((a.x + b.x) / 2); d += ` C${m},${r1(a.t)} ${m},${r1(b.t)} ${b.x},${r1(b.t)}`; }
  d += ` L${st.at(-1).x},${r1(st.at(-1).b)}`;
  for (let i = st.length - 2; i >= 0; i--) { const a = st[i + 1], b = st[i], m = r1((a.x + b.x) / 2); d += ` C${m},${r1(a.b)} ${m},${r1(b.b)} ${b.x},${r1(b.b)}`; }
  return d + " Z";
}
const band = (x, c, h) => ({ x, t: c - h, b: c + h });

// ── layout ────────────────────────────────────────────────────────────────
const C = 160, AG_W = 140, AG_H = 32;
const agents = [{ name: "Pricing", c: 64 }, { name: "Restocking", c: 106 }, { name: "Finance", c: 148 }];
const BX = 236, BX1 = 924, DX = 258;
const ASK = { y: 58, w: 200, h: 70 };
const pills = ["discover", "similar queries", "generate query", "execute query"].map((name, i) => ({ name, y: 182 + i * 30, c: 194 + i * 30 }));
const PILL_W = 136, PILL_R = DX + PILL_W, ASK_R = DX + ASK.w, ASK_C = ASK.y + 42;
const WAIST = 518;
const ST = { disc: 576, rank: 656, acc: 734, cost: 812, run: 888 };
const AX = 944, AW = 192, AH = 54;
const assets = [{ name: "Semantic models", c: 88, rank: 5 }, { name: "Curated datasets", c: 160, rank: 4 }, { name: "Lake", c: 232, rank: 2 }];
const LANE_Y = 352, AUDIT_X = 690;
const SY = 198, SH = 100, SW = 330;
const stageX = (x) => Math.max(520, Math.min(BX1 - 8 - SW, x - 140));

// ── timeline (ms) ─────────────────────────────────────────────────────────
const BEAT = 2800;
const S = { disc: 6000 };
S.rank = S.disc + BEAT; S.acc = S.rank + BEAT; S.cost = S.acc + BEAT; S.run = S.cost + BEAT; S.audit = S.run + BEAT;
const t = { agents: 0, assets: 250, messy: 700, messyEnd: 2300, band: 2600, ask: 3000, tools: 3300, collapse: 4100, collapseEnd: 5800, card: S.audit + 900, receipt: S.audit + 1500, loop: S.audit + 2900 };

let s = "";
// ── messy phase: each agent to each store, amber ───────────────────────────
const ex = AX - 2;
let messy = "";
agents.forEach((a, i) => assets.forEach((as, j) => {
  const h = 4 + ((i + j) % 2) * 1.5;
  messy += `<path d="${ribbon([band(AG_W, a.c, h), band(ex, as.c, h)])}" class="${P}-messy" style="opacity:${(0.5 + ((i * 3 + j) % 3) * 0.12).toFixed(2)}"/>`;
}));
const messyClip = tr([[0, "transform:scaleX(0)"], [t.messy, "transform:scaleX(0)"], [t.messyEnd, "transform:scaleX(1)"]], "cubic-bezier(.5,0,.25,1)");
s += `<clipPath id="${P}-mc"><rect class="${messyClip}" x="${AG_W}" y="0" width="${ex - AG_W}" height="${H}" style="transform-box:fill-box;transform-origin:left;transform:scaleX(0)"/></clipPath>`;
s += `<g class="${gone(t.collapseEnd - 300, 900)}" style="opacity:0"><g clip-path="url(#${P}-mc)">${messy}</g>` +
  `<g class="${blink(t.messyEnd - 400, t.messyEnd, t.band, t.band + 500)}" style="opacity:0">${textMid(560, 330, "OWN QUERY EACH · OWN DEFINITION", `${P}-warn`)}</g></g>`;

// ── the governed layer ─────────────────────────────────────────────────────
s += `<g class="${fadeIn(t.band, 700, 0)}"><rect x="${BX}" y="8" width="${BX1 - BX}" height="${H - 16}" rx="14" class="${P}-band"/>` +
  text(DX, 34, "Data analysis stack", `${P}-bt`) + text(DX + 160, 34, "GOVERNED LAYER", `${P}-cap`) + `</g>`;
s += `<g class="${fadeIn(t.ask)}"><rect x="${DX}" y="${ASK.y}" width="${ASK.w}" height="${ASK.h}" rx="10" class="${P}-ask"/>` +
  text(DX + 14, ASK.y + 22, "Ask", `${P}-askh`) + text(DX + 50, ASK.y + 22, "runs every step", `${P}-sub`) +
  text(DX + 14, ASK.y + 42, 'ask("revenue for', `${P}-code`) + text(DX + 14, ASK.y + 58, 'store 1247, last week")', `${P}-code`) + `</g>`;
s += `<g class="${fadeIn(t.tools)}">` + text(DX, 170, "Tools", `${P}-askh`) + text(DX + 46, 170, "agent calls steps", `${P}-sub`) +
  pills.map((p) => `<rect x="${DX}" y="${p.y}" width="${PILL_W}" height="24" rx="12" class="${P}-pill"/>` + text(DX + 12, p.c + 4.5, p.name, `${P}-pillt`)).join("") + `</g>`;
// agents bracket into both doors
s += `<g class="${appear(t.tools + 400, 500)}"><path d="M${AG_W},64 H${AG_W + 18} M${AG_W},106 H${AG_W + 18} M${AG_W},148 H${AG_W + 18} M${AG_W + 18},50 V162 M${AG_W + 18},106 C${AG_W + 50},106 ${DX - 30},${ASK_C} ${DX},${ASK_C} M${AG_W + 18},106 C${AG_W + 50},106 ${DX - 30},230 ${DX - 8},230" class="${P}-bracket"/><path d="M${DX - 8},186 V${pills.at(-1).y + 24}" class="${P}-bracket"/></g>`;

// ── collapse: the ask and the tools gather through one waist ──────────────
const gov = ribbon([band(ASK_R, ASK_C, 14), band(WAIST, C, 14)]) ;
let feeders = `<path d="${ribbon([band(ASK_R - 2, ASK_C, 12), band(WAIST, C, 12)])}" class="${P}-feed"/>`;
pills.forEach((p) => { feeders += `<path d="${ribbon([band(PILL_R, p.c, 5), band(WAIST, C + (p.c - 238) * 0.08, 5)])}" class="${P}-feed"/>`; });
const feedClip = tr([[0, "transform:scaleX(0)"], [t.collapse, "transform:scaleX(0)"], [t.collapseEnd, "transform:scaleX(1)"]], "cubic-bezier(.5,0,.25,1)");
s += `<clipPath id="${P}-fc"><rect class="${feedClip}" x="${PILL_R}" y="0" width="${WAIST - PILL_R + 4}" height="${H}" style="transform-box:fill-box;transform-origin:left;transform:scaleX(0)"/></clipPath><g clip-path="url(#${P}-fc)">${feeders}</g>`;
s += `<g class="${appear(t.collapseEnd - 400)}"><rect x="${WAIST - 3}" y="${C - 32}" width="6" height="64" rx="3" class="${P}-waist"/></g>`;

// ── the governed ribbon grows station by station ──────────────────────────
const govR = ribbon([band(WAIST, C, 14), band(ST.acc - 8, C, 14), band(ST.acc + 8, C, 6), band(ST.run + 20, C, 6)]);
const GX0 = WAIST, GX1 = ST.run + 22, gs = GX1 - GX0, fr = (x) => ((x - GX0) / gs).toFixed(4);
const stops = [[0, "transform:scaleX(0)"], [S.disc - 200, "transform:scaleX(0)"]];
[["disc", ST.disc + 14], ["rank", ST.rank + 14], ["acc", ST.acc + 2], ["cost", ST.cost + 12], ["run", GX1]].forEach(([key, x], i, arr) => {
  stops.push([S[key] + 500, `transform:scaleX(${fr(x)})`]);
  if (i < arr.length - 1) stops.push([S[arr[i + 1][0]], `transform:scaleX(${fr(x)})`]);
});
const govClip = tr(stops);
s += `<clipPath id="${P}-gc"><rect class="${govClip}" x="${GX0}" y="0" width="${gs}" height="${H}" style="transform-box:fill-box;transform-origin:left;transform:none"/></clipPath>` +
  `<g clip-path="url(#${P}-gc)"><path d="${govR}" class="${P}-gov"/><path d="M${ST.acc + 8},${C} H${ST.run + 20}" class="${P}-flow"/></g>`;
// the access gate: a bar across the ribbon
s += `<g class="${appear(S.acc + 300)}"><path d="M${ST.acc},${C - 30} V${C - 12} M${ST.acc},${C + 12} V${C + 30}" class="${P}-gate"/></g>`;

// ── stations: a cap label and a small mark above, a detail card below ─────
function station(key, x, label, mark, card) {
  const t0 = S[key];
  const capT = appear(t0 + 200);
  const lx = { disc: -18, rank: -6, acc: 0, cost: 6, run: 12 }[key];
  let out = `<g class="${capT}">${textMid(x + lx, C - 62, label, `${P}-st`)}</g><g class="${appear(t0 + 2000)}">${mark(x, C - 44)}</g>`;
  const sx = stageX(x);
  out += `<g class="${blink(t0 + 300, t0 + 650, t0 + 2200, t0 + 2600)}" style="opacity:0"><rect x="${sx}" y="${SY}" width="${SW}" height="${SH}" rx="10" class="${P}-card"/>${card(sx + 14, SY + 22)}</g>`;
  return out;
}
const bars = (x, y, n, on) => Array.from({ length: n }, (_, i) => `<rect x="${x + i * 6}" y="${y - 6}" width="4" height="12" rx="1" class="${i < on ? `${P}-bon` : `${P}-boff`}"/>`).join("");
s += station("disc", ST.disc, "DISCOVER", (x, y) => [[-12, -4, 1], [-2, -4, 0], [8, -4, 0], [-12, 4, 0], [-2, 4, 1], [8, 4, 0]].map(([dx, dy, on]) => `<rect x="${x + dx}" y="${y + dy}" width="8" height="6" rx="1" class="${on ? `${P}-bon` : `${P}-boff`}"/>`).join(""),
  (x, y) => text(x, y, "Match to catalog", `${P}-ch`) + text(x, y + 18, "similar past queries for this ask", `${P}-sub`) + [0, 1, 2].map((i) => `<rect x="${x}" y="${y + 32 + i * 14}" width="${[220, 180, 140][i]}" height="8" rx="2" class="${i === 0 ? `${P}-bon` : `${P}-boff`}"/>`).join(""));
s += station("rank", ST.rank, "RANK", (x, y) => `<rect x="${x - 12}" y="${y - 6}" width="24" height="3" rx="1" class="${P}-bon"/><rect x="${x - 12}" y="${y}" width="16" height="3" rx="1" class="${P}-boff"/><rect x="${x - 12}" y="${y + 6}" width="10" height="3" rx="1" class="${P}-boff"/>`,
  (x, y) => text(x, y, "Rank sources", `${P}-ch`) + assets.map((a, i) => text(x, y + 22 + i * 18, a.name, `${P}-sub`) + bars(x + 150, y + 18 + i * 18, 5, a.rank)).join(""));
s += station("acc", ST.acc, "ACCESS", () => "",
  (x, y) => text(x, y, "As this person", `${P}-ch`) + text(x, y + 18, "store 1247 only", `${P}-code`) + `<rect x="${x}" y="${y + 34}" width="120" height="22" rx="5" class="${P}-ok"/>` + text(x + 10, y + 49, "allowed · scoped", `${P}-okt`));
s += station("cost", ST.cost, "COST", (x, y) => `<path d="M${x - 11},${y + 6} A11,11 0 0 1 ${x + 11},${y + 6}" class="${P}-gauge"/><path d="M${x},${y + 6} L${x + 6},${y - 3}" class="${P}-gauge"/>`,
  (x, y) => text(x, y, "Bounded query", `${P}-ch`) + text(x, y + 18, "rows scanned within budget", `${P}-sub`) + `<rect x="${x}" y="${y + 34}" width="230" height="8" rx="4" class="${P}-boff"/><rect x="${x}" y="${y + 34}" width="96" height="8" rx="4" class="${P}-bon"/>`);
s += station("run", ST.run, "LINEAGE", (x, y) => `<circle cx="${x - 11}" cy="${y}" r="3.5" class="${P}-ring"/><circle cx="${x}" cy="${y}" r="3.5" class="${P}-ring"/><circle cx="${x + 11}" cy="${y}" r="3.5" class="${P}-bon"/><path d="M${x - 7.5},${y} h4 M${x + 3.5},${y} h4" class="${P}-gauge"/>`,
  (x, y) => text(x, y, "Record lineage", `${P}-ch`) + text(x, y + 18, "definition → source → rows", `${P}-code`) + text(x, y + 38, "every answer carries its path", `${P}-sub`));

// ── fork to the top-ranked asset ──────────────────────────────────────────
s += `<path d="M${ST.run + 20},${C} C${ST.run + 32},${C} ${AX - 26},${assets[0].c} ${AX},${assets[0].c}" pathLength="1" class="${P}-fork ${draw(S.run + 600, 700)}" style="stroke-dasharray:1 1"/>`;
s += `<g class="${appear(S.run + 900)}">${assets.slice(1).map((a) => `<path d="M${ST.run + 22},${C} C${ST.run + 40},${C} ${AX - 26},${a.c} ${AX},${a.c}" class="${P}-forkq"/>`).join("")}</g>`;

// ── assets ────────────────────────────────────────────────────────────────
s += text(AX, 34, "DATA ASSETS", `${P}-cap`, ` class2=""`).replace(' class2=""', "");
assets.forEach((a, i) => {
  s += `<g class="${fadeIn(t.assets + i * 120, 500, 0)}"><rect x="${AX}" y="${a.c - AH / 2}" width="${AW}" height="${AH}" rx="8" class="${i === 0 ? `${P}-asset ${P}-assethi` : `${P}-asset`}"/>` +
    text(AX + 14, a.c + 5, a.name, i === 0 ? `${P}-an ${P}-b` : `${P}-an`) + bars(AX + AW - 42, a.c, 5, a.rank) + `</g>`;
});
// ── agents and the result card ────────────────────────────────────────────
s += text(0, 34, "AGENTS", `${P}-cap`);
agents.forEach((a, i) => { s += `<g class="${fadeIn(t.agents + i * 120, 500, 0)}"><rect x="0" y="${a.c - AG_H / 2}" width="${AG_W}" height="${AG_H}" rx="6" class="${P}-agent"/>${text(14, a.c + 5.5, a.name, `${P}-agn`)}</g>`; });
s += `<g class="${fadeIn(t.card)}"><rect x="0" y="180" width="214" height="64" rx="8" class="${P}-res"/>` + text(14, 200, "revenue · store 1247", `${P}-code`) +
  text(14, 232, "$1.2M", `${P}-big`) + textEnd(200, 232, "last week", `${P}-sub`) + `</g>`;
const rec = [["definition", "net sales − returns"], ["source", "semantic model"], ["access", "store 1247 only"], ["audit", "row written ✓"]];
s += `<g class="${fadeIn(t.receipt, 700, -6)}"><path d="M6,248 H208 V${248 + rec.length * 20 + 10} l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 l-6,4 l-6,-4 Z" class="${P}-rec"/>` +
  rec.map(([kk, v], i) => text(16, 268 + i * 20, kk, `${P}-sub`) + text(88, 268 + i * 20, v, i === 3 ? `${P}-recv ${P}-okc` : `${P}-recv`)).join("") + `</g>`;

// ── the audit lane back to the agents, and the loop that improves ranking ─
s += `<path d="M${AX + AW / 2 - 70},${assets[0].c + AH / 2} V${LANE_Y} H220" pathLength="1" class="${P}-lane ${draw(S.audit, 1300)}" style="stroke-dasharray:1 1"/>` +
  `<g class="${appear(S.audit + 1200)}"><path d="M226,${LANE_Y - 5} L220,${LANE_Y} L226,${LANE_Y + 5}" class="${P}-lane"/></g>` +
  `<g class="${appear(S.audit + 300)}"><rect x="${AUDIT_X - 10}" y="${LANE_Y - 14}" width="20" height="28" rx="4" class="${P}-auditb"/><path d="M${AUDIT_X - 5},${LANE_Y - 5} h10 M${AUDIT_X - 5},${LANE_Y} h10 M${AUDIT_X - 5},${LANE_Y + 5} h10" class="${P}-gauge"/>` + text(AUDIT_X + 18, LANE_Y - 4, "AUDIT", `${P}-st`) + `</g>`;
s += `<path d="M${AX + AW / 2 - 70},${LANE_Y} H${AX + AW + 10} V${assets[0].c} H${AX + AW + 2}" pathLength="1" class="${P}-loop ${draw(t.loop, 900)}" style="stroke-dasharray:1 1"/>` +
  `<g class="${appear(t.loop + 800)}"><path d="M${AX + AW + 8},${assets[0].c - 5} L${AX + AW + 2},${assets[0].c} L${AX + AW + 8},${assets[0].c + 5}" class="${P}-loop"/>${textEnd(AX + AW + 10, LANE_Y + 26, "improves with use", `${P}-it`)}</g>`;

export const css = k.css() + `
.${P} .${P}-cap{font:700 12.5px var(--sans);letter-spacing:.1em;fill:var(--ink-mute)}
.${P} .${P}-bt{font:700 16px var(--sans);fill:var(--accent)}
.${P} .${P}-askh{font:700 15px var(--sans);fill:var(--ink)}
.${P} .${P}-sub{font:400 13px var(--sans);fill:var(--ink-mute)}
.${P} .${P}-code{font:400 12.5px var(--mono);fill:var(--ink)}
.${P} .${P}-pillt{font:600 13px var(--sans);fill:var(--accent)}
.${P} .${P}-st{font:700 13px var(--mono);letter-spacing:.08em;fill:var(--accent)}
.${P} .${P}-ch{font:700 14.5px var(--sans);fill:var(--ink)}
.${P} .${P}-an{font:500 14px var(--sans);fill:var(--ink)}
.${P} .${P}-b{font-weight:700}
.${P} .${P}-agn{font:700 14.5px var(--sans);fill:var(--ink)}
.${P} .${P}-big{font:700 30px var(--sans);fill:var(--ink);letter-spacing:-.02em}
.${P} .${P}-recv{font:600 13px var(--sans);fill:var(--ink)}
.${P} .${P}-okc{fill:var(--ok)}
.${P} .${P}-okt{font:600 12.5px var(--mono);fill:var(--ok)}
.${P} .${P}-warn{font:700 12.5px var(--mono);letter-spacing:.1em;fill:var(--warn)}
.${P} .${P}-it{font:italic 15px var(--serif);fill:var(--ink-mute)}
.${P}-messy{fill:color-mix(in srgb,var(--amber) 55%,var(--paper));stroke:none}
.${P}-band{fill:color-mix(in srgb,var(--accent) 6%,var(--paper));stroke:color-mix(in srgb,var(--accent) 22%,var(--paper));stroke-width:1.2}
.${P}-ask{fill:var(--card);stroke:var(--accent);stroke-width:1.5}
.${P}-pill{fill:var(--card);stroke:var(--accent);stroke-width:1.25}
.${P}-bracket{fill:none;stroke:var(--accent);stroke-width:1.4;stroke-linecap:round}
.${P}-feed{fill:color-mix(in srgb,var(--accent) 30%,var(--card))}
.${P}-waist{fill:var(--ink)}
.${P}-gov{fill:color-mix(in srgb,var(--accent) 30%,var(--card))}
.${P}-flow{fill:none;stroke:var(--accent);stroke-width:12;stroke-linecap:butt}
.${P}-gate{fill:none;stroke:var(--ink);stroke-width:5;stroke-linecap:round}
.${P}-card{fill:var(--card);stroke:var(--rule);stroke-width:1.2;filter:drop-shadow(0 8px 20px rgba(20,33,61,.12))}
.${P}-bon{fill:var(--accent)}.${P}-boff{fill:color-mix(in srgb,var(--accent) 22%,var(--card))}
.${P}-ring{fill:var(--card);stroke:var(--accent);stroke-width:1.5}
.${P}-gauge{fill:none;stroke:var(--accent);stroke-width:2;stroke-linecap:round}
.${P}-ok{fill:color-mix(in srgb,var(--ok) 12%,var(--card));stroke:color-mix(in srgb,var(--ok) 40%,var(--card))}
.${P}-fork{fill:none;stroke:var(--accent);stroke-width:5;stroke-linecap:round}
.${P}-forkq{fill:none;stroke:var(--accent-45);stroke-width:1.2;stroke-dasharray:2 4}
.${P}-asset{fill:var(--card);stroke:var(--rule);stroke-width:1.25}.${P}-assethi{stroke:var(--accent);stroke-width:2}
.${P}-agent{fill:var(--card);stroke:var(--accent);stroke-width:1.5}
.${P}-res{fill:var(--card);stroke:var(--accent);stroke-width:1.75}
.${P}-rec{fill:var(--card);stroke:var(--rule);stroke-width:1}
.${P}-lane{fill:none;stroke:var(--accent);stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
.${P}-auditb{fill:var(--card);stroke:var(--ink);stroke-width:1.4}
.${P}-loop{fill:none;stroke:var(--ink-mute);stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round}
`;
export const svg = `<figure class="fig ${P}" role="img" aria-label="Three agents each run their own query to each data store, a tangle of amber ribbons labelled own query each, own definition. A governed data analysis layer rises over them. An ask and four tools gather through one waist into a single blue ribbon, which passes five checks: discover matches the ask to the catalog, rank orders the sources, access scopes it to this person, cost bounds the query, lineage records definition, source and rows. The ribbon forks to the top-ranked asset, semantic models. The result, revenue for store 1247 last week, returns to the agents along an audit lane with a receipt: definition, source, access, audit. A loop back to the assets improves ranking with use.">
<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${s}</svg></figure>`;
export const recipe = ["ribbons: messy → one waist", "one check per beat", "detail card pops, leaves a mark", "result + receipt on an audit lane", "kf() autoplay · 26 s"];
