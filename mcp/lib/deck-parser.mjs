import fs from 'node:fs'
import path from 'node:path'

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  '.tmp',
  '.cache',
  'dist',
  'build',
  '.next',
  '.build',
  'DerivedData',
])

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '\u2013',
  mdash: '\u2014',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  hellip: '\u2026',
  copy: '\u00a9',
  times: '\u00d7',
  rarr: '\u2192',
  larr: '\u2190',
  nearr: '\u2197',
}

export function decodeHtmlEntities(str) {
  if (!str || typeof str !== 'string') return ''
  return str.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (full, body) => {
    if (body[0] === '#') {
      const code =
        body[1] === 'x' || body[1] === 'X'
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10)
      if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code)
        } catch {
          return full
        }
      }
      return full
    }
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, body) ? NAMED_ENTITIES[body] : full
  })
}

export function encodeHtmlAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r\n|\r|\n/g, '&#10;')
}

export function validateFilePath(inputPath, label = 'deckPath') {
  if (!inputPath || typeof inputPath !== 'string' || inputPath.includes('\0')) {
    throw new Error(`Invalid ${label}: must be a non-empty file path string.`)
  }
  const resolved = path.resolve(inputPath)
  let stat
  try {
    stat = fs.statSync(resolved)
  } catch {
    throw new Error(`${label} not found: ${resolved}`)
  }
  if (!stat.isFile()) {
    throw new Error(`${label} is not a file: ${resolved}`)
  }
  return resolved
}

export function validateDirPath(inputPath, label = 'rootDir') {
  if (!inputPath || typeof inputPath !== 'string' || inputPath.includes('\0')) {
    throw new Error(`Invalid ${label}: must be a non-empty directory path string.`)
  }
  const resolved = path.resolve(inputPath)
  let stat
  try {
    stat = fs.statSync(resolved)
  } catch {
    throw new Error(`${label} not found: ${resolved}`)
  }
  if (!stat.isDirectory()) {
    throw new Error(`${label} is not a directory: ${resolved}`)
  }
  return resolved
}

function isWhitespace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f'
}

function isTagNameChar(ch) {
  return /[a-zA-Z0-9:-]/.test(ch)
}

/**
 * Parse a single HTML start tag starting at `<` (index `start`).
 * Returns { tagName, end, selfClosing, attrs } where `end` is index right after `>`.
 */
function parseStartTag(html, start) {
  const len = html.length
  let i = start + 1
  const nameStart = i
  while (i < len && isTagNameChar(html[i])) i++
  const tagName = html.slice(nameStart, i).toLowerCase()
  const attrs = new Map()
  let selfClosing = false

  while (i < len) {
    while (i < len && isWhitespace(html[i])) i++
    if (i >= len) break
    if (html[i] === '>') {
      return { tagName, start, end: i + 1, selfClosing, attrs }
    }
    if (html[i] === '/' && html[i + 1] === '>') {
      selfClosing = true
      return { tagName, start, end: i + 2, selfClosing, attrs }
    }
    const attrStart = i
    while (i < len && !isWhitespace(html[i]) && html[i] !== '=' && html[i] !== '>' && html[i] !== '/') {
      i++
    }
    if (i === attrStart) {
      i++
      continue
    }
    const attrName = html.slice(attrStart, i).toLowerCase()
    while (i < len && isWhitespace(html[i])) i++
    let rawValue = ''
    let value = ''
    let quote = null
    let valStart = -1
    let valEnd = -1
    let attrEnd = i

    if (i < len && html[i] === '=') {
      i++
      while (i < len && isWhitespace(html[i])) i++
      if (i < len && (html[i] === '"' || html[i] === "'")) {
        quote = html[i]
        i++
        valStart = i
        while (i < len && html[i] !== quote) i++
        valEnd = i
        rawValue = html.slice(valStart, valEnd)
        value = decodeHtmlEntities(rawValue)
        if (i < len && html[i] === quote) i++
        attrEnd = i
      } else {
        valStart = i
        while (i < len && !isWhitespace(html[i]) && html[i] !== '>') i++
        valEnd = i
        rawValue = html.slice(valStart, valEnd)
        value = decodeHtmlEntities(rawValue)
        attrEnd = i
      }
    }

    if (!attrs.has(attrName)) {
      attrs.set(attrName, {
        name: attrName,
        rawValue,
        value,
        quote,
        attrStart,
        attrEnd,
        valStart,
        valEnd,
        hasValue: valStart >= 0,
      })
    }
  }

  return null
}

