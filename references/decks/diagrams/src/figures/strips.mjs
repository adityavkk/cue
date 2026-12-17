// strips.mjs: the six process-strip figures. Two domains (knowledge work
// and data analysis), three acts each (then, now, next). Only the content
// tables differ; the engine in strip.mjs draws them all.
import { then, now, next, figure, stripCss } from "./strip.mjs";

const KN = {
  intent: "What's open with Northwind before tomorrow's review?",
  steps: ["Decompose", "Discover", "Resolve", "Write", "Evaluate", "Improve & evolve"],
};
const DA = { intent: "Why did fill rate fall last week?", steps: KN.steps };

// ── knowledge work ────────────────────────────────────────────────────────
const kThen = then({
  P: "k1", intent: KN.intent, asker: "account lead", unit: "days",
  steps: [
    { name: "Decompose", role: "Account manager", gloss: ["Outline the brief: terms,", "orders, open issues"] },
    { name: "Discover", people: 2, role: "Colleagues", gloss: ["Find where it lives", "and who knows"] },
    { name: "Resolve", role: "Planner", gloss: ["Signed, current version first;", "raw search as a fallback"] },
    { name: "Write", role: "Account manager", gloss: ["Draft the brief or the deck"] },
    { name: "Evaluate", role: "Director", gloss: ["Check it is current and cited"] },
    { name: "Improve & evolve", people: 2, role: "The team", gloss: ["Fix what was wrong;", "keep trusted docs current"] },
  ],
  loopLabel: "the team remembers for next time", final: "Slow and tribal, but right.", tile: "doc",
});
const kNow = now({
  P: "k2", intent: KN.intent,
  steps: [
    { name: "Decompose", gloss: ["Outline the brief: terms,", "orders, open issues"] },
    { name: "Discover", gloss: ["Find where it lives", "and who knows"] },
    { name: "Resolve", gloss: ["Signed, current version first;", "raw search as a fallback"] },
    { name: "Write", gloss: ["Draft the brief or the deck"] },
    { name: "Evaluate", gloss: ["Check it is current and cited"] },
    { name: "Improve & evolve", gloss: ["Fix what was wrong;", "keep the index current"] },
  ],
  verdicts: [
    { ok: true, label: "Sound outline" },
    { ok: false, label: "Wrong sources", sub: "can't tell where it lives", arrow: true },
    { ok: false, label: "Cites the draft", sub: "not the signed agreement", arrow: true },
    { ok: true, acc: true, hd: "sp-acc", label: "Polished brief", sub: "on the wrong version", subRed: true },
    { ok: null, label: "Nobody checks", sub: "a stale date ships", subRed: true },
    { ok: null, gray: true, hd: "sp-mute", label: "Missing" },
  ],
  claim: "The brief looks done.", verdict: "Great at writing; wrong underneath, and nobody checks.", restart: "next week it starts over",
});
const kNext = next({
  P: "k3", intent: KN.intent, lid: "Knowledge service",
  ports: ["ask", "search", "retrieve", "cite", "feedback"],
  clients: [{ name: "Planner's agent", glyph: "hex", ports: [1, 2], x: 600 }, { name: "Contracts system", glyph: "sys", ports: [2, 3], x: 790 }],
  steps: [
    { name: "Decompose", hex: 2, role: "Briefing skills", gloss: ["Outline the brief: terms,", "orders, open issues"], owner: { pass: 0, seat: 0, loop: 0 } },
    { name: "Discover", hex: 3, role: "Source graph", gloss: ["Find where it lives", "and who knows"], owner: { pass: 1, seat: 0, loop: 0 } },
    { name: "Resolve", hex: 2, role: "Authoritative index", gloss: ["Signed, current version first;", "raw search as a fallback"], owner: { pass: 1, seat: -64, loop: -64 } },
    { name: "Write", hex: 3, role: "Drafting agents", gloss: ["Draft the brief or the deck"] },
    { name: "Evaluate", hex: 2, role: "Citation checker", gloss: ["Check it is current and cited"], owner: { pass: 1, seat: 30, loop: 66, exc: true } },
    { name: "Improve & evolve", hex: 2, role: "Improvement agents", gloss: ["Fix what was wrong;", "keep the index current"], owner: { pass: 0, seat: 0, loop: 0 } },
  ],
  touch: { label: "human touch points", passes: ["day one", "more use", "at scale"], n: [5, 3, 1] },
  ind: { skills: 190, trusted: 474, evals: 836 },
  final: "Better with every correction, for everyone who asks.",
});

