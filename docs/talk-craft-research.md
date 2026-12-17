# Conference Talk Craft Research: What Makes a Talk "Super Green"

Reusable reference synthesized from **swyx's `ai.engineer/talks` Knowledge Atlas** (1,557 talks, 30 Editor Picks, 4 Tier-3 `◆◆◆` breakouts across 2023–2026), `swyx.io/cfp-advice` (*How to Thought Lead*), QCon Program Committee **Super Green** criteria, **Bryan Cantrill**, **Rich Hickey**, **Bret Victor**, **Patrick Winston**, **Dex Horthy**, and **Zach Holman**.

---

## Part 1: Curated Speaker Study List (What to Steal From Each)

### A. Systems Storytellers & Structural Masters
1. **Bryan Cantrill (Oxide)** — *Platform as a Reflection of Values* (Node Summit), *Oral Tradition in Software Engineering* (Monktoberfest)
   - **Steal:** Elevate architecture to values, history, and human reality. Never read a feature list. Anchor modern systems in 30 years of CS history, expose the *competing tensions* every platform must pick a side on, set intellectual "traps" that expose industry hypocrisy, and mix biting wit with hard-won operational scars. Zero corporate sanitize-speak.
2. **Rich Hickey** *(explicitly cited by swyx)* — *Simple Made Easy*, *The Value of Values*
   - **Steal:** Deconstruct conflated buzzwords into clean, orthogonal primitives. Senior engineers love watching someone take a muddy word ("agent platform," "orchestration," "memory") and cleave it into two crisp concepts they can never unsee.
3. **Bret Victor** *(explicitly cited by swyx)* — *Inventing on Principle*
   - **Steal:** Show the compelling future *early*, then reveal the principle that unlocks it. Do not make the audience wait 35 minutes for the payoff — give an early glimpse of what changes when an org can summon agents on demand, then unpack the machinery.
4. **Patrick Winston (MIT)** — *How to Speak*
   - **Steal:** Four mechanical habits for a 50-minute room:
     1. **Empowerment Promise** in the first 60 seconds (skip the weak opener joke and skip the bio slide).
     2. **Cycle** the core thesis 2–3 times from different angles so anyone who zones out catches back up.
     3. **Build a Fence** explicitly contrasting your claim with adjacent talks/ideas in the conference.
     4. **Verbal Punctuation** to clearly signpost transitions between acts.

