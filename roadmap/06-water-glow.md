# 6 · Pond glow + night colour flowing into the waterfall

**Size:** S · **Bake:** no · **Depends on:** 1, 4 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "make the glow of the lake slightly brighter / more diffuse and the make the green-blue transition across to the waterfall too (it looks weird seeing green-blue to blue in the night time)"

## Goal
At night the pond glows a little brighter and softer, and the stream and waterfall keep the same teal (green-blue) instead of turning plain blue partway down.

## Prompt
1. `src/world/Water.ts`:
   - The pond shader has a "quiet teal self-illumination".
   - `streamColor()` fades from pond teal to blue using `pondTint = 1 - smoothstep(0.2, 4.8, along)`.
   - Water meshes carry `flow` (0 = pond, 1 = stream, then the waterfall). Check which `flow` value the waterfall uses.
2. **Colour continuity:** at night, keep the teal along the whole stream and down the waterfall. Either drop the fade at night or stretch it, and only lighten toward foam. Daytime colours stay as they are unless they look wrong next to the new night.
3. **Brighter, more diffuse glow:** raise the pond's night emission a little, and spread it. Options, cheapest first:
   - Lift the emissive so a soft bloom catches it.
   - Add a faint additive halo disc just above the water with a smooth radial falloff, drawn at night only.

   Avoid a hard bright edge or blown-out white.
4. Check the reflection of lanterns and fireflies near the pond still reads.

## Done when
- [x] Night screenshots (overview, plus a close view of the stream and waterfall) show one continuous teal from pond to waterfall foot.
- [x] The pond reads brighter and softer than before, side by side.
- [x] Day is unchanged, or improved on purpose and noted.

## Log
**2026-12-03 · ready for review**

### What you'll see
At night:
- **The water is one teal all the way down.** The stream and waterfall stay the pond's green-blue instead of turning plain blue partway along. Both used to have their own blue night colours.
- **The pond glows a little brighter, and the glow spreads.** It casts a soft teal light onto the banks, the grass and the reeds around it, so it reads as a light source rather than a bright flat shape.

Day is unchanged.

![before and after](img/06-before-after.jpg)
*Night, with time frozen. Top: the pond up close. Bottom: the stream from the pond to the waterfall. Left: before. Right: after.*

### What changed
- **`src/world/Water.ts`**
  - **Stream:** at night it fades from pond teal to a slightly deeper teal instead of to navy blue (`nightWater`, `nightFoam`). Day colours are untouched.
  - **Waterfall:** at night the body is teal (it was blue, `0.20, 0.30, 0.52`), and the streaks are pale aqua (they were pale blue).
  - **Pond self-illumination:**
    - About 1.5× brighter on average, most of it in the middle.
    - Ripples now vary the glow by 14% instead of 28%, so it reads as a soft glow rather than a pattern.
    - It stays below the bloom threshold, so there's no blown-out white or hard edge.
  - Records where the pond is (its centre and radius) in a new shared uniform, `G.uPondLight`.
- **`src/shaders/common.ts`**
  - A new `pondLight()`: the pond's teal light at a given point.
  - It fades out about 2.6 pond radii (about 6.5 m) away, and above about 2 m, so the cottage roof and the trees don't pick it up.
  - It's exactly zero in daylight.
- **Where the light lands:**
  - the baked ground (`Island.ts`)
  - grass blades (`Grass.ts`)
  - flowers and reeds (`Flora.ts`)

  Each one multiplies the light by its own colour, so the light reads as light, not as teal paint.
- **The add-on halo disc from the prompt:** not needed. Lighting the real surfaces around the pond gives the soft spread without an extra transparent layer.

### Checks
- typecheck ✅ · build ✅
- `npm run qa` (`task6`): 57 shots, 0 console problems, draw calls unchanged (103).
- **Day is unchanged.**
  - Every addition is scaled by night.
  - The before and after day shots differ only in grass blade positions across the whole island, including far from the pond. That's ordinary run-to-run grass noise.
- **Lanterns and fireflies over the pond still read.** The pond has no real reflections, but the fireflies drifting over it stay distinct against the brighter teal (see the pond close-up).
- **Performance:** qa's frame p95 failed (11.7 ms) because other apps were using the GPU heavily (load average 9). Alternating the task 5 and task 6 builds under the same load gave identical times. Before 8.4 ms / after 8.4 ms render on the overview, both times. Once the GPU was free, task 6 measured 4.6 ms (the task 5 baseline was 4.4).
- First load was 10 files / 7.15 MB in one run, against 9 / 6.95 MB normally. The extra file was a lazily loaded asset that finished early while the intro ran slowly; the A/B runs were back to 9 / 6.95. No assets changed in this task.
- I read the diff myself; no review agents.
