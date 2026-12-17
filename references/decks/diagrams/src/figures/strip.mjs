// strip.mjs: the process strip, one engine for a series of figures.
// Six equal columns (the steps of a piece of work), a header row, a stations
// row (who or what does each step) and a dot band where dots flow left to
// right. Density is time: a dot lingers where a step is slow. RESOLVE opens
// into two lanes, a trusted shelf and raw scraps. A loop under the card says
// whether anything learns.
//
// The same geometry serves three acts and any domain:
//   then(cfg)  people run every step; slow, but right
//   now(cfg)   one agent runs every step; it looks done, then a loupe walks
//              the strip and shows what really happened
//   next(cfg)  an interface over a factory of agents, with a feedback port
//              and an improvement loop that ticks over three passes
// A figure is a content table passed to one of these. Change the words, keep
// the columns where they are, and the acts read as one story.
import { esc, text, textMid, textEnd, r1, rng, kf, hexPts, ok, no } from "../kit.mjs";

export const W = 1136, CW = W / 6;
const HEAD = 30, ST = 78, BAND = 88, EDGE = 14;
const RX0 = 2 * CW, RX1 = 3 * CW, RAMP = 30;
const cx = (i) => r1(i * CW + CW / 2);

// ── glyphs ────────────────────────────────────────────────────────────────
export const who = (x, y, k = 1, cls = "sp-who") =>
  `<g class="${cls}"><circle cx="${r1(x)}" cy="${r1(y - 6.5 * k)}" r="${r1(4.6 * k)}"/><path d="M${r1(x - 8 * k)},${r1(y + 9 * k)} v-2.6 a${r1(8 * k)},${r1(6.6 * k)} 0 0 1 ${r1(16 * k)},0 v2.6 z"/></g>`;
const hexO = (x, y, r = 8, cls = "sp-hex") => `<polygon points="${hexPts(x, y, r)}" class="${cls}"/>`;
const hexF = (x, y, r = 8) => `<polygon points="${hexPts(x, y, r)}" class="sp-hexf"/>`;
const sysG = (x, y) => `<rect x="${x - 8}" y="${y - 7}" width="16" height="14" rx="3" class="sp-hex"/><path d="M${x - 4},${y - 2} h8 M${x - 4},${y + 2} h8" class="sp-thin"/>`;
const pend = (x, y) => `<circle cx="${x}" cy="${y}" r="6.5" class="sp-pend"/>`;
const bubble = (x, y, s) => { const w = s.length * 7.55 + 26; return { svg: `<rect x="${x}" y="${y - 12}" width="${r1(w)}" height="24" rx="12" class="sp-bub"/>` + text(x + 13, y + 5, esc(s), "sp-intent"), w }; };
const pillM = (x, y, s, hi = false) => { const w = s.length * 7.8 + 18; return { svg: `<rect x="${r1(x - w / 2)}" y="${y - 10}" width="${r1(w)}" height="20" rx="10" class="${hi ? "sp-port sp-port-hi" : "sp-port"}"/>` + textMid(x, y + 4.5, esc(s), "sp-portt"), w }; };

// ── timeline helpers over kf() ────────────────────────────────────────────
function tl(P, total) {
  const k = kf(P, total);
  let n = 0;
  const id = () => `t${n++}`;
  const wrap = (cls, svg, extra = "") => `<g class="${cls}${extra}">${svg}</g>`;
  return {
    k,
    fade: (svg, t0, d = 600) => wrap(k.track(id(), [[0, "opacity:0"], [t0, "opacity:0"], [t0 + d, "opacity:1"]]), svg),
    rise: (svg, t0, d = 650, dy = 6) => wrap(k.track(id(), [[0, `opacity:0;transform:translateY(${dy}px)`], [t0, `opacity:0;transform:translateY(${dy}px)`], [t0 + d, "opacity:1;transform:none"]]), svg),
    pop: (svg, t0, d = 460) => wrap(k.track(id(), [[0, "opacity:0;transform:scale(.3)"], [t0, "opacity:0;transform:scale(.3)"], [t0 + d * 0.7, "opacity:1;transform:scale(1.1)"], [t0 + d, "opacity:1;transform:none"]]), svg, " sp-pop"),
    // shown from t0 until t1, then gone (base: hidden)
    span: (svg, t0, t1, d = 400) => `<g class="${k.track(id(), [[0, "opacity:0"], [t0, "opacity:0"], [t0 + d, "opacity:1"], [t1, "opacity:1"], [t1 + d, "opacity:0"]])}" style="opacity:0">${svg}</g>`,
    out: (svg, t1, d = 400) => `<g class="${k.track(id(), [[0, "opacity:1"], [t1, "opacity:1"], [t1 + d, "opacity:0"]])}" style="opacity:0">${svg}</g>`,
    draw: (d, cls, t0, dur) => `<path d="${d}" pathLength="1" class="${cls} sp-dash ${k.track(id(), [[0, "stroke-dashoffset:1"], [t0, "stroke-dashoffset:1"], [t0 + dur, "stroke-dashoffset:0"]])}"/>`,
    track: (states) => k.track(id(), states),
  };
}

