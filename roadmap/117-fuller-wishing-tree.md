# 117 · A fuller wishing tree, with hanging vines and lights along the leaves

**Size:** L · **Bake:** ✔ (in 118) · **Depends on:** 19, 27, 70, 71 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Can you add more leaves/volume so the tree looks fuller, with like vines falling off of the leaves on the outer edge? Make sure this makes it look better overall. Maybe even some christmas lights along the leaf puffs?"

## Goal

The wishing tree gets a fuller crown, vines spilling from its outer leaves, and warm Christmas lights strung along the leaf puffs. It has to look better overall, not just busier.

## Where to start

- The tree in Blender, `blender/lib/props.py`:
  - the wood field around line 963;
  - the leafy limbs from task 19;
  - the swing, vines and string lights from task 27;
  - the chime post and its lights from task 71;
  - the polaroids from task 70.
- Coordinates: `blender/lib/layout.py`. Names the web app looks for: the top of `props.py` (`sway`, `glow`, `Lantern_*`…).
- The web side: `src/world/Foliage.ts` (leaf shading and sway) and `src/world/DayNight.ts` (night glow).
- Fast preview renders, used in tasks 70–72. If the `blender-asset-qa` skill is available, use it for the geometry checks.

## Prompt

1. **Fullness.**
   - More, better-spread leaf puffs: fill gaps in the silhouette and under the crown, vary the sizes, jitter the colours.
   - The polaroids, swing, chime and charms stay visible, and the photography, studio, arcade and grove views stay well framed. Compare each view before and after.
2. **Vines.**
   - Hanging vines from the outer puffs: curved strands with small leaves, varied lengths, a few with tiny flowers.
   - They sway in the wind (the `sway` tag, or a vertex shader in `Foliage.ts`).
   - They're never a hotspot and never catch clicks meant for something else, and they stay out of the swing's path.
3. **Christmas lights.**
   - Strings of small warm bulbs draped along the outer puffs in natural sags. They glow at sunset and night, with bloom, and are quiet by day.
   - An optional slow twinkle (steady under reduced motion).
   - Instanced; fewer bulbs on low quality.
4. **Choose with your eyes.** Render two or three variants as preview renders. Put them in the Log and pick one, with reasons.
5. **Check the geometry:** no z-fighting, flipped normals, gaps or floating parts. Record triangles and bytes before and after; stay within budget.
6. **No bake in this task:** task 118 runs one bake for both. Commit the Blender source changes and the preview renders.

## Done when

- [ ] Preview renders of the variants and the chosen one, from the creative overview, the photography, studio and arcade views, and the island overview, by day and night.
- [ ] Geometry checks are clean, and triangle and byte numbers are in the Log.
- [ ] `npm run typecheck` and `npm run build` pass. Web changes for the vine sway and the light glow are checked against the current bake where possible. No console errors.

## Log
