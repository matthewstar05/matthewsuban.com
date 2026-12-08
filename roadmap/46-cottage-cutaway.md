# Task 46 · Cottage cutaway and furnishings

## Goal

Open the cottage into a larger original cutaway with two full walls and a freestanding entrance. Use the references for camera composition, warm timber, and ornate accents. Add connected spaces, detailed architecture and props, a well-lit fragrance cabinet, improved lifting hardware, and a rigged, animated cottage cat.

## Acceptance

Preview renders and full cottage bake with optimized assets. Inspect room overview, connections, props and close-ups at desktop and phone sizes by day and night. Verify door use, focus, playback, clipping and cat animation.

## Log

Planned against `0eadd3e`.

### What shipped (2026-12-08, started by Codex, rebuilt and finished by Claude after Codex hit its usage limit)
Codex's draft opened the front and roof and added a studio bay. Claude rebuilt `blender/lib/cottage_room.py` around a larger plan, fixed every visible coplanar overlap, re-baked and wired the rooms into the page.

- **A three-room cutaway, Virtual Cottage style.** The back wall and the floor are open to view along the whole house, the two end walls rise to gables, and the front is open except for the entrance: an arched plank door in a timber portal, hung as the "third wall". The rooms run side by side, 12.65 m in all (the old room was 3.6 × 4.3 m):
  - **Studio** (left): a squat rack with plates, a flat bench, a platform with a loaded barbell, a dumbbell rack, a plate tree, kettlebells, a chalkboard of lifts, a mirror, a banner, wall lanterns, a towel, a roller and a mat.
  - **Hearth** (middle): the corner fireplace with logs, mantel clock and candles, the reading chair and lamp, the window seat, the bookshelf, the desk with the laptop, a tea table, plants, string lights, and the cat's bed by the fire.
  - **Apothecary** (right): the glazed fragrance cabinet over a chest of 24 drawers, a perfumer's organ table with a mortar, candle and open notebook on a rug, barrels with bottles, dried herbs hanging from a pole, a gramophone on a teal cabinet with a crate of records, a window bench and a lemon tree.
- **Serenitea Pot / tavern detail on walls and floors.** Timber framing with posts, plates, king posts and struts at staggered depths; beadboard wainscot with rails and skirting; plaster above; a stone foundation. Each room has its own floor: wide boards across the hearth, boards along the studio, oak herringbone in a border in the apothecary. Wood carries a baked grain (a `Grain` attribute used only in the bake).
- **Doorways between the rooms.** A timber arch with oak voussoirs, a keystone and a lined soffit leads to the studio. A dressed-stone doorway with quoins, voussoirs and a threshold leads to the apothecary.
- **Moving between rooms** (`src/cottage/main.ts`, `Room.ts`, `content.ts`):
  - A pill of room buttons: whole cottage, studio, hearth, apothecary. The pressed one is where you are.
  - From the whole house, clicking any room flies into it. Inside a room, clicking a doorway, or any part of a neighbouring room you can see, walks you on. Doorway trims glow under the pointer, and a label names where it leads ("into the studio").
  - A close-up returns to the room its thing is in. Desktop starts on the whole house; a phone held upright starts in the hearth.
  - Narrow screens step every view back along its own line until its subject fits. Each room view, the whole house and each close-up has its own width.
- **Fragrance cabinet:**
  - Fifteen flacons in six shapes (round, column, square, tiered, teardrop atomiser, flat flask) on three glazed tiers, lit by three small lamps per tier, so no bay burns.
  - Brass shelf lips and a valance hide the light strips.
  - A carved crown with finials.
  - Two glazed doors swing outward, each hung at load on a pivot at its outer edge (the exported doors arrive with centred origins), and their backs keep a little warmth when open. That door fill no longer tints the cabinet body orange: it was what made the cabinet look patchy.
