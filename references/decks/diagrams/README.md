# Diagram reference deck

A 28-slide reference for explanatory technical figures: the system (palette, type roles, objects, line roles, motion contract), ten archetypes and a process-strip series (one engine, two domains, three acts), each with the recipe it is built from, and how to build your own.

Live: https://adityavkk.github.io/references/decks/diagrams/

## Keys

`→` / space advance (clicks first, then slides) · `←` back · `g` overview · `t` theme · `f` full screen · `#N` deep-links slide N with every click shown · `?still` shows final frames only.

## Layout

| Path | What |
|---|---|
| `assets/tokens.css` | Closed palette and fonts, light and dark under the same names |
| `assets/dg.css` | Diagram grammar: type roles `t-*`, objects `o-*`, line roles `l-*`, motion keyframes |
| `assets/motion.css` | When motion may play: entry on forward arrival, click steps, dims, reduced motion, print |
| `assets/deck.css` · `deck.js` | 1280x800 stage scaled to the window; navigation and the fragment contract |
| `src/kit.mjs` | Geometry and timing helpers for generators |
| `src/figures/*.mjs` | One generator per figure; each exports `{ svg, css, recipe }` |
| `src/figures/strip.mjs` | The process-strip engine: six fixed columns, a seeded dot engine (density = time), and three acts (`then`, `now`, `next`). `strips.mjs` holds only the content tables |
| `src/slides.mjs` · `build.mjs` | Slide list; writes `index.html` |

Build: `node src/build.mjs` (Node 18+, no dependencies). Never hand-edit `index.html`.

## Motion contract

- Base styles are the final frame. Animations only add the way in.
- Entry motion (`<g class="s0">`, `kf()` tracks) plays once when a slide is entered moving forward. Arriving backwards, deep links, `?still`, print and reduced motion show the final frame.
- Clicks: one empty `<g class="fragment fN">` per click, first in the SVG; a later sibling `<g class="st sN">` holds step N. Only the step just revealed animates.
- Inside a step, `seq()` gives each element its own start: an arrow (one stroke, head included) grows from its tail, then its label fades in where it arrived.
- `dN` dims context once step N lands; `xN` shows an earlier state until step N lands.

## Start a new deck

Copy `assets/` and `src/kit.mjs`, write a generator per figure, list slides in `slides.mjs`, run the build.
