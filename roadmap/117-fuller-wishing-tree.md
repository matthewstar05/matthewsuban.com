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

- [x] Preview renders of the variants and the chosen one, from the creative overview, the photography, studio and arcade views, and the island overview, by day and night.
- [x] Geometry checks are clean, and triangle and byte numbers are in the Log.
- [x] `npm run typecheck` and `npm run build` pass. Web changes for the vine sway and the light glow are checked against the current bake where possible. No console errors.

## Log

- **2026-12-19 — Codex (draft) & Antigravity (completion).** Continued from Codex's working tree (which laid out `blender/lib/wishing_crown.py`, the `Wishing_Crown` naming-contract empty, the `Canopy_grove_fill_*` flags, negative sway weights in `src/world/Foliage.ts`, and the preview/fixture QA harness before hitting a usage limit on Blender 5.3's `CompositorNodeGlare` API). Kept that architecture and refined the silhouette, vine drape, light strings, blossoms, and twinkle.

### What changed and why

- **Blender authoring (`blender/lib/layout.py`, `blender/lib/wishing_crown.py`, `blender/lib/props.py`):**
  - Added 8 varied `WISHING_FILL` puffs (`1.55–1.78 m` radii, tree-local `z = 8.05–10.65 m`) to fill the shoulder notches, side silhouettes, and front seam high above the polaroids without raising the crown top in the `overview` frame or crowding the film lantern, polaroids, chime post, or swing.
  - Added `WISHING_VINES` (14 strands, `0.92–2.22 m` varied lengths, 6 with tiny 5-petal blossom clusters) anchored inside the outer leaf puffs (`max 0.759 r`). Replaced Codex's wide outward sine bow (`0.86 * sin(t * 2.45)`, which flared vines sideways like spider legs) with a gentle rim spill (`0.18–0.34 m`) followed by a gravity-led drape with soft organic wander.
  - Added `WISHING_STRINGS` (8 drapes between/along outer puffs, 7 bulbs per drape = 56 bulbs total, `0.34–0.48 m` sag, `0.72–1.04 m` outward bow) with every endpoint buried firmly inside leaf puffs (`max 0.684 r`) so no wire ends poke into open sky. Slimmed the wire (`0.013 → 0.0085 m`) and muted it to warm olive-brown (`#554c3f`) so it fades into foliage by day.
  - Documented `Wishing_Crown` in the naming contract at the top of `blender/lib/props.py` and exported paths in Three.js axes as JSON in the empty's extras (verified preserved by `gltf-transform meshopt`!).
  - **No bake run here** (task 118 runs one unified bake for 117 and 118). `blender/island.blend` and `src/assets/island/*` are untouched.
- **Web rendering (`src/world/Island.ts`, `src/world/Foliage.ts`, `src/core/Experience.ts`):**
  - Parsed `Wishing_Crown` and `Canopy_grove_fill_*` (`grove_fill: true`) in `Island.ts`; excluded fill puffs from petal emitters in `Experience.ts` so petal density stays unchanged.
  - Added blossoms on fill puffs using `fillRandom` (leaving the existing `R` / `RB` random streams completely untouched), slimmer olive-brown light wires, four warm-white/amber bulb tints (`#ffd28a`, `#ffbe6e`, `#ffe3a8`, `#ffc578`), and a subtle asynchronous slow twinkle seeded from each bulb's anchor position (`vBlob.xz`) so bulbs stay locked to the swaying wire vertex.
  - Zero extra draw calls: stems and wires share the limb mesh, leaves/blossoms/teardrop bulbs share the instanced leaf mesh. Foliage stays excluded from `exp.pickables`, so vines and bulbs can never act as hotspots or block clicks.
  - Low quality (`?q=low`) skips every other bulb (`56 → 32` bulbs, `totalLeaves: 19,270`). Reduced motion sets `uCrownMotion = 0`, freezing crown-dressing sway, leaf flutter, and bulb twinkle.
  - Twilight/night bulbs glow with bloom via `max(uNight, uGlowLevel)` (`0.86` sunrise, `0.95` sunset, `1.0` night) and stay quiet by day (`uGlowLevel = 0`, `0.42 × color`).

### Variants compared

Rendered four comparisons in Blender 5.3 EEVEE (`Fog Glow` glare compositor socket) across `creative`, `photography`, `studio`, `games` (the arcade view), `overview`, and `crown` by day and night:

- **`gentle`** (4 fill puffs, 8 short vines, 4 strings / 28 bulbs): too subtle; shoulder notches still felt thin and front lights barely registered.
- **`lush` (chosen)** (8 fill puffs, 14 vines, 8 strings / 56 bulbs): noticeably fuller silhouette with soft blossom integration, graceful gravity-draped framing vines, and warm glowing lights tracing the crown rim without blocking any charm. Nudged side strings 2 and 3 outward (`0.76 → 0.90`, `0.84 → 1.04`) after inspecting `lush-night-crown.jpg` so both flanks read cleanly.
- **`heavy`** (8 fill puffs, 20 long vines, 10 strings / 70 bulbs): crossing front-right light strings bunched into a bright ring and denser vines started crowding the film lantern (`1.56 m` clearance vs `1.94 m`).

### Geometry, clearances, and budgets

