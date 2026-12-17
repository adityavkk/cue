---
name: deckstage
description: "Author, animate, review, and present Longhand HTML slide decks using the DeckStage kit, Diagram Reference archetypes, talk-craft playbook, and native macOS presenter."
---

# DeckStage Authoring Skill

Use this skill when building or reviewing a conference keynote or technical talk using Aditya's custom HTML presentation system.

## Stack layout

- `kit/` — Reusable Longhand Monograph Spread deck engine (`tokens.css`, `deck.css`, `diagrams.css`, `deck.js`, self-hosted `fonts/`, and 6-slide `starter/` including a full-bleed `fleacircus.dev` embed slide).
- `stage/` — Native macOS Swift `WKWebView` presenter (`DeckStage.app`) with a double-clickable GUI Launcher, hover-revealed floating Stage Bar, and true 1-screen and 2-screen zero-chrome presenting.
- `references/decks/diagrams/` — 29-slide Diagram Reference deck (ten archetypes, process-strip engine, full-bleed live embed archetype, SVG generators, motion contract).
- `docs/DESIGN.md` — Longhand Monograph Spread design rules.
- `docs/talk-craft-research.md` — 7-Rule "Super Green" Talk Playbook and 6-persona conference deck reviewer rubric.

## Authoring workflow

1. **Start from `kit/starter/index.html`:** Copy `kit/starter/` or link directly to `kit/tokens.css`, `kit/deck.css`, `kit/diagrams.css`, and `kit/deck.js`. Every `<section class="slide">` declares `data-part`, `data-title`, and `data-notes`.
2. **Enforce Longhand rules (`docs/DESIGN.md`):**
   - One serif family (`Piazzolla`) outside code; `Go Mono` only for `code`, `pre`, `kbd`.
   - Mineral-stone paper (`--paper`), iron-pine ink (`--ink`), fjord steel (`--data-2`) inside figures, fault red (`--alert`) strictly on faults, botanical spruce (`--signal`) strictly on interactive controls (never inside figures).
   - Zero decorative chrome: no cards, drop shadows, rounded pills, uppercase tracked eyebrows, middle dots, or em dashes.
   - Editorial density: keep projection slides crisp (target 25 to 35 visible words per slide outside matrices; speak the prose from `data-notes`).
3. **Follow the causal motion contract (`kit/diagrams.css` and `references/decks/diagrams/`):**
   - Base CSS is always the settled final frame; animations only add the way in.
   - Use `.s0` for entry motion, `<g class="fragment f1"></g>` + `.st.s1`..`.s4` for click steps, `.dN` for dimming prior context, and `.xN` for state swaps.
   - Animate dotted lines (`.l-dot-exec`) with `.a-fade`, never `.a-draw` (which overrides `stroke-dasharray`).
4. **Verify before shipping:**
   - Run `impeccable detect --json <deck.html>` (target `[]`).
   - Verify `0` em dashes (`\u2014`) and `0` console/page errors, `0` overflows, and `0` SVG text overlaps in headless Playwright across `1280x720` and `1920x1080` in both light and dark themes, plus Overview (`o`) and Presenter Console (`?presenter=1`).
   - Visually inspect rendered screenshots before calling any slide done.
5. **Review against conference craft (`docs/talk-craft-research.md`):**
   - Critique narrative pacing, empowerment promise, fence against adjacent talks, primitive orthogonality, operational honesty, and Row-12 shareability using the Winston, Cantrill, Hickey, Victor/Willison, Horthy/Grove, and swyx/Holman lenses.
6. **Embed live full-bleed web apps inside a deck:**
   - Use `<section class="slide is-embed" data-hide-progress>` with an `.embed-placeholder` (rendered in Overview, Presenter thumbnails, and Print) plus `<iframe class="embed-stage" data-src="https://..."></iframe>` (lazy-loaded on arrival).
   - Hover the top-right corner (or press `Cmd+[` / `Cmd+]` in `DeckStage.app`) to advance past an embedded page even after clicking inside it.
7. **Present cleanly on macOS:**
   - Double-click `stage/DeckStage.app` to open the GUI Launcher (paste URL, pick HTML file, pick display, toggle Presenter Console), or run `stage/deckstage <deck.html> [--presenter]`.
   - Hover the top-right corner (or press `Cmd+K`) anytime on stage to reveal the floating Stage Bar.
