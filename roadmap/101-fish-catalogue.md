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

- [ ] ≥ 100 species with every field filled in. A unit check confirms ids are unique, all 11 old ids are kept, and there is exactly one 6★.
- [ ] A contact sheet of every sprite is in `roadmap/img/101-fish-sheet.png`, plus catch-card and journal screenshots (desktop and phone, day and night).
- [ ] The simulation table is in the Log.
- [ ] `scripts/test-save.mjs` still passes with the new ids.
- [ ] `npm run typecheck` and `npm run build` pass. The fishing chunk's size before and after is in the Log, and the island's first load is unchanged. No console errors.

## Log
