# Custom Presentation Systems: Research and Architecture

17 December 2026. Compares our stack (`slides/index.html` + `tools/deckstage`) with the best custom presentation tools, then designs laser, spotlight and live drawing for slides and live demos.

**How to read the claims.** "Measured" and "probed" mean I ran it on this Mac (macOS 27.2.1). "Read" means I read the source or the official page linked. "Inferred" means it follows from our code but I did not run it. Probe sources are in `.tmp/custom-presentation-research/`.

---

## 1. Summary

1. **Fix slide geometry before building any pointer.** The presenter preview always lays out at 1280x720, while the projector lays out at its own size. The same normalized point lands on different content. Measured drift: typically 10 to 40 px, worst case 395 px. Laying out the preview at the projector's size cuts it to 0 to 4 px.
2. **Laser and fading ink should be one tool.** Hover shows a dot. Press and drag leaves ink that stays while you keep drawing, then fades as a group. tldraw moved to this model because a constant-length trail was worse for annotation.
3. **Drawing over live demos needs no macOS permission.** A click-through panel, Carbon hotkeys and mouse-position polling all work with no grants. This matters more now: macOS 27.3 is reworking these permissions, and our build is ad-hoc signed.
4. **Run web demos inside DeckStage.** A preloaded second `WKWebView` gives instant cuts and keeps the clicker working. We can also mirror it to the laptop without Screen Recording permission, at about 1.6 ms per frame in a simple test.
5. **Fix four existing stage bugs first** (section 2.2). The worst: pressing `p`, `r` or `m` in the presenter console plays the video on the laptop, not the projector.
6. **Use ZoomIt for Mac for magnification.** Microsoft now ships it free, MIT licensed, in Swift. Do not build a loupe.

---

## 2. Audit of our current system

### 2.1 Strengths to protect

| Strength | Where |
|---|---|
| Zero-chrome stage on one or two displays, small native app, no dependencies | `tools/deckstage/main.swift:223-246` |
| Deck is a static page that also works in any browser | `slides/index.html` |
| Presenter console runs the real deck, not screenshots | `slides/index.html:5077-5082` |
| Three sync paths: `BroadcastChannel`, `localStorage`, native bridge | `slides/index.html:5100-5106`, `main.swift:440-449` |
| Opening a second window never resets the live one | `slides/index.html:5730-5738` |
| Multi-step builds that can change figure and text together | `slides/index.html:5154-5165` |
| Overview with real miniatures, deep links, replay, print to PDF | `5289-5354`, `5588-5591`, `2603-2676` |
| Light and dark themes from one token set, synced between windows | `75-118`, `5376-5385` |
| Reduced motion and autoplay refusal both handled | `2593-2600`, `5183-5195` |

The native relay is also fast enough for pointer data. Measured round trip through an offscreen copy of it: p99 about 1 ms over 1,500 messages, with rare spikes up to 33 ms. It needs no replacement.

### 2.2 Bugs found

| Bug | Evidence | Effect on stage |
|---|---|---|
| **Presenter video keys control the wrong window.** `videoKey()` acts on the local video and sends no message (`5210-5227`, `5663`). | Measured in Chromium | `p`, `r`, `m` leave the projector unchanged. `p` starts unmuted playback on the laptop. |
| **`w` in the presenter console opens a third deck.** It calls `openCompanionWindow(false)` (`5640`). DeckStage sends any URL without `presenter=` to the default browser (`main.swift:469-473`). | URL measured; handoff inferred | A browser window appears mid-talk. |
| **Reloading clears the timer.** It lives only in page memory (`5468-5501`). | Measured: 00:02 became 00:00 | `Cmd+R` loses your elapsed time. |
| **Each sync message arrives more than once.** Nothing removes duplicates (`5100-5136`). | Measured: 2 deliveries in browsers; a third via the bridge is inferred | Harmless for slide state, wrong for ink, where points would be added twice. |
| **Clicking another laptop app lowers the projector window.** Losing focus always sets the level to `.normal` (`main.swift:225-228`). | Inferred | The projector's menu bar can appear over the slide. |

### 2.3 Geometry drift

The presenter deck is fixed at 1280x720 (`2537-2548`, scaled at `5412`). The projector uses its real size, and the type scale mixes `rem` with container units (`482-618`), so the layouts are not scaled copies of each other.

I compared the centres of 519 text and image elements in both layouts. Values are scaled to a 1920x1080 stage.

