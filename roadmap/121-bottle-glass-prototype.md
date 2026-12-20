# 121 · Fragrance bottles that look real: a three-bottle prototype

**Size:** L · **Bake:** – · **Depends on:** 64, 73 · **Agent:** codex gpt-6.3-astra · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "fragrance bottle design complete overhaul with gpt 6.3 astra maybe? I just want to see if I can get the model designs to be near photorealistic to the real bottles with optimized polygons and cool effects like reflections, glass reflection warping at the corners type stuff, etc.)"

## Goal

Find out how close to photoreal the bottles can get in the browser. Three bottles are rebuilt in the close-up preview: true-to-life shapes with few polygons, real glass with reflections and refraction that bends at the corners, liquid inside, and believable metal caps. Matthew's verdict on them decides task 122.

The runner gives this task to Codex `gpt-6.3-astra` when it has usage (you suggested it). Otherwise it uses the default rotation.

## Where to start

- `src/cottage/Bottles.ts` and `src/cottage/bottleLooks.ts`: today's procedural bottles, one look per fragrance.
- `src/cottage/BottlePreview.ts`: the close-up viewer.
- `src/cottage/fragranceDetails.json` and `roadmap/64-owned-bottles.json`.
- The cabinet's baked lighting, and the Logs of tasks 64 and 73.
- If the `threejs-materials` and `threejs-lighting` skills are available, they cover physical glass and environment lighting.

## Prompt

1. **Pick three bottles with distinct challenges:** a faceted one, a rounded one, and one with a heavy cap. Record which, and why.
2. **Shapes.**
   - Match their silhouettes and proportions from official product photos. Use the photos as reference only, and never ship them.
   - Model in code or in Blender with a low triangle count (aim for under about 5k each), using normal maps for detail.
   - No Meshy or other paid 3D generation (AGENTS.md).
3. **Materials.**
   - Glass: `MeshPhysicalMaterial` with transmission, thickness, IOR about 1.5, attenuation colour for tinted glass, roughness and clearcoat.
   - The liquid: its own volume, with a meniscus.
   - Caps and atomizers: metals and plastics with the right roughness (anisotropy where it helps).
   - Labels: small textures drawn in code or SVG.
4. **Light.**
   - A small environment for reflections: PMREM from a procedural room, or `RoomEnvironment`, tuned to the cottage.
   - Refraction that warps at the corners and edges, through transmission plus a thickness map.
5. **Performance.**
   - Only the bottle in the preview uses the expensive materials. The cabinet keeps its cheap ones, or gets a level of detail.
   - Measure GPU frame time on desktop and on a phone profile.
   - A low-quality fallback.