// ── the dot engine ────────────────────────────────────────────────────────
// model: time spent in each column. kindOf(dot) -> { base, red, die } where
// red = the column a dot turns red at, die = the x where it disappears.
function dotEngine({ P, n, model, U = 2.8, b0, b1, ride, shelfCy, raw, kindOf, seed }) {
  const R = rng(seed);
  const tot = model.reduce((a, b) => a + b, 0), period = tot * U;
  const br = [[0, 0]]; let acc = 0;
  model.forEach((t, i) => { acc += t; br.push([acc / tot, (i + 1) * CW]); });
  const frAt = (x) => { for (let i = 1; i < br.length; i++) if (x <= br[i][1]) { const [f0, x0] = br[i - 1], [f1, x1] = br[i]; return f0 + ((x - x0) / (x1 - x0)) * (f1 - f0); } return 1; };
  const xAt = (fr) => { for (let i = 1; i < br.length; i++) if (fr <= br[i][0]) { const [f0, x0] = br[i - 1], [f1, x1] = br[i]; return x0 + ((fr - f0) / (f1 - f0)) * (x1 - x0); } return W; };
  const pc = (fr) => (Math.max(0, Math.min(1, fr)) * 100).toFixed(3) + "%";
  const css = [], kinds = new Map(), ys = new Map();
  const opAt = (k, x) => (k.die != null && x >= k.die ? 0 : x < EDGE ? x / EDGE : x > W - EDGE ? (W - x) / EDGE : 1);
  const gate = (cls) => `html:not([data-still]) .slide.is-active .${cls}`;
  function kindCls(k) {
    const key = `${k.base}|${k.red}|${k.die}`;
    if (kinds.has(key)) return kinds.get(key);
    const cls = `${P}-dk${kinds.size}`;
    const st = new Map();
    const put = (x, o) => { const f = pc(x >= W ? 1 : frAt(x)); st.set(f, { ...(st.get(f) || {}), ...o }); };
    br.forEach(([, x]) => put(x, { transform: `translateX(${r1(x)}px)` }));
    put(0, { opacity: 0 }); put(EDGE, { opacity: 1 });
    if (k.die != null) { put(k.die - 10, { opacity: 1 }); put(k.die, { opacity: 0 }); put(W, { opacity: 0 }); }
    else { put(W - EDGE, { opacity: 1 }); put(W, { opacity: 0 }); }
    const body = [...st].sort((a, b) => parseFloat(a[0]) - parseFloat(b[0])).map(([p, o]) => `${p}{${Object.entries(o).map(([a, b]) => `${a}:${b}`).join(";")}}`).join("");
    css.push(`@keyframes ${cls}{${body}}${gate(cls)}{animation:${cls} ${period.toFixed(2)}s linear infinite}`);
    kinds.set(key, cls);
    return cls;
  }
  const reds = new Map();
  function redCls(col) {
    const cls = `${P}-r${col}`;
    if (!reds.has(cls)) { const f0 = pc(frAt(col * CW - 0.5)), f1 = pc(frAt(col * CW + 0.5)); css.push(`@keyframes ${cls}{0%{opacity:0}${f0}{opacity:0}${f1}{opacity:1}100%{opacity:1}}${gate(cls)}{animation:${cls} ${period.toFixed(2)}s step-end infinite}`); reds.set(cls, 1); }
    return cls;
  }
  const shiftAt = (x, s) => (x <= RX0 - RAMP / 2 || x >= RX1 + RAMP / 2 ? 0 : x < RX0 + RAMP / 2 ? (s * (x - RX0 + RAMP / 2)) / RAMP : x > RX1 - RAMP / 2 ? (s * (RX1 + RAMP / 2 - x)) / RAMP : s);
  function yCls(s) {
    if (!s) return "";
    const cls = `${P}-y${s < 0 ? "m" : "p"}${Math.abs(s)}`;
    if (!ys.has(cls)) {
      const pts = [[0, 0], [RX0 - RAMP / 2, 0], [RX0 + RAMP / 2, s], [RX1 - RAMP / 2, s], [RX1 + RAMP / 2, 0]];
      css.push(`@keyframes ${cls}{${pts.map(([x, v]) => `${pc(frAt(x))}{transform:translateY(${v}px)}`).join("")}100%{transform:translateY(0px)}}${gate(cls)}{animation:${cls} ${period.toFixed(2)}s cubic-bezier(.45,0,.55,1) infinite}`);
      ys.set(cls, 1);
    }
    return cls;
  }
  let svg = "";
  const list = [];
  for (let i = 0; i < n; i++) {
    const fr = (i + 0.15 + R() * 0.7) / n, x = xAt(fr), y = b0 + R() * (b1 - b0), r = 2.9 + R() * 1.6;
    const u = (y - b0) / (b1 - b0), shelf = u < ride;
    const ty = shelf ? shelfCy + (u / ride - 0.5) * 8 : raw[0] + 5 + ((u - ride) / (1 - ride)) * (raw[1] - raw[0] - 10);
    const s = Math.round((ty - y) / 3) * 3;
    const d = { i, x, y, r, shelf, u, rnd: R() };
    const k = kindOf(d);
    const delay = (-(fr * period)).toFixed(2);
    const yc = yCls(s), kc = kindCls(k);
    const redNow = k.red != null && x >= k.red * CW;
    const inner = `<circle cy="${r1(y)}" r="${r1(r)}" class="${k.base === "ink" ? "sp-dink" : "sp-dblue"}"/>` + (k.red != null ? `<circle cy="${r1(y)}" r="${r1(r)}" class="sp-dred ${redCls(k.red)}" style="opacity:${redNow ? 1 : 0};animation-delay:${delay}s"/>` : "");
    const c = `<g class="${kc}" style="transform:translateX(${r1(x)}px);opacity:${r1(opAt(k, x))};animation-delay:${delay}s">${inner}</g>`;
    const g = yc ? `<g class="${yc}" style="transform:translateY(${r1(shiftAt(x, s))}px);animation-delay:${delay}s">${c}</g>` : c;
    list.push({ ...d, k, svg: g });
    svg += g;
  }
  return { svg, list, css: css.join("\n") };
}

