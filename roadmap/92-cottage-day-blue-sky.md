# 92 · The cottage by day: a blue sky

**Size:** S · **Bake:** – · **Depends on:** 57 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "change the day cottage -> blue sky (gradient?)"

## Goal

By day, the sky around the cottage is a soft blue gradient instead of cream, matching the island's daytime sky.

## Where to start

- First take a daytime screenshot to see what reads as "the sky": most likely the backdrop around the cutaway room (`src/cottage/cottage.css`, the page background; commit `5eb756e` made the cottage "all-cream") and the sky in the windows.
- `src/cottage/Scenery.ts`. `skyGlass()` uses `G.uSkyTop` and `G.uSkyHorizon`, with `vec3 day = mix(uHorizon, uTop, up) * 0.72;` at line 75.
- The island's day palette: `src/world/DayNight.ts`.
- How the cottage follows day and night: `src/cottage/main.ts`.

## Prompt

1. By day, make the backdrop around the cottage a blue sky gradient: pale near the horizon (bottom), deeper blue at the top. Take it from the island's day sky so the two pages feel like the same place.
2. If the cottage follows sunrise and sunset (check), give each its own warm gradient. Night stays exactly as it is.
3. Rain and snow grey the backdrop the way they grey the window sky.
4. Keep the cream UI from `5eb756e`; only the sky changes. The HUD pills, the chat column and the cards still meet AA contrast against the new background.

## Done when

- [x] Screenshots of day, sunrise, sunset and night, each clear, raining and snowing, desktop and phone.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Antigravity

By day, the cottage backdrop and windows now show a soft blue sky gradient derived from the island's daytime sky palette instead of warm cream-tan. Explicit sunrise and sunset links/settings also render warm morning and evening gradients with matching blended lightmaps, while the default arrival and night sky stay unchanged.

**Why it looked cream before**

- The cottage cutaway camera looks downward across `d.y` from roughly `-0.765` (bottom) to `-0.307` (top) on desktop (`-0.828` to `-0.206` on phone).
- `outside()` in `src/cottage/Scenery.ts` mapped `up = smoothstep(-0.7, 0.45, d.y)` between `G.uSkyHorizon` (`#ffe2c8`, warm peach-cream) and `G.uSkyTop` (`#79acdf`, blue), so almost the entire viewport sat at `up = 0.0–0.3` and rendered peach/tan (`#bdab9d`–`#d3b9a2`), further warmed by `WarmGrade`'s daytime balance (`1.05, 1.0, 0.92`).
- `DayNight` in `src/cottage/main.ts` also had `allowTwilights = false`, so `?time=sunrise` and `?time=sunset` fell back to `night` instead of rendering twilight skies.

**What changed**

- `src/cottage/Scenery.ts`:
  - Mapped a new `skyUp = smoothstep(-0.78, -0.20, d.y)` across the cutaway camera's actual elevation band while keeping the existing `up = smoothstep(-0.7, 0.45, d.y)` untouched for night.
  - Derived the daytime gradient from the island's `G.uFogColor` (pale blue, low) to `G.uSkyTop` (deeper blue, high), gently counter-balancing `WarmGrade`'s daytime tint so the rendered sky reads clearly blue (`#98acc5` / `#8eabd3` → `#7096c6` desktop clear, `#6897cf` through the study-desk window).
  - Kept sunrise (`#b7877b` → `#71729e`) and sunset (`#ab5846` → `#594161`) on their own island-palette gradients with subtle upper-sky stars emerging at twilight.
  - Shared `outside()` identically between `backdrop()` and `skyGlass()`, so rain and snow grey both the backdrop and the window panes together while keeping window-vs-backdrop luminance ratios within `1.00–1.06`.
  - Night stayed untouched (measured `0.00` RGB delta across clear night top/mid/bottom sky).
- `src/world/DayNight.ts`: allowed explicit `sunrise` and `sunset` phases (from `?time=` or `settings.time`, remembering `pinnedLight` across light/dark toggles) even when `allowTwilights` is `false`, while preserving `clock` → `defaultTime` (`night`) so `/cottage/` still opens at night by default.
- `src/cottage/main.ts`: updated cottage page / `theme-color` values (`day: '#9cb6d8'`, `sunrise: '#b68e94'`, `sunset: '#7b4d5f'`, `night: '#181636'`), and loaded `FIRST.night` alongside `FIRST.day` when starting directly in `sunrise` or `sunset` so the interior lightmap blends cleanly with no extra cost for normal day or night arrivals.
- Kept all cream UI from `5eb756e` untouched (`cottage.css`, `fireside.css`, `musicDock.css`, cards).

**Decisions**