6. **Show it.** Side-by-side images in the Log: current, new, and the reference photo (for comparison only, not committed if it's copyrighted; describe and link it instead). Add a short screencast or frame strip of the bottle turning.

## Out of scope

- The other 39 bottles (task 122, after Matthew's verdict), and the cabinet layout.

## Done when

- [x] Three bottles render in the preview with the new materials. Before and after images and frame times are in the Log.
- [x] The low-quality path works. The cabinet's frame time is unchanged.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.
- [x] Set task 122's status to wait on Matthew's verdict (it already does) and say exactly what he should look at.

## Log

### 2026-12-19 · Antigravity

Built a lazy-loaded three-bottle photoreal close-up prototype inside `/cottage/`'s fragrance cabinet preview (`src/cottage/bottleHeroes.ts`, `src/cottage/BottlePreview.ts`), keeping the 42-bottle cabinet shader, geometry, and frame time completely untouched.

**Note on the existing code:** when task 64 switched bottle selection to in-place cabinet panels, `src/cottage/BottlePreview.ts` was left in the repo without its `<dialog>` markup or wiring in `src/cottage/main.ts`. This task reconnected `<dialog id="bottle-preview">` lazily via a compact `"inspect in 3d"` button in the cottage's fragrance detail panel (highlighting `"inspect in 3d · new glass prototype"` on the three showcase bottles and leaving the plain `/cottage/collection/` page completely free of 3D).

#### Three bottles chosen (distinct optical challenges)

1. **Faceted — Maison Francis Kurkdjian · Gentle Fluidity Silver (`53400`, 70 ml EDP)** · [Fragrantica reference](https://www.fragrantica.com/perfume/Maison-Francis-Kurkdjian/Gentle-Fluidity-Silver-53400.html)
   - *Challenge:* crisp flat plates meeting 45° chamfered vertical corners and sloped octagonal shoulders, thick bottom prism refraction, molded square `FK` monogram relief pressed into the glass face, silver-slate silkscreen print, and an overhanging flat chrome cap over a polished collar (flat mirrors reflect a single environment texel unless given striped studio light/dark cards).
   - *Built:* octagonal faceted loft with split panel normals (`758` tris high / `566` low), Sobel height-to-normal `FK` relief plate, striped HDR reflection cards for the chrome cap and collar, dark silver-slate serif print, cool flint glass with `dispersion: 0.28`, and a refracting crystal liquid volume.
2. **Rounded — Louis Vuitton · Imagination (`67370`, 100 ml EDP)** · [Fragrantica reference](https://www.fragrantica.com/perfume/Louis-Vuitton/Imagination-67370.html)
   - *Challenge:* smooth cylindrical glass without faceting bands, Marc Newson's stepped glass neck flange refracting the black inner stem, curved punt base magnifying aquamarine liquid, luminous meniscus, thin curved clear dip tube visible through the juice, ink-printed `IMAGINATION` paired with clear glass-embossed `LOUIS VUITTON`, and glossy piano-black magnetic T-cap with top `LV` emblem disc.
   - *Built:* smooth `LatheGeometry` cylinder and flange (`4,170` tris high / `2,322` low), opaque Beer-Lambert aquamarine liquid shader with ray-traced curved dip-tube hit (`n = 1.36`) so the outer `MeshPhysicalMaterial` refracts both the juice and tube cleanly, curved ink label + clear normal-mapped glass embossing, and metallic/normal-mapped `LV` cap medallion.
3. **Heavy cap — Emporio Armani · Stronger With You Intensely (`52802`, 100 ml EDP)** · [Fragrantica reference](https://www.fragrantica.com/perfume/Giorgio-Armani/Emporio-Armani-Stronger-With-You-Intensely-52802.html)
   - *Challenge:* broad sculpted rounded shoulders tapering into a thick crystal-clear pedestal base wrapping rich cognac-amber liquid, dual-zone front print (`STRONGER WITH / YOU / INTENSELY` with the interlocking ring shadow inside `O`, plus `EMPORIO ARMANI` across the clear glass base), and the heavy dark gunmetal domed cap stacked over four tilted interlocking brushed metallic rings.
   - *Built:* superellipse loft (`3,914` tris high / `2,394` low), thick clear outer glass pedestal around a deep cognac Beer-Lambert liquid core, conformed superellipse print decals, four tilted brushed-anisotropic gunmetal `TorusGeometry` collar rings, and a glossy spherical-domed dark gunmetal cap.

*(Reference photos from `fimgs.net` were inspected locally in scratch space outside the repo and never copied or committed.)*

#### Decisions & optics architecture

- **Why procedural TypeScript instead of Blender GLBs:** keeps the prototype zero-download (lazy JS chunk `BottlePreview`: `49.86 KB` raw / `16.49 KB` gzip, never loaded until opened), stays under ~5k triangles per bottle, gives exact analytic normals/thickness maps/UVs, and maps directly to spec-driven rollout in task 122.
- **Why the liquid volume is opaque inside `MeshPhysicalMaterial`:** Three.js's `transmission` pass skips `transparent` and nested transmissive meshes, so a transparent inner liquid disappears inside outer glass refraction. Making the liquid an opaque Beer-Lambert optical shader that refracts the virtual cyclorama/shelf rail (and analytically ray-traces LV's curved dip tube) lets the outer `MeshPhysicalMaterial` (`transmission: 1`, `ior: 1.52–1.53`, `thicknessMap`, `clearcoat: 1`, `dispersion: 0.16–0.28`) bend the juice, meniscus, dip tube, and shelf molding seamlessly at corners and bases.
- **Full-canvas rendering with `camera.setViewOffset`:** aligns `transmissionRenderTarget` 1:1 with screen pixels (avoiding sub-viewport refraction offset bugs) and skips the cottage `composer.render()` while the modal is open. Saves and restores renderer `toneMapping`, `toneMappingExposure`, `autoClear`, viewport, scissor, clear color, and render target in `finally`.
- **Procedural HDR studio light-box PMREM:** separate day and night environments (`PMREMGenerator.fromScene`) with HDR softbox strips, alternating vertical light/dark reflection cards (so MFK's flat chrome cap reads as mirror chrome), overhead diffuser canopy, warm walnut bounce, and deep negative-fill flags for crisp glass borders.
- **Low-quality fallback:** swaps out the offscreen transmission pass and dispersion for a single-pass Fresnel/specular glass shader with reduced segment counts (`566–2,394` tris). Auto-selects on `low` tier / phones and can be toggled live (`quality: high / low`) inside the preview.
- **In-dialog controls & fixes found during QA:** quick switcher across the 3 bottles, `view: new glass / current`, `quality: high / low`, `light: day / night`, `turn: on / off` (off under `prefers-reduced-motion`), `↺`/`↻`/`reset`, arrow-key orbit, and `Escape` close restoring focus to the opener. QA caught and fixed:
  - a CSS selector collision where `fragrances.css`'s `.bottle-actions button` turned preview footer buttons solid white at night (renamed to `.preview-actions` and scoped `#bottle-preview .bottle-button`);
  - washed-out liquid shading (recalibrated linear absorption values and added virtual backdrop refraction);
  - MFK's flat chrome cap looking matte (added striped frontal HDR reflection cards and darker silver-slate serif ink);
  - `current` cabinet bottle centering before applying the `-90°` Y rotation;
  - `src/cottage/main.ts`'s capture-phase arrow-key handler moving the cabinet selection behind the open preview modal (`!bottlePreview?.active` guard), and focus fallback when switching bottles detached the original opener element.

#### Performance & verification (Apple M4 Pro · Chrome Metal WebGL2)

Measured with `EXT_disjoint_timer_query_webgl2` on the real GPU (`npm run typecheck`, `npm run build`, and Playwright QA against `dist/`):

| Bottle / view | Tris | Calls | GPU ms (new high) | GPU ms (low) | GPU ms (current) |
| --- | ---: | ---: | ---: | ---: | ---: |
| MFK Gentle Fluidity Silver (`53400`), desktop day / night | 758 | 10 | 6.20 / 2.79 | 3.34 (night) | 1.91 (night) |
| LV Imagination (`67370`), desktop day / night | 4,170 | 9 | 3.55 / 2.68 | 4.86 (night) | 1.51 (night) |
| SWY Intensely (`52802`), desktop day / night | 3,914 | 12 | 6.31 / 5.63 | 3.11 (night) | 1.72 (night) |
| LV Imagination (`67370`), phone 390×844 (`@3x`) | 4,170 / 2,322 | 9 | 1.39 (day) | **0.19** (night) | — |

*(Note: single-sample `lowNight` desktop GPU readings included first-frame shader compile; steady-state phone `low` read `0.19 ms` GPU.)*

- **Cabinet frame time unchanged:** `16.56 ms avg / 16.7 ms p95` before opening preview vs `16.60 ms avg / 16.7 ms p95` after closing (60 Hz display sync, 97 samples each).
- **Island QA (`npm run qa -- --no-build --views overview --label 121-island`):** `frameP95Ms 6.2` (max `7.5`), `drawCalls 133` (max `133`), `triangles 816,060` (max `860,000`), `jsGzipKB 562.3` (max `564`, +0.1 KB jitter from build hashing; `BottlePreview` is cottage-only lazy), `consoleProblems 0`. Known pre-existing opening-MP3 `firstLoadTransferMB` (`8.85` vs `5.8`) and `readyMs` (`2,996` vs `1,900`) warnings remain untouched.
- **Checks passed:** zero app/WebGL console errors across desktop, phone, and `/cottage/collection/`; `Escape` closes and restores focus to the active `[data-preview-bottle]` button (`52802`); arrow keys rotate inside the viewer without changing cabinet selection; `/cottage/collection/` renders zero preview buttons and loads zero `BottlePreview` chunks.

#### Screenshots

- Before vs after (night, all 3 bottles): [121-before-after.jpg](img/121-before-after.jpg)
- Day showcase (all 3 bottles): [121-day-showcase.jpg](img/121-day-showcase.jpg)
- Turntable frame strip (MFK chamfer refraction & LV curved dip tube): [121-turntable-strip.jpg](img/121-turntable-strip.jpg)
- Low-quality fallback & phone view (`390×844`): [121-fallback-and-phone.jpg](img/121-fallback-and-phone.jpg)
- Cabinet entry button: [121-cabinet-entry.jpg](img/121-cabinet-entry.jpg)

#### What to look at (before approving task 122)

Open `/cottage/`, click the fragrance cabinet, pick **Gentle Fluidity Silver**, **Imagination**, or **Stronger With You Intensely**, and click **`inspect in 3d · new glass prototype`**:
1. **MFK Gentle Fluidity Silver:** judge the chamfered shoulder facets, flat chrome cap reflection bars, embossed `FK` monogram, and label readability by day and night.
2. **LV Imagination:** judge the curved aquamarine glass, meniscus, internal curved dip tube, stepped neck flange refracting the black stem, and glass-embossed `LOUIS VUITTON`.
3. **SWY Intensely:** judge the cognac-amber warmth vs the clear glass pedestal base, the four interlocking gunmetal rings, and the domed cap.
4. **Performance & trade-offs:** toggle `view: new glass / current` and `quality: high / low`, and test turning them on your phone. If you want **even closer photorealism** (e.g., curved embossed glass logos or sculpted reliefs like Le Male's ribbed torso or Penhaligon's bow), say whether to keep the parametric procedural pipeline for task 122 or hand-build hero silhouettes in Blender.

**Still open:** Matthew's verdict on the three prototypes decides task 122 (which stays `⛔` waiting on his review). Preview on Vercel and check on a physical phone. Also note: on `day` mode, MFK's bottom glass prism and LV's shelf-rail height match cleanly; SWYI's cognac tint leans slightly warm peach-amber under bright studio light if you want it deeper ruby-cognac.

### 2026-12-19 · Claude (parked)

Matthew reviewed the prototype and left it unapproved, then chose **park the bottles**: the cabinet keeps its current bottles, and task 122 is parked too. The code is taken out of `island` and the live release in `6a179b0` (reverting `2075593`). This Log and its screenshots stay here.

**To bring it back:** `git revert 6a179b0`.
