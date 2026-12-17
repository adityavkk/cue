// slides.mjs: the deck's content, in order. Each slide is { html, css }.
import * as wake from "./figures/wake.mjs";
import * as storyboard from "./figures/storyboard.mjs";
import * as layers from "./figures/layers.mjs";
import * as meadow from "./figures/meadow.mjs";
import * as fence from "./figures/fence.mjs";
import * as er from "./figures/er.mjs";
import * as stack from "./figures/stack.mjs";
import * as sys from "./figures/system.mjs";
import * as declare from "./figures/declare.mjs";
import * as caps from "./figures/capabilities.mjs";
import * as lineage from "./figures/lineage.mjs";
import * as strips from "./figures/strips.mjs";

const recipe = (items) =>
  `<div class="recipe"><b>Built from</b>${items.map((t, i) => `<span${i === 0 ? ' class="k"' : ""}>${t}</span>`).join("")}</div>`;

const eyebrow = (...parts) =>
  `<p class="eyebrow">${parts.map((p) => `<span>${p}</span>`).join('<span class="sep">·</span>')}</p>`;

// A wide figure under a title band.
const stageSlide = ({ eb, title, lede = "", fig, qual = "" }) => ({
  html: `<section class="slide c-stage">
<div class="head"><div>${eyebrow(...eb)}<h2>${title}</h2></div>${lede ? `<p class="lede">${lede}</p>` : ""}</div>
<div class="body">${fig.svg}${qual ? `<p class="qual">${qual}</p>` : ""}</div>
${fig.recipe ? recipe(fig.recipe) : ""}
</section>`,
  css: fig.css,
});


const section = (eb, title, lede) => ({
  html: `<section class="slide c-section">${eyebrow(eb)}<h2>${title}</h2><p class="lede">${lede}</p></section>`,
});
const plain = (cls, inner, css = "") => ({ html: `<section class="slide ${cls}">${inner}</section>`, css });
const liveEmbed = ({ eb, title, url, hint = "Full-bleed embedded webpage. Hover top-right (or Cmd+[ / Cmd+] in DeckStage) to step slides." }) => ({
  html: `<section class="slide c-embed">
<div class="embed-placeholder">${eyebrow(...eb)}<h2>${title}</h2><p class="embed-url">${url}</p><p class="embed-hint">${hint}</p></div>
<iframe class="embed-frame" data-src="${url}" title="${title.replace(/<[^>]+>/g, "")}" allow="fullscreen; clipboard-write"></iframe>
</section>`,
});
const head = (eb, title, lede = "") => `<div class="head"><div>${eyebrow(...eb)}<h2>${title}</h2></div>${lede ? `<p class="lede">${lede}</p>` : ""}</div>`;

const cover = plain("c-cover", `<div class="art">${sys.cover}</div>
${eyebrow("References", "Decks", "Diagrams")}
<h1>Diagrams that <em>explain the mechanism</em>.</h1>
<p class="lede">A design reference for technical figures: one palette, a small object vocabulary, line weights that mean something, and motion that shows cause.</p>
<p class="meta">→ to advance · g for overview · t for dark</p>`);

const principles = plain("c-stage", head(["Principles"], "Five rules <em>behind every figure</em>.") + `<div class="body"><div class="cards n5">
<div class="card"><span class="n">01</span><h3>Draw the mechanism</h3><p>Show the thing that makes the claim true: the log, the gate, the fence. Not boxes named after teams.</p></div>
<div class="card"><span class="n">02</span><h3>Organized detail</h3><p>Dense is fine when it is grouped, aligned and labelled where it sits. Remove noise, not marks.</p></div>
<div class="card"><span class="n">03</span><h3>Weight is meaning</h3><p>One heavy route per step. One key boundary. Hairlines for everything that only separates.</p></div>
<div class="card is-key"><span class="n">04</span><h3>Motion shows cause</h3><p>Clicks for order and change. One thing moves at a time, in causal order. Base styles are the final frame.</p></div>
<div class="card"><span class="n">05</span><h3>Colour never alone</h3><p>A tick has a word. A refusal is red only where it is refused. Spark appears once, never as text.</p></div>
</div></div>`);

const tokens = plain("c-stage", head(["System", "Palette + type"], "One hue, <em>a closed palette</em>.", "Every colour is a token with a light and a dark value, so figures flip with the theme. Press <code>t</code>.") + `<div class="body">${sys.palette}</div>`);
const vocabSlide = plain("c-stage", head(["System", "Objects"], "A small vocabulary, <em>used everywhere</em>.", "Readers learn a shape once. A hexagon is always an agent; a heavy frame always refuses something.") + `<div class="body">${sys.vocab}</div>`);
const linesSlide = plain("c-stage", head(["System", "Line roles"], "Nine strokes, <em>nine meanings</em>.") + `<div class="body">${sys.lines}</div>`);

