# 94 · Lifting log: Statistics, with a 30-day vs all-time hexagon

**Size:** M · **Bake:** – · **Depends on:** 47, 54 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Chang the muscle distribution renamed to statistics -> in stats can you add the hexagon thingy based on muscle distribution last 30 days vs of all time as 2 different hexagon area distributions of different colors?"
>
> "make sure these are normalized so I can see if I'm hitting more ... than usual compared to my OAT average"

## Goal

The lifting log's "Muscle distribution" tab becomes **Statistics**. It leads with a hexagon (radar) chart that overlays two shapes: your last 30 days and all time. Both are normalized to shares, so you can see at a glance what you're training more or less than usual.

## Where to start

- `src/cottage/liftingCard.ts`: `MUSCLE_DAYS = 30` (line 10), `renderMuscles()` (line 109), and the tabs (around line 310: Feed, Muscle distribution, Personal records).
- `src/cottage/liftingCard.css`, and `src/shared/hevyData.ts` (workouts, sets and Hevy's muscle groups).
- All-time data comes from the Hevy archive: `api/hevy.ts`, `server/hevyArchive.ts`. Check whether the card already has the full history, and the `complete` flag.

## Prompt

1. Rename the tab to "Statistics".
2. **Six axes.** Group Hevy's muscle groups into six, such as chest, back, shoulders, arms, legs and core: glutes and calves into legs, forearms into arms, cardio left out. Document the mapping in code and in the Log.
3. **Two shapes, normalized.**
   - Each period's share of total *sets* per axis: last 30 days, and all time. If volume reads better, use it and record why.
   - The scale is the largest share in either shape × 1.1.
   - Two clearly different colours (for example, warm coral for 30 days and teal for all time), filled semi-transparent with outlines and a legend.
4. **Read it at a glance.**
   - The percentage for each axis on hover, focus or tap.
   - A one-line summary under the chart, such as "more legs than usual (+6 pts), less chest (−4 pts)".
   - If all-time data is partial, label it "all time (since <date>)".
5. **Build.** Inline SVG, responsive, for day and night. Accessible: `role="img"` with a summary, plus a visually hidden table of the numbers. Keep the existing list below the chart if it's still useful.

## Done when

- [x] Screenshots of the chart, desktop and phone, day and night, with real data.
- [x] A unit check of the grouping and the normalization: each shape sums to 100%.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Antigravity

- **What changed and why:**
  - Renamed the lifting journal's **Muscle distribution** tab to **Statistics** (`src/cottage/liftingCard.ts`), fitting cleanly alongside `Feed` and `PRs` on phones with no tab-strip overflow.
  - Added `src/shared/hevyStats.ts` with pure, documented rollup and normalization logic:
    - **Six axes (clockwise from 12 o'clock):** Chest, Shoulders, Arms, Legs, Core, Back — grouping `chest`/`pectorals`/`pecs` → Chest; `lats`/`upper back`/`lower back`/`traps` → Back; `shoulders`/`delts`/`deltoids` → Shoulders; `biceps`/`triceps`/`forearms` → Arms; `quadriceps`/`quads`/`hamstrings`/`glutes`/`calves`/`adductors`/`abductors` → Legs; `abdominals`/`abs`/`obliques`/`core` → Core; leaving `cardio`, `full body`, `other`, `neck`, and unlabeled/unknown labels out of the denominator (and noting excluded counts beneath the chart).
    - **Working sets instead of volume:** real archive data showed bodyweight exercises (like `Abdominals`) and cardio have `0 lb` volume and would disappear under volume; working sets (`exercise.sets`) represent training focus accurately.
    - **Normalized shares & scale:** each period's six axes sum to 100% of counted working sets (`last 30 days` vs `all time`). `scaleMax` is `maxShare × 1.1` (capped at `1.0` so rings never exceed 100%).
    - **Summary sentence:** highlights the largest positive and negative percentage-point shifts using true Unicode minus (`−`), e.g. `"More chest than usual (+6 pts), less arms (−11 pts)."`
  - Loaded full archive history when opening **Statistics** (`loadUntil(() => false)` instead of stopping at 30 days). All-time data is only considered complete when `next === null`, `source !== 'snapshot'`, `archiveAvailable !== false`, and loaded workout count covers `workoutCount`; otherwise heading, legend, scope note, and table label it `all time (since <date>)`.
  - Built the responsive inline SVG hexagon (`src/cottage/liftingCard.ts`, `src/cottage/liftingCard.css`) with warm coral solid stroke/fill/round dots for the last 30 days and dashed teal stroke/fill/square markers for all time (distinguishable even without color), plus dark moonlit-blue styling under `body.night .simple .lift-radar` while keeping the cottage card cream day and night.
  - Laid out the desktop chart (`>= 680 px`) side by side with legend, summary, steady-height readout card, and scope note so the entire hexagon, readout, and the start of the breakdown list fit above the fold on `1440×900`.
  - Added six accessible HTML overlay hit buttons (`>= 44×44 px`, `aria-label` with exact values, `aria-pressed` when pinned) outside `<svg role="img" aria-labelledby="...">` (zero interactive descendants inside `role="img"`), plus a visually hidden `<table>` wrapped in `<div class="lift-sr-only">` so native table semantics stay intact without causing horizontal overflow on phones.
  - Added a 3-line guard in `src/cottage/main.ts` so pressing `Escape` once clears a pinned axis readout while keeping the lifting card open, and a second `Escape` closes the card.
  - Kept the granular 30-day Hevy muscle list below the chart, adding the mapped hexagon group tag only when it differs from the Hevy muscle label (so `Lats Back`, `Glutes Legs`, etc. show their group without repeating `Chest Chest`).
- **Decisions:**
  - Ordered the six axes anatomically (`Chest`, `Shoulders`, `Arms`, `Legs`, `Core`, `Back`) clockwise from 12 o'clock so adjacent muscles connect physically and the upper-body crown balances legs at the bottom.
  - Used a steady docked readout card instead of a floating tooltip over the SVG so hover, keyboard focus, and phone taps never obscure polygons or cause layout jump.
  - Left the pre-existing `--picked` gap on `#/simple` active tab pills out of scope and noted it in the `ROADMAP.md` parking lot.
- **How I checked it:**
  - `node scripts/test-hevy-stats.mjs`: passed muscle mapping, normalization (`100%` sums), `maxShare × 1.1` scaling (and `1.0` cap), delta/summary formatting (`−`, singular/plural `pt`/`pts`), cardio/unlabeled exclusions, empty 30-day case, and exact balance case.
  - `npm run typecheck` and `npm run build`: passed cleanly (`liftingCard` stays lazy-loaded; `dist/index.html` does not preload it or Firebase).
  - `node scripts/test-lifting-stats.mjs` against `dist/` with read-only real public archive data from `matthewsuban.com/api/hevy` (3 pages, 34 workouts, Oct 8–Dec 18, 2026; 396 counted sets all time, 124 in the last 30 days, Cardio excluded): passed desktop (`1440×900`) and phone (`390×844`, `360×640`) day/night, partial all-time (`all time (since Nov 17, 2026)`), `#/simple` day/night, keyboard focus/readout, touch tap pin, first/second `Escape` behavior, `role="img"` + 6-row hidden table, `minHit: 44 px`, `0` horizontal overflow, `0` tab-strip overflow, and `0` console issues.
  - `npm run qa -- --label task94 --no-build --views overview,simple` and `task94-b --views overview`: `overview 212.3 fps · p95 5.9 ms · render 4.1 ms · 126 calls · 753,798 tris · jsGzipKB 429.6 KB` (`+3.5 KB` gzip vs task 93's `426.1 KB`, max `535 KB`) · `consoleProblems 0`. Pre-existing `firstLoadTransferMB` (`9.85 MB` vs `5.8 MB`) and `readyMs` jitter (`7949 ms` / `4609 ms` vs `1900 ms`, opening MP3 inside intro window under host load) match parking-lot note from task 80; `liftingCard` is not in the island's first load.
  - Extra review subagent skipped because unit tests, browser QA, screenshots, and direct diff inspection all passed cleanly.
- **Screenshots:**
  - ![Desktop day with Chest pinned](img/94-desktop-day.jpg)
  - ![Desktop night default view](img/94-desktop-night.jpg)
  - ![Desktop day partial all-time label](img/94-desktop-partial.jpg)
  - ![Phone day view](img/94-phone-day.jpg)
  - ![Phone night with Arms tapped](img/94-phone-night.jpg)
  - ![Simple page day](img/94-simple-day.jpg)
  - ![Simple page night](img/94-simple-night.jpg)
- **Still open:** Preview review by Matthew.
