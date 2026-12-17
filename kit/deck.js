/* Cue Longhand Web Deck Runtime
   Zero-dependency engine: causal click steps, visual miniature Overview (o), synced Presenter Console (w / ?presenter=1),
   projector-matched geometry lock, Laser + group-fading ink (l), calligraphic Pen (d), Highlighter (h), Spotlight + DOM snap (i),
   Black Curtain (b / .), Appendix slides, Click-to-zoom figures (synced), Numeric Q&A jump, Two-axis arrows,
   Iframe keyboard relay & focus recovery, Copy Slide as 2x PNG (Shift+C), Citations, Auto-fit display math,
   Chapter bar & agenda highlight, multi-video playback, full-bleed embeds, and native WKWebView (deckSync) bridge. */

;(() => {
  document.documentElement.classList.add('js')
  const deck = document.getElementById('deck')
  if (!deck) return
  const slides = Array.from(deck.querySelectorAll(':scope > .slide'))
  if (!slides.length) return

  deck.setAttribute('tabindex', '-1')

  // Auto-mount chrome UI if the HTML document only declared <main id="deck">
  function ensureEl(id, html, parent = document.body, position = 'beforeend') {
    let el = document.getElementById(id)
    if (!el) {
      parent.insertAdjacentHTML(position, html)
      el = document.getElementById(id)
    }
    return el
  }

  // Appendix / Backup slide detection
  const isAppendixSlide = (i) => Boolean(slides[i] && 'appendix' in slides[i].dataset)
  const nonAppendixCount = slides.filter((s) => !('appendix' in s.dataset)).length
  const mainSlides = nonAppendixCount > 0 ? nonAppendixCount : slides.length

  function formatSlidePos(i, { dot = false } = {}) {
    let text
    if (mainSlides < slides.length) {
      text = isAppendixSlide(i) ? `Slide ${i + 1} / ${mainSlides} (Appendix)` : `Slide ${i + 1} / ${mainSlides}`
    } else {
      text = `Slide ${i + 1} of ${slides.length}`
    }
    return dot ? `${text}.` : text
  }

  const progressTrack = ensureEl(
    'progressTrack',
    '<div class="progress-track" id="progressTrack" aria-hidden="true"></div>',
    document.body,
    'afterbegin',
  )
  const stageSpotlight = ensureEl(
    'stageSpotlight',
    '<div class="stage-spotlight" id="stageSpotlight" aria-hidden="true"><div class="stage-spot-hole" id="stageSpotHole"></div></div>',
    deck,
    'beforeend',
  )
  const stageSpotHole = document.getElementById('stageSpotHole')
  const stageHi = ensureEl('stageHi', '<canvas class="stage-hi" id="stageHi" aria-hidden="true"></canvas>', deck, 'beforeend')
  const stageInk = ensureEl('stageInk', '<canvas class="stage-ink" id="stageInk" aria-hidden="true"></canvas>', deck, 'beforeend')
  const stageCurtain = ensureEl('stageCurtain', '<div class="stage-curtain" id="stageCurtain" aria-hidden="true"></div>')
  const stageToast = ensureEl('stageToast', '<div class="stage-toast" id="stageToast" aria-live="polite" aria-atomic="true"></div>')
  const drawDock = ensureEl(
    'drawDock',
    `<aside class="draw-dock" id="drawDock" role="toolbar" aria-orientation="vertical" aria-label="Draw and annotation tools">
      <button type="button" class="dd-btn is-laser" data-dd-tool="laser" aria-pressed="false" aria-label="Laser pointer (l)" data-tip="Laser · l">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="9" cy="9" r="2.6" fill="currentColor" stroke="none"/><path d="M9 2.5v2M9 13.5v2M2.5 9h2M13.5 9h2M4.4 4.4l1.4 1.4M12.2 12.2l1.4 1.4M13.6 4.4l-1.4 1.4M5.8 12.2l-1.4 1.4"/></svg>
      </button>
      <button type="button" class="dd-btn" data-dd-tool="pen" aria-pressed="false" aria-label="Pen (d)" data-tip="Pen · d">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12.8 2.8a1.7 1.7 0 0 1 2.4 2.4l-8.4 8.4-3.6 1 1-3.6 8.6-8.2Z"/><path d="m11 4.6 2.4 2.4"/></svg>
      </button>
      <button type="button" class="dd-btn" data-dd-tool="highlighter" aria-pressed="false" aria-label="Highlighter (h)" data-tip="Highlight · h">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m11.5 3 3.5 3.5-6.6 6.6-4.2.9.9-4.2L11.5 3Z"/><path d="M3 15.5h12"/></svg>
      </button>
      <button type="button" class="dd-btn" data-dd-tool="eraser" aria-pressed="false" aria-label="Eraser (e)" data-tip="Eraser · e">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m7.2 14.5-4-4a1.5 1.5 0 0 1 0-2.1l5.7-5.7a1.5 1.5 0 0 1 2.1 0l4 4a1.5 1.5 0 0 1 0 2.1l-5.7 5.7H7.2Z"/><path d="m6.4 6.4 5.2 5.2M9.5 14.5H15"/></svg>
      </button>
      <span class="dd-sep" aria-hidden="true"></span>
      <button type="button" class="dd-btn" data-dd-tool="arrow" aria-pressed="false" aria-label="Arrow (a)" data-tip="Arrow · a">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 14.5 14 4"/><path d="M7.5 4H14v6.5"/></svg>
      </button>
      <button type="button" class="dd-btn" data-dd-tool="rect" aria-pressed="false" aria-label="Rectangle (r)" data-tip="Box · r">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="3" y="4" width="12" height="10" rx="2"/></svg>
      </button>
      <button type="button" class="dd-btn" data-dd-tool="ellipse" aria-pressed="false" aria-label="Circle / Ellipse (c)" data-tip="Circle · c">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="9" cy="9" r="5.5"/></svg>
      </button>
      <button type="button" class="dd-btn" data-dd-tool="spotlight" aria-pressed="false" aria-label="Spotlight (i)" data-tip="Spotlight · i">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="9" cy="9" r="4"/><circle cx="9" cy="9" r="7" stroke-dasharray="2.4 2.6"/></svg>
      </button>
      <span class="dd-sep" aria-hidden="true"></span>
      <div class="dd-colors" role="group" aria-label="Ink colors">
        <button type="button" class="dd-swatch" data-dd-color="1" style="--swatch-color: var(--alert)" aria-pressed="true" aria-label="Crimson (1)" title="Crimson (1)"></button>
        <button type="button" class="dd-swatch" data-dd-color="2" style="--swatch-color: var(--data-2)" aria-pressed="false" aria-label="Fjord (2)" title="Fjord (2)"></button>
        <button type="button" class="dd-swatch" data-dd-color="3" style="--swatch-color: var(--data-3)" aria-pressed="false" aria-label="Ochre (3)" title="Ochre (3)"></button>
        <button type="button" class="dd-swatch" data-dd-color="4" style="--swatch-color: var(--ink)" aria-pressed="false" aria-label="Ink (4)" title="Ink (4)"></button>
      </div>
      <span class="dd-sep" aria-hidden="true"></span>
      <button type="button" class="dd-btn" id="ddUndo" aria-label="Undo (⌘Z)" data-tip="Undo · ⌘Z">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7.5H11a3.5 3.5 0 1 1 0 7H8.5"/><path d="M7.2 4.8 4.2 7.5l3 2.7"/></svg>
      </button>
      <button type="button" class="dd-btn is-danger" id="ddClear" aria-label="Clear slide ink (x)" data-tip="Clear all · x">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 5h11M7 5V3.5h4V5M5 5l.8 9.5h6.4L13 5"/></svg>
      </button>
      <button type="button" class="dd-btn" id="ddClose" aria-label="Done drawing (Esc)" data-tip="Done · Esc">
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="m5 5 8 8M13 5l-8 8"/></svg>
      </button>
    </aside>`,
  )
  const embedPill = ensureEl(
    'embedPill',
    `<div class="embed-pill" id="embedPill" role="region" aria-label="Embedded webpage slide controls">
      <button type="button" class="ep-status" id="epStatus" title="Click (or press Esc) to return keyboard focus to Cue">
        <span class="ep-dot" aria-hidden="true"></span>
        <span id="epLabel">Slide 1</span>
        <span class="ep-meta" id="epMeta"></span>
      </button>
      <span class="ep-sep" aria-hidden="true"></span>
      <button type="button" class="ep-btn" id="epPrev" title="Previous slide (← or ⌘[)" aria-label="Previous slide">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5 5.5 8 10 12.5"/></svg>
      </button>
      <button type="button" class="ep-btn" id="epNext" title="Next slide (→ or ⌘])" aria-label="Next slide">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5 10.5 8 6 12.5"/></svg>
      </button>
      <button type="button" class="ep-btn" id="epReset" title="Reset embedded page to original URL" aria-label="Reset embedded page">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 8a4.5 4.5 0 1 1-1.3-3.2"/><path d="M12.5 3.2v2.3h-2.3"/></svg>
      </button>
      <button type="button" class="ep-btn" id="epDraw" title="Draw or laser over embedded page (d)" aria-label="Draw over embedded page" aria-pressed="false">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.3 2.5a1.5 1.5 0 0 1 2.1 2.1l-7.2 7.2-3 .8.8-3 7.3-7.1Z"/></svg>
      </button>
      <button type="button" class="ep-btn" id="epOpen" title="Open embedded page in browser" aria-label="Open embedded page in browser">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3.5H4a1 1 0 0 0-1 1v7.5a1 1 0 0 0 1 1h7.5a1 1 0 0 0 1-1V9.5"/><path d="M9.5 3h3.5v3.5M13 3 7.5 8.5"/></svg>
      </button>
    </div>`,
  )

  const notesDrawer = ensureEl(
    'notesDrawer',
    '<aside class="notes-drawer" id="notesDrawer" aria-label="Presenter notes" hidden><strong>Speaker notes.</strong> <span id="notesText"></span></aside>',
  )
  const presenterShell = ensureEl(
    'presenterShell',
    `<section class="pr-shell" id="presenterShell" aria-label="Presenter console" hidden>
      <header class="pr-bar">
        <p class="pr-pos"><strong id="prPos">${formatSlidePos(0)}</strong> <span id="prStep"></span> <span id="prTitle"></span></p>
        <div class="pr-timer-group">
          <span class="pr-clock" id="prClock">00:00</span>
          <button type="button" class="word-btn" id="prTimerToggle">Start</button>
          <button type="button" class="word-btn" id="prTimerReset">Reset</button>
          <span class="pr-wall-clock" id="prWallClock" title="Current wall-clock time"></span>
          <span class="pr-sync" id="prSync">Waiting for audience window</span>
        </div>
        <div class="pr-actions">
          <button type="button" class="word-btn" id="prPrev">Prev</button>
          <button type="button" class="word-btn" id="prNext">Next</button>
          <button type="button" class="word-btn" id="prReplay">Replay<kbd>r</kbd></button>
          <button type="button" class="word-btn" id="prCopyPng" title="Copy current slide as 2x PNG (Shift+C)">Copy PNG<kbd>⇧C</kbd></button>
          <button type="button" class="word-btn" id="prTheme"><span id="prThemeWord">Dark</span><kbd>t</kbd></button>
          <button type="button" class="word-btn" id="prOpenAudience">Audience</button>
        </div>
      </header>
      <div class="pr-toolstrip" id="prToolstrip" role="toolbar" aria-label="Stage annotation tools">
        <div class="pr-tool-group">
          <button type="button" class="pr-tool-btn" id="prToolLaser" data-tool="laser" aria-pressed="false">Laser<kbd>l</kbd></button>
          <button type="button" class="pr-tool-btn" id="prToolPen" data-tool="pen" aria-pressed="false">Pen<kbd>d</kbd></button>
          <button type="button" class="pr-tool-btn" id="prToolHighlighter" data-tool="highlighter" aria-pressed="false">Highlight<kbd>h</kbd></button>
          <button type="button" class="pr-tool-btn" id="prToolArrow" data-tool="arrow" aria-pressed="false">Arrow<kbd>a</kbd></button>
          <button type="button" class="pr-tool-btn" id="prToolRect" data-tool="rect" aria-pressed="false">Box<kbd>r</kbd></button>
          <button type="button" class="pr-tool-btn" id="prToolEllipse" data-tool="ellipse" aria-pressed="false">Circle<kbd>c</kbd></button>
          <button type="button" class="pr-tool-btn" id="prToolEraser" data-tool="eraser" aria-pressed="false">Eraser<kbd>e</kbd></button>
          <button type="button" class="pr-tool-btn" id="prToolSpotlight" data-tool="spotlight" aria-pressed="false">Spot<kbd>i</kbd></button>
          <span class="pr-sep" aria-hidden="true"></span>
          <button type="button" class="pr-swatch" data-color="1" style="--swatch-color: var(--alert)" aria-pressed="true" aria-label="Crimson ink (1)" title="Crimson (1)"></button>
          <button type="button" class="pr-swatch" data-color="2" style="--swatch-color: var(--data-2)" aria-pressed="false" aria-label="Fjord ink (2)" title="Fjord (2)"></button>
          <button type="button" class="pr-swatch" data-color="3" style="--swatch-color: var(--data-3)" aria-pressed="false" aria-label="Ochre ink (3)" title="Ochre (3)"></button>
          <button type="button" class="pr-swatch" data-color="4" style="--swatch-color: var(--ink)" aria-pressed="false" aria-label="Primary ink (4)" title="Ink (4)"></button>
          <span class="pr-sep" aria-hidden="true"></span>
          <button type="button" class="pr-tool-btn" id="prToolUndo">Undo<kbd>⌘Z</kbd></button>
          <button type="button" class="pr-tool-btn" id="prToolClear">Clear<kbd>x</kbd></button>
          <button type="button" class="pr-tool-btn is-curtain" id="prToolCurtain" aria-pressed="false">Curtain<kbd>b</kbd></button>
        </div>
        <div class="pr-tool-right">
          <span class="pr-native-warn" id="prNativeWarn" hidden></span>
          <span class="pr-curtain-banner" id="prCurtainBanner" hidden>Curtain on, audience blacked out (b / .)</span>
          <span class="pr-hint" id="prToolHint">Shift+drag: square/circle · Esc: off</span>
        </div>
      </div>
      <div class="pr-stage">
        <div class="pr-pane">
          <div class="pr-pane-head"><strong>Current slide</strong><span id="prCurMeta"></span></div>
          <div class="pr-viewport is-current" id="prCurViewport">
            <div class="pr-curtain-veil" id="prCurtainVeil" hidden><span>Audience screen blacked out</span></div>
            <div class="pr-capture" id="prCapture" aria-hidden="true"></div>
          </div>
        </div>
        <div class="pr-pane">
          <div class="pr-pane-head"><strong id="prNextLabel">Next slide</strong><span id="prNextMeta"></span></div>
          <div class="pr-viewport" id="prNextViewport"></div>
        </div>
      </div>
      <div class="pr-notes-wrap">
        <p class="pr-notes-label">Speaker notes</p>
        <p class="pr-notes-body" id="prNotes"></p>
      </div>
    </section>`,
  )
  const fsTrigger = ensureEl(
    'fsTrigger',
    `<button type="button" class="fs-trigger" id="fsTrigger" aria-label="Enter fullscreen" aria-keyshortcuts="f" title="Fullscreen (f)">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">
        <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" />
      </svg>
      <span>Fullscreen</span><kbd>f</kbd>
    </button>`,
  )
  const stageMenuZone = ensureEl(
    'stageMenuZone',
    `<nav class="stage-menu-zone" id="stageMenuZone" aria-label="Stage controls">
      <div class="stage-menu-bar">
        <button type="button" class="sm-btn" id="smPrev" title="Previous slide (Left arrow)" aria-label="Previous slide">&larr;</button>
        <button type="button" class="sm-btn" id="smNext" title="Next slide (Right arrow)" aria-label="Next slide">&rarr;</button>
        <span class="sm-sep" id="smEmbedSep" hidden></span>
        <button type="button" class="sm-btn" id="smReload" title="Reload embedded page" hidden>Reload</button>
        <button type="button" class="sm-btn" id="smOpenUrl" title="Open embedded page in new tab" hidden>Open &nearr;</button>
        <span class="sm-sep"></span>
        <button type="button" class="sm-btn" id="smDraw" title="Draw tools & sidebar (d)" aria-label="Draw tools">Draw</button>
        <button type="button" class="sm-btn" id="smToggle" aria-expanded="false" aria-controls="stageMenuPanel" aria-keyshortcuts="m">Menu</button>
      </div>
      <div class="stage-menu-panel" id="stageMenuPanel" role="menu" hidden>
        <p class="sm-head"><strong id="smPos">${formatSlidePos(0)}</strong></p>
        <button type="button" class="sm-item" role="menuitem" id="smOverview"><span>Overview</span><kbd>o</kbd></button>
        <button type="button" class="sm-item" role="menuitem" id="smPresenter"><span>Presenter Console</span><kbd>w</kbd></button>
        <button type="button" class="sm-item" role="menuitem" id="smNotes"><span>Speaker Notes</span><kbd>s</kbd></button>
        <button type="button" class="sm-item" role="menuitem" id="smTheme"><span id="smThemeWord">Dark theme</span><kbd>t</kbd></button>
        <button type="button" class="sm-item" role="menuitem" id="smReplay"><span>Replay slide</span><kbd>r</kbd></button>
        <button type="button" class="sm-item" role="menuitem" id="smCopyPng"><span>Copy slide PNG</span><kbd>⇧C</kbd></button>
        <button type="button" class="sm-item" role="menuitem" id="smFull"><span id="smFullWord">Fullscreen</span><kbd>f</kbd></button>
        <hr class="sm-divider" id="smEmbedDiv" hidden />
        <button type="button" class="sm-item" role="menuitem" id="smMenuReload" hidden><span>Reload embedded page</span></button>
        <button type="button" class="sm-item" role="menuitem" id="smMenuOpen" hidden><span>Open page in browser</span></button>
      </div>
    </nav>`,
  )
  const overview = ensureEl(
    'overview',
    `<dialog class="overview" id="overview" aria-label="Slide overview">
      <div class="ov-inner">
        <header class="ov-bar">
          <p class="ov-where">
            <span class="ov-pos" id="ovPos">${formatSlidePos(0, { dot: true })}</span> <span id="ovTitle"></span>
            <span class="ov-keys">Arrow keys choose a slide and Enter opens it. <kbd>r</kbd> replays a slide. <kbd>w</kbd> opens presenter view. <kbd>o</kbd> or <kbd>Escape</kbd> closes.</span>
          </p>
          <div class="ov-actions">
            <button type="button" class="word-btn" id="ovCopyPng" aria-keyshortcuts="Shift+C">Copy PNG<kbd>⇧C</kbd></button>
            <button type="button" class="word-btn" id="ovPresenter" aria-keyshortcuts="w">Presenter<kbd>w</kbd></button>
            <button type="button" class="word-btn" id="ovNotes" aria-pressed="false" aria-keyshortcuts="s">Notes<kbd>s</kbd></button>
            <button type="button" class="word-btn" id="ovTheme" aria-keyshortcuts="t"><span id="ovThemeWord">Dark</span><kbd>t</kbd></button>
            <button type="button" class="word-btn" id="ovFull" aria-keyshortcuts="f"><span id="ovFullWord">Fullscreen</span><kbd>f</kbd></button>
            <button type="button" class="word-btn" id="ovClose" aria-keyshortcuts="o Escape">Close<kbd>o</kbd></button>
          </div>
        </header>
        <ol class="ov-grid" id="ovGrid"></ol>
      </div>
    </dialog>`,
  )

  const hiCtx = stageHi.getContext('2d')
  const inkCtx = stageInk.getContext('2d')
  const notesText = document.getElementById('notesText')
  const ovGrid = document.getElementById('ovGrid')
  const ovPos = document.getElementById('ovPos')
  const ovTitle = document.getElementById('ovTitle')
  const ovNotes = document.getElementById('ovNotes')
  const ovTheme = document.getElementById('ovTheme')
  const ovThemeWord = document.getElementById('ovThemeWord')
  const ovFull = document.getElementById('ovFull')
  const ovFullWord = document.getElementById('ovFullWord')
  const ovClose = document.getElementById('ovClose')
  const ovPresenter = document.getElementById('ovPresenter')
  const ovCopyPng = document.getElementById('ovCopyPng')
  const prPos = document.getElementById('prPos')
  const prStep = document.getElementById('prStep')
  const prTitle = document.getElementById('prTitle')
  const prClock = document.getElementById('prClock')
  const prWallClock = document.getElementById('prWallClock')
  const prTimerToggle = document.getElementById('prTimerToggle')
  const prTimerReset = document.getElementById('prTimerReset')
  const prSync = document.getElementById('prSync')
  const prPrev = document.getElementById('prPrev')
  const prNext = document.getElementById('prNext')
  const prReplay = document.getElementById('prReplay')
  const prCopyPng = document.getElementById('prCopyPng')
  const prTheme = document.getElementById('prTheme')
  const prThemeWord = document.getElementById('prThemeWord')
  const prOpenAudience = document.getElementById('prOpenAudience')
  const prCurViewport = document.getElementById('prCurViewport')
  const prNextViewport = document.getElementById('prNextViewport')
  const prNextLabel = document.getElementById('prNextLabel')
  const prCurMeta = document.getElementById('prCurMeta')
  const prNextMeta = document.getElementById('prNextMeta')
  const prNotes = document.getElementById('prNotes')
  const prCapture = document.getElementById('prCapture')
  const prCurtainVeil = document.getElementById('prCurtainVeil')
  const prCurtainBanner = document.getElementById('prCurtainBanner')
  const prNativeWarn = document.getElementById('prNativeWarn')
  const prToolLaser = document.getElementById('prToolLaser')
  const prToolPen = document.getElementById('prToolPen')
  const prToolHighlighter = document.getElementById('prToolHighlighter')
  const prToolArrow = document.getElementById('prToolArrow')
  const prToolRect = document.getElementById('prToolRect')
  const prToolEllipse = document.getElementById('prToolEllipse')
  const prToolEraser = document.getElementById('prToolEraser')
  const prToolSpotlight = document.getElementById('prToolSpotlight')
  const prToolUndo = document.getElementById('prToolUndo')
  const prToolClear = document.getElementById('prToolClear')
  const prToolCurtain = document.getElementById('prToolCurtain')
  const prSwatches = Array.from(document.querySelectorAll('.pr-swatch'))
  const ddToolBtns = Array.from(drawDock.querySelectorAll('[data-dd-tool]'))
  const ddSwatches = Array.from(drawDock.querySelectorAll('[data-dd-color]'))
  const ddUndo = document.getElementById('ddUndo')
  const ddClear = document.getElementById('ddClear')
  const ddClose = document.getElementById('ddClose')
  const epStatus = document.getElementById('epStatus')
  const epLabel = document.getElementById('epLabel')
  const epMeta = document.getElementById('epMeta')
  const epPrev = document.getElementById('epPrev')
  const epNext = document.getElementById('epNext')
  const epReset = document.getElementById('epReset')
  const epDraw = document.getElementById('epDraw')
  const epOpen = document.getElementById('epOpen')
  const stageMenuPanel = document.getElementById('stageMenuPanel')
  const smDraw = document.getElementById('smDraw')
  const smToggle = document.getElementById('smToggle')
  const smPos = document.getElementById('smPos')
  const smPrev = document.getElementById('smPrev')
  const smNext = document.getElementById('smNext')
  const smEmbedSep = document.getElementById('smEmbedSep')
  const smReload = document.getElementById('smReload')
  const smOpenUrl = document.getElementById('smOpenUrl')
  const smOverview = document.getElementById('smOverview')
  const smPresenter = document.getElementById('smPresenter')
  const smNotes = document.getElementById('smNotes')
  const smTheme = document.getElementById('smTheme')
  const smThemeWord = document.getElementById('smThemeWord')
  const smReplay = document.getElementById('smReplay')
  const smCopyPng = document.getElementById('smCopyPng')
  const smFull = document.getElementById('smFull')
  const smFullWord = document.getElementById('smFullWord')
  const smEmbedDiv = document.getElementById('smEmbedDiv')
  const smMenuReload = document.getElementById('smMenuReload')
  const smMenuOpen = document.getElementById('smMenuOpen')

  // Fit overview column count cleanly to slide count
  const defaultCols = slides.length <= 6 ? 3 : slides.length <= 16 ? 4 : slides.length <= 20 ? 5 : slides.length <= 24 ? 6 : 7
  overview.style.setProperty('--ov-cols', String(defaultCols))

  const params = new URLSearchParams(location.search)
  const still = params.has('still')
  const isPresenter = params.has('presenter') || Boolean(window.__CUE_PRESENTER__ || window.__DECKSTAGE_PRESENTER__)
  const isNativeStage = params.get('stage') === 'native' || Boolean(window.__CUE__ || window.__DECKSTAGE__)
  const deckId = deck.dataset.deckId || location.pathname || 'default'
  const imageZoomEnabled = deck.dataset.imageZoom !== 'false'

  if (isNativeStage) {
    document.documentElement.classList.add('is-native-stage')
    if (ovFull) ovFull.hidden = true
    if (prOpenAudience) prOpenAudience.hidden = true
  }
  if (isPresenter) {
    document.documentElement.classList.add('is-presenter')
    presenterShell.hidden = false
    prCurViewport.insertBefore(deck, prCurViewport.firstChild)
    document.title = 'Presenter: ' + document.title
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

  // Stable slide IDs: derive deterministic slugs independent of numeric index so per-slide ink stays anchored.
  const usedSlideIds = new Set()
  const slideIds = slides.map((s, i) => {
    let base = s.dataset.id
    if (!base) {
      const raw = (s.dataset.title || s.dataset.part || `slide-${i + 1}`)
        .toLowerCase()
        .replace(/['’]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
      base = raw || `slide-${i + 1}`
    }
    let id = base
    let n = 2
    while (usedSlideIds.has(id)) id = `${base}-${n++}`
    usedSlideIds.add(id)
    s.dataset.id = id
    return id
  })

  // Chapter discovery (data-chapter preferred, fallback to repeated data-part; data-chapter="none" excluded)
  const hasExplicitChapters = slides.some((s) => s.dataset.chapter && s.dataset.chapter !== 'none')
  const partCounts = new Map()
  slides.forEach((s) => {
    if (s.dataset.chapter === 'none') return
    if (s.dataset.part) partCounts.set(s.dataset.part, (partCounts.get(s.dataset.part) || 0) + 1)
  })
  const hasGroupedParts = Array.from(partCounts.values()).some((c) => c > 1)

  function chapterNameOf(slide) {
    if (!slide) return null
    if (slide.dataset.chapter === 'none') return null
    if (slide.dataset.chapter) return slide.dataset.chapter
    if (hasExplicitChapters) return null
    if (hasGroupedParts && slide.dataset.part) return slide.dataset.part
    return null
  }

  const chapters = []
  const slideChapterIdx = slides.map((s, i) => {
    const name = chapterNameOf(s)
    if (!name) return -1
    const last = chapters[chapters.length - 1]
    if (last && last.title === name && last.end === i - 1) {
      last.end = i
      return chapters.length - 1
    }
    const existingIdx = chapters.findIndex((c) => c.title === name)
    if (existingIdx >= 0 && chapters[existingIdx].end === i - 1) {
      chapters[existingIdx].end = i
      return existingIdx
    }
    chapters.push({ title: name, start: i, end: i, isAppendix: isAppendixSlide(i) })
    return chapters.length - 1
  })

  // Optional quiet Chapter Bar (enabled via data-chapter-bar on #deck or <html>)
  const wantChapterBar =
    ('chapterBar' in deck.dataset || 'chapterBar' in document.documentElement.dataset) &&
    chapters.filter((c) => !c.isAppendix).length > 1
  let chapterBar = null
  let chapterBarItems = []
  if (wantChapterBar && !isPresenter) {
    chapterBar = ensureEl('chapterBar', '<nav class="chapter-bar" id="chapterBar" aria-label="Deck chapters"></nav>')
    const mainChapters = chapters.filter((c) => !c.isAppendix)
    chapterBarItems = mainChapters.map((ch) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'chapter-bar-item'
      const lbl = document.createElement('span')
      lbl.className = 'chapter-bar-label'
      lbl.textContent = ch.title
      btn.appendChild(lbl)
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        go(ch.start, { cause: 'enter' })
      })
      chapterBar.appendChild(btn)
      return { btn, ch }
    })
  }

  // Geometry lock: audience broadcasts its real CSS stage size; presenter lays out both previews at that exact size.
  let stageW = isPresenter ? 1280 : Math.round(deck.clientWidth) || window.innerWidth || 1280
  let stageH = isPresenter ? 720 : Math.round(deck.clientHeight) || window.innerHeight || 720
  let geomLocked = !isPresenter
  let lastSentGeomW = 0
  let lastSentGeomH = 0

  function setStageGeomVars(w, h) {
    document.documentElement.style.setProperty('--stage-w', `${w}px`)
    document.documentElement.style.setProperty('--stage-h', `${h}px`)
    document.documentElement.dataset.stageW = String(w)
    document.documentElement.dataset.stageH = String(h)
  }
  setStageGeomVars(stageW, stageH)

  function getAudienceGeom() {
    const w = Math.round(deck.clientWidth) || window.innerWidth || 1280
    const h = Math.round(deck.clientHeight) || window.innerHeight || 720
    return { w, h }
  }

  function updateSyncBadge() {
    if (!prSync) return
    if (peerSeen) {
      prSync.textContent = geomLocked ? `Synced ${stageW}x${stageH}` : 'Synced'
      prSync.classList.add('is-linked')
    }
  }

  // Cross-window sync with monotonic per-sender seq deduplication and single-transport fast path.
  const tabId = Math.random().toString(36).slice(2)
  const SYNC_KEY = `cue:sync:${deckId}`
  const THEME_KEY = `cue:theme:${deckId}`
  const TIMER_KEY = `cue:timer:${deckId}`
  const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`cue:${deckId}`) : null
  const hasNativeSync = () => Boolean(window.webkit?.messageHandlers?.deckSync)
  const FAST_TYPES = new Set(['ptr', 'ink', 'ink-remove', 'ink-snapshot', 'spotlight-el'])
  const seenBySender = new Map()
  let txSeq = 0
  let applyingRemote = false
  let peerSeen = false

  function markSynced() {
    peerSeen = true
    updateSyncBadge()
    syncToolUI()
  }

  function isDuplicateSeq(sender, seq) {
    if (!sender || !Number.isInteger(seq)) return false
    let rec = seenBySender.get(sender)
    if (!rec) {
      rec = { max: 0, seen: new Set() }
      seenBySender.set(sender, rec)
    }
    if (rec.seen.has(seq)) return true
    if (rec.max > 512 && seq <= rec.max - 512) return true
    rec.seen.add(seq)
    if (seq > rec.max) {
      rec.max = seq
      if (rec.seen.size > 600) {
        const cutoff = rec.max - 512
        for (const s of rec.seen) {
          if (s <= cutoff) rec.seen.delete(s)
        }
      }
    }
    return false
  }

  function postSync(payload) {
    if (applyingRemote) return
    const msg = { ...payload, sender: tabId, seq: ++txSeq, ts: Date.now() }
    if (FAST_TYPES.has(msg.type)) {
      if (hasNativeSync()) {
        try { window.webkit.messageHandlers.deckSync.postMessage(msg) } catch {}
      } else if (bc) {
        try { bc.postMessage(msg) } catch {}
      }
      return
    }
    if (hasNativeSync()) {
      try { window.webkit.messageHandlers.deckSync.postMessage(msg) } catch {}
      return
    }
    try { bc?.postMessage(msg) } catch {}
    try { localStorage.setItem(SYNC_KEY, JSON.stringify(msg)) } catch {}
  }

  function sendAudienceGeom(force = false) {
    if (isPresenter) return
    const g = getAudienceGeom()
    stageW = g.w
    stageH = g.h
    setStageGeomVars(g.w, g.h)
    if (!force && g.w === lastSentGeomW && g.h === lastSentGeomH) return
    lastSentGeomW = g.w
    lastSentGeomH = g.h
    postSync({ type: 'geom', w: g.w, h: g.h })
  }

  function applyAudienceGeom(w, h) {
    if (!isPresenter) return
    const nw = Math.round(Number(w))
    const nh = Math.round(Number(h))
    if (!Number.isFinite(nw) || !Number.isFinite(nh) || nw < 320 || nh < 200) return
    const changed = nw !== stageW || nh !== stageH || !geomLocked
    stageW = nw
    stageH = nh
    geomLocked = true
    if (changed) {
      setStageGeomVars(stageW, stageH)
      layoutPresenter()
      resizeInkCanvases()
      renderSpotlight()
    }
    updateSyncBadge()
  }

  // Inline perfect-freehand (Steve Ruiz, MIT) — variable-width pressure/velocity calligraphic stroke outline.
  const PF_PI = Math.PI
  const pfNeg = (a) => [-a[0], -a[1]]
  const pfAdd = (a, b) => [a[0] + b[0], a[1] + b[1]]
  const pfSub = (a, b) => [a[0] - b[0], a[1] - b[1]]
  const pfMul = (a, n) => [a[0] * n, a[1] * n]
  const pfPer = (a) => [a[1], -a[0]]
  const pfDpr = (a, b) => a[0] * b[0] + a[1] * b[1]
  const pfLen = (a) => Math.hypot(a[0], a[1])
  const pfUni = (a) => {
    const l = pfLen(a)
    return l === 0 ? [0, 0] : [a[0] / l, a[1] / l]
  }
  const pfDist2 = (a, b) => {
    const dx = a[0] - b[0]
    const dy = a[1] - b[1]
    return dx * dx + dy * dy
  }
  const pfDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const pfLrp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const pfPrj = (a, b, c) => [a[0] + b[0] * c, a[1] + b[1] * c]
  const pfRot = (a, c, r) => {
    const s = Math.sin(r)
    const co = Math.cos(r)
    const px = a[0] - c[0]
    const py = a[1] - c[1]
    return [px * co - py * s + c[0], px * s + py * co + c[1]]
  }

  function getStrokePoints(rawPoints, opts) {
    const { streamline = 0.5, size = 16, last = false } = opts
    if (!rawPoints.length) return []
    const t = 0.15 + (1 - streamline) * 0.85
    const pts = rawPoints.map((p) => [p[0], p[1], p[2] == null ? 0.5 : p[2]])
    if (pts.length === 2) {
      const lastPt = pts[1]
      pts.pop()
      for (let i = 1; i < 5; i++) {
        pts.push([...pfLrp(pts[0], lastPt, i / 4), lastPt[2]])
      }
    }
    if (pts.length === 1) {
      pts.push([pts[0][0] + 0.01, pts[0][1] + 0.01, pts[0][2]])
    }
    const out = [{ point: [pts[0][0], pts[0][1]], pressure: pts[0][2] >= 0 ? pts[0][2] : 0.25, vector: [1, 1], distance: 0, runningLength: 0 }]
    let hasReachedMinLen = false
    let runningLength = 0
    let prev = out[0]
    const max = pts.length - 1
    for (let i = 1; i < pts.length; i++) {
      const point = last && i === max ? [pts[i][0], pts[i][1]] : pfLrp(prev.point, pts[i], t)
      if (point[0] === prev.point[0] && point[1] === prev.point[1]) continue
      const distance = pfDist(point, prev.point)
      runningLength += distance
      if (i < max && !hasReachedMinLen) {
        if (runningLength < size) continue
        hasReachedMinLen = true
      }
      prev = {
        point,
        pressure: pts[i][2] >= 0 ? pts[i][2] : 0.5,
        vector: pfUni(pfSub(prev.point, point)),
        distance,
        runningLength,
      }
      out.push(prev)
    }
    out[0].vector = out[1]?.vector || [0, 0]
    return out
  }

  function getStrokeRadius(size, thinning, pressure, easing) {
    return size * easing(0.5 - thinning * (0.5 - pressure))
  }

  function getStrokeOutlinePoints(points, opts) {
    const {
      size = 16,
      thinning = 0.5,
      smoothing = 0.5,
      simulatePressure = true,
      easing = (t) => t,
      taperStart = 0,
      taperEnd = 0,
      capStart = true,
      capEnd = true,
    } = opts
    const totalLength = points[points.length - 1].runningLength
    const ts = taperStart === false ? 0 : taperStart === true ? Math.max(size, totalLength) : taperStart
    const te = taperEnd === false ? 0 : taperEnd === true ? Math.max(size, totalLength) : taperEnd
    const minDistance = Math.pow(size * smoothing, 2)
    const leftPts = []
    const rightPts = []
    let prevPressure = points.slice(0, 10).reduce((acc, curr) => {
      let p = curr.pressure
      if (simulatePressure) {
        const sp = Math.min(1, curr.distance / size)
        const rp = Math.min(1, 1 - sp)
        p = Math.min(1, acc + (rp - acc) * (sp * 0.275))
      }
      return (acc + p) / 2
    }, points[0].pressure)
    let radius = getStrokeRadius(size, thinning, points[points.length - 1].pressure, easing)
    let firstRadius = null
    let prevVector = points[0].vector
    let pl = points[0].point
    let pr = pl
    let tl = pl
    let tr = pr
    let isVeryShort = false

    for (let i = 0; i < points.length; i++) {
      let { pressure } = points[i]
      const { point, vector, distance, runningLength } = points[i]
      if (i < points.length - 1 && totalLength - runningLength < 2) continue
      if (thinning) {
        if (simulatePressure) {
          const sp = Math.min(1, distance / size)
          const rp = Math.min(1, 1 - sp)
          pressure = Math.min(1, prevPressure + (rp - prevPressure) * (sp * 0.275))
        }
        radius = getStrokeRadius(size, thinning, pressure, easing)
      } else {
        radius = size / 2
      }
      if (firstRadius === null) firstRadius = radius
      const sTap = runningLength < ts ? runningLength / ts : 1
      const eTap = totalLength - runningLength < te ? (totalLength - runningLength) / te : 1
      radius = Math.max(0.01, radius * Math.min(sTap, eTap))

      const nextVector = (i < points.length - 1 ? points[i + 1] : points[i]).vector
      const nextDpr = i < points.length - 1 ? pfDpr(vector, nextVector) : 1
      const prevDpr = pfDpr(vector, prevVector)
      const isPointSharpCorner = prevDpr < 0 && !isVeryShort
      const isNextPointSharpCorner = nextDpr < 0

      if (isPointSharpCorner || isNextPointSharpCorner) {
        const offset = pfMul(pfPer(prevVector), radius)
        for (let st = 0; st <= 1; st += 1 / 13) {
          tl = pfRot(pfSub(point, offset), point, PF_PI * st)
          leftPts.push(tl)
          tr = pfRot(pfAdd(point, offset), point, PF_PI * -st)
          rightPts.push(tr)
        }
        pl = tl
        pr = tr
        if (isNextPointSharpCorner) isVeryShort = true
        continue
      }
      isVeryShort = false
      if (i === points.length - 1) {
        const offset = pfMul(pfPer(vector), radius)
        leftPts.push(pfSub(point, offset))
        rightPts.push(pfAdd(point, offset))
        continue
      }
      const offset = pfMul(pfPer(pfLrp(nextVector, vector, nextDpr)), radius)
      tl = pfSub(point, offset)
      if (i <= 1 || pfDist2(pl, tl) > minDistance) {
        leftPts.push(tl)
        pl = tl
      }
      tr = pfAdd(point, offset)
      if (i <= 1 || pfDist2(pr, tr) > minDistance) {
        rightPts.push(tr)
        pr = tr
      }
      prevPressure = pressure
      prevVector = vector
    }

    const firstPt = points[0].point
    const lastPt = points.length > 1 ? points[points.length - 1].point : pfAdd(points[0].point, [1, 1])
    const startCap = []
    const endCap = []
    if (points.length === 1 || (totalLength < size * 0.5 && points.length < 4)) {
      const r = firstRadius || size / 2
      const dot = []
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * PF_PI * 2
        dot.push([firstPt[0] + Math.cos(a) * r, firstPt[1] + Math.sin(a) * r])
      }
      return dot
    }
    if (ts === 0) {
      if (capStart) {
        for (let t = 1 / 13; t <= 1; t += 1 / 13) {
          startCap.push(pfRot(rightPts[0], firstPt, PF_PI * t))
        }
      } else {
        const cornersVector = pfSub(leftPts[0], rightPts[0])
        const offsetA = pfMul(cornersVector, 0.5)
        const offsetB = pfMul(cornersVector, 0.51)
        startCap.push(pfSub(firstPt, offsetA), pfSub(firstPt, offsetB), pfAdd(firstPt, offsetB), pfAdd(firstPt, offsetA))
      }
    }
    const direction = pfPer(pfNeg(points[points.length - 1].vector))
    if (te === 0) {
      if (capEnd) {
        const start = pfPrj(lastPt, direction, radius)
        for (let t = 1 / 29; t < 1; t += 1 / 29) {
          endCap.push(pfRot(start, lastPt, PF_PI * 3 * t))
        }
      } else {
        endCap.push(pfAdd(lastPt, pfMul(direction, radius)), pfAdd(lastPt, pfMul(direction, radius * 0.99)), pfSub(lastPt, pfMul(direction, radius * 0.99)), pfSub(lastPt, pfMul(direction, radius)))
      }
    }
    return leftPts.concat(endCap, rightPts.reverse(), startCap)
  }

  function getFreehandOutline(rawPoints, opts) {
    if (!rawPoints || !rawPoints.length) return []
    return getStrokeOutlinePoints(getStrokePoints(rawPoints, opts), opts)
  }

  function fillOutline(ctx, outline) {
    const len = outline.length
    if (len < 3) return
    ctx.beginPath()
    let a = outline[0]
    let b = outline[1]
    ctx.moveTo(a[0], a[1])
    for (let i = 1; i < len; i++) {
      a = outline[i]
      b = outline[(i + 1) % len]
      ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    }
    ctx.closePath()
    ctx.fill()
  }

  // Palette resolver: hidden probe so light-dark() CSS tokens resolve to exact rgb() values.
  const PALETTE_TOKENS = { 1: '--alert', 2: '--data-2', 3: '--data-3', 4: '--ink' }
  const colorProbe = document.createElement('span')
  colorProbe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;top:-9999px;left:-9999px;'
  document.body.appendChild(colorProbe)
  let colorCacheTheme = ''
  let colorCache = {}

  function resolveCssColor(varName) {
    const th = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
    if (th !== colorCacheTheme) {
      colorCacheTheme = th
      colorCache = {}
    }
    if (!colorCache[varName]) {
      colorProbe.style.color = `var(${varName})`
      colorCache[varName] = getComputedStyle(colorProbe).color || '#b5241e'
    }
    return colorCache[varName]
  }

  function paletteColor(slot) {
    return resolveCssColor(PALETTE_TOKENS[slot] || '--alert')
  }

  // Unified Tool state + Curtain + Ink/Laser/Spotlight state
  let tool = { kind: 'off' }
  let colorSlot = 1
  let spotlightRadius = 0.14
  let curtainOn = false
  let lastDrawAt = 0

  const FADE_HOLD_MS = 2000
  const FADE_DUR_MS = 500
  const LASER_TAIL_MS = 300
  const LASER_WATCHDOG_MS = 1500
  let persistentStrokes = []
  const persistentById = new Map()
  let undoStack = []
  let fadingGroups = []
  const fadingStrokeToGroup = new Map()
  let laserPtr = { on: false, x: 0.5, y: 0.5, tail: [] }
  let eraserPtr = { on: false, x: 0.5, y: 0.5, erasing: false }
  let activeEraseBatch = []
  let laserWatchdog = null
  let spotState = { on: false, x: 0.5, y: 0.5, r: spotlightRadius, snap: null }
  let activeStroke = null
  let spotDownPt = null
  let inkRaf = null
  let pendingPtrFrame = null
  let pendingExtendFrame = null
  let toastTimer = null
  let citeReturnIndex = -1
  let activeCiteTargetEl = null
  let embedFocused = false

  function embedHostLabel(url) {
    if (!url) return ''
    try {
      const u = new URL(url, location.href)
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.host.replace(/^www\./, '')
      return u.pathname.split('/').filter(Boolean).pop() || ''
    } catch {
      return ''
    }
  }

  function syncEmbedPill() {
    if (!embedPill) return
    const curFrame = typeof embeds !== 'undefined' ? embeds[index] : null
    const hasEmbed = Boolean(curFrame)
    const open = hasEmbed && !isPresenter && !overview.open && !curtainOn && !still
    const annotating = tool.kind !== 'off'
    const pageFocused = hasEmbed && embedFocused && !annotating && !isPresenter
    document.documentElement.classList.toggle('is-embed-focused', pageFocused)
    embedPill.classList.toggle('is-open', open)
    embedPill.classList.toggle('is-page-focused', pageFocused)
    embedPill.classList.toggle('is-annotating', open && annotating)
    embedPill.classList.toggle('is-drawing', Boolean(activeStroke || eraserPtr.erasing))
    if (epDraw) epDraw.setAttribute('aria-pressed', annotating ? 'true' : 'false')
    if (!open) return
    const host = embedHostLabel(typeof getEmbedUrl === 'function' ? getEmbedUrl(index) : '')
    if (annotating) {
      if (epLabel) epLabel.textContent = 'Cue tools active'
      if (epMeta) epMeta.textContent = host ? `· over ${host} · Esc to browse` : '· Esc to browse'
    } else if (pageFocused) {
      if (epLabel) epLabel.textContent = 'Page active'
      if (epMeta) epMeta.textContent = '· Esc or click for Cue'
    } else {
      const posLabel = mainSlides < slides.length ? `Slide ${index + 1}/${mainSlides}` : `Slide ${index + 1}/${slides.length}`
      if (epLabel) epLabel.textContent = posLabel
      if (epMeta) epMeta.textContent = host ? `· ${host}` : '· Live embed'
    }
  }

  function focusDeckFromEmbed({ toast = false } = {}) {
    const wasFocused = embedFocused || (document.activeElement && document.activeElement.tagName === 'IFRAME')
    embedFocused = false
    if (document.activeElement && document.activeElement.tagName === 'IFRAME') {
      document.activeElement.blur()
    }
    window.focus()
    deck.focus({ preventScroll: true })
    syncEmbedPill()
    if (toast && wasFocused) showSoloToast('Cue controls active')
  }

  function currentSlideId() {
    return slideIds[index]
  }

  function isInkTool(kind = tool.kind) {
    return (
      kind === 'laser' ||
      kind === 'pen' ||
      kind === 'highlighter' ||
      kind === 'arrow' ||
      kind === 'rect' ||
      kind === 'ellipse'
    )
  }

  function showToast(msg, { duration = 1200, actionLabel = '', onAction = null, soloOnly = false } = {}) {
    if (!stageToast || curtainOn) return
    if (!isPresenter && peerSeen) return
    if (soloOnly && isPresenter) return
    stageToast.innerHTML = ''
    const span = document.createElement('span')
    span.textContent = msg
    stageToast.appendChild(span)
    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'stage-toast-btn'
      btn.textContent = actionLabel
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        hideToast()
        onAction()
      })
      stageToast.appendChild(btn)
      stageToast.classList.add('is-interactive')
    } else {
      stageToast.classList.remove('is-interactive')
    }
    stageToast.classList.add('is-visible')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(hideToast, duration)
  }

  function hideToast() {
    clearTimeout(toastTimer)
    toastTimer = null
    if (!stageToast) return
    stageToast.classList.remove('is-visible', 'is-interactive')
  }

  function showSoloToast(msg) {
    showToast(msg, { duration: 900, soloOnly: true })
  }

  function syncToolUI() {
    const root = document.documentElement
    root.dataset.tool = tool.kind
    root.classList.toggle('is-tool-active', tool.kind !== 'off')
    root.classList.toggle('is-tool-laser', tool.kind === 'laser')
    root.classList.toggle('is-tool-pen', tool.kind === 'pen')
    root.classList.toggle('is-tool-highlighter', tool.kind === 'highlighter')
    root.classList.toggle('is-tool-arrow', tool.kind === 'arrow')
    root.classList.toggle('is-tool-rect', tool.kind === 'rect')
    root.classList.toggle('is-tool-ellipse', tool.kind === 'ellipse')
    root.classList.toggle('is-tool-eraser', tool.kind === 'eraser')
    root.classList.toggle('is-tool-spotlight', tool.kind === 'spotlight')
    if (prToolLaser) prToolLaser.setAttribute('aria-pressed', tool.kind === 'laser' ? 'true' : 'false')
    if (prToolPen) prToolPen.setAttribute('aria-pressed', tool.kind === 'pen' ? 'true' : 'false')
    if (prToolHighlighter) prToolHighlighter.setAttribute('aria-pressed', tool.kind === 'highlighter' ? 'true' : 'false')
    if (prToolArrow) prToolArrow.setAttribute('aria-pressed', tool.kind === 'arrow' ? 'true' : 'false')
    if (prToolRect) prToolRect.setAttribute('aria-pressed', tool.kind === 'rect' ? 'true' : 'false')
    if (prToolEllipse) prToolEllipse.setAttribute('aria-pressed', tool.kind === 'ellipse' ? 'true' : 'false')
    if (prToolEraser) prToolEraser.setAttribute('aria-pressed', tool.kind === 'eraser' ? 'true' : 'false')
    if (prToolSpotlight) prToolSpotlight.setAttribute('aria-pressed', tool.kind === 'spotlight' ? 'true' : 'false')
    prSwatches.forEach((btn) => {
      btn.setAttribute('aria-pressed', Number(btn.dataset.color) === colorSlot ? 'true' : 'false')
    })
    const sid = currentSlideId()
    const hasSlideInk = persistentStrokes.some((s) => s.slide === sid && s.step <= step) || fadingGroups.length > 0
    const hasUndo =
      undoStack.some((u) => u.slide === sid) ||
      persistentStrokes.some((s) => s.slide === sid && s.step <= step)
    if (drawDock) {
      const dockOpen = tool.kind !== 'off' && !curtainOn && !overview.open && !isPresenter && !peerSeen
      drawDock.classList.toggle('is-open', dockOpen)
      drawDock.classList.toggle('is-drawing', Boolean(activeStroke || eraserPtr.erasing))
      ddToolBtns.forEach((btn) => {
        btn.setAttribute('aria-pressed', btn.dataset.ddTool === tool.kind ? 'true' : 'false')
      })
      ddSwatches.forEach((btn) => {
        btn.setAttribute('aria-pressed', Number(btn.dataset.ddColor) === colorSlot ? 'true' : 'false')
      })
      if (ddUndo) ddUndo.disabled = !hasUndo
      if (ddClear) ddClear.disabled = !hasSlideInk
    }
    if (tool.kind !== 'off' && prCapture) {
      prCapture.classList.remove('is-zoom-hover')
    }
    syncEmbedPill()
  }

  function setColorSlot(slot) {
    if (slot < 1 || slot > 4) return
    colorSlot = slot
    syncToolUI()
    const names = { 1: 'Crimson', 2: 'Fjord', 3: 'Ochre', 4: 'Ink' }
    showSoloToast(`Ink ${slot}: ${names[slot]}`)
  }

  let queuedPtr = null
  function cancelQueuedPtr() {
    queuedPtr = null
    if (pendingPtrFrame) {
      cancelAnimationFrame(pendingPtrFrame)
      pendingPtrFrame = null
    }
  }
  function queuePtrBroadcast(payload) {
    queuedPtr = payload
    if (!pendingPtrFrame) {
      pendingPtrFrame = requestAnimationFrame(() => {
        pendingPtrFrame = null
        if (queuedPtr) {
          const msg = queuedPtr
          queuedPtr = null
          postSync(msg)
        }
      })
    }
  }

  function clearLaserLocal(broadcast = true) {
    cancelQueuedPtr()
    const wasOn = laserPtr.on || laserPtr.tail.length > 0
    laserPtr.on = false
    laserPtr.tail = []
    clearTimeout(laserWatchdog)
    laserWatchdog = null
    if (wasOn) requestInkDraw()
    if (broadcast && wasOn) {
      postSync({ type: 'ptr', tool: 'laser', pts: [], on: false })
    }
  }

  function clearSpotlightLocal(broadcast = true) {
    cancelQueuedPtr()
    const wasOn = spotState.on || Boolean(spotState.snap)
    spotState.on = false
    spotState.snap = null
    renderSpotlight()
    if (broadcast && wasOn) {
      postSync({ type: 'ptr', tool: 'spotlight', pts: [], on: false })
      postSync({ type: 'spotlight-el', on: false })
    }
  }

  function clearFadingGroups() {
    fadingGroups = []
    fadingStrokeToGroup.clear()
    requestInkDraw()
  }

  function setTool(nextTool) {
    const prev = tool.kind
    if (prev === 'laser' && nextTool.kind !== 'laser') clearLaserLocal(true)
    if (prev === 'spotlight' && nextTool.kind !== 'spotlight') clearSpotlightLocal(true)
    if (prev === 'eraser' && nextTool.kind !== 'eraser') {
      eraserPtr.on = false
      eraserPtr.erasing = false
      activeEraseBatch = []
      requestInkDraw()
    }
    if (nextTool.kind !== 'off' && zoomed) closeImageZoom(false, true)
    clearSlideNumberBuffer()
    tool = nextTool
    syncToolUI()
    if (tool.kind === 'spotlight') {
      spotState.r = spotlightRadius
      if (spotState.on) renderSpotlight()
    }
    if (tool.kind !== 'off') {
      const labels = {
        laser: 'Laser (l)',
        pen: 'Pen (d)',
        highlighter: 'Highlighter (h)',
        arrow: 'Arrow (a)',
        rect: 'Box (r)',
        ellipse: 'Circle (c)',
        eraser: 'Eraser (e)',
        spotlight: 'Spotlight (i)',
      }
      showSoloToast(labels[tool.kind] || tool.kind)
    } else if (prev !== 'off') {
      showSoloToast('Tools off')
    }
  }

  function toggleTool(kind) {
    if (tool.kind === kind) {
      setTool({ kind: 'off' })
    } else if (kind === 'laser') {
      setTool({ kind: 'laser', latched: true })
    } else if (kind === 'spotlight') {
      setTool({ kind: 'spotlight', radius: spotlightRadius })
    } else {
      setTool({ kind })
    }
  }

  function setCurtain(on, broadcast = true) {
    curtainOn = Boolean(on)
    document.documentElement.dataset.curtain = curtainOn ? 'on' : 'off'
    if (curtainOn && zoomed) closeImageZoom(true, false)
    if (stageCurtain && !isPresenter) {
      stageCurtain.classList.toggle('is-on', curtainOn)
    }
    if (prCurtainVeil) prCurtainVeil.hidden = !curtainOn
    if (prCurtainBanner) prCurtainBanner.hidden = !curtainOn
    if (prToolCurtain) prToolCurtain.setAttribute('aria-pressed', curtainOn ? 'true' : 'false')
    if (curtainOn) hideToast()
    renderSpotlight()
    syncToolUI()
    if (broadcast) postSync({ type: 'curtain', on: curtainOn })
  }

  // Spotlight rendering (GPU-composited aperture inside #deck)
  function renderSpotlight() {
    if (!stageSpotlight || !stageSpotHole) return
    const visible = spotState.on && !curtainOn
    stageSpotlight.classList.toggle('is-on', visible)
    if (!visible) return
    const W = deck.clientWidth || stageW || 1280
    const H = deck.clientHeight || stageH || 720
    if (spotState.snap) {
      const { x, y, w, h } = spotState.snap
      stageSpotHole.classList.add('is-snapped')
      stageSpotHole.style.width = `${Math.max(24, w * W)}px`
      stageSpotHole.style.height = `${Math.max(24, h * H)}px`
      stageSpotHole.style.transform = `translate3d(${x * W}px, ${y * H}px, 0)`
    } else {
      const d = Math.max(48, (spotState.r || spotlightRadius) * 2 * H)
      stageSpotHole.classList.remove('is-snapped')
      stageSpotHole.style.width = `${d}px`
      stageSpotHole.style.height = `${d}px`
      stageSpotHole.style.transform = `translate3d(${spotState.x * W - d / 2}px, ${spotState.y * H - d / 2}px, 0)`
    }
  }

  function adjustSpotlightRadius(delta) {
    spotlightRadius = Math.max(0.06, Math.min(0.42, spotlightRadius + delta))
    if (tool.kind === 'spotlight') tool = { kind: 'spotlight', radius: spotlightRadius }
    spotState.r = spotlightRadius
    if (spotState.on && !spotState.snap) {
      renderSpotlight()
      postSync({ type: 'ptr', tool: 'spotlight', pts: [[spotState.x, spotState.y]], r: spotlightRadius, on: true })
    }
  }

  const SNAP_SELECTOR = [
    'figure',
    '.two-col > *',
    '.ledger-list > li',
    '.conv',
    '.conv-msg',
    '.math-display',
    '.katex-display',
    'table',
    'blockquote',
    'pre',
    'h1',
    'h2',
    '.dek',
    '.punchline',
    '.statement',
    'img',
    'svg g',
    'svg rect.o-box',
    'svg rect.o-box-a',
    'svg rect.o-box-k',
  ].join(',')

  function isElementVisibleInSlide(el, slideEl) {
    let cur = el
    while (cur && cur !== slideEl) {
      const cs = getComputedStyle(cur)
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.08) return false
      cur = cur.parentElement
    }
    return true
  }

  function findSpotlightSnapTarget(clientX, clientY) {
    const slideEl = slides[index]
    if (!slideEl) return null
    const dr = deck.getBoundingClientRect()
    if (dr.width <= 0 || dr.height <= 0) return null
    const candidates = slideEl.querySelectorAll(SNAP_SELECTOR)
    let best = null
    let bestArea = Infinity
    let fallbackFigure = null
    const slop = 6

    for (const el of candidates) {
      if (el.classList.contains('fragment')) continue
      const r = el.getBoundingClientRect()
      if (r.width < 12 || r.height < 12) continue
      if (clientX < r.left - slop || clientX > r.right + slop || clientY < r.top - slop || clientY > r.bottom + slop) continue
      const nw = r.width / dr.width
      const nh = r.height / dr.height
      const area = nw * nh
      if (nw < 0.035 || nh < 0.035) continue
      if (!isElementVisibleInSlide(el, slideEl)) continue
      if (el.tagName === 'FIGURE' && area <= 0.92) {
        fallbackFigure = r
      }
      if (area > 0.72) continue
      if (area < bestArea) {
        bestArea = area
        best = r
      }
    }

    const chosen = best || fallbackFigure
    if (!chosen) return null
    const padX = 0.012
    const padY = 0.016
    const x = Math.max(0, (chosen.left - dr.left) / dr.width - padX)
    const y = Math.max(0, (chosen.top - dr.top) / dr.height - padY)
    const x2 = Math.min(1, (chosen.right - dr.left) / dr.width + padX)
    const y2 = Math.min(1, (chosen.bottom - dr.top) / dr.height + padY)
    return { x, y, w: Math.max(0.04, x2 - x), h: Math.max(0.04, y2 - y) }
  }

  // Click-to-zoom dense research figures (FLIP zoom + Presenter-to-Audience sync)
  let zoomed = null

  function getZoomableImages(slideEl) {
    if (!slideEl || !imageZoomEnabled) return []
    return Array.from(slideEl.querySelectorAll('img')).filter((img) => {
      if (img.closest('a, .stage-menu-zone, .no-zoom, .vid-wrap, .embed-placeholder')) return false
      if (img.classList.contains('vid-poster-thumb') || img.classList.contains('vid-print-poster')) return false
      return true
    })
  }

  function imageContentRect(img, style) {
    const box = img.getBoundingClientRect()
    if (style.objectFit !== 'contain' || !img.naturalWidth || !img.naturalHeight) return box
    const fit = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight)
    const width = img.naturalWidth * fit
    const height = img.naturalHeight * fit
    const pos = (style.objectPosition || '50% 50%').split(' ')
    const px = pos[0] || '50%'
    const py = pos[1] || '50%'
    const offsetX = (p, free) => (p.endsWith('%') ? (free * parseFloat(p)) / 100 : (parseFloat(p) || 0) * (box.width / (img.offsetWidth || 1)))
    const offsetY = (p, free) => (p.endsWith('%') ? (free * parseFloat(p)) / 100 : (parseFloat(p) || 0) * (box.height / (img.offsetHeight || 1)))
    return {
      left: box.left + offsetX(px, box.width - width),
      top: box.top + offsetY(py, box.height - height),
      width,
      height,
    }
  }

  function findZoomableImageAtPoint(clientX, clientY) {
    if (!imageZoomEnabled) return null
    const slideEl = slides[index]
    if (!slideEl) return null
    const imgs = getZoomableImages(slideEl)
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i]
      if (!isElementVisibleInSlide(img, slideEl)) continue
      const rect = imageContentRect(img, getComputedStyle(img))
      if (rect.width <= 0 || rect.height <= 0) continue
      if (clientX >= rect.left && clientX <= rect.left + rect.width && clientY >= rect.top && clientY <= rect.top + rect.height) {
        return { img, imgIndex: i, rect }
      }
    }
    return null
  }

  function openImageZoom(img, imgIndex, broadcast = true) {
    if (!img) return
    if (zoomed) closeImageZoom(true, false)
    const style = getComputedStyle(img)
    const rect = imageContentRect(img, style)
    if (!rect.width || !rect.height) return

    const overlay = document.createElement('div')
    overlay.className = 'fig-zoom-overlay'
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-label', img.alt || 'Zoomed figure')

    const clone = document.createElement('img')
    clone.className = 'fig-zoom-image'
    clone.src = img.currentSrc || img.src
    clone.alt = img.alt || ''
    Object.assign(clone.style, {
      objectFit: style.objectFit,
      objectPosition: style.objectPosition,
      top: `${rect.top}px`,
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    })

    const dismiss = (e) => {
      e.stopPropagation()
      closeImageZoom(false, true)
    }
    overlay.addEventListener('click', dismiss)
    clone.addEventListener('click', dismiss)

    document.body.append(overlay, clone)
    img.classList.add('fig-zoom-source')
    zoomed = { img, imgIndex, overlay, clone }
    document.documentElement.dataset.zoomed = 'on'

    const margin = Math.min(window.innerWidth, window.innerHeight) * 0.045
    const scale = Math.max(1, Math.min((window.innerWidth - 2 * margin) / rect.width, (window.innerHeight - 2 * margin) / rect.height))
    const dx = window.innerWidth / 2 - (rect.left + rect.width / 2)
    const dy = window.innerHeight / 2 - (rect.top + rect.height / 2)

    clone.getBoundingClientRect()
    overlay.classList.add('is-open')
    clone.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`

    if (broadcast) {
      postSync({ type: 'zoom', slideId: currentSlideId(), imgIndex, open: true })
    }
  }

  function closeImageZoom(immediate = false, broadcast = true) {
    if (!zoomed) return
    const { img, imgIndex, overlay, clone } = zoomed
    zoomed = null
    document.documentElement.dataset.zoomed = 'off'

    let timer = null
    const cleanup = () => {
      clearTimeout(timer)
      overlay.remove()
      clone.remove()
      img.classList.remove('fig-zoom-source')
    }
    if (immediate || reducedMotion.matches) {
      cleanup()
    } else {
      overlay.classList.remove('is-open')
      clone.style.transform = ''
      clone.addEventListener('transitionend', cleanup, { once: true })
      timer = setTimeout(cleanup, 360)
    }
    if (broadcast) {
      postSync({ type: 'zoom', slideId: currentSlideId(), imgIndex, open: false })
    }
  }

  if (imageZoomEnabled && !isPresenter) {
    let hoveredZoomImg = null
    document.addEventListener('mousemove', (e) => {
      const hit =
        !zoomed && tool.kind === 'off' && !curtainOn && !overview.open
          ? findZoomableImageAtPoint(e.clientX, e.clientY)
          : null
      const nextImg = hit ? hit.img : null
      if (nextImg === hoveredZoomImg) return
      if (hoveredZoomImg) hoveredZoomImg.classList.remove('is-zoom-hover')
      if (nextImg) nextImg.classList.add('is-zoom-hover')
      hoveredZoomImg = nextImg
    })
  }
  window.addEventListener('resize', () => {
    if (zoomed) closeImageZoom(true, false)
  })

  // Auto-fitting display math (.katex-display, .math-display)
  function fitDisplayMath(root = slides[index]) {
    if (!root) return
    root.querySelectorAll('.katex-display, .math-display').forEach((block) => {
      const inner = block.querySelector('.katex, .math-inner') || (block.children.length === 1 ? block.firstElementChild : null)
      const target = inner || block
      target.style.transform = ''
      target.style.transformOrigin = ''
      block.style.height = ''
      delete block.dataset.mathScale

      const cs = getComputedStyle(block)
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0)
      const availableWidth = Math.max(0, block.clientWidth - padX)
      const contentWidth = inner ? inner.scrollWidth : block.scrollWidth - padX
      if (!availableWidth || !contentWidth || contentWidth <= availableWidth + 1) return

      const scale = Math.max(0.35, availableWidth / contentWidth)
      target.style.transformOrigin = 'left center'
      target.style.transform = `scale(${scale.toFixed(4)})`
      block.dataset.mathScale = scale.toFixed(3)
    })
  }

  // Canvas sizing & rendering (separate highlighter multiply/screen canvas + crisp ink/laser canvas)
  function resizeInkCanvases() {
    const w = deck.clientWidth || stageW || 1280
    const h = deck.clientHeight || stageH || 720
    const scale = isPresenter ? parseFloat(prCurViewport.style.getPropertyValue('--pr-cur-scale')) || 0.5 : 1
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const targetW = Math.max(1, Math.min(3840, Math.round(w * scale * dpr)))
    const targetH = Math.max(1, Math.min(2160, Math.round(h * scale * dpr)))
    if (stageInk.width !== targetW || stageInk.height !== targetH) {
      stageInk.width = targetW
      stageInk.height = targetH
    }
    if (stageHi.width !== targetW || stageHi.height !== targetH) {
      stageHi.width = targetW
      stageHi.height = targetH
    }
    requestInkDraw()
  }

  function drawArrowShape(ctx, p0, p1, width, color, alpha, glow) {
    const dx = p1[0] - p0[0]
    const dy = p1[1] - p0[1]
    const dist = Math.hypot(dx, dy)
    if (dist < 2) return
    const angle = Math.atan2(dy, dx)
    const headLen = Math.max(width * 3.1, Math.min(width * 5.2, dist * 0.34))
    const headAngle = 0.46
    const shaftEndX = p1[0] - Math.cos(angle) * (headLen * 0.45)
    const shaftEndY = p1[1] - Math.sin(angle) * (headLen * 0.45)

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = width
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (glow > 0) {
      ctx.shadowColor = color
      ctx.shadowBlur = glow
    }
    ctx.beginPath()
    ctx.moveTo(p0[0], p0[1])
    ctx.lineTo(shaftEndX, shaftEndY)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(p1[0], p1[1])
    ctx.lineTo(p1[0] - headLen * Math.cos(angle - headAngle), p1[1] - headLen * Math.sin(angle - headAngle))
    ctx.lineTo(p1[0] - headLen * Math.cos(angle + headAngle), p1[1] - headLen * Math.sin(angle + headAngle))
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  function drawRectShape(ctx, p0, p1, width, color, alpha, glow, isHighlighter) {
    const x = Math.min(p0[0], p1[0])
    const y = Math.min(p0[1], p1[1])
    const w = Math.abs(p1[0] - p0[0])
    const h = Math.abs(p1[1] - p0[1])
    if (w < 2 && h < 2) return
    const r = Math.min(18, Math.max(4, Math.min(w, h) * 0.14))

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = width
    ctx.lineJoin = 'round'
    if (glow > 0) {
      ctx.shadowColor = color
      ctx.shadowBlur = glow
    }
    ctx.beginPath()
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r)
    } else {
      ctx.moveTo(x + r, y)
      ctx.lineTo(x + w - r, y)
      ctx.quadraticCurveTo(x + w, y, x + w, y + r)
      ctx.lineTo(x + w, y + h - r)
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
      ctx.lineTo(x + r, y + h)
      ctx.quadraticCurveTo(x, y + h, x, y + h - r)
      ctx.lineTo(x, y + r)
      ctx.quadraticCurveTo(x, y, x + r, y)
      ctx.closePath()
    }
    if (isHighlighter) ctx.fill()
    else ctx.stroke()
    ctx.restore()
  }

  function drawEllipseShape(ctx, p0, p1, width, color, alpha, glow, isHighlighter) {
    const cx = (p0[0] + p1[0]) * 0.5
    const cy = (p0[1] + p1[1]) * 0.5
    const rx = Math.abs(p1[0] - p0[0]) * 0.5
    const ry = Math.abs(p1[1] - p0[1]) * 0.5
    if (rx < 1.5 && ry < 1.5) return

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = width
    if (glow > 0) {
      ctx.shadowColor = color
      ctx.shadowBlur = glow
    }
    ctx.beginPath()
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, PF_PI * 2)
    if (isHighlighter) ctx.fill()
    else ctx.stroke()
    ctx.restore()
  }

  function drawEraserCursor(ctx, W, H) {
    if (tool.kind !== 'eraser' || !eraserPtr.on) return
    const cx = eraserPtr.x * W
    const cy = eraserPtr.y * H
    const r = Math.max(9, H * 0.017)
    const inkCol = resolveCssColor('--ink')
    const paperCol = resolveCssColor('--paper')
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, PF_PI * 2)
    ctx.fillStyle = eraserPtr.erasing ? 'rgba(181, 36, 30, 0.09)' : 'rgba(128, 128, 128, 0.04)'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = paperCol
    ctx.stroke()
    ctx.lineWidth = 1.4
    ctx.strokeStyle = eraserPtr.erasing ? resolveCssColor('--alert') : inkCol
    ctx.setLineDash([4, 3])
    ctx.stroke()
    ctx.restore()
  }

  function drawStrokeOn(ctx, stroke, W, H, alphaOverride = 1) {
    const pts = stroke.pts
    if (!pts || !pts.length) return
    const isDark = document.documentElement.dataset.theme === 'dark'
    const baseTool = stroke.baseTool || (stroke.fading ? 'laser' : stroke.tool)
    const isHi = baseTool === 'highlighter'
    const isLaser = Boolean(stroke.fading || baseTool === 'laser')
    const color = paletteColor(stroke.color || 1)
    const pxPts = pts.map((p) => [p[0] * W, p[1] * H, p[2] == null ? 0.5 : p[2]])

    if (stroke.tool === 'arrow') {
      const p0 = pxPts[0]
      const p1 = pxPts[pxPts.length - 1]
      const width = isHi ? H * 0.018 : isLaser ? H * 0.0062 : H * 0.0052
      const alpha = (isHi ? (isDark ? 0.42 : 0.34) : 0.94) * alphaOverride
      drawArrowShape(ctx, p0, p1, width, color, alpha, isLaser ? H * 0.012 : 0)
      return
    }

    if (stroke.tool === 'rect') {
      const p0 = pxPts[0]
      const p1 = pxPts[pxPts.length - 1]
      const width = isHi ? H * 0.016 : isLaser ? H * 0.0058 : H * 0.0048
      const alpha = (isHi ? (isDark ? 0.34 : 0.28) : 0.94) * alphaOverride
      drawRectShape(ctx, p0, p1, width, color, alpha, isLaser ? H * 0.012 : 0, isHi)
      return
    }

    if (stroke.tool === 'ellipse') {
      const p0 = pxPts[0]
      const p1 = pxPts[pxPts.length - 1]
      const width = isHi ? H * 0.016 : isLaser ? H * 0.0058 : H * 0.0048
      const alpha = (isHi ? (isDark ? 0.34 : 0.28) : 0.94) * alphaOverride
      drawEllipseShape(ctx, p0, p1, width, color, alpha, isLaser ? H * 0.012 : 0, isHi)
      return
    }

    if (isHi) {
      const outline = getFreehandOutline(pxPts, {
        size: H * 0.032,
        thinning: 0.06,
        smoothing: 0.62,
        streamline: 0.52,
        simulatePressure: false,
        taperStart: 0,
        taperEnd: 0,
        capStart: true,
        capEnd: true,
        last: Boolean(stroke.done),
      })
      ctx.save()
      ctx.globalAlpha = (isDark ? 0.36 : 0.32) * alphaOverride
      ctx.fillStyle = color
      fillOutline(ctx, outline)
      ctx.restore()
      return
    }

    if (isLaser) {
      const outline = getFreehandOutline(pxPts, {
        size: H * 0.0076,
        thinning: 0.26,
        smoothing: 0.55,
        streamline: 0.45,
        simulatePressure: !stroke.realPressure,
        taperStart: H * 0.012,
        taperEnd: H * 0.014,
        capStart: true,
        capEnd: true,
        last: Boolean(stroke.done),
      })
      ctx.save()
      ctx.globalAlpha = 0.96 * alphaOverride
      ctx.fillStyle = color
      ctx.shadowColor = color
      ctx.shadowBlur = H * 0.013
      fillOutline(ctx, outline)
      ctx.restore()
      return
    }

    const outline = getFreehandOutline(pxPts, {
      size: H * 0.0068,
      thinning: 0.55,
      smoothing: 0.54,
      streamline: 0.46,
      simulatePressure: !stroke.realPressure,
      taperStart: H * 0.012,
      taperEnd: H * 0.016,
      capStart: true,
      capEnd: true,
      last: Boolean(stroke.done),
    })
    ctx.save()
    ctx.globalAlpha = 0.96 * alphaOverride
    ctx.fillStyle = color
    fillOutline(ctx, outline)
    ctx.restore()
  }

  function drawLaserCursor(ctx, now, W, H) {
    laserPtr.tail = laserPtr.tail.filter((p) => now - p.t <= LASER_TAIL_MS)
    const alertCol = resolveCssColor('--alert')
    const paperCol = resolveCssColor('--paper')
    const coreR = Math.max(4, H * 0.0075)

    if (laserPtr.tail.length > 1) {
      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.strokeStyle = alertCol
      ctx.shadowColor = alertCol
      ctx.shadowBlur = coreR * 1.4
      for (let i = 1; i < laserPtr.tail.length; i++) {
        const p0 = laserPtr.tail[i - 1]
        const p1 = laserPtr.tail[i]
        const ageFrac = 1 - (now - p1.t) / LASER_TAIL_MS
        if (ageFrac <= 0) continue
        ctx.globalAlpha = ageFrac * ageFrac * 0.62
        ctx.lineWidth = Math.max(1.5, coreR * 1.15 * ageFrac)
        ctx.beginPath()
        ctx.moveTo(p0.x * W, p0.y * H)
        ctx.lineTo(p1.x * W, p1.y * H)
        ctx.stroke()
      }
      ctx.restore()
    }

    if (!laserPtr.on) return
    const cx = laserPtr.x * W
    const cy = laserPtr.y * H

    ctx.save()
    const grad = ctx.createRadialGradient(cx, cy, coreR * 0.6, cx, cy, coreR * 2.7)
    grad.addColorStop(0, alertCol)
    grad.addColorStop(1, 'rgba(181, 36, 30, 0)')
    ctx.globalAlpha = 0.36
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(cx, cy, coreR * 2.7, 0, PF_PI * 2)
    ctx.fill()

    ctx.globalAlpha = 1
    ctx.fillStyle = alertCol
    ctx.strokeStyle = paperCol
    ctx.lineWidth = Math.max(2, H * 0.0022)
    ctx.beginPath()
    ctx.arc(cx, cy, coreR, 0, PF_PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }

  function drawInkFrame() {
    inkRaf = null
    if (inkFallbackTimer) {
      clearTimeout(inkFallbackTimer)
      inkFallbackTimer = null
    }
    const now = performance.now()
    const W = stageInk.width
    const H = stageInk.height
    if (!W || !H) return
    hiCtx.clearRect(0, 0, stageHi.width, stageHi.height)
    inkCtx.clearRect(0, 0, W, H)

    const sid = currentSlideId()
    for (const s of persistentStrokes) {
      if (s.slide !== sid || s.step > step) continue
      const isHi = (s.baseTool || s.tool) === 'highlighter'
      drawStrokeOn(isHi ? hiCtx : inkCtx, s, W, H, 1)
    }

    let needsMoreFrames = false
    const aliveGroups = []
    for (const g of fadingGroups) {
      let alpha = 1
      if (g.activeIds.size === 0) {
        const idle = now - g.lastActivity
        if (idle >= FADE_HOLD_MS) {
          const t = Math.min(1, (idle - FADE_HOLD_MS) / FADE_DUR_MS)
          alpha = 1 - t * t
          if (t >= 1) {
            for (const id of g.strokes.keys()) fadingStrokeToGroup.delete(id)
            continue
          }
        }
      }
      aliveGroups.push(g)
      needsMoreFrames = true
      for (const s of g.strokes.values()) {
        drawStrokeOn(inkCtx, s, W, H, alpha)
      }
    }
    fadingGroups = aliveGroups

    drawLaserCursor(inkCtx, now, W, H)
    drawEraserCursor(inkCtx, W, H)
    if (laserPtr.tail.length > 0) needsMoreFrames = true

    if (needsMoreFrames) {
      requestInkDraw()
    }
  }

  let inkFallbackTimer = null
  function requestInkDraw() {
    if (!inkRaf) inkRaf = requestAnimationFrame(drawInkFrame)
    if (!inkFallbackTimer) {
      inkFallbackTimer = setTimeout(() => {
        inkFallbackTimer = null
        if (inkRaf) {
          cancelAnimationFrame(inkRaf)
          inkRaf = null
          drawInkFrame()
        }
      }, 34)
    }
  }

  function applyInkOp(msg) {
    const now = performance.now()
    if (msg.op === 'begin') {
      const stroke = {
        id: msg.id,
        slide: msg.slide,
        step: Number.isInteger(msg.step) ? msg.step : 0,
        tool: msg.tool,
        baseTool: msg.baseTool || (msg.fading ? 'laser' : msg.tool),
        fading: Boolean(msg.fading || msg.tool === 'laser'),
        color: msg.color || 1,
        realPressure: Boolean(msg.realPressure),
        stageW: msg.stageW || stageW,
        stageH: msg.stageH || stageH,
        pts: Array.isArray(msg.pts) ? msg.pts.map((p) => [...p]) : [],
        done: false,
      }
      if (stroke.fading) {
        let group = fadingGroups.find((g) => g.activeIds.size > 0 || now - g.lastActivity < FADE_HOLD_MS)
        if (!group) {
          group = { strokes: new Map(), activeIds: new Set(), lastActivity: now }
          fadingGroups.push(group)
        }
        group.strokes.set(stroke.id, stroke)
        group.activeIds.add(stroke.id)
        group.lastActivity = now
        fadingStrokeToGroup.set(stroke.id, group)
      } else {
        if (!persistentById.has(stroke.id)) {
          persistentStrokes.push(stroke)
          persistentById.set(stroke.id, stroke)
        }
      }
      requestInkDraw()
      return
    }
    if (msg.op === 'extend' || msg.op === 'end') {
      const group = fadingStrokeToGroup.get(msg.id)
      const stroke = group ? group.strokes.get(msg.id) : persistentById.get(msg.id)
      if (!stroke) return
      if (Array.isArray(msg.pts) && msg.pts.length) {
        if (stroke.tool === 'arrow' || stroke.tool === 'rect' || stroke.tool === 'ellipse') {
          const lastPt = msg.pts[msg.pts.length - 1]
          if (stroke.pts.length <= 1) stroke.pts.push([...lastPt])
          else stroke.pts[1] = [...lastPt]
        } else {
          for (const p of msg.pts) stroke.pts.push([...p])
        }
      }
      if (msg.op === 'end') {
        stroke.done = true
        if (group) {
          group.activeIds.delete(stroke.id)
          group.lastActivity = now
        }
      } else if (group) {
        group.lastActivity = now
      }
      requestInkDraw()
    }
  }

  function removeStrokesByIds(ids, clearFading = false) {
    if (Array.isArray(ids) && ids.length) {
      const drop = new Set(ids)
      persistentStrokes = persistentStrokes.filter((s) => !drop.has(s.id))
      for (const id of drop) persistentById.delete(id)
    }
    if (clearFading) clearFadingGroups()
    requestInkDraw()
    syncToolUI()
  }

  function applyInkSnapshot(strokes) {
    if (!Array.isArray(strokes)) return
    for (const s of strokes) {
      if (!s || !s.id || persistentById.has(s.id)) continue
      const copy = { ...s, pts: Array.isArray(s.pts) ? s.pts.map((p) => [...p]) : [], done: true, fading: false }
      persistentStrokes.push(copy)
      persistentById.set(copy.id, copy)
    }
    requestInkDraw()
    syncToolUI()
  }

  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    if (len2 <= 1e-9) return Math.hypot(px - ax, py - ay)
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
  }

  function hitTestStroke(stroke, nx, ny) {
    const pts = stroke.pts
    if (!pts || !pts.length) return false
    const aspect = (stageW || 1280) / Math.max(1, stageH || 720)
    const px = nx * aspect
    const py = ny
    const isHi = (stroke.baseTool || stroke.tool) === 'highlighter'
    const tol = isHi ? 0.032 : 0.022

    if (stroke.tool === 'rect') {
      const p0 = pts[0]
      const p1 = pts[pts.length - 1]
      const x1 = Math.min(p0[0], p1[0]) * aspect
      const x2 = Math.max(p0[0], p1[0]) * aspect
      const y1 = Math.min(p0[1], p1[1])
      const y2 = Math.max(p0[1], p1[1])
      if (isHi && px >= x1 - tol && px <= x2 + tol && py >= y1 - tol && py <= y2 + tol) return true
      return (
        distToSegment(px, py, x1, y1, x2, y1) <= tol ||
        distToSegment(px, py, x2, y1, x2, y2) <= tol ||
        distToSegment(px, py, x2, y2, x1, y2) <= tol ||
        distToSegment(px, py, x1, y2, x1, y1) <= tol
      )
    }

    if (stroke.tool === 'ellipse') {
      const p0 = pts[0]
      const p1 = pts[pts.length - 1]
      const cx = (p0[0] + p1[0]) * 0.5 * aspect
      const cy = (p0[1] + p1[1]) * 0.5
      const rx = Math.max(0.008, Math.abs(p1[0] - p0[0]) * 0.5 * aspect)
      const ry = Math.max(0.008, Math.abs(p1[1] - p0[1]) * 0.5)
      const dx = px - cx
      const dy = py - cy
      const norm = Math.hypot(dx / rx, dy / ry)
      if (isHi && norm <= 1 + tol / Math.min(rx, ry)) return true
      const avgR = (rx + ry) * 0.5
      return Math.abs(norm - 1) * avgR <= tol
    }

    if (stroke.tool === 'arrow') {
      const p0 = pts[0]
      const p1 = pts[pts.length - 1]
      return distToSegment(px, py, p0[0] * aspect, p0[1], p1[0] * aspect, p1[1]) <= tol
    }

    if (pts.length === 1) {
      return Math.hypot(px - pts[0][0] * aspect, py - pts[0][1]) <= tol
    }
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]
      const b = pts[i]
      if (distToSegment(px, py, a[0] * aspect, a[1], b[0] * aspect, b[1]) <= tol) return true
    }
    return false
  }

  function eraseAtPoint(nx, ny) {
    const sid = currentSlideId()
    const hits = []
    for (const s of persistentStrokes) {
      if (s.slide !== sid || s.step > step) continue
      if (hitTestStroke(s, nx, ny)) hits.push(s)
    }
    if (!hits.length) return
    const ids = hits.map((s) => s.id)
    for (const s of hits) {
      activeEraseBatch.push({ ...s, pts: s.pts.map((p) => [...p]) })
    }
    removeStrokesByIds(ids, false)
    postSync({ type: 'ink-remove', ids })
  }

  function undoStroke() {
    const sid = currentSlideId()
    for (let i = undoStack.length - 1; i >= 0; i--) {
      if (undoStack[i].slide !== sid) continue
      const entry = undoStack.splice(i, 1)[0]
      if (entry.op === 'add') {
        if (!persistentById.has(entry.id)) continue
        removeStrokesByIds([entry.id], false)
        postSync({ type: 'ink-remove', ids: [entry.id] })
        showSoloToast('Undo')
        return
      }
      if (entry.op === 'remove' && Array.isArray(entry.strokes) && entry.strokes.length) {
        applyInkSnapshot(entry.strokes)
        postSync({ type: 'ink-snapshot', strokes: entry.strokes })
        showSoloToast('Restored ink')
        return
      }
    }
    for (let i = persistentStrokes.length - 1; i >= 0; i--) {
      const s = persistentStrokes[i]
      if (s.slide === sid && s.step <= step) {
        removeStrokesByIds([s.id], false)
        postSync({ type: 'ink-remove', ids: [s.id] })
        showSoloToast('Undo')
        return
      }
    }
  }

  function clearCurrentSlideInk() {
    const sid = currentSlideId()
    const removed = persistentStrokes
      .filter((s) => s.slide === sid)
      .map((s) => ({ ...s, pts: s.pts.map((p) => [...p]) }))
    const ids = removed.map((s) => s.id)
    if (removed.length) {
      undoStack.push({ slide: sid, op: 'remove', strokes: removed })
      if (undoStack.length > 60) undoStack.shift()
    }
    removeStrokesByIds(ids, true)
    postSync({ type: 'ink-remove', ids, clearFading: true })
    showSoloToast('Cleared slide ink')
  }

  // Pointer normalization & capture
  function normEventPoint(e, clamp = false) {
    const r = deck.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) return null
    let nx = (e.clientX - r.left) / r.width
    let ny = (e.clientY - r.top) / r.height
    const inside = nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1
    if (!inside && !clamp) return null
    if (clamp) {
      nx = Math.max(0, Math.min(1, nx))
      ny = Math.max(0, Math.min(1, ny))
    }
    const p = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5
    return [nx, ny, p]
  }

  let queuedExtendId = null
  let queuedExtendPts = []
  let queuedExtendTimer = null
  function flushQueuedExtend() {
    if (pendingExtendFrame) {
      cancelAnimationFrame(pendingExtendFrame)
      pendingExtendFrame = null
    }
    if (queuedExtendTimer) {
      clearTimeout(queuedExtendTimer)
      queuedExtendTimer = null
    }
    if (queuedExtendId && queuedExtendPts.length) {
      const id = queuedExtendId
      const pts = queuedExtendPts
      queuedExtendId = null
      queuedExtendPts = []
      applyInkOp({ op: 'extend', id, pts })
      postSync({ type: 'ink', op: 'extend', id, pts })
    }
  }

  function queueStrokeExtend(id, pts, isShape) {
    queuedExtendId = id
    if (isShape) {
      queuedExtendPts = [pts[pts.length - 1]]
    } else {
      for (const p of pts) queuedExtendPts.push(p)
    }
    if (!pendingExtendFrame) {
      pendingExtendFrame = requestAnimationFrame(() => {
        pendingExtendFrame = null
        flushQueuedExtend()
      })
    }
    if (!queuedExtendTimer) {
      queuedExtendTimer = setTimeout(() => {
        queuedExtendTimer = null
        flushQueuedExtend()
      }, 34)
    }
  }

  const captureEl = isPresenter ? prCapture : deck
  let prClickDown = null

  captureEl.addEventListener('pointerdown', (e) => {
    if (overview.open || curtainOn || zoomed) return
    if (e.button !== 0 && e.pointerType !== 'pen') return

    let drawTool = tool.kind
    if (drawTool === 'off') {
      if (e.pointerType === 'pen') {
        if (!isPresenter && e.target.closest('a, button, video, iframe, input, select, textarea, summary, [contenteditable], .stage-menu-zone')) return
        drawTool = 'pen'
      } else {
        if (isPresenter) {
          prClickDown = { x: e.clientX, y: e.clientY }
        }
        return
      }
    }

    if (drawTool === 'spotlight') {
      e.preventDefault()
      cancelQueuedPtr()
      spotDownPt = { x: e.clientX, y: e.clientY }
      return
    }

    if (drawTool === 'eraser') {
      const pt = normEventPoint(e, false)
      if (!pt) return
      e.preventDefault()
      eraserPtr.on = true
      eraserPtr.erasing = true
      eraserPtr.x = pt[0]
      eraserPtr.y = pt[1]
      activeEraseBatch = []
      try { captureEl.setPointerCapture(e.pointerId) } catch {}
      eraseAtPoint(pt[0], pt[1])
      syncToolUI()
      requestInkDraw()
      return
    }

    if (isInkTool(drawTool)) {
      const pt = normEventPoint(e, false)
      if (!pt) return
      e.preventDefault()
      const isDirectShape = drawTool === 'arrow' || drawTool === 'rect' || drawTool === 'ellipse'
      const shapeTool = isDirectShape ? drawTool : e.shiftKey ? 'arrow' : e.altKey ? 'rect' : drawTool
      const baseTool = isDirectShape ? 'pen' : drawTool
      const fading = drawTool === 'laser'
      const id = `${tabId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
      activeStroke = {
        id,
        pointerId: e.pointerId,
        tool: shapeTool,
        baseTool,
        fading,
        isShape: shapeTool === 'arrow' || shapeTool === 'rect' || shapeTool === 'ellipse',
        startPt: [...pt],
      }
      try { captureEl.setPointerCapture(e.pointerId) } catch {}
      const beginMsg = {
        type: 'ink',
        op: 'begin',
        id,
        slide: currentSlideId(),
        step,
        tool: shapeTool,
        baseTool,
        fading,
        color: colorSlot,
        realPressure: e.pointerType === 'pen',
        stageW,
        stageH,
        pts: [pt],
      }
      applyInkOp(beginMsg)
      postSync(beginMsg)
      syncToolUI()
    }
  })

  captureEl.addEventListener('pointermove', (e) => {
    if (overview.open || curtainOn) return
    const rawEvents = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : []
    const events = rawEvents.length ? rawEvents : [e]

    if (tool.kind === 'eraser') {
      const pt = normEventPoint(e, eraserPtr.erasing)
      if (pt) {
        eraserPtr.on = true
        eraserPtr.x = pt[0]
        eraserPtr.y = pt[1]
        if (eraserPtr.erasing) {
          e.preventDefault()
          for (const ev of events) {
            const ep = normEventPoint(ev, true)
            if (ep) eraseAtPoint(ep[0], ep[1])
          }
        }
        requestInkDraw()
      } else if (!eraserPtr.erasing && eraserPtr.on) {
        eraserPtr.on = false
        requestInkDraw()
      }
      return
    }

    if (activeStroke && e.pointerId === activeStroke.pointerId) {
      e.preventDefault()
      const pts = []
      for (const ev of events) {
        const pt = normEventPoint(ev, true)
        if (!pt) continue
        if (
          e.shiftKey &&
          activeStroke.startPt &&
          (activeStroke.tool === 'rect' || activeStroke.tool === 'ellipse')
        ) {
          const aspect = (stageW || 1280) / Math.max(1, stageH || 720)
          const dx = (pt[0] - activeStroke.startPt[0]) * aspect
          const dy = pt[1] - activeStroke.startPt[1]
          const side = Math.max(Math.abs(dx), Math.abs(dy))
          pt[0] = Math.max(0, Math.min(1, activeStroke.startPt[0] + (Math.sign(dx) || 1) * (side / aspect)))
          pt[1] = Math.max(0, Math.min(1, activeStroke.startPt[1] + (Math.sign(dy) || 1) * side))
        }
        pts.push(pt)
      }
      if (pts.length) {
        queueStrokeExtend(activeStroke.id, pts, activeStroke.isShape)
        if (activeStroke.fading) {
          const lastPt = pts[pts.length - 1]
          laserPtr.on = true
          laserPtr.x = lastPt[0]
          laserPtr.y = lastPt[1]
        }
      }
      return
    }

    if (isPresenter && tool.kind === 'off' && !zoomed && prCapture) {
      const hit = findZoomableImageAtPoint(e.clientX, e.clientY)
      prCapture.classList.toggle('is-zoom-hover', Boolean(hit))
      return
    }

    if (tool.kind === 'laser') {
      const pts = []
      const now = performance.now()
      for (const ev of events) {
        const pt = normEventPoint(ev, false)
        if (pt) {
          pts.push([pt[0], pt[1]])
          laserPtr.tail.push({ x: pt[0], y: pt[1], t: now })
        }
      }
      if (pts.length) {
        const head = pts[pts.length - 1]
        laserPtr.on = true
        laserPtr.x = head[0]
        laserPtr.y = head[1]
        requestInkDraw()
        queuePtrBroadcast({ type: 'ptr', tool: 'laser', pts, on: true })
      } else if (laserPtr.on) {
        clearLaserLocal(true)
      }
      return
    }

    if (tool.kind === 'spotlight') {
      const pt = normEventPoint(e, false)
      if (!pt) return
      if (spotState.snap) {
        const s = spotState.snap
        const m = 0.045
        if (pt[0] < s.x - m || pt[0] > s.x + s.w + m || pt[1] < s.y - m || pt[1] > s.y + s.h + m) {
          spotState.snap = null
          postSync({ type: 'spotlight-el', on: false })
        } else {
          return
        }
      }
      spotState.on = true
      spotState.x = pt[0]
      spotState.y = pt[1]
      spotState.r = spotlightRadius
      renderSpotlight()
      queuePtrBroadcast({ type: 'ptr', tool: 'spotlight', pts: [[pt[0], pt[1]]], r: spotlightRadius, on: true })
    }
  })

  function finishActiveStroke(e) {
    if (!activeStroke || (e && e.pointerId !== activeStroke.pointerId)) return
    flushQueuedExtend()
    let finalPt = e ? normEventPoint(e, true) : null
    if (
      finalPt &&
      e &&
      e.shiftKey &&
      activeStroke.startPt &&
      (activeStroke.tool === 'rect' || activeStroke.tool === 'ellipse')
    ) {
      const aspect = (stageW || 1280) / Math.max(1, stageH || 720)
      const dx = (finalPt[0] - activeStroke.startPt[0]) * aspect
      const dy = finalPt[1] - activeStroke.startPt[1]
      const side = Math.max(Math.abs(dx), Math.abs(dy))
      finalPt = [
        Math.max(0, Math.min(1, activeStroke.startPt[0] + (Math.sign(dx) || 1) * (side / aspect))),
        Math.max(0, Math.min(1, activeStroke.startPt[1] + (Math.sign(dy) || 1) * side)),
        finalPt[2],
      ]
    }
    const pts = finalPt ? [finalPt] : []
    const id = activeStroke.id
    const wasPersistent = !activeStroke.fading
    activeStroke = null
    lastDrawAt = performance.now()
    applyInkOp({ op: 'end', id, pts })
    postSync({ type: 'ink', op: 'end', id, pts })
    if (wasPersistent) {
      undoStack.push({ slide: currentSlideId(), op: 'add', id })
      if (undoStack.length > 60) undoStack.shift()
    }
    if (e) {
      try { captureEl.releasePointerCapture(e.pointerId) } catch {}
    }
    syncToolUI()
  }

  function finishErasing(e) {
    if (!eraserPtr.erasing) return
    eraserPtr.erasing = false
    if (activeEraseBatch.length) {
      undoStack.push({ slide: currentSlideId(), op: 'remove', strokes: activeEraseBatch })
      if (undoStack.length > 60) undoStack.shift()
      activeEraseBatch = []
    }
    lastDrawAt = performance.now()
    if (e) {
      try { captureEl.releasePointerCapture(e.pointerId) } catch {}
    }
    syncToolUI()
    requestInkDraw()
  }

  captureEl.addEventListener('pointerup', (e) => {
    if (eraserPtr.erasing) {
      finishErasing(e)
      return
    }
    if (activeStroke && e.pointerId === activeStroke.pointerId) {
      finishActiveStroke(e)
      return
    }
    if (isPresenter && tool.kind === 'off' && prClickDown) {
      const dist = Math.hypot(e.clientX - prClickDown.x, e.clientY - prClickDown.y)
      prClickDown = null
      if (dist <= 8 && !overview.open && !curtainOn && !zoomed) {
        const hit = findZoomableImageAtPoint(e.clientX, e.clientY)
        if (hit) {
          openImageZoom(hit.img, hit.imgIndex, true)
          return
        }
      }
    }
    if (tool.kind === 'spotlight' && spotDownPt) {
      const dist = Math.hypot(e.clientX - spotDownPt.x, e.clientY - spotDownPt.y)
      spotDownPt = null
      if (dist <= 6) {
        lastDrawAt = performance.now()
        const snap = findSpotlightSnapTarget(e.clientX, e.clientY)
        if (snap) {
          const same =
            spotState.snap &&
            Math.abs(spotState.snap.x - snap.x) < 0.01 &&
            Math.abs(spotState.snap.y - snap.y) < 0.01 &&
            Math.abs(spotState.snap.w - snap.w) < 0.01 &&
            Math.abs(spotState.snap.h - snap.h) < 0.01
          if (same) {
            cancelQueuedPtr()
            spotState.snap = null
            const pt = normEventPoint(e, true)
            if (pt) {
              spotState.x = pt[0]
              spotState.y = pt[1]
            }
            spotState.on = true
            renderSpotlight()
            postSync({ type: 'spotlight-el', on: false, x: spotState.x, y: spotState.y, r: spotlightRadius })
          } else {
            cancelQueuedPtr()
            spotState.on = true
            spotState.snap = snap
            renderSpotlight()
            postSync({ type: 'spotlight-el', rect: snap, on: true })
          }
        } else if (spotState.snap) {
          cancelQueuedPtr()
          spotState.snap = null
          renderSpotlight()
          postSync({ type: 'spotlight-el', on: false })
        }
      }
    }
  })

  captureEl.addEventListener('pointercancel', (e) => {
    finishActiveStroke(e)
    finishErasing(e)
    spotDownPt = null
    prClickDown = null
  })

  captureEl.addEventListener('pointerleave', () => {
    if (tool.kind === 'laser' && !activeStroke) clearLaserLocal(true)
    if (tool.kind === 'eraser' && !eraserPtr.erasing && eraserPtr.on) {
      eraserPtr.on = false
      requestInkDraw()
    }
    if (prCapture) prCapture.classList.remove('is-zoom-hover')
  })

  captureEl.addEventListener(
    'wheel',
    (e) => {
      if (tool.kind !== 'spotlight') return
      e.preventDefault()
      adjustSpotlightRadius(e.deltaY < 0 ? 0.015 : -0.015)
    },
    { passive: false },
  )

  window.addEventListener('blur', () => {
    if (activeStroke) finishActiveStroke(null)
    if (eraserPtr.erasing) finishErasing(null)
    clearLaserLocal(true)
    if (!isPresenter && !overview.open) {
      const ae = document.activeElement
      if (ae && ae.tagName === 'IFRAME') {
        const sameOriginRelayed = bindIframeKeyboardRelay(ae)
        if (!sameOriginRelayed) {
          embedFocused = true
          syncEmbedPill()
        }
      }
    }
  })
  window.addEventListener('focus', () => {
    if (embedFocused && (!document.activeElement || document.activeElement.tagName !== 'IFRAME')) {
      embedFocused = false
      syncEmbedPill()
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (activeStroke) finishActiveStroke(null)
      if (eraserPtr.erasing) finishErasing(null)
      clearLaserLocal(true)
    }
  })

  function handleSyncMessage(msg) {
    if (!msg || msg.sender === tabId) return
    if (isDuplicateSeq(msg.sender, msg.seq)) return

    if (msg.type === 'nativeStatus') {
      if (Array.isArray(msg.hotkeyConflicts) && msg.hotkeyConflicts.length && prNativeWarn) {
        prNativeWarn.textContent = `Overlay hotkey conflict: ${msg.hotkeyConflicts.join(', ')}`
        prNativeWarn.hidden = false
      }
      return
    }

    const wasSynced = peerSeen
    markSynced()

    if (msg.type === 'geom') {
      applyAudienceGeom(msg.w, msg.h)
      return
    }

    if (msg.type === 'hello') {
      if (isPresenter && msg.w && msg.h) {
        applyAudienceGeom(msg.w, msg.h)
      }
      if (!isPresenter) {
        const g = getAudienceGeom()
        sendAudienceGeom(true)
        postSync({
          type: 'state',
          index,
          step,
          cause: 'jump',
          theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
          w: g.w,
          h: g.h,
          curtain: curtainOn,
        })
        if (persistentStrokes.length) {
          postSync({ type: 'ink-snapshot', strokes: persistentStrokes })
        }
      } else {
        const presenterHasLiveState = wasSynced || index > 0 || step > 0 || curtainOn || persistentStrokes.length > 0
        if (presenterHasLiveState) {
          postSync({
            type: 'state',
            index,
            step,
            cause: 'jump',
            theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
            curtain: curtainOn,
          })
          if (persistentStrokes.length) {
            postSync({ type: 'ink-snapshot', strokes: persistentStrokes })
          }
        } else if (Number.isInteger(msg.index) && msg.index > 0) {
          applyingRemote = true
          index = Math.max(0, Math.min(slides.length - 1, msg.index))
          step = Math.max(0, Math.min(steps[index].length, Number.isInteger(msg.step) ? msg.step : 0))
          render('jump')
          applyingRemote = false
        }
      }
      return
    }

    if (msg.type === 'theme' && (msg.theme === 'dark' || msg.theme === 'light')) {
      applyingRemote = true
      setTheme(msg.theme)
      applyingRemote = false
      return
    }

    if (msg.type === 'curtain') {
      applyingRemote = true
      setCurtain(Boolean(msg.on), false)
      applyingRemote = false
      return
    }

    if (msg.type === 'zoom') {
      if (!msg.open) {
        closeImageZoom(false, false)
      } else if (msg.slideId === currentSlideId() && Number.isInteger(msg.imgIndex)) {
        const imgs = getZoomableImages(slides[index])
        if (imgs[msg.imgIndex]) openImageZoom(imgs[msg.imgIndex], msg.imgIndex, false)
      }
      return
    }

    if (msg.type === 'video' && !isPresenter) {
      if (msg.index === undefined || msg.index === index) {
        applyVideoAction(msg.action)
      }
      return
    }

    if (msg.type === 'ptr') {
      if (msg.tool === 'laser') {
        clearTimeout(laserWatchdog)
        if (!msg.on || !Array.isArray(msg.pts) || !msg.pts.length) {
          laserPtr.on = false
          laserPtr.tail = []
          requestInkDraw()
        } else {
          const now = performance.now()
          for (const p of msg.pts) {
            laserPtr.tail.push({ x: p[0], y: p[1], t: now })
          }
          const head = msg.pts[msg.pts.length - 1]
          laserPtr.on = true
          laserPtr.x = head[0]
          laserPtr.y = head[1]
          requestInkDraw()
          laserWatchdog = setTimeout(() => {
            laserPtr.on = false
            laserPtr.tail = []
            requestInkDraw()
          }, LASER_WATCHDOG_MS)
        }
      } else if (msg.tool === 'spotlight') {
        if (!msg.on || !Array.isArray(msg.pts) || !msg.pts.length) {
          spotState.on = false
          spotState.snap = null
        } else {
          const head = msg.pts[msg.pts.length - 1]
          spotState.on = true
          spotState.snap = null
          spotState.x = head[0]
          spotState.y = head[1]
          if (Number.isFinite(msg.r)) spotState.r = msg.r
        }
        renderSpotlight()
      }
      return
    }

    if (msg.type === 'spotlight-el') {
      if (msg.on && msg.rect) {
        spotState.on = true
        spotState.snap = msg.rect
      } else {
        spotState.snap = null
        if (Number.isFinite(msg.x) && Number.isFinite(msg.y)) {
          spotState.x = msg.x
          spotState.y = msg.y
        }
        if (Number.isFinite(msg.r)) spotState.r = msg.r
      }
      renderSpotlight()
      return
    }

    if (msg.type === 'ink') {
      applyInkOp(msg)
      return
    }

    if (msg.type === 'ink-remove') {
      removeStrokesByIds(msg.ids, Boolean(msg.clearFading))
      return
    }

    if (msg.type === 'ink-snapshot') {
      applyInkSnapshot(msg.strokes)
      return
    }

    if (msg.type === 'state' && Number.isInteger(msg.index)) {
      applyingRemote = true
      if (msg.w && msg.h) applyAudienceGeom(msg.w, msg.h)
      if (msg.theme === 'dark' || msg.theme === 'light') setTheme(msg.theme)
      if (typeof msg.curtain === 'boolean') setCurtain(msg.curtain, false)
      index = Math.max(0, Math.min(slides.length - 1, msg.index))
      const maxStep = steps[index].length
      step = Math.max(0, Math.min(maxStep, Number.isInteger(msg.step) ? msg.step : 0))
      render(msg.cause || 'jump')
      applyingRemote = false
    }
  }

  if (bc) bc.addEventListener('message', (e) => handleSyncMessage(e.data))
  window.addEventListener('storage', (e) => {
    if (e.key !== SYNC_KEY || !e.newValue) return
    try { handleSyncMessage(JSON.parse(e.newValue)) } catch {}
  })
  window.__deckSyncReceive = (msg) => handleSyncMessage(msg)

  function openCompanionWindow(asPresenter) {
    const url = new URL(location.href)
    url.searchParams.delete('still')
    if (asPresenter) url.searchParams.set('presenter', '1')
    else url.searchParams.delete('presenter')
    url.hash = `#${index + 1}`
    window.open(url.toString(), asPresenter ? 'cue-presenter' : 'cue-audience', 'popup=yes,width=1280,height=820')
  }

  const steps = slides.map((s) => {
    const byStep = []
    s.querySelectorAll('.fragment').forEach((el) => {
      el.classList.forEach((c) => {
        const m = /^f(\d+)$/.exec(c)
        if (m) (byStep[Number(m[1]) - 1] ||= []).push(el)
      })
    })
    return byStep
  })

  let index = 0
  let step = 0

  const videos = slides.map((s) => s.querySelector('video.vid-stage'))
  const soundBtns = slides.map((s) => s.querySelector('.vid-sound'))
  const embeds = slides.map((s) => s.querySelector('iframe.embed-stage, [data-embed] iframe, iframe'))
  let videoAt = -1

  function getEmbedUrl(i) {
    const f = embeds[i]
    if (!f) return ''
    return f.dataset.src || f.getAttribute('src') || ''
  }

  // Iframe keyboard relay (same-origin) & focus recovery (cross-origin)
  const relayedIframeDocs = new WeakSet()

  function isTextInputTarget(target) {
    if (!target || !target.tagName) return false
    if (target.isContentEditable) return true
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  }

  function shouldPreserveIframeKeyboard(iframe) {
    if (!iframe) return false
    if (iframe.dataset.preserveKeyboard === 'false') return false
    const slide = iframe.closest('.slide')
    if (slide && slide.dataset.preserveKeyboard === 'false') return false
    return true
  }

  function bindIframeKeyboardRelay(iframe) {
    if (!shouldPreserveIframeKeyboard(iframe)) return false
    try {
      const iframeDoc = iframe.contentWindow && iframe.contentWindow.document
      if (!iframeDoc) return false
      if (relayedIframeDocs.has(iframeDoc)) return true
      iframeDoc.addEventListener('keydown', (e) => {
        if (isTextInputTarget(e.target)) return
        handleDeckKeydown(e)
      })
      relayedIframeDocs.add(iframeDoc)
      return true
    } catch {
      return false
    }
  }

  function recoverFocusFromIframe(iframe) {
    if (!shouldPreserveIframeKeyboard(iframe)) return
    if (bindIframeKeyboardRelay(iframe)) return
    setTimeout(() => {
      if (document.activeElement === iframe) {
        iframe.blur()
        window.focus()
        deck.focus({ preventScroll: true })
      }
    }, 0)
  }

  function bindIframes() {
    deck.querySelectorAll('iframe').forEach((iframe) => {
      if (iframe.dataset.dsIframeBound) return
      iframe.dataset.dsIframeBound = '1'
      bindIframeKeyboardRelay(iframe)
      iframe.addEventListener('load', () => {
        if (bindIframeKeyboardRelay(iframe)) {
          embedFocused = false
          syncEmbedPill()
        }
      })
      iframe.addEventListener('focus', () => {
        if (!bindIframeKeyboardRelay(iframe)) {
          embedFocused = true
          syncEmbedPill()
        }
      })
    })
  }
  bindIframes()

  function syncEmbeds() {
    if (isPresenter) return
    const curFrame = embeds[index]
    if (curFrame && !overview.open && !still) {
      if (!curFrame.getAttribute('src') && curFrame.dataset.src) {
        curFrame.setAttribute('src', curFrame.dataset.src)
      }
    }
    if (!curFrame) {
      embedFocused = false
      if (document.activeElement && document.activeElement.tagName === 'IFRAME') {
        document.activeElement.blur()
        window.focus()
      }
    }
    syncEmbedPill()
  }

  function reloadCurrentEmbed() {
    const f = embeds[index]
    if (!f) return
    const url = getEmbedUrl(index)
    if (!url) return
    f.setAttribute('src', 'about:blank')
    requestAnimationFrame(() => f.setAttribute('src', url))
  }

  function openCurrentEmbed() {
    const url = getEmbedUrl(index)
    if (url) window.open(url, '_blank', 'noopener')
  }

  function setStageMenu(open) {
    if (!stageMenuPanel) return
    stageMenuPanel.hidden = !open
    stageMenuZone.classList.toggle('is-open', open)
    smToggle.setAttribute('aria-expanded', open ? 'true' : 'false')
  }

  function soundWord(i) {
    const v = videos[i]
    const b = soundBtns[i]
    if (!v || !b) return
    const w = b.querySelector('.vid-sound-word')
    if (w) w.textContent = v.muted ? 'Sound off' : 'Sound on'
    b.setAttribute('aria-pressed', v.muted ? 'false' : 'true')
  }

  function playVideo(i) {
    const v = videos[i]
    const p = v.play()
    if (p && p.catch) {
      p.catch(() => {
        v.muted = true
        if (soundBtns[i]) soundBtns[i].hidden = false
        soundWord(i)
        return v.play().catch(() => {})
      })
    }
  }

  function syncVideos() {
    const live = overview.open || isPresenter ? -1 : index
    videos.forEach((v, i) => {
      if (v && i !== live && !v.paused) v.pause()
    })
    if (live !== index || videoAt === index) return
    videoAt = index
    const v = videos[index]
    if (!v || still) return
    v.currentTime = 0
    playVideo(index)
  }

  function applyVideoAction(action) {
    const v = videos[index]
    if (!v) return false
    if (action === 'toggle') {
      if (v.paused) playVideo(index)
      else v.pause()
    } else if (action === 'mute') {
      v.muted = !v.muted
      if (soundBtns[index]) soundBtns[index].hidden = false
      soundWord(index)
    } else if (action === 'restart') {
      v.currentTime = 0
      playVideo(index)
    } else {
      return false
    }
    return true
  }

  function videoKey(k) {
    const v = videos[index]
    if (!v) return false
    let action = null
    if (k === 'p' || k === 'P') action = 'toggle'
    else if (k === 'm' || k === 'M') action = 'mute'
    else if (k === 'r' || k === 'R') action = 'restart'
    else return false
    if (isPresenter) {
      postSync({ type: 'video', action, index })
      return true
    }
    return applyVideoAction(action)
  }

  soundBtns.forEach((b, i) => {
    if (!b || !videos[i]) return
    b.addEventListener('click', (e) => {
      e.stopPropagation()
      videoKey('m')
    })
    videos[i].addEventListener('volumechange', () => soundWord(i))
  })
  window.addEventListener('beforeprint', () => videos.forEach((v) => v && v.pause()))

  // Progress hairline segments (main slides only; stays 100% full through appendix slides)
  const segs = Array.from({ length: mainSlides }, () => {
    const el = document.createElement('span')
    el.className = 'progress-seg'
    progressTrack.appendChild(el)
    return el
  })

  // Overview tiles (with optional chapter headers + appendix tagging)
  const items = []
  let lastOvChapter = null
  slides.forEach((s, i) => {
    const chIdx = slideChapterIdx[i]
    const chObj = chIdx >= 0 ? chapters[chIdx] : null
    if (chapters.length > 0 && chObj && chObj !== lastOvChapter) {
      lastOvChapter = chObj
      const hd = document.createElement('li')
      hd.className = 'ov-chapter-hd'
      hd.setAttribute('role', 'presentation')
      const titleSpan = document.createElement('span')
      titleSpan.textContent = chObj.title
      const rangeSpan = document.createElement('span')
      rangeSpan.className = 'ov-chapter-range'
      rangeSpan.textContent = chObj.start === chObj.end ? `${chObj.start + 1}` : `${chObj.start + 1}-${chObj.end + 1}`
      hd.append(titleSpan, rangeSpan)
      ovGrid.appendChild(hd)
    } else if (chapters.length > 0 && !chObj && isAppendixSlide(i) && lastOvChapter !== '__appendix__') {
      lastOvChapter = '__appendix__'
      const hd = document.createElement('li')
      hd.className = 'ov-chapter-hd'
      hd.setAttribute('role', 'presentation')
      const titleSpan = document.createElement('span')
      titleSpan.textContent = 'Appendix'
      hd.append(titleSpan)
      ovGrid.appendChild(hd)
    }

    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'ov-item'
    if (isAppendixSlide(i)) btn.classList.add('is-appendix')
    btn.setAttribute(
      'aria-label',
      `${formatSlidePos(i)}. ${s.dataset.title || s.dataset.part || ''}`,
    )
    const thumb = document.createElement('span')
    thumb.className = 'ov-thumb'
    const label = document.createElement('span')
    label.className = 'ov-label'
    const num = document.createElement('span')
    num.className = 'ov-num'
    num.textContent = String(i + 1)
    label.append(num, s.dataset.part || s.dataset.title || '')
    if (isAppendixSlide(i)) {
      const tag = document.createElement('span')
      tag.className = 'ov-appendix-tag'
      tag.textContent = '(Appendix)'
      label.appendChild(tag)
    }
    btn.append(thumb, label)
    btn.addEventListener('click', () => {
      go(i, { atEnd: true })
      setOverview(false)
    })
    li.appendChild(btn)
    ovGrid.appendChild(li)
    items.push(btn)
  })

  function inertClone(s) {
    const tpl = document.createElement('template')
    tpl.innerHTML = s.outerHTML
    const clone = tpl.content.firstElementChild
    clone.querySelectorAll('video').forEach((v) => {
      const img = document.createElement('img')
      img.src = v.getAttribute('poster') || ''
      img.alt = ''
      img.className = 'vid-poster-thumb'
      v.replaceWith(img)
    })
    clone.querySelectorAll('.vid-sound, .vid-print-poster, iframe').forEach((el) => el.remove())
    return clone
  }

  function cloneSettledSlide(s, suffix) {
    const clone = s.querySelector('video, iframe') ? inertClone(s) : s.cloneNode(true)
    clone.classList.remove('is-active')
    clone.classList.add('is-settled')
    clone.removeAttribute('aria-hidden')
    clone.querySelectorAll('.is-pending, .is-live').forEach((el) => el.classList.remove('is-pending', 'is-live'))
    clone.querySelectorAll('[id]').forEach((el) => {
      el.id = `${el.id}-${suffix}`
    })
    clone.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (attr.value.includes('url(#')) {
          el.setAttribute(attr.name, attr.value.replace(/url\(#([^)]+)\)/g, `url(#$1-${suffix})`))
        }
      }
    })
    return clone
  }

  const frames = []
  function buildMiniatures() {
    if (frames.length) return
    slides.forEach((s, i) => {
      const frame = document.createElement('span')
      frame.className = 'ov-frame'
      frame.setAttribute('aria-hidden', 'true')
      frame.inert = true
      frame.appendChild(cloneSettledSlide(s, 'ov'))
      items[i].querySelector('.ov-thumb').appendChild(frame)
      frames.push(frame)
    })
  }

  let appliedScale = ''
  function layoutOverview() {
    if (!overview.open) return
    const cols = parseInt(getComputedStyle(overview).getPropertyValue('--ov-cols'), 10) || 4
    overview.style.setProperty('--ov-rows', String(Math.ceil(slides.length / cols)))
    const fw = Math.max(deck.clientWidth, 1280)
    const tw = items[0].querySelector('.ov-thumb').getBoundingClientRect().width
    const scale = `${fw}px ${tw / fw}`
    if (scale === appliedScale) return
    appliedScale = scale
    overview.style.setProperty('--ov-fw', `${fw}px`)
    overview.style.setProperty('--ov-fh', `${(fw * 9) / 16}px`)
    overview.style.setProperty('--ov-scale', String(tw / fw))
    frames.forEach((frame) => {
      const clone = frame.firstElementChild
      clone.remove()
      frame.appendChild(clone)
    })
  }

  function setOverview(open) {
    if (open === overview.open) return
    clearSlideNumberBuffer()
    if (open) {
      if (zoomed) closeImageZoom(true, false)
      overview.showModal()
      layoutOverview()
      buildMiniatures()
      items[index].focus()
      items[index].scrollIntoView({ block: 'nearest' })
    } else {
      overview.close()
    }
    syncVideos()
    syncToolUI()
  }

  function moveOverviewFocus(e) {
    const cols = parseInt(getComputedStyle(overview).getPropertyValue('--ov-cols'), 10) || 4
    const at = items.indexOf(document.activeElement)
    const from = at === -1 ? index : at
    const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]
    let to = null
    if (delta !== undefined) to = from + delta
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') to = items.length - 1
    if (to === null) return
    e.preventDefault()
    if (to < 0 || to >= items.length) to = from
    items[to].focus()
  }

  function setNotes(open) {
    notesDrawer.hidden = !open
    ovNotes.setAttribute('aria-pressed', open ? 'true' : 'false')
  }

  function setTheme(next) {
    const dark = next === 'dark'
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    colorCacheTheme = ''
    ovThemeWord.textContent = dark ? 'Light' : 'Dark'
    if (prThemeWord) prThemeWord.textContent = dark ? 'Light' : 'Dark'
    if (smThemeWord) smThemeWord.textContent = dark ? 'Light theme' : 'Dark theme'
    try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light') } catch {}
    requestInkDraw()
    postSync({ type: 'theme', theme: dark ? 'dark' : 'light' })
  }

  function toggleTheme() {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
  }

  function isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement)
  }

  function toggleFullscreen() {
    const el = document.documentElement
    if (!isFullscreen()) {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {})
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen()
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {})
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen()
    }
  }

  // Presenter layout (locked to audience stageW x stageH), next-step/next-slide preview, persistent timer + wall clock
  let prNextRenderedKey = ''
  function layoutPresenter() {
    if (!isPresenter) return
    setStageGeomVars(stageW, stageH)
    const curBox = prCurViewport.getBoundingClientRect()
    if (curBox.width > 0 && curBox.height > 0) {
      prCurViewport.style.setProperty('--pr-cur-scale', String(Math.min(curBox.width / stageW, curBox.height / stageH)))
    }
    const nextBox = prNextViewport.getBoundingClientRect()
    if (nextBox.width > 0 && nextBox.height > 0) {
      prNextViewport.style.setProperty('--pr-scale', String(Math.min(nextBox.width / stageW, nextBox.height / stageH)))
    }
    resizeInkCanvases()
    renderSpotlight()
  }

  function buildPreviewFrame(slideEl, targetStep) {
    const frame = document.createElement('div')
    frame.className = 'pr-frame'
    frame.setAttribute('aria-hidden', 'true')
    frame.inert = true
    const clone = slideEl.querySelector('video, iframe') ? inertClone(slideEl) : slideEl.cloneNode(true)
    clone.classList.remove('is-active')
    clone.classList.add('is-settled')
    clone.removeAttribute('aria-hidden')
    clone.querySelectorAll('.fragment').forEach((el) => {
      el.classList.remove('is-live', 'is-pending')
      el.classList.forEach((c) => {
        const m = /^f(\d+)$/.exec(c)
        if (m && Number(m[1]) - 1 >= targetStep) {
          el.classList.add('is-pending')
        }
      })
    })
    clone.querySelectorAll('[id]').forEach((el) => {
      el.id = `${el.id}-pr`
    })
    clone.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (attr.value.includes('url(#')) {
          el.setAttribute(attr.name, attr.value.replace(/url\(#([^)]+)\)/g, 'url(#$1-pr)'))
        }
      }
    })
    frame.appendChild(clone)
    return frame
  }

  function updatePresenter() {
    if (!isPresenter) return
    const cur = slides[index]
    const totalSteps = steps[index].length
    prPos.textContent = formatSlidePos(index)
    prStep.textContent = totalSteps ? `(${step}/${totalSteps})` : ''
    prTitle.textContent = cur.dataset.title || cur.dataset.part || ''
    prCurMeta.textContent = cur.dataset.part || ''
    prNotes.textContent = cur.dataset.notes || 'No speaker notes for this slide.'

    const hasNextStep = !still && step < totalSteps
    const nextKey = hasNextStep ? `step:${index}:${step + 1}` : `slide:${index + 1}`
    if (nextKey !== prNextRenderedKey) {
      prNextRenderedKey = nextKey
      prNextViewport.innerHTML = ''
      if (hasNextStep) {
        const targetStep = step + 1
        if (prNextLabel) prNextLabel.textContent = `Next step (${targetStep}/${totalSteps})`
        prNextMeta.textContent = `${index + 1}. ${cur.dataset.part || cur.dataset.title || ''}`
        prNextViewport.appendChild(buildPreviewFrame(cur, targetStep))
      } else {
        if (prNextLabel) prNextLabel.textContent = 'Next slide'
        const nextIdx = index + 1
        if (nextIdx < slides.length) {
          const nextSlide = slides[nextIdx]
          const appTag = isAppendixSlide(nextIdx) ? ' (Appendix)' : ''
          prNextMeta.textContent = `${nextIdx + 1}. ${nextSlide.dataset.part || nextSlide.dataset.title || ''}${appTag}`
          const targetStep = still ? steps[nextIdx].length : 0
          prNextViewport.appendChild(buildPreviewFrame(nextSlide, targetStep))
        } else {
          prNextMeta.textContent = 'End of deck'
          const end = document.createElement('div')
          end.className = 'pr-end'
          end.textContent = 'End of deck'
          prNextViewport.appendChild(end)
        }
      }
    }
    layoutPresenter()
  }

  // Timer persisted in sessionStorage across reloads, auto-started on first forward advance, + wall clock
  let timerRunning = false
  let timerElapsedMs = 0
  let timerStartedAt = 0

  function saveTimerState() {
    try {
      sessionStorage.setItem(TIMER_KEY, JSON.stringify({ running: timerRunning, elapsedMs: timerElapsedMs, startedAt: timerStartedAt }))
    } catch {}
  }

  function loadTimerState() {
    try {
      const raw = sessionStorage.getItem(TIMER_KEY)
      if (!raw) return
      const s = JSON.parse(raw)
      if (typeof s.elapsedMs === 'number' && Number.isFinite(s.elapsedMs) && s.elapsedMs >= 0) timerElapsedMs = s.elapsedMs
      if (s.running && typeof s.startedAt === 'number' && Number.isFinite(s.startedAt)) {
        timerRunning = true
        timerStartedAt = s.startedAt
      } else {
        timerRunning = false
        timerStartedAt = 0
      }
    } catch {}
  }

  function startTimerIfIdle() {
    if (!isPresenter || applyingRemote) return
    if (!timerRunning && timerElapsedMs === 0) {
      timerStartedAt = Date.now()
      timerRunning = true
      if (prTimerToggle) prTimerToggle.textContent = 'Pause'
      saveTimerState()
      tickClock()
    }
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000))
    const m = String(Math.floor(total / 60)).padStart(2, '0')
    const s = String(total % 60).padStart(2, '0')
    return `${m}:${s}`
  }

  function formatWallClock(d) {
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    return `${hh}:${mm}`
  }

  function tickClock() {
    if (prClock) {
      const ms = timerRunning ? timerElapsedMs + (Date.now() - timerStartedAt) : timerElapsedMs
      prClock.textContent = formatClock(ms)
    }
    if (prWallClock) prWallClock.textContent = formatWallClock(new Date())
  }

  if (isPresenter) {
    loadTimerState()
    if (prTimerToggle) prTimerToggle.textContent = timerRunning ? 'Pause' : 'Start'
    tickClock()
    setInterval(tickClock, 500)
    prTimerToggle.addEventListener('click', () => {
      if (timerRunning) {
        timerElapsedMs += Date.now() - timerStartedAt
        timerRunning = false
        timerStartedAt = 0
        prTimerToggle.textContent = 'Start'
      } else {
        timerStartedAt = Date.now()
        timerRunning = true
        prTimerToggle.textContent = 'Pause'
      }
      saveTimerState()
      tickClock()
    })
    prTimerReset.addEventListener('click', () => {
      timerRunning = false
      timerElapsedMs = 0
      timerStartedAt = 0
      prTimerToggle.textContent = 'Start'
      saveTimerState()
      tickClock()
    })
    prPrev.addEventListener('click', prev)
    prNext.addEventListener('click', next)
    prReplay.addEventListener('click', replay)
    if (prCopyPng) prCopyPng.addEventListener('click', () => copyCurrentSlidePng())
    prTheme.addEventListener('click', toggleTheme)
    prOpenAudience.addEventListener('click', () => openCompanionWindow(false))
    prToolLaser.addEventListener('click', () => toggleTool('laser'))
    prToolPen.addEventListener('click', () => toggleTool('pen'))
    prToolHighlighter.addEventListener('click', () => toggleTool('highlighter'))
    if (prToolArrow) prToolArrow.addEventListener('click', () => toggleTool('arrow'))
    if (prToolRect) prToolRect.addEventListener('click', () => toggleTool('rect'))
    if (prToolEllipse) prToolEllipse.addEventListener('click', () => toggleTool('ellipse'))
    if (prToolEraser) prToolEraser.addEventListener('click', () => toggleTool('eraser'))
    prToolSpotlight.addEventListener('click', () => toggleTool('spotlight'))
    prToolUndo.addEventListener('click', undoStroke)
    prToolClear.addEventListener('click', clearCurrentSlideInk)
    prToolCurtain.addEventListener('click', () => setCurtain(!curtainOn))
    prSwatches.forEach((btn) => {
      btn.addEventListener('click', () => {
        setColorSlot(Number(btn.dataset.color))
        if (!isInkTool()) setTool({ kind: 'pen' })
      })
    })
    new ResizeObserver(layoutPresenter).observe(presenterShell)
  } else {
    new ResizeObserver(() => {
      resizeInkCanvases()
      renderSpotlight()
      sendAudienceGeom(false)
      fitDisplayMath(slides[index])
    }).observe(deck)
    window.addEventListener('resize', () => {
      resizeInkCanvases()
      renderSpotlight()
      sendAudienceGeom(false)
      fitDisplayMath(slides[index])
    })
  }

  // Copy Slide as 2x PNG (Colloquium-inspired client-side <foreignObject> SVG -> 2x retina Canvas)
  let copyingSlidePng = false
  const assetDataUrlCache = new Map()
  const stylesheetTextCache = new Map()

  function slidePngFilename() {
    const rawStem = (deck.dataset.deckId || location.pathname.split('/').pop() || 'deck').replace(/\.html?$/i, '')
    const stem = rawStem.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'deck'
    return `${stem}-slide-${index + 1}.png`
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(reader.error || new Error('FileReader failed'))
      reader.readAsDataURL(blob)
    })
  }

  async function fetchAsDataUrl(resolvedUrl) {
    if (assetDataUrlCache.has(resolvedUrl)) return assetDataUrlCache.get(resolvedUrl)
    const promise = (async () => {
      const res = await fetch(resolvedUrl)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const blob = await res.blob()
      return await blobToDataUrl(blob)
    })()
    assetDataUrlCache.set(resolvedUrl, promise)
    try {
      return await promise
    } catch (err) {
      assetDataUrlCache.delete(resolvedUrl)
      throw err
    }
  }

  async function imageToDataUrl(url, origImg) {
    if (!url || url.startsWith('data:')) return url
    let resolved
    try {
      resolved = new URL(url, document.baseURI).href
    } catch {
      return null
    }
    try {
      return await fetchAsDataUrl(resolved)
    } catch {
      if (origImg && origImg.complete && origImg.naturalWidth > 0) {
        try {
          const c = document.createElement('canvas')
          c.width = origImg.naturalWidth
          c.height = origImg.naturalHeight
          c.getContext('2d').drawImage(origImg, 0, 0)
          const dataUrl = c.toDataURL('image/png')
          assetDataUrlCache.set(resolved, Promise.resolve(dataUrl))
          return dataUrl
        } catch {}
      }
      return null
    }
  }

  async function fetchStylesheetText(href) {
    if (stylesheetTextCache.has(href)) return stylesheetTextCache.get(href)
    const promise = fetch(href).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.text()
    })
    stylesheetTextCache.set(href, promise)
    try {
      return await promise
    } catch (err) {
      stylesheetTextCache.delete(href)
      throw err
    }
  }

  function preferWoff2FontSources(css) {
    return css.replace(/src\s*:\s*([^;{}]+);/gi, (full, value) => {
      if (!/woff2/i.test(value)) return full
      const woff2 = value.match(/url\([^)]+\)\s*format\(\s*["']?woff2["']?\s*\)/i)
      return woff2 ? `src: ${woff2[0]};` : full
    })
  }

  async function inlineCssUrls(css, baseUrl) {
    const urlRe = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^)"'\s]+))\s*\)/g
    const uniqueUrls = new Set()
    let m
    while ((m = urlRe.exec(css)) !== null) {
      const rawUrl = m[1] || m[2] || m[3] || ''
      if (!rawUrl || rawUrl.startsWith('data:') || rawUrl.startsWith('#')) continue
      uniqueUrls.add(rawUrl)
    }
    if (!uniqueUrls.size) return css
    const resolvedMap = new Map()
    await Promise.all(
      Array.from(uniqueUrls).map(async (rawUrl) => {
        try {
          const resolved = new URL(rawUrl, baseUrl).href
          const dataUrl = await fetchAsDataUrl(resolved)
          resolvedMap.set(rawUrl, dataUrl)
        } catch {}
      }),
    )
    return css.replace(urlRe, (full, d, s, u) => {
      const rawUrl = d || s || u || ''
      const dataUrl = resolvedMap.get(rawUrl)
      return dataUrl ? `url("${dataUrl}")` : full
    })
  }

  function readCssRulesFromDocument(href) {
    for (const sheet of Array.from(document.styleSheets)) {
      if (sheet.href !== href) continue
      try {
        return Array.from(sheet.cssRules).map((r) => r.cssText).join('\n')
      } catch {
        return ''
      }
    }
    return ''
  }

  async function collectSlideExportCss(exportW, exportH) {
    const parts = []
    const links = Array.from(document.head.querySelectorAll('link[rel="stylesheet"][href]'))
    const externalCss = await Promise.all(
      links.map(async (link) => {
        const href = link.href
        if (!href) return ''
        try {
          let css = await fetchStylesheetText(href)
          css = preferWoff2FontSources(css)
          return await inlineCssUrls(css, href)
        } catch {
          const fallback = readCssRulesFromDocument(href)
          return fallback ? await inlineCssUrls(fallback, href) : ''
        }
      }),
    )
    externalCss.forEach((c) => { if (c) parts.push(c) })

    const styles = Array.from(document.head.querySelectorAll('style'))
    const inlineCss = await Promise.all(
      styles.map(async (styleEl) => {
        const raw = styleEl.textContent || ''
        if (!raw.trim()) return ''
        if (!raw.includes('url(')) return raw
        return await inlineCssUrls(raw, document.baseURI)
      }),
    )
    inlineCss.forEach((c) => { if (c) parts.push(c) })

    // Fallback computed Longhand tokens when external CSS cannot be read over strict file:// CORS
    const rootStyle = getComputedStyle(document.documentElement)
    const tokenNames = ['--paper', '--paper-2', '--paper-3', '--ink', '--ink-2', '--ink-3', '--rule', '--rule-strong', '--signal', '--alert', '--data-2', '--data-3', '--font-serif', '--font-mono']
    const tokenDecls = tokenNames
      .map((name) => {
        const val = rootStyle.getPropertyValue(name).trim()
        return val ? `${name}: ${val};` : ''
      })
      .filter(Boolean)
      .join(' ')

    parts.push(`
:root { ${tokenDecls} }
html, body {
  margin: 0 !important;
  padding: 0 !important;
  width: ${exportW}px !important;
  height: ${exportH}px !important;
  overflow: hidden !important;
  background: var(--paper) !important;
  color: var(--ink) !important;
  font-family: var(--font-serif) !important;
}
.deck {
  position: relative !important;
  inset: auto !important;
  left: 0 !important;
  top: 0 !important;
  transform: none !important;
  width: ${exportW}px !important;
  height: ${exportH}px !important;
  overflow: hidden !important;
  container: stage / size !important;
  background: var(--paper) !important;
}
.slide {
  opacity: 1 !important;
  visibility: visible !important;
  transition: none !important;
}
.slide *, .slide *::before, .slide *::after {
  animation: none !important;
  transition: none !important;
}
.embed-stage, .vid-sound { display: none !important; }
`)
    return parts.join('\n')
  }

  function loadImageEl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(() => resolve(img), () => resolve(img))
        } else {
          resolve(img)
        }
      }
      img.onerror = () => reject(new Error('Failed to load rendered slide SVG'))
      img.src = src
    })
  }

  async function renderCurrentSlidePng(scale = 2) {
    const slide = slides[index]
    if (!slide) throw new Error('No active slide')

    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready } catch {}
    }

    const exportW = 1280
    const exportH = 720
    const clone = slide.cloneNode(true)
    clone.classList.add('is-active', 'is-settled')
    clone.removeAttribute('aria-hidden')
    clone.querySelectorAll('.is-live').forEach((el) => el.classList.remove('is-live'))
    clone.querySelectorAll('.fig-zoom-source').forEach((el) => el.classList.remove('fig-zoom-source'))

    // Replace <video> with poster image and strip live <iframe> so placeholder shows
    clone.querySelectorAll('video').forEach((v) => {
      const poster = v.getAttribute('poster') || ''
      const img = document.createElement('img')
      img.src = poster
      img.alt = ''
      img.className = 'vid-poster-thumb'
      v.replaceWith(img)
    })
    clone.querySelectorAll('iframe, .vid-sound').forEach((el) => el.remove())

    // Inline <img> sources
    const origImgs = Array.from(slide.querySelectorAll('img'))
    const cloneImgs = Array.from(clone.querySelectorAll('img'))
    await Promise.all(
      cloneImgs.map(async (cloneImg, idx) => {
        const origImg = origImgs[idx] || null
        const src = (origImg && origImg.currentSrc) || cloneImg.getAttribute('src') || ''
        if (!src || src.startsWith('data:')) return
        const dataUrl = await imageToDataUrl(src, origImg)
        if (dataUrl) {
          cloneImg.setAttribute('src', dataUrl)
          cloneImg.removeAttribute('srcset')
        }
      }),
    )

    // Inline SVG <image> hrefs
    const svgImages = Array.from(clone.querySelectorAll('svg image'))
    await Promise.all(
      svgImages.map(async (svgImg) => {
        const href = svgImg.getAttribute('href') || svgImg.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || ''
        if (!href || href.startsWith('data:')) return
        const dataUrl = await imageToDataUrl(href, null)
        if (dataUrl) {
          svgImg.setAttribute('href', dataUrl)
          if (svgImg.hasAttributeNS('http://www.w3.org/1999/xlink', 'href')) {
            svgImg.setAttributeNS('http://www.w3.org/1999/xlink', 'href', dataUrl)
          }
        }
      }),
    )

    // Replace live <canvas> elements inside the slide with PNG snapshots
    const origCanvases = Array.from(slide.querySelectorAll('canvas'))
    const cloneCanvases = Array.from(clone.querySelectorAll('canvas'))
    origCanvases.forEach((origCanvas, idx) => {
      const cloneCanvas = cloneCanvases[idx]
      if (!cloneCanvas) return
      try {
        const img = document.createElement('img')
        img.src = origCanvas.toDataURL('image/png')
        img.className = cloneCanvas.className
        img.style.cssText = cloneCanvas.style.cssText
        if (!img.style.width && origCanvas.offsetWidth) img.style.width = `${origCanvas.offsetWidth}px`
        if (!img.style.height && origCanvas.offsetHeight) img.style.height = `${origCanvas.offsetHeight}px`
        cloneCanvas.replaceWith(img)
      } catch {}
    })

    // Inline url(...) inside inline styles
    const styledEls = [clone, ...clone.querySelectorAll('[style*="url("]')]
    await Promise.all(
      styledEls.map(async (el) => {
        const styleAttr = el.getAttribute('style')
        if (!styleAttr || !styleAttr.includes('url(')) return
        const inlined = await inlineCssUrls(styleAttr, document.baseURI)
        el.setAttribute('style', inlined)
      }),
    )

    const cssText = await collectSlideExportCss(exportW, exportH)
    const xhtmlNs = 'http://www.w3.org/1999/xhtml'
    const htmlEl = document.createElementNS(xhtmlNs, 'html')
    htmlEl.setAttribute('data-theme', document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
    htmlEl.setAttribute('class', 'js')
    const bodyEl = document.createElementNS(xhtmlNs, 'body')
    const deckEl = document.createElementNS(xhtmlNs, 'div')
    deckEl.setAttribute('class', 'deck')
    deckEl.appendChild(clone)
    bodyEl.appendChild(deckEl)
    htmlEl.appendChild(bodyEl)

    const xhtml = new XMLSerializer().serializeToString(htmlEl)
    const safeCss = cssText.replace(/\]\]>/g, ']]]]><![CDATA[>')
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${exportW}" height="${exportH}" viewBox="0 0 ${exportW} ${exportH}">` +
      `<style><![CDATA[${safeCss}]]></style>` +
      `<foreignObject x="0" y="0" width="${exportW}" height="${exportH}">${xhtml}</foreignObject>` +
      `</svg>`

    const svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    const img = await loadImageEl(svgUrl)

    const canvas = document.createElement('canvas')
    canvas.width = Math.round(exportW * scale)
    canvas.height = Math.round(exportH * scale)
    const ctx = canvas.getContext('2d')
    ctx.scale(scale, scale)
    ctx.fillStyle = resolveCssColor('--paper')
    ctx.fillRect(0, 0, exportW, exportH)
    ctx.drawImage(img, 0, 0, exportW, exportH)

    // WebKit/Safari double-rAF settle for embedded data-URI fonts and images inside <foreignObject>
    const isWebKit = /^((?!chrome|android).)*safari/i.test(navigator.userAgent)
    if (isWebKit) {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      ctx.fillStyle = resolveCssColor('--paper')
      ctx.fillRect(0, 0, exportW, exportH)
      ctx.drawImage(img, 0, 0, exportW, exportH)
    }

    // Composite any persistent ink / highlighter strokes drawn on this slide
    const sid = currentSlideId()
    const slideStrokes = persistentStrokes.filter((s) => s.slide === sid && s.step <= step)
    if (slideStrokes.length) {
      const isDark = document.documentElement.dataset.theme === 'dark'
      ctx.save()
      ctx.globalCompositeOperation = isDark ? 'screen' : 'multiply'
      for (const s of slideStrokes) {
        if ((s.baseTool || s.tool) === 'highlighter') drawStrokeOn(ctx, s, exportW, exportH, 1)
      }
      ctx.restore()
      for (const s of slideStrokes) {
        if ((s.baseTool || s.tool) !== 'highlighter') drawStrokeOn(ctx, s, exportW, exportH, 1)
      }
    }

    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Canvas toBlob returned null'))
      }, 'image/png')
    })
  }

  async function copyCurrentSlidePng() {
    if (copyingSlidePng) return null
    copyingSlidePng = true
    if (prCopyPng) prCopyPng.setAttribute('aria-busy', 'true')
    if (ovCopyPng) ovCopyPng.setAttribute('aria-busy', 'true')

    let renderError = null
    const blobPromise = renderCurrentSlidePng(2).catch((err) => {
      renderError = err
      throw err
    })

    try {
      const canWriteImage = Boolean(
        navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined',
      )
      if (canWriteImage) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })])
          const blob = await blobPromise
          showToast('Copied slide 2x PNG')
          return blob
        } catch {
          if (renderError) throw renderError
          const blob = await blobPromise
          try {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
            showToast('Copied slide 2x PNG')
            return blob
          } catch {
            const filename = slidePngFilename()
            downloadBlob(blob, filename)
            showToast(`Downloaded ${filename}`)
            return blob
          }
        }
      }
      const blob = await blobPromise
      const filename = slidePngFilename()
      downloadBlob(blob, filename)
      showToast(`Downloaded ${filename}`)
      return blob
    } catch (err) {
      console.error('Cue: failed to copy slide PNG', err)
      showToast('Could not copy slide PNG')
      return null
    } finally {
      copyingSlidePng = false
      if (prCopyPng) prCopyPng.removeAttribute('aria-busy')
      if (ovCopyPng) ovCopyPng.removeAttribute('aria-busy')
    }
  }

  // Numeric Q&A slide jump (when tool.kind === 'off' and overview is closed)
  let slideNumberBuffer = ''
  let slideNumberTimer = null
  const SLIDE_NUM_DELAY = 700

  function clearSlideNumberBuffer() {
    slideNumberBuffer = ''
    clearTimeout(slideNumberTimer)
    slideNumberTimer = null
  }

  function commitSlideNumberBuffer() {
    if (!slideNumberBuffer) return
    const num = parseInt(slideNumberBuffer, 10)
    clearSlideNumberBuffer()
    if (num >= 1 && num <= slides.length) {
      if (overview.open) setOverview(false)
      go(num - 1, { atEnd: true, cause: 'jump' })
      hideToast()
    } else {
      showToast(`No slide ${num}`, { duration: 1300 })
    }
  }

  function appendSlideNumberDigit(digit) {
    slideNumberBuffer += digit
    clearTimeout(slideNumberTimer)
    const maxDigits = Math.max(2, String(slides.length).length)
    if (slideNumberBuffer.length >= maxDigits) {
      commitSlideNumberBuffer()
      return
    }
    showToast(`Jump to slide ${slideNumberBuffer}...`, { duration: SLIDE_NUM_DELAY + 250 })
    slideNumberTimer = setTimeout(commitSlideNumberBuffer, SLIDE_NUM_DELAY)
  }

  function removeSlideNumberDigit() {
    slideNumberBuffer = slideNumberBuffer.slice(0, -1)
    clearTimeout(slideNumberTimer)
    if (slideNumberBuffer) {
      showToast(`Jump to slide ${slideNumberBuffer}...`, { duration: SLIDE_NUM_DELAY + 250 })
      slideNumberTimer = setTimeout(commitSlideNumberBuffer, SLIDE_NUM_DELAY)
    } else {
      hideToast()
    }
  }

  // Update optional Chapter Bar & auto-highlighting .toc-list agendas
  function syncChaptersUI() {
    const cur = slides[index]
    const curChIdx = slideChapterIdx[index]
    const curChName = curChIdx >= 0 ? chapters[curChIdx].title : null

    if (chapterBar && chapterBarItems.length) {
      const hideBar =
        'hideProgress' in cur.dataset ||
        cur.dataset.chapter === 'none' ||
        cur.classList.contains('is-embed') ||
        cur.classList.contains('is-video')
      chapterBar.hidden = hideBar
      chapterBarItems.forEach(({ btn, ch }) => {
        let pct = 0
        if (index > ch.end) pct = 100
        else if (index >= ch.start && index <= ch.end) {
          const span = ch.end - ch.start + 1
          pct = Math.round(((index - ch.start + 1) / span) * 100)
        }
        btn.style.setProperty('--ch-progress', `${pct}%`)
        btn.classList.toggle('is-done', index > ch.end)
        btn.classList.toggle('is-current', index >= ch.start && index <= ch.end)
      })
    }

    // Auto-highlight .toc-list on the active slide
    cur.querySelectorAll('.toc-list').forEach((list) => {
      const lis = Array.from(list.querySelectorAll(':scope > li'))
      let matched = false
      lis.forEach((li) => {
        const key = (li.dataset.chapter || li.textContent || '').trim().toLowerCase()
        const isMatch = Boolean(curChName && key === curChName.trim().toLowerCase())
        li.classList.toggle('is-current', isMatch)
        if (isMatch) matched = true
      })
      list.classList.toggle('has-current', matched)
    })
  }

  // Bind clickable .toc-list chapter jumps
  deck.querySelectorAll('.toc-list li[data-chapter]').forEach((li) => {
    li.addEventListener('click', (e) => {
      e.stopPropagation()
      const targetName = (li.dataset.chapter || '').trim().toLowerCase()
      const ch = chapters.find((c) => c.title.trim().toLowerCase() === targetName)
      if (ch) go(ch.start, { cause: 'enter' })
    })
  })

  let renderedSlideIdx = -1
  function render(cause) {
    const slideChanged = renderedSlideIdx !== index
    renderedSlideIdx = index
    if (slideChanged) {
      if (zoomed) closeImageZoom(true, false)
      clearFadingGroups()
      if (spotState.snap) {
        spotState.snap = null
        renderSpotlight()
      }
      if (activeCiteTargetEl && !slides[index].contains(activeCiteTargetEl)) {
        activeCiteTargetEl.classList.remove('is-cite-target')
        activeCiteTargetEl = null
      }
    } else if (spotState.snap) {
      spotState.snap = null
      renderSpotlight()
    }

    slides.forEach((s, i) => {
      s.classList.toggle('is-active', i === index)
      s.setAttribute('aria-hidden', i === index ? 'false' : 'true')
    })
    const cur = slides[index]
    steps[index].forEach((els, k) => {
      els.forEach((el) => {
        el.classList.toggle('is-pending', k >= step)
        el.classList.toggle('is-live', cause === 'step' && k === step - 1)
      })
    })
    if (cause === 'enter' && !still && !reducedMotion.matches) {
      cur.classList.add('is-settled')
      void cur.offsetWidth
      cur.classList.remove('is-settled')
    } else {
      cur.classList.add('is-settled')
    }

    // Progress hairline: fills to 100% on the last main slide and stays full through appendix slides
    const pastMain = index >= mainSlides - 1
    const clampedIdx = Math.min(index, mainSlides - 1)
    const pct = mainSlides > 1 ? Math.min(100, Math.round((clampedIdx / (mainSlides - 1)) * 100)) : 100
    progressTrack.dataset.progress = String(pct)
    progressTrack.classList.toggle('is-full', pastMain)
    segs.forEach((seg, i) => {
      seg.classList.toggle('is-done', i < clampedIdx || (pastMain && i < mainSlides - 1))
      seg.classList.toggle('is-current', i === clampedIdx)
    })

    items.forEach((btn, i) => {
      btn.classList.toggle('is-current', i === index)
      if (i === index) btn.setAttribute('aria-current', 'true')
      else btn.removeAttribute('aria-current')
    })

    progressTrack.hidden = 'hideProgress' in cur.dataset
    ovPos.textContent = formatSlidePos(index, { dot: true })
    ovTitle.textContent = cur.dataset.title || ''
    notesText.textContent = cur.dataset.notes || ''
    if (smPos) smPos.textContent = formatSlidePos(index)

    const hasEmbed = Boolean(embeds[index])
    if (smEmbedSep) smEmbedSep.hidden = !hasEmbed
    if (smReload) smReload.hidden = !hasEmbed
    if (smOpenUrl) smOpenUrl.hidden = !hasEmbed
    if (smEmbedDiv) smEmbedDiv.hidden = !hasEmbed
    if (smMenuReload) smMenuReload.hidden = !hasEmbed
    if (smMenuOpen) smMenuOpen.hidden = !hasEmbed

    const hash = `#${index + 1}`
    if (location.hash !== hash) history.replaceState(null, '', hash)

    syncVideos()
    syncEmbeds()
    syncChaptersUI()
    updatePresenter()
    syncToolUI()
    requestInkDraw()
    requestAnimationFrame(() => fitDisplayMath(cur))

    const stateMsg = {
      type: 'state',
      index,
      step,
      cause,
      isEmbed: hasEmbed,
      embedUrl: hasEmbed ? getEmbedUrl(index) : '',
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      curtain: curtainOn,
    }
    if (!isPresenter) {
      const g = getAudienceGeom()
      stateMsg.w = g.w
      stateMsg.h = g.h
    }
    postSync(stateMsg)
  }

  function go(nextIndex, { atEnd = false, cause = 'jump' } = {}) {
    clearSlideNumberBuffer()
    const prevIdx = index
    index = Math.max(0, Math.min(slides.length - 1, nextIndex))
    step = atEnd || still ? steps[index].length : 0
    if (index > prevIdx) startTimerIfIdle()
    render(cause)
  }

  function next() {
    clearSlideNumberBuffer()
    startTimerIfIdle()
    if (!still && step < steps[index].length) {
      step += 1
      render('step')
    } else if (index < slides.length - 1) {
      go(index + 1, { cause: 'enter' })
    }
  }

  function prev() {
    clearSlideNumberBuffer()
    if (!still && step > 0) {
      step -= 1
      render('unstep')
    } else if (index > 0) {
      go(index - 1, { atEnd: true })
    }
  }

  function nextSlide() {
    if (index < slides.length - 1) go(index + 1, { atEnd: true, cause: 'jump' })
  }

  function prevSlide() {
    if (index > 0) go(index - 1, { atEnd: true, cause: 'jump' })
  }

  function replay() {
    clearSlideNumberBuffer()
    step = still ? steps[index].length : 0
    render('enter')
  }

  function hashIndex() {
    const n = parseInt(location.hash.replace('#', ''), 10)
    return Number.isFinite(n) && n >= 1 && n <= slides.length ? n - 1 : -1
  }

  // Clickable citation handler (#ref-...)
  function jumpToCitationTarget(href) {
    if (!href || !href.startsWith('#')) return false
    const target = document.getElementById(href.slice(1))
    if (!target) return false
    const targetSlide = target.closest('.slide')
    if (!targetSlide) return false
    const targetIdx = slides.indexOf(targetSlide)
    if (targetIdx < 0) return false
    const fromIdx = index
    citeReturnIndex = fromIdx
    go(targetIdx, { atEnd: true, cause: 'jump' })
    if (activeCiteTargetEl) activeCiteTargetEl.classList.remove('is-cite-target')
    target.classList.add('is-cite-target')
    activeCiteTargetEl = target
    showToast(`Reference on slide ${targetIdx + 1}`, {
      duration: 4500,
      actionLabel: `Return to slide ${fromIdx + 1} (Alt+←)`,
      onAction: () => {
        if (citeReturnIndex >= 0) {
          const back = citeReturnIndex
          citeReturnIndex = -1
          go(back, { atEnd: true, cause: 'jump' })
        }
      },
    })
    return true
  }

  ovPresenter.addEventListener('click', () => {
    setOverview(false)
    openCompanionWindow(true)
  })
  ovNotes.addEventListener('click', () => setNotes(notesDrawer.hidden))
  ovTheme.addEventListener('click', toggleTheme)
  ovFull.addEventListener('click', toggleFullscreen)
  ovClose.addEventListener('click', () => setOverview(false))
  if (ovCopyPng) ovCopyPng.addEventListener('click', () => copyCurrentSlidePng())
  fsTrigger.addEventListener('click', toggleFullscreen)

  if (drawDock) {
    drawDock.addEventListener('pointerdown', (e) => e.stopPropagation())
    drawDock.addEventListener('click', (e) => e.stopPropagation())
    ddToolBtns.forEach((btn) => {
      btn.addEventListener('click', () => toggleTool(btn.dataset.ddTool))
    })
    ddSwatches.forEach((btn) => {
      btn.addEventListener('click', () => {
        setColorSlot(Number(btn.dataset.ddColor))
        if (!isInkTool()) setTool({ kind: 'pen' })
      })
    })
    if (ddUndo) ddUndo.addEventListener('click', undoStroke)
    if (ddClear) ddClear.addEventListener('click', clearCurrentSlideInk)
    if (ddClose) ddClose.addEventListener('click', () => setTool({ kind: 'off' }))
  }

  if (embedPill) {
    embedPill.addEventListener('pointerdown', (e) => e.stopPropagation())
    embedPill.addEventListener('click', (e) => e.stopPropagation())
    if (epStatus) {
      epStatus.addEventListener('click', () => {
        if (tool.kind !== 'off') {
          setTool({ kind: 'off' })
        } else {
          focusDeckFromEmbed({ toast: true })
        }
      })
    }
    if (epPrev) {
      epPrev.addEventListener('click', () => {
        focusDeckFromEmbed()
        prev()
      })
    }
    if (epNext) {
      epNext.addEventListener('click', () => {
        focusDeckFromEmbed()
        next()
      })
    }
    if (epReset) {
      epReset.addEventListener('click', () => {
        reloadCurrentEmbed()
        focusDeckFromEmbed()
        showSoloToast('Reset embedded page')
      })
    }
    if (epDraw) {
      epDraw.addEventListener('click', () => {
        focusDeckFromEmbed()
        toggleTool(tool.kind !== 'off' ? tool.kind : 'pen')
      })
    }
    if (epOpen) {
      epOpen.addEventListener('click', () => openCurrentEmbed())
    }
  }

  if (smDraw) {
    smDraw.addEventListener('click', (e) => {
      e.stopPropagation()
      setStageMenu(false)
      toggleTool('pen')
    })
  }

  if (smToggle) {
    smToggle.addEventListener('click', (e) => {
      e.stopPropagation()
      setStageMenu(stageMenuPanel.hidden)
    })
    smPrev.addEventListener('click', (e) => {
      e.stopPropagation()
      window.focus()
      prev()
    })
    smNext.addEventListener('click', (e) => {
      e.stopPropagation()
      window.focus()
      next()
    })
    smReload.addEventListener('click', (e) => {
      e.stopPropagation()
      reloadCurrentEmbed()
    })
    smOpenUrl.addEventListener('click', (e) => {
      e.stopPropagation()
      openCurrentEmbed()
    })
    smOverview.addEventListener('click', () => {
      setStageMenu(false)
      setOverview(true)
    })
    smPresenter.addEventListener('click', () => {
      setStageMenu(false)
      openCompanionWindow(true)
    })
    smNotes.addEventListener('click', () => {
      setStageMenu(false)
      setNotes(notesDrawer.hidden)
    })
    smTheme.addEventListener('click', () => toggleTheme())
    smReplay.addEventListener('click', () => {
      setStageMenu(false)
      replay()
    })
    if (smCopyPng) {
      smCopyPng.addEventListener('click', () => {
        setStageMenu(false)
        copyCurrentSlidePng()
      })
    }
    smFull.addEventListener('click', () => {
      setStageMenu(false)
      toggleFullscreen()
    })
    smMenuReload.addEventListener('click', () => {
      setStageMenu(false)
      reloadCurrentEmbed()
    })
    smMenuOpen.addEventListener('click', () => {
      setStageMenu(false)
      openCurrentEmbed()
    })
    document.addEventListener('click', (e) => {
      if (!stageMenuPanel.hidden && !stageMenuZone.contains(e.target)) setStageMenu(false)
    })
  }

  // Native Cue bridge for floating HUD, menu bar, live-drive MCP, and Cmd+[ / Cmd+] iframe escape
  function dispatchStageCommand(cmd, opts = {}) {
    const wasIframeFocused = embedFocused || Boolean(document.activeElement && document.activeElement.tagName === 'IFRAME')
    embedFocused = false
    window.focus()
    if (document.activeElement && document.activeElement.tagName === 'IFRAME') {
      document.activeElement.blur()
    }
    deck.focus({ preventScroll: true })
    syncEmbedPill()
    switch (cmd) {
      case 'focusDeck':
        if (opts.toast && wasIframeFocused) showSoloToast('Cue controls active')
        break
      case 'escapeEmbed':
        if (stageMenuPanel && !stageMenuPanel.hidden) {
          setStageMenu(false)
        } else if (!notesDrawer.hidden) {
          setNotes(false)
        } else if (overview.open) {
          setOverview(false)
        } else if (curtainOn || tool.kind !== 'off' || fadingGroups.length) {
          if (curtainOn) setCurtain(false)
          if (tool.kind !== 'off') setTool({ kind: 'off' })
          if (fadingGroups.length) {
            clearFadingGroups()
            postSync({ type: 'ink-remove', ids: [], clearFading: true })
          }
        } else if (wasIframeFocused) {
          showSoloToast('Cue controls active')
        }
        break
      case 'goto': {
        let targetIdx = -1
        if (typeof opts.slide === 'number' && Number.isFinite(opts.slide)) {
          targetIdx = Math.max(0, Math.min(slides.length - 1, Math.trunc(opts.slide) - 1))
        } else if (typeof opts.slide === 'string' && opts.slide.trim()) {
          const raw = opts.slide.trim()
          const byId = slideIds.indexOf(raw)
          if (byId >= 0) {
            targetIdx = byId
          } else {
            const parsed = parseInt(raw, 10)
            if (Number.isFinite(parsed)) {
              targetIdx = Math.max(0, Math.min(slides.length - 1, parsed - 1))
            }
          }
        }
        if (targetIdx >= 0) {
          if (Number.isInteger(opts.step)) {
            index = targetIdx
            step = Math.max(0, Math.min(steps[index].length, opts.step))
            render('jump')
          } else {
            go(targetIdx, { atEnd: true })
          }
        }
        break
      }
      case 'next': next(); break
      case 'prev': prev(); break
      case 'nextSlide': nextSlide(); break
      case 'prevSlide': prevSlide(); break
      case 'overview': setOverview(!overview.open); break
      case 'notes': setNotes(notesDrawer.hidden); break
      case 'theme':
        if (opts.theme === 'dark' || opts.theme === 'light') setTheme(opts.theme)
        else toggleTheme()
        break
      case 'replay': replay(); break
      case 'reload': location.reload(); break
      case 'reloadEmbed': reloadCurrentEmbed(); break
      case 'openEmbed': openCurrentEmbed(); break
      case 'laser': toggleTool('laser'); break
      case 'pen': toggleTool('pen'); break
      case 'highlighter': toggleTool('highlighter'); break
      case 'arrow': toggleTool('arrow'); break
      case 'rect': toggleTool('rect'); break
      case 'ellipse': toggleTool('ellipse'); break
      case 'eraser': toggleTool('eraser'); break
      case 'spotlight': toggleTool('spotlight'); break
      case 'curtain': setCurtain(!curtainOn); break
      case 'clearInk': clearCurrentSlideInk(); break
      case 'undo': undoStroke(); break
      case 'toolsOff': setTool({ kind: 'off' }); break
      case 'copyPng': copyCurrentSlidePng(); break
      default: break
    }
  }
  const getStageState = () => ({
    slide: index + 1,
    index: index + 1,
    step,
    totalSteps: steps[index]?.length || 0,
    totalSlides: slides.length,
    total: slides.length,
    mainTotal: mainSlides,
    slideId: slideIds[index] || '',
    isAppendix: isAppendixSlide(index),
    title: slides[index]?.dataset.title || slides[index]?.dataset.part || '',
    theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
    notesOpen: !notesDrawer.hidden,
    overviewOpen: overview.open,
    isEmbed: Boolean(embeds[index]),
    embedUrl: getEmbedUrl(index),
    tool: tool.kind,
    colorSlot,
    curtain: curtainOn,
    zoomed: Boolean(zoomed),
  })
  window.__cueCommand = dispatchStageCommand
  window.__cueState = getStageState
  window.__cueSupportsAnnotations = true
  window.__cueRenderSlidePng = (scale = 2) => renderCurrentSlidePng(scale)
  // Backward-compatible aliases for pre-rename DeckStage integrations
  window.__deckstageCommand = dispatchStageCommand
  window.__deckstageNav = dispatchStageCommand
  window.__deckstageRenderSlidePng = (scale = 2) => renderCurrentSlidePng(scale)
  window.__deckstageState = getStageState

  function onFullscreenChange() {
    const label = isFullscreen() ? 'Exit fullscreen' : 'Fullscreen'
    ovFullWord.textContent = label
    if (smFullWord) smFullWord.textContent = label
    if (overview.open) {
      const focused = document.activeElement
      overview.close()
      overview.showModal()
      if (overview.contains(focused)) focused.focus()
      layoutOverview()
    }
  }
  document.addEventListener('fullscreenchange', onFullscreenChange)
  document.addEventListener('webkitfullscreenchange', onFullscreenChange)

  new ResizeObserver(layoutOverview).observe(ovGrid)
  window.addEventListener('resize', layoutOverview)

  function handleDeckKeydown(e) {
    if (isTextInputTarget(e.target)) return

    // Return from citation jump (Alt+ArrowLeft)
    if (e.altKey && !e.metaKey && !e.ctrlKey && e.key === 'ArrowLeft' && citeReturnIndex >= 0) {
      e.preventDefault()
      const back = citeReturnIndex
      citeReturnIndex = -1
      hideToast()
      go(back, { atEnd: true, cause: 'jump' })
      return
    }

    // Cmd+Z / Ctrl+Z undo MUST run before modifier guard
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
      if (!overview.open) {
        e.preventDefault()
        undoStroke()
      }
      return
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return

    // Any key dismisses zoomed figure
    if (zoomed) {
      e.preventDefault()
      closeImageZoom(false, true)
      return
    }

    const k = e.key

    // Shift+C: Copy current slide as 2x PNG
    if (e.shiftKey && (k === 'C' || k === 'c')) {
      e.preventDefault()
      copyCurrentSlidePng()
      return
    }

    // Numeric Q&A slide jump when tool.kind === 'off' and overview is closed
    if (!overview.open && tool.kind === 'off') {
      if (/^\d$/.test(k)) {
        e.preventDefault()
        appendSlideNumberDigit(k)
        return
      }
      if (slideNumberBuffer) {
        if (k === 'Enter') {
          e.preventDefault()
          commitSlideNumberBuffer()
          return
        }
        if (k === 'Backspace') {
          e.preventDefault()
          removeSlideNumberDigit()
          return
        }
        if (k === 'Escape') {
          e.preventDefault()
          clearSlideNumberBuffer()
          hideToast()
          return
        }
        clearSlideNumberBuffer()
      }
    }

    if (k === 'o' || k === 'O' || (!e.shiftKey && tool.kind === 'off' && k === 'c')) {
      e.preventDefault()
      setOverview(!overview.open)
      return
    }
    if (k === 's' || k === 'S') {
      e.preventDefault()
      setNotes(notesDrawer.hidden)
      return
    }
    if (k === 't' || k === 'T') {
      e.preventDefault()
      toggleTheme()
      return
    }
    if (k === 'w' || k === 'W' || (k === 'P' && e.shiftKey)) {
      e.preventDefault()
      if (isPresenter && isNativeStage) {
        try {
          window.webkit?.messageHandlers?.deckSync?.postMessage({ type: 'focusAudience', sender: tabId, seq: ++txSeq, ts: Date.now() })
        } catch {}
        return
      }
      openCompanionWindow(!isPresenter)
      return
    }
    if (k === 'f' || k === 'F') {
      if (isNativeStage || isPresenter) return
      e.preventDefault()
      toggleFullscreen()
      return
    }
    if (overview.open) {
      if (k === 'Escape') {
        e.preventDefault()
        setOverview(false)
      } else {
        moveOverviewFocus(e)
      }
      return
    }
    if (k === 'm' || k === 'M') {
      if (videos[index]) {
        e.preventDefault()
        videoKey(k)
        return
      }
      if (isNativeStage || isPresenter) return
      e.preventDefault()
      setStageMenu(stageMenuPanel.hidden)
      return
    }
    if (k === 'Escape') {
      e.preventDefault()
      if (stageMenuPanel && !stageMenuPanel.hidden) {
        setStageMenu(false)
        return
      }
      if (!notesDrawer.hidden) {
        setNotes(false)
        return
      }
      if (curtainOn) setCurtain(false)
      if (tool.kind !== 'off') setTool({ kind: 'off' })
      if (fadingGroups.length) {
        clearFadingGroups()
        postSync({ type: 'ink-remove', ids: [], clearFading: true })
      }
      return
    }
    // Black curtain (b or Logitech clicker '.')
    if (k === 'b' || k === 'B' || k === '.') {
      e.preventDefault()
      setCurtain(!curtainOn)
      return
    }
    // Annotation & pointer tools
    if (k === 'l' || k === 'L') {
      e.preventDefault()
      toggleTool('laser')
      return
    }
    if (k === 'd' || k === 'D') {
      e.preventDefault()
      toggleTool('pen')
      return
    }
    if (k === 'h' || k === 'H') {
      e.preventDefault()
      toggleTool('highlighter')
      return
    }
    if (k === 'e' || k === 'E') {
      e.preventDefault()
      toggleTool('eraser')
      return
    }
    if (k === 'a' || k === 'A') {
      e.preventDefault()
      toggleTool('arrow')
      return
    }
    if (tool.kind !== 'off' && (k === 'r' || k === 'R')) {
      e.preventDefault()
      toggleTool('rect')
      return
    }
    if (tool.kind !== 'off' && !e.shiftKey && (k === 'c' || k === 'C')) {
      e.preventDefault()
      toggleTool('ellipse')
      return
    }
    if (k === 'i' || k === 'I') {
      e.preventDefault()
      toggleTool('spotlight')
      return
    }
    if (k === 'x' || k === 'X') {
      e.preventDefault()
      clearCurrentSlideInk()
      return
    }
    // Ink palette 1-4 active when laser / pen / highlighter is on
    if (isInkTool() && (k === '1' || k === '2' || k === '3' || k === '4')) {
      e.preventDefault()
      setColorSlot(Number(k))
      return
    }
    if (tool.kind === 'spotlight' && (k === '[' || k === ']')) {
      e.preventDefault()
      adjustSpotlightRadius(k === ']' ? 0.02 : -0.02)
      return
    }
    if (videoKey(k)) {
      e.preventDefault()
      return
    }
    if (k === 'ArrowRight' || k === 'PageDown' || k === ' ') {
      e.preventDefault()
      if (e.shiftKey && k === 'ArrowRight') {
        if (index < slides.length - 1) go(index + 1, { cause: 'enter' })
      } else {
        next()
      }
    } else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace') {
      e.preventDefault()
      if (e.shiftKey && k === 'ArrowLeft') {
        if (index > 0) go(index - 1, { atEnd: true })
      } else {
        prev()
      }
    } else if (k === 'ArrowDown') {
      e.preventDefault()
      nextSlide()
    } else if (k === 'ArrowUp') {
      e.preventDefault()
      prevSlide()
    } else if (k === 'Home') {
      e.preventDefault()
      go(0)
    } else if (k === 'End') {
      e.preventDefault()
      go(slides.length - 1, { atEnd: true })
    } else if (k === 'r' || k === 'R') {
      e.preventDefault()
      replay()
    }
  }

  document.addEventListener('keydown', handleDeckKeydown)

  let clickDownX = 0
  let clickDownY = 0
  deck.addEventListener('mousedown', (e) => {
    clickDownX = e.clientX
    clickDownY = e.clientY
    if (embedFocused && !e.target.closest('iframe')) {
      focusDeckFromEmbed({ toast: true })
    }
  })

  deck.addEventListener('click', (e) => {
    if (slideNumberBuffer) {
      clearSlideNumberBuffer()
      hideToast()
    }
    if (zoomed) {
      closeImageZoom(false, true)
      return
    }
    // Clickable citation link (#ref-...)
    const citeLink = e.target.closest('a.cite-link')
    if (citeLink) {
      const href = citeLink.getAttribute('href')
      if (href && href.startsWith('#') && jumpToCitationTarget(href)) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
    }

    if (overview.open || isPresenter || curtainOn || tool.kind !== 'off') return
    if (performance.now() - lastDrawAt < 350) return
    if (e.target.closest('a, button, video, iframe, input, select, textarea, summary, [contenteditable], .stage-menu-zone, .slide.is-embed, .chapter-bar, .toc-list li[data-chapter]')) return
    if (Math.hypot(e.clientX - clickDownX, e.clientY - clickDownY) > 8) return
    if (e.detail > 1) return
    if (String(window.getSelection?.() || '')) return

    // Click-to-zoom dense research figures
    const hit = findZoomableImageAtPoint(e.clientX, e.clientY)
    if (hit) {
      openImageZoom(hit.img, hit.imgIndex, true)
      return
    }

    if (e.clientX < window.innerWidth * 0.2) prev()
    else next()
  })

  let touchX = null
  document.addEventListener(
    'touchstart',
    (e) => {
      touchX = !overview.open && !isPresenter && !curtainOn && !zoomed && tool.kind === 'off' && e.touches.length === 1 ? e.touches[0].clientX : null
    },
    { passive: true },
  )
  document.addEventListener(
    'touchend',
    (e) => {
      if (touchX === null || e.changedTouches.length !== 1) return
      const dx = e.changedTouches[0].clientX - touchX
      touchX = null
      if (Math.abs(dx) > 55) dx < 0 ? next() : prev()
    },
    { passive: true },
  )

  window.addEventListener('hashchange', () => {
    const i = hashIndex()
    if (i >= 0 && i !== index) go(i, { atEnd: true })
  })

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => fitDisplayMath(slides[index])).catch(() => {})
  }

  // Initial theme & slide restore without clobbering an already-open peer window
  applyingRemote = true
  try {
    if (localStorage.getItem(THEME_KEY) === 'dark') setTheme('dark')
  } catch {}
  const start = hashIndex()
  if (start >= 0) go(start, { atEnd: true })
  else go(0, { cause: 'enter' })
  applyingRemote = false
  syncToolUI()
  resizeInkCanvases()

  if (isPresenter) {
    postSync({ type: 'hello', role: 'presenter' })
  } else {
    const g = getAudienceGeom()
    lastSentGeomW = g.w
    lastSentGeomH = g.h
    postSync({ type: 'hello', role: 'audience', w: g.w, h: g.h, index, step })
  }
})()
