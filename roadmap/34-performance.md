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
- [x] A before/after table of frame time, GPU memory, download size, draw calls and time-to-interactive, showing clear gains and no visual regressions.

## Log
**2026-12-04 · ready for review**

### What you'll see
Nothing looks different: that was the point. What changes is how it feels.
- **It's ready sooner:** about a third faster on a desktop, and a phone on 4G can step onto the island after 6.3 s instead of 11.1.
- **No freeze as the loader fades.** Before, the first frame of the island locked the page for half a second or more, just as the loader started to fade (or just as the "enter" button appeared). It's gone.
- **Reading a section is lighter on the battery:** once nothing has been touched for 2 s, the island behind the panel draws 30 frames a second instead of 60 (or 120). A mouse move or key press brings it straight back.
- **The first switch to night** shows one ~0.1 s frame at the click on a desktop (~25 ms on a phone): that's when the night lighting goes onto the graphics card now (below).

### Measured first: the top costs at the start
- **GPU memory:** 191 MB of textures on every tier, phones included. The two 4096² light maps were 85 MB each, the two arcade screenshots 8 MB each.
- **The first frame:** both light maps were decoded from WebP and uploaded inside it (about 250 ms each), and all 21 shaders compiled there too. Each lighting variant is only built by Metal on the first draw, which adds more.
- **Download:** the two light maps were 3.9 MB of a phone's 7.07 MB first load.
- **Hover picks:** the pointer's ray was tested against every triangle of the ground (0.9 ms per ray), the cottage (0.6 ms), the tree and the rest, every third frame while the mouse moves: about 2 ms of a desktop frame, and four times that on a phone.
- **Draw calls (115 for the scene) and the steady frame time** weren't the bottleneck: QA's p95 was within budget before this task.

### What changed
- **Light maps:**
  - **2048² on the low tier** (phones, iPads): a quarter of the GPU memory (22 MB each instead of 89) and half the download. The bake pipeline (`build_island.py`, `denoise_lightmaps.py`) now writes `lightmap_{day,night}_2k.webp` beside the 4096² ones.
  - **The night map comes later on a daytime visit.** It's fetched once the intro has flown in (or at the switch, if that's sooner), and only goes onto the GPU when night comes. A visit that stays in the day never spends those 89 MB (22 on a phone). A visit that starts at night (8 pm to 6 am, or `?time=night`) loads it up front as before.
  - **Decoded off the main thread** (as an `ImageBitmap`), uploaded behind the loader, and the decoded copy is let go once it's on the GPU (64 MB of memory each, otherwise). Safari before 17 and Firefox before 98 get an `<img>` instead, the same rule three's own glTF loader uses for their buggy `createImageBitmap`.
