# 4 · Deeper indigo night sky

**Size:** S · **Bake:** no · **Depends on:** 1 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "night sky a darker more potent indigo"

## Goal
Night reads as a rich, deep indigo instead of the current muted navy, while the island stays readable and the stars and moon pop more.

## Prompt
1. The night palette lives in `src/world/DayNight.ts` (`NIGHT`: `top #121a3a`, `horizon #3b4c86`, `fog #2b3868`, `ambient #36457a`). `src/world/Sky.ts` hard-codes the below-horizon night colour (`vec3(0.18,0.22,0.42)`). Move that colour into the palette so there's one source of truth.
2. Produce **three variants** (e.g. deep indigo, violet-indigo, near-black indigo) that keep a horizon gradient and saturated violet-blue hues. Render each with the task 1 harness at night: overview, contact and creative views, desktop and phone. Put them side by side in the Log and **let you pick** before finalising.
3. Fog colour drives how distant parts of the island fade, and ambient drives grass and foliage shading. Retune both so the island doesn't turn muddy or flat purple. Compare against the baked night lightmap, which can't change without a bake, so the runtime colours must suit it.
4. Retune star brightness and moon glow so they read against the darker sky. The bloom threshold is 0.86, so check the moon doesn't bloom into a blob.

## Out of scope
Re-baking the night lightmap. Clouds at night (task 33 retints them).

## Done when
- [ ] You picked a variant from the side-by-side. *(I chose A, darkened; see the Log.)*
- [x] The night sky is clearly indigo in screenshots, and the island silhouette is still separated from the sky.
- [x] Day and dusk transitions still look smooth: check a mid-tween frame (`night = 0.5`).

## Log
**2026-12-03 · ready for review**

### What you'll see
The night sky is a deep, saturated indigo instead of a greyish navy. The island stays separated from the sky, grass and leaves stay green-blue rather than purple, and lanterns and string lights pop more against it. The area around the moon stays indigo instead of washing out to grey-blue, and stars near the horizon (where the camera usually looks) are a little brighter. Day is unchanged.

![before and after](img/04-before-after.jpg)
*Top: before. Bottom: after. Left to right: desktop overview, the grove, phone contact view, looking at the moon, and the halfway point of the day/night switch.*

### The variants
![variants](img/04-variants.jpg)

I rendered three palettes against the current one at night: overview, the grove and the phone contact view, plus a shot aimed at the moon.
- **A · deep indigo.** Clearly indigo, the island reads well, and the grass doesn't go purple.
- **B · violet indigo.** Pretty, but it reads as purple more than indigo, and the clouds turn lilac.
- **C · midnight indigo.** The darkest. The sky right above the island is dark navy, and it loses the "potent" part of your brief.

**I went with A, made a touch darker** (horizon `#34338a` instead of `#3c3c94`, sky top `#0b0930`), because you asked for "darker *and* more potent". The prompt says you pick, and you deferred that, so A is in place and switching is one edit: say "use B" or "use C". Their full palettes:

| | top | horizon | below | fog | light | ambient | page |
|---|---|---|---|---|---|---|---|
| **chosen (A, darker)** | `#0b0930` | `#34338a` | `#24245f` | `#27276b` | `#b2b6ff` | `#373e80` | `#141240` |
| A | `#0d0b38` | `#3c3c94` | `#2a2a6c` | `#2b2b70` | `#b2b6ff` | `#383f82` | `#161447` |
| B | `#140a3e` | `#4c3a9c` | `#34286f` | `#33297a` | `#bdb2ff` | `#3f3b88` | `#1d1350` |
| C | `#05041b` | `#2a2c72` | `#1b1b4b` | `#1f2059` | `#a8b0ff` | `#323872` | `#0d0c30` |
| before | `#121a3a` | `#3b4c86` | (linear 0.18, 0.22, 0.42) | `#2b3868` | `#a9c0ff` | `#36457a` | `#1c2547` |

### What changed
- **One source of truth for the palette** (`src/world/DayNight.ts`). `Sky.ts` hard-coded the night colour below the horizon; it's now `below` in each palette, blended into a new shared uniform `G.uSkyBelow`. The day value is the old constant, unchanged.
- **Page colours follow the palette.** `page` is the background behind the canvas (it shows while loading and at the edges) and the phone browser's toolbar colour (`theme-color`), which now switches with day and night too. The hard-coded `body.night` background is gone from `styles.css`.
- **Fog and ambient** are retuned to sit between the new horizon and top colours, so distant edges fade into the sky instead of glowing blue-grey. Ambient stays bluer than the sky so foliage doesn't turn purple against the baked night lightmap.
- **Moon:**
  - The halo used to spread across about 40° (`pow(md,12)`), so the whole sky around the moon washed out to grey-blue whatever the palette. Now: a tight lavender halo, a mid glow, and only a faint wide glow.
  - Sky just beside the moon: RGB (65, 73, 109) before, (41, 43, 84) after.
  - The disc still blooms only at its edge; it doesn't spread into a blob.
- **Stars** start just above the horizon instead of a quarter of the way up. The rarest ones are bigger and brighter.

### Checks
- typecheck ✅ · build ✅
- `npm run qa` (`task4`): 57 shots, 0 console problems, every budget passes ✅
  - overview p95 5.7 ms, photography 4.7 ms, 103 draw calls, JS 236.5 KB gzipped (+0.3 KB)
- Halfway through the switch (`night = 0.5`) the colours pass through a soft lavender dusk, with no jumps.
- I read the diff myself; no review agents, because the checks cover the change.
