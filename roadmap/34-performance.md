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

### Requirements from task 3 (mobile audit)
- **Measured on every tier, including phones:**
  - about 187 MB of textures: two 4096² lightmaps at 85 MB each with mipmaps, and two 1600×938 arcade screenshots at 8 MB each.
  - the 3.9 MB of lightmaps is most of a phone's 7 MB first load.
- **Targets for the low tier:**
  - 60 MB of textures or less: 2048² lightmaps, or KTX2.
  - a first load of about 4 MB or less.
  - Check with `?stats` and the same 4G run as task 3: 9 Mbps, 150 ms latency, 4× slower CPU, empty cache. The baseline is 9.6 s until "step onto the island" is ready.
- **iPads** get the low tier (coarse pointer), at pixel ratio 1.25 on a 2× screen. Check whether recent iPads can take medium.
- **QA shots move with the island's bob** (±0.22), so compare diffs show noise. Pin the bob, or the time, while shooting.

## Done when
- [ ] A before/after table of frame time, GPU memory, download size, draw calls and time-to-interactive, showing clear gains and no visual regressions.

## Log
*(filled in while working)*
