import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { launchBrowser } from './browser.mjs'
import { loadDeck, resolveSlideIndex } from './deck-parser.mjs'
import { startDeckServer } from './static-server.mjs'

function formatConsoleArgs(args) {
  if (!Array.isArray(args) || args.length === 0) return ''
  return args
    .map((a) => {
      if (a.value !== undefined) return String(a.value)
      if (a.description) return a.description
      if (a.unserializableValue) return a.unserializableValue
      return a.type || ''
    })
    .filter(Boolean)
    .join(' ')
}

function readPngDimensions(buf) {
  // PNG signature (8 bytes) + IHDR length (4) + "IHDR" (4) + width (4) + height (4)
  if (!Buffer.isBuffer(buf) || buf.length < 24) return { pixelWidth: 0, pixelHeight: 0 }
  const isPng =
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  if (!isPng) return { pixelWidth: 0, pixelHeight: 0 }
  return {
    pixelWidth: buf.readUInt32BE(16),
    pixelHeight: buf.readUInt32BE(20),
  }
}

async function waitTwoFrames(page) {
  await page.evaluate(
    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
  )
}

async function applyTheme(page, theme) {
  const desired = theme === 'dark' ? 'dark' : 'light'
  await page.evaluate(`(() => {
    const desired = ${JSON.stringify(desired)}
    const cur = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
    if (cur !== desired) {
      if (typeof window.__deckstageCommand === 'function') {
        window.__deckstageCommand('theme')
      } else if (typeof window.__cueCommand === 'function') {
        window.__cueCommand('theme')
      } else {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }))
      }
    }
    if ((document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light') !== desired) {
      document.documentElement.dataset.theme = desired
    }
    return document.documentElement.dataset.theme || 'light'
  })()`)
  await waitTwoFrames(page)
}

async function gotoDeckSlide(page, slideNumber, { replayToStepZero = false } = {}) {
  await page.evaluate(`(() => {
    const targetHash = '#' + ${slideNumber}
    if (location.hash !== targetHash) {
      location.hash = targetHash
    }
    if (${JSON.stringify(replayToStepZero)}) {
      if (typeof window.__deckstageCommand === 'function') {
        window.__deckstageCommand('replay')
      } else if (typeof window.__cueCommand === 'function') {
        window.__cueCommand('replay')
      } else {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }))
      }
    }
  })()`)
  await waitTwoFrames(page)
}

async function advanceStep(page) {
  await page.evaluate(`(() => {
    if (typeof window.__deckstageCommand === 'function') {
      window.__deckstageCommand('next')
    } else if (typeof window.__cueCommand === 'function') {
      window.__cueCommand('next')
    } else {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    }
  })()`)
  await waitTwoFrames(page)
}

async function inspectFonts(page) {
  return page.evaluate(`(async () => {
    if (!document.fonts) {
      return { supported: false, piazzolla: 'unknown', goMono: 'unknown', faces: [] }
    }
    await document.fonts.ready
    const normalizeFamily = (f) => String(f || '').replace(/^['"]|['"]$/g, '').trim()
    const faces = Array.from(document.fonts)
    const targetSet = new Set(['piazzolla', 'go mono'])
    const toLoad = faces.filter((f) => targetSet.has(normalizeFamily(f.family).toLowerCase()))
    await Promise.allSettled(toLoad.map((f) => f.load()))
    await document.fonts.ready

    const summarized = faces.map((f) => ({
      family: normalizeFamily(f.family),
      weight: String(f.weight || ''),
      style: String(f.style || ''),
      status: String(f.status || ''),
    }))

    const familyStatus = (targetLower) => {
      const matching = summarized.filter((f) => f.family.toLowerCase() === targetLower)
      if (matching.length === 0) return 'not-declared'
      if (matching.some((f) => f.status === 'error')) return 'error'
      if (matching.every((f) => f.status === 'loaded')) return 'loaded'
      if (matching.some((f) => f.status === 'loaded')) return 'partial'
      return 'unloaded'
    }

    return {
      supported: true,
      piazzolla: familyStatus('piazzolla'),
      goMono: familyStatus('go mono'),
      loadedCount: summarized.filter((f) => f.status === 'loaded').length,
      totalDeclared: summarized.length,
      faces: summarized.filter((f) => targetSet.has(f.family.toLowerCase())),
    }
  })()`)
}

