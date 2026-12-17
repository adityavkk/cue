import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
}

function getMimeType(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
}

function isExternalOrSpecialUrl(ref) {
  const s = ref.trim()
  if (!s) return true
  if (s.startsWith('#') || s.startsWith('/') || s.startsWith('//')) return true
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s)) return true
  return false
}

function countParentHops(ref) {
  if (isExternalOrSpecialUrl(ref)) return 0
  const clean = ref.split(/[?#]/)[0].trim()
  if (!clean) return 0
  const parts = clean.split('/')
  let depth = 0
  let maxDepth = 0
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') {
      depth++
      if (depth > maxDepth) maxDepth = depth
    } else {
      depth--
    }
  }
  return maxDepth
}

function extractRelativeRefs(text) {
  const refs = []
  const attrRe = /\b(?:href|src|poster|data-src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi
  let m
  while ((m = attrRe.exec(text)) !== null) {
    const val = (m[1] ?? m[2] ?? '').trim()
    if (val && !isExternalOrSpecialUrl(val)) refs.push(val)
  }
  const cssUrlRe = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]+))\s*\)/gi
  while ((m = cssUrlRe.exec(text)) !== null) {
    const val = (m[1] ?? m[2] ?? m[3] ?? '').trim()
    if (val && !isExternalOrSpecialUrl(val)) refs.push(val)
  }
  return refs
}

/**
 * Determine the highest ancestor directory needed so every relative `../` asset
 * (e.g. `../../favicon.svg`, `../tokens.css`, `../fonts/*.woff2`) resolves cleanly
 * over a local static HTTP server without 404s.
 */
export function computeServeRoot(deckPath) {
  const resolvedDeck = path.resolve(deckPath)
  const deckDir = path.dirname(resolvedDeck)
  let rootDir = deckDir

  let html = ''
  try {
    html = fs.readFileSync(resolvedDeck, 'utf8')
  } catch {
    return rootDir
  }

  const refs = extractRelativeRefs(html)
  const cssToInspect = []

  const includeDir = (targetPath) => {
    const targetDir = path.dirname(targetPath)
    const rel = path.relative(rootDir, targetDir)
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      // Find lowest common ancestor of rootDir and targetDir
      const rootParts = rootDir.split(path.sep)
      const targetParts = targetDir.split(path.sep)
      const common = []
      for (let i = 0; i < Math.min(rootParts.length, targetParts.length); i++) {
        if (rootParts[i] === targetParts[i]) common.push(rootParts[i])
        else break
      }
      rootDir = common.join(path.sep) || path.sep
    }
  }

  for (const ref of refs) {
    const cleanRef = ref.split(/[?#]/)[0]
    if (!cleanRef) continue
    if (countParentHops(cleanRef) > 0) {
      const target = path.resolve(deckDir, cleanRef)
      if (fs.existsSync(target)) {
        includeDir(target)
      } else {
        // Still accommodate declared parent hops even if missing, so 404 reports accurately
        includeDir(target)
      }
    }
    if (/\.css$/i.test(cleanRef)) {
      const cssPath = path.resolve(deckDir, cleanRef)
      if (fs.existsSync(cssPath)) cssToInspect.push(cssPath)
    }
  }

  // Follow one hop into local stylesheets (e.g. ../tokens.css referencing ./fonts/*.woff2)
  for (const cssPath of cssToInspect) {
    try {
      const css = fs.readFileSync(cssPath, 'utf8')
      const cssDir = path.dirname(cssPath)
      for (const ref of extractRelativeRefs(css)) {
        const cleanRef = ref.split(/[?#]/)[0]
        if (!cleanRef) continue
        const target = path.resolve(cssDir, cleanRef)
        if (countParentHops(cleanRef) > 0) {
          includeDir(target)
        }
      }
    } catch {
      // Ignore unreadable stylesheets
    }
  }

  return rootDir
}

/**
 * Start a temporary loopback static HTTP server (127.0.0.1:0) serving a Cue deck
 * and all its relative assets, including HTTP Range support for video playback.
 */
export async function startDeckServer(deckPath) {
  const resolvedDeck = path.resolve(deckPath)
  const serveRoot = computeServeRoot(resolvedDeck)
  const relDeckPath = path
    .relative(serveRoot, resolvedDeck)
    .split(path.sep)
    .map((seg) => encodeURIComponent(seg))
    .join('/')

  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Method Not Allowed')
      return
    }

    let pathname
    try {
      const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1')
      pathname = decodeURIComponent(parsedUrl.pathname)
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Bad Request')
      return
    }

    const relPath = pathname.replace(/^\/+/, '')
    let filePath = path.resolve(serveRoot, relPath)

    // Strict containment check
    if (filePath !== serveRoot && !filePath.startsWith(serveRoot + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Forbidden')
      return
    }

    let stat
    try {
      stat = fs.statSync(filePath)
      if (stat.isDirectory()) {
        filePath = path.join(filePath, 'index.html')
        stat = fs.statSync(filePath)
      }
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not Found')
      return
    }

    if (!stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not Found')
      return
    }

    const mime = getMimeType(filePath)
    const size = stat.size
    const rangeHeader = req.headers.range

    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim())
      if (!match) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` })
        res.end()
        return
      }
      const start = match[1] ? Number.parseInt(match[1], 10) : Math.max(0, size - Number.parseInt(match[2], 10))
      const end = match[2] ? Math.min(size - 1, Number.parseInt(match[2], 10)) : size - 1
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` })
        res.end()
        return
      }
      res.writeHead(206, {
        'Content-Type': mime,
        'Content-Length': String(end - start + 1),
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache',
      })
      if (req.method === 'HEAD') {
        res.end()
        return
      }
      const stream = fs.createReadStream(filePath, { start, end })
      stream.on('error', () => {
        if (!res.headersSent) res.writeHead(500)
        res.end()
      })
      stream.pipe(res)
      return
    }

    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': String(size),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
    })
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    const stream = fs.createReadStream(filePath)
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    })
    stream.pipe(res)
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })

  const addr = server.address()
  const port = typeof addr === 'object' && addr ? addr.port : 0
  const baseUrl = `http://127.0.0.1:${port}`
  const deckUrl = `${baseUrl}/${relDeckPath}`

  async function close() {
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections()
    }
    await new Promise((resolve) => {
      server.close(() => resolve())
    })
  }

  return {
    server,
    port,
    serveRoot,
    baseUrl,
    deckUrl,
    close,
  }
}