// ── shared card pieces ────────────────────────────────────────────────────
function cardFrame(top, h, lid = 0) {
  const hd = top + lid + HEAD, b0 = hd + ST;
  let s = `<rect x="0" y="${top}" width="${W}" height="${h}" rx="8" class="sp-card"/>` +
    `<line x1="0" y1="${hd}" x2="${W}" y2="${hd}" class="sp-rule"/><line x1="0" y1="${b0}" x2="${W}" y2="${b0}" class="sp-rule2"/>`;
  for (let i = 1; i < 6; i++) s += `<line x1="${r1(i * CW)}" y1="${top + lid + 4}" x2="${r1(i * CW)}" y2="${top + h - 4}" class="sp-div"/>`;
  return { svg: s, hd, b0, cb: top + h };
}
const header = (i, top, name, cls = "") => textMid(cx(i), top + 20, esc(name.toUpperCase()), `sp-hd${cls ? " " + cls : ""}`);
const role = (i, hd, s, cls = "") => textMid(cx(i), hd + 37, esc(s), `sp-role${cls ? " " + cls : ""}`);
const gloss = (i, hd, lines, cls = "", y0 = 53) => lines.map((l, j) => textMid(cx(i), hd + y0 + j * 15, esc(l), `sp-gloss${cls ? " " + cls : ""}`)).join("");
function lanes(b0, cb, { blocks = 3, filled = 3, labelT = "trusted", labelR = "raw", hidden = [] } = {}) {
  const sy0 = b0 + 9, sy1 = b0 + 31, ry0 = b0 + 38, ry1 = cb - 7;
  let shelf = text(RX0 + 10, (sy0 + sy1) / 2 + 4.5, labelT, "sp-lane sp-acc");
  for (let i = 0; i < blocks; i++) if (!hidden.includes(i)) shelf += `<rect x="${r1(RX0 + 70 + i * 28)}" y="${sy0}" width="24" height="${sy1 - sy0}" rx="4" class="${i < filled ? "sp-blk" : "sp-blk-e"}"/>`;
  let rawS = text(RX0 + 10, ry1 - 8, labelR, "sp-lane");
  [[54, 2, 28, 8], [98, 1, 24, 8], [138, 3, 26, 8], [58, 22, 26, 10], [94, 34, 22, 8], [124, 23, 28, 9], [158, 33, 20, 8]].forEach(([x, y, w, h]) => {
    rawS += `<rect x="${r1(RX0 + x * 0.95)}" y="${r1(ry0 + y)}" width="${w}" height="${h}" rx="2" class="sp-scrap"/>`;
  });
  return { shelf, raw: rawS, shelfCy: (sy0 + sy1) / 2, rawY: [ry0, ry1], sy0, sy1 };
}
const loopPath = (y, top, x0 = 22, x1 = W - 40, r = 14) =>
  `M${x1},${top} V${y - r} Q${x1},${y} ${x1 - r},${y} H${x0 + r} Q${x0},${y} ${x0},${y - r} V${top + 6}`;
const loopHead = (x0, top) => `<path d="M${x0 - 5},${top + 13} L${x0},${top + 5} L${x0 + 5},${top + 13}" class="sp-loophead"/>`;

// ══ ACT 1 · THEN ═══════════════════════════════════════════════════════════
export function then(cfg) {
  const { P, intent, asker, unit, steps, loopLabel, final, tile = "doc", seed = 20261014 } = cfg;
  const T = { card: 100, who: 300, ask: 700, hand: 1500, col0: 2300, step: 1350, ruler: 10400, loop: 11200, l1: 12800, out: 15000, tile: 15400, readers: 15900, final: 17200 };
  const END = 18200;
  const t = tl(P, END);
  const top = 44, F = cardFrame(top, HEAD + ST + BAND), { hd, b0, cb } = F;
  const LOOP = cb + 26;
  const L = lanes(b0, cb, { blocks: 3, filled: 3 });

  // input row: a person, their question, who asked, and how long it takes
  const B = bubble(30, 13, intent);
  let input = t.pop(who(10, 15, 1.05), T.who) + t.rise(B.svg, T.ask) +
    t.fade(text(30 + B.w + 12, 18, esc(asker), "sp-note"), T.ask + 300) +
    t.fade(`<line x1="${r1(30 + B.w + 24 + asker.length * 7.4)}" y1="13" x2="${W - 46}" y2="13" class="sp-rulerl"/>` + textEnd(W, 18, unit, "sp-note sp-it"), T.ruler, 900) +
    t.draw(`M10,28 C10,${top - 6} ${cx(0) - 30},${top - 10} ${cx(0) - 24},${top + 2}`, "sp-hand", T.hand, 700);

  // columns: a header, the people, their role and gloss
  let cols = "";
  steps.forEach((s, i) => {
    const t0 = T.col0 + i * T.step, n = s.people || 1;
    let ppl = "";
    for (let j = 0; j < n; j++) ppl += who(cx(i) + (j - (n - 1) / 2) * 18, hd + 16, 0.9);
    cols += t.fade(header(i, top, s.name), t0) + t.pop(ppl, t0 + 200) + t.rise(role(i, hd, s.role) + gloss(i, hd, s.gloss), t0 + 420);
  });
  // RESOLVE: a narrow, hand-built shelf; one person sets one more block
  const blk = `<rect x="${r1(RX0 + 70 + 2 * 28)}" y="${L.sy0}" width="24" height="${L.sy1 - L.sy0}" rx="4" class="sp-blk"/>`;
  const tb = T.col0 + 2 * T.step + 1300;
  const blkCls = t.track([[0, "opacity:0;transform:translate(14px,-3px)"], [tb, "opacity:0;transform:translate(14px,-3px)"], [tb + 500, "opacity:1;transform:translate(14px,-3px)"], [tb + 2000, "opacity:1;transform:none"]]);
  const lanesSvg = t.fade(lanes(b0, cb, { blocks: 3, filled: 3, hidden: [2] }).shelf, T.col0 + 2 * T.step + 450) + `<g class="${blkCls}">${blk}</g>` +
    t.fade(L.raw, T.col0 + 2 * T.step + 900) + t.pop(who(RX0 + 70 + 3 * 28 + 16, L.shelfCy + 4, 0.8), T.col0 + 2 * T.step + 700);

  // dots: people on every step, slow and even; a curtain opens column by column
  const D = dotEngine({ P, n: 150, model: [2, 2, 2, 2, 2, 2], b0: b0 + 12, b1: cb - 11, ride: 0.24, shelfCy: L.shelfCy, raw: L.rawY, kindOf: () => ({ base: "ink" }), seed });
  const cur = [[0, "transform:translateX(0px)"]];
  steps.forEach((_, i) => { const t0 = T.col0 + i * T.step; cur.push([t0 + 380, `transform:translateX(${r1(i * CW + 20)}px)`], [t0 + 1250, `transform:translateX(${r1((i + 1) * CW + 20)}px)`]); });
  const curCls = t.track(cur);
  const dots = `<clipPath id="${P}-cur"><rect class="${curCls}" x="${-W - 20}" y="${b0}" width="${W + 20}" height="${BAND}" style="transform:translateX(${W + 20}px)"/></clipPath><g clip-path="url(#${P}-cur)">${D.svg}</g>`;

  // the loop under the card: the team remembers; the same line ships the output
  const lx0 = 22, lx1 = W - 160;
  const loop = t.draw(loopPath(LOOP, cb, lx0, lx1), "sp-loop", T.loop, 1800) + t.fade(loopHead(lx0, cb), T.loop + 1700, 300) +
    t.rise(`<rect x="${r1((lx0 + lx1) / 2 - loopLabel.length * 4 - 12)}" y="${LOOP - 10}" width="${loopLabel.length * 8 + 24}" height="20" class="sp-knock"/>` + textMid((lx0 + lx1) / 2, LOOP + 4.5, esc(loopLabel), "sp-loopl"), T.l1, 800, 5);
  const TX = W - 118, TY = LOOP + 4;
  const tileSvg = tile === "chart"
    ? `<rect x="${TX}" y="${TY}" width="116" height="52" rx="6" class="sp-tile"/>` + [14, 22, 18, 30, 26, 36].map((h, i) => `<rect x="${TX + 14 + i * 15}" y="${TY + 44 - h}" width="10" height="${h}" rx="2" class="sp-bar"/>`).join("") + `<path d="M${TX + 12},${TY + 18} l20,-6 l16,4 l18,-9 l20,3 l18,-8" class="sp-thin"/>`
    : `<rect x="${TX}" y="${TY}" width="116" height="52" rx="6" class="sp-tile"/>` + [10, 18, 26, 34, 42].map((y, i) => `<line x1="${TX + 14}" y1="${TY + y}" x2="${TX + (i === 0 ? 70 : 102)}" y2="${TY + y}" class="${i === 0 ? "sp-thin sp-thick" : "sp-thin"}"/>`).join("");
  let readers = ""; for (let i = 0; i < 5; i++) readers += who(TX - 26 - i * 18, TY + 32, 0.72);
  const out = t.draw(`M${lx1},${cb} V${LOOP - 14} Q${lx1},${LOOP} ${lx1 + 14},${LOOP} H${TX}`, "sp-loop", T.out, 500) + t.pop(tileSvg, T.tile) + t.fade(readers, T.readers);
  const fin = t.rise(textMid((lx0 + lx1) / 2, LOOP + 44, esc(final), "sp-final"), T.final, 900);

  const svg = t.fade(F.svg, T.card, 700) + input + cols + lanesSvg + dots + loop + out + fin;
  return { svg, css: t.k.css() + "\n" + D.css, H: LOOP + 58 };
}

