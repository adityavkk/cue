// kit.mjs: geometry and motion helpers for the SVG figure generators.
// Everything returns markup strings. Styling comes only from classes in
// assets/dg.css, which read the tokens, so every figure flips with the theme.
//
// Motion vocabulary (see dg.css):
//   a-fade a-rise a-pop a-draw a-grow   element animations, delay --d, duration --t
//   <g class="s0">                      plays once when the slide becomes active
//   <g class="fragment fN"/> + <g class="st sN">   click N reveals step N
//   kf()                                 compiles a timed track into @keyframes

export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const r1 = (n) => Math.round(n * 10) / 10;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ── text ──────────────────────────────────────────────────────────────────
// Rough advance widths, for sizing pills and boxes from their labels.
export const monoW = (s, px = 13) => String(s).length * px * 0.6;
export const sansW = (s, px = 15) => String(s).length * px * 0.53;

export const text = (x, y, s, cls = "t-gloss", extra = "") =>
  `<text x="${r1(x)}" y="${r1(y)}" class="${cls}"${extra}>${s}</text>`;
export const textEnd = (x, y, s, cls = "t-gloss") => text(x, y, s, `${cls} end`);
export const textMid = (x, y, s, cls = "t-gloss") => text(x, y, s, `${cls} mid`);

// ── motion wrappers ───────────────────────────────────────────────────────
const sty = (d, t) => `style="--d:${r1(d * 100) / 100}s${t != null ? `;--t:${r1(t * 100) / 100}s` : ""}"`;
export const anim = (kind, svg, d = 0, t) => `<g class="a-${kind}" ${sty(d, t)}>${svg}</g>`;
export const fade = (svg, d, t) => anim("fade", svg, d, t);
export const rise = (svg, d, t) => anim("rise", svg, d, t);
export const pop = (svg, d, t) => anim("pop", svg, d, t);

// Click steps: one empty marker per click, placed before the step groups.
export const markers = (n) => Array.from({ length: n }, (_, i) => `<g class="fragment f${i + 1}"></g>`).join("");
export const step = (n, svg, extra = "") => `<g class="st s${n}${extra ? " " + extra : ""}">${svg}</g>`;
export const entry = (svg) => `<g class="s0">${svg}</g>`;

// ── paths ─────────────────────────────────────────────────────────────────
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const polyLen = (pts) => pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0);

// Orthogonal route with rounded corners. Returns { d, len, end, dir }.
export function route(pts, r = 10) {
  let d = `M${r1(pts[0][0])},${r1(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [p0, p1, p2] = [pts[i - 1], pts[i], pts[i + 1]];
    const k = Math.min(r, dist(p0, p1) / 2, dist(p1, p2) / 2);
    const a = [p1[0] + ((p0[0] - p1[0]) * k) / dist(p0, p1), p1[1] + ((p0[1] - p1[1]) * k) / dist(p0, p1)];
    const b = [p1[0] + ((p2[0] - p1[0]) * k) / dist(p1, p2), p1[1] + ((p2[1] - p1[1]) * k) / dist(p1, p2)];
    d += ` L${r1(a[0])},${r1(a[1])} Q${r1(p1[0])},${r1(p1[1])} ${r1(b[0])},${r1(b[1])}`;
  }
  const end = pts[pts.length - 1], prev = pts[pts.length - 2];
  d += ` L${r1(end[0])},${r1(end[1])}`;
  return { d, len: polyLen(pts), end, dir: Math.atan2(end[1] - prev[1], end[0] - prev[0]) };
}

// Cubic from a to b with horizontal tangents (the "fan" curve).
export function curve(a, b, bend = 0.5) {
  const mx = a[0] + (b[0] - a[0]) * bend;
  const d = `M${r1(a[0])},${r1(a[1])} C${r1(mx)},${r1(a[1])} ${r1(mx)},${r1(b[1])} ${r1(b[0])},${r1(b[1])}`;
  return { d, len: dist(a, b) * 1.12, end: b, dir: 0 };
}

// The arrowhead is the end of the same stroke: tip, one barb, back to the
// tip, the other barb. Drawn with a-draw it can never arrive before its shaft.
export function headed(p, size = 7) {
  const [x, y] = p.end, a = p.dir, s = size;
  const b1 = [x - s * Math.cos(a - 0.45), y - s * Math.sin(a - 0.45)];
  const b2 = [x - s * Math.cos(a + 0.45), y - s * Math.sin(a + 0.45)];
  return { ...p, d: `${p.d} L${r1(b1[0])},${r1(b1[1])} M${r1(x)},${r1(y)} L${r1(b2[0])},${r1(b2[1])}`, len: p.len + s * 2 };
}

export const path = (p, cls, extra = "") => `<path d="${p.d || p}" class="${cls}"${extra}/>`;

// ── a causal sequence inside one step or entry ────────────────────────────
// Each element gets its own start time, in the order the reader should see.
export function seq(t0 = 0) {
  let t = t0;
  return {
    get t() { return t; },
    at(x) { t = x; return ""; },
    wait(x) { t += x; return ""; },
    // An arrow that grows from its tail; duration follows its length.
    draw(p, cls = "l-route", { speed = 720, min = 0.3, max = 0.7, after = 1 } = {}) {
      const dur = clamp(p.len / speed, min, max);
      const s = `<path d="${p.d}" class="${cls} a-draw" pathLength="1" ${sty(t, dur)}/>`;
      t += dur * after;
      return s;
    },
    show(svg, { dur = 0.24, kind = "fade", after = 0.6 } = {}) {
      const s = `<g class="a-${kind}" ${sty(t, dur)}>${svg}</g>`;
      t += dur * after;
      return s;
    },
  };
}

// ── timed autoplay tracks ─────────────────────────────────────────────────
// kf(prefix, totalMs) collects tracks; each track lists [ms, "css"] states.
// The first state holds from 0%, the last holds to 100%. Base styles must
// equal the last state, so a still page, print or reduced motion shows the
// finished frame. Offsets are written to three decimals.
export function kf(prefix, total, ease = "cubic-bezier(.45,0,.25,1)") {
  const out = [];
  const pct = (ms) => ((ms / total) * 100).toFixed(3) + "%";
  return {
    track(name, states) {
      const cls = `${prefix}-k-${name}`;
      let frames = "";
      if (states[0][0] > 0) frames += `0%{${states[0][1]}}`;
      for (const [ms, css] of states) frames += `${pct(ms)}{${css}}`;
      if (states[states.length - 1][0] < total) frames += `100%{${states[states.length - 1][1]}}`;
      out.push(`@keyframes ${cls}{${frames}}.slide.is-active:not(.is-settled) .${cls}{animation:${cls} ${total}ms ${ease} both}`);
      return cls;
    },
    css() { return out.join("\n"); },
  };
}

// ── seeded randomness for procedural figures ──────────────────────────────
export function rng(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── object vocabulary ─────────────────────────────────────────────────────
// Hexagon = an agent. Solid when it is the subject, outlined when it is one of many.
export function hexPts(x, y, r) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${r1(x + r * Math.cos(a))},${r1(y + r * Math.sin(a))}`;
  }).join(" ");
}
export const agent = (x, y, r = 22, cls = "o-agent") =>
  `<polygon points="${hexPts(x, y, r)}" class="${cls}"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.17)}" class="${cls}-dot"/>`;

