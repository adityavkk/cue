# Design: Longhand (Monograph Spread)

A personal site set like a left-anchored technical monograph. One serif family used whole, an asymmetric two-zone grid with no persistent left contents rail, an analytical Argument spread before section one, a printed-book running head, and figures the reader can operate in a sentence.

Rule of thumb: if it would be abbreviated, joined with a dot, boxed, numbered or labelled, write it out longhand instead. Nothing above the text but its title. Nothing moves until touched.

Every move is motivated: a mark, a rule, a word or a motion exists only to say where the reader is, what changed, or what they can do next. If it exists to show that the page was crafted, delete it. (After birep, "LLM UI Smells", 2026: "an unmotivated camera move".)

## Principles
1. **One family, used whole.** Piazzolla does every job outside code: title, text, notes, captions, controls, wayfinding and figure labels. Its optical sizes, small capitals, text figures and superiors carry the hierarchy. Italic is for emphasis and titles of works only, never a structural mark (dek, subheads, notes in figures).
2. **Two asymmetric zones, no left rail.** The left column holds the argument (42rem) anchored toward the left side of a 76rem frame; the right scholar's margin (20rem) holds sentences to read beside it: notes, captions, bylines and index descriptions. Nothing clings persistently to the left of the text while reading.
3. **Ink for reading, botanical spruce for the hand, red for faults.** Hierarchy and reading position are shown in ink. Deep botanical spruce (`--signal`) marks what can be operated (hover, focus, dotted values, the logo's message stroke on hover). Red (`--alert`) marks only what went wrong in a figure: a duplicate effect, a dropped context, a missing edge.
4. **Figures earn their place.** Each lets the reader test a claim, and each has a written takeaway (`md=`) so nothing lives only in JavaScript.
5. **Honest status.** Specimens and placeholders are marked in `--placeholder` as words. Research shows its stage, including "No claim yet." A status every item in a list shares is said once for the list (`sharedStatus`), not on each row.
6. **Copy is about the reader's task.** No string explains how the site is built, set or hosted, restates the design rules, or carries an instruction meant for the author. Status notes state a fact ("The technical content is real; the voice is not yet Aditya's."), never a to-do.

## Type
Fonts are self-hosted in `public/fonts/` (see `src/styles/fonts.css`): Piazzolla 2.005 variable (upstream release, not Google Fonts), roman and italic, Latin subset with all layout features kept, `size-adjust: 106%` to match the x-height the scale was cut for; Go Mono for `pre`, `code` and `kbd` only. Licence texts sit beside them. Fontsource builds strip `smcp`, `onum` and `sups`, so do not swap them back in.

| Size | Token | Use |
|---|---|---|
| 12.5px | `--fs-micro` | SVG labels only |
| 14px / 20 | `--fs-note` | running head, ledger keys, list dates |
| 14px / 20 | `--fs-margin` | the scholar's margin: notes, captions, byline, descriptions, chapter synopses |
| 15px / 22.5 | `--fs-small` | apparatus inside the text column: tables, controls, readouts, ledger values, chapter titles, end matter |
| 19px / 30 | `--fs-body` | text (18/28 below 1000px) |
| 22px | `--fs-lead` | dek (roman, `--ink-2`), post titles |
| 27px | `--fs-h2` | h2 (weight 560), statements |
| 34 to 52px | `--fs-h1` | title, weight 440, lining figures |

- Body weight 400, 380 in dark. Strong is 560. Measure 42rem, a median of 74 characters a line in running text (36.5rem at 18px on one column). Small sentences keep `--measure-small`, 30rem (70 characters at 15px, 75 at 14px), however wide the figure or column they sit in.
- Side type is 14px, 0.74 of the text size, on a 20px line (13px until 9 December 2026, raised so notes read without effort): three side lines to two text lines, and a side line plus `--note-gap` (10px) is one text line, so a note's first line sits on the baseline of the line that cites it.
- Text figures (oldstyle, proportional) in prose, notes and captions. Lining tabular in dates, tables, figure labels and live values.
- Small capitals only for acronyms of three or more capitals in running text. `src/lib/rehype-smallcaps.mjs` does it at build time; `sc()` and `scHtml()` in `src/lib/smallcaps.mjs` do it for frontmatter strings. Exceptions live in `smallcaps.mjs`. Never small caps for labels.
- Note references are true superiors (`font-variant-position: super`).
- Never declare a feature the served font lacks.
- Paragraph space is half a line, no indent, rag right, hyphens on phones only.
- Display settings (title, statements, h2) are tracked slightly tight and get `word-spacing: 0.05em` back, because Piazzolla's display optical size narrows the word space.

## Colour (`src/styles/tokens.css`)
Mineral-stone paper, iron-pine ink, and deep botanical spruce. Paper, rules and the three inks share one cool mineral-green hue (OKLCH h 159): white-stone paper with a faint celadon cast (chroma >= 0.006), deep iron-pine ink that reads as black beside true black. No warm ivory or terracotta; no cool-grey cobalt blue. Botanical spruce (`--signal`) has one job: what the reader can operate. Red (`--alert`) has one job: what went wrong. Figures draw with fjord steel, raw umber, slate indigo and olive brass (`--data-2` to `--data-5`); Spruce stays out of figures, because spruce means operable. A space-time figure's past is fjord steel and its future raw umber. Captions that name a hue say blue for fjord steel and ochre for raw umber. Every text and data pair is at least 4.5:1 on both `--paper` and `--paper-2`. Ink steps: text `--ink` (16.3:1 light, 15.5:1 dark), margin `--ink-2` (8.3:1, 10.1:1), quiet labels `--ink-3` (5.5:1, 6.9:1).

| Token | Light | Dark |
|---|---|---|
| `--paper` | #f4f9f6 | #0e1310 |
| `--paper-2` / `--paper-3` | #e8f0eb / #dae5de | #151c18 / #1f2923 |
| `--ink` | #111d16 | #e2ece6 |
| `--ink-2` / `--ink-3` | #3d4e44 / #57695f | #b2c2b8 / #8ea196 |
| `--rule` | #c8d6ce | #2c3831 |
| `--signal`, `--link-hover` | #186138 | #6ec993 |
| `--alert` | #b5241e | #f2857b |
| `--data-2` to `--data-5` | #1f5a78, #865313, #434982, #5c611a | #74bbd9, #dfb770, #a8b2eb, #bfc472 |
| `--placeholder` | #7a5212 | #dfb770 |

Refuse: warm ivory or cream grounds, warm-grey ramps, terracotta, clay or rust accents, mid-blue/cobalt accents, spruce on anything that is not operable, red on anything that is not a fault.

Each colour token is one `light-dark(light, dark)` declaration, resolved by `color-scheme`: the system's by default, the reader's once they choose (`[data-theme]`), and light in print. Only `--w-body` has its own dark rule. Components and islands read colour only through these tokens.

## Grid (`.frame` in `src/styles/base.css`)
`| text 42rem | 7.5rem | margin 20rem |`, anchored flush left (`justify-content: start`) inside a capped `76rem` container centred at wide viewports. Zones: `.z-text`, `.z-margin`, `.z-wide` (text plus margin, `69.5rem`). There is no left column.

The gap is four body lines (120px), cut from the same unit as the vertical rhythm. Precedent: Tufte CSS sets text, gap and margin at 1 : 0.1 : 0.5, and the tufte-latex book class at 26pc : 2pc : 12pc (1 : 0.08 : 0.46). Neither hangs its note numbers; ours hang into the gap, so four lines leave about 0.16 of the measure clear. Until 9 December 2026 the text was 40rem (a median of 70 characters a line) with a three-line gap; Aditya asked for a little more of both. At 42rem running text still sits inside the 45 to 75 character range, so the column should not grow further without a larger body size.

| Zone | Holds | Type | Ink | Set |
|---|---|---|---|---|
| Text `.z-text` | the argument, title, dek, ledger, post titles and dates | 19/30 | `--ink` | rag right, text figures |
| Margin `.z-margin` | sentences to read beside the text: notes, captions, byline, descriptions | 14/20 | `--ink-2` | flush left, text figures, about 50 characters |
| Wide `.z-wide` | opening Argument spread, running head, Index Sheet, wide figures and tables | zone-specific | zone-specific | `69.5rem` across both columns |

- Breakpoints are written in em (`62.5em`, `80em`), so they follow the reader's default font size: at the usual 16px they fall at 1000px and 1280px, and a reader who sets 20px gets one column below 1250px instead of a margin pushed off the screen. The pixel widths below assume 16px.
- Local breakpoints, each for one part's own fit: `70em` (1120px), where a four-part spread folds to two columns; `47.5em` (760px), where RetryLab's two panels stack; `38.75em` (620px), where code blocks and the citation box drop their rounded corners; `35em` (560px), where RetryCurves swaps its wide chart for the narrow one. Add a new one only for a part that breaks, and write it in em.
- 1000 to 1279px: the two zones stay intact, tightened to `| text 38rem | gap | margin 16.5rem |`, so notes remain in the margin at 1100px. The gap grows with the window from 48px at 1000px to about 76px at 1279px.
- Below 1000px there is one column of `36.5rem`. Bylines sit under the dek/ledger, Argument stacks to one column, captions sit under figures, notes move to the foot of their paragraph, all held to `--measure-small`.
- `--wide-w` is text plus margin. `--bleed-w` is `calc(var(--wide-w) + 4rem)` on wide screens and `var(--wide-w)` at 1000–1279px (never `100vw`).

## Components
- **Masthead.** Mark and name on the text column's left edge; pages aligned to the scholar's margin left edge so the two-zone rhythm starts at the top of the page. On phones one line over the text column, wrapping only if it must. The mark's message stroke rests in `--ink-3` and turns spruce on hover or focus. Current page in ink at weight 560. No rule. The theme word lives in the colophon.
- **Index** (`PostList.astro`). One row per post across the two-zone grid: title left and tabular short date flush right inside `.z-text`; kind, status and description wait in `.z-margin` and show for the row under pointer or focus (newest visible row at rest). A status every row shares is said once under the list ("All of these are specimens.") instead. Below 1000px dates sit above titles, no descriptions show, and a mixed list puts each row's status beside its date.
- **Essay head.** Title, dek and compact epistemic ledger (`5.5rem` key, small value) in `.z-text`; author, full date, byline sentence (`essaySentence`) and status note in `.z-margin`, baseline-aligned to the title.
- **Wayfinding** (`Toc.astro`). No sticky left column.
  - **Opening Argument** (`.argument`, `.z-wide` between essay head and prose): a full-measure analytical overview bounded by hairlines, setting every `h2` title alongside its `chapters[].desc` one-line thesis in balanced columns (`cols` chosen so no last row strands one orphan).
  - **Printed-book running head** (`.essay-running`): fixed at the top edge once the opening Argument scrolls past (visible in flow when scripting is off), two side lines (40px) tall. Left shows the essay title (returns to `#top`); right shows the current section title in `--ink` weight 560 and the underlined word `Contents` (also reachable via keyboard shortcut `c`).
  - **Progress rule** (`.rh-track`): the running head's bottom hairline, across the whole window, is the essay's parts laid end to end, each as long as the part, split by a 4px break. Finished parts are `--ink-3`, the current part fills in `--ink` up to the reading line (30% down the window, the same line that names the current part), and the rest stay `--rule`, as in the Index Sheet. 1px, no colour, no number; hidden from assistive technology because the running head already names the part.
  - **Unfolding Index Sheet** (`#essay-sheet`): opens directly beneath the running head on the page's own paper, closed off by a rule, showing the full balanced chapter grid with `chapters[].desc`, 1px top hairlines stepped by reading progress (unread `--rule`, read `--ink-3`, current `--ink`), and quick jumps to top, revisions, and citation. `Escape` or outside click closes it.
- **Notes.** GFM footnotes become margin notes in the right scholar's margin with a hanging number (`rehype-sidenotes.mjs`), first line on the baseline of the citing line. Hover or focus a reference and its note goes to ink, its number to spruce. The reference is named "Note 1" for screen readers and does not also describe the note, which follows it in reading order.
- **Figure.** No plate or frame. In the text column the caption sits in the right margin, top-aligned; `wide` figures span text plus margin with the caption beneath. "Figure 1." run in, takeaway at weight 560, then method, then `source`. `RetryCurves` leads with a coloured claim-as-legend sentence and a dashed before-to-after drop arrow at `p = 0.2`.
- **Code.** The ground hangs `--code-hang` (1rem) outside the text edges so the code itself starts on the text's left edge; on phones it runs to the screen edges.
- **Gallery.** A scroll-snap row aligned to the text left edge. One line beneath: "2 of 5. Title." with Previous and Next as words. Arrow keys when focused.
- **Scrolly.** Steps as a small-type column on the text edge, graphic sticky to its right; on phones the graphic sticks cleanly under the fixed running head (z-index 2, beneath the z-index 40 Index Sheet).
- **Figure keyboard.** Every figure the pointer can explore, the keyboard can too: Scrub takes arrow keys; SpaceTime is one tab stop where arrow keys step through events, Enter pins one and Escape clears.
- **Live sentence** (`islands/Scrub.tsx`), **Worded options** (`.opts`), **Word buttons** (`.word`), and **SVG text** remain unchanged in grammar and use the mineral-spruce tokens.

## Motion
Nothing animates on load or scroll. Discrete state changes (running-head visibility across the Argument threshold, hover and focus colour changes) use 140 to 160ms of colour or opacity with `--ease`. The progress rule follows the scroll directly, with no easing. Nothing translates, scales or bounces in the chrome. Figures move under a hand, or when the subject is time and the reader pressed Play. View transitions are a short crossfade. `prefers-reduced-motion` removes transitions.

## Microcopy
Sentences with full stops. Dates in full in sentences ("5 December 2026"), short in lists ("5 Dec 2026"), never ISO. Status as honest words. No em dashes in interface strings. Every visible string is about the reader's task.

## Refuse
- Persistent left contents rail.
- Pills, cards, drop shadows, gradients, glows, tinted plates, crop marks.
- Eyebrows, kickers, uppercase tracked labels, small-caps labels, back links.
- Mono outside `pre`, `code`, `kbd`. A second text family.
- Middots, pipes or slashes joining facts; arrow glyphs on links; brackets around words.
- 2px side borders on notes, asides or callouts. Section numbers. Coloured or thick progress bars, and percentages.
- Segmented tabs, range sliders with thumbs, circular arrow buttons, tooltip boxes.
- Spruce on anything that is not operable; red on anything that is not a fault.
- Context leakage, author to-dos, or badges on perpetual states.