- **The cat:** the rigged Selene model from the island, a separate instance with sleep, wake and settle clips, curled in the bed by the fire. Clicking it flies close and it wakes, reacts and settles back to sleep.
- **No z-fighting.** Every same-facing coplanar overlap over 2 cm² was found with an audit script, and every visible one fixed:
  - Window frames sit 6 mm inside their openings.
  - The plate tree's plates no longer touch, the barrels no longer intersect, and the glazing bars are set back behind the stiles.
  - Fixes to the arch capitals, rack crossbars, chair back, banner, table props and front door.
  - The audit's 33 pairs are down to overlaps no camera can see: undersides resting on the floor or a rug, and panel backs against a wall (bookshelf, cabinet, wainscot, doorway plinths).
- **The front door**, room side: ledges and a brass latch. Outside: planks, studded strap hinges, a ring pull and a keyhole.
- **Light maps:**
  - Day and night are baked at 4096² (the fire's light at 2048²). The fire map now has the same hue-keeping shoulder as day and night, so the firebox glows orange instead of clipping white.
  - The page shows the room with just the current time of day's map (2K, or 1K on phones) and the fire's. It then loads the other time of day and, on fast machines, the 4K maps in the background, swapping them in place.
  - Rain and snow now dim the clickable things' daylight too (their materials had kept a frozen copy of the weather).

### Checks
- **Build:** `npm run typecheck` and `npm run build` pass. `npm run qa` (the island) passes all seven budgets: overview p95 5.7 ms, 125 draw calls, 753k triangles, 527.7 KB gzip JS, 5.59 MB first load, ready in 919 ms, 0 console problems.
- **Bake:** 61 meshes, 86,320 triangles. Day and night at 4096² and 256 spp (about 4.3 min each on the GPU), the fire at 2048²; 10 min in all. `room.glb` grows 0.48 → 1.53 MB.
- **Light map sizes:** day 2.39 / 1.14 / 0.45 MB (4K / 2K / 1K), night 2.05 / 0.96 / 0.39 MB, fire 0.28 / 0.12 MB.
- **Z-fighting audit:** every triangle pair in the room that is coplanar within 0.8 mm, faces the same way and overlaps by more than 2 cm². Before the fixes, 33 pairs; after, only hidden ones: undersides on the floor or a rug, and backs against a wall (two small pairs remain on wall-facing faces: a banner bracket, 53 cm², and a window jamb, 9 cm²).
- **Cottage performance** (production build, Chrome on an Apple M4 Pro, vsync off, resting views after all maps arrived):

  | Tier | Screen | First load | Later | p95 frame | Draw calls | Triangles |
  |---|---|---|---|---|---|---|
  | high | 1440×900 @2x | 4.24 MB day, 4.06 night | 5.41 MB | 3.7 ms | 87 | 92k |
  | medium | 1440×900 @2x | 4.24 / 4.06 MB | ~1 MB | 3.6 ms | 87 | 92k |
  | low | 390×844 @3x | 3.40 / 3.34 MB | ~0.4 MB | 3.4 ms | 58 | 66k |

  The first load is everything before the room shows, the page's code included (three.js is already cached when you come from the island). Of that, the cottage's own files are 3.15 MB by day on desktop and 2.30 MB on phones, against task 37's "about 4 MB".
- **Screens:** desktop 1440×900 and phone 390×844, day and night:
  - the whole house and every room
  - close-ups of the fire, cat, cabinet (doors open), lifting, gramophone, books, laptop and the front door
- **Interaction** (Playwright):
  - Pointer sweeps of the whole house and the hearth. Every room answers with its label, both doorways glow and name where they lead, and clicking a room, or a doorway, flies there.
  - A close-up returns to its room, Escape included, and no room button stays pressed during one. Room buttons work from the keyboard.
  - A bottle opens the 3D viewer from the cabinet; Escape closes the viewer, then the card.
  - 0 console errors or warnings on every run.
- **Found and fixed in testing:**
  - The fire map clipped the firebox to white.
  - One lamp per cabinet tier burned the middle bay.
  - The cabinet doors spun about their middles (their origins arrive centred), so they're hung on hinge pivots again.
  - Maps that arrive later were uploaded before being marked sRGB, so the room turned pale.
- **Still to see on a real phone:** touch drag and tap on the room pill (checked here only with emulated touch).
