// system.mjs: the reference figures. Cover art, the object vocabulary, line
// roles, the palette and type roles, and a motion-contract demo.
import { esc, text, textMid, textEnd, box, zone, agent, person, system, event, timer, doc, log, cursor, chip, pill, tag, badge, tabLabel, ok, no, crow, curve, route, headed, path, seq, fade, rise, pop, entry, markers, step, rng, r1 } from "../kit.mjs";

// ── cover: three threads braid into one session log ────────────────────────
export const cover = (() => {
  const W = 760, H = 560;
  const R = rng(11);
  let s = "";
  // quiet constellation of agents
  let dots = "";
  for (let i = 0; i < 26; i++) {
    const x = 60 + R() * 660, y = 30 + R() * 330;
    dots += `<g class="a-pop" style="--d:${(0.2 + R() * 1.2).toFixed(2)}s">${agent(r1(x), r1(y), r1(6 + R() * 6), "o-agent-q")}</g>`;
  }
  // three threads from callers to the log
  const L = log(250, 430, 14, { cellCls: (i) => (i < 10 ? "o-cell-f" : "o-cell") });
  const tl = seq(0.4);
  const starts = [[110, 120], [330, 70], [610, 150]];
  let threads = "";
  starts.forEach(([x, y], i) => {
    const end = [L.cellX(4 + i * 2) + 8, 430];
    const c = { d: `M${x},${y} C${x},${y + 160} ${end[0]},${end[1] - 190} ${end[0]},${end[1] - 4}`, len: 420 };
    threads += tl.draw(c, i === 1 ? "l-route" : "l-route-q", { speed: 520, max: 0.9, after: 0.45 });
  });
  const heads =
    `<g class="a-pop" style="--d:.3s">${agent(110, 120, 22, "o-agent")}</g>` +
    `<g class="a-pop" style="--d:.42s">${person(330, 72, 1.3, "o-line")}</g>` +
    `<g class="a-pop" style="--d:.54s">${event(610, 150)}</g>`;
  const logSvg = L.svg + cursor(L.cursorX(10), 434, 28) + text(250, 498, "one session · one durable log", "t-mono") + `<circle cx="${L.cellX(13) + 30}" cy="447" r="5" class="o-spark"/>`;
  s = `<g class="s0">${dots}${threads}${heads}${fade(logSvg, 1.1, 0.5)}</g>`;
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" class="fig" aria-hidden="true">${s}</svg>`;
})();

// ── vocabulary: every object, named ───────────────────────────────────────
export const vocab = (() => {
  const W = 1136, H = 420;
  const cell = (i, svg, name, gloss) => {
    const col = i % 6, row = Math.floor(i / 6), x = col * 192, y = row * 210;
    return `<g class="a-rise" style="--d:${(0.05 * i).toFixed(2)}s">` + box(x, y, 178, 196, "o-card", 12) +
      `<g transform="translate(${x + 89} ${y + 74})">${svg}</g>` +
      `<line x1="${x + 16}" y1="${y + 132}" x2="${x + 162}" y2="${y + 132}" class="l-rule"/>` +
      text(x + 16, y + 158, name, "t-name") + text(x + 16, y + 180, gloss, "t-note") + `</g>`;
  };
  const L = log(-62, -16, 5);
  const items = [
    [agent(-26, 0, 22, "o-agent") + agent(26, 0, 22, "o-agent-o"), "Agent", "hexagon · solid = subject"],
    [person(-22, 4, 1.3) + person(22, 4, 1.3, "o-line o-ink"), "Person", "head and shoulders"],
    [system(-24, 0, 38, 32) + event(26, 0), "System · event", "flat square · bolt"],
    [doc(-40, -20) + doc(4, -20) + `<line x1="-2" y1="-24" x2="40" y2="22" class="l-no-s" style="stroke-width:1.5;opacity:.7"/>`, "Document", "folded corner · struck = stale"],
    [L.svg + cursor(L.cursorX(3), -12, 28), "Durable log", "cells + cursor"],
    [`<rect x="-62" y="-14" width="124" height="28" rx="6" class="o-cell-e"/>` + textMid(0, 5, "volatile", "t-mono"), "Mailbox", "dashed = not durable"],
    [zone(-70, -32, 140, 64, "o-zone") + textMid(0, 5, "boundary", "t-mono"), "Zone", "dashed frame = containment"],
    [zone(-70, -32, 140, 64, "o-zone-k") + textMid(0, 5, "enforces", "t-mono t-accent"), "Key boundary", "heavy = it refuses things"],
    [box(-70, -32, 140, 64, "o-pool", 12) + textMid(0, 5, "workers", "t-mono"), "Pool", "warm, quiet container"],
    [chip(-60, -14, "gen 7").svg + pill(30, -14, "admits") + tag(-60, 22, "Policy", { px: 13.5, h: 24 }).svg, "Chip · pill · tag", "fact · edge verb · name"],
    [ok(-28, 0, 14) + no(28, 0, 14), "Pass · refuse", "always with words"],
    [`<g transform="rotate(-2.5)"><rect x="-58" y="-18" width="116" height="38" rx="8" class="o-sticker"/><circle cx="-44" cy="-4" r="4" style="fill:var(--ok)"/>${text(-34, 0, "live", "t-mono t-ok t-b")}${text(-34, 14, "today", "t-mono")}</g>`, "Sticker", "status overlay · tilted"],
  ];
  return `<figure class="fig" role="img" aria-label="Twelve objects of the vocabulary: agent, person, system and event, document, durable log, mailbox, zone, key boundary, pool, chip pill and tag, pass and refuse marks, and the status sticker."><svg viewBox="0 0 ${W} ${H}"><g class="s0">${items.map((it, i) => cell(i, ...it)).join("")}</g></svg></figure>`;
})();

