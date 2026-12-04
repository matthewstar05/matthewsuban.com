# 23 · Music corner: music box, guitar and viola

**Size:** M · **Bake:** yes · **Depends on:** 10 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "improve the music and arts section assets" · "add a guitar, viola to the music section to represent instruments I've both played before (hover over, to say I play these two instruments!)"

## Goal
The stump table under the tree becomes a sweet little music corner: a beautiful open music box, your journal, and an acoustic guitar and a viola. Hovering an instrument says you play it, and touching it plays a note.

## Prompt
1. The studio nook is at `L.STUDIO_NOOK = (-1.6, 2.0)`, a stump table built in `grove()`/`charms()` with `nook_details.studio_details()` (music box, open journal, ink pot). Its hotspot is `studio`.
2. **Music box:** a lid propped open showing the comb and pin cylinder, a crank on the side, inlay on the lid, small brass feet. The cylinder and crank are separate objects with a `spin` extra (they turn slowly while music plays; task 24 wires speed to playback).
3. **Guitar and viola:**
   - An acoustic guitar leaning on the stump and a viola with its bow on a small stand. Recognisable silhouettes at island scale: body shape, sound hole or f-holes, neck, scroll, strings as thin lines.
   - Each gets its own hotspot id (`guitar`, `viola`) with labels in `src/main.ts` `EXTRA_LABELS`: "my guitar · I play this!" and "my viola · I play this too!".
   - Clicking plays a synthesized note through `src/audio/Ambient.ts`: a plucked string (Karplus-Strong) for guitar, a soft bowed tone for viola. Clicking doesn't open a panel.
4. Remove any art props (easel, sketchbook) left from the art section.
5. Re-frame `View_studio` to show the corner. **Budget:** at most about +3k tris.

## Done when
- [ ] Hovering and clicking the instruments shows the line and plays a note (respects mute).
- [ ] Studio-view renders by day and night. Compare side by side.

## Log
*(filled in while working)*