- **Shaders and the first frame:** `renderer.compileAsync` compiles every material during the loader (bound to the composer's buffer, so it builds the variants actually drawn). Then one frame is drawn behind the loader, which pays for the post-processing shaders, their buffers and Metal's first-draw work.
- **Screens and photos** are scaled to 768 px (arcade, workshop) and 512 px (polaroids) before upload: 2 MB of GPU memory per screenshot instead of 8. The arcade's first picture waits for a quiet moment instead of joining the first load.
- **Hover picks** use a spatial index for the six meshes over 2,000 triangles: cottage, ground, workshop, tree, windmill and chess pieces (`src/core/FastPick.ts`): leaves of 96 triangles sorted along a Morton curve, visited nearest box first.
  - The ground's 0.905 ms per ray is now 0.012 ms, the cottage's 0.605 ms is 0.0047 ms, and the tree's 0.274 ms is 0.0019 ms.
  - It gives exactly the same hits as three's own raycast: 0 mismatches over 3,000 rays on those six meshes, worst distance difference 5×10⁻⁶ m.
  - The indexes (2 to 9 ms each) are built in idle time after loading.
- **Idle frame rate in close-ups:** 30 fps after 2 s without input, kept out of the resolution adapter (it would otherwise read the cap as a slow device). `exp.idleCap` turns it off: QA's frame-time pass does, and so should walk mode or any game that plays in a view without pointer input.
- **Bundle:**
  - The map's drawing code and the island outline it draws from are now a separate chunk (12.6 KB gzipped), fetched 8 s in or when the map is first opened. Opened before that, it arrives in about 60 ms and the places pop up as usual.
  - `lil-gui` is removed (it was installed but never imported).
- **QA:**
  - Island shots hold the bob still (`island.settle(true, true)`), so compares no longer show the whole island a few pixels up or down.
  - The perf pass turns the idle cap off.
  - `qa/budget.json` is re-baselined to the new numbers and gains a `readyMs` limit.

### Before and after
The old build (`7f58ccb`) and this one, side by side on the same Mac (Apple M4 Pro, Chrome). Ranges are over 2–3 runs each, run alternately; desktop is 1440×900 at 2×, the phone 390×844 at 3×.

| | Before | After |
|---|---|---|
| Ready (loader done): high / medium / low | 1.71–1.91 / 1.35–1.43 / 1.33–1.43 s | 1.28–1.31 / 0.95–1.0 / 0.76–0.84 s |
| Longest frame once the loader starts to fade: high / medium / low | 585–805 / 516–535 / 534–560 ms | 17–50 / 17–27 / 17–28 ms (17 in most runs) |
| Longest frame on the first flight to a section | 17–33 ms | 17–33 ms |
| GPU memory for textures: high and medium / low | 191 / 191 MB | 92 / 28 MB (night adds 89 / 22 MB when it comes) |
| Download to the end of the intro (QA, desktop) | 7.14 MB | 5.2 MB |
| Phone on 4G (9 Mbps, 150 ms, 4× slower CPU), daytime visit, until "enter" is ready | 11.1 s, 7.07 MB | 6.3 s, 3.85 MB |
| The same, a visit that starts at night | 11.0 s, 7.07 MB | 7.1 s, 4.76 MB |
| JavaScript on the first load (gzip) | 269.6 KB | 259.0 KB, plus the map's 12.6 KB when wanted |
| Draw calls, overview (scene / all passes) | 115 / 230 | 115 / 230 |
| Frame time p95, overview / photography (QA, vsync off) | 11.2 / 8.6 ms | 11.6 / 9.2 ms (the same, within noise) |
| Frames drawn per second in a close-up at rest (on a 120 Hz screen) | 120 | 30 |
| One hover pick, ground mesh | 0.905 ms | 0.012 ms |

- **Correcting the baseline:**
  - The first-frame measure from the start of this task said "17–50 ms" for the old build. It was wrong: it skipped the frame gap that *started* just before the loader began to fade, which is exactly the half-second freeze.
  - The harness now counts any frame gap from the moment the fade starts. The table uses the corrected measure for both builds.
- **Frame times:** this Mac's GPU was busy with other work all day, so absolute p95 (11+ ms against 5.4–6.0 on 2026-12-03) can't be compared with earlier tasks. Old and new were measured side by side and match, as expected: nothing in the steady-state drawing changed.

### Checked
- **`npm run qa`** for both builds (`qa/task34-base`, `qa/task34`; `qa/compare.html`): 69 shots each, 0 console problems, every budget met except the p95 above.
  - The shot differences are the falling petals and which screenshot the arcade happens to be showing.
  - The phone shots at 2048² are indistinguishable from 4096² at that size, and the arcade's 768 px picture is sharp up close.
- **Night, every way in, with no errors:**
  - a visit that starts at night;
  - switching before the night map has arrived (it's fetched at once and fades in);
  - switching later;
  - an old Safari user agent (`<img>` path), by day and switching to night.

  In each, the lighting matches the old build.
- **The idle cap:**
  - 120 → 30 renders a second in a close-up after 2 s.
  - Straight back to 120 when the mouse moves, and 30 again 2 s after it stops.
  - The resolution is untouched and the slow-device check isn't fed.
- **The map's chunk:** not loaded until it's wanted. Opening the map the moment the intro ended drew it in 62 ms, and all six places popped up.

### Decisions
- **2048² WebP for the low tier, not KTX2.** I didn't try KTX2:
  - ETC1S tends to band and block on smooth baked light.
  - UASTC is 8–20 MB per map to download.
  - Both need the Basis transcoder (a few hundred KB of WASM) on every visit.

  WebP at 2048² met the brief's phone targets (60 MB or less, about 4 MB first load) on its own. KTX2 is still worth trying for the desktop tiers if GPU memory there ever matters (92 MB now).
- **The night map is fetched after the intro, not on demand.** On demand would save a daytime visitor about 1–2 MB more, but the first switch to night would then wait on the network.
- **Draw calls aren't merged.** The island model is being rebuilt (Codex's uncommitted work), so merging meshes now would conflict with it. 115 scene draw calls is well within budget.

### Still open
- **iPads:** whether recent ones can take the medium tier needs a real device. They still get low, which now means 28 MB of textures.
- **Re-measure frame time on an idle GPU** and tighten `frameP95Ms` if it's still well under 7.5 ms.
- **Codex's island rebuild** has new 4096² light maps. The 2048² ones in the working tree are made from them, so they match; the committed ones match the committed maps. A re-bake writes both.
- **Two screen shaders** (the arcade and workshop CRTs) are added after loading, so with `?skip` they still compile in the first visible frame (the longest one measured there was 17–50 ms). Through the "enter" button they're compiled behind the loader.
