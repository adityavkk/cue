// deck.js: a small slideshow engine. Vanilla, no dependencies.
//
// Contract with figures (see motion.css):
//   .slide.is-active        the current slide
//   .slide.is-settled       show the final frame now (arrived backwards, deep
//                           link past step 0, ?still); entry motion skipped
//   .fragment.is-pending    a click not yet revealed
//   .fragment.is-live       the click just revealed (its step animates)
// Keys: right/space/pagedown next, left/pageup back, home/end, f fullscreen,
// t theme, g grid overview, esc closes overview. Hash #N deep-links slide N
// with every click shown. Without JS the slides stack and every step shows.
(() => {
  const root = document.documentElement;
  root.classList.add("js");
  const deck = document.querySelector(".deck");
  const stage = deck.querySelector(".stage");
  const slides = Array.from(deck.querySelectorAll(".slide"));
  const params = new URLSearchParams(location.search);
  const still = params.has("still");
  if (still) root.setAttribute("data-still", "");
  if (params.get("stage") === "native" || window.__CUE__ || window.__DECKSTAGE__) root.classList.add("is-native-stage");

  const frags = slides.map((s) => Array.from(s.querySelectorAll(".fragment")));
  const embeds = slides.map((s) => s.querySelector("iframe.embed-frame"));
  let index = 0, step = 0;

  // Mount whisper-quiet top-right dock for full-bleed embedded webpage slides
  const dockZone = document.createElement("div");
  dockZone.className = "embed-dock-zone";
  dockZone.innerHTML = `<div class="embed-dock" role="toolbar" aria-label="Embedded slide controls">
    <button type="button" data-embed-act="prev" title="Previous slide (Left)">&larr;</button>
    <button type="button" data-embed-act="next" title="Next slide (Right)">&rarr;</button>
    <span class="sep"></span>
    <button type="button" data-embed-act="reload" title="Reload embedded page">Reload</button>
    <button type="button" data-embed-act="open" title="Open in new tab">Open &nearr;</button>
    <span class="sep"></span>
    <button type="button" data-embed-act="grid" title="Overview (g)">Grid</button>
  </div>`;
  deck.appendChild(dockZone);

  // ── scale the 1280x800 stage to the window ──────────────────────────────
  const W = 1280, H = 800;
  function fit() {
    const k = Math.min(window.innerWidth / W, window.innerHeight / H);
    stage.style.setProperty("--k", k);
  }
  window.addEventListener("resize", fit);
  fit();

  // ── render state ────────────────────────────────────────────────────────
  const counter = deck.querySelector(".counter");
  const bar = deck.querySelector(".progress i");
  function render(cause) {
    slides.forEach((s, i) => {
      const active = i === index;
      s.classList.toggle("is-active", active);
      s.classList.toggle("is-past", i < index);
      s.setAttribute("aria-hidden", active ? "false" : "true");
      if ("inert" in s) s.inert = !active;
    });
    const f = frags[index];
    f.forEach((el, k) => {
      el.classList.toggle("is-pending", k >= step);
      el.classList.toggle("is-live", cause === "next-step" && k === step - 1);
    });
    const s = slides[index];
    if (cause === "forward-slide" && !still) {
      // Restart entry motion: drop the class, force style, re-add.
      s.classList.add("is-settled");
      void s.offsetWidth;
      s.classList.remove("is-settled");
    } else if (cause !== "next-step" && cause !== "prev-step") {
      s.classList.add("is-settled");
    }
    if (still) s.classList.add("is-settled");
    const isEmbed = s.classList.contains("c-embed");
    deck.classList.toggle("is-embed-active", isEmbed);
    const frame = embeds[index];
    if (frame && !still && !deck.classList.contains("is-grid")) {
      if (!frame.getAttribute("src") && frame.dataset.src) frame.setAttribute("src", frame.dataset.src);
    }
    if (!frame && document.activeElement && document.activeElement.tagName === "IFRAME") {
      document.activeElement.blur();
      window.focus();
    }
    if (counter) counter.textContent = `${String(index + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`;
    if (bar) bar.style.transform = `scaleX(${(index + 1) / slides.length})`;
    const h = `#${index + 1}`;
    if (location.hash !== h) history.replaceState(null, "", h);
    deck.dispatchEvent(new CustomEvent("deck:change", { detail: { index, step, steps: f.length, cause } }));
  }

  function go(i, { atEnd = false, cause = "jump" } = {}) {
    index = Math.max(0, Math.min(slides.length - 1, i));
    step = atEnd ? frags[index].length : 0;
    render(cause);
  }
  function next() {
    if (step < frags[index].length) { step++; render("next-step"); }
    else if (index < slides.length - 1) go(index + 1, { cause: "forward-slide" });
  }
  function prev() {
    if (step > 0) { step--; render("prev-step"); }
    else if (index > 0) go(index - 1, { atEnd: true, cause: "back-slide" });
  }

  // ── input ───────────────────────────────────────────────────────────────
  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (deck.classList.contains("is-grid")) { if (e.key === "Escape" || e.key === "g") toggleGrid(); return; }
    switch (e.key) {
      case "ArrowRight": case " ": case "PageDown": case "Enter": e.preventDefault(); next(); break;
      case "ArrowLeft": case "PageUp": case "Backspace": e.preventDefault(); prev(); break;
      case "Home": go(0); break;
      case "End": go(slides.length - 1, { atEnd: true }); break;
      case "f": toggleFull(); break;
      case "t": toggleTheme(); break;
      case "g": toggleGrid(); break;
    }
  });
  deck.addEventListener("click", (e) => {
    if (e.target.closest("a, button, details, summary, iframe, .chrome, .embed-dock-zone, .c-embed")) return;
    if (deck.classList.contains("is-grid")) return;
    const x = e.clientX / window.innerWidth;
    x < 0.25 ? prev() : next();
  });
  let tx = null;
  deck.addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
  deck.addEventListener("touchend", (e) => {
    if (tx == null) return;
    const dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 40) dx < 0 ? next() : prev();
  });
  window.addEventListener("hashchange", () => {
    const n = parseInt(location.hash.slice(1), 10);
    if (n && n - 1 !== index) go(n - 1, { atEnd: true });
  });

  // ── chrome ──────────────────────────────────────────────────────────────
  function toggleFull() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  }
  function toggleTheme() {
    const dark = root.getAttribute("data-theme") === "dark" ||
      (!root.hasAttribute("data-theme") && matchMedia("(prefers-color-scheme: dark)").matches);
    const nextTheme = dark ? "light" : "dark";
    root.setAttribute("data-theme", nextTheme);
    try { localStorage.setItem("dg-theme", nextTheme); } catch {}
  }
  function toggleGrid() {
    const on = deck.classList.toggle("is-grid");
    if (on) {
      slides.forEach((s) => s.classList.add("is-settled"));
      slides[index].scrollIntoView({ block: "center" });
    } else render("jump");
  }
  slides.forEach((s, i) => s.addEventListener("click", () => {
    if (!deck.classList.contains("is-grid")) return;
    deck.classList.remove("is-grid");
    go(i, { atEnd: true });
  }));
  deck.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    ({ prev, next, theme: toggleTheme, full: toggleFull, grid: toggleGrid })[b.dataset.act]?.();
  }));
  function reloadEmbed() {
    const f = embeds[index];
    if (!f) return;
    const u = f.dataset.src || f.getAttribute("src") || "";
    if (!u) return;
    f.setAttribute("src", "about:blank");
    requestAnimationFrame(() => f.setAttribute("src", u));
  }
  function openEmbed() {
    const f = embeds[index];
    const u = f?.dataset.src || f?.getAttribute("src") || "";
    if (u) window.open(u, "_blank", "noopener");
  }
  dockZone.querySelectorAll("[data-embed-act]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    window.focus();
    ({ prev, next, reload: reloadEmbed, open: openEmbed, grid: toggleGrid })[b.dataset.embedAct]?.();
  }));

  // Native Cue bridge (Cmd+[/] + floating Stage Bar)
  const dispatchNav = (cmd) => {
    window.focus();
    if (document.activeElement && document.activeElement.tagName === "IFRAME") document.activeElement.blur();
    switch (cmd) {
      case "next": next(); break;
      case "prev": prev(); break;
      case "overview": toggleGrid(); break;
      case "theme": toggleTheme(); break;
      case "replay": go(index, { cause: "forward-slide" }); break;
      case "reloadEmbed": reloadEmbed(); break;
      case "openEmbed": openEmbed(); break;
      default: break;
    }
  };
  window.__cueCommand = dispatchNav;
  window.__deckstageNav = dispatchNav;
  const getState = () => ({
    index: index + 1,
    total: slides.length,
    title: slides[index]?.querySelector("h1, h2")?.textContent?.trim() || "",
    theme: root.getAttribute("data-theme") === "dark" ? "dark" : "light",
    notesOpen: false,
    overviewOpen: deck.classList.contains("is-grid"),
    isEmbed: Boolean(embeds[index]),
    embedUrl: embeds[index]?.dataset.src || embeds[index]?.getAttribute("src") || "",
  });
  window.__cueState = getState;
  window.__deckstageState = getState;

  // ── boot ────────────────────────────────────────────────────────────────
  const n = parseInt(location.hash.slice(1), 10);
  if (n) go(n - 1, { atEnd: true });
  else go(0, { cause: "forward-slide" });
  deck.classList.add("is-ready");
})();