// ── line roles ────────────────────────────────────────────────────────────
export const lines = (() => {
  const W = 1136, H = 400;
  const roles = [
    ["l-rule", "1.0", "rule", "separates; carries no meaning"],
    ["l-edge", "1.1", "edge", "graph edges, fan curves, rails"],
    ["l-feed", "1.25", "feed", "inputs arriving, quiet"],
    ["l-wire", "1.5", "wire", "a connection the reader needs"],
    ["l-route-q", "1.4", "supporting route", "returns, overrides, feeds"],
    ["l-route", "2.0", "active route", "one per step, drawn tail to head"],
    ["l-plan", "1.5", "plan", "not a live call: planned, or delivered ahead"],
    ["l-link", "1.5", "link", "a relationship, not a call (roots, refs)"],
    ["l-no", "1.6", "refused route", "ends at the boundary, with a stop mark"],
  ];
  const tl = seq(0.1);
  let s = "";
  roles.forEach(([cls, w, name, gloss], i) => {
    const col = Math.floor(i / 5), row = i % 5, x = col * 580, y = 30 + row * 74;
    const d = { d: `M${x},${y} C${x + 90},${y} ${x + 110},${y + 22} ${x + 200},${y + 22}`, len: 210 };
    s += tl.draw(cls === "l-route" ? headed({ ...d, end: [x + 200, y + 22], dir: 0 }, 7) : d, cls, { speed: 900, after: 0.35 }) +
      (cls === "l-no" ? `<line x1="${x + 204}" y1="${y + 10}" x2="${x + 204}" y2="${y + 34}" class="l-no-s"/>` : "") +
      text(x + 230, y + 10, name, "t-name") + textEnd(x + 540, y + 10, w + " px", "t-mono") + text(x + 230, y + 31, gloss, "t-note");
  });
  const rule = text(580, 400, "Weight carries meaning. Colour never carries it alone.", "t-serif");
  return `<figure class="fig" role="img" aria-label="Nine line roles from a 1 pixel rule to a 2 pixel active route, plus plan, link and refused routes."><svg viewBox="0 0 ${W} ${H + 20}"><g class="s0">${s}${fade(rule, 1.4)}</g></svg></figure>`;
})();