### B. Swyx's Verified `ai.engineer/talks` Breakouts & QCon Regulars
5. **Dex Horthy (HumanLayer)** — *12-Factor Agents* & *Context Engineering for Complex Codebases* ("No Vibes Allowed") *(two Tier-2 Editor Picks)*
   - **Steal:** Borrow a beloved systems mental model (Heroku's 12-Factor App) + coin memorable failure names (*"vibes-based engineering," "the dumb zone"*) that get quoted in Slack and HN for months.
6. **Sean Grove (OpenAI)** — *The New Code: Specifications as the Source of Truth* *(Tier-3 `◆◆◆`)*
   - **Steal:** One lethal, tweetable mental-model inversion — e.g., keeping generated code while throwing away prompts is *"shredding your source code and very carefully version-controlling the binary."*
7. **Barry Zhang & Mahesh Murag (Anthropic)** — *Don't Build Agents, Build Skills Instead* *(Tier-3 `◆◆◆`)* & *Building Effective AI Agents*
   - **Steal:** Contrarian restraint + one razor-sharp taxonomy boundary that pushes *against* hype (the cadence behind *"Don't Build Agents, Summon Them"*).
8. **Jake Nations (Netflix)** — *The Infinite Software Crisis* *(Tier-2)*
   - **Steal:** Name the unnamed anxiety in the room (Cantrill-adjacent historical framing applied to AI-generated complexity).
9. **Ryan Lopopolo (OpenAI)** — *Harness Engineering: How to Build Software When Humans Steer, Agents Execute* *(Tier-2, 46 min)*
   - **Steal:** Codify an emerging discipline at QCon depth rather than touring a product.
10. **Simon Willison** — *2025 in LLMs so far, illustrated by Pelicans on Bicycles* *(Tier-2)*
    - **Steal:** One recurring, concrete, slightly funny signature artifact that makes abstract capability shifts unmistakable.
11. **Nick Nisi (WorkOS)** — *How I deleted 95% of my agent skills* *(Tier-2)* & **Philipp Schmid** (*"I deleted 90% of my harness"*)
    - **Steal (with warning):** Concrete subtraction stories crush it — *but* "I deleted 90% of my harness" is now a known 2026 trope. Use subtraction as *part* of your proof, not the entire punchline.
12. **Yegor Denisov-Blanch (Stanford)** (*100k Devs Study*), **Sayash Kapoor** (*Building & Evaluating AI Agents*), **Mario Zechner** (*Building pi in a World of Slop*), **Jason Liu** (*Pydantic is all you need*) *(all Tier-2)*
    - **Steal:** Honest denominators, anti-slop engineering craft, and unapologetic taste.
13. **Charity Majors (Honeycomb)** & **Will Larson (StaffEng)** *(QCon / Staff+ regulars)*
    - **Steal:** Zero hero-mythos, give failures equal billing with wins, and show how a low-level technical primitive solves an *organizational* failure loop.
14. **Zach Holman & swyx** *(Slide Craft Discipline)*
    - **Steal:** Large high-contrast typography, zero bullet walls, clean custom diagrams designed to be photographed from row 12.

---

## Part 2: The 7-Rule "Super Green" Talk Playbook

1. **Win the Schedule Scan (swyx's #1 Rule):** Your title is 2× as important as your abstract. Short, opinionated, contrarian, or framework-named titles crush generic `X: Y at Scale` titles.
2. **Empowerment Promise + Early Glimpse in Minutes 0–3 (Winston + Victor):** Skip the bio slide and forced joke. Minute 0–1 states what the audience will walk out able to decide; Minute 1–3 gives the vivid early glimpse so they *feel* the possibility before any architecture boxes appear.
3. **"Better Facts" + One Unforgettable Inversion (swyx + Grove + Cantrill):** People remember talks because the speaker brought *better facts* and one hallway-repeatable inversion (e.g., *"Workflows are depreciating assets; primitives are compounding ones"* or *"An agent platform is not chatbot hosting — it is an operating system for bounded delegation"*).
4. **Name Your Primitives + Name the Failure Modes + 3–5 "Hero Slides" (Horthy + Hickey + Holman/swyx):** Stick to 4–5 crisp primitives (never 14) and 2–3 recognizable anti-patterns (*micro-agent sprawl*, *harness ossification*, *LGTM surrender*). Design 3–5 hero slides people will raise their phones to photograph and share on X/Slack.
5. **Build a Fence Against Neighboring Talks (Winston):** Explicitly calibrate what your talk *is* and *isn't* doing relative to adjacent conference sessions. Senior practitioners respect sharp scoping immediately.
6. **Give Equal Billing to One Real Scar & Honest Denominators (QCon + Majors + Cantrill):** QCon votes flip from **Green → Super Green** when you show where an appealing architecture *broke* — with real denominators and surgical attribution separating firsthand scars from public industry convergence.
7. **Gary Provost Rhythm & Strong Closing Frame (swyx + Winston):** Vary pace and sentence length across the arc (punchy claims → deep zoom into one spine example → honest scar → zoom out). Never end on a limp `"Thanks, any questions?"` — leave your single screenshot-worthy summary / Monday-morning filter slide on screen throughout Q&A.

---

## Part 3: Deck Reviewer Subagent Personas & Evaluation Rubric

When reviewing slide decks (in addition to visual craft, typography, layout, and slop checks), have reviewer subagents assume these complementary lenses and flag concrete slide-level fixes:

| Reviewer Lens | Core Question to Grade the Deck Against | Red Flags to Catch Immediately |
|---|---|---|
| **Patrick Winston (Structure & Room Mechanics)** | Is there a sharp **Empowerment Promise** in the first 60s? Does the thesis **cycle** cleanly 2–3 times? Is there an explicit **Fence** against adjacent talks and clear **Verbal Punctuation** between acts? Does Q&A hold on a strong takeaway slide? | Bio/resume opener; flat slide transitions; no explicit scope boundary; weak `"Questions?"` closing slide. |
| **Bryan Cantrill (Values, Tension & Anti-Slop)** | Does the deck expose real engineering *tensions* and historical continuity instead of reading like a vendor feature tour? Is there zero corporate sanitize-speak and at least one honest operational scar? | Generic consultant/AI-slop phrasing ("unlock value," "empower teams"); bloodless happy-path-only claims; hiding where appealing designs break. |
| **Rich Hickey (Primitive Clarity)** | Does each core slide cleave conflated buzzwords into clean, orthogonal primitives you can't unsee? Are concepts crisp rather than bloated lists? | Muddy overloaded terms ("orchestration," "platform," "memory") left unsplit; >5 buckets per framework; mixing concerns on one diagram. |
| **Bret Victor & Simon Willison (Early Glimpse & Concrete Artifact)** | Does the audience *see and feel* what becomes possible early (before the architecture boxes), anchored in one unforgettable, concrete, slightly delightful artifact? | 15+ minutes of abstract framing before showing something tangible; abstract boxes without a single concrete recurring spine. |
| **Dex Horthy & Sean Grove (Quotability & Inversion)** | Are there 1–2 lethal hallway-repeatable mental-model inversions and sharp, memorable names for failure modes? | Forgettable descriptive titles ("Architecture Overview", "Key Challenges"); zero quotable contrast lines; stale tropes used as the sole punchline. |
| **swyx & Zach Holman (Better Facts & Row-12 Photography)** | Does every claim earn its slide with *better facts* (honest denominators, crisp attribution)? Are there 3–5 unmistakable **hero slides** readable and photographable from row 12? | Bullet walls; >30–40 words on a visual slide; tiny labels; unattributed or denominator-free metrics; too many words competing with the speaker's voice. |
