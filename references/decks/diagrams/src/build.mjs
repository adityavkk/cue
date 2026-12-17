// build.mjs: assembles index.html from the slide list. Figures are generated
// SVG strings (src/figures/*.mjs); each exports { svg, css, recipe }.
// Run: node src/build.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { slides } from "./slides.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "index.html");

const icon = {
  prev: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>',
  theme: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
};

const css = slides.map((s) => s.css || "").filter(Boolean).join("\n");
const body = slides.map((s, i) => s.html.replace("<section ", `<section data-n="${i + 1}" `)).join("\n");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Diagram Reference</title>
<meta name="description" content="A design reference deck for explanatory technical diagrams: a closed palette, an object vocabulary, line roles, and motion that explains causality.">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="#2457d6"/><circle cx="16" cy="16" r="3.4" fill="#faf8f3"/></svg>')}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Figtree:ital,wght@0,300..800;1,400&family=JetBrains+Mono:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@1,6..72,400;1,6..72,500&display=swap" rel="stylesheet">
<script>try{var t=localStorage.getItem("dg-theme");if(t)document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>
<link rel="stylesheet" href="assets/tokens.css">
<link rel="stylesheet" href="assets/deck.css">
<link rel="stylesheet" href="assets/dg.css">
<link rel="stylesheet" href="assets/motion.css">
<style>
${css}
</style>
</head>
<body>
<main class="deck" aria-roledescription="slide deck">
<a class="chrome brand" href="../../">
<svg viewBox="0 0 32 32"><polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="var(--accent)"/><circle cx="16" cy="16" r="3.4" fill="var(--paper)"/></svg>
<span>References · Decks · Diagrams</span></a>
<div class="chrome tools">
<button data-act="grid" title="Overview (g)" aria-label="Overview">${icon.grid}</button>
<button data-act="theme" title="Theme (t)" aria-label="Toggle theme">${icon.theme}</button>
<button data-act="full" title="Full screen (f)" aria-label="Full screen">${icon.full}</button>
</div>
<div class="stage">
${body}
</div>
<nav class="chrome nav" aria-label="Slides">
<button data-act="prev" aria-label="Previous">${icon.prev}</button>
<div class="progress"><i></i></div>
<span class="counter">01 / ${String(slides.length).padStart(2, "0")}</span>
<button data-act="next" aria-label="Next">${icon.next}</button>
</nav>
<div class="chrome hint">→ advance · ← back · g overview · t theme</div>
</main>
<script src="assets/deck.js"></script>
</body>
</html>
`;
fs.writeFileSync(out, html);
console.log(`wrote ${path.relative(process.cwd(), out)} · ${slides.length} slides · ${(html.length / 1024).toFixed(0)} KB`);