// Person = head and shoulders.
export const person = (x, y, s = 1, cls = "o-line") =>
  `<circle cx="${x}" cy="${r1(y - 9 * s)}" r="${r1(7.5 * s)}" class="${cls} o-fillc"/>` +
  `<path d="M${r1(x - 13 * s)},${r1(y + 14 * s)} C${r1(x - 13 * s)},${r1(y - 1 * s)} ${r1(x + 13 * s)},${r1(y - 1 * s)} ${r1(x + 13 * s)},${r1(y + 14 * s)}" class="${cls}"/>`;

// System = a flat rounded square with three rules.
export const system = (x, y, w = 34, h = 30, cls = "o-line") =>
  `<rect x="${r1(x - w / 2)}" y="${r1(y - h / 2)}" width="${w}" height="${h}" rx="6" class="${cls} o-fillc"/>` +
  [0.32, 0.5, 0.68].map((f) => `<line x1="${r1(x - w / 2 + 7)}" y1="${r1(y - h / 2 + h * f)}" x2="${r1(x + w / 2 - 7)}" y2="${r1(y - h / 2 + h * f)}" class="l-edge"/>`).join("");

// Event source = a rounded square with a bolt. Timer = a dashed clock.
export const event = (x, y, cls = "o-line") =>
  `<rect x="${x - 16}" y="${y - 16}" width="32" height="32" rx="8" class="${cls} o-fillc"/><path d="M${x + 3},${y - 10} L${x - 5},${y + 1} H${x + 3} L${x - 2},${y + 10}" class="${cls}"/>`;
export const timer = (x, y) =>
  `<circle cx="${x}" cy="${y}" r="15" class="o-line o-dash o-ink"/><path d="M${x},${y} V${y - 9} M${x},${y} L${x + 6},${y + 5}" class="o-line o-ink"/>`;

// Document with a folded corner and text rules.
export function doc(x, y, w = 30, h = 38, cls = "o-line") {
  const f = 9;
  return `<path d="M${x},${y} H${x + w - f} L${x + w},${y + f} V${y + h} H${x} Z" class="${cls} o-fillc"/><path d="M${x + w - f},${y} V${y + f} H${x + w}" class="${cls}"/>` +
    [0.42, 0.6, 0.78].map((k) => `<line x1="${x + 6}" y1="${r1(y + h * k)}" x2="${x + w - 7}" y2="${r1(y + h * k)}" class="l-edge"/>`).join("");
}

