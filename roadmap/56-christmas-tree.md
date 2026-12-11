# 56 · A Christmas tree with warm lights in the living room

**Size:** L · **Bake:** ✔ (cottage) · **Depends on:** 55 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Behind the couch and to the left of the bend, put a christmas tree with colorful lights that adds
> colored ambient lighting to the house! Make sure that it's quite detailed and not purely polygons if you know wht I
> mean" (with a screenshot of the spot: the open floor behind the sofa's back, left of the front corner of the living
> room, near where the studio frame's front post stood)
>
> **Changed (2026-12-10, after the first draft):** "the christmas tree appears to have random flashing lights as I turn
> the camera on the lights. Fix that, and then make all of the lights a warm light color like 2700 and rebake the
> scene, allow the tree to emit a little more lighting." So the bulbs and their light are warm white (about 2700 K), not
> multicoloured, the twinkle is calm, and the tree lights the room a little more. Where the plan below says coloured,
> read warm.

## Goal

A proper fir stands behind the sofa, not a cone of triangles:

- tiers of drooping branches full of needles, with real depth and shadow inside the tree
- glass baubles that catch the light
- a beaded garland
- a glowing star on top
- a tree skirt with a few wrapped presents
- strings of multicoloured bulbs that twinkle

Its light spills colour onto the floor, the sofa's back, the rug and the nearby walls, warmest at night, and the
house feels lit by it.

## Prompt

1. **Where it goes.**
   - From the screenshot: on the open floor behind the sofa's back (the sofa is at `(3.38, 3.38)`, facing 225°), on
     the left of the line from the sofa to the living room's front corner (`(XS, YA)`). That's toward the studio, around
     `(5.6–6.2, 4.2–4.8)`, near where the studio frame's front post stood before task 55.
   - Settle the exact spot with a top-down preview render and the whole-house, living-room and desk views. The tree
     must not cover the desk from the whole-house view, block the walk into the studio, or hide the fireplace. Choose
     the height (about 1.9–2.2 m) to suit.
   - Record the final position and height in the log.
2. **The tree's geometry (`blender/build_xmas_tree.py`, new, `npm run tree` → `src/assets/cottage/tree.glb`).**
   - **Trunk:** a tapered trunk with bark texture in its vertex colour, in a stand or a woven basket on the floor.
   - **Branches:** 9–12 whorls of branches, fewer and longer toward the bottom. Each branch is a curved, tapering
     curve that droops, then lifts slightly at the tip, with side twigs.
   - **Needles:** instanced along every twig with Geometry Nodes (Blender 5.x):
     - small needle-cluster cards built as real geometry, not alpha cards, so they bake and render without sorting
       problems
     - varied green (dark blue-green inside to lighter yellow-green at the tips), with a little random tilt and scale
     - frosted tips on a few
   - Realise the instances and decimate to a budget:
     - LOD0 ≤ 28k triangles (high tier)
     - LOD1 ≤ 12k (medium and low tiers), loaded on low by `detectQuality`
   - **Depth without a light map:** bake ambient occlusion and a soft top-down sky term into the tree's vertex colours
     (Cycles bake to a colour attribute), so the inside of the tree is dark and the tips are bright. This tree is
     **not** in the room's light-map atlas: thousands of needles would waste it.
   - **Ornaments:** 40–60 glass baubles in four or five colours (deep red, gold, teal, ivory, plum), sized
     3.5–6 cm, each with a cap and hook, hung in the gaps between branches so they don't intersect needles (check with
     the interpenetration audit). Plus a few small wooden stars, red bows, a beaded garland spiralling down in three
     loops and a five-point star topper.
   - **Under the tree:** a quilted tree skirt and four or five presents in kraft and coloured paper, with ribbons. These
     are baked into the room like every other prop.
   - **The bulbs:** 110–160 little bulbs along three strings that spiral down the tree. Export each bulb's position
     and colour group as an attribute (or as a separate points mesh) for the runtime.
3. **The tree's light in the room (the bake, `blender/build_cottage.py`).**
   - Add the tree to the cottage bake as a **bake-only proxy**: a lower-resolution copy of the needle volume, so it casts
     soft shadows and blocks light.
   - Add 10–14 coloured point lights clustered on the bulb strings, colours following the bulbs, to a new **tree** bake,
     alone, like the fire's.
   - Output `light_tree.webp`, `light_tree_1k.webp` and `light_tree_2k.webp` at the fire map's sizes. Expect about
     0.15–0.3 MB on a desktop. Check the real number.
   - The presents and the skirt are in the normal day and night bakes.
