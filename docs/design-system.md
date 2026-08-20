# Design system

## Rule one

> **Hide the tree. Show the drill.**

The obvious build of this product renders the 60-node prerequisite graph and looks
impressively technical while being useless — our first prototype did exactly that, and
testers closed the tab. The graph is server-side machinery.

The learner sees three things, all immediately legible:

1. one question at a time, full width
2. a core log filling in beneath them, labelled by **grade**
3. a result that is a five-line vertical chain, not a tree

## Rule two

> **It is printed, not lit.**

The reference is a 1960s geological survey sheet: buff stock, a handful of flat spot inks,
heavy rules, engineered labels, halftone where a solid would be too loud. That is not a
mood board — it is the subject's own visual world. Stratigraphic cross-sections have been
drawn this way for a century, so the drill and the fracture belong on the page rather than
being decoration laid over a generic theme.

The first build was obsidian-dark, and it was half right. Dark suited the drilling — you
are underground, there is drama, the fracture glows. It actively fought everything after
it. Repair is ten minutes of reading, thinking and dragging, and that is not work to do on
black; the palette was quietly telling a student "this is an analysis tool" when it needed
to say "sit down and work". One world, warm, readable for an hour.

## Palette

```css
--paper:        #E9E3D5   /* survey stock          */
--paper-raised: #F3EEE2   /* lifted panels         */
--paper-deep:   #DED6C4
--rule:         #1A1714   /* print black           */
--hairline:     #BDB4A0   /* borders only, never text */

--ink:          #1A1714   /* 13.95:1 on paper */
--ink-mid:      #56504A   /*  6.21:1 */
--ink-faint:    #6B645C   /*  4.56:1 */

--rust:         #995332   /*  4.51:1 */
--moss:         #596A4E   /*  4.56:1 */
--fracture:     #BD321E   /*  4.51:1 — one element per screen, no more */
--healed:       #35674A   /*  5.14:1 */
--ochre:        #C9A227   /*  fills and rules only — 1.89:1, never type */
```

Every ink value above clears 4.5:1 on the paper ground. That is checked rather than
eyeballed, and it changed three of them: the colours a survey sheet actually prints are
too light for small type, and this palette carries uppercase mono labels almost
everywhere. `--ochre` did not survive as a text colour at all and is now fills only.

### The stratigraphic ramp

```
--bed-12 #CCD4D9   pale slate — recent
--bed-11 #BFC8C4
--bed-10 #C5C6AB
--bed-9  #CFC195
--bed-8  #D4B480
--bed-7  #CB9C6D
--bed-6  #C0865B
--bed-5  #AF714E
--bed-4  #985B40   deep ochre-brown — ancient
```

Cool and pale at the surface, warm and dark with age — the convention a real survey sheet
uses, which is why the core log needs no legend. Bed labels sit in a paper chip rather than
directly on the bed: the deep units are dark enough that even near-black type falls under
4.5:1 on them, and a boxed symbol is how a real sheet tags a unit anyway.

## Type

| Role | Face | Why |
|---|---|---|
| Display | **Archivo** (variable width axis) | A grotesque built for signage and print; the width axis lets the depth numeral set condensed like a sheet number |
| Body | **Literata** | Drawn for long-form reading on screen. Repair steps are the longest text in the product |
| Labels, data | **Space Mono** | Its forms come from 1960s–70s monospace; uppercase and letterspaced, it is the survey-sheet caption voice |

## The sheet

Every screen sits in the same frame — a title block, the drawing, a legend strip, and
registration crosshairs at the corners.

```
 ✛ ────────────────────────────────────────── ✛
   STRATA                 Mathematics · Log 8406
 ══════════════════════════════════════════════
                                       ┌──────┐
   3/4 of a cake shared between 3.      │ 12 ▓ │
   How much does each person get?       │ 11 ▓ │
                                        │ 10 ▓ │
   ┌────────┐  ┌────────┐               │ 09 ▓ │
   │ 1  1/4 │  │ 2  1/3 │               │ 08 ▶ │
   └────────┘  └────────┘               │ 07   │
                                        │ 06   │
                                        └──────┘
 ──────────────────────────────────────────────
   ● Scan ── ○ Fracture ── ○ Repair ── ○ Prove
 ✛ ────────────────────────────────────────── ✛
```

Before this existed, each screen invented its own layout — a full-bleed hero here, a
two-column split there, a centred column somewhere else — so moving between them felt like
moving between three products, and nothing ever said where you were in the run. The legend
strip fixes the second half: a student who can see "Prove" waiting at the end knows this
finishes with the question they walked in with, which is worth knowing while answering
question four.

## Show the thing you are asking about

A probe that mentions a function, a loop or "the following code" carries that code, and the
question renders it above the options in a bordered monospace block. Without it the probe
measures the student's imagination — asking what happens when a recursive function hits its
base case, with no function on screen, has two students picturing two different functions
and answering about neither. 49 of 50 computer-science probes carry a snippet; none of the
84 mathematics probes do, because there is nothing to show.

## Print artefacts

Paper is not flat, and a light theme without texture reads as a repaint rather than a
choice. Two layers do the work: a faint fibre grain across the whole page, and a halftone
screen on anything that would otherwise be a solid block. Rules are 2px; hairlines 1px;
nothing is rounded.

## Core log

Drawn the way a real core log is drawn, because the convention already carries the meaning:

- **logged** — a bed you have drilled through, filled with its stratigraphic colour
- **shaky** — logged, but the answer there was wrong: overlaid with a dense halftone
- **bit** — where the drill is now, marked in the margin, pulsing
- **unlogged** — blank paper. You have not reached it
- **fracture** — a red break drawn across the bed
- **sealed** — repaired, ticked

## Motion

| Event | Treatment | Duration |
|---|---|---|
| Bit drops a bed | column shudder, 2px lateral | 550ms |
| Bed logged | fill transitions in | 500ms |
| Cuttings | ink flecks thrown up, settling under gravity | ~1s |
| Damage chain | rows appear **bottom to top**, 180ms apart | 1.2s |
| Bed sealed | fill holds, tick prints | 500ms |

Bottom-to-top on the damage chain matters. Revealing downward reads as the tool searching;
revealing upward reads as the damage spreading, which is what actually happened.

`prefers-reduced-motion` disables the shudder and the cuttings and keeps the fades.

## Simulation registry

Repair steps use hand-built interactive components. The model picks a key and fills its
parameters; it never generates code.

| Key | Teaches | Interaction | Built |
|---|---|---|---|
| `fraction-bar` | a fraction is a division | drag the number of sharers; `3/4` and `3 ÷ 4` update together | ✅ |
| `number-line` | negatives, absolute value, reciprocals | drag a point; input, output and the arrow between them | ✅ |
| `stack-frames` | recursion, scope, the call stack | step forward and back; frames push, pause and unwind | ✅ |
| `name-binding` | "a variable is a box" | point names at values; two names can land on one | ✅ |
| `none` | — | the reframe and the check stand alone | ✅ |

`none` is a real option, not a fallback. Late-curriculum and procedural ideas — the chain
rule, limits, integration by parts — have no honest manipulative in this catalogue, and
forcing one teaches the wrong intuition and reads as padding. Getting the balance right
took two passes: the first version could not decline at all and put a number line under
integration by parts; the second could, and started declining on unit fractions, which a
fraction bar fits perfectly.

Every simulation obeys three contracts:

1. **Something must be draggable or steppable.** No Play button. The learner's hand moves.
2. **Two representations, visibly linked** — the picture and the notation change together.
   This is the actual pedagogical mechanism, not decoration.
3. **It starts in the state that breaks the misconception** the learner just revealed.

## Predict, then observe

Controls stay locked until the learner commits to a prediction:

> *If we go from 3 sharers to 6, does each person get more or less?*

Being wrong on purpose is where the learning happens. Twenty lines of code, and it is the
difference between a toy and a lesson.

## Mathematics is typeset

Expressions are wrapped in `$…$` and rendered with KaTeX **on the server**, so a stacked
fraction reaches the browser as markup and none of KaTeX's 270kB does. Only the stylesheet
ships.

An earlier pass banned LaTeX outright and flattened `\frac{2}{5}` to `(2)/(5)` — correct at
the time, because nothing rendered it, and wrong the moment something did. A maths tool that
shows "(2)/(5) ÷ (3)/(4)" is asking to be taken less seriously than one that shows the
fraction, and that judgement is made in the first second. The 27 affected probes were
converted back mechanically rather than re-authored: the patterns were few and regular, and
every result was rendered before it was trusted.

Everything outside the delimiters is escaped and KaTeX runs with `trust: false`, because
these strings are written by a model. `.katex` is pinned to 1.08em rather than its default
1.21em, which is calibrated for KaTeX's own faces and overshoots against Literata.

## Waiting, going back, and failing

Every route has a loading state, and each one names the work rather than spinning. A blank
page mid-diagnosis is the worst thing to show: the reader cannot tell a slow database from a
broken product, so they refresh or leave. "Writing each step against the idea you revealed"
is a different four seconds from an unexplained wait.

**"I don't know" is an answer.** Without it the only honest option on a screen that hides
right-or-wrong is to guess, which puts noise into the one place the diagnosis cannot afford
it. Declared uncertainty is also *better* evidence than a wrong pick — a wrong
multiple-choice answer is consistent with a quarter-chance guess that missed, whereas
nobody declines to guess about an idea they hold. The engine reads it at a guess rate of
0.01 rather than 0.25, and measured on a live scan it moves P(hold) to 0.26 where a wrong
pick moves it to 0.48.

**Taking back an answer** is the back button that matters. The scan withholds right-or-wrong
feedback on purpose, which means a misclick is indistinguishable from a wrong answer
afterwards — so without an undo, one slip silently corrupts the diagnosis. It is a single
deleted row: state is replayed from the observation list, so removing the last one rewinds
the belief network, the posterior and the choice of next question exactly, with nothing to
keep in sync. Measured: entropy goes back from 3.44 to 4.20 and the same question is
offered again.

**Failures are answered in context.** The global boundary says something broke; the one
inside a run says the thing that actually matters there — your answers are safe, because the
scan is rebuilt from them rather than held in memory. The classroom boundary explains that
the cohort may simply not be seeded yet.

A session can now outlive the node it was aimed at, because graphs grow and near-duplicates
get merged away. That is a scan which can no longer be reconstructed rather than an error to
report, so it reads as "not found" and says why, instead of crashing halfway through
someone's diagnosis.

## Accessibility

Every text colour clears 4.5:1 on its ground, verified numerically. State is never carried
by colour alone — the fracture has a drawn break and a label as well as a hue. Full
keyboard navigation on probes (`1`–`4` to choose, `Enter` to commit). Range inputs are
restyled but remain native inputs, so they keep their keyboard behaviour and ARIA roles.
`prefers-reduced-motion` respected.
