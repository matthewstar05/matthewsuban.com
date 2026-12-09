# Task 51 · The cottage as an open L

## Goal

Reshape `/cottage/` after Virtual Cottage 2's overview: one open-plan house seen across its corner as an L, the studio
down the left arm, the living room (formerly "the hearth") in the corner and the apothecary down the right arm, with
the walls between them taken down to timber posts. Add a kitchen and a study desk, make the house larger and more
detailed than the reference, keep everything that was already there, and make the backdrop darker at night and a
little darker by day while the baked light keeps the room from looking flat. No clipping or z-fighting.

## Acceptance

Preview renders while iterating, then a full 4K bake. A coplanar-overlap audit and an interpenetration audit over
every pair of objects. The whole house, each room and each close-up checked at desktop and phone sizes, by day and at
night. Moving between rooms, both directions through each threshold, the new kitchen card and kettle, and no console
errors. `npm run typecheck` and `npm run build`.

## Log

Planned against `b06a96a`.

### What shipped (2026-12-08, Claude)

- **The plan.** Two back walls meet at a peaked corner under a tiled roof that falls away from the corner; the front
  and the floor are open to view, as in the reference. Each arm is 11.6 m long; the wings are 4.6 m deep and the living
  room is a 6.9 m square in the corner, about 91 m² of floor in all (the three-room row was about 54 m²). The Blender
  build is split by part: `cottage_base.py` (plan, palette, helpers), `cottage_shell.py` (walls, windows, timber, floors,
  roof, chimney, thresholds), `cottage_living.py` (the living room and kitchen), `cottage_wings.py` (the studio and the
  apothecary) and `cottage_room.py` (assembly, views, close-ups).
- **Open plan.** The partitions are gone. Each threshold is a timber frame: two posts on stone pads, a tie beam and
  braces, the same framing as the walls. Click it, or anything in the next room, to walk on; it leads to whichever of
  its two rooms you're not in.
- **The living room**, in the corner:
  - A corner fireplace under a tapering plaster hood that rises to the roof's peak, with the mantel, clock, candles
    and the painting of the island above. The fire's light is baked from the new corner.
  - The sofa with a striped throw, on a round rug, facing the fire across a tea table; the reading chair and lamp, the
    cat's bed by the hearth, the bookshelf and the window seat.
  - **A study desk** under its own window on the left wall: the laptop (the guestbook chat), a desk lamp, a globe, a
    notebook and pencil, a mug, books, a pinboard, a shelf and a chair.
  - **A kitchen** along the right wall, between the front door and the apothecary: a glazed pantry, base cabinets
    under butcher-block counters, a farmhouse sink under a window, a dish rack and cutting board, a cream cookstove with
    a copper kettle and a pot, a plaster range hood with a spice shelf and hanging pans, tiled splashback, open shelves
    of plates, mugs, jars and a teapot, a basil pot, and a round dining table with two chairs on a chequered floor.
  - The front door, string lights, a fiddle-leaf fig, a fern and trailing ivy hung from the studio's tie beam.
- **The studio and the apothecary** keep every piece they had, ported into the arms unchanged (rack, bench, platform,
  bells, plate tree, chalkboard, mirror, banner; cabinet, perfumer's table, gramophone and records, barrels, herbs,
  window bench). The lemon tree now stands by the apothecary's threshold, clear of the table.
- **Clicking the kitchen** (or the kettle) puts the kettle on: steam pours from the spout for a few seconds while it
  hisses and sings (generated sound). Its card has a button to put it on again.
- **The background.** At night a deep navy with twinkling stars (snow and rain still fall past); by day a little
  darker than the sky. The house's shadow on the clouds below has the L's shape. Smoke rises from the chimney.
- **Light.** A bake-only ceiling keeps the sky from pouring straight down into the open-topped house, so daylight comes
  through the windows and the open front and the rooms shade toward the back. The day sky fill is lower and the sun
  higher, for sun patches under the windows and shade under the eaves. The night map is a little dimmer, and the fire
  is the main light in the corner.
- **No z-fighting or clipping.** A coplanar audit (same-facing faces under 2.5 mm apart that a room or close-up camera
  can see) and a new interpenetration audit (every pair of objects, triangle against triangle) drove dozens of fixes. What
  remains is hidden or intended: undersides on the floor or a rug, the embers in the firebed, the record on its platter,
  the door in its rebate, and faces 1.5 mm or more apart.
- **Words:** "hearth" is "living room" everywhere (room buttons, labels, phones held upright start there); the fire's
  card is "The fireplace". New: "put the kettle on" / "The kitchen".
- **The cat** curls up in her bed from the build's `CatSpot` (position and heading); the hearts come from her head bone.
- **Numbers.** 67 meshes, 109k triangles. Baked at 4096² (256 samples, about 15 minutes on the GPU). `room.glb` 1.89 MB (was
  1.53); 2K light maps 1.23 MB by day and 1.03 MB by night, the fire's 0.37 MB. A first visit on a desktop downloads
  about 3.5 MB of cottage files (was about 3.2 MB), a phone about 2.7 MB. Uncapped, at 2× pixel density: about 450
  fps, a 3.9 ms p95 frame on the whole house, 96 draw calls (87 before) and 49–75 inside a room.
- **Checked:** both audits on the final build; the whole house, each room and every close-up at 1440×900 and 390×844, by
  day and at night, clear and snowing, and at the edges of every view's look-around range; walking between rooms both
  ways through each threshold; the kettle; zero console errors or warnings. `npm run typecheck` and `npm run build`
  pass.