// ══ ACT 2 · NOW ════════════════════════════════════════════════════════════
export function now(cfg) {
  const { P, intent, steps, verdicts, claim, verdict, restart, seed = 20261015 } = cfg;
  const T = { who: 300, ask: 600, rail: 1000, ride0: 1900, rstep: 650, loop1: 6000, claim: 6600, loupe: 8200, lstep: 1250, loop2: 16000, strike: 16300, verdict: 17200 };
  const END = 18400;
  const t = tl(P, END);
  const RAIL = 42, top = 56, F = cardFrame(top, HEAD + ST + BAND), { hd, b0, cb } = F;
  const LOOP = cb + 26;
  const L = lanes(b0, cb, { blocks: 4, filled: 0 });
  const reveal = (i) => T.loupe + i * T.lstep + 500;

  const B = bubble(52, 13, intent);
  let input = t.pop(who(10, 15, 1.05) + hexO(33, 13, 8.5), T.who) + t.rise(B.svg, T.ask);
  // the rail: one agent, every step
  let rail = `M33,22 V${RAIL - 6} Q33,${RAIL} 39,${RAIL} H${cx(4)}`;
  let ticks = "";
  for (let i = 0; i < 5; i++) ticks += `<line x1="${cx(i)}" y1="${RAIL}" x2="${cx(i)}" y2="${top}" class="sp-rail"/><circle cx="${cx(i)}" cy="${RAIL}" r="3" class="sp-tick"/>`;
  ticks += `<path d="M${cx(4)},${RAIL} H${cx(5)}" class="sp-rail sp-raild"/><circle cx="${cx(5)}" cy="${RAIL}" r="3.4" class="sp-tick-e"/>`;
  const railSvg = t.draw(rail, "sp-rail", T.rail, 700) + t.fade(ticks + `<rect x="${cx(1) + 18}" y="${RAIL - 10}" width="158" height="20" class="sp-knock"/>` + textMid(cx(1) + 97, RAIL + 4.5, "one agent, every step", "sp-railt"), T.rail + 500);
  const rideStates = [[0, `opacity:0;transform:translateX(${cx(0)}px)`], [T.ride0 - 200, `opacity:0;transform:translateX(${cx(0)}px)`], [T.ride0, `opacity:1;transform:translateX(${cx(0)}px)`]];
  for (let i = 1; i < 6; i++) rideStates.push([T.ride0 + i * T.rstep * 1.25, `opacity:1;transform:translateX(${cx(i)}px)`]);
  rideStates.push([T.loop1 + 400, `opacity:1;transform:translateX(${cx(5)}px)`], [T.loop1 + 800, `opacity:0;transform:translateX(${cx(5)}px)`]);
  const rider = `<g class="${t.track(rideStates)}" style="opacity:0">${hexF(0, RAIL, 8)}</g>`;

  // columns: the header, then two layers. "Looks done" (base hidden) shows
  // during beat 1; the truth replaces it column by column under the loupe.
  let cols = "", tint = "";
  steps.forEach((s, i) => {
    const v = verdicts[i], t0 = T.ride0 + i * T.rstep * 1.25;
    const hcls = v.hd || "";
    cols += t.fade(header(i, top, s.name, hcls), T.rail + 200 + i * 80);
    cols += t.span(ok(cx(i), hd + 15, 7) + gloss(i, hd, s.gloss, "", 40), t0, reveal(i) - 200);
    const glyph = v.ok === true ? ok(cx(i), hd + 15, 7) : v.ok === false ? no(cx(i), hd + 15, 7) : pend(cx(i), hd + 15);
    const rc = v.ok === false ? "sp-red" : v.ok === null ? "sp-mute" : v.acc ? "sp-acc" : "";
    cols += t.fade(glyph + role(i, hd, v.label, rc) + (v.sub ? gloss(i, hd, [v.sub], v.subRed ? "sp-red2" : "") : ""), reveal(i));
    if (v.arrow) cols += t.fade(`<path d="M${r1((i + 1) * CW - 5)},${hd + 28} l4,4 l-4,4" class="sp-chev"/>`, reveal(i) + 300);
    if (v.acc) tint += t.fade(`<rect x="${r1(i * CW + 0.5)}" y="${hd + 0.5}" width="${r1(CW - 1)}" height="${ST + BAND - 1}" class="sp-tintc"/>`, reveal(i));
    if (v.ok === null && v.gray) tint += t.fade(`<rect x="${r1(i * CW + 0.5)}" y="${top + 0.5}" width="${r1(CW - 1)}" height="${HEAD + ST + BAND - 1}" rx="0" class="sp-grayc"/>`, reveal(i));
  });

  // dots: a "looks done" layer (all blue) and a truth layer, split by a wipe
  // that follows the loupe. Base: the wipe is complete, only the truth shows.
  const common = { model: [0.55, 0.6, 0.6, 0.5, 0.4, 0.4], U: 2.6, b0: b0 + 12, b1: cb - 11, ride: 0.12, shelfCy: L.shelfCy, raw: L.rawY };
  const A = dotEngine({ ...common, P: `${P}a`, n: 70, seed, kindOf: () => ({ base: "blue" }) });
  const Tr = dotEngine({ ...common, P: `${P}b`, n: 70, seed, kindOf: (d) => (d.rnd < 0.35 ? { base: "blue", red: 1, die: 5 * CW } : { base: "blue", red: d.shelf ? 4 : 2, die: 5 * CW }) });
  const edge = [[0, "transform:translateX(0px)"], [T.loupe, "transform:translateX(0px)"]];
  for (let i = 0; i < 6; i++) edge.push([reveal(i) - 300, `transform:translateX(${r1(i * CW + CW * 0.15)}px)`], [reveal(i) + 500, `transform:translateX(${r1((i + 1) * CW)}px)`]);
  const ec = t.track(edge);
  const dots = `<clipPath id="${P}-wl"><rect class="${ec}" x="${-W}" y="${b0}" width="${W}" height="${BAND}" style="transform:translateX(${W}px)"/></clipPath>` +
    `<clipPath id="${P}-wr"><rect class="${ec}" x="0" y="${b0}" width="${W}" height="${BAND}" style="transform:translateX(${W}px)"/></clipPath>` +
    t.fade(`<g clip-path="url(#${P}-wr)">${A.svg}</g><g clip-path="url(#${P}-wl)">${Tr.svg}</g>`, T.ride0 - 300, 700);
  const lanesSvg = t.fade(L.shelf + L.raw, T.rail + 600);

  // the loupe walks the strip
  const lp = [[0, "opacity:0;transform:translateX(0px)"], [T.loupe - 300, "opacity:0;transform:translateX(0px)"], [T.loupe, "opacity:1;transform:translateX(0px)"]];
  for (let i = 1; i < 6; i++) lp.push([T.loupe + i * T.lstep - 350, `opacity:1;transform:translateX(${r1((i - 1) * CW)}px)`], [T.loupe + i * T.lstep, `opacity:1;transform:translateX(${r1(i * CW)}px)`]);
  lp.push([T.loupe + 6 * T.lstep - 300, `opacity:1;transform:translateX(${r1(5 * CW)}px)`], [T.loupe + 6 * T.lstep, `opacity:0;transform:translateX(${r1(5 * CW)}px)`]);
  const loupe = `<g class="${t.track(lp)}" style="opacity:0"><rect x="-4" y="${top - 6}" width="${r1(CW + 8)}" height="${HEAD + ST + BAND + 12}" rx="10" class="sp-loupe"/></g>`;

  // loops: beat 1 closes a solid loop; the truth is a dashed one that restarts
  const lx0 = 22, lx1 = W - 40;
  const loop1 = t.span(`<path d="${loopPath(LOOP, cb, lx0, lx1)}" class="sp-loop"/>` + loopHead(lx0, cb), T.loop1, T.loop2, 500);
  const loop2 = t.fade(`<path d="${loopPath(LOOP, cb, lx0, lx1)}" class="sp-loopd"/>` + `<rect x="${W / 2 - restart.length * 4 - 14}" y="${LOOP - 10}" width="${restart.length * 8 + 28}" height="20" class="sp-knock"/>` + textMid(W / 2, LOOP + 4.5, esc(restart), "sp-loopl sp-mute"), T.loop2, 600);
  const cw = claim.length * 9.4;
  const claimSvg = t.out(t.fade(textMid(W / 2, LOOP + 40, esc(claim), "sp-final") + t.draw(`M${r1(W / 2 - cw / 2)},${LOOP + 34} H${r1(W / 2 + cw / 2)}`, "sp-strike", T.strike, 500), T.claim, 700), T.verdict - 200, 400);
  const fin = t.rise(textMid(W / 2, LOOP + 40, esc(verdict), "sp-final"), T.verdict, 800);

  const svg = F.svg + tint + input + railSvg + cols + lanesSvg + dots + loupe + rider + loop1 + loop2 + claimSvg + fin;
  return { svg, css: t.k.css() + "\n" + A.css + "\n" + Tr.css, H: LOOP + 54 };
}

