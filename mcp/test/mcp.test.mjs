import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const MCP_DIR = path.resolve(__dirname, '..')
const REPO_ROOT = path.resolve(MCP_DIR, '..')
const CUE_MCP_BIN = path.join(MCP_DIR, 'bin', 'cue-mcp.mjs')
const CUE_CHECK_BIN = path.join(MCP_DIR, 'bin', 'cue-check.mjs')

const STARTER_DECK = path.join(REPO_ROOT, 'kit', 'starter', 'index.html')
const QCON_DECK = '/Users/mini0/.t3/projects/qcon26/slides/index.html'
const VERIFY_TMP = '/Users/mini0/.t3/projects/qcon26/.tmp/cue-mcp-verify'

function readPngHeader(filePath) {
  const buf = fs.readFileSync(filePath)
  assert.ok(buf.length > 24, `PNG file too small: ${filePath}`)
  assert.equal(buf[0], 0x89)
  assert.equal(buf[1], 0x50)
  assert.equal(buf[2], 0x4e)
  assert.equal(buf[3], 0x47)
  assert.equal(buf[4], 0x0d)
  assert.equal(buf[5], 0x0a)
  assert.equal(buf[6], 0x1a)
  assert.equal(buf[7], 0x0a)
  return {
    bytes: buf.length,
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  }
}

