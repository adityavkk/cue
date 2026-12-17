import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

const activeBrowsers = new Set()
let exitHooksRegistered = false

function killProcessGroup(pid, signal) {
  if (!pid) return
  if (process.platform !== 'win32') {
    try {
      process.kill(-pid, signal)
      return
    } catch {
      // Fallback to direct pid kill
    }
  }
  try {
    process.kill(pid, signal)
  } catch {
    // Already exited
  }
}

function registerExitHooks() {
  if (exitHooksRegistered) return
  exitHooksRegistered = true

  const cleanupSync = () => {
    for (const entry of activeBrowsers) {
      if (entry.child && entry.child.exitCode === null && !entry.child.killed) {
        killProcessGroup(entry.child.pid, 'SIGKILL')
      }
      if (entry.userDataDir) {
        try {
          fs.rmSync(entry.userDataDir, { recursive: true, force: true })
        } catch {}
      }
    }
    activeBrowsers.clear()
  }

  process.on('exit', cleanupSync)
}

export function closeAllBrowsers() {
  const closing = []
  for (const entry of Array.from(activeBrowsers)) {
    if (typeof entry.close === 'function') {
      closing.push(entry.close().catch(() => {}))
    }
  }
  return Promise.all(closing)
}

function isExecutableFile(filePath) {
  if (!filePath) return false
  try {
    const stat = fs.statSync(filePath)
    if (!stat.isFile()) return false
    fs.accessSync(filePath, fs.constants.X_OK)
    return true
  } catch {
    return false
  }
}

