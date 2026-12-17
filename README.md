<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/logo-dark.svg">
    <img src="./assets/logo.svg" alt="Cue logo" width="60" height="60">
  </picture>
</p>

<h1 align="center">Cue</h1>

<p align="center">
  <strong>Pure HTML slides. A native macOS stage.</strong><br>
  Zero-dependency presentation runtime, floating live-annotation tools, native Swift presenter, and an MCP server for AI agents.
</p>

<p align="center">
  <a href="https://adityavkk.github.io/cue/kit/starter/">Live Demo</a> ·
  <a href="https://adityavkk.github.io/cue/">Hub</a> ·
  <a href="https://adityavkk.github.io/cue/references/decks/diagrams/">Diagram Reference</a> ·
  <a href="docs/DESIGN.md">Design System</a> ·
  <a href="mcp/README.md">MCP Server</a>
</p>

<br>

<p align="center">
  <img src="./assets/preview/hero-draw.png" alt="Cue slide with research figure, conversation trace, footnotes, and floating draw sidebar" width="100%">
</p>

---

## Why Cue

- **Plain HTML, zero build step.** Slides are ordinary static HTML and CSS files—easy to version in Git, open directly in any browser, or edit alongside an AI coding agent.
- **Native macOS stage (`Cue.app`).** A tiny Swift `WKWebView` presenter with zero third-party dependencies: hides the menu bar and Dock, prevents sleep, recovers HDMI hot-plugs, and overlays laser/ink over any Mac app with **zero OS permissions**.
- **Built for live technical & research talks.** Subtle floating draw sidebar (laser, pen, highlighter, shapes, stroke eraser), geometry-locked Presenter Console, click-to-zoom figures, framed live webpage embeds, and 16:9 PDF export.

---

## Quick Start

### 1. Open in any browser

No install needed—open [`kit/starter/index.html`](kit/starter/index.html) directly or try the [live starter deck](https://adityavkk.github.io/cue/kit/starter/).

### 2. Install `Cue.app` and the `cue` CLI (macOS)

```bash
git clone https://github.com/adityavkk/cue.git
cd cue/stage && ./build.sh

# Optional: install into Applications and put `cue` on your PATH
cp -R Cue.app ~/Applications/Cue.app
ln -sf "$(pwd)/cue" ~/.local/bin/cue
```

### 3. Present or audit

```bash
cue kit/starter/index.html              # Single screen, zero chrome
cue kit/starter/index.html --presenter  # Projector stage + synced laptop console
cue https://adityavkk.github.io/cue/kit/starter/
cue check kit/starter/index.html        # Audit overflow, fonts, images & console errors
```

Or double-click **`Cue.app`** to open the Deck Launcher.

---

## Highlights

### Geometry-Locked Presenter Console (`w`)

Your laptop preview locks to the projector's exact aspect ratio and resolution, keeping synced laser pointers, drawings, figure zoom, and spotlights pixel-accurate across screens—paired with a talk timer, wall clock, and speaker notes.

<p align="center">
  <img src="./assets/preview/presenter.png" alt="Cue Presenter Console showing current slide, next slide, annotation toolbar, timer, and speaker notes" width="100%">
</p>

### Framed Live Webpage Embeds

Embed interactive demos or webpages directly inside a slide. A subtle `10 px` stage mat and quiet bottom pill keep the deck-vs-page boundary clear, let you draw right over the live page, reset after clicking links, and press `Esc` anytime to return to Cue controls.

<p align="center">
  <img src="./assets/preview/embed.png" alt="Framed live webpage embedded inside a Cue slide with subtle bottom control pill" width="100%">
</p>

### Subtle Floating Draw Sidebar (`d`)

Press `d`, `l`, `h`, `e`, or `a` (or click **Draw** on the Stage Bar) to summon a quiet vertical rail along the left edge—complete with **Laser**, **Pen**, **Highlighter**, **Stroke Eraser**, **Arrow**, **Box**, **Circle**, **Spotlight**, four Longhand ink colors, **Undo** (even restores erased or cleared ink), and **Clear**. It dims while you drag and disappears completely on `Esc`.

---

## Agent-Native (`cue-mcp`)

Cue ships a zero-dependency Node.js MCP server (`node >= 20`, no `npm install`) so Claude Code, Codex, Cursor, or T3 Code can inspect outlines, edit speaker notes, reorder slides, run headless visual audits, capture high-DPI screenshots, and live-drive an open `Cue.app` window.

```json
{
  "mcpServers": {
    "cue": {
      "command": "node",
      "args": ["/path/to/cue/mcp/bin/cue-mcp.mjs"]
    }
  }
}
```

See [`mcp/README.md`](mcp/README.md) for all tools and client snippets.

---

## Shortcuts

| Key | Action |
|---|---|
| `→` / `Space` / Click | Next step or slide (`↓` / `↑` skip whole slides) |
| `0`–`9` + `Enter` | Jump to any slide number during Q&A |
| `l` · `d` · `h` · `e` | Laser · Pen · Highlighter · Stroke Eraser (opens draw sidebar) |
| `a` · `r` · `c` | Arrow · Box · Circle *(hold `Shift` for square / circle while drawing)* |
| `1`–`4` · `⌘Z` · `x` | Pick ink color · Undo *(restores erases/clears)* · Clear slide ink |
| `i` | Spotlight *(click an element to snap; scroll or `[`/`]` to resize)* |
| `b` or `.` | Black curtain *(works with Logitech clickers)* |
| `o` · `w` · `s` · `t` | Overview · Presenter Console · Speaker Notes · Dark / Light theme |
| `Shift+C` | Copy current slide as a 2× retina PNG (including ink) |
| `Esc` | Exit tools / curtain, or reclaim Cue focus from an embedded webpage |

<details>
<summary><strong>macOS Cue.app &amp; global live-demo shortcuts</strong></summary>

<br>

| Shortcut | Action |
|---|---|
| `⌘K` / Hover top-right | Show floating Stage Bar |
| `⌘L` | Open Deck Launcher |
| `⌘[` / `⌘]` | Previous / Next slide *(escapes focused iframes)* |
| `⌘⇧F` · `⌘P` · `⌘D` | Toggle zero-chrome stage · Open Presenter Console · Move to next display |
| `⌃⌥L` · `⌃⌥D` · `⌃⌥I` | Native laser, draw sidebar, or spotlight over **any** Mac app *(zero OS permissions)* |
| `⌃⌥X` · `⌃⌥B` · `⌃⌥↩` | Clear native ink · Black curtain · Return to slides |

</details>

---

## Inside the Repo

| Folder | Contents |
|---|---|
| [`kit/`](kit/) | Static Longhand slide runtime (`deck.js`, `deck.css`, `tokens.css`), self-hosted fonts, and the runnable [`starter/`](kit/starter/) deck |
| [`stage/`](stage/) | Native macOS Swift `WKWebView` presenter (`Cue.app`) and `cue` CLI |
| [`mcp/`](mcp/) | Zero-dependency MCP server (`cue-mcp`) and standalone headless auditor (`cue check`) |
| [`references/`](references/) | 29-slide [Diagram Reference](https://adityavkk.github.io/cue/references/decks/diagrams/) deck and SVG generators |
| [`docs/`](docs/) | [Design System](docs/DESIGN.md), [Talk Craft Guide](docs/talk-craft-research.md), architecture notes, and agent authoring [`SKILL.md`](docs/SKILL.md) |