function parseEndTag(html, start) {
  const len = html.length
  let i = start + 2
  while (i < len && isWhitespace(html[i])) i++
  const nameStart = i
  while (i < len && isTagNameChar(html[i])) i++
  const tagName = html.slice(nameStart, i).toLowerCase()
  while (i < len && html[i] !== '>') i++
  if (i >= len) return null
  return { tagName, start, end: i + 1 }
}

function findRawTextClose(html, fromIndex, tagName) {
  const re = new RegExp(`</${tagName}\\s*>`, 'ig')
  re.lastIndex = fromIndex
  const m = re.exec(html)
  return m ? m.index + m[0].length : html.length
}

function classTokens(attrs) {
  const cls = attrs.get('class')?.value || ''
  return cls.split(/\s+/).filter(Boolean)
}

function stripTagsAndNormalize(snippet) {
  if (!snippet) return ''
  const withoutScripts = snippet
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
  const text = withoutScripts.replace(/<[^>]+>/g, ' ')
  return decodeHtmlEntities(text).replace(/\s+/g, ' ').trim()
}

function extractHeadingTitle(innerHtml) {
  const h1Match = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(innerHtml)
  if (h1Match) {
    const t = stripTagsAndNormalize(h1Match[1])
    if (t) return t
  }
  const h2Match = /<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(innerHtml)
  if (h2Match) {
    const t = stripTagsAndNormalize(h2Match[1])
    if (t) return t
  }
  return ''
}

function analyzeSlideInnerHtml(innerHtml, sectionAttrs) {
  let maxFragment = 0
  let hasVideo = false
  let hasEmbed =
    classTokens(sectionAttrs).includes('is-embed') || sectionAttrs.has('data-embed')

  const len = innerHtml.length
  let i = 0
  while (i < len) {
    const lt = innerHtml.indexOf('<', i)
    if (lt < 0) break
    if (innerHtml.startsWith('<!--', lt)) {
      const endComment = innerHtml.indexOf('-->', lt + 4)
      i = endComment < 0 ? len : endComment + 3
      continue
    }
    if (innerHtml[lt + 1] === '/' || innerHtml[lt + 1] === '!' || innerHtml[lt + 1] === '?') {
      const gt = innerHtml.indexOf('>', lt + 2)
      i = gt < 0 ? len : gt + 1
      continue
    }
    if (!/[a-zA-Z]/.test(innerHtml[lt + 1] || '')) {
      i = lt + 1
      continue
    }
    const tag = parseStartTag(innerHtml, lt)
    if (!tag) {
      i = lt + 1
      continue
    }
    if (tag.tagName === 'script' || tag.tagName === 'style') {
      i = findRawTextClose(innerHtml, tag.end, tag.tagName)
      continue
    }
    if (tag.tagName === 'video') {
      hasVideo = true
    }
    if (tag.tagName === 'iframe' || tag.attrs.has('data-embed')) {
      hasEmbed = true
    }
    const classes = classTokens(tag.attrs)
    if (classes.includes('fragment')) {
      for (const c of classes) {
        const m = /^f(\d+)$/.exec(c)
        if (m) {
          const n = Number.parseInt(m[1], 10)
          if (n > maxFragment) maxFragment = n
        }
      }
    }
    i = tag.end
  }

  return { fragmentCount: maxFragment, hasVideo, hasEmbed }
}

function extractDocumentTitle(html) {
  const m = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  return m ? stripTagsAndNormalize(m[1]) : ''
}

function slugifyId(raw, fallback) {
  const base = String(raw || '')
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return base || fallback
}

/**
 * Parse Cue/Longhand HTML deck without mutating or corrupting markup.
 * Returns accurate source offsets for every `<section class="slide">...</section>`.
 */
