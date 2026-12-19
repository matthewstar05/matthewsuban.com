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

- [ ] Screenshots of day, sunrise, sunset and night, each clear, raining and snowing, desktop and phone.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
