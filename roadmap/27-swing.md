# 27 · Swing on the right branch, thicker, vines and string lights

**Size:** M · **Bake:** yes · **Depends on:** 19 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "move the swing to the right side of this tree branch, and actually make it a nesting place to have my cat selene … sleeping on the swing. Make the swing a little thicker, and have vines going with string lights going down it that will light up my cat."

## Goal
The swing hangs from the right side of its branch, sturdier, with a cushioned nest on the seat ready for Selene (task 28), and ropes wrapped in vines and string lights that glow over it at night.

## Prompt
1. `swing()` in `blender/lib/props.py` hangs from branch 0 between `_branch_point(0, 0.55)` and `(0, 0.69)`, with a 3.6 m drop. Ropes are 0.018 m tubes, the seat is 0.8 × 0.32 × 0.06, and the sway pivot is `Swing_Pivot` (`sway: 0.05`).
2. **Move it** to the right side of the branch as seen from the overview. Your screenshot didn't reach me, so I'll render two or three candidate positions and you'll pick. It must not collide with charms or polaroids, and must read well from the overview and the creative view.
3. **Thicker:** ropes about 0.035 m with a twisted look (two intertwined strands) and a deeper seat with chunkier edges.
4. **Nest:** a round knitted cushion or woven basket on the seat, sized for a curled cat about 0.45 m across. Add a `Slot_selene` empty at the cushion centre for task 28.
5. **Vines and string lights:** leafy vines spiralling down both ropes (baked stems, plus leaf cards from the existing foliage system if cheap), and a string of warm bulbs following them. The bulbs are `glow` parts, plus a `Lantern_swing` empty so night bloom and the bake light the cushion warmly.
6. The swing keeps swaying with everything attached (parented under `Swing_Pivot`).

## Done when
- [x] You picked a position. Day and night renders show the warm glow on the empty nest. The sway works in the browser.
  - You deferred the pick, so I chose one by default (C below); switching is two numbers.

## Log
**2026-12-04 · ready for review**

### What you'll see
- **The swing moved to the right of the tree.** It hangs from the back-right limb. From the overview and the creative view it's clear of the trunk, the charms, the polaroids, the fairy lights and the studio stump. It used to hang tight against the trunk's right edge.
- **It hangs low now, as a swing should:** the seat is about 0.7 m above the ground. The old seat floated 3.7 m up, because the ground falls away from the tree's mound.
- **A sturdier swing:**
  - Each rope is two twisted strands in two shades of hemp, about 7 cm across, where it used to be one thin cord.
  - Each rope ends in a knot that splits into a front and a back leg holding the seat.
  - The seat is deeper (80 × 50 cm), with chunky rails front and back.
- **Selene's nest:** a round knitted bed on the seat, with an oatmeal bolster knitted in ribs around a soft rose cushion. It's sized for a curled-up cat about 45 cm across.
- **Leafy vines** spiral down both ropes from the branch to the knots, in three greens.
- **Warm string lights** are wound into the vines along the lowest few metres of each rope. At night they glow, the nest sits in a warm pool of light, and fireflies drift around it.
- **It still sways** in the wind, with the seat, nest, vines and lights moving together.

![Before and after: the tree by day and at night, and the creative view](img/27-swing-before-after.jpg)

![The nest, from above, and the vines and lights, by day and at night; phone and landscape](img/27-swing-views.jpg)

### Decisions
- **I picked the spot.** The brief planned for you to choose from renders, but you'd deferred the choices, so I rendered three candidates and took **C**:
  - **C, chosen:** the back-right limb, between 56% and 72% along it. From the overview it hangs right of the trunk and clear of everything, and in the creative view it sits left of the panel.
  - **A:** further out along the limb the old swing hung from. It crowds the studio stump, and its ropes cross the trunk in the creative view.
  - **B:** closer in on the back-right limb. It hugs the trunk.
  - To switch, change the two numbers in `ANCHORS` at the top of `blender/lib/swing.py`. A and B are listed in the comment above it.

  ![The old spot and candidates A, B and C, from the overview direction and the creative view](img/27-swing-candidates.jpg)
