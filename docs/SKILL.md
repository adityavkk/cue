---
name: cue
description: "Author, animate, audit, and present Longhand HTML slide decks using Cue: the Longhand kit, Diagram Reference archetypes, talk-craft playbook, live annotation/research primitives, cue-mcp server, and native macOS presenter."
---

# Cue Authoring Skill

Use this skill when building or reviewing a conference keynote, research talk, or technical presentation using Aditya's custom HTML presentation system.

## Stack layout

- `kit/` - Reusable Longhand Monograph Spread deck engine (`tokens.css`, `deck.css`, `diagrams.css`, `deck.js`, self-hosted `fonts/`, and 8-slide `starter/` with live annotations, research-talk primitives, full-bleed `fleacircus.dev` embed, and `data-appendix` backup slide).
- `stage/` - Native macOS Swift `WKWebView` presenter (`Cue.app`) with GUI Launcher, hover-revealed floating Stage Bar, `IOPMAssertion` sleep lock, `CGDirectDisplayID` hot-plug recovery, zero-permission native live-demo overlay (`Ctrl+Option+L/D/I/X/B/Return`), loopback control server for `cue-mcp`, and true 1-screen and 2-screen zero-chrome presenting.
- `mcp/` - Zero-dependency Node.js MCP server (`cue-mcp`) and standalone CLI auditor (`cue check`) for agent-native outline/slide editing, headless overflow/asset checks, per-step PNG captures, and live-driving `Cue.app`.
- `references/decks/diagrams/` - 29-slide Diagram Reference deck (ten archetypes, process-strip engine, full-bleed live embed archetype, SVG generators, motion contract).
- `docs/DESIGN.md` - Longhand Monograph Spread design rules.
- `docs/talk-craft-research.md` - 7-Rule "Super Green" Talk Playbook and 6-persona conference deck reviewer rubric.
- `docs/custom-presentation-research.md` - Stage architecture, geometry lock benchmarks, native overlay design, and Colloquium research-talk audit.

## Authoring workflow

1. **Start from `kit/starter/index.html`:** Copy `kit/starter/` or link directly to `kit/tokens.css`, `kit/deck.css`, `kit/diagrams.css`, and `kit/deck.js`. Every `<section class="slide">` declares `data-part`, `data-title`, and `data-notes` (plus optional `data-chapter`, `data-chapter="none"`, `data-appendix`, `data-id`, and `data-hide-progress`).
2. **Enforce Longhand rules (`docs/DESIGN.md`):**
   - One serif family (`Piazzolla`) outside code; `Go Mono` only for `code`, `pre`, `kbd`.
   - Mineral-stone paper (`--paper`), iron-pine ink (`--ink`), fjord steel (`--data-2`) inside figures, fault red (`--alert`) strictly on faults, botanical spruce (`--signal`) strictly on interactive controls (never inside figures).
   - Zero decorative chrome: no cards, drop shadows, rounded pills, uppercase tracked eyebrows, middle dots, or em dashes.
   - Editorial density: keep projection slides crisp (target 25 to 35 visible words per slide outside matrices; speak the prose from `data-notes`).
3. **Follow the causal motion contract (`kit/diagrams.css` and `references/decks/diagrams/`):**
   - Base CSS is always the settled final frame; animations only add the way in.
   - Use `.s0` for entry motion, `<g class="fragment f1"></g>` + `.st.s1`..`.s4` for click steps, `.dN` for dimming prior context, and `.xN` for state swaps.
   - Animate dotted lines (`.l-dot-exec`) with `.a-fade`, never `.a-draw` (which overrides `stroke-dasharray`).
4. **Use research-talk primitives (`kit/deck.css` and `kit/deck.js`):**
   - Mark backup and Q&A slides with `data-appendix` so main slide totals stay honest and the progress hairline pins at 100%.
   - Place dense figures inside `<img>` (e.g. `.fig-img` with `object-fit: contain`) for automatic FLIP click-to-zoom synced from Presenter Console to Audience Stage (opt out with `.no-zoom`).
   - Add `.slide-footnotes` with `.fn-ref` superscripts and `<a class="cite-link" href="#ref-...">` links jumping straight to `.ref-item` anchors on a References/Appendix slide (`Alt+Left` returns).
   - Wrap wide equations in `.katex-display` or `.math-display > .math-inner` for automatic horizontal fit scaling.
   - Use `.conv` / `.conv-msg--user` / `.conv-msg--assistant` / `.conv-msg--system` for qualitative LLM/agent transcript slides.
   - Group Overview tiles with `data-chapter`, enable an optional quiet bottom track with `data-chapter-bar` on `#deck` or `<html>`, and use `.toc-list` for self-highlighting agenda slides.
5. **Embed live full-bleed web apps inside a deck:**
   - Use `<section class="slide is-embed" data-hide-progress>` with an `.embed-placeholder` (rendered in Overview, Presenter thumbnails, PNG export, and Print) plus `<iframe class="embed-stage" data-src="https://..."></iframe>`.
   - Same-origin iframes relay keydowns automatically; cross-origin embeds recover keyboard focus cleanly unless marked `data-preserve-keyboard="false"`. Hover top-right (or press `Cmd+[` / `Cmd+]` in `Cue.app`) to advance anytime.
6. **Verify before shipping:**
   - Run `impeccable detect --json <deck.html>` (target `[]`).
   - Verify `0` em dashes (`\u2014`), `0` console/page errors, `0` overflows, and `0` SVG text overlaps in headless Playwright across `1280x720` and `1920x1080` in both light and dark themes, plus Overview (`o`), Presenter Console (`?presenter=1`), live annotation/zoom sync, and 2x PNG copy (`Shift+C`).
   - Visually inspect rendered screenshots before calling any slide done.
7. **Review against conference craft (`docs/talk-craft-research.md`):**
   - Critique narrative pacing, empowerment promise, fence against adjacent talks, primitive orthogonality, operational honesty, and Row-12 shareability using the Winston, Cantrill, Hickey, Victor/Willison, Horthy/Grove, and swyx/Holman lenses.
8. **Present cleanly on macOS:**
   - Double-click `stage/Cue.app` to open the GUI Launcher or run `stage/cue <deck.html> [--presenter]`.
   - Audit decks headlessly with `stage/cue check <deck.html>` or connect `mcp/bin/cue-mcp.mjs` to inspect, screenshot, and live-drive `Cue.app`.
   - Use `l`/`d`/`h`/`i`/`b` in-deck, `Ctrl+Option+L/D/I/X/B/Return` over external live demos, and hover top-right (or press `Cmd+K`) for the floating Stage Bar.
