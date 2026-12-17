#!/usr/bin/env node
import path from 'node:path'

import { checkDeck, screenshotSlides } from '../lib/auditor.mjs'
import { closeAllBrowsers } from '../lib/browser.mjs'

function printHelp() {
  process.stdout.write(`cue-check — Standalone Cue HTML deck auditor & screenshot CLI

Usage:
  cue-check <deck.html> [options]

Options:
  --theme <light|dark>     Color theme to audit/capture (default: light)
  --viewport <WxH>         Viewport size for audit, e.g. 1280x720 or 1920x1080 (default: 1280x720)
  --steps                  Audit (and screenshot) every fragment build step
  --screenshots <dir>      Capture high-DPI PNG screenshots into <dir>
  --scale <1|2>            Device scale factor for screenshots (default: 2)
  --json                   Print machine-readable JSON output
  -h, --help               Show this help message

Exit codes:
  0  Audit passed (0 errors)
  1  Audit failed (one or more errors found)
  2  Invalid arguments or runtime error
`)
}

function parseViewport(raw) {
  const m = /^(\d+)x(\d+)$/i.exec(String(raw || '').trim())
  if (!m) {
    throw new Error(`Invalid --viewport "${raw}": expected WxH (e.g. 1280x720 or 1920x1080).`)
  }
  return {
    width: Number.parseInt(m[1], 10),
    height: Number.parseInt(m[2], 10),
  }
}