4. **At runtime (`src/cottage/Tree.ts`, `Room.ts`, `main.ts`).**
   - Load `tree.glb` after the room is showing, as the cat is, so it adds nothing to the first paint.
   - **The needles' material:**
     - vertex colour × hemisphere light that follows day and night (`G.uNight`)
     - plus the fire's warmth by distance (`fireLevel`)
     - plus the bulbs' coloured light: a handful of light clusters evaluated per vertex, with distance falloff and
       wrap lighting, so the needles near a red bulb blush red
     - plus a soft rim
   - **The baubles:** a glossy material with a fake environment reflection (the room's warm palette and the window
     light) and a sharp specular glint from the nearest bulbs and the fire.
   - **The bulbs:** one `InstancedMesh` of small emissive spheres, each with a soft glow sprite for the bloom to catch.
     - **Twinkle:** each string runs its own slow pattern (soft fades, a gentle chase, a rare sparkle), with per-bulb
       phase so it never looks mechanical.
     - **Reduced motion:** bulbs steady, with a slow breathe at most. **Low tier:** a single pattern and no sprites.
   - **The room's light:** add `uTree` (the new map) and `uTreeLevel` to the baked material. The tree map adds coloured
     light on top: about 0.5× by day and 1× at night. It breathes slowly with the twinkle's average, so the room's
     colour shifts gently rather than flickering.
   - **The star topper:** glows warm white, a little stronger at night, with a faint halo sprite.
   - **Interaction:** none for now. The tree isn't a hotspot (living-room interactions are trimmed in task 55). A click
     on it counts as a click on the room.
5. **Fit with the rest.**
   - The tree's GLB, light maps and runtime cost go in the log against task 55's numbers.
   - On the low tier, use LOD1 and the 1K tree map.
   - On a WebGL context loss and restore, the tree comes back too.

## Polish

- **Silhouette:** from the whole-house view, the tree has a believable fir outline, not a cone. Branches layer and droop
  and there are gaps you can see into, where the inside is dark with lights glowing in it.
- **Needles:** never one flat green. Darker and bluer inside, lighter at the tips. Under the fire's light the side
  facing the fireplace warms.
- **The light on the floor:** reads as a pool of mixed colour, not uniform pink. Check that the rug and the sofa's back
  show it at night.
- **Clipping:** baubles and bulbs never sit inside needles or each other, and the skirt doesn't clip the floor. Run task
  51's audits on the tree, skirt and presents.
- **Frame time:** the twinkle is shader-driven with no per-frame CPU work beyond one uniform. The needles' material is
  one draw call per LOD.

## Out of scope

- Making the tree interactive (switching its lights, shaking it). Parking lot if you want it later.
- Seasonal on/off logic. The tree stays until you say otherwise.

## Done when

- [ ] A detailed fir with layered drooping branches, needles, baubles, garland, star, skirt and presents, in the
  screenshot's spot, by day and at night, from the whole house, the living room and up close in a review render.
- [ ] Coloured light from the tree on the floor, sofa and walls at night, gently alive. Bulbs twinkle, and are steady
  with reduced motion.
- [ ] Budgets: tree GLB and tree light-map sizes, triangles, draw calls and p95 frame time on the whole house and the
  living room, compared with task 55. Audits clean. Typecheck, build, and no console errors.

## Log


### What shipped (2026-12-10, Claude)

- **Where and how big.** The trunk's foot is at Blender `(5.95, 3.85)`: behind the sofa's back, left of the floor's
  bend, a stride from the studio's oak strip. The leader's tip is 1.97 m up. From the whole house it doesn't cover the
  desk or the way into the studio, and the fireplace stays in view.
- **The tree** (`blender/lib/xmas_tree.py`, `blender/build_xmas_tree.py`; `npm run tree` writes `tree.glb` and
  `tree_lod1.glb`):
  - a tapered trunk standing in a cast-iron stand
  - 77 boughs in 11 whorls, fewer and longer toward the bottom, each drooping and lifting at the tip, with side twigs
  - needles as real geometry, no alpha cards, fanned over the top of each twig: dark blue-green inside, lighter at
    the tips, with fresh growth at the very ends
  - depth from a Cycles bake of sky and shade into the vertex colours, so the inside is dark and the tips are bright
  - 44 glass baubles in red, gold, teal, ivory and plum, each with a cap and a hook, hung in the gaps between boughs
  - 8 little wooden stars, 7 ribbon bows, a beaded garland of 281 beads in three loops, and a five-point star on top
  - 138 bulbs on three strings that spiral down the tree
  - LOD0: 28,000 triangles, 0.89 MB (high tier). LOD1: 12,000 triangles, 0.39 MB (medium and low tiers).
  - The build's own audit: 0 crossing pairs between needles, wood, baubles, bulbs, wire and beads.