export function parseDeckHtml(html) {
  const len = html.length
  let i = 0
  let inDeckMain = false
  let mainDepth = 0
  let hasDeckContainer = false
  let deckIdAttr = null
  let deckMainStart = -1
  let deckMainEnd = -1

  // Track slides found inside <main class="deck"> and fallback document-wide slides
  const mainSlides = []
  const allSlides = []
  let activeSlide = null
  let slideSectionDepth = 0

  while (i < len) {
    const lt = html.indexOf('<', i)
    if (lt < 0) break

    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4)
      i = end < 0 ? len : end + 3
      continue
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const gt = html.indexOf('>', lt + 2)
      i = gt < 0 ? len : gt + 1
      continue
    }
    if (html[lt + 1] === '/') {
      const endTag = parseEndTag(html, lt)
      if (!endTag) {
        i = lt + 2
        continue
      }
      if (endTag.tagName === 'section' && activeSlide) {
        slideSectionDepth--
        if (slideSectionDepth === 0) {
          activeSlide.end = endTag.end
          activeSlide.innerEnd = endTag.start
          if (activeSlide.insideMain) mainSlides.push(activeSlide)
          allSlides.push(activeSlide)
          activeSlide = null
        }
      } else if (endTag.tagName === 'main' && inDeckMain) {
        mainDepth--
        if (mainDepth === 0) {
          inDeckMain = false
          deckMainEnd = endTag.end
        }
      }
      i = endTag.end
      continue
    }

    if (!/[a-zA-Z]/.test(html[lt + 1] || '')) {
      i = lt + 1
      continue
    }

    const startTag = parseStartTag(html, lt)
    if (!startTag) {
      i = lt + 1
      continue
    }

    if (startTag.tagName === 'script' || startTag.tagName === 'style') {
      i = findRawTextClose(html, startTag.end, startTag.tagName)
      continue
    }

    const classes = classTokens(startTag.attrs)

    if (startTag.tagName === 'main') {
      if (inDeckMain) {
        if (!startTag.selfClosing) mainDepth++
      } else if (classes.includes('deck') || startTag.attrs.get('id')?.value === 'deck') {
        hasDeckContainer = true
        deckIdAttr = startTag.attrs.get('data-deck-id')?.value || null
        deckMainStart = startTag.start
        if (!startTag.selfClosing) {
          inDeckMain = true
          mainDepth = 1
        }
      }
    } else if (!hasDeckContainer && classes.includes('deck')) {
      hasDeckContainer = true
      deckIdAttr = startTag.attrs.get('data-deck-id')?.value || null
    }

    if (startTag.tagName === 'section') {
      if (activeSlide) {
        if (!startTag.selfClosing) slideSectionDepth++
      } else if (classes.includes('slide')) {
        if (!startTag.selfClosing) {
          activeSlide = {
            start: startTag.start,
            openTagStart: startTag.start,
            openTagEnd: startTag.end,
            innerStart: startTag.end,
            innerEnd: -1,
            end: -1,
            attrs: startTag.attrs,
            insideMain: inDeckMain,
          }
          slideSectionDepth = 1
        }
      }
    }

    i = startTag.end
  }

  const chosenSlides = mainSlides.length > 0 ? mainSlides : allSlides
  const usedSlugs = new Set()
  const explicitIdCounts = new Map()

  const slides = chosenSlides.map((raw, idx) => {
    const rawHtml = html.slice(raw.start, raw.end)
    const innerHtml = html.slice(raw.innerStart, raw.innerEnd)
    const attrs = raw.attrs
    const explicitId = attrs.get('data-id')?.value?.trim() || null
    if (explicitId) {
      explicitIdCounts.set(explicitId, (explicitIdCounts.get(explicitId) || 0) + 1)
    }

    const dataTitle = attrs.get('data-title')?.value?.trim() || ''
    const dataPart = attrs.get('data-part')?.value?.trim() || null
    const dataChapter = attrs.has('data-chapter') ? attrs.get('data-chapter').value.trim() : null
    const appendix = attrs.has('data-appendix') && attrs.get('data-appendix').value.toLowerCase() !== 'false'
    const htmlNotes = attrs.get('data-notes')?.value || ''
    const title = dataTitle || extractHeadingTitle(innerHtml) || dataPart || `Slide ${idx + 1}`

    const baseSlug = explicitId || slugifyId(dataTitle || dataPart || `slide-${idx + 1}`, `slide-${idx + 1}`)
    let slug = baseSlug
    let suffix = 2
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix++}`
    }
    usedSlugs.add(slug)

    const innerInfo = analyzeSlideInnerHtml(innerHtml, attrs)

    return {
      slideNumber: idx + 1,
      dataId: explicitId,
      slug,
      title,
      part: dataPart,
      chapter: dataChapter,
      appendix,
      fragmentCount: innerInfo.fragmentCount,
      hasVideo: innerInfo.hasVideo,
      hasEmbed: innerInfo.hasEmbed,
      htmlNotes,
      notes: htmlNotes,
      notesSource: htmlNotes.trim() ? 'html' : 'none',
      start: raw.start,
      end: raw.end,
      openTagStart: raw.openTagStart,
      openTagEnd: raw.openTagEnd,
      attrs,
      rawHtml,
    }
  })

  const duplicateDataIds = []
  for (const [id, count] of explicitIdCounts.entries()) {
    if (count > 1) duplicateDataIds.push({ dataId: id, count })
  }

  const appendixSlideCount = slides.filter((s) => s.appendix).length
  const mainSlideCount = slides.length - appendixSlideCount

  return {
    title: extractDocumentTitle(html) || slides[0]?.title || '',
    deckId: deckIdAttr,
    hasDeckContainer,
    deckMainStart,
    deckMainEnd,
    slideCount: slides.length,
    mainSlideCount,
    appendixSlideCount,
    duplicateDataIds,
    slides,
  }
}

export function getSidecarNotesPath(deckPath) {
  return path.join(path.dirname(path.resolve(deckPath)), 'notes.md')
}

export function parseNotesSidecar(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const preambleLines = []
  const entries = []
  let current = null

  const headingRe = /^##\s+Slide\s+(\d+)(?:\s*\(([^)]+)\)|\s*[:\-\u2013\u2014]\s*(.*))?\s*$/i

  for (const line of lines) {
    const m = headingRe.exec(line)
    if (m) {
      if (current) {
        current.notes = current.lines.join('\n').trim()
        delete current.lines
        entries.push(current)
      }
      current = {
        slideNumber: Number.parseInt(m[1], 10),
        id: m[2] ? m[2].trim() : null,
        label: m[3] ? m[3].trim() : null,
        lines: [],
      }
    } else if (current) {
      current.lines.push(line)
    } else {
      preambleLines.push(line)
    }
  }

  if (current) {
    current.notes = current.lines.join('\n').trim()
    delete current.lines
    entries.push(current)
  }

  return {
    preamble: preambleLines.join('\n').trim(),
    entries,
  }
}

export function formatNotesSidecar(slidesWithNotes, { title = '', preamble = '' } = {}) {
  const header = preamble || `# ${title || 'Deck'} — Speaker Notes`
  const blocks = [header]
  for (const s of slidesWithNotes) {
    const idTag = s.dataId || s.slug || `slide-${s.slideNumber}`
    const body = (s.notes || '').trim()
    if (body) {
      blocks.push(`## Slide ${s.slideNumber} (${idTag})\n\n${body}`)
    } else {
      blocks.push(`## Slide ${s.slideNumber} (${idTag})`)
    }
  }
  return `${blocks.join('\n\n')}\n`
}