function listDirsSortedDesc(parentDir) {
  try {
    return fs
      .readdirSync(parentDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
  } catch {
    return []
  }
}

function findCachedChromiumBinaries() {
  const home = os.homedir()
  const fullBrowsers = []
  const headlessShells = []

  const playwrightRoots = [
    path.join(home, 'Library', 'Caches', 'ms-playwright'),
    path.join(home, '.cache', 'ms-playwright'),
  ]

  for (const root of playwrightRoots) {
    for (const dir of listDirsSortedDesc(root)) {
      const base = path.join(root, dir)
      if (/^chromium-\d+/i.test(dir)) {
        const candidates = [
          path.join(base, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
          path.join(base, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
          path.join(base, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
          path.join(base, 'chrome-linux', 'chrome'),
        ]
        for (const c of candidates) {
          if (isExecutableFile(c)) fullBrowsers.push(c)
        }
      } else if (/^chromium_headless_shell-\d+/i.test(dir)) {
        const candidates = [
          path.join(base, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
          path.join(base, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'),
          path.join(base, 'chrome-linux', 'headless_shell'),
        ]
        for (const c of candidates) {
          if (isExecutableFile(c)) headlessShells.push(c)
        }
      }
    }
  }

  const puppeteerChromeRoot = path.join(home, '.cache', 'puppeteer', 'chrome')
  for (const dir of listDirsSortedDesc(puppeteerChromeRoot)) {
    const base = path.join(puppeteerChromeRoot, dir)
    const candidates = [
      path.join(base, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
      path.join(base, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
      path.join(base, 'chrome-linux64', 'chrome'),
    ]
    for (const c of candidates) {
      if (isExecutableFile(c)) fullBrowsers.push(c)
    }
  }

  const puppeteerHeadlessRoot = path.join(home, '.cache', 'puppeteer', 'chrome-headless-shell')
  for (const dir of listDirsSortedDesc(puppeteerHeadlessRoot)) {
    const base = path.join(puppeteerHeadlessRoot, dir)
    const candidates = [
      path.join(base, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
      path.join(base, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'),
      path.join(base, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
    ]
    for (const c of candidates) {
      if (isExecutableFile(c)) headlessShells.push(c)
    }
  }

  return [...fullBrowsers, ...headlessShells]
}

function findInPath(names) {
  const pathEnv = process.env.PATH || ''
  const dirs = pathEnv.split(path.delimiter).filter(Boolean)
  for (const name of names) {
    for (const dir of dirs) {
      const candidate = path.join(dir, name)
      if (isExecutableFile(candidate)) return candidate
    }
  }
  return null
}

/**
 * Auto-discover a local Chrome / Brave / Chromium / Edge executable.
 * Honors CUE_BROWSER_PATH / CHROME_PATH / CHROMIUM_PATH overrides first.
 */
export function findBrowserExecutable() {
  const envCandidates = [
    process.env.CUE_BROWSER_PATH,
    process.env.CHROME_PATH,
    process.env.CHROMIUM_PATH,
  ].filter(Boolean)

  for (const candidate of envCandidates) {
    if (isExecutableFile(candidate)) return candidate
  }

  const home = os.homedir()
  const macAppRoots = ['/Applications', path.join(home, 'Applications')]
  const macRelativePaths = [
    'Google Chrome.app/Contents/MacOS/Google Chrome',
    'Brave Browser.app/Contents/MacOS/Brave Browser',
    'Chromium.app/Contents/MacOS/Chromium',
    'Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    'Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
  ]

  if (process.platform === 'darwin') {
    for (const root of macAppRoots) {
      for (const rel of macRelativePaths) {
        const candidate = path.join(root, rel)
        if (isExecutableFile(candidate)) return candidate
      }
    }
  }

  const linuxCandidates = [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/brave-browser',
    '/usr/bin/microsoft-edge',
  ]
  for (const candidate of linuxCandidates) {
    if (isExecutableFile(candidate)) return candidate
  }

  const fromPath = findInPath([
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'brave-browser',
    'microsoft-edge',
  ])
  if (fromPath) return fromPath

  const cached = findCachedChromiumBinaries()
  if (cached.length > 0) return cached[0]

  throw new Error(
    'No Chromium-based browser found (checked Google Chrome, Brave, Chromium, Edge, PATH, and Playwright/Puppeteer caches). Set CUE_BROWSER_PATH to a Chrome/Chromium executable.',
  )
}

/**
 * Minimal pure-Node RFC 6455 WebSocket fallback for Node 18/20 where globalThis.WebSocket may be unavailable.
 */
function connectRawWebSocket(wsUrl) {
  return new Promise((resolve, reject) => {
    const u = new URL(wsUrl)
    const host = u.hostname
    const port = Number(u.port || (u.protocol === 'wss:' ? 443 : 80))
    const reqPath = `${u.pathname}${u.search}`
    const key = crypto.randomBytes(16).toString('base64')

    const socket = net.createConnection({ host, port })
    let upgraded = false
    let buf = Buffer.alloc(0)
    let closed = false
    const fragments = []
    let fragmentOpcode = 0

    const listeners = { message: new Set(), close: new Set(), error: new Set() }

    const emit = (type, arg) => {
      for (const fn of listeners[type]) {
        try {
          fn(arg)
        } catch {}
      }
    }

    const sendFrame = (opcode, payloadBuf) => {
      if (closed || socket.destroyed) return
      const mask = crypto.randomBytes(4)
      const len = payloadBuf.length
      let header
      if (len < 126) {
        header = Buffer.alloc(6)
        header[0] = 0x80 | opcode
        header[1] = 0x80 | len
        mask.copy(header, 2)
      } else if (len < 65536) {
        header = Buffer.alloc(8)
        header[0] = 0x80 | opcode
        header[1] = 0x80 | 126
        header.writeUInt16BE(len, 2)
        mask.copy(header, 4)
      } else {
        header = Buffer.alloc(14)
        header[0] = 0x80 | opcode
        header[1] = 0x80 | 127
        header.writeBigUInt64BE(BigInt(len), 2)
        mask.copy(header, 10)
      }
      const masked = Buffer.alloc(len)
      for (let i = 0; i < len; i++) {
        masked[i] = payloadBuf[i] ^ mask[i & 3]
      }
      socket.write(Buffer.concat([header, masked]))
    }

    const api = {
      send(text) {
        sendFrame(0x1, Buffer.from(String(text), 'utf8'))
      },
      close() {
        if (closed) return
        closed = true
        try {
          sendFrame(0x8, Buffer.alloc(0))
        } catch {}
        socket.end()
        socket.destroy()
      },
      on(type, fn) {
        listeners[type]?.add(fn)
      },
    }

    const processFrames = () => {
      while (buf.length >= 2) {
        const b0 = buf[0]
        const b1 = buf[1]
        const fin = (b0 & 0x80) !== 0
        const opcode = b0 & 0x0f
        const masked = (b1 & 0x80) !== 0
        let payloadLen = b1 & 0x7f
        let offset = 2
        if (payloadLen === 126) {
          if (buf.length < 4) return
          payloadLen = buf.readUInt16BE(2)
          offset = 4
        } else if (payloadLen === 127) {
          if (buf.length < 10) return
          payloadLen = Number(buf.readBigUInt64BE(2))
          offset = 10
        }
        const maskLen = masked ? 4 : 0
        if (buf.length < offset + maskLen + payloadLen) return
        const payload = Buffer.from(buf.subarray(offset + maskLen, offset + maskLen + payloadLen))
        if (masked) {
          const m = buf.subarray(offset, offset + 4)
          for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3]
        }
        buf = buf.subarray(offset + maskLen + payloadLen)

        if (opcode === 0x8) {
          api.close()
          emit('close')
          return
        }
        if (opcode === 0x9) {
          sendFrame(0xa, payload)
          continue
        }
        if (opcode === 0xa) continue

        if (opcode !== 0x0) {
          fragmentOpcode = opcode
          fragments.length = 0
        }
        fragments.push(payload)
        if (fin) {
          const combined = fragments.length === 1 ? fragments[0] : Buffer.concat(fragments)
          fragments.length = 0
          if (fragmentOpcode === 0x1) {
            emit('message', combined.toString('utf8'))
          }
        }
      }
    }

    socket.on('connect', () => {
      const req = [
        `GET ${reqPath} HTTP/1.1`,
        `Host: ${host}:${port}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${key}`,
        'Sec-WebSocket-Version: 13',
        '',
        '',
      ].join('\r\n')
      socket.write(req)
    })

    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk])
      if (!upgraded) {
        const headerEnd = buf.indexOf('\r\n\r\n')
        if (headerEnd < 0) return
        const headerText = buf.subarray(0, headerEnd).toString('utf8')
        buf = buf.subarray(headerEnd + 4)
        if (!/^HTTP\/1\.1 101\b/i.test(headerText)) {
          socket.destroy()
          reject(new Error(`WebSocket upgrade failed: ${headerText.split('\r\n')[0]}`))
          return
        }
        upgraded = true
        resolve(api)
      }
      processFrames()
    })

    socket.on('error', (err) => {
      if (!upgraded) reject(err)
      else emit('error', err)
    })

    socket.on('close', () => {
      closed = true
      emit('close')
    })
  })
}

async function connectWebSocket(wsUrl) {
  if (typeof globalThis.WebSocket === 'function') {
    return new Promise((resolve, reject) => {
      const ws = new globalThis.WebSocket(wsUrl)
      const listeners = { message: new Set(), close: new Set(), error: new Set() }
      let opened = false

      ws.addEventListener('open', () => {
        opened = true
        resolve({
          send(text) {
            ws.send(text)
          },
          close() {
            try {
              ws.close()
            } catch {}
          },
          on(type, fn) {
            listeners[type]?.add(fn)
          },
        })
      })

      ws.addEventListener('message', (event) => {
        const data = typeof event.data === 'string' ? event.data : String(event.data)
        for (const fn of listeners.message) {
          try {
            fn(data)
          } catch {}
        }
      })

      ws.addEventListener('error', (err) => {
        const errorObj = err instanceof Error ? err : new Error('WebSocket error')
        if (!opened) reject(errorObj)
        else {
          for (const fn of listeners.error) {
            try {
              fn(errorObj)
            } catch {}
          }
        }
      })

      ws.addEventListener('close', () => {
        for (const fn of listeners.close) {
          try {
            fn()
          } catch {}
        }
      })
    })
  }
  return connectRawWebSocket(wsUrl)
}

class CdpClient {
  constructor(ws) {
    this.ws = ws
    this.nextId = 1
    this.pending = new Map()
    this.eventListeners = new Map()
    this.closed = false

    ws.on('message', (raw) => {
      let msg
      try {
        msg = JSON.parse(raw)
      } catch {
        return
      }
      if (msg.id !== undefined) {
        const req = this.pending.get(msg.id)
        if (!req) return
        this.pending.delete(msg.id)
        clearTimeout(req.timer)
        if (msg.error) {
          req.reject(new Error(`CDP error (${req.method}): ${msg.error.message || JSON.stringify(msg.error)}`))
        } else {
          req.resolve(msg.result || {})
        }
        return
      }
      if (msg.method) {
        const key = msg.sessionId ? `${msg.sessionId}:${msg.method}` : msg.method
        const scoped = this.eventListeners.get(key)
        if (scoped) {
          for (const fn of Array.from(scoped)) {
            try {
              fn(msg.params || {}, msg.sessionId || null)
            } catch {}
          }
        }
        if (msg.sessionId) {
          const globalSet = this.eventListeners.get(msg.method)
          if (globalSet) {
            for (const fn of Array.from(globalSet)) {
              try {
                fn(msg.params || {}, msg.sessionId)
              } catch {}
            }
          }
        }
      }
    })

    ws.on('close', () => {
      this.closed = true
      for (const req of this.pending.values()) {
        clearTimeout(req.timer)
        req.reject(new Error(`CDP WebSocket closed before response to ${req.method}`))
      }
      this.pending.clear()
    })
  }

  send(method, params = {}, { sessionId = undefined, timeoutMs = 20000 } = {}) {
    if (this.closed) {
      return Promise.reject(new Error(`CDP client is closed (cannot call ${method})`))
    }
    const id = this.nextId++
    const payload = { id, method, params }
    if (sessionId) payload.sessionId = sessionId

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`CDP timeout after ${timeoutMs}ms calling ${method}`))
      }, timeoutMs)

      this.pending.set(id, { resolve, reject, timer, method })
      try {
        this.ws.send(JSON.stringify(payload))
      } catch (err) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(err)
      }
    })
  }

  on(method, fn, sessionId = null) {
    const key = sessionId ? `${sessionId}:${method}` : method
    let set = this.eventListeners.get(key)
    if (!set) {
      set = new Set()
      this.eventListeners.set(key, set)
    }
    set.add(fn)
    return () => this.off(method, fn, sessionId)
  }

  off(method, fn, sessionId = null) {
    const key = sessionId ? `${sessionId}:${method}` : method
    const set = this.eventListeners.get(key)
    if (set) {
      set.delete(fn)
      if (set.size === 0) this.eventListeners.delete(key)
    }
  }

  close() {
    this.closed = true
    this.ws.close()
  }
}

