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

- [x] Every bottle with an active official/authorized US retail listing has verified `msrp` (`amount`, `USD`, full-size `size`, `sourceUrl`, `checked`) in `src/cottage/fragranceDetails.json` (and any unobtainable/discontinued exception is documented explicitly).
- [x] All verifiable flat note lists are upgraded to `top` / `heart` / `base` pyramids, and release years/concentrations are populated across the 42-bottle dataset.
- [x] `npm run typecheck`, `npm run build`, and Playwright checks on `/cottage/` and `/cottage/collection/` pass cleanly with zero console errors.

## Log

- **2026-12-12 · Claude.** Done on localhost (`/cottage/` and `/cottage/collection/`). ![the collection page with Terre d'Hermès's new pyramid, its price source and its scent source](img/76-fragrance-details.jpg)
  - **Prices: 10 of the 13 found, 3 documented.** Each new price is the regular US list price of a full-size bottle, taken from the brand's own US store or an authorized US retailer on 2026-12-12. Where a store ran a sale, I recorded its regular price, not the sale price.
    - Afnan 9pm: $50 / 100 ml (us.afnan.com).
    - Messi: $72 / 100 ml. JCPenney is its only US retailer, and the price is cited in Rolling Stone's launch piece.
    - Club de Nuit Iconic Extrait: $60 / 70 ml (Armaf USA, regular price; it was on sale for $51).
    - ALT. Stallion and CEO: $49 / 60 ml each.
    - Light Blue Eau Intense Pour Homme: $136 / 100 ml (Macy's).
    - Burberry Touch: $110 / 100 ml (Macy's).
    - ELOREA Heaven: $260 / 100 ml.
    - Tate 01: $82 / 100 ml (Ulta).
    - Another 13: $348 / 100 ml. Bloomingdale's lists $113–$348 across Le Labo's 15–100 ml sizes. Le Labo's own page renders its price only in a live browser and wouldn't show it to me.
    - **Exceptions.** Each now carries an `msrpNote` that the panel shows instead of "Price pending verification":
      - Kenzo L'Eau Pure: not sold in the US.
      - French Avenue Aether: the brand's own store is in AED 149, and US sellers are discounters.
      - Khadlaj Island Dreams: the brand store is in AED, and Target only carries it through a partner seller at $44.50.
    - **Currency check.** I checked every brand store's currency, not just the number. That mattered: frenchavenue.com, afnan.com and messifragrances.com price in AED or AUD, so their "$149", "$60" and "$110" are not dollars.
    - **Existing prices.** The existing prices from brand stores still match (Afnan Pure Musk, Phlur, both Juliette Has A Gun, Initio, ALT Simply Another, Glossier), and their check dates are updated. Every size now uses one format, millilitres: "4.2 fl oz" became 125 ml, "6.8 oz" 200 ml, "5 fl oz" 150 ml, "2.4 fl oz" 70 ml and "2 fl oz" 60 ml.
  - **Pyramids: 18 flat lists became top / heart / base.**
    - Most tiers are Fragrantica's published pyramid. Its detail pages were readable this time; I fetched all 42 slowly, one every 4 seconds. For those bottles the panel now names Fragrantica as the scent source, keeps the old brand link as the price source, and doesn't repeat the Fragrantica link.
    - Where the brand's own tiers differ, the brand wins:
      - Stronger With You uses Armani's launch pyramid, cardamom, pink pepper and violet leaf / sage / candied chestnut, vanilla and ambery woods, which matches Armani's own key notes. Fragrantica's current version reads chestnut and sugar.
      - Kenzo L'Eau Pure uses Kenzo's published tiers.
      - Gentle Fluidity Silver uses Fragrantica's tiers, limited to the six notes Kurkdjian names.
    - ALT. lists no tiers anywhere, so the three ALT pyramids follow the house's own opening and dry-down copy. "Soft florals" is gone from Simply Another because nothing in its copy mentions florals.
    - Three bottles stay as a single list because the brand sells them that way: Glossier You ("mainly made up of base notes"), Not A Perfume Superdose (one molecule, Cetalox) and Musk Therapy (Initio describes a blend, and Fragrantica has no tiers).
  - **Years: all 42 filled (35 were missing).** They come from Fragrantica's "launched in" line. ALT.'s three have no Fragrantica year, so I used the date each was first listed on the brand's store (2020). English Laundry Signature is 2012, from Now Smell This's launch post; Parfumo says 2013. The 7 years already on file all agree.
  - **Concentration.** Louis Vuitton Imagination was blank and is now Eau de Parfum. The other 41 match their product names.
  - **Checks.** Clicked through all 42 on `/cottage/collection/`. Each shows a year and concentration, tiers or an intentional single list, and a price or its note. Every link is an https URL. On `/cottage/` the cabinet's catalog shows the same panels, and its "Price pending" filter lists exactly Aether, L'Eau Pure and Island Dreams. Console clean on both pages. typecheck and build pass.

