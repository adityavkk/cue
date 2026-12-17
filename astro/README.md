# Cue Astro Slideshow Creator

Write presentations in clean **Markdown / MDX** with build-time Shiki syntax highlighting and offline KaTeX math, then compile to pure static HTML powered by Cue's full browser & macOS stage runtime.

## Quick start

```bash
# Scaffold a new standalone deck anywhere:
cue new my-talk
cd my-talk && npm install

# Author with instant live reload:
npm run dev

# Build pure static HTML (dist/index.html — works via file:// or GitHub Pages):
npm run build

# Audit headlessly for overflow, broken assets, and missing fonts:
npm run check

# Present zero-chrome in native Cue.app:
npm run present
```

## Authoring slides (`src/slides/*.mdx`)

Drop numbered `.mdx` files into `src/slides/`. They are sorted naturally (`01-title.mdx`, `02-...`) and automatically wrapped in Cue's Longhand layout.

### Frontmatter options

| Field | Default | Description |
|---|---|---|
| `kind` | `'wide'` | `'title'`, `'wide'`, `'split'`, `'break'`, or `'embed'` |
| `title` | `''` | Slide title (shown in Overview, Presenter Console, and `title`/`break` slides) |
| `chapter` | — | Chapter grouping in Overview and optional Chapter Bar (`'none'` excludes) |
| `part` | — | Short section label shown in Presenter Console |
| `notes` | — | Speaker notes shown in Presenter Console (`w`) and Notes drawer (`s`) |
| `steps` | `0` | Number of causal click steps (`<Step n={1}>` / `<Col step={1}>`) |
| `appendix` | `false` | Exclude from main slide count and pin progress hairline at 100% |
| `embedUrl` | — | URL to frame inside `kind: embed` |

### Built-in components (`@cue/*`)

- `<Main>` / `<Margin>` — Longhand asymmetric 64/26 monograph spread (`kind: split`)
- `<TwoCol>` / `<Col title="..." step={1}>` — Equal or research two-column grids
- `<Step n={1}>` — Reveal content on click step `n`
- `<Figure src="..." alt="..." caption="..." />` — Click-to-zoom figure (synced Presenter → Audience)
- `<Conversation>` / `<Msg role="system|user|assistant" model="...">` — Longhand LLM trace blocks
- `<Footnotes right="...">` / `<Cite id="ref-..." />` / `<Ref id="ref-..." />` — Floating footnotes & clickable citations to Appendix
