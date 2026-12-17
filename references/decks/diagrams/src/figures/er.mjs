// er.mjs: "Six nouns describe every agent."
// Archetype: an entity model in crow's-foot notation, one click per entity.
// Entities are cards with a role tag, a key row and a few fields; links are
// orthogonal with a mono verb on a paper pill. A notation legend sits at
// the bottom. Every link uses the same line role; only cardinality varies.
import { esc, text, textEnd, textMid, box, route, path, crow, pill, markers, step, seq, fade, entry } from "../kit.mjs";

const P = "er";
const W = 1136, H = 450;
const EW = 270;

// An entity card. key = [label, value]; fields = mono lines.
function entity(x, y, name, role, gloss, key, fields, hi = false) {
  const h = 76 + 22 * (fields.length + 1);
  let s = box(x, y, EW, h, hi ? "o-card-key" : "o-card", 12) +
    `<rect x="${x + 14}" y="${y + 16}" width="18" height="18" rx="5" class="o-chip"/>` + `<circle cx="${x + 23}" cy="${y + 25}" r="3" class="o-badge"/>` +
    text(x + 40, y + 30, esc(name), "t-h") + textEnd(x + EW - 16, y + 29, role, "t-cap") +
    text(x + 16, y + 52, esc(gloss), "t-note") + `<line x1="${x + 14}" y1="${y + 64}" x2="${x + EW - 14}" y2="${y + 64}" class="l-rule"/>`;
  const rowY = (i) => y + 84 + i * 22;
  s += `<rect x="${x + 14}" y="${rowY(0) - 13}" width="24" height="18" rx="4" class="o-chip"/>` + textMid(x + 26, rowY(0), key[0], "t-mono t-accent t-b") + text(x + 46, rowY(0), esc(key[1]), "t-mono-ink");
  fields.forEach((f, i) => { s += text(x + 46, rowY(i + 1), esc(f), "t-mono"); });
  return { svg: s, x, y, w: EW, h, cx: x + EW / 2, cy: y + h / 2, r: x + EW, b: y + h };
}

const T = entity(0, 0, "Tenant", "governance", "a team or a product line", ["id", "name"], ["owners", "projects · environments"]);
const A = entity(433, 0, "Agent", "definition", "what runs, versioned", ["id", "revision · branch"], ["tenant", "owners · capabilities"], true);
const Po = entity(866, 0, "Policy", "governance", "rules over capabilities", ["id", "version"], ["scope: tenant → agent", "allow · deny · hold"]);
const Wk = entity(0, 238, "Work", "runtime", "admitted input", ["id", "wk_8c21"], ["session", "queued → handled"]);
const S = entity(433, 238, "Session", "runtime", "one durable agent, its own history", ["id", "namespace"], ["agent · revision", "history · state · wakes"], true);
const Ac = entity(866, 238, "Activation", "runtime", "one bounded run", ["id", "a-7"], ["session", "one at a time · lease"]);

// A link with crow's-foot ends and a verb pill.
function link(pts, a, b, verb, at) {
  const r = route(pts, 12);
  return path(r, "l-wire") + crow(pts[0][0], pts[0][1], a.kind, a.dir) + crow(pts.at(-1)[0], pts.at(-1)[1], b.kind, b.dir) + pill(at[0], at[1], verb);
}

const yA = 50;
const links = [
  // Tenant —owns→ Agent (one to many)
  link([[T.r, yA], [A.x, yA]], { kind: "one", dir: -1 }, { kind: "many", dir: 1 }, "owns", [(T.r + A.x) / 2, yA]),
  // Policy —binds→ Agent
  link([[Po.x, yA], [A.r, yA]], { kind: "one", dir: 1 }, { kind: "many", dir: -1 }, "binds", [(Po.x + A.r) / 2, yA]),
  // Agent —runs as→ Session
  link([[A.cx, A.b], [A.cx, S.y]], { kind: "one", dir: "up" }, { kind: "zmany", dir: "down" }, "runs as", [A.cx, (A.b + S.y) / 2]),
  // Session —admits→ Work
  link([[S.x, S.y + 70], [Wk.r, S.y + 70]], { kind: "one", dir: 1 }, { kind: "zmany", dir: -1 }, "admits", [(S.x + Wk.r) / 2, S.y + 70]),
  // Session —handled by→ Activation
  link([[S.r, S.y + 70], [Ac.x, S.y + 70]], { kind: "one", dir: -1 }, { kind: "zmany", dir: 1 }, "handled by", [(S.r + Ac.x) / 2, S.y + 70]),
  // Tenant sets Policy: a long link over the top
  `<path d="${route([[T.cx, 0], [T.cx, -30], [Po.cx, -30], [Po.cx, 0]], 12).d}" class="l-plan"/>` + pill((T.cx + Po.cx) / 2, -30, "sets · inherits down"),
];

// Notation legend.
let legend = text(0, 440, "notation", "t-cap");
[["one", "exactly one"], ["many", "one or many"], ["zmany", "zero or many"]].forEach(([k, l], i) => {
  const x = 140 + i * 230;
  legend += `<line x1="${x}" y1="436" x2="${x + 46}" y2="436" class="l-wire"/>` + crow(x + 46, 436, k, 1) + text(x + 60, 441, l, "t-note");
});

// Clicks: agent first (the subject), then tenant + policy, then session, then work + activation.
const order = [[A], [T, Po, 0, 1, 5], [S, 2], [Wk, Ac, 3, 4]];
let steps = "";
order.forEach((group, i) => {
  const tl = seq(0);
  let inner = "";
  group.forEach((g) => {
    if (typeof g === "number") inner += tl.show(links[g], { dur: 0.3, after: 0.3 });
    else inner += tl.show(g.svg, { kind: "rise", dur: 0.4, after: 0.35 });
  });
  steps += i === 0 ? entry(inner) : step(i, inner);
});

const svg_ = markers(3) + steps + entry(fade(legend, 0.4));

export const css = "";
export const svg = `<figure class="fig ${P}" role="img" aria-label="An entity model in crow's-foot notation. A tenant owns many agents and sets policy, which inherits down. Policy binds many agents. An agent runs as zero or many sessions. A session admits zero or many works and is handled by zero or many activations, one at a time.">
<svg viewBox="0 -44 ${W} ${H + 44}" xmlns="http://www.w3.org/2000/svg">${svg_}</svg></figure>`;
export const recipe = ["crow's-foot ends", "verb on a paper pill", "role tag top-right", "one click per entity group", "legend at the foot"];
