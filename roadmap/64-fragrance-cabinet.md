# 64 · Fragrance cabinet: your real bottles, a detail panel and a browsable collection

**Size:** L · **Bake:** ✔ (cottage: the placeholder flacons leave the shelves) · **Depends on:** 26, 53 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "I want to redesign all of the bottles on the fragrance cabinet to be real bottles so get rid of the
> placeholders and add a note that this is WIP. In practice, instead of opening a new view, I just want an indicator to
> show which fragrance is currently selected in the cabinet, and then a new menu on the left side of the screen (idk how
> you want to do this on mobile) that shows information about the fragrance scraped from Fragrantica, including the
> fragrance breakdown like notes (also top/heart/bottom), as well as the price (MSRP, for full size), and a place where
> I can put my ratings, ranking, and notes from me at the top of the fragrance. The right menu should be reserved to be
> able to scroll through all of my fragrances if you don't want to use the cabinet to select, with opportunities to
> filter it by price or rating, etc."

## Goal

The cabinet holds your actual collection. Each bottle is modelled after the real one: its shape, glass, juice colour,
cap and a simple label. They're clearly marked as a work in progress while the likenesses improve. Choosing a bottle
doesn't open a separate view. It lights up where it stands in the cabinet, with a soft glow and a little brass marker,
and two panels frame the cabinet:

- **Left: that fragrance.**
  - At the top, your rating, your ranking and your notes.
  - Then the house, year and concentration.
  - The pyramid of top, heart and base notes, and the main accords.
  - The full-size MSRP.
  - A link to its Fragrantica page.
- **Right: the whole collection.** A scrolling list with search, sort and filters for price and rating. Picking one there
  selects it in the cabinet.

On a phone, one bottom sheet with two tabs does both jobs.

## Prompt

1. **The collection data (`src/cottage/fragrances.ts`, new).**
   - **Source:** [64-owned-bottles.json](64-owned-bottles.json) (extracted 2026-12-10 from your saved `https://www.fragrantica.com/@starlyfe` profile HTML — **42 owned bottles** under "Perfumes I Have", plus signature/favorites/currently-wearing tags).
     - Live `fragrantica.com/perfume/...` detail pages are gated by Cloudflare Turnstile and `#wardrobe` returns HTTP 403, so **all 42 bottle reference photos** (`https://fimgs.net/mdimg/perfume/375x500.<id>.jpg`, verified 42/42 HTTP 200) and **per-bottle metadata** (notes pyramid, main accords, year, concentration, perfumers, and full-size MSRP) are gathered from `fimgs.net` + official brand sites / Parfumo / authorized retailers via web search.
   - **Per fragrance (all 42 owned bottles):**
     - `id`, `house`, `name`, `year`, `concentration` (EDT/EDP/Parfum/Extrait, only when the page/brand confirms it;
       otherwise ask you), `perfumers`
     - `notes: { top: [], heart: [], base: [] }`, or `notes: { flat: [] }` when no pyramid exists
     - `accords: [{ name, strength 0–100, color }]`, main accords bars
     - `fragranticaUrl`
     - `msrp: { usd, ml, source, checked: 'YYYY-MM-DD' }`: the brand's own US list price for the full-size bottle,
       from the brand's site or, failing that, a major authorised retailer, with the source recorded. No grey-market
       prices.
     - `mine: { rating?: 0–10, rank?: number, notes?: string }`, empty, for you to fill (marked `TODO(Matthew)`)
   - **Bottle spec:** a `bottle` object per fragrance describing its look:
     - `shape` from a small family (rect slab, cylinder, flask, faceted, ovoid, sculptural approximation)
     - height, width and depth in cm
     - glass tint and thickness
     - juice colour and fill level
     - cap (shape, material: chrome, gold, matte black, wood, resin; colour)
     - label (colour, a short text: the name or a monogram, position)
   - Taken from the `fimgs.net` bottle photo (`photoUrl` in [64-owned-bottles.json](64-owned-bottles.json)) and the brand's product photos.