const motionSlide = plain("c-aside", `<div class="head">${eyebrow("System", "Motion contract")}<h2>Click for <em>cause</em>, not for decoration.</h2>
<p class="lede" style="font-size:17px">Click through the demo. Each click is one causal beat; inside a beat, an arrow grows from its tail and the label lands when it arrives.</p></div>
<div class="body" style="gap:22px">${sys.motion}
<pre class="code"><span class="c">&lt;!-- one empty marker per click, first in the SVG --&gt;</span>
<span class="k">&lt;g class="fragment f1"&gt;&lt;/g&gt;</span>&lt;g class="fragment f2"&gt;&lt;/g&gt;
<span class="c">&lt;!-- a later sibling per step; hidden while pending --&gt;</span>
&lt;g class="st s1"&gt;
  &lt;path class="l-route <span class="h">a-draw</span>" pathLength="1" style="<span class="h">--d:0s;--t:.4s</span>"/&gt;
  &lt;g class="<span class="h">a-fade</span>" style="--d:.4s"&gt;…label…&lt;/g&gt;
&lt;/g&gt;</pre></div>`);

const anatomy = plain("c-stage", head(["Build", "Anatomy"], "Every figure is <em>a generator</em>.", "Figures are written in JavaScript and compiled to inline SVG. Tokens style them; the kit gives geometry and timing.") + `<div class="body"><div class="cards n3">
<div class="card"><span class="n">src/kit.mjs</span><h3>Geometry + motion</h3><p><code>agent()</code> <code>log()</code> <code>route()</code> <code>headed()</code> <code>crow()</code> <code>chip()</code> <code>pill()</code>. <code>seq()</code> gives each element its start time; <code>kf()</code> compiles timed autoplay tracks into keyframes.</p></div>
<div class="card is-key"><span class="n">assets/dg.css · motion.css</span><h3>Grammar + gates</h3><p>Type roles <code>t-*</code>, objects <code>o-*</code>, lines <code>l-*</code>. Motion runs only on an active slide moving forward, or on the step just revealed. Reduced motion and print get the final frame.</p></div>
<div class="card"><span class="n">src/figures/*.mjs</span><h3>One file per figure</h3><p>Each exports <code>{ svg, css, recipe }</code>. Draw at 1:1 with the 1280×800 stage so label sizes are literal. <code>node src/build.mjs</code> writes <code>index.html</code>.</p></div>
</div>
<pre class="code" style="margin-top:18px"><span class="k">const</span> tl = seq(0);
step(1, tl.draw(headed(route([[80,150],[208,150]]), 7))   <span class="c">// arrow grows; next starts when it lands</span>
      + tl.show(pill(144, 128, <span class="s">"request"</span>)))             <span class="c">// label fades in where the arrow arrived</span></pre></div>`);

const checklist = plain("c-stage", head(["Build", "Checklist"], "Before a figure <em>ships</em>.") + `<div class="body"><div class="cards n2">
<div class="card"><h3>Reads</h3><p>The title states the claim; the figure proves it. Labels sit on their referents. Smallest text is 12px at 1280×800. Anything illustrative says so under the figure.</p></div>
<div class="card"><h3>Weighs</h3><p>One key boundary and one active route per step. Spark once. Red only for refusals. Every tick and cross has a word beside it.</p></div>
<div class="card"><h3>Moves</h3><p>Each click is one causal beat. Arrows are a single stroke with their head, drawn tail to head. Going back hides the step at once; arriving backwards shows the final frame.</p></div>
<div class="card"><h3>Survives</h3><p>Light and dark from the same tokens. Reduced motion, print and no-JS all show the finished figure. No horizontal scroll at phone width.</p></div>
</div></div>`);

const end = plain("c-section", `${eyebrow("Fin")}<h2>Draw the mechanism. <em>Let it move.</em></h2><p class="lede">Source: <code>decks/diagrams/src</code>. Copy <code>kit.mjs</code> and the three stylesheets to start a new deck.</p>`);

