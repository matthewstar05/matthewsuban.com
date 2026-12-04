# 4 · Deeper indigo night sky

**Size:** S · **Bake:** no · **Depends on:** 1 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "night sky a darker more potent indigo"

## Goal
Night reads as a rich, deep indigo instead of the current muted navy, while the island stays readable and the stars and moon pop more.

## Prompt
1. The night palette lives in `src/world/DayNight.ts` (`NIGHT`: `top #121a3a`, `horizon #3b4c86`, `fog #2b3868`, `ambient #36457a`). `src/world/Sky.ts` hard-codes the below-horizon night colour (`vec3(0.18,0.22,0.42)`). Move that colour into the palette so there's one source of truth.
2. Produce **three variants** (e.g. deep indigo, violet-indigo, near-black indigo) that keep a horizon gradient and saturated violet-blue hues. Render each with the task 1 harness at night: overview, contact and creative views, desktop and phone. Put them side by side in the Log and **let you pick** before finalising.
3. Fog colour drives how distant parts of the island fade, and ambient drives grass and foliage shading. Retune both so the island doesn't turn muddy or flat purple. Compare against the baked night lightmap, which can't change without a bake, so the runtime colours must suit it.
4. Retune star brightness and moon glow so they read against the darker sky. The bloom threshold is 0.86, so check the moon doesn't bloom into a blob.

## Out of scope
Re-baking the night lightmap. Clouds at night (task 33 retints them).

## Done when
- [ ] You picked a variant from the side-by-side.
- [ ] The night sky is clearly indigo in screenshots, and the island silhouette is still separated from the sky.
- [ ] Day and dusk transitions still look smooth: check a mid-tween frame (`night = 0.5`).

## Log
*(filled in while working)*