- **The seat hangs 0.68 m above the ground.** The old swing dropped a fixed 3.6 m from the branch, which left its seat floating. The ropes now run about 5.9 m from the branch to the seat.
- **Sway 0.03 instead of 0.05.** With ropes 5.9 m long instead of 3.6, 0.03 rad moves the seat about as far as before, about 0.18 m either way.
- **The ropes go into the bark.** They hang plumb from points on the branch's centre line, so their tops are hidden inside the limb, as if tied round it. Each vine starts 12 cm below where its rope comes out of the bark, found by casting a ray down to the branch's underside.
- **Baked leaves rather than foliage cards.** The brief suggested leaf cards from the foliage system "if cheap". Those are placed once at load and sway on their own, so they'd need teaching to follow the swing's rocking. Small closed leaves, eight triangles each and visible from both sides, move with the swing for free and share its draw call.
- **Bulbs on the lowest 3.6 m only.** Above that the ropes run up into the canopy, where bulbs would be hidden and light the leaves from inside. There are 11 per rope, every 28 cm.
- **The light over the nest stays put.** `Lantern_swing` is 0.95 m above the cushion but not under the swing's pivot. The bake and the fireflies read its position once, so it can't follow the rocking anyway. In the night bake it's the warm 55 W light on the cushion and seat, like the island's other lanterns.
- **`Slot_selene`** sits on the cushion's centre, under the pivot, so it rocks with the swing. Its +x runs along the seat. Task 28 curls Selene up there.
- **Nothing else on the island changes colour.** The old swing's random colour draws are replayed, and every swing part uses fixed colours. The shared colour stream after the swing is identical (I hashed its state in both builds).
- **The model is compressed harder, to stay within the load budget.** The swing added 112 KB to the model and the re-bake 160 KB to the light maps, which put the first load at 7.71 MB, just over the 7.7 MB budget. Rather than lower the light maps' quality again, the optimizer now uses meshopt's `high` level:
  - Normals are stored as 8-bit octahedral vectors (median error 0.3°) instead of 10-bit integers. Nothing else in the encoding changes.
  - The island's shader uses vertex normals only for the hover rim, where 0.3° changes the colour by less than one level. The facet edges come from positions, and the flower scatter doesn't use normals.
  - The model shrinks from 3.17 to 2.62 MB, and the first load drops to 7.18 MB.

### What changed
- **New `blender/lib/swing.py`:** the ropes, seat, nest, vines and leaves (`Swing`), the bulbs (`Swing_Glow`), `Swing_Pivot`, `Slot_selene` and `Lantern_swing`.
- **`blender/lib/props.py`:** `swing()` replays the old swing's colour draws and builds the new one.
- **`scripts/optimize-assets.mjs`:** meshopt `high` instead of `medium`.
- **Re-baked:** `island.glb` and both light maps.

### Checks
- **Triangles:** 4,540, with no figure in the brief:
  - `Swing` 4,100: ropes, seat, nest, vines and leaves
  - `Swing_Glow` 440: 22 bulbs
  - The old swing's 132 went, so the island grows by 4,408 (133,684 → 138,092 in the model).
- **Asset QA** on `Swing` and `Swing_Glow`: passes, with no z-fighting, floating parts, back-to-back or inside-out faces. The first run found leaves and bulbs a few millimetres off the stem, where the stem's straight segments cut inside the true spiral; they're now placed on the stem itself.
- **Clear of everything while swaying.** I rocked it further than the site does (±0.05 rad about both horizontal axes, ±0.03 about the vertical). The seat, nest and legs stay at least 0.25 m from the tree, 0.45 m above the ground and 0.36 m from other props. The only contact is the ropes' tops inside the branch, which is intended.
- **Nothing else moved or changed colour.** I compared every mesh against two builds of task 25 by position and colour:
  - The only changes beyond the swing are the known face-order reshuffle (see the parking lot): one small box in `Extras` swapped four tints between its faces.
  - `Edge_Decor` and `Charm_Studio` differ by a few vertices, but they differ just as much between the two builds of task 25.
- **Light map:** the swing takes 0.24% of the atlas, at the usual prop density.
- **On the site** (a clean build of this commit):
  - The swing rocks: over 4 s its pivot turned through 0.06 rad and the nest moved 0.35 m, with the slot following.
  - Hovering still lifts and rims things, checked on the chess table.
  - 0 console problems by day and night.
- **Phones and landscape:** the swing shows above the bottom sheet on a phone, and left of the side panel in landscape.
- **`npm run qa` (`task27`):** 63 shots, 0 console problems, all budgets pass.
  - Draw calls 114 → 115: the bulbs are their own glowing mesh.
  - First load 7.45 → 7.18 MB (budget 7.7).
- **Frame time, alternating the task 25 and task 27 builds:** overview p95 5.7 / 5.6 ms, then 5.7 / 5.7 ms; render 4.4 / 4.3 ms. That's within run-to-run noise.

### Still open
- Your pick of the position, if you'd like A or B instead.
- Selene herself is task 28; her slot is ready.