export function loadDeck(deckPath) {
  const resolvedPath = validateFilePath(deckPath, 'deckPath')
  const html = fs.readFileSync(resolvedPath, 'utf8')
  const parsed = parseDeckHtml(html)
  const sidecarPath = getSidecarNotesPath(resolvedPath)
  const hasNotesSidecar = fs.existsSync(sidecarPath) && fs.statSync(sidecarPath).isFile()

  let sidecar = null
  if (hasNotesSidecar) {
    const md = fs.readFileSync(sidecarPath, 'utf8')
    sidecar = parseNotesSidecar(md)
    const byExplicitId = new Map()
    const bySlug = new Map()
    for (const s of parsed.slides) {
      if (s.dataId && !byExplicitId.has(s.dataId)) byExplicitId.set(s.dataId, s)
      bySlug.set(s.slug, s)
    }
    for (const entry of sidecar.entries) {
      let slide = null
      if (entry.id) {
        slide = byExplicitId.get(entry.id) || bySlug.get(entry.id) || null
      }
      if (!slide && entry.slideNumber >= 1 && entry.slideNumber <= parsed.slides.length) {
        slide = parsed.slides[entry.slideNumber - 1]
      }
      if (slide) {
        if (entry.notes) {
          slide.notes = entry.notes
          slide.notesSource = 'sidecar'
        } else if (!slide.htmlNotes) {
          slide.notes = ''
          slide.notesSource = 'sidecar'
        }
      }
    }
  }

  return {
    deckPath: resolvedPath,
    html,
    sidecarPath,
    hasNotesSidecar,
    sidecar,
    ...parsed,
  }
}