// ── palette + type ────────────────────────────────────────────────────────
export const palette = (() => {
  const W = 1136, H = 420;
  const sw = [
    ["--paper", "page", "never stark white"], ["--card", "raised surface", ""], ["--ink", "text, outlines", ""], ["--ink-mute", "glosses", ""],
    ["--accent", "the one hue", "routes, keys, emphasis"], ["--tint", "soft fills", "chips, bands"], ["--rule", "hairlines", ""], ["--amber", "spark", "once per slide, never text"],
    ["--ok", "pass", "with a word"], ["--warn", "in progress", "with a word"], ["--no", "refusal", "the only red text"], ["--paper-warm", "pools, soil", ""],
  ];
  let s = "";
  sw.forEach(([v, name, note], i) => {
    const col = i % 4, row = Math.floor(i / 4), x = col * 150, y = row * 136;
    s += `<g class="a-rise" style="--d:${(i * 0.03).toFixed(2)}s"><rect x="${x}" y="${y}" width="136" height="70" rx="10" style="fill:var(${v});stroke:var(--rule)"/>` +
      text(x + 2, y + 92, v, "t-mono t-ink") + text(x + 2, y + 110, name, "t-note") + (note ? text(x + 2, y + 126, note, "t-note t-quiet") : "") + `</g>`;
  });
  const tx = 640;
  const roles = [
    ["t-h", "17 · bold", "Heading for a panel"], ["t-name", "15.5 · bold", "Name of an object"], ["t-gloss", "14", "A short gloss under it"],
    ["t-mono", "13 mono", "/order/4471 · gen 7"], ["t-edge", "12 mono", "admits · redeliver"], ["t-cap", "12 caps", "Row caption"],
    ["t-serif", "22 serif italic", "The one line that lands."],
  ];
  let t = text(tx, 14, "Type roles · never one size for everything", "t-cap-a");
  roles.forEach(([cls, size, sample], i) => {
    const y = 56 + i * 50;
    t += `<line x1="${tx}" y1="${y + 16}" x2="${W}" y2="${y + 16}" class="l-rule"/>` + text(tx, y, sample, cls) + textEnd(W, y, size, "t-mono");
  });
  return `<figure class="fig" role="img" aria-label="Twelve colour tokens and seven type roles."><svg viewBox="0 0 ${W} ${H}"><g class="s0">${s}${fade(t, 0.3)}</g></svg></figure>`;
})();

// ── motion contract demo: three clicks, each one causal beat ───────────────
export const motion = (() => {
  const W = 540, H = 300;
  const A = [70, 150], B = [270, 150], C = [470, 150];
  const base = agent(...A, 26, "o-agent") + textMid(A[0], A[1] + 48, "caller", "t-name") +
    box(B[0] - 60, B[1] - 30, 120, 60, "o-zone-k", 12) + textMid(B[0], B[1] + 5, "gate", "t-name") +
    system(C[0], C[1], 46, 40) + textMid(C[0], C[1] + 48, "service", "t-name");
  const s1 = seq(0), s2 = seq(0), s3 = seq(0);
  const r1_ = headed(route([[A[0] + 30, A[1]], [B[0] - 62, B[1]]]), 7);
  const r2 = headed(route([[B[0] + 62, B[1]], [C[0] - 28, C[1]]]), 7);
  const st1 = s1.draw(r1_) + s1.show(pill((A[0] + B[0]) / 2, A[1] - 22, "request"));
  const st2 = s2.show(ok(B[0], B[1] - 50, 10) + text(B[0] + 16, B[1] - 46, "allowed", "t-mono t-ok"), { kind: "pop", dur: 0.35 }) + s2.draw(r2) + s2.show(pill((B[0] + C[0]) / 2, B[1] - 22, "forward"));
  const r3 = headed(route([[C[0], C[1] + 64], [C[0], 250], [A[0], 250], [A[0], A[1] + 64]]), 7);
  const st3 = s3.draw(r3, "l-route-q", { speed: 900, max: 0.9 }) + s3.show(pill(B[0], 250, "result"));
  return `<figure class="fig" role="img" aria-label="Demo: a caller sends a request to a gate; the gate allows it and forwards it to a service; the result returns to the caller."><svg viewBox="0 0 ${W} ${H}">${markers(3)}<g>${base}</g>${step(1, st1)}${step(2, st2)}${step(3, st3)}</svg></figure>`;
})();
