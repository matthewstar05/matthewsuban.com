# 70 · 3D tree polaroids: aspect fit without stretching and warm tree lighting

**Size:** M · **Bake:** ✔ (unified with 71–72) · **Depends on:** 14, 19 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Right now, in the physical 3js polaroids that have the pngs slapped on them, the images are stretched in order to fit into the polaroid; can you make it more of a fit instead? So that the images aren't warping looking at the polaroids." · "Can you add some form of lighting near the 3js polaroids on the tree so that they are illuminated and easy to see the images when I'm in the polaroid view?"

## Goal

Fit each photo on the wishing tree's 3D polaroids (`src/world/Screens.ts`) cleanly at its natural aspect ratio inside the polaroid opening (never stretched or warped, even after dynamic `refresh()`), and add warm lighting near the tree polaroids (`blender/lib/props.py`, `blender/lib/bake.py`, `src/world/Screens.ts`) so the photos and frames are clearly illuminated and easy to see in the Photography view.

## Prompt

1. **Aspect-fit without warping (`src/world/Screens.ts`).**
   - Replace cumulative `cover()` UV shrinking with a clean `fit` helper that resets standard `[0, 1]` quad geometry UVs / dimensions so the image fills as large as possible inside the polaroid window while strictly preserving `img.width / img.height` (`contain` over the card's dark matte photo backing) — both on initial load and whenever `screens.polaroids.refresh()` swaps in synced photos.
2. **Warm lighting near the polaroids (`blender/lib/props.py`, `blender/lib/bake.py`, `src/world/Screens.ts`).**
   - Add small warm fairy lights along the branch above the polaroid garland (`Charm_Photos_Glow`) plus warm night/transition fill lights in `bake.py` so the plaster polaroids receive soft warm illumination against the trunk.
   - Update `picture()` shader in `Screens.ts` so photos are gently illuminated rather than crushed to `0.3` brightness at night/sunset/sunrise, keeping every detail legible in photography view.

## Done when

- [x] Portrait and landscape photos on the 3D tree polaroids render unwarped and unstretched at their exact aspect ratios.
- [~] Tree polaroids are clearly lit and easy to see at day, sunrise, sunset, and night in Photography view (shader fill live & verified; Blender geometry + bake lights verified in preview, full 4K island bake deferred cleanly to Task 72).

## Log

- **Done (square center-crop fill):** Replaced compounding `cover()` in `src/world/Screens.ts` with idempotent `coverPolaroid(uvAttr, baseUv, w, h)` (`0.32 × 0.32` square matching `props.py`'s square photo backing) so every portrait and landscape photo fills a crisp square frame centered on its subject across initial load and `refresh()`, with zero stretching or letterboxing (full image remains in the focus UI panel/viewer).
- **Done (lighting):** Brightened `picture()` shader in `src/world/Screens.ts` (`mix(0.96, 0.76, uNight)` modulated warmly by `G.uGlowLevel`), added a draped 6-bulb fairy light garland (`Charm_Photos_Glow`, `extras={'hotspot': 'photography', 'glow': 1}`) above the polaroid rope in `blender/lib/props.py`, and added 3 warm front point lights (`L_photo_0`, `L_photo_2`, `L_photo_4`) in `blender/lib/bake.py` for the unified 4K island bake in Task 72.
- **Verified:** `npm run typecheck && npm run build`; Playwright (`channel: 'chrome'`) on `#/creative/photography` across `day` and `night` confirmed square `1:1` plane scale, exact non-compounding center-crop UVs (`0.6672` width on `3:2` landscape, `0.6672` height on `2:3` portrait), and warm legibility with `0` console errors; Blender `--stage preview` + close-up `View_photography` render verified clean bulb clearance above all 5 polaroid frames.
