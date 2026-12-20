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

- [ ] Three bottles render in the preview with the new materials. Before and after images and frame times are in the Log.
- [ ] The low-quality path works. The cabinet's frame time is unchanged.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.
- [ ] Set task 122's status to wait on Matthew's verdict (it already does) and say exactly what he should look at.

## Log
