# DeckStage Native macOS Presenter

Tiny native macOS stage runtime (zero third-party dependencies, pure Swift + AppKit + WebKit) for presenting HTML slide decks without browser toolbars or the macOS menu bar — with a double-clickable GUI Launcher and a hover-revealed floating Stage Bar.

## Build

```bash
./build.sh
```

Compiles `DeckStage.app` (`arm64` macOS, AppKit + WebKit) and creates a `./deckstage` CLI launcher.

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

# List connected displays or pick one explicitly:
./deckstage --list-screens
./deckstage ../kit/starter/index.html --screen 1
```

## Controls & Shortcuts

- **Hover top-right corner** (or `Cmd + K`): reveal the floating **Stage Bar** (`←`, `→`, `Overview`, `Presenter`, `Notes`, `Theme`, and `Menu ▾`). Invisible at rest; floats cleanly even above full-bleed embedded iframes.
- `Cmd + L`: open the Deck Launcher to switch decks, files, or displays
- `Cmd + [` / `Cmd + ]`: previous / next slide (works even when focus is inside an embedded `<iframe>`)
- `Arrow keys` / `Space` / Clicker: advance and step back
- `Cmd + Shift + F`: toggle zero-chrome stage mode vs. regular window
- `Cmd + P`: open or focus synced Presenter Console
- `Cmd + D`: move Audience Stage to next display
- `Cmd + R`: reload deck
- `Cmd + O`: open deck URL in default browser
- `Cmd + Tab`: switch cleanly to another app (automatically restores OS menu bar and Dock)
- `Cmd + Q`: quit DeckStage
