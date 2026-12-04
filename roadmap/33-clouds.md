# 33 · Big soft particle clouds

**Size:** L · **Bake:** no · **Depends on:** 1, 4 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "clouds as large VFX particle animations instead of polygons and larger"

## Goal
The island floats in a sea of big, soft, billowing clouds that look painted and volumetric instead of faceted balls. They're lit by the sun by day and moon-tinted indigo by night.

## Prompt
1. **Today:** `src/world/Clouds.ts` uses instanced faceted icosahedron puffs (a sea below the island plus horizon cumulus), sized by tier.
2. **New approach:** each cloud is a cluster of camera-facing soft sprites (about 20–60 quads) built from a noise texture, generated in a shader or as a small baked webp.
   - Fake scattering: brighter on the sun side, a silver lining near the sun direction, darker cores, indigo by night (task 4).
   - Clusters slowly drift and morph (sprites orbit and scale gently).
   - Bigger overall, with the cloud sea under the island thick enough that the island truly floats.
   - The intro flight passes *through* them.
3. **Rendering:** sort per cluster, premultiplied alpha, no depth write. Soft fade where sprites meet the island and near the camera, to avoid hard intersections.
4. **Performance is the risk here (overdraw):**
   - Cap the total sprite count and the screen coverage of sprites per tier.
   - Consider rendering the far cloud sea at half resolution into a render target, composited in the existing post chain.
   - Measure with the task 1 harness at every tier.
5. Keep the style painterly-soft to match the island, not photoreal.

## Done when
- [x] Overview, intro flight and close views by day and night look clearly softer, bigger and more alive. Compare side by side.
- [ ] Frame time on desktop, and in task 3's phone check, is within budget. *The clouds cost the same as the old ones in every resting view, measured with them switched on and off in the same page. But the absolute `npm run qa` check couldn't be confirmed while other apps were loading the GPU; see Checked. The phone screenshots are fine.*

## Log
**2026-12-04 · ready for review**

### What you'll see
- **Soft, billowing clouds instead of faceted balls.** Every cloud is now a cluster of soft painted puffs: rounded lobes over a flatter base, with wispy edges.
  - By day they're lit cream-white on the sun side and soft lavender underneath, picking up the sky colour, with a warm silver lining on their thin edges when you look toward the sun.
  - At night they're moonlit indigo-grey with a faint cool rim, and they stand out much more against the night sky than before.
- **Bigger, and a real sea of clouds.** The sea under the island is thicker and spreads right underneath it, so the island floats on it in the side views.
  - The horizon cumulus are larger (32–54 m clusters; they were 22–40 m).
  - A few small clouds still drift near the island for parallax.
- **The intro flight rises out of the clouds.** It starts inside the sea: you see the island's silhouette through the mist, then climb out of it into clear air.
  - Before, it started under one big flat-shaded blob.
- **Alive:** each puff sways slowly around its cloud's centre, bobs, swells and shrinks a little, and tilts. The whole sky still turns slowly.
- **Per quality tier:**

  | | Clusters | Puffs |
  |---|---|---|
  | High | 88 | 1,304 |
  | Medium | 68 | 788 |
  | Low (phones) | 54 | 518 |

![Day: before, after, and the low tier (overview, from the side, toward the horizon, from below)](img/33-clouds-day.jpg)

![Night: before and after](img/33-clouds-night.jpg)

![The intro flight before and after, by day and night (0.4, 1.4, 2.4 and 3.4 s in)](img/33-clouds-intro.jpg)

![The four puff shapes, painted once at load: density, and the same shapes lit from the upper right using their stored normals](img/33-clouds-atlas.jpg)

### Decisions
- **No image file.** The four puff shapes are painted once at load on the GPU into a 512 px texture.
  - Each shape stores how dense it is, which way its surface faces (so it can be lit like a dome) and how deep a point is inside it (for darker cores).
  - That adds nothing to the download. The shapes are fixed by a seed, so every visit gets the same sky.
- **One draw call for all the clouds.** One instanced quad, with each puff's position, size, shape and cloud stored per instance.
  - The CPU re-sorts the puffs back to front only when the camera moves or turns (or every 2 s for the drift): about 0.1–0.2 ms on a 4×-slowed phone CPU.
- **Lighting is faked, not volumetric.** It combines three things:
  - the puff's own dome shape against the light;
  - which side of its cloud the puff is on;
  - how high it sits in the cloud (bases are darker and tinted by the sky).
  - The silver lining uses the light direction, so by night it follows the moon.
- **Flying through the clouds without hard edges:**
  - Puffs fade out as the camera gets close (from 0.6× to 0.12× their size), and when one alone would fill more than about a screen and a half.
  - Puffs under the island are kept below its rock, so a flat sprite never cuts through it in a visible line. The brief's other option, a depth-based soft fade, would need a depth texture the post chain doesn't have.
- **No half-resolution render target.** Measured, the full-resolution clouds cost about what the old ones did in every resting view, so the extra pass wasn't worth it. It's the next step if a phone ever struggles.

### Checked
- **Cost of the clouds.** Timed directly by drawing the same frames with the clouds on and off in one page (median of 6 × 25 frames), at the QA resolution of 2304 × 1440, against the task 32 build:

  | View | Before | After |
  |---|---|---|
  | Overview | 0.38 ms | 0.24–0.33 ms |
  | From the side | 0.38 ms | 0.5–0.6 ms |
  | From below | 0.15 ms | 0.24–0.56 ms |
  | Intro, inside the sea | 0.05 ms | 2.7 ms |

  - The intro's 2.7 ms lasts its first 2 s or so: the whole frame is 9.2 ms there, inside a 60 fps frame.
  - On low quality the clouds cost 0.0–0.44 ms, about the same as before (−0.2 to 0.14 ms).
- **`npm run qa` (`qa/task33`):**
  - Triangles: 862k → 744k (the old clouds were 120k triangles; the new ones are 2.6k).
  - Draw calls: 117 → 115.
  - JS: 252.9 → 253.8 KB gzip. First load unchanged at 7.12 MB.
  - No console problems.
  - Photography render time 7.0 → 5.4–5.8 ms.
- **Frame p95 read 14.8 ms against the 7.5 ms budget, but the machine was loaded.** Spotify was at about 100% CPU, plus the window server and a browser, and at the start a `vercel` process at 118%.
  - Side-by-side runs in the same conditions: overview p95 14.0 and 14.9 ms (task 32) vs 14.4 and 15.8 ms (task 33); render 9.4 and 10.1 vs 9.8 and 10.0 ms; frame rate 99 and 94 vs 96 and 94.
  - That's within the run-to-run noise, consistent with the direct timing above.
  - Rerun `npm run qa` on a quiet machine to confirm the absolute budget.
- **Phone (task 3's check):** the QA phone and landscape screenshots of every view look right by day and night. On an emulated phone (390 × 844, low tier) the puffs sort in about 0.1–0.2 ms with the CPU slowed 4×.
