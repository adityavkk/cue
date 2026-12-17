/* DeckStage Longhand Web Deck Runtime
   Zero-dependency engine: causal click steps, visual miniature Overview (o), synced Presenter Console (w / ?presenter=1),
   multi-video autoplay/poster management, BroadcastChannel + localStorage + native WKWebView (deckSync) bridge. */

;(() => {
  document.documentElement.classList.add('js')
  const deck = document.getElementById('deck')
  if (!deck) return
  const slides = Array.from(deck.querySelectorAll(':scope > .slide'))
  if (!slides.length) return

  // Auto-mount chrome UI if the HTML document only declared <main id="deck">
  function ensureEl(id, html, parent = document.body, position = 'beforeend') {
    let el = document.getElementById(id)
    if (!el) {
      parent.insertAdjacentHTML(position, html)
      el = document.getElementById(id)
    }
    return el
  }

  const progressTrack = ensureEl(
    'progressTrack',
    '<div class="progress-track" id="progressTrack" aria-hidden="true"></div>',
    document.body,
    'afterbegin',
  )
  const notesDrawer = ensureEl(
    'notesDrawer',
    '<aside class="notes-drawer" id="notesDrawer" aria-label="Presenter notes" hidden><strong>Speaker notes.</strong> <span id="notesText"></span></aside>',
  )
  const presenterShell = ensureEl(
    'presenterShell',
    `<section class="pr-shell" id="presenterShell" aria-label="Presenter console" hidden>
      <header class="pr-bar">
        <p class="pr-pos"><strong id="prPos">Slide 1 of ${slides.length}</strong> <span id="prStep"></span> <span id="prTitle"></span></p>
        <div class="pr-timer-group">
          <span class="pr-clock" id="prClock">00:00</span>
          <button type="button" class="word-btn" id="prTimerToggle">Start</button>
          <button type="button" class="word-btn" id="prTimerReset">Reset</button>
          <span class="pr-sync" id="prSync">Waiting for audience window</span>
        </div>
        <div class="pr-actions">
          <button type="button" class="word-btn" id="prPrev">Prev</button>
          <button type="button" class="word-btn" id="prNext">Next</button>
          <button type="button" class="word-btn" id="prReplay">Replay<kbd>r</kbd></button>
          <button type="button" class="word-btn" id="prTheme"><span id="prThemeWord">Dark</span><kbd>t</kbd></button>
          <button type="button" class="word-btn" id="prOpenAudience">Audience</button>
        </div>
      </header>
      <div class="pr-stage">
        <div class="pr-pane">
          <div class="pr-pane-head"><strong>Current slide</strong><span id="prCurMeta"></span></div>
          <div class="pr-viewport is-current" id="prCurViewport"></div>
        </div>
        <div class="pr-pane">
          <div class="pr-pane-head"><strong>Next slide</strong><span id="prNextMeta"></span></div>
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
  const overview = ensureEl(
    'overview',
    `<dialog class="overview" id="overview" aria-label="Slide overview">
      <div class="ov-inner">
        <header class="ov-bar">
          <p class="ov-where">
            <span class="ov-pos" id="ovPos">Slide 1 of ${slides.length}.</span> <span id="ovTitle"></span>
            <span class="ov-keys">Arrow keys choose a slide and Enter opens it. <kbd>r</kbd> replays a slide. <kbd>w</kbd> opens presenter view. <kbd>o</kbd> or <kbd>Escape</kbd> closes.</span>
          </p>
          <div class="ov-actions">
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
  const prPos = document.getElementById('prPos')
  const prStep = document.getElementById('prStep')
  const prTitle = document.getElementById('prTitle')
  const prClock = document.getElementById('prClock')
  const prTimerToggle = document.getElementById('prTimerToggle')
  const prTimerReset = document.getElementById('prTimerReset')
  const prSync = document.getElementById('prSync')
  const prPrev = document.getElementById('prPrev')
  const prNext = document.getElementById('prNext')
  const prReplay = document.getElementById('prReplay')
  const prTheme = document.getElementById('prTheme')
  const prThemeWord = document.getElementById('prThemeWord')
  const prOpenAudience = document.getElementById('prOpenAudience')
  const prCurViewport = document.getElementById('prCurViewport')
  const prNextViewport = document.getElementById('prNextViewport')
  const prCurMeta = document.getElementById('prCurMeta')
  const prNextMeta = document.getElementById('prNextMeta')
  const prNotes = document.getElementById('prNotes')

  // Fit overview column count cleanly to slide count
  const defaultCols = slides.length <= 6 ? 3 : slides.length <= 16 ? 4 : slides.length <= 20 ? 5 : slides.length <= 24 ? 6 : 7
  overview.style.setProperty('--ov-cols', String(defaultCols))

  const params = new URLSearchParams(location.search)
  const still = params.has('still')
  const isPresenter = params.has('presenter') || Boolean(window.__DECKSTAGE_PRESENTER__)
  const isNativeStage = params.get('stage') === 'native' || Boolean(window.__DECKSTAGE__)
  const deckId = deck.dataset.deckId || location.pathname || 'default'

  if (isNativeStage) {
    document.documentElement.classList.add('is-native-stage')
    if (ovFull) ovFull.hidden = true
    if (prOpenAudience) prOpenAudience.hidden = true
  }
  if (isPresenter) {
    document.documentElement.classList.add('is-presenter')
    presenterShell.hidden = false
    prCurViewport.appendChild(deck)
    document.title = 'Presenter: ' + document.title
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

  // Cross-window sync (BroadcastChannel + localStorage + native WKWebView deckSync bridge)
  const tabId = Math.random().toString(36).slice(2)
  const SYNC_KEY = `deckstage:sync:${deckId}`
  const THEME_KEY = `deckstage:theme:${deckId}`
  const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`deckstage:${deckId}`) : null
  let applyingRemote = false

  function markSynced() {
    if (prSync) {
      prSync.textContent = 'Synced'
      prSync.classList.add('is-linked')
    }
  }

  function postSync(payload) {
    if (applyingRemote) return
    const msg = { ...payload, sender: tabId, ts: Date.now() }
    try { bc?.postMessage(msg) } catch {}
    try { localStorage.setItem(SYNC_KEY, JSON.stringify(msg)) } catch {}
    try { window.webkit?.messageHandlers?.deckSync?.postMessage(msg) } catch {}
  }

  function handleSyncMessage(msg) {
    if (!msg || msg.sender === tabId) return
    markSynced()
    if (msg.type === 'hello') {
      postSync({
        type: 'state',
        index,
        step,
        cause: 'jump',
        theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      })
      return
    }
    if (msg.type === 'theme' && (msg.theme === 'dark' || msg.theme === 'light')) {
      applyingRemote = true
      setTheme(msg.theme)
      applyingRemote = false
      return
    }
    if (msg.type === 'state' && Number.isInteger(msg.index)) {
      applyingRemote = true
      if (msg.theme === 'dark' || msg.theme === 'light') setTheme(msg.theme)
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
    window.open(url.toString(), asPresenter ? 'deckstage-presenter' : 'deckstage-audience', 'popup=yes,width=1280,height=820')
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
  let videoAt = -1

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

  function videoKey(k) {
    const v = videos[index]
    if (!v) return false
    if (k === 'p' || k === 'P') {
      if (v.paused) playVideo(index)
      else v.pause()
    } else if (k === 'm' || k === 'M') {
      v.muted = !v.muted
      if (soundBtns[index]) soundBtns[index].hidden = false
      soundWord(index)
    } else if (k === 'r' || k === 'R') {
      v.currentTime = 0
      playVideo(index)
    } else {
      return false
    }
    return true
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

  const segs = slides.map(() => {
    const el = document.createElement('span')
    el.className = 'progress-seg'
    progressTrack.appendChild(el)
    return el
  })

  const items = slides.map((s, i) => {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'ov-item'
    btn.setAttribute('aria-label', `Slide ${i + 1}. ${s.dataset.title || s.dataset.part || ''}`)
    const thumb = document.createElement('span')
    thumb.className = 'ov-thumb'
    const label = document.createElement('span')
    label.className = 'ov-label'
    const num = document.createElement('span')
    num.className = 'ov-num'
    num.textContent = String(i + 1)
    label.append(num, s.dataset.part || s.dataset.title || '')
    btn.append(thumb, label)
    btn.addEventListener('click', () => {
      go(i, { atEnd: true })
      setOverview(false)
    })
    li.appendChild(btn)
    ovGrid.appendChild(li)
    return btn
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
    clone.querySelectorAll('.vid-sound, .vid-print-poster').forEach((el) => el.remove())
    return clone
  }

  function cloneSettledSlide(s, suffix) {
    const clone = s.querySelector('video') ? inertClone(s) : s.cloneNode(true)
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
    if (open) {
      overview.showModal()
      layoutOverview()
      buildMiniatures()
      items[index].focus()
      items[index].scrollIntoView({ block: 'nearest' })
    } else {
      overview.close()
    }
    syncVideos()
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
    ovThemeWord.textContent = dark ? 'Light' : 'Dark'
    if (prThemeWord) prThemeWord.textContent = dark ? 'Light' : 'Dark'
    try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light') } catch {}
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

  let prNextRendered = -2
  function layoutPresenter() {
    if (!isPresenter) return
    const curBox = prCurViewport.getBoundingClientRect()
    if (curBox.width > 0 && curBox.height > 0) {
      prCurViewport.style.setProperty('--pr-cur-scale', String(Math.min(curBox.width / 1280, curBox.height / 720)))
    }
    const nextBox = prNextViewport.getBoundingClientRect()
    if (nextBox.width > 0 && nextBox.height > 0) {
      prNextViewport.style.setProperty('--pr-scale', String(Math.min(nextBox.width / 1280, nextBox.height / 720)))
    }
  }

  function updatePresenter() {
    if (!isPresenter) return
    const cur = slides[index]
    const totalSteps = steps[index].length
    prPos.textContent = `Slide ${index + 1} of ${slides.length}`
    prStep.textContent = totalSteps ? `(${step}/${totalSteps})` : ''
    prTitle.textContent = cur.dataset.title || cur.dataset.part || ''
    prCurMeta.textContent = cur.dataset.part || ''
    prNotes.textContent = cur.dataset.notes || 'No speaker notes for this slide.'
    const nextIdx = index + 1
    if (nextIdx !== prNextRendered) {
      prNextRendered = nextIdx
      prNextViewport.innerHTML = ''
      if (nextIdx < slides.length) {
        const nextSlide = slides[nextIdx]
        prNextMeta.textContent = `${nextIdx + 1}. ${nextSlide.dataset.part || nextSlide.dataset.title || ''}`
        const frame = document.createElement('div')
        frame.className = 'pr-frame'
        frame.setAttribute('aria-hidden', 'true')
        frame.inert = true
        frame.appendChild(cloneSettledSlide(nextSlide, 'pr'))
        prNextViewport.appendChild(frame)
      } else {
        prNextMeta.textContent = 'End of deck'
        const end = document.createElement('div')
        end.className = 'pr-end'
        end.textContent = 'End of deck'
        prNextViewport.appendChild(end)
      }
    }
    layoutPresenter()
  }

  let timerRunning = false
  let timerElapsedMs = 0
  let timerStartedAt = 0
  function formatClock(ms) {
    const total = Math.floor(ms / 1000)
    const m = String(Math.floor(total / 60)).padStart(2, '0')
    const s = String(total % 60).padStart(2, '0')
    return `${m}:${s}`
  }
  function tickClock() {
    if (!prClock) return
    const ms = timerRunning ? timerElapsedMs + (Date.now() - timerStartedAt) : timerElapsedMs
    prClock.textContent = formatClock(ms)
  }
  if (isPresenter) {
    setInterval(tickClock, 500)
    prTimerToggle.addEventListener('click', () => {
      if (timerRunning) {
        timerElapsedMs += Date.now() - timerStartedAt
        timerRunning = false
        prTimerToggle.textContent = 'Start'
      } else {
        timerStartedAt = Date.now()
        timerRunning = true
        prTimerToggle.textContent = 'Pause'
      }
      tickClock()
    })
    prTimerReset.addEventListener('click', () => {
      timerRunning = false
      timerElapsedMs = 0
      prTimerToggle.textContent = 'Start'
      tickClock()
    })
    prPrev.addEventListener('click', prev)
    prNext.addEventListener('click', next)
    prReplay.addEventListener('click', replay)
    prTheme.addEventListener('click', toggleTheme)
    prOpenAudience.addEventListener('click', () => openCompanionWindow(false))
    new ResizeObserver(layoutPresenter).observe(presenterShell)
  }

  function render(cause) {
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
    segs.forEach((seg, i) => {
      seg.classList.toggle('is-done', i < index)
      seg.classList.toggle('is-current', i === index)
    })
    items.forEach((btn, i) => {
      btn.classList.toggle('is-current', i === index)
      if (i === index) btn.setAttribute('aria-current', 'true')
      else btn.removeAttribute('aria-current')
    })
    progressTrack.hidden = 'hideProgress' in cur.dataset
    ovPos.textContent = `Slide ${index + 1} of ${slides.length}.`
    ovTitle.textContent = cur.dataset.title || ''
    notesText.textContent = cur.dataset.notes || ''
    const hash = `#${index + 1}`
    if (location.hash !== hash) history.replaceState(null, '', hash)
    syncVideos()
    updatePresenter()
    postSync({
      type: 'state',
      index,
      step,
      cause,
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
    })
  }

  function go(nextIndex, { atEnd = false, cause = 'jump' } = {}) {
    index = Math.max(0, Math.min(slides.length - 1, nextIndex))
    step = atEnd || still ? steps[index].length : 0
    render(cause)
  }

  function next() {
    if (!still && step < steps[index].length) {
      step += 1
      render('step')
    } else if (index < slides.length - 1) {
      go(index + 1, { cause: 'enter' })
    }
  }

  function prev() {
    if (!still && step > 0) {
      step -= 1
      render('unstep')
    } else if (index > 0) {
      go(index - 1, { atEnd: true })
    }
  }

  function replay() {
    step = still ? steps[index].length : 0
    render('enter')
  }

  function hashIndex() {
    const n = parseInt(location.hash.replace('#', ''), 10)
    return Number.isFinite(n) && n >= 1 && n <= slides.length ? n - 1 : -1
  }

  ovPresenter.addEventListener('click', () => {
    setOverview(false)
    openCompanionWindow(true)
  })
  ovNotes.addEventListener('click', () => setNotes(notesDrawer.hidden))
  ovTheme.addEventListener('click', toggleTheme)
  ovFull.addEventListener('click', toggleFullscreen)
  ovClose.addEventListener('click', () => setOverview(false))
  fsTrigger.addEventListener('click', toggleFullscreen)

  function onFullscreenChange() {
    ovFullWord.textContent = isFullscreen() ? 'Exit fullscreen' : 'Fullscreen'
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

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const k = e.key
    if (k === 'o' || k === 'O' || k === 'c' || k === 'C') {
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
    if (k === 'Escape') {
      if (!notesDrawer.hidden) setNotes(false)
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
  })

  deck.addEventListener('click', (e) => {
    if (overview.open || isPresenter) return
    if (e.target.closest('a, button, video, input, select, textarea, summary, [contenteditable]')) return
    if (String(window.getSelection?.() || '')) return
    if (e.clientX < window.innerWidth * 0.2) prev()
    else next()
  })

  let touchX = null
  document.addEventListener(
    'touchstart',
    (e) => {
      touchX = !overview.open && !isPresenter && e.touches.length === 1 ? e.touches[0].clientX : null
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

  try {
    if (localStorage.getItem(THEME_KEY) === 'dark') {
      applyingRemote = true
      setTheme('dark')
      applyingRemote = false
    }
  } catch {}

  applyingRemote = true
  const start = hashIndex()
  if (start >= 0) go(start, { atEnd: true })
  else go(0, { cause: 'enter' })
  applyingRemote = false
  postSync({ type: 'hello' })
})()