// A durable log: a framed row of cells, plus a cursor after cell `cur`.
export function log(x, y, n, { cw = 17, ch = 22, gap = 5, pad = 8, cls = "o-log", cellCls = () => "o-cell", cur } = {}) {
  const w = pad * 2 + n * cw + (n - 1) * gap;
  let s = `<rect x="${x}" y="${y}" width="${r1(w)}" height="${ch + pad * 2 - 2}" rx="10" class="${cls}"/>`;
  for (let i = 0; i < n; i++) s += `<rect x="${r1(x + pad + i * (cw + gap))}" y="${y + pad - 1}" width="${cw}" height="${ch}" rx="3.5" class="${cellCls(i)}"/>`;
  const cellX = (i) => x + pad + i * (cw + gap);
  return { svg: s, w, cellX, cursorX: (i) => r1(cellX(i) - gap / 2), h: ch + pad * 2 - 2 };
}
export const cursor = (x, y, h) =>
  `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + h}" class="o-cursor"/><path d="M${r1(x - 4)},${y - 9} h8 l-4,5 z" class="o-cursor-k"/>`;

// Chip: mono label on a tint. Pill: mono edge label on paper, sits over a line.
export function chip(x, y, label, { px = 12.5, cls = "o-chip", tcls = "t-mono-ink", h = 22, padX = 8 } = {}) {
  const w = monoW(label, px) + padX * 2;
  return { svg: `<rect x="${r1(x)}" y="${r1(y - h / 2)}" width="${r1(w)}" height="${h}" rx="6" class="${cls}"/>` + text(x + padX, y + px * 0.36, esc(label), tcls), w };
}
export function pill(cx, cy, label, { px = 12, cls = "o-pill", tcls = "t-edge" } = {}) {
  const w = monoW(label, px) + 18;
  return `<rect x="${r1(cx - w / 2)}" y="${cy - 11}" width="${r1(w)}" height="22" rx="11" class="${cls}"/>` + textMid(cx, cy + 4, esc(label), tcls);
}
// A word chip in the sans face (system names, capabilities).
export function tag(x, y, label, { px = 14, cls = "o-tag", tcls = "t-tag", h = 26, padX = 10 } = {}) {
  const w = sansW(label, px) + padX * 2;
  return { svg: `<rect x="${r1(x)}" y="${r1(y - h / 2)}" width="${r1(w)}" height="${h}" rx="7" class="${cls}"/>` + text(x + padX, y + px * 0.36, esc(label), tcls), w };
}

// Numbered badge (filled accent circle), and a tab label that sits on a zone border.
export const badge = (cx, cy, n, r = 9) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" class="o-badge"/>` + textMid(cx, cy + 4, n, "t-badge");
export function tabLabel(x, y, n, label, { px = 15.5 } = {}) {
  const w = sansW(label, px) + (n ? 44 : 24);
  return { svg: `<rect x="${x}" y="${y - 14}" width="${r1(w)}" height="28" rx="14" class="o-tab"/>` +
    (n ? badge(x + 17, y, n) : "") + text(x + (n ? 32 : 12), y + 5, esc(label), "t-name"), w };
}

// Status marks. Meaning never rests on colour alone: always pair with words.
export const ok = (cx, cy, r = 9) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" class="o-ok"/><path d="M${cx - r * 0.42},${cy + r * 0.02} L${cx - r * 0.1},${cy + r * 0.36} L${cx + r * 0.46},${cy - r * 0.34}" class="o-ok-mark"/>`;
export const no = (cx, cy, r = 9) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" class="o-no"/><path d="M${cx - r * 0.36},${cy - r * 0.36} L${cx + r * 0.36},${cy + r * 0.36} M${cx + r * 0.36},${cy - r * 0.36} L${cx - r * 0.36},${cy + r * 0.36}" class="o-no-mark"/>`;

// Crow's-foot ends. (x, y) is where the line meets the entity; dir points
// from the line into the entity: 1 = rightwards, -1 = leftwards, "down", "up".
export function crow(x, y, kind, dir = 1) {
  const v = dir === "down" || dir === "up";
  const sgn = dir === "up" || dir === -1 ? -1 : 1;
  const P = (along, across) => (v ? [x + across, y + along * sgn] : [x + along * sgn, y + across]);
  const L = (a, b) => `M${r1(a[0])},${r1(a[1])} L${r1(b[0])},${r1(b[1])}`;
  const bar = (k) => L(P(-k, -7), P(-k, 7));
  const foot = L(P(-12, 0), P(0, -7)) + L(P(-12, 0), P(0, 0)) + L(P(-12, 0), P(0, 7));
  const ring = (k) => { const c = P(-k, 0); return `M${r1(c[0] - 4.5)},${r1(c[1])} a4.5,4.5 0 1,0 9,0 a4.5,4.5 0 1,0 -9,0`; };
  const parts = {
    one: bar(6) + bar(11),
    many: foot + bar(16),
    zmany: foot + ring(20),
    zone: bar(7) + ring(16),
  }[kind];
  return `<path d="${parts}" class="o-crow"/>`;
}

// A zone: a boundary, optionally filled. A pool: a quiet warm container.
export const zone = (x, y, w, h, cls = "o-zone", rx = 14) =>
  `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${rx}" class="${cls}"/>`;
export const box = (x, y, w, h, cls = "o-card", rx = 10) => zone(x, y, w, h, cls, rx);
