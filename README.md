# DeckStage

A complete custom HTML presentation system: separate pure static HTML slide decks from the native macOS stage runtime, paired with the Longhand design system, explanatory diagram reference deck, live annotation/overlay engine, research-talk primitives, and conference talk craft guides.

Live hub: `https://adityavkk.github.io/deckstage/`

## What is inside

| Path | What it provides |
|---|---|
| [`stage/`](stage/) | Native macOS Swift `WKWebView` presenter (`DeckStage.app`, zero third-party dependencies) with a GUI Launcher, hover-revealed floating Stage Bar (`Cmd+K`), Keynote-grade `[.hideMenuBar, .hideDock]` lock on 1 or 2 screens, `IOPMAssertion` display-sleep prevention, `CGDirectDisplayID` HDMI hot-plug recovery, zero-permission native CoreGraphics live-demo overlay (`Ctrl+Option+L/D/I/X/B/Return`), and automatic browser handoff for external links. |
| [`kit/`](kit/) | Reusable Longhand Monograph Spread slide engine (`tokens.css`, `deck.css`, `diagrams.css`, `deck.js`), self-hosted `Piazzolla` and `Go Mono` fonts, and a runnable 8-slide [`starter/`](kit/starter/) deck (7 main + 1 `data-appendix`) with geometry-locked Presenter Console (`w`), Laser + group-fading ink (`l`), calligraphic Pen (`d`), Highlighter (`h`), Spotlight + DOM snap (`i`), Black Curtain (`b`/`.`), click-to-zoom figures (synced), numeric Q&A slide jump, Copy Slide as 2x PNG (`Shift+C`), floating footnotes/citations, auto-fitting display math, Longhand LLM conversation traces, chapters, full-bleed embeds, and 16:9 PDF print. |
| [`references/decks/diagrams/`](references/decks/diagrams/) | Merged 29-slide Diagram Reference deck: palette, semantic object vocabulary, line roles, causal motion contract, eleven archetypes (including full-bleed live webpage embeds), process-strip engine, and SVG generators (`src/build.mjs`). |
| [`docs/`](docs/) | [`DESIGN.md`](docs/DESIGN.md) (Longhand Monograph Spread design rules), [`talk-craft-research.md`](docs/talk-craft-research.md) (7-Rule conference talk playbook + 6-persona review rubric), [`custom-presentation-research.md`](docs/custom-presentation-research.md) (architecture research, geometry benchmarks, and Colloquium audit), and [`SKILL.md`](docs/SKILL.md) (reusable agent authoring skill). |

## Quick start

### 1. Build the native macOS presenter (`stage/`)

```bash
cd stage
./build.sh
# Optional: put deckstage on your PATH
ln -sf "$(pwd)/deckstage" /usr/local/bin/deckstage
```

Double-click `stage/DeckStage.app` for the GUI Launcher, or present from the CLI with zero browser bars and zero OS menu bar:

```bash
# Single screen, zero OS bar, zero browser chrome:
deckstage https://adityavkk.github.io/deckstage/kit/starter/
deckstage kit/starter/index.html

# Dual screen (zero-chrome Audience Stage on projector + synced Presenter Console on laptop):
deckstage kit/starter/index.html --presenter
```

### 2. Author a new Longhand HTML deck (`kit/`)

Copy `kit/starter/` or link directly to `kit/tokens.css`, `kit/deck.css`, `kit/diagrams.css`, and `kit/deck.js`. The runtime auto-mounts the progress hairline, hover Stage Menu (`m`), visual miniature Overview (`o`), notes drawer (`s`), quiet fullscreen trigger (`f`), stage annotation/curtain overlays, and geometry-locked Presenter Console (`w` / `?presenter=1`).

### 3. Keyboard shortcuts

| Key | Action |
|---|---|
| `→` / `Space` / Click | Advance click step, then slide (`Shift+→` skips steps) |
| `←` / `Backspace` | Step back (`Shift+←` previous slide settled) |
| `↓` / `↑` | Jump whole slides (fully revealed, skipping fragments) |
| `0`–`9` (+ `Enter` or 700 ms) | Numeric Q&A slide jump when tools are off (when drawing, `1`–`4` pick ink color) |
| `l` / `d` / `h` / `i` | Laser + group-fading ink / Pen / Highlighter / Spotlight (click element to snap; `[`/`]` or wheel resizes) |
| `Shift+drag` / `Opt+drag` | Arrow / rounded box while drawing; `Cmd+Z` undo, `x` clear slide ink, `Esc` reset |
| `b` / `.` | Black Curtain (Logitech clicker compatible; dims Presenter preview with warning banner) |
| Click figure `<img>` | FLIP zoom figure full-screen (synced from Presenter Console to Audience Stage) |
| `Shift+C` | Copy current slide as a 2x retina PNG (including persistent ink) |
| `o` | Visual 16:9 miniature Overview (grouped by `data-chapter`) |
| `w` / `Shift+P` | Open synced Presenter Console (`?presenter=1`) or focus Audience in native DeckStage |
| `s` / `t` / `r` / `m` / `f` | Notes drawer / Dark-Light theme / Replay slide / Stage Menu (or video mute) / Fullscreen |
| `Ctrl+Opt+L/D/I/X/B/Return` | In `DeckStage.app`: zero-permission native laser, draw, spotlight, clear, curtain, and return over any live demo |
| `Cmd+K` / `Cmd+L` / `Cmd+[/]` | In `DeckStage.app`: floating Stage Bar, GUI Launcher, previous/next slide escaping iframes |
| `Cmd+Shift+F` / `Cmd+P` / `Cmd+D` | In `DeckStage.app`: toggle stage lock, open Presenter Console, move to next display |
