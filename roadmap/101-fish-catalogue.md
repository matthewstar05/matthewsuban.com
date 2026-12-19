# 101 · A pond of 100+ fish: 2★ to 6★, seasons, times of day and pixel-art sprites

**Size:** L · **Bake:** – · **Depends on:** 42, 69, 75, 80, 98 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "generate pixel art fish textures and 100+ fish types with different attributes? Also make the names unique to things that I like, eg. a catfish would be legendary or something, but a starfish that's modeled after starfy would be cool, video game related fish, gym (buff fish), music, cartographish (photo fish), etc.? After that you can generate some mythical fish things or just do some overally cozy aesthetic fish designs and names."
>
> "Add fish rarities and chances (like 2-5* in genshin impact, where 2* is light green ( most common ), 3* light blue (rare), 4* (purple), and 5* (gold), the catfish should be a red 6* because why not"
>
> "seasonal fish"
>
> "fish prices sell different based on the day (day fish sell for more at night, and fish out of season sell for more when it's not that season? maybe would be cool to have bait types that let you catch fish that are out of season)"

## Goal

The pond holds at least 100 species. Each has a star rarity (2★ light green, the most common, up to one red 6★ catfish), the times of day and seasons it bites, a size range, a difficulty, a base price, the baits it likes, a warm one-line note and its own pixel-art sprite. The 11 fish people have already caught keep their ids, so no journal loses anything.

## Where to start

- `src/fishing/fish.ts`: the 11 species (`id`, `name`, `weight`, `rarity`, `size`, `temper`, `difficulty`, `time`, `note`, `look`), `pickFish(night)`, the SVG drawing `fishSvg` and the journal markup.
- `src/fishing/Fishing.ts`: the catch card (around line 497) and the journal (`drawJournal`).
- Task 69's hidden difficulty rules, and task 75's band.
- The save and the shared catalogue validation: `src/shared/economy.ts` (task 98).
- The island's four phases are in `src/world/DayNight.ts`.

## Prompt

