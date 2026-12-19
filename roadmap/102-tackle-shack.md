# 102 · The tackle shack: inventory, shop, journal, stats and pearls

**Size:** L · **Bake:** – · **Depends on:** 98, 101 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Do a fishing overhaul: Instead of just the journal, create some form of home base for fishing that has your inventory, a shop (where you can buy better fishing rods, maybe bait (and you can swap the bait to get different types of fish?) where you can also sell things for pearls, a journal that has all of the fish that are in the game, statistics (like how many you caught), and biggest size (where the shop has it so that selling a fish scales based on the size, but pearls are rounded to the nearest integer). fishing tab has inventory, shop, journal and currency (pearls)"
>
> "fish prices sell different based on the day (day fish sell for more at night, and fish out of season sell for more when it's not that season? maybe would be cool to have bait types that let you catch fish that are out of season)"

## Goal

Fishing gets a home base, "the tackle shack" (rename it if something fits better, and record it). It has four tabs, **Inventory · Shop · Journal · Stats**, with your pearls always in view. Fish you catch are kept until you sell them. Prices depend on size, time of day and season, rounded to whole pearls. Baits change what bites, including fish out of season.

## Prompt

1. **The shack.**
   - Opened from the fishing view, replacing today's journal button.
   - A side sheet on desktop and a bottom sheet on phones, in the site's panel style, for day and night.
   - Tabs with a roving tabindex. Esc closes. The pearl balance sits in the header.
2. **Inventory.**
   - Caught fish are kept as cards: sprite, stars, size, today's price.
   - Sort and filter them.
   - Sell one, sell every fish of a species, or sell everything under N★. 5★ and up asks first. A lock keeps favourites safe.
   - When the inventory is full (task 98's cap), the catch card offers "sell now" or "release".
3. **Prices.** `round(basePrice × size × time × season)`, rounded to the nearest whole pearl.
   - *Size:* from about 0.75 at the species' smallest to 1.5 at its largest.
   - *Time:* fish that bite by day sell for more at night, and night fish for more by day (about ×1.25).
   - *Season:* a fish sold out of its season gets about ×1.5.

   The reducer in `economy.ts` computes it, so the server decides for accounts. A hover or tap shows the breakdown ("+25% night market").
4. **Shop.**
   - Items have types: `rod`, `bait`, `cosmetic`. One-time items are `limited: true` (rods, any one-time upgrade); consumables aren't. Task 108 needs that flag.
   - **Baits** are stacks with one equipped slot. Plain bait is free and unlimited. Ideas to tune:
     - a sunrise grub favours sunrise and day fish, a moon moth night fish;
     - a season bait for each season lets that season's fish bite out of season;
     - a glitter lure raises 4★–5★ odds;
     - a rare golden bait.
   - Equipping changes the bite pool (task 101's `pickFish(…, bait)`) and can shorten `biteDelay` (task 80).
   - **Rods** are listed and bought here. Task 103 adds their looks and effects. Until then, show them as "coming soon".
5. **Journal.** Every species in the game: caught or not, best size, count, first catch, stars. Uncaught fish show a silhouette with hints about when and where they bite.
6. **Stats.** Fish caught, species found (x / N), counts per star, the biggest fish overall and per species, pearls earned and spent, casts, the first catch's date.
7. **The save.** Every change goes through task 98's `act()`: in the browser for guests, on the server for accounts.
8. **Balance.** A new player can afford the second rod after about 30–45 minutes of fishing, and the last rod after many hours. Run a simulation and put the numbers in the Log. Keep every constant in the economy table.

## Out of scope

- Rod models and effects (103), the pearl exchange (108), the HUD counter (104).

## Done when

- [ ] `scripts/test-tackle-shack.mjs` covers: catch → inventory → sell, with the price formula and rounding checked against the reducer at day and night, in and out of season; buying and equipping bait changes the pool; locks; a full inventory; refusals on the emulators (selling a fish you don't have, buying without pearls).
- [ ] Screenshots of every tab, desktop and phone, day and night.
- [ ] `npm run typecheck` and `npm run build` pass. The fishing chunk's size is recorded. No console errors.

## Log