/**
 * Launch a clean, isolated headless Chromium instance connected via raw CDP WebSocket.
 * Always call `await browser.close()` in a `finally` block.
 */
export async function launchBrowser({ executablePath = null, launchTimeoutMs = 15000 } = {}) {
  registerExitHooks()
  const bin = executablePath || findBrowserExecutable()
  const isHeadlessShell = /headless[-_]shell/i.test(path.basename(bin))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cue-mcp-chrome-'))

  const args = [
    ...(isHeadlessShell ? [] : ['--headless=new']),
    '--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1',
    '--no-first-run',
    '--no-default-browser-check',
    '--no-proxy-server',
    '--use-mock-keychain',
    '--password-store=basic',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-extensions',
    '--disable-sync',
    '--disable-translate',
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    '--hide-scrollbars',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ]

  const child = spawn(bin, args, {
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: process.platform !== 'win32',
  })

  const trackingEntry = { child, userDataDir, close: null }
  activeBrowsers.add(trackingEntry)

  const stderrLines = []
  let wsEndpoint
  try {
    wsEndpoint = await new Promise((resolve, reject) => {
      let buffer = ''
      const timer = setTimeout(() => {
        cleanup()
        reject(
          new Error(
            `Timed out waiting for Chromium DevTools endpoint (${launchTimeoutMs}ms). stderr:\n${stderrLines.join('\n')}`,
          ),
        )
      }, launchTimeoutMs)

      const onData = (chunk) => {
        const text = chunk.toString('utf8')
        buffer += text
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() || ''
        for (const line of lines) {
          if (line.trim()) stderrLines.push(line)
          if (stderrLines.length > 40) stderrLines.shift()
          const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(line)
          if (match) {
            cleanup()
            resolve(match[1])
            return
          }
        }
        const inlineMatch = /DevTools listening on (ws:\/\/[^\s]+)/.exec(buffer)
        if (inlineMatch) {
          cleanup()
          resolve(inlineMatch[1])
        }
      }

      const onError = (err) => {
        cleanup()
        reject(new Error(`Failed to spawn browser "${bin}": ${err.message}`))
      }

      const onExit = (code, signal) => {
        cleanup()
        reject(
          new Error(
            `Browser exited prematurely (code=${code}, signal=${signal}). stderr:\n${stderrLines.join('\n')}`,
          ),
        )
      }

      const cleanup = () => {
        clearTimeout(timer)
        child.stderr?.off('data', onData)
        child.off('error', onError)
        child.off('exit', onExit)
      }

      child.stderr.on('data', onData)
      child.on('error', onError)
      child.on('exit', onExit)
    })
  } catch (err) {
    killProcessGroup(child.pid, 'SIGKILL')
    activeBrowsers.delete(trackingEntry)
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {}
    throw err
  }

  let client
  try {
    const ws = await connectWebSocket(wsEndpoint)
    client = new CdpClient(ws)
  } catch (err) {
    killProcessGroup(child.pid, 'SIGKILL')
    activeBrowsers.delete(trackingEntry)
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {}
    throw err
  }

  let closed = false

  async function close() {
    if (closed) return
    closed = true

    const exitPromise =
      child.exitCode !== null
        ? Promise.resolve()
        : new Promise((resolve) => {
            child.once('exit', () => resolve())
          })

    try {
      await client.send('Browser.close', {}, { timeoutMs: 1500 })
    } catch {
      // Fall through to signal termination
    }
    try {
      client.close()
    } catch {}

    const waitWithTimeout = (ms) =>
      Promise.race([
        exitPromise.then(() => true),
        new Promise((resolve) => setTimeout(() => resolve(false), ms)),
      ])

    let exited = await waitWithTimeout(1500)
    if (!exited && child.exitCode === null) {
      killProcessGroup(child.pid, 'SIGTERM')
      exited = await waitWithTimeout(1000)
    }
    if (!exited && child.exitCode === null) {
      killProcessGroup(child.pid, 'SIGKILL')
      await waitWithTimeout(500)
    }

    activeBrowsers.delete(trackingEntry)
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {}
  }

  trackingEntry.close = close

  async function newPage({ width = 1280, height = 720, deviceScaleFactor = 1 } = {}) {
    const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true })

    const send = (method, params = {}, timeoutMs = 20000) =>
      client.send(method, params, { sessionId, timeoutMs })
    const on = (method, fn) => client.on(method, fn, sessionId)
    const off = (method, fn) => client.off(method, fn, sessionId)

    await Promise.all([
      send('Page.enable'),
      send('Runtime.enable'),
      send('Network.enable'),
      send('Log.enable'),
    ])

    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor,
      mobile: false,
    })

    return {
      targetId,
      sessionId,
      send,
      on,
      off,

      async setViewport({ width: w, height: h, deviceScaleFactor: dpr = 1 }) {
        await send('Emulation.setDeviceMetricsOverride', {
          width: w,
          height: h,
          deviceScaleFactor: dpr,
          mobile: false,
        })
      },

      async setReducedMotion(enabled) {
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-reduced-motion', value: enabled ? 'reduce' : 'no-preference' }],
        })
      },

      async navigate(url, { timeoutMs = 25000 } = {}) {
        let resolveLoad
        let rejectLoad
        const loadPromise = new Promise((res, rej) => {
          resolveLoad = res
          rejectLoad = rej
        })
        const timer = setTimeout(() => {
          off('Page.loadEventFired', onLoad)
          rejectLoad(new Error(`Timed out waiting for page load (${timeoutMs}ms): ${url}`))
        }, timeoutMs)

        const onLoad = () => {
          clearTimeout(timer)
          off('Page.loadEventFired', onLoad)
          resolveLoad()
        }
        on('Page.loadEventFired', onLoad)

        const navResult = await send('Page.navigate', { url }, timeoutMs)
        if (navResult.errorText) {
          clearTimeout(timer)
          off('Page.loadEventFired', onLoad)
          throw new Error(`Navigation failed for ${url}: ${navResult.errorText}`)
        }
        await loadPromise
        return navResult
      },

      async evaluate(expression, { awaitPromise = true, timeoutMs = 20000 } = {}) {
        const res = await send(
          'Runtime.evaluate',
          {
            expression,
            returnByValue: true,
            awaitPromise,
          },
          timeoutMs,
        )
        if (res.exceptionDetails) {
          const desc =
            res.exceptionDetails.exception?.description ||
            res.exceptionDetails.text ||
            'Evaluation exception'
          throw new Error(`Page evaluation error: ${desc}`)
        }
        return res.result?.value
      },

      async screenshot({ format = 'png', captureBeyondViewport = false } = {}) {
        const { data } = await send(
          'Page.captureScreenshot',
          {
            format,
            fromSurface: true,
            captureBeyondViewport,
          },
          30000,
        )
        return Buffer.from(data, 'base64')
      },

      async close() {
        try {
          await client.send('Target.closeTarget', { targetId }, { timeoutMs: 3000 })
        } catch {}
      },
    }
  }

  return {
    executablePath: bin,
    pid: child.pid,
    client,
    newPage,
    close,
  }
}