export function resolveSlideIndex(slides, specifier) {
  if (typeof specifier === 'number') {
    if (!Number.isInteger(specifier) || specifier < 1 || specifier > slides.length) {
      throw new Error(`Slide number ${specifier} is out of range (1..${slides.length}).`)
    }
    return specifier - 1
  }
  if (typeof specifier === 'string') {
    const trimmed = specifier.trim()
    if (!trimmed) throw new Error('Slide specifier cannot be empty.')

    // Match explicit data-id first
    const byExplicit = slides.findIndex((s) => s.dataId === trimmed)
    if (byExplicit >= 0) return byExplicit

    // Match derived slug next
    const bySlug = slides.findIndex((s) => s.slug === trimmed)
    if (bySlug >= 0) return bySlug

    // Match 1-based numeric string (with optional leading #)
    const numMatch = /^#?(\d+)$/.exec(trimmed)
    if (numMatch) {
      const n = Number.parseInt(numMatch[1], 10)
      if (n >= 1 && n <= slides.length) return n - 1
      throw new Error(`Slide number ${n} is out of range (1..${slides.length}).`)
    }

    throw new Error(`Slide not found: "${specifier}"`)
  }
  throw new Error(`Invalid slide specifier type: ${typeof specifier}`)
}

export function getOutline(deckPath) {
  const deck = loadDeck(deckPath)
  return {
    deckPath: deck.deckPath,
    title: deck.title,
    deckId: deck.deckId,
    hasNotesSidecar: deck.hasNotesSidecar,
    notesSidecarPath: deck.hasNotesSidecar ? deck.sidecarPath : null,
    totalSlides: deck.slideCount,
    mainSlideCount: deck.mainSlideCount,
    appendixSlideCount: deck.appendixSlideCount,
    duplicateDataIds: deck.duplicateDataIds,
    slides: deck.slides.map((s) => ({
      slideNumber: s.slideNumber,
      dataId: s.dataId,
      slug: s.slug,
      title: s.title,
      part: s.part,
      chapter: s.chapter,
      appendix: s.appendix,
      fragmentCount: s.fragmentCount,
      hasVideo: s.hasVideo,
      hasEmbed: s.hasEmbed,
      notes: s.notes,
      notesSource: s.notesSource,
    })),
  }
}

export function getSlide(deckPath, slideSpecifier) {
  const deck = loadDeck(deckPath)
  const idx = resolveSlideIndex(deck.slides, slideSpecifier)
  const s = deck.slides[idx]
  return {
    deckPath: deck.deckPath,
    totalSlides: deck.slideCount,
    slideNumber: s.slideNumber,
    dataId: s.dataId,
    slug: s.slug,
    title: s.title,
    part: s.part,
    chapter: s.chapter,
    appendix: s.appendix,
    fragmentCount: s.fragmentCount,
    hasVideo: s.hasVideo,
    hasEmbed: s.hasEmbed,
    notes: s.notes,
    htmlNotes: s.htmlNotes,
    notesSource: s.notesSource,
    html: s.rawHtml,
  }
}