| Projector viewport | Median | p90 | Max | Max with fix |
|---|---|---|---|---|
| 1920x1080 | 10 px | 13 px | 165 px | 4 px |
| 1512x982 (laptop) | 24 px | 46 px | 73 px | 3 px |
| 1280x800 | 17 px | 34 px | 59 px | 1 px |
| 1024x768 | 40 px | 78 px | 125 px | 1 px |
| 3840x2160 | 28 px | 63 px | 395 px | 1 px |

**Fix:** the audience window sends its CSS width and height in `hello`, in `state`, and on resize. The presenter lays out both previews at that size and scales them down. Slidev avoids the problem by scaling one slide container and sending the cursor as a percentage of it ([source](https://github.com/slidevjs/slidev/blob/main/packages/client/composables/useMousePosInSlide.ts)).

### 2.4 Missing features

- No laser, spotlight or drawing.
- No black screen. The period key sent by Logitech clickers does nothing.
- No display-sleep prevention, and no handler for a display being unplugged or added. The stage tracks a screen index (`main.swift:165`), which can change, not a display ID.
- The "next" pane shows the next slide, never the next build step (`5431-5464`).
- No pace target, wall clock or per-slide budget.
- Clicker keys go to whichever app has focus, so the clicker stops driving the deck during a browser demo.
- No scripted fallback when a live demo fails.

---

## 3. Landscape survey

### 3.1 Presentation engines

| System | What it does | Worth taking |
|---|---|---|
| [Slidev](https://sli.dev) | Syncs a [laser dot](https://github.com/slidevjs/slidev/blob/main/packages/client/internals/LaserPointer.vue) and [drawings](https://sli.dev/features/drawing) from presenter to audience. A pen draws without entering draw mode. Drawings can persist as SVG. | Pen draws, finger or mouse navigates. |
| Slidev [clicker mode](https://sli.dev/features/clicker-mode) and [timer](https://sli.dev/features/timer) | Phone remote with notes, timer and haptics. Presenter progress bar against a set duration. | The phone view's scope: next, previous, notes, time. |
| [Shiki Magic Move](https://sli.dev/features/shiki-magic-move) | Morphs one code block into the next. | Use for a deck with several code steps. |
| reveal.js [speaker view](https://github.com/hakimel/reveal.js/blob/master/plugin/notes/speaker-view.html) | Shows ahead, on track or behind, from `data-timing` per slide or a total time. | The pacing model, almost as is. |
| reveal.js [chalkboard](https://github.com/rajgoel/reveal.js-plugins/tree/master/chalkboard) | Draws on slides or a blank board, records strokes, replays them, exports boards to PDF. | Blank board on one key. |
| reveal.js [spotlight](https://github.com/denniskniep/reveal.js-plugin-spotlight) | Dims all but a circle at the cursor. | Its README warns that holding a key can disable the touchpad. |
| [Quarto](https://quarto.org/docs/presentations/revealjs/presenting.html) | Packages speaker view, chalkboard and multiplex over reveal.js. | Nothing beyond reveal.js. |
| [Keynote](https://support.apple.com/guide/keynote/tan85f5c958c/mac) | An iPhone or iPad remote can point with a laser or [draw on the slide](https://support.apple.com/en-ae/101389). The presenter display shows [red while a build plays, green when ready](https://support.apple.com/guide/keynote/tana4da2681/mac). | The ready indicator. |
| [Slipshow](https://github.com/panglesd/slipshow) | Scrolls through one long canvas. [Records hand drawing](https://github.com/panglesd/slipshow/blob/main/docs/record-and-replay.rst) and replays it as a step. | Recorded ink, for diagrams too risky to draw live. |
| [Manim Slides](https://github.com/jeertmans/manim-slides) | Steps through programmatic animations. | Pre-rendered segments as build steps. |
| [tldraw](https://tldraw.dev/examples/slideshow), [Excalidraw](https://plus.excalidraw.com/use-cases/presentations) | Canvas frames as slides. | Their laser and ink code (section 3.3). |
| [presenterm](https://github.com/mfontanini/presenterm) | Terminal slides, with notes in a second instance. | Nothing for this deck. |
| [iA Presenter](https://ia.net/presenter) | Write the talk first; paragraphs stay as speaker notes. | Writing discipline, not software. |
| [Touying](https://github.com/touying-typ/touying) | Typst slides with notes and PDF export. | Nothing for live pointing. |

I did not examine Polylux, Marp, Spectacle, MDX Deck or Deckset closely. They are mainly authoring tools, so I do not expect them to change these recommendations.

### 3.2 Speaker rigs

Evidence for individual speakers is thin. This is what I could source:

- **Mitchell Hashimoto** [switched to the real Ghostty source in a Ghostty terminal](https://mitchellh.com/writing/ghostty-and-useful-zig-patterns) for part of a talk. That is the case a system-wide overlay serves.
- **Jonathan Blow** wrote his own slideshow program so he could branch into spare slides during Q&A, according to [renerocksai](https://renerocksai.github.io/blog/why-bullets), who then built their own. Their requirements list included clicker support, a virtual laser, draw mode and several remote presenters.
- **The Surfing Complexity author** [drew every slide live on an iPad](https://surfingcomplexity.blog/2021/09/17/live-drawing-my-slides-during-a-talk/), because people look where you are drawing. Printed sketches served as notes.
- **Julia Evans** [draws her slides](https://usesthis.com/interviews/julia.evans) on a tablet.
- **Simon Willison** [turns each talk into an annotated page](https://simonwillison.net/2023/Aug/6/annotated-presentations/) of slide images and text.
- **Lea Verou** built [Inspire.js](https://github.com/inspire-js/core): plain HTML slides with optional plugins. Its docs note that a focused iframe swallows the deck's shortcuts.
- **Allie Jones** [used OBS scenes](https://alliejon.es/blog/2020/10/30/smoother-remote-live-demos-with-obs/) to cut between slides and an editor on remote calls. The cut is the useful idea; OBS is unnecessary on a physical stage.
- **[Beam](https://github.com/jacksonfdam/Beam)** was built by a speaker juggling slides and four live demos. The laptop holds all state and the phone sends intents over a LAN WebSocket, paired by QR code and PIN. It is the closest match to our companion idea.

I found no primary source describing the stage software of Bret Victor, Rich Harris, Dan Abramov or Amos (fasterthanlime), so I make no claim about their rigs.

### 3.3 Pointer and annotation tools

| Tool | Notable behavior | Worth taking |
|---|---|---|
| [ZoomIt for Mac](https://github.com/microsoft/ZoomitForMac) | Zoom, live zoom, draw at 1x, sketch pads, break timer. Free, macOS 14+, needs Screen Recording for capture. | Use it directly. [ZoomIt's one-letter colors and modifier shapes](https://learn.microsoft.com/en-us/sysinternals/downloads/zoomit) are the standard to match. |
| [Presentify](https://apps.apple.com/us/app/presentify-screen-annotation/id1507246666) | Draw, spotlight, magnifier, auto-erase. Hold Fn to reach the app underneath. Works with an iPad over Sidecar. | Momentary click-through. |
| [ScreenBrush](https://apps.apple.com/us/app/screenbrush/id1233965871?mt=12) | Pen pressure, flashlight, magnifier, freeze mode, iOS remote. | Confirms the feature set; too many tools for a stage. |
| [PointerBeam](https://apps.apple.com/us/app/pointerbeam/id6754533948) | Laser on the cursor; hold Command to draw. | Pointing needs no mode, drawing is a hold. |
| [Mouseposé](https://www.boinx.com/mousepose/) | Dims the screen around the cursor. | Reference for the spotlight. |
| [Logitech Spotlight](https://support.logi.com/hc/articles/1500005514962-Logi-Options-permissions-on-macOS) | Highlight, magnify, laser, vibration timer. Needs several macOS permissions. | Use it as a plain pointer with our own drawing. |
| [Projecteur](https://github.com/gbin/Projecteur) | Open-source Spotlight support, now KDE Plasma only. | Button mapping reference. |

**Ink code worth reusing**

- **[tldraw's redesign](https://tldraw.dev/blog/redesigning-lasers).** Strokes join a session. The session ends after 1,200 ms idle, then everything fades together in 500 ms, easing in. Fade time does not depend on how much you drew.
- **[Excalidraw's laser](https://github.com/excalidraw/excalidraw/blob/master/packages/excalidraw/laserTrails.ts).** The tail shrinks by age (1,000 ms) and by distance from the head (50 points), whichever is smaller.
- **[perfect-freehand](https://github.com/steveruizok/perfect-freehand).** Turns points into a variable-width outline, using real pen pressure or pressure simulated from speed. MIT. I measured 4.7 KB minified and 2.1 KB gzipped. Slidev's drawing library [drauu uses it too](https://github.com/antfu/drauu/blob/main/packages/core/src/models/stylus.ts).

---

## 4. Comparison matrix

"Yes" means documented or run. "No" means I found no sign of it in the docs or source I read. "?" means not checked.

| | Ours | Slidev | reveal.js + plugins | Keynote | ZoomIt Mac | Presentify | Beam |
|---|---|---|---|---|---|---|---|
| Laser from the presenter's own screen | no | yes | ? | via iPhone/iPad | no | cursor highlight only | spotlight |
| Fading ink | no | no | no | no | no | auto-erase | ? |
| Ink kept per slide | no | yes | yes | until the show ends | no | no | ? |
| Spotlight | no | ? | yes | ? | no | yes | yes |
| Works over any app | no | no | no | no | yes | yes | shared screen |
| Magnifier | no | ? | ? | ? | yes | yes | ? |
| Zero-chrome native stage | **yes** | browser | browser | yes | n/a | n/a | yes |
| Live slide in presenter view | **yes** | yes | yes | yes | n/a | n/a | yes |
| Next build step preview | no | ? | ? | ? | n/a | n/a | ? |
| Pacing against a plan | no | total only | per slide | timer | break timer | no | timer |
| Phone or tablet remote | no | yes | ? | yes | no | Sidecar | yes |
| Static page, no build step | **yes** | no | yes | no | n/a | n/a | no |

**No tool I checked combines a synced presenter-side pointer, group-fading ink, and the same ink over live demos.** That combination is what we should build.

---

## 5. Architecture: laser, spotlight and drawing

### 5.1 One interaction model

| Gesture | Result | Lifetime |
|---|---|---|
| Hover while laser is on | Dot with a short tail | Tail fades in about 300 ms |
| Press and drag while laser is on | Glowing ink | Stays until 2 s idle, then the group fades in 500 ms |
| Drag while pen is on | Pressure-shaped ink | Kept on that slide |
| Shift + drag | Straight arrow | Same as the current tool |
| Option + drag | Rectangle | Same as the current tool |
| Move while spotlight is on | Everything outside the circle dims | Until switched off |

The 2 s idle time is my starting value. tldraw uses 1.2 s, but a speaker talks between strokes. Tune it in rehearsal.

Tool state should be one value, not separate flags:

```ts
type Tool =
  | { kind: 'off' }
  | { kind: 'laser'; latched: boolean }
  | { kind: 'pen' }
  | { kind: 'highlighter' }
  | { kind: 'spotlight'; radius: number }
```

**Keys.** `o c s t w f p m r` are taken (`5620-5693`), and `c` opens the overview, so it cannot mean "clear".

| Key in deck or presenter | Action |
|---|---|
| `l` | Laser on or off |
| `d` | Pen on or off |
| `h` | Highlighter |
| `i` | Spotlight |
| `x` | Clear this slide's ink |
| `Cmd+Z` | Undo the last stroke. Must be handled before the modifier guard at `5621`. |
| `1` to `4` | Ink color |
| `b` or `.` | Black curtain. `.` is the clicker's black-screen key. |
| `Esc` | Turn the tool off and drop fading ink |

Use a toggle rather than hold-a-letter. The reveal.js spotlight plugin warns that a held key can disable the touchpad.

### 5.2 Part A: in-deck layer across two displays

```mermaid
flowchart LR
  P["Laptop: pointer on the slide preview"] --> N["Normalize to 0..1 of the stage"]
  N --> L["Draw locally"]
  N --> T["One transport"]
  T -->|DeckStage| S["deckSync relay"]
  T -->|plain browser| B["BroadcastChannel"]
  S --> A["Projector: ink layer"]
  B --> A
```

**Input.** The preview deck has `pointer-events: none` (`2547`), so put a transparent capture layer over it in `#prCurViewport`. Normalize against the scaled deck's box, not the viewport's, because the viewport can be letterboxed.

```js
const r = deck.getBoundingClientRect()
const x = (e.clientX - r.left) / r.width
const y = (e.clientY - r.top) / r.height
```

Collect `getCoalescedEvents()` when available and send one batch per frame.

**Protocol**

```ts
type InkMsg =
  | { type: 'geom'; w: number; h: number }
  | { type: 'ptr'; seq: number; tool: 'laser' | 'spotlight'; pts: [x: number, y: number][]; on: boolean }
  | { type: 'ink'; seq: number; op: 'begin' | 'extend' | 'end'; id: string; slide: string; step: number;
      tool: 'laser' | 'pen' | 'highlighter' | 'arrow' | 'rect'; color: number;
      pts: [x: number, y: number, pressure: number][] }
  | { type: 'ink-remove'; seq: number; ids: string[] }
  | { type: 'ink-snapshot'; seq: number; strokes: Stroke[] }
```

Rules:

1. **Pointer and ink messages use one transport:** the native bridge if present, otherwise `BroadcastChannel`. Never `localStorage`, which would write to storage on every frame.
2. **Receivers drop any `seq` already seen from that sender.** Add this to the existing slide messages too.
3. **`hello` is answered with `ink-snapshot`,** so a reloaded projector window recovers its ink.
4. **The laser turns off by itself** on `blur`, `pointerleave`, a hidden page, or 1.5 s without a message. A lost "off" message must not leave a dot on the projector.
5. **Colors are sent as palette slots,** so each window picks the right color for its theme.

**Rendering.** Use one 2D canvas per stage, sized to device pixels, above the slides and with `pointer-events: none`. Draw only while something is moving or fading. Inline `perfect-freehand`: mouse and trackpad use simulated pressure, a pen uses real pressure. Smoothing it ourselves with Catmull-Rom would save about 2 KB gzipped and give worse corners and tapers.

**Spotlight.** One circular element with a very large `box-shadow` as the dimmer, moved by `transform`. It needs no per-frame canvas work.

**Palette.** Our figure colors already pass 4.5:1 in both themes. Standard laser red does not on light paper.

| Slot | Token | Contrast on light | Contrast on dark |
|---|---|---|---|
| 1 | `--alert` | 6.10 | 7.52 |
| 2 | `--data-2` | 7.07 | 8.80 |
| 3 | `--data-3` | 6.05 | 9.96 |
| 4 | `--ink` | 16.29 | 15.52 |
| Rejected | `#ff3b30` | 3.33 | 5.29 |

- Give the laser a `--alert` core, a 2 px paper-colored ring and a soft outer glow. The ring keeps it visible over video and screenshots.
- Size it relative to the stage, around 1.5% of its height, and check it from the back of a room.
- The highlighter needs `multiply` on light slides and a plain translucent or `screen` blend on dark ones. Multiply on near-black paper is invisible.

**Persistence.** Key strokes by a stable slide ID, not its index, so inserting a slide does not move ink. Slides have no IDs today, so add a `data-id` to each. Store the step, and hide a stroke when you step back past it. Also store the stage size it was drawn at, because ink replayed at another size has the drift from section 2.3.

### 5.3 Part B: native overlay for live demos

Use one borderless, non-activating `NSPanel` on the audience display, ordered in only while a tool is on.

**What works with no permission.** I ran a small separate app that had no grants of any kind:

| Capability | API | Result |
|---|---|---|
| Read the cursor position | `NSEvent.mouseLocation` | works |
| Monitor mouse movement in other apps | `addGlobalMonitorForEvents(.mouseMoved)` | monitor created |
| Global hotkeys | `RegisterEventHotKey` | registers, with or without modifiers |
| Prevent display sleep | `IOPMAssertionCreateWithName` | works |
| Snapshot our own web view | `WKWebView.takeSnapshot` | works, including WebGL |
| Intercept keys globally | `CGEvent.tapCreate` | **fails without a grant** |

The probe proved registration, not that a keypress arrives while another app has focus. ZoomIt for Mac ships on the same [hotkey API](https://github.com/microsoft/ZoomitForMac/blob/main/Sources/ZoomItMacCore/Hotkeys/HotkeyService.swift), [window level and collection behavior](https://github.com/microsoft/ZoomitForMac/blob/main/Sources/ZoomItMacCore/Overlay/OverlayWindowController.swift), so I consider it low risk.

**Core of the sketch** (the full file type-checks for macOS 14; I have not run it on screen):

```swift
@MainActor final class OverlayPanel: NSPanel {
    init(screen: NSScreen) {
        super.init(contentRect: screen.frame, styleMask: [.borderless, .nonactivatingPanel],
                   backing: .buffered, defer: false)
        isOpaque = false; backgroundColor = .clear; hasShadow = false
        hidesOnDeactivate = false        // panels hide on app switch by default
        level = .screenSaver             // 1000; the menu bar is 24
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        ignoresMouseEvents = true        // click-through, except while inking
    }
    override var canBecomeKey: Bool { false }   // the demo keeps keyboard focus
    override var canBecomeMain: Bool { false }
}
```

- **Laser and spotlight:** the panel stays click-through and follows `mouseLocation` on a display link. The demo remains fully usable.
- **Ink:** set `ignoresMouseEvents = false` so the panel receives the drag, then restore it when the tool goes off.
- **Renderer:** run the same ink script in a transparent `WKWebView` inside the panel, so slides and demos look identical. Capture the mouse in a native view and pass points in. Spike this first; if transparency or first-click handling misbehaves, draw with Core Animation.

**Hotkeys for demos:** `Ctrl+Option` plus `L` laser, `D` ink, `I` spotlight, `X` clear, `B` curtain, `Return` back to slides. Some window managers use `Ctrl+Option` combinations, so check the registration result and report a conflict in the presenter console. Avoid Option-only or Option+Shift: [macOS 15.0 blocked those for sandboxed apps](https://developer.apple.com/forums/thread/763878) before 15.2 restored them.

**Why stay permission-free**

- macOS 27 moved Accessibility into "Device Control and Data Access". [27.3 splits that again](https://developer.apple.com/news?id=oqng0zjk) into "System & App Protection Override" and "Accessibility".
- A developer testing the 27.3 release candidate [reports that the permission request calls show no prompt](https://developer.apple.com/forums/thread/857997).
- `build.sh:52` signs ad hoc. macOS [can treat a rebuilt ad-hoc app as new](https://pasqualepillitteri.it/en/news/10271/zoomit-for-mac-what-it-is-how-to-install) and drop its grants.

I recommend no Accessibility option at all. Nothing in this design needs one.

**Display pitfalls**

- AppKit's origin is bottom-left across all displays; web coordinates are top-left. Convert once, in one function.
- Displays can have negative origins. Test whether the cursor is inside the panel's frame, and hide the dot when it is not.
- Work in points, not pixels. Each display has its own scale.
- Track the projector by display ID (`NSScreenNumber`), not its index in `NSScreen.screens`.
- The system cursor stays visible over other apps. Draw the laser around it rather than trying to hide it.

### 5.4 Stage scenes and the warm demo

Today the stage is either in front or not. Model what the audience sees as one value:

```mermaid
stateDiagram-v2
  [*] --> Deck
  Deck --> Demo: open a web demo
  Deck --> External: switch to another app
  Demo --> Fallback: demo fails
  Demo --> Deck: return
  External --> Deck: return
  Fallback --> Deck: return
  Deck --> Curtain: b
  Curtain --> Deck: b
```

Simplified: the curtain should be reachable from every scene and return to the one before it.

```swift
enum StageScene {
    case deck
    case demo(URL)              // warm WKWebView inside DeckStage
    case external               // another app owns the projector
    case fallback(URL)          // local video
    indirect case curtain(over: StageScene)
}
```

Only `external` should lower the audience window. That also fixes the menu-bar bug in section 2.2.

**Warm web demos.** Load the demo in a second `WKWebView` before the talk and cut to it.

| | Today: default browser | Warm demo in DeckStage |
|---|---|---|
| Transition | App switch, browser chrome, page load | Instant, already loaded |
| Clicker and shortcuts | Go to the browser | Stay with DeckStage |
| Laser from the laptop | Not possible | Same normalized coordinates |
| Laptop view of the demo | Look at the projector | Snapshot mirror, no permission |
| Logins | Your normal browser session | Separate; sign in beforehand |
| Extensions, developer tools | Yes | No extensions; inspector only |

Snapshot timing was 1.6 ms median at 960 px wide for a simple, static WebGL page. Test a busy demo before relying on it, and cap the mirror at about 10 frames per second.

This suits Flea Circus and the MAP console. Terminals, T3 Code and native games stay `external` and use the overlay.

**Fallback.** Give each demo a local video and one key to cut to it. `map-console-walkthrough.mp4` is already in `slides/video/`.

### 5.5 Part C: hardware and companion input

| Input | Approach | Permission | Verdict |
|---|---|---|---|
| Trackpad on the preview | Section 5.2 | none | Build first |
| Logitech R400, R700, R800 | [Keyboard codes](https://support.logi.com/hc/en-gb/articles/360023345333-HID-and-keyboard-codes-for-Logitech-R400-R700-and-R800-presenters): PageUp, PageDown, F5/Esc toggle, `.` | none | Add `.`; make sure F5 and Esc do nothing harmful |
| Logitech Spotlight | Use it as a mouse; we draw the effect | none for us | Good; its own effects need [extra grants](https://support.logi.com/hc/articles/1500005514962-Logi-Options-permissions-on-macOS) |
| iPad over Sidecar | Put the presenter console on the iPad | none | Test before building anything |
| iPad or phone over LAN | Web page served by DeckStage | none | Later |

**Clicker during a demo.** In the `demo` scene DeckStage has focus, so it decides what the clicker does. In `external`, leave clicker keys alone. Capturing PageDown globally would break scrolling in the app you are showing.

**Sidecar test.** Open the presenter console on the iPad and draw with the Pencil. Check whether pressure reaches the web view; I could not confirm that it does. If it works, there is no companion to build.

**LAN companion, if Sidecar falls short**

- Serve the page and a WebSocket from DeckStage with `NWListener`. DeckStage stays the only source of truth, as in Beam.
- Pair by QR code containing the IP address and a one-time token. Skip Bonjour: [listening for TCP needs no Local Network permission, but Bonjour does](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy). The macOS firewall may still ask about incoming connections.
- Accept ink only from `pointerType === 'pen'`, so a resting palm does nothing. Set `touch-action: none`.
- [Safari supports `getCoalescedEvents` from 18.2](https://caniuse.com/mdn-api_pointerevent_getcoalescedevents). Use it for smooth Pencil lines.
- A plain `http://` page cannot keep the iPad awake, because [Screen Wake Lock requires a secure context](https://www.w3.org/TR/screen-wake-lock/). Turn off Auto-Lock for the talk.
- Conference Wi-Fi often blocks device-to-device traffic. Plan on a personal hotspot or a cable.

---

## 6. Other upgrades

**Resilience**

- Hold a display-sleep assertion while presenting; release it on quit.
- Watch `didChangeScreenParametersNotification`. If the projector disappears, keep the presenter console visible and wait. Restore the stage when the same display returns.
- For notifications, rely on the [macOS setting for mirrored or shared displays](https://support.apple.com/guide/mac-help/mchl205da693/mac) and a Focus mode. Put both on a preflight checklist. I did not confirm that the setting covers an extended, non-mirrored display.
- **Hold:** let the presenter browse slides while the projector stays put. For slides this only means not broadcasting. Freezing another app's window would need Screen Recording, so use the curtain there.

**Pacing**

- Add `data-budget` in seconds per slide. Show planned against actual as "1:20 behind", plus the wall clock.
- Save the timer start time so a reload keeps it, and start it on the first advance.
- Log the time spent on each slide. After two rehearsals, the log can set the budgets.

**Presenter console**

- Show the next build step when one remains, then the next slide.
- Support light emphasis in notes, so cue words stand out.
- Add a ready indicator while an entry animation is running.

**Authoring**

- Spotlight a figure element by clicking it in the preview. Because slides are HTML, we can send the element instead of a coordinate, which no pixel-based annotation tool can do.
- Keep the deck as one static page. Put the ink script in one shared file and include it from both the deck and the overlay.

---

## 7. Roadmap

Sizes are rough added lines: S under 50, M 50 to 250, L over 250.

### Tier 1: trustworthy stage, then the pointer

| # | Work | Size | Done when |
|---|---|---|---|
| 1 | Lay out previews at the projector's size | S | `geom.mjs`, updated to open both windows together, shows a max drift of 4 px or less |
| 2 | Send video keys to the projector; fix `w` in the presenter | S | `p`, `r`, `m` change only the audience video |
| 3 | `seq` on every message; keep the timer across reloads | S | One state change is applied once |
| 4 | Sleep assertion, display ID tracking, hot-plug recovery | S | Unplug and replug mid-talk recovers without input |
| 5 | `StageScene`, curtain on `b` and `.` | M | Clicking a laptop app leaves the projector unchanged |
| 6 | Laser with fading ink, and spotlight, in the deck | M | Works in DeckStage and in two plain browser windows |

Item 1 must come before item 6. Items 2 to 4 are independent.

### Tier 2: live demos

| # | Work | Size |
|---|---|---|
| 7 | Overlay panel and hotkeys for external apps | M |
| 8 | Warm web demo, snapshot mirror, fallback video | M |
| 9 | Persistent pen and highlighter, undo, clear | M |
| 10 | Next build step, pace indicator, wall clock | S |
| 11 | Click a figure element to spotlight it | S |

### Tier 3: only if rehearsal shows a need

| # | Work | Size |
|---|---|---|
| 12 | iPad companion over LAN, after the Sidecar test | L |
| 13 | Rehearsal log that proposes slide budgets | S |
| 14 | Recorded ink replayed as a build step | M |
| 15 | Ink included in PDF export | S |

### What not to build

- **A magnifier.** It needs Screen Recording. Use `brew install --cask microsoft/sysinternalstap/zoomit`, or the built-in [macOS Zoom](https://support.apple.com/guide/mac-help/mchl779716b8/mac).
- **Anything that needs Accessibility or Input Monitoring.**
- **A drawing toolbar on the projector.** Controls belong on the laptop and the keyboard.
- **Text boxes, stickers, many colors, or shape recognition.** Four inks, an arrow and a box are enough.
- **A move to Slidev or reveal.js.** We would trade our layout control and native stage for features that fit in a few hundred lines.
- **Electron, OBS or a cloud relay.** More to fail on stage, with no gain in the room.
- **Screen recording inside DeckStage.** The venue or ZoomIt can do it.
- **A general slide framework.** Extract shared parts when a second deck needs them.

---

## 8. Still unverified

| Question | How to settle it |
|---|---|
| Does a transparent `WKWebView` in the panel composite cleanly and take the first click? | Spike before item 7 |
| Do hotkeys arrive while a fullscreen browser has focus? | Same spike |
| Is snapshot mirroring cheap for a busy WebGL demo? | Run `snap.swift` against Flea Circus |
| Does Pencil pressure reach a web view over Sidecar? | Try it with an iPad |
| Do the geometry results hold in WebKit? | I measured Chromium only; repeat in DeckStage |
| Does the menu bar really cover the stage when focus is lost? | Two displays; click another laptop app |

This Mac had one 1080p, 60 Hz display attached, so I tested nothing on two physical displays or at 120 Hz.

---

## 9. Addendum: Nathan Lambert's Colloquium (`natolambert/colloquium`)

Audited directly from source ([github.com/natolambert/colloquium](https://github.com/natolambert/colloquium), ~10.7k LOC Python + vanilla JS/CSS). Colloquium and our stack are near-exact **complementary halves**:

- **Where we lead (protect this):** Colloquium has no native macOS zero-chrome stage (`DeckStage.app`), no synced dual-display Presenter Console (`<!-- notes: -->` only exports to PPTX), no laser/ink/spotlight, no synced light/dark theme toggle, and uses a standard Inter/Markdown layout rather than our Longhand editorial typography + choreographed multi-step SVG figures.
- **Where Colloquium leads for research talks (worth borrowing):**
  1. **Appendix slides excluded from `{N}` & progress bar (`after: references`):** Backup/Q&A slides render after the main deck as `31/30`, keeping the progress bar full at slide 30 so audiences don't think you are behind schedule.
  2. **Click-to-zoom dense figures (`image_zoom`):** FLIP-zooms a clicked figure's actual rendered picture rect (accounting for `object-fit: contain`) to fill the screen; any key or second click closes it. Pairs cleanly with Presenter Mode click-to-zoom on projector.
  3. **Numeric slide jump (`1` `4` → Slide 14) + two-axis arrows:** Typing digits when no draw tool is active jumps directly to that slide (fully revealed) after 700 ms or `Enter`; `Up`/`Down` skip whole slides while `Left`/`Right` step fragments.
  4. **Iframe keyboard relay & focus recovery:** Same-origin iframes relay keydowns back to the deck; cross-origin iframes blur on focus so live embeds never swallow clicker keys.
  5. **1-click "Copy slide as 2× PNG" + auto `share-image` OG card:** Client-side `<foreignObject>` SVG → 2× Canvas → Clipboard PNG (with font subsetting & WebKit double-draw fix), plus CLI capture of Slide 1 as `<deck>-share.png`.
  6. **Research content primitives:** `.bib` citations (`[@key]` linking to an auto-generated References slide of cited works only), floating per-slide footnotes (`^[...]` / `<!-- footnote: -->`), auto-scaling display math (`colloquiumFitDisplayMathIn` for KaTeX), `conversation` LLM transcript blocks with model tags, and `<!-- figure-title: heading -->` to retitle exported SVGs (`<text data-role="title">`) directly from the slide heading without re-running matplotlib.
  7. **Chapters, chapter progress bar & self-highlighting `toc`:** Collapsible chapters in the slide picker, optional subtle chapter track (`chapter: none` skips dramatic statement slides), and repeating agenda slides that dim non-current chapters.
  8. **Conference PPTX/Google Slides escape hatch (`only: html` / `only: pptx`, `pptx_template.py`, `pptx_diagram.py`, `--google-slides resize|tile`):** Measures HTML/SVG diagrams in headless Chromium and reconstructs editable PPTX shapes with Morph/Magic Move transitions, resizes/tiles images ≤2000 px so Google Slides doesn't blurry-downsample them, and fixes `python-pptx`'s missing `<p:notesMasterIdLst>` bug that makes Keynote reject exported `.pptx` files.
  9. **Fast AI visual QA capture & PDF gotcha:** One headless Chrome `--print-to-pdf` launch + Ghostscript (`gs`) PNG split for rapid per-slide agent review — while deliberately keeping Ghostscript PDF compression **off** by default because GS 10.x breaks ICC color profiles in Apple Preview/Safari.