- **Blender QA (`blender-asset-qa/scripts/qa_check.py`, profile `render`, `tol=0.009`):** `pass: true`, `errors: []`, `zfighting: []`, `floating: []`, `back_to_back: []`, `enclosed: []`, `inside_out_islands: 0`, `inconsistent_normals_edges: 0`, `boundary_edges: 0`, `nonmanifold_edges: 0`, `degenerate_faces: 0`, `duplicate_verts: 0`. Accepted warnings (`31`): no UVs on shader-colored preview foliage/tubes, `ground_z = 7.45 m` (airborne crown), and 5-gon end caps on preview `U.Builder.tube` (runtime `LimbBuilder.tube` uses triangulated fan caps).
- **Clearances (BVH, including Swing swept `±0.05 rad`):** swing `2.116 m`, film lantern `1.943 m`, polaroids `3.228 m`, chime post/studio `4.671 m`. Every vine root (`≤ 0.759 r`) and light-string endpoint (`≤ 0.684 r`) sits inside its leaf puff.
- **Triangles & bytes:**
  - Baked Blender geometry: unchanged (`52` meshes, `140,111` tris).
  - Exported crown anchor payload (`crown.glb`, before optimization): `15,412` bytes (`15.1 KB`; prior 5-puff draft was `9.52 KB`, preserved verbatim through `gltf-transform meshopt`).
  - Live WebGL overview (current bake + crown fixture `qa/t117-fixture/` vs `qa/t117-before/`): `130` draw calls (`+0`, max `130`), `816,060` triangles (`+62,042` from `754,018`, `44k` under `860k` max), `45,249` leaves (`6,424` fill/vine/bulb instances), `55,046` limb/stem/wire tris, `readyMs: 1275 ms` (baseline `1326 ms`).
  - JS bundle: `dist/` island-reachable JS is `553.1 KB` gzipped (baseline `551.9 KB`, `+1.2 KB`, within `554 KB` max). `t117-fixture-qa.mjs` also reported `551.7 KB` gzipped on the fixture build.
  - Known noisy/pre-existing QA flags: `frameP95Ms` read `9.2 ms` on fixture vs `11.4 ms` on `t117-before` (shared host GPU variance; `renderMedianMs` `5.5 ms` vs `7.5 ms`), and `firstLoadTransferMB` read `12.69 MB` vs `11.27 MB` (opening MP3 download timing noted in ROADMAP parking lot). `consoleProblems: 0`.

### Checks run

- `blender -b --factory-startup --python-exit-code 1 -P qa/t117/render_variants.py` and `qa/t117/export_chosen.py` (fixed Blender 5.3 Glare node socket `inputs['Type'].default_value = 'Fog Glow'`).
- `npx gltf-transform meshopt` check confirming `Canopy_grove_fill_*` and `Wishing_Crown` extras survive compression.
- `npm run typecheck` and `npm run build` (plus Vite fixture build injecting `qa/t117/crown.glb` against the current bake without editing the GLB).
- `node qa/t117-fixture-qa.mjs --no-build --label t117-fixture --views overview,creative,photography,studio,games,simple` (33 desktop/phone/landscape day/night shots, `0` console problems).
- `qa/t117/verify-web.mjs` (Chrome Metal WebGL): verified `hasCrown: true`, `vines: 14`, `strings: 8`, `bulbs: 56`, `fillCanopies: 8`, `foliageInPickables: false`, `animatedDiffBytes: true`, `highDay` `glowVal: 0`, `highNight` `glowVal: 1`, `low` tier `bulbs: 32` (`totalLeaves: 19,270`), `reducedMotion` `uCrownMotion: 0`, and `0` console errors/warnings across `sunrise`, `sunset`, `day`, `night`, `low`, and `reducedMotion`. Note: in the live Three.js `creative` view the panel sits on the right, and in `games` (`arcade`) the camera is below the crown, so all charms remain completely unobstructed.
- Visually inspected all variants, chosen Blender views, live WebGL before/after comparisons, sunset/sunrise twilight renders, phone views, and low-quality night overview.

### Screenshots

- ![Variants day and night](img/117-variants-day-night.jpg)
- ![Chosen Blender views by day](img/117-chosen-views-day.jpg)
- ![Chosen Blender views by night](img/117-chosen-views-night.jpg)
- ![Web overview before and after](img/117-web-overview-before-after.jpg)
- ![Web creative states: before, day, sunset, night](img/117-web-creative-states.jpg)
- ![Web phone, low tier, and sunrise](img/117-web-twilight-phone-low.jpg)

### Decisions

- Kept the existing `Canopy_grove_*` and `Anchor_grove_*` contract intact and added `Wishing_Crown` + `Canopy_grove_fill_*` so vines, leaves, blossoms, wires, and bulbs render instanced with **zero extra draw calls** and zero hitbox interference.
- Did not add `proxy_sphere` casters for the small fill puffs yet so existing ground bounce stays intact; task 118 can judge during the full bake whether soft fill shadows are even noticeable.
- Chose `lush` over `gentle` (too sparse) and `heavy` (bunched right-side bulbs, tighter film-lantern clearance).
- Left `blender/island.blend` and `src/assets/island/*` untouched because this task explicitly defers baking to task 118.

**Still open:**
- Task 118 runs the unified island bake (`npm run island` + `npm run optimize`) to bake `Canopy_grove_fill_*` and `Wishing_Crown` into `island.glb`. Until then, the live site keeps showing the current bake without the new crown dressing.
- Re-check the baked crown on the live site after task 118, including clicking each charm and viewing sunset/night on a real phone.
- Pre-existing `frameP95Ms` (host GPU contention) and `firstLoadTransferMB` (opening MP3 timing) QA warnings remain.
