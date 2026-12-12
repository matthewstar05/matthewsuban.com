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

- [ ] Tapping (touch) or clicking (desktop) in any grassy area visibly tufts the local grass blades and springs back smoothly; clicking stone paths, plaza, or cliff rock does not trigger a tuft.
- [ ] Reeds remain unaffected, reduced motion behaves gently, and `npm run typecheck`, `npm run build`, and `npm run qa` pass within budget with zero console errors.

## Log