function parseArgs(argv) {
  const opts = {
    deckPath: null,
    theme: 'light',
    viewport: { width: 1280, height: 720 },
    explicitViewport: false,
    includeSteps: false,
    screenshotsDir: null,
    scale: 2,
    json: false,
    help: false,
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      opts.help = true
      return opts
    }
    if (arg === '--json') {
      opts.json = true
      continue
    }
    if (arg === '--steps') {
      opts.includeSteps = true
      continue
    }
    if (arg === '--theme') {
      const next = argv[++i]
      if (next !== 'light' && next !== 'dark') {
        throw new Error(`Invalid --theme "${next}": expected "light" or "dark".`)
      }
      opts.theme = next
      continue
    }
    if (arg.startsWith('--theme=')) {
      const val = arg.slice('--theme='.length)
      if (val !== 'light' && val !== 'dark') {
        throw new Error(`Invalid --theme "${val}": expected "light" or "dark".`)
      }
      opts.theme = val
      continue
    }
    if (arg === '--viewport') {
      opts.viewport = parseViewport(argv[++i])
      opts.explicitViewport = true
      continue
    }
    if (arg.startsWith('--viewport=')) {
      opts.viewport = parseViewport(arg.slice('--viewport='.length))
      opts.explicitViewport = true
      continue
    }
    if (arg === '--screenshots') {
      const next = argv[++i]
      if (!next) throw new Error('Missing directory path after --screenshots.')
      opts.screenshotsDir = next
      continue
    }
    if (arg.startsWith('--screenshots=')) {
      const val = arg.slice('--screenshots='.length)
      if (!val) throw new Error('Missing directory path after --screenshots=.')
      opts.screenshotsDir = val
      continue
    }
    if (arg === '--scale') {
      const n = Number(argv[++i])
      if (!Number.isFinite(n) || n < 1 || n > 3) {
        throw new Error('Invalid --scale: expected a number between 1 and 3.')
      }
      opts.scale = n
      continue
    }
    if (arg.startsWith('--scale=')) {
      const n = Number(arg.slice('--scale='.length))
      if (!Number.isFinite(n) || n < 1 || n > 3) {
        throw new Error('Invalid --scale: expected a number between 1 and 3.')
      }
      opts.scale = n
      continue
    }
    if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`)
    }
    if (!opts.deckPath) {
      opts.deckPath = arg
    } else {
      throw new Error(`Unexpected extra argument: ${arg}`)
    }
  }

  return opts
}

function formatHumanReport(audit, shots) {
  const lines = []
  const statusTag = audit.pass ? 'PASS' : 'FAIL'
  const slideSummary =
    audit.appendixSlideCount > 0
      ? `${audit.totalSlides} slides (${audit.mainSlideCount} main + ${audit.appendixSlideCount} appendix)`
      : `${audit.totalSlides} slides`

  lines.push(`Cue Deck Audit [${statusTag}]`)
  lines.push(`  Deck:      ${audit.title || path.basename(audit.deckPath)} (${audit.deckPath})`)
  lines.push(`  Slides:    ${slideSummary}${audit.includeSteps ? ' [all build steps]' : ' [settled]'}`)
  lines.push(`  Stage:     ${audit.viewport.width}x${audit.viewport.height} · theme=${audit.theme}`)
  if (audit.fonts?.supported) {
    lines.push(`  Fonts:     Piazzolla=${audit.fonts.piazzolla}, Go Mono=${audit.fonts.goMono}`)
  }
  lines.push(`  Results:   ${audit.errorCount} error(s), ${audit.warningCount} warning(s)`)

  if (audit.deckLevelIssues.length > 0) {
    lines.push('')
    lines.push('Deck-level issues:')
    for (const issue of audit.deckLevelIssues) {
      const prefix = issue.severity === 'error' ? 'ERROR' : 'WARN '
      lines.push(`  [${prefix}] (${issue.code}) ${issue.message}`)
    }
  }

  const slidesWithIssues = audit.slides.filter((s) => s.issues.length > 0)
  if (slidesWithIssues.length > 0) {
    lines.push('')
    lines.push('Slide issues:')
    for (const s of slidesWithIssues) {
      const idLabel = s.dataId ? ` (${s.dataId})` : ''
      lines.push(`  Slide ${s.slideNumber}${idLabel}: ${s.title}`)
      for (const issue of s.issues) {
        const prefix = issue.severity === 'error' ? 'ERROR' : 'WARN '
        lines.push(`    [${prefix}] (${issue.code}) ${issue.message}`)
      }
    }
  } else {
    lines.push('')
    lines.push(`All ${audit.totalSlides} slides passed cleanly.`)
  }

  if (shots) {
    lines.push('')
    lines.push(
      `Screenshots: ${shots.count} PNG(s) saved to ${shots.outputDir} (${shots.viewport.width}x${shots.viewport.height} @${shots.viewport.deviceScaleFactor}x)`,
    )
  }

  return `${lines.join('\n')}\n`
}

async function main() {
  let opts
  try {
    opts = parseArgs(process.argv.slice(2))
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\nRun "cue-check --help" for usage.\n`)
    process.exit(2)
  }

  if (opts.help) {
    printHelp()
    process.exit(0)
  }

  if (!opts.deckPath) {
    process.stderr.write('Error: missing <deck.html> argument.\nRun "cue-check --help" for usage.\n')
    process.exit(2)
  }

  try {
    const audit = await checkDeck({
      deckPath: opts.deckPath,
      viewport: opts.viewport,
      theme: opts.theme,
      includeSteps: opts.includeSteps,
    })

    let shots = null
    if (opts.screenshotsDir) {
      const shotWidth = opts.explicitViewport ? opts.viewport.width : 1920
      const shotHeight = opts.explicitViewport ? opts.viewport.height : 1080
      shots = await screenshotSlides({
        deckPath: opts.deckPath,
        outputDir: opts.screenshotsDir,
        theme: opts.theme,
        width: shotWidth,
        height: shotHeight,
        deviceScaleFactor: opts.scale,
        includeSteps: opts.includeSteps,
        returnImages: false,
      })
      delete shots.imageBlocks
    }

    if (opts.json) {
      const output = shots ? { ...audit, screenshots: shots } : audit
      process.stdout.write(`${JSON.stringify(output, null, 2)}\n`)
    } else {
      process.stdout.write(formatHumanReport(audit, shots))
    }

    process.exit(audit.pass ? 0 : 1)
  } catch (err) {
    process.stderr.write(`cue-check error: ${err?.message || err}\n`)
    process.exit(2)
  } finally {
    await closeAllBrowsers()
  }
}

main()
