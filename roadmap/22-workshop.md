# 22 · Workshop: computer screen + a lived-in interior

**Size:** M · **Bake:** yes · **Depends on:** 7 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "make the project workshop a little more aesthetic (put something on the computer screen, maybe png editable with the png glowing or having a VHS effect to make it fit with the screen aesthetic? The workshop itself also just looks kind of plain on the inside."

## Goal
Looking into the workshop feels like peeking into your real build space: a glowing retro computer showing your work with a VHS/CRT look, and an interior full of tools and project mementos.

## Prompt
1. `workshop()` in `blender/lib/props.py` (lines ~352–418): workbench along the back wall, retro computer with an `M_Glow` screen box at `(-D/2 + 0.76, 0.55, 1.4)`, size `(0.03, 0.44, 0.34)`, a hanging lantern. The `projects` hotspot and `View_projects`.
2. **Screen:**
   - Replace the glow box with a recessed screen opening, and add a `Slot_workshop` empty.
   - In `src/world/Screens.ts`, attach a `CrtScreen` material (task 7) showing an image set in `src/content.ts` (`workshop.screen`, a PNG you can swap any time).
   - Default image: a terminal-style "matthew@workshop ~ $ npm run build ✓" with a project list, made as an SVG so it's crisp at any size. It can cycle through project screenshots like the arcade.
3. **Interior:**
   - a pegboard with tools, shelves with project mementos (a little voxel cube for Voxism, a crystal for Stratafall)
   - blueprints pinned to the wall, a desk lamp (`glow`), coiled cables, a stool, crates, a small rug, a plant
   - warm under-shelf light strips
   - a cork board where future projects could pin up

   Everything in the island palette and faceted style.
4. Re-frame `View_projects` so the screen and interior read with the panel open, and give the screen a nice glow at night.
5. **Budget:** at most about +4k tris. Check the bake atlas density for small props, which take the highest density by default.

## Done when
- [ ] The `projects` view by day and night shows the glowing screen and a visibly richer interior. Compare side by side.
- [ ] Swapping `workshop.screen` to another PNG works without a rebuild of Blender.

## Needs from you
Optional: a PNG you want on the screen. Otherwise I'll make the terminal-style default.

## Log
*(filled in while working)*
