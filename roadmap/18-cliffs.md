# 18 · Cliffs and rocks: detail, blending, no see-through gaps

**Size:** L · **Bake:** yes · **Depends on:** 16 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add more details / smoothing fx to the rocks of the island below the surface (the side of the island looks really poorly blended, and also fix top layer clipping with the island allowing me to see thru stuff"

## Goal
The underside of the island looks like a rich, believable floating rock: layered strata, a soft lip where grass meets stone, roots and moss. Nowhere can you look through the island.

## Prompt
1. **Reproduce the see-through first.** Orbit with the QA harness (add a "rim sweep" of 12 angles × 3 heights) and look for holes. Likely causes:
   - The ground top (`Ground_Main`) and the cliff (`Cliff_Main`) don't share an edge loop at the rim (`floating_island()` in `blender/lib/terrain.py`).
   - Backface culling exposes single-sided faces at grazing angles.
   - The camera near plane (0.6) clips through objects in close views.
   - The grass layer edge.

   Fix the real cause. Don't hide it.
2. **Blending at the lip:** a rounded overhang where turf curls over the edge, grass vertex colour fading into dirt then rock over about 0.5 m, and hanging roots and drooping grass cards on the rim (runtime foliage or baked strands).
3. **Rock detail:**
   - Horizontal strata bands (vertex colour plus slight geometric terraces).
   - Low-frequency bulges and outcrops, with a few larger rock chunks breaking the silhouette.
   - Moss on the upward-facing ledges and darker crevices.
   - A tapered bottom with a few hanging stalactite rocks.

   Keep the faceted, paper-fold look (the shader's facet edges). Add "smoothing" through softer normals on the big forms, not by losing the style.
4. **Budget:** cliff triangles at most about 2× today's. Rebalance atlas texel density (`DENSITY` in `blender/lib/bake.py`) so the cliff doesn't get blurrier.
5. Preview renders while iterating: side, three-quarter below, and overview. Then the full bake.

## Done when
- [ ] The rim sweep shows no see-through anywhere.
- [ ] Side-by-side renders show a clearly richer, smoother-blended underside, by day and night.
- [ ] Frame time and triangles are within the budget from task 1.

## Needs from you
A screenshot of where you saw through the island, if you can, so I fix exactly that spot.

## Log
*(filled in while working)*