1. **The data.** Write `src/fishing/catalogue.ts`, imported by the browser and by the server through `economy.ts`. Each species has:
   - `id`, `name`, `stars` (2–6)
   - `theme`
   - `time`: any combination of sunrise, day, sunset, night
   - `seasons`: winter, spring, summer, autumn, or all
   - `size: [min, max]` in cm
   - `difficulty` (it feeds task 69's rules), `temper` (the existing ones)
   - `basePrice` in pearls, `baits` (the bait ids it prefers)
   - `note`
   - `sprite`

   Seasons come from the visitor's local date (northern hemisphere: December–February is winter). The time is the island's current phase.
2. **Rarity.**
   - The colours: 2★ light green, 3★ light blue, 4★ purple, 5★ gold, 6★ red.
   - Starting chances per bite, in the economy table, to be tuned: 2★ 60%, 3★ 27%, 4★ 10%, 5★ 2.8%, 6★ 0.2%. Within a tier, species are weighted.
   - The pool is filtered by time, season and bait.
   - There is exactly one 6★: the catfish. Old Whiskers (`whiskers`) is already a whiskered legend and would make a natural one. Decide, and record the decision.
   - Show the stars, in their colour, on the catch card and in the journal.
3. **The list (≥ 100).** Names are original puns and nods to what Matthew loves. Never use a trademarked character's name or copy its art. The starfish is a round, cheerful star-shaped homage with its own name and look, not Nintendo's character. Themes:
   - **video games** (a "Respawn Salmon", a "Speedrun Sardine", a pixel "Bitfin");
   - **the gym** (a "Swole Snapper", a "Deadlift Drum");
   - **music** (a "Treble Trout", a "Viola Ray", a "Lofi Loach");
   - **photography and maps** ("Cartographish", "Shutterfin", a "Polaroid Puffer");
   - Matthew's **other corners**: fragrance, books, chess, the island itself (lanterns, the windmill, Selene);
   - **cozy and seasonal** (a winter "Cocoa Cod", spring blossom carp);
   - **mythical** (moon and aurora koi, a baby leviathan).

   Keep the 11 existing species with their ids, and give each its stars. Notes are one warm line, sometimes funny.
4. **Pixel-art sprites, drawn in code.**
   - Write a generator, `scripts/fish-sprites.mjs`, that writes `src/assets/fish/atlas.webp` and `atlas.json`. Drawing at runtime from compact per-species specs is also fine.
   - Sprites are 32×16 or 32×32 pixel fish built from body families (round, long, flat, eel, puffer, ray, star, catfish), palettes, patterns (stripes, spots, gradients, glow) and theme accessories (headphones, a dumbbell, a camera, a map pattern, a tiny crown), outlined, with one or two shades.
   - The 6★, the 5★s and the starfish are hand-authored pixel grids.
   - Shown with `image-rendering: pixelated`. The atlas stays under about 150 KB and loads only with the fishing chunk.
   - No image generators: this is an unattended task (AGENTS.md). If Matthew later wants AI-made art through Google Flow, that needs him there; note it under *Still open*.
5. **Wire it in.**
   - `pickFish` takes the time phase, the season and a bait (default `none`).
   - The pond's fish shadows follow each species' size. Task 69's rules apply per species.
   - The catch card shows the sprite, stars and size.
   - The journal shows every species, with silhouettes for unknown ones, filters for stars, season and time, and an "x / N" count. Task 102 moves the journal into the tackle shack.
6. **The save.** Catches go through task 98's `act({ type: 'catch' })`. The server checks the id and size against this catalogue.
7. **Balance.** A script simulates 10,000 bites per time and season and prints the rate for each tier and the average base pearls per hour. Put the table in the Log.

## Out of scope

- Selling, the shop and bait items (102), rods (103).

## Done when

- [x] ≥ 100 species with every field filled in. A unit check confirms ids are unique, all 11 old ids are kept, and there is exactly one 6★.
- [x] A contact sheet of every sprite is in `roadmap/img/101-fish-sheet.png`, plus catch-card and journal screenshots (desktop and phone, day and night).
- [x] The simulation table is in the Log.
- [x] `scripts/test-save.mjs` still passes with the new ids.
- [x] `npm run typecheck` and `npm run build` pass. The fishing chunk's size before and after is in the Log, and the island's first load is unchanged. No console errors.

## Log

### 2026-12-19 · Codex

- Added 103 species for 114 in all. The catalogue keeps the original 11 IDs, names and size ranges. The fish that approaches the bobber is chosen using the island's phase and the visitor's local season. Its shadow grows with the rolled length. The existing reel timing and hidden difficulty rules use that species' temper and difficulty.
- The catch card shows the fish, stars and measured length. Both journals show all species, silhouettes until caught, the collection count and combined filters for rarity, season and phase. Filters stay selected when a save changes.
- The catalogue moved forward from task 98's `species.ts` split. `catalogue.ts` now owns the species. The generated `saveCatalogue.ts` contains its IDs, bounds and base prices for the shared save reducer. The browser can load and validate a save at boot while species descriptions and art load when needed. The server checks catches through the existing `act({ type: 'catch' })` flow.

**Decisions**

- Old Whiskers keeps `whiskers` and becomes the only 6★ fish. Wishstar is an original round starfish. The six 5★ fish, Old Whiskers and Wishstar each have a hand-drawn grid.
- Season boundaries follow the local Northern Hemisphere calendar. The old daylight fish can bite at sunrise, day and sunset. Petal Carp is a spring fish. The pool rolls a tier first at 60%, 27%, 10%, 2.8% and 0.2%, then weights eligible species. Every tier has an eligible species in all 16 phase and season combinations with plain bait and with the existing basic bait preference.
- Kept the old species' base pearl values and gave new species prices within their tiers. Sales continue to use the existing size multiplier. The table estimates base value at 120 landed fish per hour, the server cap. Reeling losses and size bonuses are outside that estimate.

### Balance

`node scripts/fish-balance.mjs` uses the game's picker for 10,000 bites in each row with plain bait. It checks unique IDs and names, old size ranges, local season boundaries, bait coverage, atlas coverage and agreement between the catalogue and save data.

| Season | Phase | 2★ | 3★ | 4★ | 5★ | 6★ | Base pearls/hour |
|---|---|---:|---:|---:|---:|---:|---:|
| winter | sunrise | 60.68% | 26.63% | 9.66% | 2.77% | 0.26% | 1705 |
| winter | day | 60.28% | 26.54% | 10.03% | 2.90% | 0.25% | 1784 |
| winter | sunset | 60.08% | 26.75% | 9.98% | 2.99% | 0.20% | 1774 |
| winter | night | 59.63% | 26.85% | 10.56% | 2.85% | 0.11% | 1762 |
| spring | sunrise | 60.03% | 27.04% | 9.79% | 2.93% | 0.21% | 1734 |
| spring | day | 60.45% | 26.79% | 9.89% | 2.68% | 0.19% | 1768 |
| spring | sunset | 60.57% | 26.74% | 9.92% | 2.54% | 0.23% | 1747 |
| spring | night | 59.49% | 27.18% | 10.26% | 2.84% | 0.23% | 1767 |
| summer | sunrise | 59.52% | 27.24% | 9.97% | 3.02% | 0.25% | 1743 |
| summer | day | 59.91% | 27.16% | 9.97% | 2.74% | 0.22% | 1785 |
| summer | sunset | 60.69% | 26.58% | 9.69% | 2.82% | 0.22% | 1751 |
| summer | night | 60.70% | 26.50% | 9.77% | 2.91% | 0.12% | 1730 |
| autumn | sunrise | 59.39% | 27.19% | 10.31% | 2.90% | 0.21% | 1750 |
| autumn | day | 59.58% | 27.46% | 9.81% | 2.94% | 0.21% | 1798 |
| autumn | sunset | 59.65% | 26.92% | 10.27% | 2.87% | 0.29% | 1792 |
| autumn | night | 59.22% | 27.62% | 10.09% | 2.88% | 0.19% | 1763 |

### Browser and save checks

- `npm run typecheck` and `npm run build` passed. `node scripts/fish-sprites.mjs` generated 114 distinct sprites in a 6,870-byte WebP atlas.
- `firebase emulators:exec --config firebase/firebase.json --project demo-fish-catalogue --only auth,firestore "node scripts/test-save.mjs"` passed. The new API check rejected an undersized Wishstar and persisted an allowed catch through a server reload. The legacy save and account flows passed.
- Local production builds on desktop and phone, by day and night, completed actual casts and reels, saved new species, and showed the old catch records in both journals. Checked combined filters, named comboboxes, the result status in the accessibility tree, Tab focus and Escape with focus restored. The four desktop and phone pairs for each touched view were captured before and after and inspected. Zero browser console problems.

| View | Desktop, day and night | Phone, day and night |
|---|---|---|
| Catch card | [Before and after](img/101-catch-desktop.jpg) | [Before and after](img/101-catch-phone.jpg) |
| Pond journal | [Before and after](img/101-journal-desktop.jpg) | [Before and after](img/101-journal-phone.jpg) |
| Simple page journal | [Before and after](img/101-simple-desktop.jpg) | [Before and after](img/101-simple-phone.jpg) |

[Contact sheet of all 114 sprites](img/101-fish-sheet.png)

### Performance

The same Apple M4 Pro ran the repo QA sampler on the approved production commit `b3e690f`, the island branch before task 101, and the final build.

| Metric | Approved | Before task 101 | After task 101 | Budget |
|---|---:|---:|---:|---:|
| Overview frame p95 (ms) | 5.8 | 5.8 | 5.9 | 7.5 |
| Overview draw calls | 126 | 126 | 126 | 130 |
| Overview triangles | 753,798 | 753,798 | 753,798 | 860,000 |
| Fishing frame p95 (ms) | 5.2 | 5.1 | 5.1 | 7.5 |
| Fishing draw calls | 63 | 63 | 63 | 130 |
| Fishing triangles | 531,746 | 531,154 | 532,242 | 860,000 |
| Island JS including lazy chunks (KiB gzip) | 418.8 | 454.2 | 463.4 | 535 |
| First-load transfer (MiB) | 11.21 | 9.86 | 8.69 | 5.8 |
| Ready time (ms) | 1,262 | 925 | 1,082 | 1,900 |
| Console problems | 0 | 0 | 0 | 0 |

The main fishing chunk went from 8,859 to 8,782 gzip bytes. Together with its lazy dependencies and CSS it went from 13.1 to 22.3 KiB gzip, plus the 6.7 KiB atlas. The first-load QA run still requested 29 local files. The static island JS and CSS grew by 476 gzip bytes for compact validation records and journal wiring. The species details and atlas are absent from the static import graph. The existing startup transfer warning remains and varies with audio finishing during the measurement window.

**Still open**

- Review the island preview. AI-made variants through Google Flow are optional follow-up art and would require Matthew to be present.
- The existing first-load transfer budget warning is tracked in the roadmap parking lot.

Read the diff once after the covering checks passed. A separate review was skipped.