- **Preserve default night arrival (`7e3c870`):** visiting `/cottage/` without `?time=` (with default `settings.time = 'clock'`) still opens at `night`, toggling between `night` and `day`.
- **Honor explicit sunrise/sunset:** visiting `/cottage/?time=sunrise` or `/cottage/?time=sunset` (or setting them in Settings) now renders the corresponding warm sky gradient and blended lightmaps, and toggling night ↔ light returns to that pinned twilight.
- **No `cottage.css` background change:** kept `body { background: #181636 }` as the pre-JS fallback for default night loads so there is no light flash on arrival; `DayNight.styleChrome()` immediately sets the active phase's background and `theme-color`.
- **No extra review agent:** checks, screenshots, contrast numbers, and diff inspection covered the change cleanly.

**Screenshots**

- [Before vs after (desktop day clear)](img/92-before-after.jpg)
- [Desktop matrix: day, sunrise, sunset, night × clear, rain, snow](img/92-desktop-matrix.jpg)
- [Phone matrix: day, sunrise, sunset, night × clear, rain, snow](img/92-phone-matrix.jpg)
- [Desktop UI over blue day sky: fireside chat open & study desk card](img/92-desktop-ui.jpg)

**Checks**

- `npm run typecheck` and `npm run build` pass.
- **Desktop sky samples (after)** and **contrast against HUD pills/hint** (`#3f3a4a` on cream `rgba(255, 250, 240, 0.90)` / `0.86` composited over sky):

  | Phase | Weather | Top | Mid | Bottom (corner) | Pill ink | Hint ink |
  |---|---|---|---|---|---|---|
  | Day | clear | `#7096c6` | `#8eabd3` | `#98acc5` | 9.60:1 | 9.54:1 |
  | Day | rain | `#92a1b6` | `#a2adbf` | `#9aa2ad` | 9.73:1 | 9.44:1 |
  | Day | snow | `#a2adbf` | `#b1bac9` | `#a8afb9` | 9.84:1 | 9.59:1 |
  | Sunrise | clear | `#71729e` | `#a18699` | `#b7877b` | 9.37:1 | 9.25:1 |
  | Sunrise | rain | `#75768c` | `#8c808c` | `#8f7b7b` | 9.39:1 | 9.04:1 |
  | Sunrise | snow | `#817f97` | `#958997` | `#978284` | 9.47:1 | 9.13:1 |
  | Sunset | clear | `#594161` | `#90525c` | `#ab5846` | 8.99:1 | 8.79:1 |
  | Sunset | rain | `#605a69` | `#786169` | `#7f5f61` | 9.16:1 | 8.75:1 |
  | Sunset | snow | `#696075` | `#806876` | `#87666d` | 9.22:1 | 8.84:1 |
  | Night | clear | `#191838` | `#1c1b3d` | `#1a1939` | 8.62:1 | 7.93:1 |
  | Night | rain | `#242638` | `#27283c` | `#2b2c40` | 8.72:1 | 8.12:1 |
  | Night | snow | `#262544` | `#282747` | `#2b2947` | 8.73:1 | 8.11:1 |

- **Card / chat text contrast on `#fffaf0`:** `--ink` (`#3f3a4a`) is **10.54:1**, `--ink-soft` (`#6d6578`) is **5.34:1**.
- **Window vs backdrop luminance ratio** (clear, study-desk upper pane at `(0.45, 0.14)`):
  - Day: `#6897cf` (`Y=0.2958`) vs `#6697d0` (`Y=0.2953`) → **1.002**
  - Sunrise: `#5f73aa` (`Y=0.1763`) vs `#5e73ab` (`Y=0.1751`) → **1.007**
  - Sunset: `#393f6d` (`Y=0.0554`) vs `#383f6d` (`Y=0.0550`) → **1.009**
  - Night: `#1e1e3a` (`Y=0.0153`) vs `#1d1d39` (`Y=0.0144`) → **1.063**
- **Night unchanged (before vs after RGB max channel delta at top/mid/bot/center):** clear `[0.0, 0.0, 0.0, 0.37]`, rain `[0.0, 0.0, 0.05, 0.61]`, snow `[0.05, 0.0, 0.08, 0.27]`.
- **Toggle round-trips:** default `/cottage/` → `night` (`#181636`) → click `#time` → `day` (`#9cb6d8`) → Enter → `night`; `?time=sunrise` → `sunrise` → `night` → `sunrise`; `?time=sunset` → `sunset` → `night` → `sunset`.
- **Island QA (`npm run qa -- --views overview --no-perf --no-build --label t92`):** 6/6 shots, JS **423.6 KB gzip** (max 535), **0 console problems**.
- **Cottage console check (`qa/92-capture.mjs`):** **0 console problems** across desktop and phone captures.

**Still open**

- Preview review of the blue day sky and twilight gradients.
- Pre-existing tiny contrast item noted for the parking lot (untouched here to keep scope to the sky): `.fireside-root`'s `--fs-soft` (`#7a7183`) on `#fffaf0` measures **4.47:1** (just under WCAG AA 4.5:1).
- In `cottage.css`, `prefers-reduced-motion` zeroes `transition-duration` but leaves `transition-delay` on `.hud` / `.room-nav` (`0.6s`), noted for the parking lot.
