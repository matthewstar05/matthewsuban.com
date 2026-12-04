# 2 · Cache-safe file names for the island model and lighting

**Size:** S · **Bake:** no · **Depends on:** – · **Status:** see the [board](../ROADMAP.md#board)

> *(Not from your list; found while setting up the deploy.)* `vercel.json` tells browsers to keep `/models/*` and `/textures/*` for a year without re-checking. The first re-bake (task 16) would ship a new island that returning visitors never download.

## Goal
Every time the island is re-baked, its files get new names automatically, so everyone sees the latest island while unchanged files stay cached.

## Prompt
1. Move the runtime island assets into Vite's asset graph so Vite fingerprints them. Put `island.glb`, `lightmap_day.webp` and `lightmap_night.webp` in `src/assets/island/`, and load them via `?url` imports in `src/core/Experience.ts`. Import `island-meta.json` as a JSON module so it ships inside the bundle and needs no extra request. `assetsInlineLimit: 0` is already set, so nothing will be inlined.
2. Point the pipeline at the new location: `blender/build_island.py` (webp + meta output) and `scripts/optimize-assets.mjs` (glb output).
3. `vercel.json`: replace the `/(models|textures)/(.*)` rule with an immutable rule for `/assets/(.*)`. Hashed files are safe to cache forever, and Vite already writes JS and CSS there.
4. Update the README's "where things live" and "rebuilding the island" sections.

## Out of scope
Compressing the textures (KTX2 is task 34). Voxism and photo assets, which get their own handling in their tasks.

## Done when
- [ ] `npm run build` emits `dist/assets/island-<hash>.glb` and hashed lightmaps, and nothing remains under `dist/models` or `dist/textures`.
- [ ] Dev server and production preview both load the island, with no console errors.
- [ ] A dummy change to one lightmap changes only that file's hash.
- [ ] After deploy, `curl -I` on a hashed asset shows the immutable header, and the HTML is not cached long-term.

## Notes and risks
`public/models/` currently holds the files the live site uses. Move them with `git mv` so history follows.

## Log
**2026-12-03 · approved and shipped**

What changed:
- `island.glb`, `lightmap_day.webp`, `lightmap_night.webp` and `island-meta.json` moved (`git mv`) from `public/models` and `public/textures` to `src/assets/island/`.
- `src/core/Experience.ts` imports them (`?url` for the three files, the meta as a JSON module, now inside the bundle). The production build emits `assets/island-CkumY3st.glb`, `assets/lightmap_day-CYdKe-d6.webp` and `assets/lightmap_night-DPfDksWM.webp`. `tsconfig.json` gains `resolveJsonModule`.
- The pipeline writes there now: `blender/lib/export.py` has one `ASSET_DIR` used by `build_island.py`, `export_only.py` and `denoise_lightmaps.py`, and `scripts/optimize-assets.mjs` points at the same folder.
- `vercel.json`: the year-long immutable cache rule moved from `/models` and `/textures` to `/assets/(.*)`, which only holds fingerprinted files.
- README: where the files live, and why.

Verified:
- **Hashes:** appending one byte to the day lightmap changed only `lightmap_day-*.webp` and the small JS entry that points to it. The model, night lightmap and CSS kept their names. Restoring the file restored the original names (the build is deterministic). *The prompt said "only that file's hash". The JS entry changing too is expected and harmless: `index.html` is never cached, so it always points to the current entry.*
- **Pipeline:** re-ran `export_only.py` + `npm run optimize` (no bake). Both wrote to `src/assets/island/`, and the new `island.glb` was byte-identical to the committed one.
- **Site:** `npm run qa` (task2) passes every budget with 0 console problems. First load is now 9 requests instead of 10 (the meta is bundled), same 6.95 MB. The dev server also loads the island (`--dev`, 8 shots, no problems).
- **After it went live (2026-12-03):** `curl -I` on production shows `public, max-age=31536000, immutable` for `assets/island-CkumY3st.glb`, both lightmaps and the JS entry. `/` shows `max-age=0, must-revalidate`, so a new deploy is picked up on the next visit. The old `/models/island.glb` now returns 404.

Checks: typecheck ✅ · build ✅ · qa ✅ · I read the diff myself; no review agents (the change is covered by the build, qa, and the hash and pipeline tests above).
