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
*(filled in while working)*