async function auditActiveSlideInPage(page) {
  return page.evaluate(`(async () => {
    const slide =
      document.querySelector('.deck > .slide.is-active') ||
      document.querySelector('.slide.is-active')
    if (!slide) {
      return { found: false }
    }

    // Wait briefly for any visible <img> inside the active slide to settle
    const imgs = Array.from(slide.querySelectorAll('img')).filter((img) => {
      const cs = getComputedStyle(img)
      return cs.display !== 'none' && cs.visibility !== 'hidden'
    })
    await Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve()
        return new Promise((resolve) => {
          const timer = setTimeout(resolve, 2500)
          const done = () => {
            clearTimeout(timer)
            resolve()
          }
          img.addEventListener('load', done, { once: true })
          img.addEventListener('error', done, { once: true })
        })
      }),
    )

    const scrollWidth = Math.round(slide.scrollWidth)
    const clientWidth = Math.round(slide.clientWidth)
    const scrollHeight = Math.round(slide.scrollHeight)
    const clientHeight = Math.round(slide.clientHeight)
    let overflowX = Math.max(0, scrollWidth - clientWidth)
    let overflowY = Math.max(0, scrollHeight - clientHeight)
    let hasOverflowX = scrollWidth > clientWidth + 2
    let hasOverflowY = scrollHeight > clientHeight + 2

    // CSS transform: scale(...) (such as Cue's fitDisplayMath on .math-display > .math-inner)
    // reduces visual bounds without changing untransformed scrollWidth/scrollHeight.
    // Reconcile against visual bounding rects whenever transform-scaled descendants exist.
    if (hasOverflowX || hasOverflowY) {
      const sr = slide.getBoundingClientRect()
      const descendants = Array.from(slide.querySelectorAll('*'))
      const hasScaled = descendants.some((el) => {
        if (el.dataset && el.dataset.mathScale) return true
        const t = getComputedStyle(el).transform
        return Boolean(t && t !== 'none')
      })
      if (hasScaled) {
        let visualOverflowX = 0
        let visualOverflowY = 0
        for (const el of descendants) {
          const cs = getComputedStyle(el)
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue
          if (el.classList.contains('is-pending') || el.closest('.is-pending')) continue
          const r = el.getBoundingClientRect()
          if (r.width === 0 && r.height === 0) continue
          const overX = Math.max(0, r.right - sr.right, sr.left - r.left)
          const overY = Math.max(0, r.bottom - sr.bottom, sr.top - r.top)
          if (overX > visualOverflowX) visualOverflowX = overX
          if (overY > visualOverflowY) visualOverflowY = overY
        }
        if (hasOverflowX && visualOverflowX <= 2) {
          hasOverflowX = false
          overflowX = 0
        } else if (hasOverflowX) {
          overflowX = Math.round(visualOverflowX)
        }
        if (hasOverflowY && visualOverflowY <= 2) {
          hasOverflowY = false
          overflowY = 0
        } else if (hasOverflowY) {
          overflowY = Math.round(visualOverflowY)
        }
      }
    }

    const brokenImages = imgs
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => ({
        src: img.getAttribute('src') || img.currentSrc || '',
        alt: img.getAttribute('alt') || '',
      }))

    const videoErrors = Array.from(slide.querySelectorAll('video'))
      .filter((v) => v.error !== null)
      .map((v) => ({
        src: v.getAttribute('src') || v.currentSrc || '',
        code: v.error ? v.error.code : null,
        message: v.error ? v.error.message || '' : '',
      }))

    return {
      found: true,
      scrollWidth,
      clientWidth,
      scrollHeight,
      clientHeight,
      overflowX,
      overflowY,
      hasOverflowX,
      hasOverflowY,
      imageCount: imgs.length,
      brokenImages,
      videoErrors,
    }
  })()`)
}