- **Your change: warm lights.** "make all of the lights a warm light color like 2700":
  - Every bulb is now warm white, in five close shades from about 2550 to 2850 K, so they aren't one flat colour.
    The light they bake into the room is warm too.
  - That replaces the plan's coloured strings and "pool of mixed colour".
  - I read "all of the lights" as the tree's bulbs. The room's lamps and string lights were already warm and are
    unchanged.
- **The flashing as the camera turns: fixed.** There were three causes:
  - **The baubles' glints** were a mirror-sharp highlight that popped from pixel to pixel and set off the bloom. Now
    the highlight's sharpness follows how much of the bauble one pixel covers. A far bauble gets a soft sheen and a
    near one a crisp glint.
  - **Bulbs smaller than a pixel** blinked as they crossed pixel centres. A bulb under about 1.5 px now hands over to
    its glow sprite, which is never smaller than 4 px, so it fades instead of blinking.
  - **The twinkle's "rare sparkle"** is gone. The strings breathe, chase slowly and shimmer, always between 80% and
    100%.
- **The tree's light in the room** (`blender/build_cottage.py`):
  - **A fourth bake, `tree`:** 15 warm point lights on the bulb strings, alone. Each is 3.6 W, up from 2.4. The tree
    itself is a bake-only stand-in that shades the floor and lets the light out between its boughs.
  - **The maps:** `light_tree.webp` (2048², 0.45 MB) and `light_tree_1k.webp` (0.19 MB). They share the
    night's exposure, as the fire's map does.
  - **How the room adds it:** about 0.7× by day and 1.45× at night ("allow the tree to emit a little more lighting").
    A soft knee stops the skirt, right under the bulbs, from burning white. The level breathes slowly with the
    twinkle's average.
- **Under the tree**, baked into the room like every other prop:
  - the iron stand
  - a quilted patchwork skirt in red, cream and green, with a fur trim
  - five wrapped presents with ribbons and bows, and a rose hat box
- **At runtime** (`src/cottage/Tree.ts`):
  - It loads after the room is showing, so it adds nothing to the first paint. It draws nothing while its programs
    compile, then fades in and its lights come up.
  - **Needles:** vertex colour lit by the room's day and night light, the fire's warmth by distance and their two
    nearest bulbs.
  - **Baubles:** glossy, with a fake reflection of the room's palette and the window, and glints from the bulbs and
    the fire.
  - **Bulbs:** one instanced draw, each bulb with a glow sprite for the bloom, and a halo on the star.
  - **Reduced motion:** the bulbs are steady.
  - **Low tier:** LOD1, the 1K map and a single pattern.
- **The living room's view takes in the tree.** From the build's camera the tree stood at the bottom-left edge,
  its lower half under the music player. The view now turns half way toward the tree and steps back a tenth
  (`withTree` in `src/cottage/main.ts`), so the whole tree, the skirt and the presents sit above the room buttons
  with the fire still in view, on a phone too.
- **Not a hotspot.** A click on the tree counts as a click on the room it stands in. From the whole house it says "into
  the living room" and walks you in.
- **Replaced from the earlier draft:**
  - the quick standalone tree bake, `blender/bake_tree_light.py`, with its cone and 12 coloured lights
  - its `light_tree_2k.webp`
  - the room shader's fake coloured pools
  - the unlit runtime skirt and gift boxes
- **Also in this bake:** the fragrance cabinet's 15 placeholder bottles are no longer baked. That's task 64's change in
  `blender/lib/cottage_wings.py`, already in the working tree. The bake can't leave it out, so it ships here. The
  cabinet's shelves stay empty until task 64's bottles arrive.
- **Tools:** `npm run cottage:audit` now takes a single `--box` (it crashed with one), and it builds the skirt and
  presents too.
- **Context loss:** the cottage still asks for a reload when the WebGL context is lost, and the tree comes back with
  everything else.

### Checked

- **Audit** (boxes `5.1,3.0,0 → 6.8,4.7,0.6` and `6.5,3.0,0 → 7.0,4.7,0.4`). The first run found two problems, both
  fixed:
  - **29 faces flush on others.** The second ribbon band on each present lay 0.4 mm over the first. It's now two halves
    that meet the first band. The skirt's rim also dipped to 1 mm off the floor where its folds ran low. It now stays
    6 mm or more off the boards.
  - **115 crossing pairs.** One present stood partly on the 6 mm oak strip at the studio's edge. It and the small one
    stacked on it moved 18 cm in. All the presents now sit 1.5 mm up, like the stand and the hat box.
  - Now 0 flush faces and 0 crossing pairs.
