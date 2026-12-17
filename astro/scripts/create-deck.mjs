#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const astroRoot = path.resolve(__dirname, '..')
const repoRoot = path.resolve(astroRoot, '..')
const kitDir = path.join(repoRoot, 'kit')

function printHelp() {
  console.log(`Usage: cue new <directory> [--title "Talk Title"]

Scaffolds a standalone Astro + MDX Cue slideshow project with:
  - Longhand slide components (Slide, TwoCol, Margin, Step, Figure, Conversation, Footnotes)
  - Build-time Shiki syntax highlighting & offline KaTeX math
  - Bundled Cue HTML presenter runtime (draw sidebar, Presenter Console, embeds, PDF print)
  - Pure static HTML build (dist/index.html) ready for Cue.app, browsers, or GitHub Pages
`)
}

const args = process.argv.slice(2)
if (!args.length || args.includes('-h') || args.includes('--help')) {
  printHelp()
  process.exit(0)
}

let targetArg = ''
let talkTitle = ''
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--title' && args[i + 1]) {
    talkTitle = args[++i]
  } else if (!args[i].startsWith('-') && !targetArg) {
    targetArg = args[i]
  }
}

if (!targetArg) {
  console.error('Error: missing target directory. Example: cue new my-talk')
  process.exit(1)
}

const destDir = path.resolve(process.cwd(), targetArg)
if (fs.existsSync(destDir) && fs.readdirSync(destDir).length > 0) {
  console.error(`Error: target directory already exists and is not empty: ${destDir}`)
  process.exit(1)
}

const slug = path
  .basename(destDir)
  .toLowerCase()
  .replace(/[^a-z0-9-]+/g, '-')
  .replace(/^-+|-+$/g, '') || 'cue-deck'

const displayTitle =
  talkTitle ||
  slug
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ')

function copyTree(src, dest, skipNames = new Set()) {
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipNames.has(entry.name)) continue
    const s = path.join(src, entry.name)
    const d = path.join(dest, entry.name)
    if (entry.isDirectory()) copyTree(s, d, skipNames)
    else fs.copyFileSync(s, d)
  }
}

// 1. Copy Astro creator template
copyTree(
  astroRoot,
  destDir,
  new Set(['node_modules', 'dist', '.astro', 'scripts', 'package-lock.json', 'public']),
)

// 2. Embed Cue runtime into public/cue/ so the scaffolded project is 100% standalone
const destCue = path.join(destDir, 'public', 'cue')
fs.mkdirSync(destCue, { recursive: true })
for (const file of ['tokens.css', 'deck.css', 'diagrams.css', 'deck.js']) {
  fs.copyFileSync(path.join(kitDir, file), path.join(destCue, file))
}
copyTree(path.join(kitDir, 'fonts'), path.join(destCue, 'fonts'))
if (fs.existsSync(path.join(repoRoot, 'favicon.svg'))) {
  fs.copyFileSync(path.join(repoRoot, 'favicon.svg'), path.join(destCue, 'favicon.svg'))
}

// 3. Write clean standalone package.json & .gitignore
const pkgPath = path.join(destDir, 'package.json')
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
pkg.name = slug
pkg.description = `${displayTitle} — Cue Astro slide deck`
pkg.scripts = {
  dev: 'astro dev',
  build: 'astro build',
  preview: 'astro preview',
  check: 'cue check dist/index.html',
  present: 'cue dist/index.html',
}
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')

fs.writeFileSync(
  path.join(destDir, '.gitignore'),
  'node_modules/\ndist/\n.astro/\npublic/cue/katex/\n.DS_Store\n',
)

// 4. Customize deck metadata in src/deck.config.ts
const deckCfgPath = path.join(destDir, 'src', 'deck.config.ts')
if (fs.existsSync(deckCfgPath)) {
  const raw = fs.readFileSync(deckCfgPath, 'utf8')
  const updated = raw
    .replace(/title:\s*'[^']*'/, `title: ${JSON.stringify(displayTitle)}`)
    .replace(/deckId:\s*'[^']*'/, `deckId: ${JSON.stringify(slug)}`)
  fs.writeFileSync(deckCfgPath, updated)
}

console.log(`Created Cue Astro deck in ${destDir}\n`)
console.log('Next steps:')
console.log(`  cd ${path.relative(process.cwd(), destDir) || '.'}`)
console.log('  npm install')
console.log('  npm run dev       # Author MDX slides with live reload')
console.log('  npm run build     # Build pure static HTML -> dist/index.html')
console.log('  cue dist/index.html  # Present zero-chrome in Cue.app')