/**
 * Audit a Cue HTML deck in headless Chromium across all slides (and optionally all build steps).
 */
export async function checkDeck({
  deckPath,
  viewport = {},
  theme = 'light',
  includeSteps = false,
} = {}) {
  const deck = loadDeck(deckPath)
  if (deck.slideCount === 0) {
    throw new Error(`No slides found in deck: ${deck.deckPath}`)
  }

  const width = Number.isFinite(viewport?.width) ? Math.max(320, Math.round(viewport.width)) : 1280
  const height = Number.isFinite(viewport?.height) ? Math.max(240, Math.round(viewport.height)) : 720
  const normalizedTheme = theme === 'dark' ? 'dark' : 'light'

  const issues = []
  const pushIssue = (issue) => issues.push(issue)

  // Static checks: duplicate explicit data-ids
  for (const dup of deck.duplicateDataIds) {
    const matchingSlides = deck.slides
      .filter((s) => s.dataId === dup.dataId)
      .map((s) => s.slideNumber)
    pushIssue({
      slideNumber: matchingSlides[0] || 0,
      severity: 'error',
      code: 'duplicate-data-id',
      message: `Duplicate data-id "${dup.dataId}" found on slides ${matchingSlides.join(', ')}`,
      details: { dataId: dup.dataId, slides: matchingSlides },
    })
  }

  // Static checks: missing speaker notes warnings
  for (const s of deck.slides) {
    if (!s.notes || !s.notes.trim()) {
      pushIssue({
        slideNumber: s.slideNumber,
        severity: 'warning',
        code: 'missing-notes',
        message: `Slide ${s.slideNumber} ("${s.title}") has no speaker notes.`,
        details: { dataId: s.dataId, slug: s.slug },
      })
    }
  }

  const server = await startDeckServer(deck.deckPath)
  let browser = null

  try {
    browser = await launchBrowser()
    const page = await browser.newPage({ width, height, deviceScaleFactor: 1 })
    await page.setReducedMotion(true)

    let currentSlideNumber = 0
    let mainFrameId = null
    const requestMap = new Map()
    const seenNetworkErrors = new Set()

    page.on('Network.requestWillBeSent', (params) => {
      if (params.requestId && params.request?.url) {
        requestMap.set(params.requestId, {
          url: params.request.url,
          resourceType: params.type || 'Other',
          frameId: params.frameId || null,
          slideNumber: currentSlideNumber,
        })
      }
    })

    page.on('Network.responseReceived', (params) => {
      const status = params.response?.status
      if (typeof status !== 'number' || status < 400) return
      const reqInfo = requestMap.get(params.requestId)
      const url = params.response?.url || reqInfo?.url || ''
      const resourceType = params.type || reqInfo?.resourceType || 'Other'
      const frameId = params.frameId || reqInfo?.frameId || null
      const slideNum = reqInfo?.slideNumber ?? currentSlideNumber
      const isLocal = url.startsWith(server.baseUrl)
      const dedupeKey = `http:${status}:${url}`
      if (seenNetworkErrors.has(dedupeKey)) return
      seenNetworkErrors.add(dedupeKey)

      const isSubframeExternal =
        !isLocal &&
        ((mainFrameId && frameId && frameId !== mainFrameId) ||
          resourceType === 'Document' ||
          resourceType === 'Subdocument')
      pushIssue({
        slideNumber: slideNum,
        severity: isSubframeExternal ? 'warning' : 'error',
        code: 'http-error',
        message: `HTTP ${status} loading ${resourceType}: ${url}`,
        details: { url, status, statusText: params.response?.statusText || '', resourceType, isLocal },
      })
    })

    page.on('Network.loadingFailed', (params) => {
      if (params.canceled) return
      if (params.errorText === 'net::ERR_ABORTED') return
      const reqInfo = requestMap.get(params.requestId)
      const url = reqInfo?.url || ''
      const resourceType = params.type || reqInfo?.resourceType || 'Other'
      const frameId = reqInfo?.frameId || null
      const slideNum = reqInfo?.slideNumber ?? currentSlideNumber
      const isLocal = url.startsWith(server.baseUrl)
      const dedupeKey = `fail:${params.errorText}:${url}`
      if (seenNetworkErrors.has(dedupeKey)) return
      seenNetworkErrors.add(dedupeKey)

      const isSubframeExternal =
        !isLocal &&
        ((mainFrameId && frameId && frameId !== mainFrameId) ||
          resourceType === 'Document' ||
          resourceType === 'Subdocument')
      pushIssue({
        slideNumber: slideNum,
        severity: isSubframeExternal ? 'warning' : 'error',
        code: 'network-error',
        message: `Failed loading ${resourceType} (${params.errorText || 'unknown'}): ${url || '(unknown URL)'}`,
        details: { url, errorText: params.errorText || '', resourceType, isLocal },
      })
    })

    page.on('Runtime.exceptionThrown', (params) => {
      const detail = params.exceptionDetails || {}
      const msg =
        detail.exception?.description ||
        detail.text ||
        'Uncaught exception'
      pushIssue({
        slideNumber: currentSlideNumber,
        severity: 'error',
        code: 'page-error',
        message: `Uncaught page error: ${msg}`,
        details: { lineNumber: detail.lineNumber, columnNumber: detail.columnNumber, url: detail.url },
      })
    })

    page.on('Runtime.consoleAPICalled', (params) => {
      if (params.type !== 'error') return
      const text = formatConsoleArgs(params.args)
      pushIssue({
        slideNumber: currentSlideNumber,
        severity: 'error',
        code: 'console-error',
        message: `console.error: ${text || '(empty)'}`,
      })
    })

    page.on('Log.entryAdded', (params) => {
      const entry = params.entry
      if (!entry || entry.level !== 'error') return
      // Avoid duplicating network status errors already recorded by Network.responseReceived
      if (entry.source === 'network') return
      pushIssue({
        slideNumber: currentSlideNumber,
        severity: 'error',
        code: 'console-error',
        message: `Browser error (${entry.source || 'log'}): ${entry.text || ''}`,
        details: { url: entry.url || '', source: entry.source || '' },
      })
    })

    const initialUrl = includeSteps ? `${server.deckUrl}#1` : `${server.deckUrl}?still#1`
    const navRes = await page.navigate(initialUrl)
    mainFrameId = navRes?.frameId || null
    await applyTheme(page, normalizedTheme)

    const fonts = await inspectFonts(page)
    if (fonts.supported) {
      if (fonts.piazzolla === 'error') {
        pushIssue({
          slideNumber: 0,
          severity: 'error',
          code: 'font-load-error',
          message: 'Self-hosted font "Piazzolla" failed to load.',
        })
      } else if (fonts.piazzolla === 'not-declared') {
        pushIssue({
          slideNumber: 0,
          severity: 'warning',
          code: 'font-not-declared',
          message: 'Self-hosted font "Piazzolla" is not declared in this deck.',
        })
      }

      if (fonts.goMono === 'error') {
        pushIssue({
          slideNumber: 0,
          severity: 'error',
          code: 'font-load-error',
          message: 'Self-hosted font "Go Mono" failed to load.',
        })
      } else if (fonts.goMono === 'not-declared') {
        pushIssue({
          slideNumber: 0,
          severity: 'warning',
          code: 'font-not-declared',
          message: 'Self-hosted font "Go Mono" is not declared in this deck.',
        })
      }
    }

    const slideMetrics = []

    for (const slide of deck.slides) {
      currentSlideNumber = slide.slideNumber
      const maxSteps = includeSteps ? slide.fragmentCount : 0
      const stepResults = []

      await gotoDeckSlide(page, slide.slideNumber, { replayToStepZero: includeSteps })

      for (let stepIdx = 0; stepIdx <= maxSteps; stepIdx++) {
        if (stepIdx > 0) {
          await advanceStep(page)
        }
        const m = await auditActiveSlideInPage(page)
        const stepLabel = includeSteps ? ` (step ${stepIdx}/${maxSteps})` : ''
        stepResults.push({ step: includeSteps ? stepIdx : null, ...m })

        if (!m.found) {
          pushIssue({
            slideNumber: slide.slideNumber,
            severity: 'error',
            code: 'slide-not-active',
            message: `Slide ${slide.slideNumber}${stepLabel} did not become active.`,
          })
          continue
        }

        if (m.hasOverflowX || m.hasOverflowY) {
          const dirs = []
          if (m.hasOverflowX) dirs.push(`horizontal +${m.overflowX}px (${m.scrollWidth} > ${m.clientWidth})`)
          if (m.hasOverflowY) dirs.push(`vertical +${m.overflowY}px (${m.scrollHeight} > ${m.clientHeight})`)
          pushIssue({
            slideNumber: slide.slideNumber,
            severity: 'error',
            code: 'overflow',
            message: `Slide ${slide.slideNumber}${stepLabel} overflows: ${dirs.join(', ')}`,
            details: {
              step: includeSteps ? stepIdx : null,
              scrollWidth: m.scrollWidth,
              clientWidth: m.clientWidth,
              scrollHeight: m.scrollHeight,
              clientHeight: m.clientHeight,
              overflowX: m.overflowX,
              overflowY: m.overflowY,
            },
          })
        }

        for (const img of m.brokenImages || []) {
          pushIssue({
            slideNumber: slide.slideNumber,
            severity: 'error',
            code: 'broken-image',
            message: `Broken image on slide ${slide.slideNumber}${stepLabel}: ${img.src || '(empty src)'}`,
            details: { ...img, step: includeSteps ? stepIdx : null },
          })
        }

        for (const vErr of m.videoErrors || []) {
          pushIssue({
            slideNumber: slide.slideNumber,
            severity: 'error',
            code: 'video-error',
            message: `Video error on slide ${slide.slideNumber}${stepLabel}: ${vErr.src || '(no src)'} (code ${vErr.code})`,
            details: { ...vErr, step: includeSteps ? stepIdx : null },
          })
        }
      }

      slideMetrics.push({
        slideNumber: slide.slideNumber,
        dataId: slide.dataId,
        slug: slide.slug,
        title: slide.title,
        appendix: slide.appendix,
        fragmentCount: slide.fragmentCount,
        stepsChecked: stepResults.length,
      })
    }

    await page.close()

    issues.sort((a, b) => (a.slideNumber || 0) - (b.slideNumber || 0))
    const errorCount = issues.filter((i) => i.severity === 'error').length
    const warningCount = issues.filter((i) => i.severity === 'warning').length

    const perSlide = slideMetrics.map((sm) => {
      const slideIssues = issues.filter((i) => i.slideNumber === sm.slideNumber)
      return {
        ...sm,
        pass: slideIssues.every((i) => i.severity !== 'error'),
        errorCount: slideIssues.filter((i) => i.severity === 'error').length,
        warningCount: slideIssues.filter((i) => i.severity === 'warning').length,
        issues: slideIssues,
      }
    })

    const deckLevelIssues = issues.filter((i) => !i.slideNumber)

    return {
      pass: errorCount === 0,
      deckPath: deck.deckPath,
      title: deck.title,
      viewport: { width, height },
      theme: normalizedTheme,
      includeSteps: Boolean(includeSteps),
      totalSlides: deck.slideCount,
      mainSlideCount: deck.mainSlideCount,
      appendixSlideCount: deck.appendixSlideCount,
      hasNotesSidecar: deck.hasNotesSidecar,
      errorCount,
      warningCount,
      fonts,
      deckLevelIssues,
      issues,
      slides: perSlide,
    }
  } finally {
    if (browser) await browser.close()
    await server.close()
  }
}

