# 32 · More visible falling pink petals

**Size:** S · **Bake:** no · **Depends on:** 19 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "falling pink petals on the tree island aesthetic"

## Goal
Pink petals visibly drift and tumble from the wishing tree and settle on the grass, so the tree feels like it's always in gentle blossom.

## Prompt
1. **Petals already exist** in `src/world/Particles.ts` ("petals from the grove canopy: fall, swirl, ride the wind"), with a near-white pink colour range and size 0.13, which is why they barely read. Measure the current count and look.
2. **Make them read:**
   - A real petal shape (a small rounded teardrop sprite or quad with a notch) instead of a dot.
   - Saturated sakura pinks with slight variation.
   - Size about 0.18–0.25.
   - A tumbling flutter (rotation plus wobble on the fall path), riding `G.uGust`.
   - Short bursts when gusts pick up.
3. **Landing:** petals land and rest on the ground for a few seconds, then fade. Use the ground height from the terrain or a cheap analytic approximation, not a per-petal raycast.
4. **Bloom tie-in:** add a sprinkle of pink blossom clusters in the grove canopy (`src/world/Foliage.ts`, grove tree only), so the source is visible.
5. **Tiers:** fewer petals on `low`. Reduced motion slows them a lot. Keep it to one draw call.

## Done when
- [ ] Petals are clearly visible from the overview and lovely up close. Compare clips side by side. Frame time is within budget.

## Log
*(filled in while working)*