// ── data analysis ─────────────────────────────────────────────────────────
const aThen = then({
  P: "a1", intent: DA.intent, asker: "stakeholder", unit: "weeks", seed: 20261020,
  steps: [
    { name: "Decompose", role: "Analyst", gloss: ["Split the task into steps"] },
    { name: "Discover", role: "Analyst", gloss: ["Find what exists", "and who owns it"] },
    { name: "Resolve", role: "Data engineer", gloss: ["Curated version first;", "raw as a labeled fallback"] },
    { name: "Write", role: "Analyst", gloss: ["Write and run the query"] },
    { name: "Evaluate", role: "Domain owner", gloss: ["Online and offline checks"] },
    { name: "Improve & evolve", people: 2, role: "Analyst · engineer", gloss: ["Fix, validate, deploy;", "evolve as needs change"] },
  ],
  loopLabel: "evolve as requirements change", final: "Slow, but right, and kept working.", tile: "chart",
});
const aNow = now({
  P: "a2", intent: DA.intent, seed: 20261021,
  steps: [
    { name: "Decompose", gloss: ["Split the task into steps"] },
    { name: "Discover", gloss: ["Find what exists", "and who owns it"] },
    { name: "Resolve", gloss: ["Curated version first;", "raw as a labeled fallback"] },
    { name: "Write", gloss: ["Write and run the query"] },
    { name: "Evaluate", gloss: ["Online and offline checks"] },
    { name: "Improve & evolve", gloss: ["Fix, validate, deploy;", "evolve as needs change"] },
  ],
  verdicts: [
    { ok: true, label: "Roughly fine" },
    { ok: false, label: "Wrong data", arrow: true },
    { ok: false, label: "Drops to raw", sub: "skips the curated shelf", arrow: true },
    { ok: true, acc: true, hd: "sp-acc", label: "Great SQL", sub: "on the wrong data", subRed: true },
    { ok: null, label: "Rarely happens" },
    { ok: null, gray: true, hd: "sp-mute", label: "Missing" },
  ],
  claim: "Agents can do it all.", verdict: "Good at one step; the rest is wrong or missing.", restart: "nothing feeds back",
});

const mk = (P, act, label) => ({ svg: figure({ P, label, act: act.svg, H: act.H, top: act.top || 0 }), css: act.css });
const L = {
  k1: "A six-step process strip for preparing a brief: decompose, discover, resolve, write, evaluate, improve. A person in every column; dots flow slowly and evenly; resolve has a narrow, hand-kept trusted shelf. The team remembers for next time, and the same line ships one cited brief.",
  k2: "The same strip with one agent riding a rail over every step. At first every step shows a check and the brief looks done. A loupe then walks the strip and shows the truth: wrong sources, the draft cited instead of the signed agreement, a polished brief on the wrong version, nobody checks, and nothing improves. The claim is struck out.",
  k3: "The same strip as a service: a lid named Knowledge service with five ports, the last feedback. Client agents call ports. Stations of agents work each step. Feedback tokens travel round an improvement loop three times; each pass removes red mistakes, widens the trusted shelf, ticks up skills, trusted sources and eval cases, and moves people down onto the loop. Human touch points fall from five to three to one.",
  a1: "A six-step process strip for data analysis. A person in every column; dots flow slowly and evenly; a data engineer sets one more block on the curated shelf. The loop evolves as requirements change, and the same line ships one dashboard to many readers.",
  a2: "The same data strip with one agent riding a rail over every step. It first looks done; a loupe then shows wrong data, a drop to raw tables past the curated shelf, great SQL on the wrong data, evaluation that rarely happens, and no improvement. The claim is struck out.",
};
export const k1 = mk("k1", kThen, L.k1), k2 = mk("k2", kNow, L.k2), k3 = mk("k3", kNext, L.k3), a1 = mk("a1", aThen, L.a1), a2 = mk("a2", aNow, L.a2);
export const css = stripCss;
