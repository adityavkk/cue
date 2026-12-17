# DeckStage

A complete custom HTML presentation system: separate pure static HTML slide decks from the native macOS stage runtime, paired with the Longhand design system, explanatory diagram reference deck, and conference talk craft guides.

Live hub: `https://adityavkk.github.io/deckstage/`

## What is inside

| Path | What it provides |
|---|---|
| [`stage/`](stage/) | Tiny native macOS Swift `WKWebView` presenter (`DeckStage.app`, ~130 KB, zero dependencies) using AppKit's `[.hideMenuBar, .hideDock]` for true Keynote-grade 1-screen and 2-screen presenting, with automatic browser handoff for external links and `Cmd+Tab` chrome restoration. |
| [`kit/`](kit/) | Reusable Longhand Monograph Spread slide engine (`tokens.css`, `deck.css`, `diagrams.css`, `deck.js`), self-hosted `Piazzolla` and `Go Mono` fonts, and a runnable 5-slide [`starter/`](kit/starter/) deck with live Overview (`o`), synced Presenter Console (`w` / `?presenter=1`), causal click steps, multi-video playback, and 16:9 PDF print. |
| [`references/decks/diagrams/`](references/decks/diagrams/) | Merged 28-slide Diagram Reference deck (originally `adityavkk/references`): palette, semantic object vocabulary, line roles, causal motion contract, ten archetypes, process-strip engine, and SVG generators (`src/build.mjs`). |
| [`docs/`](docs/) | [`DESIGN.md`](docs/DESIGN.md) (Longhand Monograph Spread design rules), [`talk-craft-research.md`](docs/talk-craft-research.md) (7-Rule conference talk playbook + 6-persona review rubric), and [`SKILL.md`](docs/SKILL.md) (reusable agent authoring skill). |

## Quick start

### 1. Build the native macOS presenter (`stage/`)

```bash
cd stage
./build.sh
# Optional: put deckstage on your PATH
ln -sf "$(pwd)/deckstage" /usr/local/bin/deckstage
```

Present any local HTML deck or live URL with zero browser bars and zero OS menu bar:

```bash
# Single screen, zero OS bar, zero browser chrome:
deckstage https://adityavkk.github.io/deckstage/kit/starter/
deckstage kit/starter/index.html

# Dual screen (zero-chrome Audience Stage on projector + synced Presenter Console on laptop):
deckstage kit/starter/index.html --presenter
```

### 2. Author a new Longhand HTML deck (`kit/`)

Copy `kit/starter/` or link directly to `kit/tokens.css`, `kit/deck.css`, `kit/diagrams.css`, and `kit/deck.js`. The runtime auto-mounts the progress hairline, visual miniature Overview (`o`), notes drawer (`s`), quiet fullscreen trigger (`f`), and synced Presenter Console (`w` / `?presenter=1`).

### 3. Keyboard shortcuts

| Key | Action |
|---|---|
| `→` / `Space` / Click | Advance click step, then slide (`Shift+→` skips steps) |
| `←` / `Backspace` | Step back (`Shift+←` previous slide settled) |
| `o` | Visual 16:9 miniature Overview |
| `w` / `Shift+P` | Open synced Presenter Console (`?presenter=1`) |
| `s` | Toggle inline speaker notes drawer |
| `t` | Toggle Light / Dark theme (synced across windows) |
| `r` | Replay current slide entry motion |
| `f` | Browser fullscreen (auto-hidden inside `DeckStage.app`) |
| `Cmd+Shift+F` / `Cmd+P` / `Cmd+D` | In `DeckStage.app`: toggle stage mode, open Presenter Console, move to next display |
