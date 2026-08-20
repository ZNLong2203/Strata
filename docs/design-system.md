# Design system

## Rule one

> **Hide the tree. Show the drill.**

The obvious build of this product renders the 60-node prerequisite graph and looks
impressively technical while being useless — our first prototype did exactly that, and
testers closed the tab. The graph is server-side machinery.

The learner sees three things, all of them immediately legible:

1. one question at a time, full width
2. a depth gauge falling, labeled by **grade level**
3. a result that is a five-line vertical list, not a tree

The full graph appears in exactly two places: the teacher view, and a "technical view"
toggle for the curious.

## Palette

A stratigraphic cross-section. The surface is recent — cool, sharp. Depth is old — warmer,
grainier, like sediment. The fracture glows through the layers.

```css
--bg-void:    #07090E;   --strata-0: #1E2636;   /* recent */
--bg-panel:   #0E121B;   --strata-2: #2A2A35;
--bg-raised:  #151B27;   --strata-5: #402E1F;   /* oldest */

--fracture:   #FF5A36;   /* the break        */
--drill:      #F5A623;   /* the bit          */
--healed:     #3DDC97;   /* sealed           */
--ink:        #ECEFF6;   --ink-muted: #8C96AC;
```

`--fracture` appears on exactly one element per screen. Not on buttons, not on form errors.
The scarcity is what gives it weight.

## Type

| Role | Face |
|---|---|
| Display | Bricolage Grotesque (variable) |
| Body | Inter |
| Data, grade labels | JetBrains Mono |

Depth readouts are set very large — `clamp(3rem, 8vw, 6rem)` — with the variable axis pulled
toward condensed. The number is the protagonist of the scan screen, not the question.

## Motion

| Event | Treatment | Duration |
|---|---|---|
| Drill descends a layer | slide + 2px lateral shake + rock dust | 700ms |
| Grade label changes | old digit up and out, new digit in | 300ms |
| Fracture found | 80ms white flash → crack propagates → aftershake | 1.1s |
| Damage chain reveals | rows appear **bottom to top**, 180ms apart, light running up the spine | 1.2s |
| Layer seals | crack closes, `--fracture` → `--healed` | 600ms |

`prefers-reduced-motion` disables shake and particles and keeps the fades.

## Simulation registry

Repair steps use hand-built interactive components. The model selects a template and fills
its parameters — it never generates code.

| Key | Teaches | Interaction | Built |
|---|---|---|---|
| `fraction-bar` | a fraction is a division | drag the number of sharers; `3/4` and `3 ÷ 4` update together | ✅ |
| `number-line` | negatives, absolute value, reciprocals | drag a point; input, output and the arrow between them | ✅ |
| `stack-frames` | recursion, scope, the call stack | step forward and back; frames push, pause and unwind | ✅ |
| `name-binding` | "a variable is a box" | point names at values; two names can land on one | ✅ |
| `none` | — | the reframe and the check stand alone | ✅ |

`none` is a real option, not a fallback. Late-curriculum and procedural ideas — the chain
rule, limits, integration by parts — have no honest manipulative in this catalogue, and
forcing one on them teaches the wrong intuition and reads as padding. The author declines
for those and reaches for a simulation everywhere it plausibly fits. Getting that balance
right took two passes: the first version could not decline at all and put a number line
under integration by parts; the second could, and started declining on unit fractions,
which a fraction bar fits perfectly.

Every simulation obeys three contracts:

1. **Something must be draggable.** No Play button. The learner's hand moves.
2. **Two representations, visibly linked** — the picture and the notation change together.
   This is the actual pedagogical mechanism, not decoration.
3. **It accepts a `misconceptionId`** and highlights precisely where that misconception
   breaks down. The simulation targets the wrong idea the learner just revealed, rather than
   illustrating the concept in general.

## Predict, then observe

Sliders stay locked until the learner commits to a prediction:

> *If we go from 3 sharers to 6, does each person get more or less?*

Being wrong on purpose is where the learning happens. Twenty lines of code, and it is the
difference between a toy and a lesson.

## Accessibility

Contrast ≥ 4.5:1 throughout. State is never carried by color alone — the fracture has an
icon and a label as well as a hue. Full keyboard navigation on probes (`1`–`4` to choose,
`Enter` to commit). `prefers-reduced-motion` respected.
