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

- [ ] Screenshots of the chart, desktop and phone, day and night, with real data.
- [ ] A unit check of the grouping and the normalization: each shape sums to 100%.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
