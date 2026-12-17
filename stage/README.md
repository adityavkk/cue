# DeckStage Native macOS Presenter

Tiny native macOS stage runtime (~300 lines of Swift, zero third-party dependencies) for presenting HTML slide decks without browser toolbars or the macOS menu bar.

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

## Shortcuts

- `Arrow keys` / `Space` / Clicker: advance and step back
- `Cmd + Shift + F`: toggle zero-chrome stage mode vs. regular window
- `Cmd + P`: open or focus synced Presenter Console
- `Cmd + D`: move Audience Stage to next display
- `Cmd + R`: reload deck
- `Cmd + O`: open deck URL in default browser
- `Cmd + Tab`: switch cleanly to another app (automatically restores OS menu bar and Dock)
- `Cmd + Q`: quit DeckStage