class McpTestClient {
  constructor({ framing = 'newline', env = {} } = {}) {
    this.framing = framing
    this.nextId = 1
    this.pending = new Map()
    this.buffer = Buffer.alloc(0)
    this.stderr = ''

    this.child = spawn(process.execPath, [CUE_MCP_BIN], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, ...env },
    })

    this.child.stderr.on('data', (chunk) => {
      this.stderr += chunk.toString('utf8')
    })

    this.child.stdout.on('data', (chunk) => {
      this.buffer = Buffer.concat([this.buffer, chunk])
      this._drain()
    })

    this.child.on('exit', (code, signal) => {
      for (const req of this.pending.values()) {
        clearTimeout(req.timer)
        req.reject(
          new Error(
            `cue-mcp exited early (code=${code}, signal=${signal}). stderr:\n${this.stderr}`,
          ),
        )
      }
      this.pending.clear()
    })
  }

  _drain() {
    while (this.buffer.length > 0) {
      if (this.framing === 'content-length') {
        const sep = this.buffer.indexOf('\r\n\r\n')
        if (sep < 0) return
        const headers = this.buffer.subarray(0, sep).toString('ascii')
        const m = /content-length\s*:\s*(\d+)/i.exec(headers)
        if (!m) return
        const len = Number.parseInt(m[1], 10)
        const start = sep + 4
        if (this.buffer.length < start + len) return
        const body = this.buffer.subarray(start, start + len).toString('utf8')
        this.buffer = this.buffer.subarray(start + len)
        this._dispatch(JSON.parse(body))
      } else {
        const nl = this.buffer.indexOf(0x0a)
        if (nl < 0) return
        const line = this.buffer.subarray(0, nl).toString('utf8').trim()
        this.buffer = this.buffer.subarray(nl + 1)
        if (line) this._dispatch(JSON.parse(line))
      }
    }
  }

  _dispatch(msg) {
    const req = this.pending.get(msg.id)
    if (!req) return
    this.pending.delete(msg.id)
    clearTimeout(req.timer)
    req.resolve(msg)
  }

  _write(obj) {
    const json = JSON.stringify(obj)
    if (this.framing === 'content-length') {
      const len = Buffer.byteLength(json, 'utf8')
      this.child.stdin.write(`Content-Length: ${len}\r\n\r\n${json}`)
    } else {
      this.child.stdin.write(`${json}\n`)
    }
  }

  notify(method, params = {}) {
    this._write({ jsonrpc: '2.0', method, params })
  }

  request(method, params = {}, timeoutMs = 45000) {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Timeout (${timeoutMs}ms) waiting for ${method}. stderr:\n${this.stderr}`))
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      this._write({ jsonrpc: '2.0', id, method, params })
    })
  }

  async callTool(name, args = {}, timeoutMs = 45000) {
    const res = await this.request('tools/call', { name, arguments: args }, timeoutMs)
    assert.equal(res.error, undefined, `RPC error calling ${name}: ${JSON.stringify(res.error)}`)
    assert.ok(res.result && Array.isArray(res.result.content))
    const textBlock = res.result.content.find((c) => c.type === 'text')
    const parsed = textBlock ? JSON.parse(textBlock.text) : null
    return { raw: res.result, data: parsed }
  }

  async close() {
    if (this.child.exitCode !== null) return
    const exitP = new Promise((resolve) => this.child.once('exit', resolve))
    this.child.stdin.end()
    await Promise.race([exitP, new Promise((r) => setTimeout(r, 4000))])
    if (this.child.exitCode === null) {
      this.child.kill('SIGKILL')
      await exitP
    }
  }
}

function runCueCheckCli(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CUE_CHECK_BIN, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (c) => {
      stdout += c.toString('utf8')
    })
    child.stderr.on('data', (c) => {
      stderr += c.toString('utf8')
    })
    child.on('exit', (code) => {
      resolve({ code, stdout, stderr })
    })
  })
}

function listCueChromePids() {
  try {
    const out = execFileSync('ps', ['-axo', 'pid,command'], { encoding: 'utf8' })
    return out
      .split('\n')
      .filter((line) => line.includes('cue-mcp-chrome-'))
      .map((line) => line.trim())
  } catch {
    return []
  }
}

describe('cue-mcp end-to-end verification', () => {
  before(() => {
    fs.rmSync(VERIFY_TMP, { recursive: true, force: true })
    fs.mkdirSync(VERIFY_TMP, { recursive: true })
  })

  after(() => {
    const lingering = listCueChromePids()
    assert.equal(
      lingering.length,
      0,
      `Expected 0 orphaned cue-mcp Chrome processes, found:\n${lingering.join('\n')}`,
    )
  })

  test('MCP stdio handshake, tools/list, and Content-Length framing support', async () => {
    // Test newline-delimited framing
    const nlClient = new McpTestClient({ framing: 'newline' })
    try {
      const init = await nlClient.request('initialize', {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'test-client', version: '1.0.0' },
      })
      assert.equal(init.result.protocolVersion, '2025-03-26')
      assert.equal(init.result.serverInfo.name, 'cue-mcp')
      assert.ok(init.result.capabilities.tools)

      nlClient.notify('notifications/initialized', {})
      const ping = await nlClient.request('ping', {})
      assert.deepEqual(ping.result, {})

      const listed = await nlClient.request('tools/list', {})
      const toolNames = listed.result.tools.map((t) => t.name).sort()
      assert.deepEqual(toolNames, [
        'check_deck',
        'get_outline',
        'get_slide',
        'goto_slide',
        'list_decks',
        'reorder_slides',
        'screenshot_slides',
        'stage_control',
        'stage_status',
        'update_notes',
      ])
      for (const tool of listed.result.tools) {
        assert.equal(tool.inputSchema.type, 'object')
        assert.ok(tool.description.length > 10)
      }
    } finally {
      await nlClient.close()
    }

    // Test Content-Length framing
    const clClient = new McpTestClient({ framing: 'content-length' })
    try {
      const init = await clClient.request('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'cl-client', version: '1.0.0' },
      })
      assert.equal(init.result.protocolVersion, '2024-11-05')
      const ping = await clClient.request('ping', {})
      assert.deepEqual(ping.result, {})
    } finally {
      await clClient.close()
    }
  })

  test('list_decks, get_outline, and get_slide on starter and qcon26 decks', async () => {
    const client = new McpTestClient()
    try {
      await client.request('initialize', { protocolVersion: '2025-03-26' })

      const listed = await client.callTool('list_decks', { rootDir: REPO_ROOT })
      assert.ok(listed.data.count >= 1)
      const starterFound = listed.data.decks.find((d) => d.path === STARTER_DECK)
      assert.ok(starterFound, 'Starter deck should be discovered')
      assert.equal(starterFound.slideCount, 8)
      assert.equal(starterFound.mainSlideCount, 7)
      assert.equal(starterFound.appendixSlideCount, 1)
      assert.equal(starterFound.hasNotesSidecar, false)

      const starterOutline = await client.callTool('get_outline', { deckPath: STARTER_DECK })
      assert.equal(starterOutline.data.totalSlides, 8)
      assert.equal(starterOutline.data.mainSlideCount, 7)
      assert.equal(starterOutline.data.appendixSlideCount, 1)
      assert.equal(starterOutline.data.slides[1].fragmentCount, 2)
      assert.equal(starterOutline.data.slides[5].hasEmbed, true)
      assert.equal(starterOutline.data.slides[7].appendix, true)

      const slide2 = await client.callTool('get_slide', { deckPath: STARTER_DECK, slide: 2 })
      assert.equal(slide2.data.slideNumber, 2)
      assert.equal(slide2.data.fragmentCount, 2)
      assert.ok(slide2.data.html.startsWith('<section'))
      assert.ok(slide2.data.html.endsWith('</section>'))

      // Address slide by derived slug as well
      const slide2BySlug = await client.callTool('get_slide', {
        deckPath: STARTER_DECK,
        slide: slide2.data.slug,
      })
      assert.equal(slide2BySlug.data.slideNumber, 2)

      // Also verify QCon26 26-slide deck outline
      if (fs.existsSync(QCON_DECK)) {
        const qconOutline = await client.callTool('get_outline', { deckPath: QCON_DECK })
        assert.equal(qconOutline.data.totalSlides, 26)
        assert.ok(qconOutline.data.slides.some((s) => s.hasVideo))
        assert.ok(qconOutline.data.slides.some((s) => s.fragmentCount >= 2))
      }
    } finally {
      await client.close()
    }
  })

  test('update_notes (html + sidecar) and reorder_slides safely mutate temp deck copies', async () => {
    const workDir = path.join(VERIFY_TMP, 'edit-test')
    fs.mkdirSync(workDir, { recursive: true })
    const deckCopy = path.join(workDir, 'index.html')
    const origHtml = fs.readFileSync(STARTER_DECK, 'utf8')
    fs.writeFileSync(deckCopy, origHtml, 'utf8')

    const client = new McpTestClient()
    try {
      await client.request('initialize', { protocolVersion: '2025-03-26' })

      // 1. Update HTML data-notes with special characters & multiline text
      const trickyNote = 'Say "hello" & check <stage> timing.\nSecond line for cue.'
      const upHtml = await client.callTool('update_notes', {
        deckPath: deckCopy,
        target: 'html',
        updates: [{ slide: 1, notes: trickyNote }],
      })
      assert.equal(upHtml.data.updatedCount, 1)
      assert.equal(upHtml.data.target, 'html')

      const afterHtmlUpdate = await client.callTool('get_slide', { deckPath: deckCopy, slide: 1 })
      assert.equal(afterHtmlUpdate.data.notes, trickyNote)
      assert.equal(afterHtmlUpdate.data.notesSource, 'html')
      // Other slides untouched
      const slide3 = await client.callTool('get_slide', { deckPath: deckCopy, slide: 3 })
      assert.ok(slide3.data.notes.includes('asymmetric two-zone'))

      // 2. Write sidecar notes.md
      const sidecarNote = 'Sidecar override for Slide 2.\nWait 3 seconds before clicking.'
      const upSidecar = await client.callTool('update_notes', {
        deckPath: deckCopy,
        target: 'sidecar',
        updates: [{ slide: 2, notes: sidecarNote }],
      })
      assert.equal(upSidecar.data.target, 'sidecar')
      assert.ok(fs.existsSync(path.join(workDir, 'notes.md')))
      const sidecarText = fs.readFileSync(path.join(workDir, 'notes.md'), 'utf8')
      assert.match(sidecarText, /^## Slide 2 \(/m)

      const outlineWithSidecar = await client.callTool('get_outline', { deckPath: deckCopy })
      assert.equal(outlineWithSidecar.data.hasNotesSidecar, true)
      assert.equal(outlineWithSidecar.data.slides[1].notes, sidecarNote)
      assert.equal(outlineWithSidecar.data.slides[1].notesSource, 'sidecar')

      // 3. Invalid reorder permutation must fail cleanly without corrupting file
      const beforeBadReorder = fs.readFileSync(deckCopy, 'utf8')
      const badRes = await client.request('tools/call', {
        name: 'reorder_slides',
        arguments: { deckPath: deckCopy, order: [1, 2, 2, 4, 5, 6, 7, 8] },
      })
      assert.equal(badRes.result.isError, true)
      assert.equal(fs.readFileSync(deckCopy, 'utf8'), beforeBadReorder)

      // 4. Valid reorder permutation swaps slides 2 and 3 and updates notes.md
      const title2Before = outlineWithSidecar.data.slides[1].title
      const title3Before = outlineWithSidecar.data.slides[2].title
      const reordered = await client.callTool('reorder_slides', {
        deckPath: deckCopy,
        order: [1, 3, 2, 4, 5, 6, 7, 8],
      })
      assert.equal(reordered.data.totalSlides, 8)
      assert.equal(reordered.data.sidecarUpdated, true)

      const afterReorder = await client.callTool('get_outline', { deckPath: deckCopy })
      assert.equal(afterReorder.data.slides[1].title, title3Before)
      assert.equal(afterReorder.data.slides[2].title, title2Before)
      // Sidecar note followed the moved slide to position 3
      assert.equal(afterReorder.data.slides[2].notes, sidecarNote)
    } finally {
      await client.close()
    }
  })

  test('check_deck audits starter deck, qcon26 deck, and detects injected defects', async () => {
    const client = new McpTestClient()
    try {
      await client.request('initialize', { protocolVersion: '2025-03-26' })

      // Starter deck settled (light)
      const starterAudit = await client.callTool('check_deck', {
        deckPath: STARTER_DECK,
        theme: 'light',
      })
      assert.equal(starterAudit.data.pass, true)
      assert.equal(starterAudit.data.errorCount, 0)
      assert.equal(starterAudit.data.totalSlides, 8)
      assert.equal(starterAudit.data.fonts.piazzolla, 'loaded')
      assert.equal(starterAudit.data.fonts.goMono, 'loaded')

      // Starter deck dark + all build steps
      const starterStepsAudit = await client.callTool('check_deck', {
        deckPath: STARTER_DECK,
        theme: 'dark',
        includeSteps: true,
      })
      assert.equal(starterStepsAudit.data.pass, true)
      assert.equal(starterStepsAudit.data.errorCount, 0)
      assert.equal(starterStepsAudit.data.slides[1].stepsChecked, 3) // step 0, 1, 2

      // QCon26 real 26-slide deck
      if (fs.existsSync(QCON_DECK)) {
        const qconAudit = await client.callTool('check_deck', {
          deckPath: QCON_DECK,
          theme: 'light',
        })
        assert.equal(qconAudit.data.pass, true)
        assert.equal(qconAudit.data.errorCount, 0)
        assert.equal(qconAudit.data.totalSlides, 26)
        assert.equal(qconAudit.data.fonts.piazzolla, 'loaded')
        assert.equal(qconAudit.data.fonts.goMono, 'loaded')
      }

      // Synthetic broken deck verifying every detector fires
      const brokenDir = path.join(VERIFY_TMP, 'broken-deck')
      fs.mkdirSync(brokenDir, { recursive: true })
      const brokenPath = path.join(brokenDir, 'index.html')
      fs.writeFileSync(
        brokenPath,
        `<!doctype html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8" />
  <title>Broken Deck</title>
  <style>
    html, body { margin: 0; height: 100%; overflow: hidden; }
    .deck { position: fixed; inset: 0; overflow: hidden; }
    .slide { position: absolute; inset: 0; display: none; }
    .slide.is-active { display: block; }
  </style>
</head>
<body>
  <main class="deck" id="deck">
    <section class="slide is-active" data-id="dup-id" data-title="Overflow & Broken Image" data-notes="Has notes">
      <div style="width: 3000px; height: 1500px; background: red;">Too big</div>
      <img src="./does-not-exist.png" alt="missing" />
    </section>
    <section class="slide" data-id="dup-id" data-title="Missing Notes & Error">
      <h2>Slide 2</h2>
    </section>
  </main>
  <script>
    const slides = Array.from(document.querySelectorAll('.slide'));
    function show() {
      const idx = Math.max(0, (parseInt(location.hash.slice(1), 10) || 1) - 1);
      slides.forEach((s, i) => s.classList.toggle('is-active', i === idx));
      if (idx === 1) {
        console.error('intentional test console error');
        setTimeout(() => { throw new Error('intentional uncaught test error'); }, 0);
      }
    }
    window.addEventListener('hashchange', show);
    show();
  </script>
</body>
</html>`,
        'utf8',
      )

      const brokenAudit = await client.callTool('check_deck', { deckPath: brokenPath })
      assert.equal(brokenAudit.data.pass, false)
      const codes = new Set(brokenAudit.data.issues.map((i) => i.code))
      assert.ok(codes.has('duplicate-data-id'), 'Should detect duplicate data-id')
      assert.ok(codes.has('missing-notes'), 'Should warn on missing speaker notes')
      assert.ok(codes.has('overflow'), 'Should detect overflow')
      assert.ok(codes.has('broken-image'), 'Should detect broken image')
      assert.ok(codes.has('http-error'), 'Should detect HTTP 404')
      assert.ok(codes.has('console-error'), 'Should detect console.error')
      assert.ok(codes.has('page-error'), 'Should detect uncaught pageerror')
    } finally {
      await client.close()
    }
  })

  test('screenshot_slides writes real high-DPI PNGs and honors MCP image block cap', async () => {
    const client = new McpTestClient()
    try {
      await client.request('initialize', { protocolVersion: '2025-03-26' })

      // Capture 2 slides with returnImages: true (count = 2 <= 6 -> returns image blocks)
      const shotDir = path.join(VERIFY_TMP, 'shots-2')
      const res = await client.callTool('screenshot_slides', {
        deckPath: STARTER_DECK,
        slides: [1, 2],
        outputDir: shotDir,
        theme: 'light',
        width: 1920,
        height: 1080,
        returnImages: true,
      })
      assert.equal(res.data.count, 2)
      assert.equal(res.data.imagesIncluded, true)
      const imageBlocks = res.raw.content.filter((c) => c.type === 'image')
      assert.equal(imageBlocks.length, 2)
      for (const blk of imageBlocks) {
        assert.equal(blk.mimeType, 'image/png')
        assert.ok(blk.data.length > 1000)
      }
      for (const s of res.data.screenshots) {
        const hdr = readPngHeader(s.path)
        assert.equal(hdr.width, 3840) // 1920 * 2x high-DPI
        assert.equal(hdr.height, 2160) // 1080 * 2x high-DPI
      }

      // Capture slide 2 across build steps (step 0, 1, 2 = 3 PNGs)
      const stepShotDir = path.join(VERIFY_TMP, 'shots-steps')
      const stepRes = await client.callTool('screenshot_slides', {
        deckPath: STARTER_DECK,
        slides: [2],
        outputDir: stepShotDir,
        width: 1280,
        height: 720,
        deviceScaleFactor: 1,
        includeSteps: true,
        returnImages: true,
      })
      assert.equal(stepRes.data.count, 3)
      assert.deepEqual(
        stepRes.data.screenshots.map((s) => s.step),
        [0, 1, 2],
      )
      for (const s of stepRes.data.screenshots) {
        const hdr = readPngHeader(s.path)
        assert.equal(hdr.width, 1280)
        assert.equal(hdr.height, 720)
      }

      // Capture all 8 slides with returnImages: true (> 6 cap -> omits inline image blocks)
      const allShotDir = path.join(VERIFY_TMP, 'shots-all')
      const allRes = await client.callTool('screenshot_slides', {
        deckPath: STARTER_DECK,
        outputDir: allShotDir,
        width: 1280,
        height: 720,
        deviceScaleFactor: 1,
        returnImages: true,
      })
      assert.equal(allRes.data.count, 8)
      assert.equal(allRes.data.imagesIncluded, false)
      assert.ok(allRes.data.imagesOmittedReason)
      assert.equal(
        allRes.raw.content.filter((c) => c.type === 'image').length,
        0,
      )
    } finally {
      await client.close()
    }
  })

  test('stage_status, goto_slide, and stage_control over authenticated loopback IPC', async () => {
    const ipcDir = path.join(VERIFY_TMP, 'stage-ipc')
    fs.mkdirSync(ipcDir, { recursive: true })
    const stageJsonPath = path.join(ipcDir, 'stage.json')

    // 1. Missing stage.json reports friendly inactive message
    const inactiveClient = new McpTestClient({
      env: { CUE_STAGE_INFO_PATH: stageJsonPath },
    })
    try {
      await inactiveClient.request('initialize', { protocolVersion: '2025-03-26' })
      const st = await inactiveClient.callTool('stage_status', {})
      assert.equal(st.data.active, false)
      assert.match(st.data.message, /No active Cue stage session found/)

      const gt = await inactiveClient.callTool('goto_slide', { slide: 3 })
      assert.equal(gt.data.ok, false)
      assert.equal(gt.data.active, false)
      assert.match(gt.data.message, /No active Cue stage session found/)
    } finally {
      await inactiveClient.close()
    }

    // 2. Live mock Cue.app loopback IPC server with Bearer auth
    const token = crypto.randomBytes(16).toString('hex')
    const state = {
      url: 'http://127.0.0.1:41234/index.html',
      slide: 1,
      step: 0,
      totalSlides: 8,
      theme: 'light',
      curtain: false,
      presenterOpen: true,
    }
    const receivedCommands = []

    const mockStage = http.createServer((req, res) => {
      const auth = req.headers.authorization
      if (auth !== `Bearer ${token}`) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Unauthorized' }))
        return
      }
      if (req.method === 'GET' && req.url === '/status') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(state))
        return
      }
      if (req.method === 'POST' && req.url === '/command') {
        let body = ''
        req.on('data', (c) => {
          body += c.toString('utf8')
        })
        req.on('end', () => {
          const payload = JSON.parse(body || '{}')
          receivedCommands.push(payload)
          if (payload.cmd === 'goto') {
            if (typeof payload.slide === 'number') state.slide = payload.slide
            if (typeof payload.step === 'number') state.step = payload.step
          } else if (payload.cmd === 'curtain') {
            state.curtain = !state.curtain
          } else if (payload.cmd === 'theme') {
            state.theme = payload.theme || (state.theme === 'dark' ? 'light' : 'dark')
          }
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true, state }))
        })
        return
      }
      res.writeHead(404)
      res.end()
    })

    await new Promise((resolve) => mockStage.listen(0, '127.0.0.1', resolve))
    const { port } = mockStage.address()

    fs.writeFileSync(
      stageJsonPath,
      JSON.stringify({
        pid: process.pid,
        port,
        token,
        url: state.url,
        presenter: true,
      }),
      'utf8',
    )

    const liveClient = new McpTestClient({
      env: { CUE_STAGE_INFO_PATH: stageJsonPath },
    })
    try {
      await liveClient.request('initialize', { protocolVersion: '2025-03-26' })

      const st1 = await liveClient.callTool('stage_status', {})
      assert.equal(st1.data.active, true)
      assert.equal(st1.data.slide, 1)
      assert.equal(st1.data.totalSlides, 8)
      assert.equal(st1.data.presenterOpen, true)

      const gotoRes = await liveClient.callTool('goto_slide', { slide: 4, step: 2 })
      assert.equal(gotoRes.data.ok, true)
      assert.equal(gotoRes.data.response.state.slide, 4)
      assert.equal(gotoRes.data.response.state.step, 2)

      const curtainRes = await liveClient.callTool('stage_control', { cmd: 'curtain' })
      assert.equal(curtainRes.data.ok, true)
      assert.equal(curtainRes.data.response.state.curtain, true)

      const themeRes = await liveClient.callTool('stage_control', {
        cmd: 'theme',
        theme: 'dark',
      })
      assert.equal(themeRes.data.ok, true)
      assert.equal(themeRes.data.response.state.theme, 'dark')

      const st2 = await liveClient.callTool('stage_status', {})
      assert.equal(st2.data.slide, 4)
      assert.equal(st2.data.step, 2)
      assert.equal(st2.data.curtain, true)
      assert.equal(st2.data.theme, 'dark')

      assert.equal(receivedCommands.length, 3)

      // Test Bearer token rejection when stage.json has wrong token
      fs.writeFileSync(
        stageJsonPath,
        JSON.stringify({ pid: process.pid, port, token: 'wrong-token', url: state.url }),
        'utf8',
      )
      const unauth = await liveClient.callTool('stage_control', { cmd: 'next' })
      assert.equal(unauth.data.ok, false)
      assert.equal(unauth.data.status, 401)
    } finally {
      await liveClient.close()
      await new Promise((resolve) => mockStage.close(resolve))
    }
  })

  test('cue-check standalone CLI passes on starter deck and fails on broken deck', async () => {
    const cliShotDir = path.join(VERIFY_TMP, 'cli-shots')
    const passRun = await runCueCheckCli([
      STARTER_DECK,
      '--screenshots',
      cliShotDir,
      '--scale',
      '1',
    ])
    assert.equal(passRun.code, 0, `Expected exit 0, stderr:\n${passRun.stderr}\nstdout:\n${passRun.stdout}`)
    assert.match(passRun.stdout, /Cue Deck Audit \[PASS\]/)
    assert.match(passRun.stdout, /Piazzolla=loaded, Go Mono=loaded/)
    assert.match(passRun.stdout, /8 PNG\(s\) saved/)
    const shot1 = readPngHeader(path.join(cliShotDir, 'slide-01.png'))
    assert.equal(shot1.width, 1920)
    assert.equal(shot1.height, 1080)

    const jsonRun = await runCueCheckCli([STARTER_DECK, '--json', '--theme', 'dark'])
    assert.equal(jsonRun.code, 0)
    const parsed = JSON.parse(jsonRun.stdout)
    assert.equal(parsed.pass, true)
    assert.equal(parsed.theme, 'dark')
    assert.equal(parsed.errorCount, 0)

    const brokenPath = path.join(VERIFY_TMP, 'broken-deck', 'index.html')
    const failRun = await runCueCheckCli([brokenPath])
    assert.equal(failRun.code, 1)
    assert.match(failRun.stdout, /Cue Deck Audit \[FAIL\]/)
  })
})
