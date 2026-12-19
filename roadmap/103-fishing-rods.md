# 103 · Five rods, from the Cloud Catcher up, each with its own bobber

**Size:** M · **Bake:** – · **Depends on:** 48, 80, 102 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "fishing rod upgrades (level 1: cloud catcher -> ... 5 levels of fishing rods with each different designs and bobbles)"

## Goal

Five rods to earn, starting with the **Cloud Catcher**. Each looks different in 3D, comes with its own bobber, and makes fishing a little kinder than the last.

## Where to start

- `src/fishing/rod.ts`: the rod model built in code (task 48), and the bobber and line in `src/fishing/Fishing.ts`.
- The shop and the save: task 102, and `src/shared/economy.ts`.
- `biteDelay` (task 80), and the hidden timing cores (tasks 69 and 75).

## Prompt

1. **The five.**
   1. **Cloud Catcher**: the starter, which everyone owns.
   2. to 5. Name them in the same dreamy-island spirit and record the names, for example Reed Whisper, Lantern Line, Aurora Spinner, Starfall.
2. **Each rod has its own design**, built in code in `rod.ts`:
   - handle wrap, reel, guides, tip and colours;
   - glowing details at night and sunset;
   - its own bobber: a cloud puff, an acorn, a lantern, a crystal, a star.
   
   Keep the triangle count modest and give each a low-quality version.
3. **Effects that grow gently**, kept in the economy table:
   - a shorter bite wait (`biteDelay`);
   - a slightly wider hidden Perfect core and OK band;
   - slightly better odds for 4★–6★;
   - perhaps faster reel progress.

   The chances are rolled in the browser, so the server can't verify them. It relies on task 98's rate limits and caps. Say so in the Log.
4. **Buying and equipping.** Bought in the shop, equipped from the Inventory or the Shop, and kept in the save. The equipped rod shows in the fishing view. The shop shows a slowly turning preview or a rendered thumbnail of each rod.

## Done when

- [ ] Screenshots of all five rods and bobbers in the fishing view, by day and night, and in the shop, desktop and phone.
- [ ] A test covers buying, equipping, the rod persisting across a reload, and its effect on `biteDelay` and the cores, checked against the economy table.
- [ ] `npm run typecheck` and `npm run build` pass. Frame time in the fishing view is recorded. No console errors.

## Log