- **Bake:** full, 4096², 256 samples, 15.3 minutes. Sizes, with task 55's in brackets:

  | File | Size |
  |---|---|
  | `room.glb` | 1.84 MB (1.88) |
  | Day light map (full / 2K / 1K) | 2.66 / 1.23 / 0.49 MB (2.61 / 1.22 / 0.48) |
  | Night light map (full / 2K / 1K) | 2.20 / 1.04 / 0.41 MB (2.20 / 1.03 / 0.41) |
  | Fire light map (full / 1K) | 0.38 / 0.16 MB (0.36 / 0.16) |
  | Tree light map (full / 1K) | 0.45 / 0.19 MB (new) |
  | `tree.glb` / `tree_lod1.glb` | 0.89 / 0.39 MB (new) |

- **The flashing, measured.** From the whole house, with the twinkle held still, I turned the camera 0.6° per step.
  Each frame had about 160 isolated bright pixels on the tree (the bulbs) and only 1–2 near-white ones, steady from
  frame to frame.
- **The light, measured.** On the floor around the tree at night, it adds 0.11 (on a 0–1 brightness scale) at the
  skirt's edge, 0.07 a little further out and 0.05 at the sofa's back. That's 10–15% more than before your change,
  and the skirt keeps its pattern.
- **Cost** (desktop, high tier, the new living-room view): the tree adds 6 draw calls and 36k triangles (77 calls and
  136k with it, 71 and 100k with it hidden). Frame time is the same with and without it, p50 8.3 ms and p95 9.0–9.1
  ms: this Mac's 120 Hz display sets the pace.
- **The whole house at night** (same setup): the tree again adds 6 draw calls and 36k triangles (87 calls and 151k
  with it, 81 and 114k hidden), and frame time is the same with it hidden. Task 55 here: 95 calls and 115k triangles,
  p95 8.7 ms. This bake has fewer calls, without the cabinet's placeholder bottles. The working tree's p95 is about 10 ms
  with or without the tree; the other tasks' drafts account for that, and task 57 measures the snow.
- **Captures** in `qa/56/` (not committed): `final-living-night.png` and `final-living-day.png` (desktop), `final-phone-night.jpeg` and `final-phone-day.jpeg`, close-ups of the skirt and presents (`final-skirt-night.png`, `final-skirt-day.png`), and the camera-orbit strip (`orbit-strip.jpeg`).
- Typecheck and build pass. No console errors or warnings.
- `npm run qa` at this commit, in a clean worktree: every budget green. The island is untouched: 125 calls and 752,582
  triangles, exactly as in task 55. The first run went over on p95 (10.2 ms) while two cottage tabs were rendering.
  Re-run with them parked: p95 7.5 ms (the limit is 7.5), with another browser still busy on this Mac's GPU. Task 55
  measured 6.1. First load 5.56 MB, ready in 980 ms, 392.3 KB of JS, 0 console problems.
- In that worktree the cabinet opens as before, with empty shelves, and the console is clean.

### Follow-up: the white flashes (2026-12-10, after your second note)

> "debug and fx the lighting having the white flashes" (with a screenshot of a white disc on the tree)

- **The cause.** The cottage draws with 4× multisampling. Where a tiny triangle, such as a bulb only a few pixels
  across, covers part of a pixel but not its centre, the GPU still runs the shader at the pixel's centre, outside the
  triangle. The shader's inputs then extrapolate far past their real range. The bulbs' hot core is `pow(rim, 6)`, so
  a rim of 5 or 6 made a single pixel worth up to 16,000 instead of about 2. The bloom spread each one into a
  bright white disc for a frame.
- **Found by** rendering the living room from 200 camera angles into a float target and reading the pixels back.
  Without multisampling the brightest pixel was 6.5 (the fire). With it, 168 of the 200 views had pixels over 12,
  peaking at 16,376 (the half-float limit), all on the tree.
- **The fix** (`src/cottage/Tree.ts`): the needles', baubles', star's and bulbs' varyings are `centroid`, so the
  GPU only uses values from inside the triangle. The bulb and bauble indices are `flat`. Every tree colour is also
  clamped as a backstop: the rim to 0–1, the output to 0–4.
- **Checked:**
  - the same 200-view test: 0 views over 12, brightest pixel 4.5
  - a 12 s recording sweeping the camera around the tree, scanned for one-frame white flashes: 51 frames out of
    369 before (`qa/56/flash-hunt.mp4`), 0 of 1,710 after (`flash-fixed.mp4`)
  - the bulbs look as they did; typecheck passes; no console errors

