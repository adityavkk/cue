#!/usr/bin/env node
import { closeAllBrowsers } from '../lib/browser.mjs'
import { startStdioServer } from '../lib/mcp-server.mjs'

let shuttingDown = false
async function shutdown(code = 0) {
  if (shuttingDown) return
  shuttingDown = true
  try {
    await closeAllBrowsers()
  } catch {}
  process.exit(code)
}

process.on('SIGINT', () => {
  shutdown(0)
})
process.on('SIGTERM', () => {
  shutdown(0)
})

const { done } = startStdioServer()
done.then(() => shutdown(0)).catch((err) => {
  process.stderr.write(`cue-mcp fatal error: ${err?.stack || err}\n`)
  shutdown(1)
})
