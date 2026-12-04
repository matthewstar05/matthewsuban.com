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
- [x] The rim sweep shows no see-through anywhere.
- [x] Side-by-side renders show a clearly richer, smoother-blended underside, by day and night.
- [x] Frame time and triangles are within the budget from task 1.

## Needs from you
A screenshot of where you saw through the island, if you can, so I fix exactly that spot.

## Log
**2026-12-03 · ready for review**

### What you'll see
- **You can't zoom into the island any more.** At the closest zoom and a low angle, the overview camera used to slide inside the back hills, the trees and the roofs. From in there you could see through the ground (it has no underside) and see the buried halves of rocks. That's the "clipping / seeing through stuff" I could reproduce. Now the camera stops above everything and backs off along its view line where the island is tall. So near the tree and the hills you simply can't zoom in quite as far.
- **No dark crack where the grass meets the rock.** There was a thin gap between the turf's lip and the top of the cliff, and from a low angle it showed as a black line along the rim (right column of the image). The rock now starts inside the turf's overhang.
- **The grass edge fades into the rock** instead of stopping on a hard line. The turf curls over and goes grass → moss → dark soil → a warm band of soil-coloured rock.
- **A richer underside:**
  - deeper strata bands
  - moss on the ledges that face up, darker crevices where the rock is cut in deepest
  - mossy rock outcrops breaking the silhouette
  - stalactites under the lower half
  - about 60 roots hanging from the turf down over the rock, kept clear of the pier and the waterfall

![before and after](img/18-cliffs-before-after.jpg)

### Decisions
- **The see-through came from the camera, not from holes.** I checked each cause the prompt lists:
  - **The rim:** the ground and cliff aren't one mesh, but rays fired at the rim found the 6 cm slot between them. That was the dark crack, now closed: 448 of 14,400 rays hit a back face before, 0 now.
  - **Single-sided faces and the camera's near plane:** neither shows a hole from any reachable camera position.
  - **The grass layer edge:** fine.
  - **The camera:** at the closest zoom and lowest angle it ended up inside the hills, trees and roofs. That's the one that let you see through.
  - I fixed the camera with a guard rather than a bigger minimum zoom, so the other 95% of the orbit keeps its close-ups.
- **Your screenshot (deferred):** I fixed every spot the sweep reproduced: inside the back hills behind the tree and windmill, inside the trees and bushes, and through the cottage and workshop roofs. If you saw it somewhere else, send it and I'll fix that spot.
- **No drooping grass cards.** The grass is real-time and grows from the ground's vertex colours, and the lip already carries it to the edge. Cards would add a draw call and transparent overdraw right where the camera looks most. The roots do the "hanging over the edge" job instead.
- **"Smoothing" without losing the facets.** The bad blend was the hard grass-to-rock colour break and the dark crack, so those are what changed. The facets stay. There are now more rock rings, packed toward the top where the cliff is seen most, so the facets there are smaller and the shape reads rounder.
- **Atlas:** the cliff's share of the lightmap went up (`DENSITY` 0.30 → 0.34), so it stays as sharp as before (9.6 texels per metre) despite the extra area.

### What changed
- **New `src/core/CameraGuard.ts`.**
  - Builds a coarse "roof" over everything on the island once, at load: the ground, buildings, props, tree canopies, bushes, and the windmill sail's whole disc.
  - The roof is widened by 1.4 m and raised by 1.1 m.
  - Each frame, if the orbiting camera is under it, it moves back along its view line until it's clear. Panels and camera flights aren't affected.
- **`src/core/Experience.ts`:** creates the guard after the island loads and applies it after the orbit controls update.
- **`blender/lib/terrain.py` (`floating_island`):**
  - The cliff's top ring starts inside the turf overhang.
  - The lip rings fade grass → moss → soil → rock.
  - Strata are cut deeper.
  - There are more rings (26, was 20) and more segments around (64, was 42), packed toward the top.
  - Faces are coloured by facing: up-facing ledges get moss and deep facets get darker.
  - The top moss band is softer.
- **`blender/lib/props.py`:** new `cliff_details()`, which builds `Cliff_Outcrops` (outcrops and stalactites) and `Cliff_Roots`.
  - Everything is ray-cast onto the real rock face.
  - It has its own random stream and is built last, so nothing else on the island moves.
- **`blender/lib/bake.py`:** cliff atlas density 0.30 → 0.34.
- **Re-baked:** `src/assets/island/island.glb`, `lightmap_day.webp`, `lightmap_night.webp`.

### Checks
- **Triangles:**
  - `Cliff_Main`: 1,680 → 3,328, the 2× budget.
  - Outcrops and stalactites: 420. Roots: 3,016.
  - Island bake: 118k → 123k.
  - On the site: overview 815k → 821k, draw calls 103 → 105.
- **Asset QA:** passes with no errors. The cliff is one closed, manifold shell with nothing inside out. There are no floating parts and no z-fighting.
- **Rim sweep:** 72 views (near and mid zoom × 3 heights × 12 angles), plus day and night views from below the rim. No see-through anywhere.
- **`npm run qa` (`task18`):** 57 shots, 0 console problems. Draw calls, triangles, JS (242.6 KB gzipped) and first load (7.2 MB) pass.
- **Frame p95 failed once (8.5 ms) under heavy machine load (load average 9).**
  - I alternated the task 17 and task 18 builds: overview 10.8 / 7.3 ms, then 7.4 / 9.8 ms. That's the machine's noise.
  - No regression: the only per-frame work added is one roof lookup.
- typecheck ✅ · build ✅
- I read the diff myself; no review agents.