2. **The bottles (`src/cottage/Bottles.ts`, new).**
   - Build each bottle at runtime from its spec (Lathe, Extrude and rounded-box geometry, about 600–1,800 triangles each),
     so a new bottle is a data entry, not a Blender job.
   - **Glass:**
     - a custom shader with fresnel, a fake environment reflection (the cabinet's warm interior, the window), thickness
       darkening at the edges and the juice's colour through it
     - the juice a slightly refracted inner volume with a meniscus line
   - **Caps:** metallic or matte as specified. **Labels:** a small canvas-made texture (text in the site's fonts) on the
     front face.
   - **Placement (all 42 owned bottles inside the cabinet):**
     - Place **every single owned bottle (all 42)** in the cabinet, sorted (rank, then house) — no omitting or `"+N more"` truncation.
     - The cabinet's upper display (`1.90 m` wide across 3 bays, `0.36 m` deep, `1.26 m` tall) holds all 42 bottles (`5–8 cm` wide each) by either adding a 4th shelf tier in the bake (12 bays × 3–4 bottles) or adding slim stepped walnut risers in the 3 existing tiers (staggered back/front rows, 4–5 bottles per bay) so every bottle stands clear and clickable.
     - Export the shelf slot anchors (`Shelf_<n>` / bay bounds), so the runtime lays out all 42 bottles evenly without overlapping.
   - A contact shadow blob under each bottle (runtime), since the bottles aren't in the bake.
3. **Clear the shelves (Blender, `blender/lib/cottage_wings.py`).**
   - Remove the eight placeholder `ScentBottle_*` flacons and `FragranceBottle_Glow` from the bake.
   - Export the shelves' slot line as an empty (`Shelf_<n>` with its width), so the runtime places bottles exactly.
   - Re-bake the cottage. Without the re-bake, the old bottles' shadows would stay painted on the shelves.
4. **Selecting (`src/cottage/main.ts`).**
   - **In the cabinet:** focusing the cabinet opens it, as now, and selects the first bottle, or the last one you looked
     at this visit.
   - **The indicator:**
     - the selected bottle lifts 6 mm, turns slowly to show its label, glows softly from a small spotlight disc on the
       shelf under it
     - a small brass marker (a caret) floats above it, bobbing 3 mm
     - hover on other bottles gives the usual warm lift, weaker than the selection
   - **Choosing:** click a bottle, or use ←/→ (along a shelf) and ↑/↓ (between shelves). The camera stays on the
     cabinet: no fly, no dialog. Remove `BottlePreview` and its `<dialog>`.
   - **Escape:** closes the panels and the cabinet, back to the room (task 53).
5. **The left panel: the fragrance.**
   - **Top, "my take":**
     - your rating as a 0–10 bar of ten small dots, with a half-dot allowed
     - your rank ("#3 of 42")
     - your notes in your handwriting font (Caveat, already in the repo)
     - when empty, a quiet "Matthew hasn't rated this one yet"
   - **Then:**
     - the name, the house, year · concentration · perfumers
     - **the pyramid:** three tiers (top, heart, base) of note chips; flat lists show as one tier
     - **main accords:** horizontal bars in Fragrantica's colours with strength, labelled
     - **MSRP:** "$165 · 100 ml (full size)" with "list price, checked Dec 2026"
     - links: "on Fragrantica ↗", and "my Fragrantica shelf ↗" at the bottom
   - **Note at the foot:** "Bottle models are a work in progress: they'll look more like the real ones soon."
   - **Placement:** on desktop, a left side card that matches the cottage cards (close chip from task 53). It scrolls
     inside itself.
6. **The right panel: the collection.**
   - **Header:** "my collection · 42 bottles", with a search box (name, house or note: typing "vanilla" finds everything
     with vanilla).
   - **Sort:** my ranking (default), rating, price low→high or high→low, house, newest.
   - **Filters:** price ranges (< $100, $100–200, $200–300, > $300), rating (8+, 6+, unrated), concentration, as
     removable chips.
   - **List rows:** a tiny bottle swatch (juice colour plus cap colour, drawn in CSS, no image), name, house, price,
     rating dots and rank.
     - The selected row is highlighted and scrolled into view.
     - Hovering a row highlights its bottle in the cabinet.
     - Clicking selects it.
   - Empty-filter state with a "clear filters" button.
7. **On a phone.**
   - The cabinet stays in view at the top. One bottom sheet with two tabs, **This bottle** and **Collection**, and a
     drag handle with three snap heights:
     - peek (name and rating)
     - half (the details)
     - full (everything)
   - Swiping left or right on the peek row moves to the neighbouring bottle.
   - Choosing from the collection tab switches back to "This bottle" at the peek height, so the bottle lights up in view.
8. **The simple page:** the collection as a plain list with the same details (no 3D).

## Polish

- **Moving between bottles:** feels physical. The old one settles back down as the new one lifts (200 ms). The marker
  glides between them rather than jumping.
- **Glass:** reads as glass at night under the cabinet's shelf lights, with highlights along the edges. Test a clear
  bottle, a dark bottle and a coloured one.
- **Text:** long names and note lists wrap nicely. Chips wrap, never overflow.
- **Accessibility:** the panels are labelled regions, the list is a listbox with `aria-activedescendant`, and arrow keys
  work in both. Selecting announces "Selected: <name> by <house>".
- **Frame time:** all bottles share one glass material, with per-instance colours (instancing where shapes repeat).
  Measure draw calls with the cabinet open.

## Out of scope

- Editing your ratings and notes in the browser. For now they're edited in `fragrances.ts`. An admin editor on
  /account/ is in the parking lot.
- Exact 1:1 bottle replicas. The WIP note covers it.

## Done when

- [ ] All **42** owned fragrances from [64-owned-bottles.json](64-owned-bottles.json) are in `fragrances.ts`, with notes pyramid, accords, a sourced MSRP and a bottle spec.
  The import's source and date are logged. Anything uncertain is listed for you.
- [ ] The cabinet shows all **42** real-shaped bottles inside the cabinet with no placeholders and no baked ghosts. Selection lift, marker and glow.
  Keyboard and pointer selection. No dialog.
- [ ] Desktop left and right panels with search, sort and filters synced with the cabinet. Phone sheet with tabs and
  snaps. Day and night captures.
- [ ] Draw calls and frame time with the cabinet open. Typecheck, build, and no console errors.

## Needs from you

- Optional: your ratings, ranking and notes, whenever you like (the panel shows a tidy empty state until then). All 42 owned bottles are already captured in [64-owned-bottles.json](64-owned-bottles.json).

## Log
