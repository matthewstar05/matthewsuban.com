# 66 · Sunrise (4 am–10 am) and sunset (4 pm–7 pm) island variants with glowing lamps and dominant-daytime toggle

**Size:** M · **Bake:** no · **Depends on:** 4, 6 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add a sunrise and sunset variant of the island (sunrise for 4am-10am, and sunset for 4pm-7pm) For these variants, it should be a good transition point between night and day, but in the sense that all of the lighting on the island is still able to glow to keep the nice lit vibe. Make it so that sunrise/daytime/sunset is the dominant daytime setting so switching between light/dark mode swaps between {sunrise/daytime/sunset, based on time} and {night time}"

## Goal

Add pastel peach-morning Sunrise (`04:00–10:00`) and golden-coral twilight Sunset (`16:00–19:00`) island lighting variants that act as warm transitions between night and day while keeping lanterns, windows, doorway spill, pond glow, and glow props brightly lit. Make `{sunrise / daytime / sunset, based on time}` the dominant daytime mode so switching between light and dark mode swaps between the current time-based daytime variant and night.

## Prompt

1. **Time-of-day phases (`src/world/DayNight.ts`, `src/core/settings.ts`, `src/ui/settings.ts`).**
   - Clock phases by local hour: `sunrise` (`4 <= h < 10`), `day` (`10 <= h < 16`), `sunset` (`16 <= h < 19`), `night` (`h >= 19 || h < 4`).
   - Support `?time=sunrise|sunset|day|night` for sharing/QA, while keeping `settings.time` (`'clock' | 'day' | 'night'`) dominant-daytime aware: clicking the light/dark toggle swaps between Night (`dark`) and Light (`sunrise` when 4 am–10 am, `sunset` when 4 pm–7 pm, `day` otherwise). Update Settings descriptions clearly.
2. **Glow-preserving shader uniforms (`src/core/globals.ts`, `src/world/Island.ts`, `src/world/Sky.ts`, `src/world/Clouds.ts`, `src/world/Water.ts`, `src/world/Grass.ts`, `src/world/Flora.ts`, `src/world/Foliage.ts`, `src/world/Particles.ts`, `src/world/Selene.ts`, `src/world/WalkCat.ts`).**
   - Separate `G.uLampGlow` (glow intensity for lanterns, windows, door spill, charm lights, pond glow, fireflies: `0` day, `~0.8` sunrise, `~0.9` sunset, `1.0` night) from `G.uNight` (scene lightmap/sky/fog transition: `0` day, `~0.42` sunrise, `~0.52` sunset, `1.0` night).
   - Palette + sun angle for Sunrise (cool lavender-blue zenith, soft peach/apricot horizon, pastel dawn mist, low warm sun, glowing warm lanterns) and Sunset (deep twilight indigo top, glowing coral/amber horizon, warm violet cloud shadows, low amber sun, glowing warm lanterns and water).
   - Light-mode UI chrome stays readable in sunrise/day/sunset; `body.night` continues to apply dark glass UI.

## Done when

- [x] QA screenshots of `sunrise`, `day`, `sunset`, and `night` confirm lanterns/windows/pond visibly glow during sunrise and sunset while keeping the warm morning and evening palettes.
- [x] Light/dark toggle swaps cleanly between `{sunrise/day/sunset by clock}` and `night`.
- [x] Typecheck, build, and QA budgets pass with zero console errors.

## Log

### 2026-12-12

- **Four-phase day/night model (`src/world/DayNight.ts`, `src/core/globals.ts`, `src/core/settings.ts`, `src/ui/settings.ts`, `src/main.ts`):** Added `sunrise` (`4 am–10 am`), `day` (`10 am–4 pm`), `sunset` (`4 pm–7 pm`), and `night` (`7 pm–4 am`) palettes and URL overrides (`?time=sunrise|day|sunset|night`). Separated `G.uGlowLevel`, `G.uStarLevel`, and `G.uSunWarmth` from `G.uNight` so lanterns, cottage/windmill/workshop windows, doorways, charm glow, fireflies, and the pond stay warmly lit during sunrise and sunset while keeping light-mode HUD chrome across sunrise/day/sunset (`body.night` reserved for night).
- **Dominant daytime toggle (`DayNight.toggle`, `Experience.ts`):** Toggling light/dark mode swaps between `{sunrise/day/sunset, based on clock}` (or pinned light preset) and `night`; `Experience.ts` eagerly prepares `lightmap_night` whenever a twilight/night phase is selected.
- **Shader updates (`Sky.ts`, `Clouds.ts`, `Water.ts`, `Island.ts`, `Grass.ts`, `Flora.ts`, `Particles.ts`, `WarmGrade.ts`):** Warm low sun & twilight cloud rims, soft dawn/dusk zenith stars, luminous pond/stream water without sunset fresnel washout, warm glow emissives & pond light bounce, and early emerging fireflies.
- **Verified:** `npm run typecheck`, `npm run build`, `npm run qa -- --views overview --no-perf --label t66` (`6/6` shots, `405 KB` gzip, `0` console problems), Playwright visual checks of `?time=sunrise` and `?time=sunset`, automated fake-clock tests across hours `6` (`sunrise`), `12` (`day`), `17` (`sunset`), and `22` (`night`) verifying light/dark toggling, and `/cottage/` default `night` preservation. (Skipped extra review subagent after passing QA and direct diff inspection.)
