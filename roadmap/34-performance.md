# 34 · Performance pass

**Size:** M · **Bake:** maybe · **Depends on:** 31, 32, 33 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "performance improvements (especially with all the things I'm adding, keep this in mind)"

## Goal
After all the new effects and assets, the island loads faster, uses less memory, and holds a smooth frame rate on laptops and phones, with measurements to prove it.

## Prompt
1. **Measure first:** task 1 harness at all tiers, plus a Chrome performance trace of the intro, idle orbit, and a section fly-to. List the top costs before touching anything.
2. **Likely wins** (do the measured ones):
   - **GPU memory and load:** convert the lightmaps to **KTX2** (UASTC or ETC1S via gltf-transform/toktx, loaded with `KTX2Loader`). Today two 4096² RGBA textures take about 170 MB of GPU memory. Consider 2048² on the `low` tier.
   - **Shader compile hitches:** pre-compile with `renderer.compileAsync` during the loader screen.
   - **Draw calls:** merge static meshes per material where hotspots allow. Check instancing for flowers, petals and clouds.
   - **CPU:** profile the per-frame `update()` work (hover raycast every 3 frames, label projection, particles).
   - **Idle:** when nothing moves and there's no input, drop to a lower render rate, and pause when the tab is hidden (already done).
   - **Bundle:** code-split rarely used systems (settings, map, chess, fishing load on demand). Remove unused dependencies (`lil-gui` is installed but never imported).
3. Update `qa/budget.json` to the new, better numbers so regressions are caught from now on.

## Done when
- [ ] A before/after table of frame time, GPU memory, download size, draw calls and time-to-interactive, showing clear gains and no visual regressions.

## Log
*(filled in while working)*