export function updateNotes(deckPath, updates, target = 'html') {
  if (target !== 'html' && target !== 'sidecar') {
    throw new Error(`Invalid target "${target}": expected "html" or "sidecar".`)
  }
  if (!Array.isArray(updates) || updates.length === 0) {
    throw new Error('updates must be a non-empty array of { slide, notes }.')
  }

  const deck = loadDeck(deckPath)
  if (deck.slides.length === 0) {
    throw new Error(`No slides found in ${deck.deckPath}`)
  }

  // Validate all updates atomically before writing
  const resolvedUpdates = new Map()
  for (const item of updates) {
    if (!item || typeof item !== 'object') {
      throw new Error('Each update entry must be an object with { slide, notes }.')
    }
    if (typeof item.notes !== 'string') {
      throw new Error(`notes must be a string for slide "${item.slide}".`)
    }
    const idx = resolveSlideIndex(deck.slides, item.slide)
    resolvedUpdates.set(idx, item.notes)
  }

  if (target === 'html') {
    const edits = []
    for (const [idx, newNotes] of resolvedUpdates.entries()) {
      const slide = deck.slides[idx]
      const encoded = encodeHtmlAttr(newNotes)
      const existingAttr = slide.attrs.get('data-notes')

      if (existingAttr) {
        edits.push({
          start: existingAttr.attrStart,
          end: existingAttr.attrEnd,
          replacement: `data-notes="${encoded}"`,
        })
      } else {
        const openTag = deck.html.slice(slide.openTagStart, slide.openTagEnd)
        const isMultiline = openTag.includes('\n')
        const insertPos = slide.openTagEnd - 1
        if (isMultiline) {
          // Match indentation of attributes inside <section ...>
          const lineMatches = openTag.match(/\n([ \t]+)[a-zA-Z]/g)
          const attrIndent = lineMatches
            ? lineMatches[lineMatches.length - 1].replace(/^\n/, '').slice(0, -1)
            : '        '
          const closeLineMatch = /\n([ \t]*)>$/.exec(openTag)
          if (closeLineMatch) {
            const closeStart = slide.openTagEnd - closeLineMatch[0].length
            edits.push({
              start: closeStart,
              end: slide.openTagEnd,
              replacement: `\n${attrIndent}data-notes="${encoded}"${closeLineMatch[0]}`,
            })
          } else {
            edits.push({
              start: insertPos,
              end: insertPos,
              replacement: `\n${attrIndent}data-notes="${encoded}"`,
            })
          }
        } else {
          edits.push({
            start: insertPos,
            end: insertPos,
            replacement: ` data-notes="${encoded}"`,
          })
        }
      }
    }

    edits.sort((a, b) => b.start - a.start)
    let updatedHtml = deck.html
    for (const edit of edits) {
      updatedHtml = updatedHtml.slice(0, edit.start) + edit.replacement + updatedHtml.slice(edit.end)
    }
    fs.writeFileSync(deck.deckPath, updatedHtml, 'utf8')

    return {
      deckPath: deck.deckPath,
      target: 'html',
      updatedCount: resolvedUpdates.size,
      updatedSlides: Array.from(resolvedUpdates.keys())
        .sort((a, b) => a - b)
        .map((idx) => ({
          slideNumber: idx + 1,
          dataId: deck.slides[idx].dataId,
          slug: deck.slides[idx].slug,
        })),
    }
  }

  // target === 'sidecar'
  const mergedSlides = deck.slides.map((s, idx) => ({
    slideNumber: s.slideNumber,
    dataId: s.dataId,
    slug: s.slug,
    notes: resolvedUpdates.has(idx) ? resolvedUpdates.get(idx) : s.notes,
  }))
  const content = formatNotesSidecar(mergedSlides, {
    title: deck.title,
    preamble: deck.sidecar?.preamble || '',
  })
  fs.writeFileSync(deck.sidecarPath, content, 'utf8')

  return {
    deckPath: deck.deckPath,
    sidecarPath: deck.sidecarPath,
    target: 'sidecar',
    updatedCount: resolvedUpdates.size,
    updatedSlides: Array.from(resolvedUpdates.keys())
      .sort((a, b) => a - b)
      .map((idx) => ({
        slideNumber: idx + 1,
        dataId: deck.slides[idx].dataId,
        slug: deck.slides[idx].slug,
      })),
  }
}

