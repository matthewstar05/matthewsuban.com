# 32 · More visible falling pink petals

**Size:** S · **Bake:** no · **Depends on:** 19 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "falling pink petals on the tree island aesthetic"

## Goal
Pink petals visibly drift and tumble from the wishing tree and settle on the grass, so the tree feels like it's always in gentle blossom.

## Prompt
1. **Petals already exist** in `src/world/Particles.ts` ("petals from the grove canopy: fall, swirl, ride the wind"), with a near-white pink colour range and size 0.13, which is why they barely read. Measure the current count and look.
2. **Make them read:**
   - A real petal shape (a small rounded teardrop sprite or quad with a notch) instead of a dot.
   - Saturated sakura pinks with slight variation.
   - Size about 0.18–0.25.
   - A tumbling flutter (rotation plus wobble on the fall path), riding `G.uGust`.
   - Short bursts when gusts pick up.
3. **Landing:** petals land and rest on the ground for a few seconds, then fade. Use the ground height from the terrain or a cheap analytic approximation, not a per-petal raycast.
4. **Bloom tie-in:** add a sprinkle of pink blossom clusters in the grove canopy (`src/world/Foliage.ts`, grove tree only), so the source is visible.
5. **Tiers:** fewer petals on `low`. Reduced motion slows them a lot. Keep it to one draw call.

## Done when
- [x] Petals are clearly visible from the overview and lovely up close. Compare clips side by side.
- [ ] Frame time is within budget. *No regression in side-by-side runs against task 31. The absolute check (7.6 ms of 7.5) was taken while other apps were loading the GPU, and needs a rerun on a quiet machine; see Checked.*

## Log
**2026-12-04 · ready for review**

### What you'll see
- **Real sakura petals fall from the wishing tree.** Before, they were tiny near-white dots you could barely see.
  - Each petal is rounded and widest past its middle, with the little notch at its tip and a narrow base that's paler than the rest.
  - They come in three saturated pinks, about 0.2 m across (0.18–0.25 m; they were 0.13 m).
- **How they fall:**
  - They let go from all over the underside of the crown, and spin and flip edge-on as they tumble.
  - They drift side to side and hesitate as they flutter, and the breeze carries them downwind (further in a gust).
- **They settle on the grass.** Each one lies flat (foreshortened as you'd see a petal on the ground) for 3–6 s, then fades.
  - A petal blown past the island's edge keeps falling, and fades below the rim.
- **Gusts shake loose a burst.** When a gust picks up (about every 45 s), around 110 extra petals are torn off the crown's surface over 2 s and flung downwind in a flurry.
- **The tree is in blossom.** Clusters of two to four little five-petalled pink flowers are dotted over the wishing tree's crown, mostly on its upper side, so you can see where the petals come from. About 660 flowers on high quality.
- **At night, fewer petals:** about a third keep falling, in a dimmer, cooler pink. The rest fade out as dusk comes on and return at dawn, with nothing popping.
- **Low quality:** 76 steady and 46 burst petals (high has 180 and 110; medium 126 and 77), and fewer flowers, in step with the leaves.
- **Reduced motion:** the petals fall at a quarter of the speed, with no bursts. Changing the setting changes their speed without a jump.

![Up close, before and after (1.5 s apart)](img/32-petals-close.jpg)

![The overview before and after, and the blossom up close](img/32-petals-overview.jpg)

![At night (about a third of the petals), and a gust's burst from further back (0, 2, 4 and 8 s after it picks up)](img/32-petals-night-burst.jpg)

### Decisions
- **Each petal's whole path is fixed by when it let go.** That's what lets a petal land and stay put with no CPU work per frame.
  - The gust is a known function of time (two sines in `Experience`), so the shader works out the gust at the moment each petal let go and drifts the petal by that.
  - Each round, a petal lets go from a slightly different spot.
- **Landing uses a height map, not raycasts.** A 32 × 32 map of the ground under the tree, 0.8 m apart, is taken from the terrain's upward-facing triangles once at load, in one pass over its 16,490 triangles.
  - Each petal finds where its path meets the ground in two quick steps.
  - Off the island the map says "no ground", so those petals just keep falling.
- **Bursts:** the CPU watches the gust cross 0.55 on its way up and records the time in one uniform; the burst petals key off that.
  - Bursts are at least 40 s apart, so the last one has settled. Simulated over an hour, that's 75 bursts, 42–57 s apart.
  - A page that loads mid-gust waits for the next one.
- **Still one draw call.** The steady and burst petals share one set of points.
  - A petal that's invisible (waiting for a burst, faded out, or thinned at night) is clipped in the vertex shader, so it costs no pixels.
  - The same now applies to pollen at night and fireflies by day. They used to be drawn invisibly.
- **The blossom adds no draw call.** Each flower is five extra leaves in the existing leaf mesh, ringed round a centre: +26k triangles in all.
  - They use their own random stream, so every existing leaf on every tree stays exactly where it was.

### Checked
- **Frame time.** Measured in an uncapped Chrome, the way `npm run qa` does, alternating with the task 31 build:
  - Under the tree, close up, with the most petals on screen: high tier median 3.9–4.0 ms on both builds, p95 5.5–5.6 ms vs 5.8 ms. Low tier 2.8 → 3.0 ms.
  - `npm run qa`'s scenes: overview p95 7.5–7.6 ms on both builds; photography 6.0–6.1 ms vs 6.1–6.2 ms. Draw calls are the same (117).
- **The budget check** (`qa/task32`) passes everything except frame p95: 7.6 ms against 7.5.
  - Other apps were loading the GPU throughout: Spotify's renderer at about 90% CPU, plus a browser renderer and the window server. The task 31 build, which measured 5.6 ms earlier in a quieter moment, measured 7.5–7.7 ms and later 10.7 ms in the same conditions.
  - So it's the machine, not the petals. Rerun `npm run qa` when it's quiet to confirm.
- **Other numbers:** triangles 836k → 862k (budget 1.1M). JS 249.9 → 252.9 KB gzip. First load unchanged at 7.12 MB. No console problems, day or night.
- **Behaviour:**
  - The petal clock runs at 1× normally and 0.25× with reduced motion, and switches without a jump (checked live, both ways). No bursts with reduced motion.
  - Night to day: the petals come back gradually over the ~3 s change.