// ══ ACT 3 · NEXT ═══════════════════════════════════════════════════════════
export function next(cfg) {
  const { P, intent, lid, ports, clients, steps, touch, ind, final, seed = 20261016 } = cfg;
  const T = { lid: 300, port0: 600, cl: 1500, col0: 2500, cstep: 260, dots: 3500, own: 3900, touch: 4400, ind: 4800, loop: 5200, pass0: 7600, pstep: 4500, final: 21300 };
  const END = 22400;
  const t = tl(P, END);
  const LID = 28, top = 44, F = cardFrame(top, LID + HEAD + ST + BAND, LID), { hd, b0, cb } = F;
  const htop = top + LID, LOOP = cb + 30, IND = LOOP + 30;
  const L = lanes(b0, cb, { blocks: 4, filled: 4, hidden: [3] });
  const pass = (p) => T.pass0 + p * T.pstep;

  // the lid: the capability's interface, with named ports on its top edge
  const P0 = 300, P1 = W - 24;
  const pw = ports.map((p) => p.length * 7.8 + 18), gap = (P1 - P0 - pw.reduce((a, b) => a + b, 0)) / (ports.length - 1);
  let px = P0; const portX = pw.map((w) => { const c = px + w / 2; px += w + gap; return r1(c); });
  let lidSvg = `<rect x="0.75" y="${top + 0.75}" width="${W - 1.5}" height="${LID}" rx="8" class="sp-lid"/>` + text(16, top + 20, esc(lid), "sp-lidt");
  let portSvg = ports.map((p, i) => t.pop(pillM(portX[i], top, p, i === ports.length - 1).svg, T.port0 + i * 120)).join("");

  // clients: the asker's own agent, and other agents and systems
  const B = bubble(52, 13, intent);
  let cl = t.pop(who(10, 15, 1.05) + hexO(33, 13, 8.5), T.cl) + t.rise(B.svg, T.cl + 200);
  let wires = `<path d="M33,22 C33,${top - 18} ${portX[0]},${top - 26} ${portX[0]},${top - 10}" class="sp-wire"/>`;
  clients.forEach((c, i) => {
    const w = c.name.length * 8.1 + 44, x = c.x;
    cl += t.pop(`<rect x="${r1(x - w / 2)}" y="1" width="${r1(w)}" height="24" rx="7" class="sp-client"/>` + (c.glyph === "sys" ? sysG(x - w / 2 + 16, 13) : hexO(x - w / 2 + 16, 13, 7.5)) + text(x - w / 2 + 30, 18, esc(c.name), "sp-clientt"), T.cl + 400 + i * 200);
    c.ports.forEach((pi) => { wires += `<path d="M${x},25 C${x},${top - 22} ${portX[pi]},${top - 26} ${portX[pi]},${top - 10}" class="sp-wire"/>`; });
  });
  const wireSvg = t.fade(wires, T.cl + 700, 700);

  // touch points: how many people still touch a request
  const TX = W - 2;
  const cw = 7.3, nw = 9;
  const segs = [[touch.passes[0], touch.n[0], T.touch, ""], [`› ${touch.passes[1]}`, touch.n[1], pass(0) + 2400, ""], [`› ${touch.passes[2]}`, touch.n[2], pass(1) + 2400, " sp-ink"]];
  const totalW = segs.reduce((a, [w]) => a + w.length * cw + 5 + nw + 10, -10);
  let tx = TX - totalW, touchSvg = t.fade(text(TX - totalW, -16, esc(touch.label), "sp-note"), T.touch);
  segs.forEach(([w, n, t0, c]) => { touchSvg += t.fade(text(tx, 0, esc(w), "sp-note" + c) + text(tx + w.length * cw + 5, 0, String(n), "sp-note sp-b" + c), t0); tx += w.length * cw + 5 + nw + 10; });

  // columns: a station of agents in each
  let cols = "";
  steps.forEach((s, i) => {
    const t0 = T.col0 + i * T.cstep;
    let hx = ""; for (let j = 0; j < s.hex; j++) hx += hexO(cx(i) + (j - (s.hex - 1) / 2) * 19, hd + 15, 8);
    cols += t.fade(header(i, htop, s.name, "sp-acc"), t0) + t.pop(hx, t0 + 150) + t.rise(role(i, hd, s.role) + gloss(i, hd, s.gloss), t0 + 300);
  });
  const blk4 = `<rect x="${r1(RX0 + 70 + 3 * 28)}" y="${L.sy0}" width="24" height="${L.sy1 - L.sy0}" rx="4" class="sp-blk"/>`;
  const lanesSvg = t.fade(L.shelf + L.raw, T.col0 + 2 * T.cstep + 400) + t.pop(blk4, pass(0) + 1500);

  // the gate at EVALUATE, and what it caught
  const XG = 4 * CW + CW * 0.62;
  const gateSvg = t.fade(`<line x1="${r1(XG)}" y1="${b0 + 6}" x2="${r1(XG)}" y2="${cb - 4}" class="sp-gate"/>`, T.dots + 200) +
    t.fade(`<line x1="${r1(XG)}" y1="${cb}" x2="${r1(XG)}" y2="${LOOP - 10}" class="sp-caughtl"/>` + textEnd(XG - 6, LOOP - 12, "caught", "sp-note sp-red"), pass(0) + 900);

  // dots: mostly blue; red ones come from the raw lane and stop at the gate.
  // Each pass fades one group of red ones out: fewer mistakes with use.
  const D = dotEngine({ P, n: 120, model: [0.8, 0.8, 0.9, 0.7, 0.8, 0.8], U: 2.4, b0: b0 + 12, b1: cb - 11, ride: 0.62, shelfCy: L.shelfCy, raw: L.rawY, seed,
    kindOf: (d) => (!d.shelf && d.rnd < 0.55 ? { base: "blue", red: 2, die: XG, g: Math.floor(d.rnd / 0.55 * 3) } : { base: "blue" }) });
  const groups = [[], [], [], []];
  D.list.forEach((d) => groups[d.k.g != null ? d.k.g : 3].push(d.svg));
  const dotSvg = t.fade(groups[3].join("") + [0, 1].map((g) => t.out(groups[g].join(""), pass(g) + 2600, 600)).join("") + groups[2].join(""), T.dots, 800);

  // owners: seated in the flow on day one; they step down onto the loop
  let owners = "";
  steps.forEach((s, i) => {
    if (!s.owner) return;
    const o = s.owner, sx = cx(i) + o.seat, sy = b0 + BAND / 2 + 6, lx = cx(i) + o.loop;
    const tp = pass(o.pass) + 2200;
    const cls = t.track([[0, `opacity:0;transform:translate(${r1(sx - lx)}px,${r1(sy - LOOP)}px)`], [T.own + i * 80, `opacity:0;transform:translate(${r1(sx - lx)}px,${r1(sy - LOOP)}px)`], [T.own + i * 80 + 400, `opacity:1;transform:translate(${r1(sx - lx)}px,${r1(sy - LOOP)}px)`], [tp, `opacity:1;transform:translate(${r1(sx - lx)}px,${r1(sy - LOOP)}px)`], [tp + 900, "opacity:1;transform:none"]]);
    owners += `<g class="${cls}"><circle cx="${lx}" cy="${LOOP}" r="10" class="sp-ownb"/>${who(lx, LOOP + 3, 0.62)}</g>`;
    if (o.exc) owners += t.fade(text(lx + 16, LOOP + 4.5, "exceptions", "sp-loopl"), tp + 900);
  });

  // the loop: from the feedback port, round the right side, under the card
  const lx0 = 22, lxr = W + 14;
  const fbx = portX[ports.length - 1];
  const loopD = `M${r1(fbx + pw[ports.length - 1] / 2)},${top} H${lxr - 12} Q${lxr},${top} ${lxr},${top + 12} V${LOOP - 14} Q${lxr},${LOOP} ${lxr - 14},${LOOP} H${lx0 + 14} Q${lx0},${LOOP} ${lx0},${LOOP - 14} V${cb + 4}`;
  const loopSvg = t.draw(loopD, "sp-loop", T.loop, 1500) + t.fade(loopHead(lx0, cb), T.loop + 1400, 300) +
    t.fade(`<rect x="${W / 2 - 50}" y="${LOOP - 10}" width="100" height="20" class="sp-knock"/>` + textMid(W / 2, LOOP + 4.5, "on the loop", "sp-loopl"), T.loop + 1000);
  // a feedback token per pass rides the loop
  let tokens = "";
  for (let p = 0; p < 3; p++) {
    const t0 = pass(p);
    tokens += `<circle r="5" class="sp-token ${t.track([[0, "opacity:0;offset-distance:0%"], [t0, "opacity:0;offset-distance:0%"], [t0 + 150, "opacity:1;offset-distance:2%"], [t0 + 2300, "opacity:1;offset-distance:100%"], [t0 + 2500, "opacity:0;offset-distance:100%"]])}" style="offset-path:path('${loopD}');opacity:0"/>`;
  }

  // the improvement row: one indicator per thing the loop improves
  const tick = (vals, x, y, cls, t0s) => vals.map((v, j) => {
    const last = j === vals.length - 1;
    const st = j === 0 ? [[0, "opacity:0"], [T.ind, "opacity:0"], [T.ind + 400, "opacity:1"], [t0s[0], "opacity:1"], [t0s[0] + 200, "opacity:0"]]
      : last ? [[0, "opacity:0"], [t0s[j - 1], "opacity:0"], [t0s[j - 1] + 200, "opacity:1"]]
      : [[0, "opacity:0"], [t0s[j - 1], "opacity:0"], [t0s[j - 1] + 200, "opacity:1"], [t0s[j], "opacity:1"], [t0s[j] + 200, "opacity:0"]];
    return `<text x="${x}" y="${y}" class="${cls} ${t.track(st)}"${last ? "" : ' style="opacity:0"'}>${esc(String(v))}</text>`;
  }).join("");
  const iy = IND + 4;
  const docI = (x) => `<path d="M${x},${IND - 9} h9 l5,5 v13 h-14 z" class="sp-ind"/><path d="M${x + 3},${IND - 1} h8 M${x + 3},${IND + 3} h8" class="sp-thin"/>`;
  const barI = (x) => Array.from({ length: 9 }, (_, j) => `<rect x="${x + j * 4.4}" y="${IND - 8}" width="2.6" height="15" class="sp-barI"/>`).join("");
  const stackI = (x) => [0, 1, 2].map((j) => `<rect x="${x + j * 4}" y="${IND - 8 - j * 2}" width="20" height="13" rx="2" class="sp-ind"/>`).join("");
  const passT = (dx) => [0, 1, 2].map((p) => pass(p) + dx);
  const indSvg = t.fade(docI(ind.skills - 70) + text(ind.skills - 50, iy, "skills", "sp-indt") + `<path d="M${ind.skills + 26},${IND + 5} l8,-4 l8,2 l8,-7 l8,-3" class="sp-spark"/>` +
      barI(ind.trusted - 64) + text(ind.trusted - 16, iy, "trusted", "sp-indt") + stackI(ind.evals - 76) + text(ind.evals - 46, iy, "eval cases", "sp-indt"), T.ind) +
    tick(["v1", "v2", "v3", "v4"], ind.skills - 6, iy, "sp-indv", passT(1900)) +
    tick([5, 6, 7, 8], ind.trusted + 48, iy, "sp-indv", passT(1500)) +
    tick([3, 4, 5, 6], ind.evals + 32, iy, "sp-indv", passT(900));
  const fin = t.rise(textMid(W / 2, IND + 38, esc(final), "sp-final"), T.final, 900);

  const svg = t.fade(F.svg + lidSvg, T.lid, 600) + portSvg + cl + wireSvg + touchSvg + cols + lanesSvg + gateSvg + dotSvg + loopSvg + tokens + owners + indSvg + fin;
  return { svg, css: t.k.css() + "\n" + D.css, H: IND + 52, top: -30 };
}