/**
 * Render high-DPI PNG screenshots of requested slides (or all slides) in settled state
 * or for every build step when includeSteps is true.
 */
export async function screenshotSlides({
  deckPath,
  slides = null,
  outputDir = null,
  theme = 'light',
  width = 1920,
  height = 1080,
  deviceScaleFactor = 2,
  includeSteps = false,
  returnImages = false,
} = {}) {
  const deck = loadDeck(deckPath)
  if (deck.slideCount === 0) {
    throw new Error(`No slides found in deck: ${deck.deckPath}`)
  }

  const w = Number.isFinite(width) ? Math.max(320, Math.round(width)) : 1920
  const h = Number.isFinite(height) ? Math.max(240, Math.round(height)) : 1080
  const dpr = Number.isFinite(deviceScaleFactor) ? Math.max(1, Math.min(3, deviceScaleFactor)) : 2
  const normalizedTheme = theme === 'dark' ? 'dark' : 'light'

  let targetSlides
  if (Array.isArray(slides) && slides.length > 0) {
    const seen = new Set()
    targetSlides = []
    for (const spec of slides) {
      const idx = resolveSlideIndex(deck.slides, spec)
      if (!seen.has(idx)) {
        seen.add(idx)
        targetSlides.push(deck.slides[idx])
      }
    }
  } else {
    targetSlides = deck.slides
  }

  const outDir = outputDir
    ? path.resolve(outputDir)
    : fs.mkdtempSync(path.join(os.tmpdir(), 'cue-mcp-shots-'))
  fs.mkdirSync(outDir, { recursive: true })

  const server = await startDeckServer(deck.deckPath)
  let browser = null

  try {
    browser = await launchBrowser()
    const page = await browser.newPage({ width: w, height: h, deviceScaleFactor: dpr })
    await page.setReducedMotion(true)

    const firstSlide = targetSlides[0].slideNumber
    const initialUrl = includeSteps
      ? `${server.deckUrl}#${firstSlide}`
      : `${server.deckUrl}?still#${firstSlide}`
    await page.navigate(initialUrl)
    await applyTheme(page, normalizedTheme)
    await inspectFonts(page)

    const screenshots = []
    const rawBuffers = []
    const padWidth = String(deck.slideCount).length < 2 ? 2 : String(deck.slideCount).length

    for (const slide of targetSlides) {
      const maxSteps = includeSteps ? slide.fragmentCount : 0
      await gotoDeckSlide(page, slide.slideNumber, { replayToStepZero: includeSteps })

      for (let stepIdx = 0; stepIdx <= maxSteps; stepIdx++) {
        if (stepIdx > 0) {
          await advanceStep(page)
        }
        await waitTwoFrames(page)

        const pngBuf = await page.screenshot({ format: 'png' })
        const dims = readPngDimensions(pngBuf)
        const numStr = String(slide.slideNumber).padStart(padWidth, '0')
        const filename = includeSteps
          ? `slide-${numStr}-step-${stepIdx}.png`
          : `slide-${numStr}.png`
        const filePath = path.join(outDir, filename)
        fs.writeFileSync(filePath, pngBuf)

        screenshots.push({
          slideNumber: slide.slideNumber,
          step: includeSteps ? stepIdx : null,
          dataId: slide.dataId,
          slug: slide.slug,
          title: slide.title,
          path: filePath,
          pixelWidth: dims.pixelWidth,
          pixelHeight: dims.pixelHeight,
          bytes: pngBuf.length,
        })
        if (returnImages) {
          rawBuffers.push(pngBuf)
        }
      }
    }

    await page.close()

    const MAX_INLINE_IMAGES = 6
    let imageBlocks = []
    let imagesIncluded = false
    let imagesOmittedReason = null

    if (returnImages) {
      if (rawBuffers.length <= MAX_INLINE_IMAGES) {
        imagesIncluded = true
        imageBlocks = rawBuffers.map((buf) => ({
          type: 'image',
          data: buf.toString('base64'),
          mimeType: 'image/png',
        }))
      } else {
        imagesOmittedReason = `Captured ${rawBuffers.length} images (exceeds inline limit of ${MAX_INLINE_IMAGES}); PNGs are saved in ${outDir}.`
      }
    }

    return {
      deckPath: deck.deckPath,
      outputDir: outDir,
      theme: normalizedTheme,
      viewport: { width: w, height: h, deviceScaleFactor: dpr },
      includeSteps: Boolean(includeSteps),
      count: screenshots.length,
      screenshots,
      imagesIncluded,
      imagesOmittedReason,
      imageBlocks,
    }
  } finally {
    if (browser) await browser.close()
    await server.close()
  }
}
