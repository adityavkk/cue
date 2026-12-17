import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function copyIfNewer(src, dest) {
  if (!fs.existsSync(src)) return
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  if (fs.existsSync(dest)) {
    const sStat = fs.statSync(src)
    const dStat = fs.statSync(dest)
    if (sStat.mtimeMs <= dStat.mtimeMs && sStat.size === dStat.size) return
  }
  fs.copyFileSync(src, dest)
}

function copyDir(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return
  fs.mkdirSync(destDir, { recursive: true })
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name)
    const dest = path.join(destDir, entry.name)
    if (entry.isDirectory()) copyDir(src, dest)
    else copyIfNewer(src, dest)
  }
}

export function syncCueRuntimeAssets(projectRoot) {
  const publicCue = path.join(projectRoot, 'public', 'cue')
  fs.mkdirSync(publicCue, { recursive: true })

  // Inside the Cue monorepo, mirror ../kit/ directly so kit/ remains the single source of truth.
  // In standalone projects created by `cue new`, public/cue/ already holds the copied runtime files.
  const monorepoKit = path.resolve(projectRoot, '..', 'kit')
  if (fs.existsSync(path.join(monorepoKit, 'deck.js'))) {
    for (const file of ['tokens.css', 'deck.css', 'diagrams.css', 'deck.js']) {
      copyIfNewer(path.join(monorepoKit, file), path.join(publicCue, file))
    }
    copyDir(path.join(monorepoKit, 'fonts'), path.join(publicCue, 'fonts'))
    const favicon = path.resolve(projectRoot, '..', 'favicon.svg')
    if (fs.existsSync(favicon)) {
      copyIfNewer(favicon, path.join(publicCue, 'favicon.svg'))
    }
  }

  // Self-host KaTeX CSS + fonts so equations render offline via file:// in Cue.app (zero CDN).
  const katexDist = path.join(projectRoot, 'node_modules', 'katex', 'dist')
  if (fs.existsSync(path.join(katexDist, 'katex.min.css'))) {
    const katexOut = path.join(publicCue, 'katex')
    copyIfNewer(path.join(katexDist, 'katex.min.css'), path.join(katexOut, 'katex.min.css'))
    copyDir(path.join(katexDist, 'fonts'), path.join(katexOut, 'fonts'))
  }
}

export function cueAssets() {
  return {
    name: 'cue-assets',
    hooks: {
      'astro:config:setup': ({ config }) => {
        const rootDir = config.root ? fileURLToPath(config.root) : path.resolve(__dirname, '..')
        syncCueRuntimeAssets(rootDir)
      },
      'astro:build:start': ({ logger }) => {
        const rootDir = path.resolve(__dirname, '..')
        syncCueRuntimeAssets(rootDir)
        logger.info('Synced Cue runtime and offline KaTeX assets into public/cue/')
      },
    },
  }
}
