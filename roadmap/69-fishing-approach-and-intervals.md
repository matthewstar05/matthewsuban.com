# 69 · Fishing: Animal Crossing-style fish approach indicators and tiered timing intervals

**Size:** L · **Bake:** no · **Depends on:** 42, 48 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add intervals to the fishing game where you can hit perfect/good/ok etc. based on how close you are to the center of the window; for the harder fish the window should be smaller and the fish should only be catchable if you hit like mostly perfects or something." · "Can you add indicators for when a fish is approaching like in animal crossing?"

## Goal

Add Animal Crossing-style approaching fish silhouettes in the pond before the bite, and replace the binary hit/miss reel check with center-proximity timing intervals (`Perfect!`, `Good`, `OK`, `Miss`) where rare/harder fish have noticeably narrower bands and require landing mostly `Perfect!` strikes to reel in.

## Prompt

1. **Animal Crossing-style fish approach indicators (`src/fishing/Fishing.ts`).**
   - When the bobber lands (`waiting`), spawn a dark-water fish shadow silhouette (`Mesh` body + swishing tail scaled gently by size/difficulty) in the pond a short distance from the bobber, with soft ripple/depth adaptation for day and night.
   - During waiting: the fish notices the bobber, turns to face it, swims closer across approaches, darts forward to nibble (triggering a crisp bobber dip, water ripple, and soft plink), and on the final commit bites hard and pulls the bobber under (`bite`).
   - Respect reduced motion and clean disposal on leave/reset.
2. **Tiered timing intervals & precision gate (`src/fishing/Fishing.ts`, `src/fishing/fishing.css`).**
   - Visually display nested center intervals inside `.reel-zone` (outer **OK** band, inner **Good** band, glowing **Perfect** center band/line).
   - Score strikes by distance from `centre` (`|marker - centre| / (windowWidth / 2)`): `Perfect!`, `Good`, `OK`, or `Miss`, with distinct colors, screen-reader status text, and sound cues.
   - Make `windowWidth` scale down tighter on harder fish (`difficulty >= 0.6`), increase escape pressure / reduce `OK`/`Good` progress for high-difficulty fish, and enforce a precision requirement (e.g., hard fish cap non-perfect progress or require hitting a majority of `Perfect!` strikes on the attempt to land the catch). Preserve Settings' `easyReel` assist clearly.

## Done when

- [x] A visible fish silhouette swims toward the bobber, turns, and nibbles before biting; clicking the bite launches the reel bar.
- [x] The reel bar shows nested zones (`Perfect` / `Good` / `OK`), rewards center hits accurately, and prevents catching high-difficulty fish without mostly `Perfect!` hits.
- [x] Keyboard (`Space`), mouse, touch, reduced motion, day/night, and QA budgets pass cleanly.

## Log

- **Done:** Added an Animal Crossing-style pond fish shadow silhouette in `src/fishing/Fishing.ts` (`makeFishShadow`, `spawnShadow`, `updateShadow`) that spawns inside open pond water (`exp.pick` verified), turns to face the bobber after splash, swims closer with swishing tail, lunges on 1–3 nibbles, darts beneath on `bite`, and fades/swims off smoothly if missed or reeled in early.
- **Timing & gating:** Upgraded `.reel-track` / `hook()` / `press()` / `tick()` in `src/fishing/Fishing.ts` & `src/fishing/fishing.css` (and added distinct `'perfect'`, `'good'`, and `'ok'` chimes in `src/audio/Ambient.ts`) with nested outer `OK`, inner `Good`, and glowing center `Perfect!` zones, tighter `windowWidth` scaling on high-difficulty fish, progress caps at `0.90` until hard fish (`difficulty >= 0.6`, including `Old Whiskers` at `0.95`) hit mostly `Perfect!` strikes (or a consecutive `Perfect!` streak), and explicit `.reel-req` counter text.
- **Verified:** `npm run typecheck`, `npm run build`, Playwright gameplay tests covering Minnow `ok`/`good`/`perfect` tiers, open-water approach shadow + nibble behavior, `Old Whiskers` tight `0.15575` band + `Good` progress cap + consecutive `Perfect!` catch, and `npm run qa -- --views fishing --no-perf --label t69` (`6` shots, `407.4 KB` gzip, `0` console problems).
