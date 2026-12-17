// fence.mjs: "A stale worker cannot write."
// Archetype: a swimlane timeline with a failure case. Time runs left to
// right; each lane is an actor. Generation numbers ride on the writes. The
// stale worker's late write bounces off the fence, at the point it is
// refused, with words. Clicks: lease lapses, redelivery at gen 8, the
// stale write bounces.
import { esc, text, textEnd, textMid, box, agent, route, headed, path, ok, no, markers, step, seq, fade, entry, chip, pill } from "../kit.mjs";

const P = "fc";
const W = 1136, H = 430;
const X0 = 170, X1 = 1120;
const lanes = { a: 70, log: 200, b: 330 };
const t = (s) => X0 + (s / 60) * (X1 - X0); // seconds to x

// Lane frames.
let base = "";
[["worker A", lanes.a, "gen 7"], ["session log", lanes.log, ""], ["worker B", lanes.b, "gen 8"]].forEach(([name, y, g], i) => {
  base += `<line x1="${X0}" y1="${y}" x2="${X1}" y2="${y}" class="${i === 1 ? "l-wire" : "l-rule"}" ${i === 1 ? 'style="stroke-width:2"' : ""}/>` +
    (i === 1 ? "" : agent(40, y, 17, i === 0 ? "o-agent-o" : "o-agent-o")) +
    text(i === 1 ? 12 : 66, y - 6, name, "t-name") + (g ? text(66, y + 14, g, "t-mono") : "");
});
// The log lane as a strip of cells with a fence chip.
let cells = "";
for (let i = 0; i < 26; i++) cells += `<rect x="${X0 + 4 + i * 36}" y="${lanes.log - 13}" width="30" height="26" rx="4" class="${i < 9 ? "o-cell-f" : "o-cell"}"/>`;
base += cells;
// Time axis.
let axis = `<line x1="${X0}" y1="402" x2="${X1}" y2="402" class="l-hair"/>`;
for (let s = 0; s <= 60; s += 10) axis += `<line x1="${t(s)}" y1="398" x2="${t(s)}" y2="406" class="l-hair"/>` + textMid(t(s), 422, `${s} s`, "t-mono");

// Lease bar for A (30 s) and heartbeats.
const leaseA = (end) => `<rect x="${t(2)}" y="${lanes.a - 40}" width="${t(end) - t(2)}" height="12" rx="6" class="${P}-lease"/>`;
let entryParts = leaseA(18) + text(t(2), lanes.a - 48, "lease 30 s · renewed by heartbeats", "t-mono");
[4, 10, 16].forEach((s) => { entryParts += `<circle cx="${t(s)}" cy="${lanes.a}" r="4" class="o-badge"/>`; });
// Two good writes from A.
const write = (s, gen, from, ok_ = true, cls = "l-route") => {
  const r = headed(route([[t(s), from], [t(s), lanes.log - 16]]), 6);
  return { r, chipSvg: chip(t(s) + 8, (from + lanes.log) / 2, `append · gen ${gen}`, { px: 12 }).svg };
};
const w1 = write(5, 7, lanes.a), w2 = write(15, 7, lanes.a);
entryParts += path(w1.r, "l-route") + w1.chipSvg + path(w2.r, "l-route") + w2.chipSvg;

// Step 1: A stalls; the lease lapses at 32 s.
const s1 = seq(0);
const step1 =
  s1.show(`<rect x="${t(18)}" y="${lanes.a - 40}" width="${t(32) - t(18)}" height="12" rx="6" class="${P}-lease-x"/>`) +
  s1.show(`<path d="M${t(20)},${lanes.a} h${t(31) - t(20)}" class="l-hair" style="stroke-dasharray:2 5"/>` + text(t(21), lanes.a + 22, "stalled · no heartbeat", "t-mono t-no")) +
  s1.show(`<line x1="${t(32)}" y1="${lanes.a - 52}" x2="${t(32)}" y2="${lanes.b + 30}" class="l-no" style="stroke-dasharray:2 4;stroke-width:1.2"/>` + pill(t(32), lanes.a - 64, "lease lapsed · 32 s", { tcls: "t-edge t-no" }));

// Step 2: redelivered to B at gen 8; fence raised to 8.
const s2 = seq(0);
const red = headed(route([[t(34), lanes.log + 16], [t(34), lanes.b - 22]]), 6);
const step2 =
  s2.show(`<rect x="${t(33)}" y="${lanes.b + 28}" width="${t(60) - t(33)}" height="12" rx="6" class="${P}-lease"/>` + text(t(33), lanes.b + 58, "new lease · gen 8", "t-mono")) +
  s2.draw(red, "l-route-q") +
  s2.show(pill(t(34) + 44, (lanes.log + lanes.b) / 2 - 18, "redeliver")) +
  s2.show(`<g transform="translate(${t(36)} ${lanes.log - 34})">${box(-30, -12, 60, 24, "o-card-key", 12)}${textMid(0, 4, "fence 8", "t-mono t-accent")}</g>`) +
  s2.draw(headed({ d: `M${t(44)},${lanes.b - 6} L${t(44)},${lanes.log + 16}`, len: 110, end: [t(44), lanes.log + 16], dir: -Math.PI / 2 }, 6), "l-route") +
  s2.show(chip(t(44) + 8, (lanes.b + lanes.log) / 2 + 20, "append · gen 8", { px: 12 }).svg);

// Step 3: A wakes up and tries to write with gen 7. Refused at the fence.
const s3 = seq(0);
const step3 =
  s3.show(`<g opacity=".9">${agent(t(51), lanes.a, 13, "o-agent-x")}</g>` + text(t(51) + 20, lanes.a - 16, "A resumes, still gen 7", "t-note t-no t-b")) +
  s3.draw({ d: `M${t(51)},${lanes.a + 14} L${t(51)},${lanes.log - 20}`, len: 110 }, "l-no", { speed: 500 }) +
  s3.show(`<line x1="${t(51) - 18}" y1="${lanes.log - 20}" x2="${t(51) + 18}" y2="${lanes.log - 20}" class="l-no-s"/>` + no(t(51) + 30, lanes.log - 34, 10), { kind: "pop", dur: 0.35 }) +
  s3.show(text(t(51) + 48, lanes.log - 58, "refused", "t-name t-no") + text(t(51) + 48, lanes.log - 40, "gen 7 < fence 8", "t-mono t-ink") + text(t(51) + 48, lanes.log - 22, "late writes bounce", "t-note"));

const svg_ =
  markers(3) +
  entry(fade(base + axis, 0, 0.4) + fade(entryParts, 0.25, 0.5)) +
  step(1, step1) + step(2, step2) + step(3, step3);

export const css = `
.${P}-lease{fill:color-mix(in srgb,var(--accent) 18%,var(--card));stroke:var(--accent-70);stroke-width:1}
.${P}-lease-x{fill:var(--no-tint);stroke:var(--no);stroke-width:1;stroke-dasharray:3 3}
`;
export const svg = `<figure class="fig ${P}" role="img" aria-label="A timeline with three lanes: worker A at generation 7, the session log, and worker B at generation 8. A holds a 30 second lease renewed by heartbeats and appends twice. A stalls and its lease lapses at 32 seconds. The work is redelivered to B at generation 8 and the fence is raised to 8; B appends. A resumes, still at generation 7, and its late append is refused at the fence.">
<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${svg_}</svg></figure>`;
export const recipe = ["swimlanes · time → x", "generation on every write", "lease as a bar", "failure on its own click", "refusal + reason at the fence"];
