# 33 · Big soft particle clouds

**Size:** L · **Bake:** no · **Depends on:** 1, 4 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "clouds as large VFX particle animations instead of polygons and larger"

## Goal
The island floats in a sea of big, soft, billowing clouds that look painted and volumetric instead of faceted balls. They're lit by the sun by day and moon-tinted indigo by night.

## Prompt
1. **Today:** `src/world/Clouds.ts` uses instanced faceted icosahedron puffs (a sea below the island plus horizon cumulus), sized by tier.
2. **New approach:** each cloud is a cluster of camera-facing soft sprites (about 20–60 quads) built from a noise texture, generated in a shader or as a small baked webp.
   - Fake scattering: brighter on the sun side, a silver lining near the sun direction, darker cores, indigo by night (task 4).
   - Clusters slowly drift and morph (sprites orbit and scale gently).
   - Bigger overall, with the cloud sea under the island thick enough that the island truly floats.
   - The intro flight passes *through* them.
3. **Rendering:** sort per cluster, premultiplied alpha, no depth write. Soft fade where sprites meet the island and near the camera, to avoid hard intersections.
4. **Performance is the risk here (overdraw):**
   - Cap the total sprite count and the screen coverage of sprites per tier.
   - Consider rendering the far cloud sea at half resolution into a render target, composited in the existing post chain.
   - Measure with the task 1 harness at every tier.
5. Keep the style painterly-soft to match the island, not photoreal.

## Done when
- [ ] Overview, intro flight and close views by day and night look clearly softer, bigger and more alive. Compare side by side.
- [ ] Frame time on desktop, and in task 3's phone check, is within budget.

## Log
*(filled in while working)*
