# cue-mcp

Zero-dependency [Model Context Protocol (MCP)](https://modelcontextprotocol.io) server and standalone `cue-check` auditor CLI for **Cue** HTML presentation decks.

- **Zero `npm install` required** — pure Node.js ESM (`>= 18`, native `WebSocket` on Node `22+` with pure-Node RFC 6455 fallback).
- **Direct CDP browser automation** — auto-discovers local Google Chrome, Brave, Chromium, Microsoft Edge, or cached Playwright/Puppeteer Chromium binaries, serving decks over a temporary `127.0.0.1:0` static HTTP server (automatically resolving relative `../` shared assets like `../tokens.css` and `../../favicon.svg`).
- **Dual stdio framing** — supports both newline-delimited JSON-RPC 2.0 (MCP `2024-11-05` / `2025-03-26` / `2025-06-18`) and `Content-Length` framing.
- **Live `Cue.app` control** — drives a running `Cue.app` stage window over its authenticated local loopback IPC contract.

---

## Setup for AI Coding Clients

Replace `/abs/path/to/cue/mcp/bin/cue-mcp.mjs` with the absolute path to `mcp/bin/cue-mcp.mjs` on your machine.

### T3 Code

Register `cue-mcp` in T3 Code's MCP server configuration (or via T3 Code settings):

```json
{
  "mcpServers": {
    "cue": {
      "command": "node",
      "args": ["/abs/path/to/cue/mcp/bin/cue-mcp.mjs"]
    }
  }
}
```

### Claude Code

```bash
claude mcp add cue -- node /abs/path/to/cue/mcp/bin/cue-mcp.mjs
```

Or add to `.mcp.json` / `~/.claude.json`:

```json
{
  "mcpServers": {
    "cue": {
      "command": "node",
      "args": ["/abs/path/to/cue/mcp/bin/cue-mcp.mjs"]
    }
  }
}
```

### OpenAI Codex CLI

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.cue]
command = "node"
args = ["/abs/path/to/cue/mcp/bin/cue-mcp.mjs"]
```

### Cursor

Add to `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global):

```json
{
  "mcpServers": {
    "cue": {
      "command": "node",
      "args": ["/abs/path/to/cue/mcp/bin/cue-mcp.mjs"]
    }
  }
}
```

### Optional Environment Variables

| Variable | Purpose |
| --- | --- |
| `CUE_BROWSER_PATH` (or `CHROME_PATH`, `CHROMIUM_PATH`) | Explicit path to Chrome, Brave, Chromium, or Edge binary |
| `CUE_STAGE_INFO_PATH` | Override path to `stage.json` (defaults to `~/Library/Caches/Cue/stage.json`) |

---

## MCP Tools Reference

| Tool | Arguments | Description |
| --- | --- | --- |
| `list_decks` | `rootDir?` | Recursively discovers Cue/Longhand HTML decks (`.deck` + `.slide`, ignoring `node_modules`, `.git`, `.tmp`) and reports paths, titles, slide counts, and `notes.md` sidecar presence. |
| `get_outline` | `deckPath` | Non-destructively parses every `<section class="slide">` and returns `slideNumber`, `dataId`, `slug`, `title`, `part`, `chapter`, `appendix`, `fragmentCount`, `hasVideo`, `hasEmbed`, merged speaker `notes`, and main vs. appendix counts. |
| `get_slide` | `deckPath`, `slide` | Returns full parsed metadata, current speaker notes, and raw `<section class="slide">...</section>` HTML for a single slide (by 1-based number, `data-id`, or derived slug). |
| `update_notes` | `deckPath`, `updates`, `target?` | Atomically updates speaker notes for one or more `{ slide, notes }` entries into HTML `data-notes="..."` (properly entity-escaped, `"html"` default) or a sibling `notes.md` (`"sidecar"`). |
| `reorder_slides` | `deckPath`, `order` | Validates a complete permutation of all slides (1-based numbers or `data-id`s so no slides are ever dropped), reorders `<section class="slide">` blocks cleanly, and updates `notes.md` if present. |
| `check_deck` | `deckPath`, `viewport?`, `theme?`, `includeSteps?` | Launches headless Chromium over local HTTP and checks every slide (and optionally every build step) for horizontal/vertical overflow, broken images, HTTP `>= 400` / network failures, `console.error`, uncaught `pageerror`, duplicate `data-id`s, missing speaker notes, and self-hosted `Piazzolla` / `Go Mono` font loading. |
| `screenshot_slides` | `deckPath`, `slides?`, `outputDir?`, `theme?`, `width?`, `height?`, `deviceScaleFactor?`, `includeSteps?`, `returnImages?` | Captures high-DPI PNG screenshots (default `1920x1080` `@2x`) in settled state or across build steps, writes PNGs to `outputDir`, and attaches MCP `image/png` content blocks when `returnImages: true` and captured count `<= 6`. |
| `goto_slide` | `slide`, `step?` | Jumps a running `Cue.app` window to the specified slide (and optional 0-based build step). |
| `stage_control` | `cmd`, `slide?`, `step?`, `theme?` | Sends a live stage command (`goto`, `next`, `prev`, `reload`, `theme`, `laser`, `pen`, `highlighter`, `spotlight`, `curtain`, `clearInk`, `overview`, `notes`) to a running `Cue.app`. |
| `stage_status` | `{}` | Queries a running `Cue.app` via `GET /status` for current URL, slide, step, totalSlides, theme, curtain state, and `presenterOpen`. |

---

## Standalone CLI (`cue-check`)

Audit any Cue deck directly from the terminal or CI without running an MCP client:

```bash
# Audit starter deck at default 1280x720 light theme
node mcp/bin/cue-check.mjs kit/starter/index.html

# Audit dark theme across every fragment build step
node mcp/bin/cue-check.mjs kit/starter/index.html --theme dark --steps

# Audit and export high-DPI 1920x1080 screenshots
node mcp/bin/cue-check.mjs kit/starter/index.html --screenshots /tmp/cue-shots

# Machine-readable JSON output for scripts/CI
node mcp/bin/cue-check.mjs kit/starter/index.html --viewport 1920x1080 --json
```

**Exit codes:**
- `0` — Audit passed (`errorCount === 0`; warnings do not fail the exit code).
- `1` — One or more audit errors detected (overflow, broken image, HTTP error, console/page error, duplicate `data-id`, or font load error).
- `2` — Invalid CLI flags or runtime error (e.g. deck file not found).

---

## Live `Cue.app` IPC Contract

When `Cue.app` is running, it writes its loopback IPC session metadata to:

```text
~/Library/Caches/Cue/stage.json
```

Expected schema:

```json
{
  "pid": 12345,
  "port": 54321,
  "token": "random-bearer-secret",
  "url": "http://127.0.0.1:54320/index.html",
  "presenter": true
}
```

Before sending any request, `cue-mcp` checks that `pid` is alive (`process.kill(pid, 0)`) and authenticates strictly against `127.0.0.1:<port>` with `Authorization: Bearer <token>`:

- `GET /status` — Returns `{ url, slide, step, totalSlides, theme, curtain, presenterOpen }`.
- `POST /command` — Sends JSON `{ cmd, slide?, step?, theme? }` where `cmd` is one of `goto`, `next`, `prev`, `reload`, `theme`, `laser`, `pen`, `highlighter`, `spotlight`, `curtain`, `clearInk`, `overview`, `notes`.

If `Cue.app` is not running or `stage.json` holds a stale PID, `stage_status`, `goto_slide`, and `stage_control` return a clean message indicating no active Cue stage session was found.

---

## Running Tests

```bash
node --test mcp/test/mcp.test.mjs
```
