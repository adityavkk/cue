# DeckStage Native macOS Presenter

Tiny native macOS stage runtime (zero third-party dependencies, pure Swift + AppKit + WebKit + Carbon + IOKit + QuartzCore) for presenting HTML slide decks without browser toolbars or the macOS menu bar, featuring a double-clickable GUI Launcher, hover-revealed floating Stage Bar, display-sleep prevention, HDMI hot-plug recovery, and a zero-permission native live-demo overlay.

## Build

```bash
./build.sh
```

Compiles `DeckStage.app` (`arm64` macOS) and creates a `./deckstage` CLI launcher.

Optionally symlink onto your PATH:

```bash
ln -sf "$(pwd)/deckstage" /usr/local/bin/deckstage
```

## Usage

### GUI Launcher (no CLI required)

Double-click `DeckStage.app` (or copy it to `~/Applications/` and launch from Spotlight):

- Paste any deck URL, pick a local HTML file with **Choose File…** (or drag any `.html` file onto `DeckStage.app`), or click a recent deck.
- Pick a display and toggle **Open Presenter Console** or **Start windowed**.
- Press `Return` or click **Present**.

### CLI

```bash
# Single screen, zero OS bar, zero browser chrome:
./deckstage https://adityavkk.github.io/deckstage/kit/starter/

# Local offline deck:
./deckstage ../kit/starter/index.html

# Dual screen (Audience Stage on external display + synced Presenter Console on laptop):
./deckstage ../kit/starter/index.html --presenter

# List connected displays (with stable CGDirectDisplayIDs) or pick one explicitly:
./deckstage --list-screens
./deckstage ../kit/starter/index.html --screen 1
```

## Native Reliability & Live-Demo Overlay

- **Display sleep prevention (`IOPMAssertion`):** Acquires `kIOPMAssertionTypePreventUserIdleDisplaySleep` while running and releases it cleanly on quit.
- **HDMI / USB-C hot-plug recovery (`CGDirectDisplayID`):** Tracks the audience display by hardware ID across `didChangeScreenParametersNotification`; parks safely on disconnect so the Presenter Console stays usable, and auto-restores the projector on reconnect.
- **Multi-screen Stage Lock (`StageScene`):** In dual-screen presenter mode, the Audience Stage stays locked above the projector menu bar even when you click another app on your laptop; lowers cleanly when yielding to an external demo, and restores full OS chrome on `Cmd+Tab` in 1-screen mode.
- **Zero-permission live-demo overlay (`OverlayPanel` + Carbon global hotkeys):** Draw, laser-point, spotlight, or drop a native black curtain directly over any external terminal, IDE, or browser demo without macOS Accessibility or Screen Recording prompts.

## Controls & Shortcuts

- **Hover top-right corner** (or `Cmd + K`): reveal the floating **Stage Bar** (`←`, `→`, `Overview`, `Presenter`, `Notes`, `Theme`, and `Menu ▾` with quick toggles for Laser, Draw, Spotlight, Black Curtain, Copy PNG, embed reload/open, and external demo handoff).
- `Cmd + L`: open the Deck Launcher to switch decks, files, or displays
- `Cmd + [` / `Cmd + ]`: previous / next slide (works even when focus is inside an embedded `<iframe>`)
- `Arrow keys` / `Space` / Clicker: advance and step back (`Up` / `Down` jump whole slides)
- `l` / `d` / `h` / `i` / `1-4` / `Cmd+Z` / `x` / `b` or `.`: in-deck Laser, Pen, Highlighter, Spotlight, ink colors, undo, clear, and Black Curtain
- `Ctrl + Option + L / D / I / X / B / Return`: global live-demo overlay laser, draw (`Shift` arrow, `Opt` box), spotlight, clear ink, native black curtain, and return to slides
- `Cmd + Shift + F`: toggle zero-chrome stage mode vs. regular window
- `Cmd + P`: open or focus synced Presenter Console
- `Cmd + D`: move Audience Stage to next display
- `Cmd + R`: reload deck
- `Cmd + O`: open deck URL in default browser
- `Cmd + Tab`: switch cleanly to another app (automatically restores OS menu bar and Dock in 1-screen mode)
- `Cmd + Q`: quit DeckStage
