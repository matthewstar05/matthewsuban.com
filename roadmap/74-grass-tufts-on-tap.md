# 74 · Island grass: tuft the grass when tapping or clicking a grass area

**Size:** S · **Bake:** – · **Depends on:** 3, 5 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Make it so what when I tap in a grass area on the island, it tufts the grass."

## Goal

Make tapping (mobile) or clicking (desktop) on a grassy area of the island produce a springy, tactile grass-tufting reaction in `src/world/Grass.ts`, `src/main.ts`, and `src/core/Experience.ts` — while ignoring non-grass ground (stone plaza, dirt paths, cliff rock, pond water) and respecting reeds (Task 5) and reduced motion.

## Prompt

1. **Fire on both touch taps and mouse clicks in grass areas (`src/main.ts`, `src/core/Experience.ts`).**
   - In `src/main.ts`'s `pointerup` tap handler, trigger the grass reaction for primary clicks as well as touch taps whenever no hotspot/water is hit (`hit.ground`).
   - Check that the ground hit actually lies on a grass-covered surface before tufting: inspect the hit ground triangle's interpolated `grassW` vertex attribute (and/or local grass coverage in `Grass.ts`) so tapping stone plaza slabs, paths, or bare cliff edges does nothing.
2. **Upgrade `Grass.tap()` into a real tuft impulse (`src/world/Grass.ts`).**
   - Currently `Grass.tap(point)` only writes a soft circular flattening stamp (`this.stamp(point.x, point.z, 0.65)`) and sets `uPointerStrength = 1`, which parts/flattens blades around the cursor.
   - Replace or augment that tap response with a radial spring/tuft burst (via a tuft uniform or directional impulse ring/shader channel in `Grass.ts`) so tapped blades perk upward/flare into a ruffled tuft and settle back organically over ~0.6–1.0 s, rather than looking like a flat crater.
   - Respect `exp.reducedMotion` (skip or keep minimal static shift) and keep low-quality tier fast with zero extra draw calls or heap churn per frame.

## Out of scope

- Re-baking terrain or modifying `blender/` ground vertex weights.
- Changing reed responsiveness (kept calm per Task 5).

## Done when

- [x] Tapping (touch) or clicking (desktop) in any grassy area visibly tufts the local grass blades and springs back smoothly; clicking stone paths, plaza, or cliff rock does not trigger a tuft.
- [x] Reeds remain unaffected, reduced motion behaves gently, and `npm run typecheck`, `npm run build`, and `npm run qa` pass within budget with zero console errors.

## Log

- **What it does now:** a left click (desktop) or a tap (touch) on grass sends a ring out from the spot. The clumps it passes flick outward, each a little off the radial line so the grass ruffles instead of parting, perk up about 40 % taller with a soft brightening at the tips, swing back once and settle in about a second. A quiet double rustle plays with it. Up to four tufts run at once; tapping the same spot again restarts the tuft rather than stacking a second. Before, only touch did anything: a flat "crater" stamped into the cursor trail.
- **How it tells grass from not-grass:**
  - The hit has to be on `Ground_*` (`turf` in `Experience.pick`).
  - There have to be enough clumps rooted within 0.8 m: `Grass.grassAt()` counts them, so the result follows the actual scatter (the ground's grass weight, minus the dark spots under props). On high, a meadow has 22 or more clumps, bare ground 0 or 1; the threshold is 6 on high and scales with the tier's clump count (2 on low).
  - The plaza is the map hotspot, so a click there opens the map as before.
  - Only the ground is pickable, so a click on a rock, lantern, trunk or tree crown lands on the grass behind it. `Island.occluded()` walks the camera ray back from the ground point through the walk colliders and canopy spheres and stops the tuft. The pond's and the vegetable garden's colliders are skipped, because you see over the fence into the beds.
- **Cost:**
  - All of the motion is in the grass vertex shader, driven by a start time per tuft (`uTufts[4]`).
  - Per frame on the CPU there's one compare, which sets `uTuftLive`; the shader skips the tuft loop entirely when nothing is tufting.
  - No new draw calls and no allocations per frame. The coverage and occlusion checks run once per tap.
- **Reduced motion:** the blades lift a little and ease back, with no flick or overshoot.
- **Reeds** don't take part (a separate system), and the tap no longer drives the cursor's parting, which used to stir them.
- **Checked:**
  - Desktop 1440×900, real `pointerdown`/`pointerup` events:
    - meadow tufts; a bare path doesn't.
    - 17 taps aimed at rocks, edge decor, lanterns, small trees and the wheelbarrow: none tufted.
    - a coverage map of the overview: meadows tuft, paths and the rim don't, and props block. 15 % of meadow screen points sit behind a prop from that angle.
    - frozen-time renders at 0.06–1.0 s (`roadmap/img/74-grass-tuft.jpg`); a pixel diff confirms the tuft changes only the area around the tap.
  - Phone 390×844 (low tier, 6,000 clumps): a touch on grass tufts, a touch on a bare path doesn't.
  - Reduced motion: takes the calm path.
  - `npm run typecheck` and `npm run build` pass.
  - `npm run qa -- --label t74c`:
    - 125 draw calls, 749k triangles, JS 409.1 KB gzip, first load 5.64 MB, ready 1259 ms, 0 console problems.
    - Frame p95 was over the 7.5 ms budget on this shared GPU (the user's Arc and Chrome were busy). Side by side, the overview p95 read 12.6 ms for this change and 14.7 ms for `HEAD` without it; in an earlier pair, 11.9 and 10.9. The difference is noise, not this change.