export function reorderSlides(deckPath, order) {
  if (!Array.isArray(order)) {
    throw new Error('order must be an array of 1-based slide numbers or data-ids.')
  }

  const deck = loadDeck(deckPath)
  const total = deck.slides.length
  if (total === 0) {
    throw new Error(`No slides found in ${deck.deckPath}`)
  }
  if (order.length !== total) {
    throw new Error(
      `order length (${order.length}) must match total slide count (${total}) so no slides are lost.`,
    )
  }

  const resolvedIndices = []
  const seen = new Set()
  for (const spec of order) {
    const idx = resolveSlideIndex(deck.slides, spec)
    if (seen.has(idx)) {
      throw new Error(
        `Duplicate slide in order: "${spec}" resolves to slide ${idx + 1}. order must be a valid permutation of all ${total} slides.`,
      )
    }
    seen.add(idx)
    resolvedIndices.push(idx)
  }

  // Rebuild HTML by placing slides[resolvedIndices[slot]].rawHtml into slot's [start, end)
  const parts = []
  let cursor = 0
  for (let slot = 0; slot < total; slot++) {
    const slotSlide = deck.slides[slot]
    const sourceSlide = deck.slides[resolvedIndices[slot]]
    parts.push(deck.html.slice(cursor, slotSlide.start))
    parts.push(sourceSlide.rawHtml)
    cursor = slotSlide.end
  }
  parts.push(deck.html.slice(cursor))
  const updatedHtml = parts.join('')
  fs.writeFileSync(deck.deckPath, updatedHtml, 'utf8')

  let sidecarUpdated = false
  if (deck.hasNotesSidecar) {
    const reorderedNotes = resolvedIndices.map((origIdx, newSlot) => {
      const orig = deck.slides[origIdx]
      return {
        slideNumber: newSlot + 1,
        dataId: orig.dataId,
        slug: orig.slug,
        notes: orig.notes,
      }
    })
    const md = formatNotesSidecar(reorderedNotes, {
      title: deck.title,
      preamble: deck.sidecar?.preamble || '',
    })
    fs.writeFileSync(deck.sidecarPath, md, 'utf8')
    sidecarUpdated = true
  }

  return {
    deckPath: deck.deckPath,
    totalSlides: total,
    sidecarUpdated,
    sidecarPath: sidecarUpdated ? deck.sidecarPath : null,
    newOrder: resolvedIndices.map((origIdx, newSlot) => ({
      newSlideNumber: newSlot + 1,
      previousSlideNumber: origIdx + 1,
      dataId: deck.slides[origIdx].dataId,
      slug: deck.slides[origIdx].slug,
      title: deck.slides[origIdx].title,
    })),
  }
}

export function discoverDecks(rootDir = process.cwd()) {
  const resolvedRoot = validateDirPath(rootDir, 'rootDir')
  const decks = []

  function walk(dir) {
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name) || entry.name.endsWith('.app')) continue
        walk(path.join(dir, entry.name))
      } else if (entry.isFile()) {
        if (!/\.html?$/i.test(entry.name)) continue
        const fullPath = path.join(dir, entry.name)
        let stat
        try {
          stat = fs.statSync(fullPath)
        } catch {
          continue
        }
        if (stat.size > 15 * 1024 * 1024) continue
        let html
        try {
          html = fs.readFileSync(fullPath, 'utf8')
        } catch {
          continue
        }
        // Quick pre-filter before full parse
        if (!html.includes('slide') || !html.includes('deck')) continue
        const parsed = parseDeckHtml(html)
        if (!parsed.hasDeckContainer || parsed.slideCount === 0) continue

        const sidecarPath = getSidecarNotesPath(fullPath)
        const hasNotesSidecar = fs.existsSync(sidecarPath) && fs.statSync(sidecarPath).isFile()

        decks.push({
          path: fullPath,
          relativePath: path.relative(resolvedRoot, fullPath),
          title: parsed.title,
          deckId: parsed.deckId,
          slideCount: parsed.slideCount,
          mainSlideCount: parsed.mainSlideCount,
          appendixSlideCount: parsed.appendixSlideCount,
          hasNotesSidecar,
          notesSidecarPath: hasNotesSidecar ? sidecarPath : null,
        })
      }
    }
  }

  walk(resolvedRoot)
  decks.sort((a, b) => a.relativePath.localeCompare(b.relativePath))

  return {
    rootDir: resolvedRoot,
    count: decks.length,
    decks,
  }
}
