# 76 · Fragrance collection: fill missing MSRP prices, sizes, years, and note pyramids via search

**Size:** M · **Bake:** – · **Depends on:** 64 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "finish updating the fragrance collection by using search to get all the info (half the bottles are missing MSRP prices rn)"

## Goal

Complete and verify the scraped metadata across all 42 bottles in `src/cottage/fragranceDetails.json` (and `roadmap/64-owned-bottles.json` / `src/cottage/fragrances.ts`) using official brand sites and authorized US retailers so missing full-size US MSRPs, bottle sizes, note pyramids, concentrations, and release years are filled in cleanly.

## Prompt

1. **Fill the 13 missing US MSRPs (`src/cottage/fragranceDetails.json`).**
   - Look up official brand storefronts or authorized US retailers (no grey-market discounters) for every entry currently lacking `msrp`:
     - `65414` Afnan 9pm
     - `96224` Messi Eau de Parfum
     - `126952` Armaf Club de Nuit Iconic Extrait de Parfum
     - `86976` ALT. Fragrances Stallion
     - `44035` Dolce&Gabbana Light Blue Eau Intense Pour Homme
     - `106625` Kenzo L'Eau Pure
     - `815` Burberry Touch for Men
     - `113593` Khadlaj Island Dreams
     - `94702` French Avenue Aether
     - `72857` ELOREA Heaven
     - `86978` ALT. Fragrances CEO
     - `144241` Tate McRae Tate 01
     - `10131` Le Labo Another 13
   - Record `{ amount, currency: "USD", size, checked: "YYYY-MM-DD", sourceUrl }` for each sourced full-size retail bottle, and double-check the existing 29 `msrp` entries for consistent full-size US pricing and clean formatting.
2. **Replace `notes.flat` with structured `top / heart / base` pyramids & fill release years.**
   - Research verified scent pyramids for the **21** entries currently stored under `notes.flat` and split them into `top`, `heart`, and `base` arrays wherever the brand/reference source separates tiers (only keeping `flat` when a fragrance genuinely markets an unlayered single-accord blend, e.g. linear single-molecule scents).
   - Fill missing release `year` values (`35` currently missing) and verify `concentration` across all 42 bottles, recording `sourceUrl` and `sourceChecked`.
3. **Verify cabinet & plain collection views.**
   - Confirm `/cottage/` (cabinet panels + price/concentration filters + sorting) and `/cottage/collection/` render all 42 bottles accurately, with zero broken links or console errors, and update `roadmap/64-fragrance-cabinet.md` / `STATUS.md` if any genuinely discontinued/unreleased bottle still lacks an official US MSRP (ready for manual override in Task 77).

## Out of scope

- Building the in-site admin editor (handled in Task 77).
- Re-modeling 3D bottle meshes or re-baking `/cottage/`.

## Done when

- [ ] Every bottle with an active official/authorized US retail listing has verified `msrp` (`amount`, `USD`, full-size `size`, `sourceUrl`, `checked`) in `src/cottage/fragranceDetails.json` (and any unobtainable/discontinued exception is documented explicitly).
- [ ] All verifiable flat note lists are upgraded to `top` / `heart` / `base` pyramids, and release years/concentrations are populated across the 42-bottle dataset.
- [ ] `npm run typecheck`, `npm run build`, and Playwright checks on `/cottage/` and `/cottage/collection/` pass cleanly with zero console errors.

## Log