export const stripCss = `
.sp-card{fill:var(--card);stroke:var(--rule);stroke-width:1.25}
.sp-rule{stroke:var(--rule);stroke-width:1}
.sp-rule2{stroke:var(--rule-soft);stroke-width:1}
.sp-div{stroke:var(--rule);stroke-width:1;stroke-dasharray:3 4}
.fig .sp-hd{font:700 13.5px var(--sans);letter-spacing:.1em;fill:var(--ink-mute)}
.fig .sp-role{font:700 15px var(--sans);fill:var(--ink)}
.fig .sp-gloss{font:400 13px var(--sans);fill:var(--ink-mute)}
.fig .sp-acc{fill:var(--accent)}
.fig .sp-red{fill:var(--no)}
.fig .sp-red2{fill:var(--no)}
.fig .sp-mute{fill:var(--muted)}
.fig .sp-ink{fill:var(--ink)}
.fig .sp-b{font-weight:700}
.fig .sp-it{font-style:italic}
.fig .sp-note{font:400 13.5px var(--sans);fill:var(--ink-mute)}
.fig .sp-intent{font:600 14.5px var(--sans);fill:var(--ink)}
.fig .sp-lane{font:500 12.5px var(--mono);fill:var(--ink-mute)}
.fig .sp-loopl{font:600 13.5px var(--sans);fill:var(--ink)}
.fig .sp-final{font:italic 400 21px var(--serif);fill:var(--ink)}
.fig .sp-railt{font:italic 600 14px var(--sans);fill:var(--accent)}
.fig .sp-portt{font:500 12.5px var(--mono);fill:var(--accent)}
.fig .sp-lidt{font:700 16px var(--sans);fill:var(--accent)}
.fig .sp-clientt{font:700 14px var(--sans);fill:var(--ink)}
.fig .sp-indt{font:600 13.5px var(--sans);fill:var(--ink)}
.fig .sp-indv{font:700 13.5px var(--mono);fill:var(--accent)}
.sp-who{fill:var(--ink)}
.sp-hex{fill:var(--card);stroke:var(--accent);stroke-width:1.5;stroke-linejoin:round}
.sp-hexf{fill:var(--accent);stroke:var(--accent);stroke-width:1.5;stroke-linejoin:round}
.sp-thin{fill:none;stroke:var(--accent-70);stroke-width:1.2;stroke-linecap:round}
.sp-thick{stroke-width:2.2;stroke:var(--accent)}
.sp-pend{fill:none;stroke:var(--muted);stroke-width:1.3;stroke-dasharray:2 2.6}
.sp-bub{fill:var(--card);stroke:var(--rule);stroke-width:1.25}
.sp-rulerl{stroke:var(--rule);stroke-width:1.25}
.sp-hand{fill:none;stroke:var(--accent-70);stroke-width:1.4;stroke-linecap:round}
.sp-dash{stroke-dasharray:1 1;stroke-dashoffset:0}
.sp-blk{fill:color-mix(in srgb,var(--accent) 14%,var(--card));stroke:var(--accent);stroke-width:1.25}
.sp-blk-e{fill:none;stroke:var(--accent-45);stroke-width:1.2}
.sp-scrap{fill:none;stroke:var(--muted);stroke-width:1;stroke-dasharray:2.5 2.5}
.sp-knock{fill:var(--paper)}
.sp-loop{fill:none;stroke:var(--accent);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.sp-loopd{fill:none;stroke:var(--muted);stroke-width:1.3;stroke-dasharray:4 4}
.sp-loophead{fill:none;stroke:var(--accent);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.sp-tile{fill:var(--card);stroke:var(--accent-70);stroke-width:1.25}
.sp-bar{fill:color-mix(in srgb,var(--accent) 60%,var(--card))}
.sp-rail{fill:none;stroke:var(--accent-70);stroke-width:1.3}
.sp-raild{stroke-dasharray:3 4;stroke:var(--muted)}
.sp-tick{fill:var(--accent)}
.sp-tick-e{fill:var(--paper);stroke:var(--muted);stroke-width:1.2;stroke-dasharray:2 2}
.sp-chev{fill:none;stroke:var(--no);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.sp-tintc{fill:color-mix(in srgb,var(--accent) 6%,var(--card))}
.sp-grayc{fill:color-mix(in srgb,var(--ink-mute) 10%,var(--card))}
.sp-loupe{fill:none;stroke:var(--accent);stroke-width:1.6;filter:drop-shadow(0 6px 14px rgba(20,33,61,.16))}
.sp-strike{fill:none;stroke:var(--no);stroke-width:1.6}
.sp-lid{fill:var(--tint);stroke:var(--accent-70);stroke-width:1.25}
.sp-port{fill:var(--card);stroke:var(--accent);stroke-width:1.25}
.sp-port-hi{fill:color-mix(in srgb,var(--accent) 12%,var(--card))}
.sp-client{fill:var(--card);stroke:var(--accent);stroke-width:1.5}
.sp-wire{fill:none;stroke:var(--accent-45);stroke-width:1.2}
.sp-gate{stroke:var(--ink-mute);stroke-width:2}
.sp-caughtl{stroke:var(--no);stroke-width:1.2;stroke-dasharray:2 3}
.sp-ownb{fill:var(--card);stroke:var(--ink-mute);stroke-width:1.2}
.sp-token{fill:var(--accent)}
.sp-ind{fill:var(--card);stroke:var(--accent);stroke-width:1.2}
.sp-barI{fill:var(--accent)}
.sp-spark{fill:none;stroke:var(--accent);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.sp-pop{transform-box:fill-box;transform-origin:center}
.sp-dink{fill:color-mix(in srgb,var(--ink-soft) 64%,var(--card))}
.sp-dblue{fill:color-mix(in srgb,var(--accent) 84%,var(--card))}
.sp-dred{fill:var(--no)}
`;

// One figure module per act and domain wraps this in a <figure>.
export function figure({ P, label, act, H, top = 0 }) {
  return `<figure class="fig ${P}" role="img" aria-label="${esc(label)}"><svg viewBox="-8 ${top - 6} ${W + 30} ${H - top + 12}" xmlns="http://www.w3.org/2000/svg">${act}</svg></figure>`;
}
