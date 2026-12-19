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

- [x] `scripts/test-tackle-shack.mjs` covers: catch → inventory → sell, with the price formula and rounding checked against the reducer at day and night, in and out of season; buying and equipping bait changes the pool; locks; a full inventory; refusals on the emulators (selling a fish you don't have, buying without pearls).
- [x] Screenshots of every tab, desktop and phone, day and night.
- [x] `npm run typecheck` and `npm run build` pass. The fishing chunk's size is recorded. No console errors.

## Log

### 2026-12-19 · Codex (started) & Antigravity (finished)

Continued from Codex's partial working tree (usage limit) and finished the tackle shack, economy pricing, baits, rod catalogue, overflow handling, tests, screenshots and QA.

#### What changed

- **Tackle shack (`src/fishing/tackleShack.ts`, `src/fishing/tackleShack.css`)**: replaces the pond's old journal modal with a side sheet on desktop and a bottom sheet on phones, styled to match the site's cream paper and night blue glass. The pearl balance and equipped bait stay in the header across all four tabs (**Inventory · Shop · Journal · Stats**). Tabs use a roving `tabindex` (`ArrowLeft`/`ArrowRight`/`Home`/`End`); `Tab` stays trapped inside the open dialog (or confirm alertdialog); `Escape` closes the confirm dialog, then any open price breakdown, then the shack, restoring focus to the opener.
  - **Inventory:** pixel-art fish cards with colored stars, measured size, lock badge, active market bonus pills, and today's price (`ⓘ` shows the full formula breakdown on hover/title and expands inline on tap/click). Toolbar supports sorting (newest, oldest, highest/lowest price, biggest size, rarity, name) and filtering (rarity, species, lock/bonus state). Bulk controls sell every unlocked fish of a species or every unlocked fish under `3★`/`4★`/`5★`/`6★`. Selling any `5★`+ fish asks first in an `alertdialog`; locks keep favourites safe from single and bulk sales. When the 200-fish bag is full, the waiting catch appears in both the catch card and a pinned banner at the top of Inventory with **sell now** and **release**.
  - **Shop:** grouped into **bait & lures** and **fishing rods** (plus a `cosmetics` section when items are added). Plain bait (`none`) is free and unlimited with an `equip` button. Purchasable baits show owned stack counts, buy `×1` / `×5`, and `equip`. One-time items carry `limited: true` (ready for task 108); the starter rod (**Cloud Catcher**) is shown owned and equipped, and the four upgrade rods (**Reed Whisper**, **Lantern Line**, **Aurora Spinner**, **Starfall**) are listed with `one-time` and `coming soon` badges until task 103 adds their models and effects.
  - **Journal:** reuses task 101's `mountFishJournal` directly (114 species, silhouettes, combined star/season/time filters, `x / 114` count, live updates without losing filters).
  - **Stats:** fish caught, species found (`x / 114`), casts, first catch date, pearls earned and spent, catches and species found per star (`2★`–`6★`), biggest catch overall, and biggest catch per species.
- **Economy & save rules (`src/shared/economy.ts`, `src/fishing/saveCatalogue.ts`, `scripts/fish-balance.mjs`, `src/content.ts`)**:
  - Finished Codex's `fishSaleQuote` market pricing: `max(1, round(base × size × time × season))`, with size from `0.75×` to `1.5×`, opposite-time bonus `1.25×`, and out-of-season bonus `1.5×`. Added `marketTime`, `marketSeason`, `timeLabel` and `offSeason` metadata so previews and server sales match identically.
  - Added `cast`, `sellMany`, `lockFish` and `releaseFish` reducer actions, `confirm_rare` (5★+) and `fish_locked` checks, `overflow_pending` blocking while a waiting catch is unresolved, slot/kind validation on `equip`, and `stats.pearlsSpent` tracking.
  - Fixed Codex's `normalizeSave()` omissions so `inventory[].locked`, `fishing.overflow` (with the same smuggling guard against unjournaled fish), and `stats.pearlsSpent` up to `ECONOMY.maxCurrency` persist cleanly across reloads and server syncs. Also included `overflow` in `isBasicallyBlank()`.
- **Fishing integration (`src/fishing/Fishing.ts`, `src/fishing/fish.ts`, `src/fishing/fishing.css`, `src/fishing/species.ts`)**:
  - Wired `pickFish(time, season, bait)` to support every bait in `ECONOMY.bait` (time affinity, out-of-season fish unlocking/boosting, and rarity multipliers).
  - Wired `biteDelay({ bait })` to apply each bait's `wait` factor (minimum `600 ms` with faster baits; plain bait stays `[1000, 10000]`).
  - `cast()` now goes through `act({ type: 'cast' })` (consuming 1 equipped bait and switching back to `none` when empty, or refusing while overflow is pending). `caught()` passes `{ holdOverflow: true }` and offers **sell now** (with rare confirmation for 5★+) or **release** on the catch card when full.
  - Kept the `.fishing-journal-btn` class on the dock button (label now `tackle shack`) so existing scripts (`scripts/test-sign-in-nudge.mjs`) continue to locate it.
- **Partial work repaired from Codex:**
  - Replaced Codex's draft `tackleShack.ts` (which imported from a nonexistent `./economy`, read nonexistent `save.wallet.spent.pearls`, bypassed rare confirmation, and omitted filters, bulk sell, overflow, shop baits/rods, journal filters and full stats) with the complete accessible implementation.
  - Renamed the shack's tab attribute from `data-tab` to `data-shack-tab` after real browser testing caught a collision with `src/main.ts`'s global panel `[data-tab]` listener (which threw `querySelectorAll` on `null`).
  - Reset `panel.scrollTop = 0` when switching tabs, and removed a redundant `cm` readout in the Stats trophy card.

#### Decisions

- **Market clock uses server UTC (`04:00–19:00 UTC` day, `19:00–04:00 UTC` night; Northern Hemisphere UTC month):** browser previews and `/api/save` always produce the exact same integer pearls without letting clients spoof the island day/night toggle or timezone. The Inventory market banner labels it `(UTC)`.
- **Keep `bait:basic` ("Pond pellets") at 25 pearls:** task 98's `scripts/test-save.mjs` asserts that exact price; plain bait (`none`) is the free unlimited default in the Shop.
- **Rod pricing tuned from simulation:** raised Codex's initial rod prices (`550 / 2,200 / 5,800 / 12,000`) after simulation showed `550` took only 17–22 minutes. New prices: **Reed Whisper** `1,000`, **Lantern Line** `3,500`, **Aurora Spinner** `9,000`, **Starfall** `18,000`.
- **Bait mechanics:** `sunrise` pulls sunrise/day fish even after dusk (`3×` specialist weight); `moon` pulls night-only fish at any hour (`3×` specialist weight); season baits unlock that season's fish year-round (`4×` out-of-season specialist weight); `glitter` raises `4★ (2×)` / `5★ (3×)`; `golden` raises `4★ (3×)` / `5★ (5×)` / `6★ (12×)`.
- **Task 98 test update:** updated line 405 of `scripts/test-save.mjs` to pass `confirmRare: true` when selling `whiskers` (6★), matching the new rare-sale confirmation rule.

#### Balance simulation

10,000 bites per bait on a summer night (`node` simulation using `pickFish`, `pickSize`, `fishSaleQuote`):

| Bait | Cost | Wait | 2★ / 3★ / 4★ / 5★ / 6★ | Day-only | Night-only | Winter-only | Avg sale | Net / cast |
|---|---:|---:|---|---:|---:|---:|---:|---:|
| Plain (`none`) | 0 | 1.00× | 60.0% / 27.6% / 9.5% / 2.7% / 0.2% | 0.0% | 34.8% | 0.0% | 14.9 | +14.9 |
| Sunrise grub | 8 | 0.80× | 60.0% / 27.6% / 9.5% / 2.7% / 0.2% | 68.7% | 10.0% | 0.0% | 17.4 | +9.4 |
| Moon moth | 8 | 0.80× | 60.0% / 27.6% / 9.5% / 2.7% / 0.2% | 0.0% | 61.0% | 0.0% | 14.9 | +6.9 |
| Frostberry (`winter`) | 12 | 0.88× | 60.0% / 27.6% / 9.5% / 2.7% / 0.2% | 0.0% | 26.3% | 29.6% | 16.7 | +4.7 |
| Blossom (`spring`) | 12 | 0.88× | 60.0% / 27.6% / 9.5% / 2.7% / 0.2% | 0.0% | 33.3% | 0.0% | 16.0 | +4.0 |
| Sunpetal (`summer`) | 12 | 0.88× | 60.0% / 27.6% / 9.5% / 2.7% / 0.2% | 0.0% | 33.9% | 0.0% | 14.9 | +2.9 |
| Maple (`autumn`) | 12 | 0.88× | 60.0% / 27.6% / 9.5% / 2.7% / 0.2% | 0.0% | 34.8% | 1.8% | 16.6 | +4.6 |
| Glitter lure | 18 | 0.75× | 51.6% / 23.8% / 17.4% / 7.0% / 0.2% | 0.0% | 33.1% | 0.0% | 20.7 | +2.7 |
| Pond pellets (`basic`) | 25 | 0.85× | 60.0% / 27.6% / 9.5% / 2.7% / 0.2% | 0.0% | 38.0% | 0.0% | 14.8 | -10.2 |
| Golden bait | 60 | 0.60× | 44.7% / 20.7% / 22.9% / 9.9% / 1.8% | 0.0% | 32.1% | 0.0% | 26.5 | -33.5 |

Rod progression with plain bait (40,000 simulated catches across all 16 phase/season combinations; `avgSale = 15.18` same-time, `15.88` mixed-time, `17.04` opposite-time):

| Rod | Price | Cumulative | Solo @ 100/hr | Solo @ 120/hr | Cumulative @ 100/hr | Cumulative @ 120/hr |
|---|---:|---:|---:|---:|---:|---:|
| Cloud Catcher | starter | 0 | — | — | — | — |
| Reed Whisper | 1,000 | 1,000 | 40 min | 31 min | 0.7 hr | 0.5 hr |
| Lantern Line | 3,500 | 4,500 | 138 min | 110 min | 3.0 hr | 2.4 hr |
| Aurora Spinner | 9,000 | 13,500 | 356 min | 283 min | 8.9 hr | 7.1 hr |
| Starfall | 18,000 | 31,500 | 711 min | 567 min | 20.7 hr | 16.5 hr |

#### Verification

- `npm run typecheck` and `npm run build` pass.
- `node scripts/fish-balance.mjs` passes (114 species, all baits covered across all 16 phase/season combinations, catalogue and `saveCatalogue.ts` aligned, atlas < 150 KB).
- `firebase emulators:exec --config firebase/firebase.json --project demo-tackle-shack --only auth,firestore "node scripts/test-tackle-shack.mjs"` passes: price formula/rounding at day/night and in/out of season, bait pool changes, bait consumption on cast, locks persisting across `normalizeSave` and server reload, rare confirmation, bulk sell, full-inventory overflow blocking/selling/releasing/smuggling guard, emulator refusals (`item_not_found`, `insufficient_funds`, `item_not_owned`, `invalid_quantity`, `confirm_rare`, `fish_locked`, `already_owned`, `invalid_slot`, `overflow_pending`), and Playwright browser E2E (tab clicks, roving tabindex, Escape chain, breakdown, confirm dialog, lock, bulk sell, shop buy/equip, journal filters, stats, overflow release) with zero console errors.
- `firebase emulators:exec --config firebase/firebase.json --project demo-save --only auth,firestore "node scripts/test-save.mjs"` passes (production island entry has zero Firebase SDK modules across 10 static chunks).
- Captured and inspected all 11 paired day/night screenshots on desktop and phone (zero console errors):

| View | Desktop (day & night) | Phone (day & night) |
|---|---|---|
| Dock button | [102-dock-desktop.jpg](img/102-dock-desktop.jpg) | [102-dock-phone.jpg](img/102-dock-phone.jpg) |
| Inventory | [102-inventory-desktop.jpg](img/102-inventory-desktop.jpg) | [102-inventory-phone.jpg](img/102-inventory-phone.jpg) |
| Shop (bait) | [102-shop-desktop.jpg](img/102-shop-desktop.jpg) | [102-shop-phone.jpg](img/102-shop-phone.jpg) |
| Shop (rods) | [102-rods-desktop.jpg](img/102-rods-desktop.jpg) | *(same scrolled sheet)* |
| Journal | [102-journal-desktop.jpg](img/102-journal-desktop.jpg) | [102-journal-phone.jpg](img/102-journal-phone.jpg) |
| Stats | [102-stats-desktop.jpg](img/102-stats-desktop.jpg) | [102-stats-phone.jpg](img/102-stats-phone.jpg) |

#### Performance

Measured on Apple M4 Pro with `npm run qa -- --label t102-after --views overview,fishing,simple --no-build` and `t102-perf` (`--views overview --no-build --no-shots`):

| Metric | Task 101 | Task 102 | Budget |
|---|---:|---:|---:|
| Overview frame p95 (ms) | 5.9 | 5.9 | 7.5 |
| Overview draw calls | 126 | 126 | 130 |
| Overview triangles | 753,798 | 753,798 | 860,000 |
| Fishing frame p95 (ms) | 5.1 | 5.2 | 7.5 |
| Fishing draw calls | 63 | 63 | 130 |
| Fishing triangles | 532,242 | 530,194 | 860,000 |
| Island JS incl. lazy chunks (KiB gzip) | 463.4 | 471.2 | 535 |
| Ready time (ms) | 1,082 | 964 | 1,900 |
| First-load transfer (MiB, 29 files) | 8.69 | 11.23 | 5.8 |
| Console problems | 0 | 0 | 0 |

Lazy-loaded fishing chunks: `Fishing-CRW0Qbmm.js` `54,804 B` (`15,508 B` gzip, up from `8,782 B` in task 101), `Fishing-BiEIbCNO.css` `21,320 B` (`5,043 B` gzip), `fish-Y7h-uTsJ.js` `5,534 B` (`2,685 B` gzip), `fish-LzAyAj_U.css` `2,161 B` (`885 B` gzip), `species-BzU8riSM.js` `21,544 B` (`8,184 B` gzip), and `atlas-CJDM8zAg.webp` `6,870 B` (unchanged). Total fishing bundle stays 100% lazy-loaded when `#/fishing` opens.

- Lean review: read own diff once; no separate review agent spawned because typecheck, build, balance, emulator, browser E2E, screenshot and QA checks all pass.

**Still open:**
- Preview review (including verifying a live guest/signed-in catch → sell → bait buy flow on Vercel).
- Rod 3D models, bobbers and effects (task 103), HUD currency counter (task 104), and pearl exchange (task 108).
- Pre-existing `firstLoadTransferMB` QA warning (`11.23 MB` vs `5.8 MB`, opening MP3 inside the measurement window; `t102-after` also saw a transient `7306 ms` cold load, `t102-perf` measured `964 ms`).