export const slides = [
  cover,
  principles,
  section("Part 01", "The <em>system</em>", "Palette, type roles, objects and line roles. Small, closed, and used the same way everywhere."),
  tokens,
  vocabSlide,
  linesSlide,
  motionSlide,
  section("Part 02", "The <em>archetypes</em>", "Ten figure types worth copying, each with the recipe it is built from."),
  stageSlide({
    eb: ["Mechanism", "Autoplay"],
    title: "Ten messages arrive. <em>One wake goes out.</em>",
    lede: "A timed sequence plays once on arrival. One route is live at a time, and a phase rail names each beat as it lands.",
    fig: wake,
  }),
  stageSlide({
    eb: ["Storyboard", "3 clicks"],
    title: "Each worker keeps to itself. <em>A supervisor restarts it.</em>",
    lede: "Same objects, same places, three panels. The eye reads only what changed.",
    fig: storyboard,
  }),
  stageSlide({
    eb: ["Boundaries", "2 clicks"],
    title: "On the laptop, <em>three layers</em>.",
    lede: "Nested frames are enforcement boundaries. Checks sit on the borders, and the one refusal happens where it is refused.",
    fig: layers,
  }),
  stageSlide({
    eb: ["Illustration", "Procedural"],
    title: "Share the roots, <em>keep the flowers</em>.",
    lede: "A seeded meadow makes the scale argument without a number. The named few root into one shared band.",
    fig: meadow,
    qual: "<b>Illustrative.</b> Names are examples; the flower count suggests scale, not a forecast.",
  }),
  stageSlide({
    eb: ["Timeline", "Failure case"],
    title: "A stale worker <em>cannot write</em>.",
    lede: "Swimlanes put time on the x axis. The failure gets its own click, and the refusal sits on the fence with its reason.",
    fig: fence,
  }),
  stageSlide({
    eb: ["Doors + fleet", "5 clicks"],
    title: "Declare an <em>agent</em>.",
    lede: "Each request leaves its door as a card, holds, then folds into the agent it creates. On the last click the whole fleet fills in a wave.",
    fig: declare,
    qual: "<b>Illustrative.</b> Tenants, agents and the SDK are examples.",
  }),
  stageSlide({
    eb: ["Capability cells", "Ports"],
    title: "Encapsulate a domain. <em>Let it improve.</em>",
    lede: "Each capability is a cell with a lid and named ports. Clients link to ports, never to the inside; feedback is always the last port.",
    fig: caps,
    qual: "<b>Illustrative.</b> Clients, harnesses and domains are examples.",
  }),
  stageSlide({
    eb: ["Ribbons", "Autoplay"],
    title: "Ask for the metric. <em>Keep its definition.</em>",
    lede: "Tangled ribbons collapse into one governed ribbon, which meets each check in turn. The answer comes back with its receipt.",
    fig: lineage,
    qual: "<b>Illustrative figures,</b> not measured results.",
  }),
  stageSlide({
    eb: ["Entity model", "Crow's foot"],
    title: "Six nouns describe <em>every agent</em>.",
    fig: er,
  }),
  stageSlide({
    eb: ["Architecture", "Status overlay"],
    title: "One platform, <em>shared capabilities</em>.",
    lede: "The same L-1 stack twice: first the shape, then a sticker per card. Stickers pair a word with the dot.",
    fig: stack,
    qual: "<b>Illustrative.</b> Dates and status are examples of the overlay, not a roadmap.",
  }),
  liveEmbed({
    eb: ["Live embed", "Full-bleed iframe"],
    title: "Embed a <em>live webpage</em> edge to edge.",
    url: "https://fleacircus.dev",
  }),
  section("Part 03", "Process <em>strips</em>", "One engine, six columns, two domains, three acts. Dots are work; density is time. The columns never move, so the acts read as one story."),
  stageSlide({
    eb: ["Strip", "Act 1 · then"],
    title: "The context lived in <em>people's heads</em>.",
    lede: "A person in every column. Dots flow slowly and evenly, the trusted shelf is kept by hand, and the team remembers.",
    fig: { ...strips.k1, css: strips.css + strips.k1.css, recipe: ["six fixed columns", "density = time", "curtain opens by column", "two-lane resolve", "loop under the card"] },
    qual: "<b>Illustrative.</b> Names and steps are examples.",
  }),
  stageSlide({
    eb: ["Strip", "Act 2 · now"],
    title: "Searching everything isn't <em>knowing what's true</em>.",
    lede: "One agent rides every step and it looks done. Then a loupe walks the strip and the truth replaces the claim, column by column.",
    fig: { ...strips.k2, recipe: ["rail: one agent, every step", "two layers: looks done / truth", "loupe wipes left to right", "red dots = wrong turns", "claim struck, verdict lands"] },
    qual: "<b>Illustrative.</b>",
  }),
  stageSlide({
    eb: ["Strip", "Act 3 · next"],
    title: "A shared index that <em>learns where things live</em>.",
    lede: "The same strip under a lid with ports. Feedback rides the loop three times; each pass removes mistakes and moves people onto the loop.",
    fig: { ...strips.k3, recipe: ["lid + ports over the strip", "stations of agents", "feedback token rides the loop", "3 passes tick the indicators", "touch points 5 › 3 › 1"] },
    qual: "<b>Illustrative.</b> Counts show the shape of improvement, not measurements.",
  }),
  stageSlide({
    eb: ["Strip", "Same engine, new domain"],
    title: "People ran every step, <em>and kept it working</em>.",
    lede: "Swap the content table and the identical strip tells the data-analysis story. Same columns on screen, so the series reads as one.",
    fig: { ...strips.a1, recipe: ["one engine, any domain", "content is a table", "tile: what the line ships", "readers fan from the output"] },
    qual: "<b>Illustrative.</b>",
  }),
  stageSlide({
    eb: ["Strip", "Act 2, data"],
    title: "Everyone can do it all now. <em>Or so it seems</em>.",
    fig: { ...strips.a2, recipe: ["same act, same beats", "different verdict table", "errors cascade left to right"] },
    qual: "<b>Illustrative.</b> Errors cascade: wrong data leads to the wrong source, and good SQL on it is still wrong.",
  }),
  section("Part 04", "<em>Build</em> your own", "How figures are made, and what to check before they go in front of a room."),
  anatomy,
  checklist,
  end,
];
