# 118 · The music box clicks on its own, apart from the stump

**Size:** S · **Bake:** ✔ (one unified bake for 117 and 118, and 91 if it needed Blender) · **Depends on:** 23, 24, 117 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "separate the music box hitbox from the stump in the music subfocus of the tree"

## Goal

In the music corner's close-up, only the music box itself is clickable and highlighted. The stump table under it is just furniture. Then one bake brings this, task 117's fuller tree, and (if it needed Blender) task 91's grass-free garden beds to the site.

## Where to start

- `blender/lib/props.py:1125-1206`, the studio nook. `music_box(b, g, M, coll)` is built into the same builder `b` as the stump table, so they become one object, `Charm_Studio` (`hotspot: 'studio'`), with its glow `Charm_Studio_Glow`. The journal is already separate (`Charm_Journal`, `hotspot: 'writing'`), and so are the instruments.
- `src/main.ts`, `activateHotspot('studio')`: in the studio view a click plays the next song (`playlist.next()`); elsewhere it opens the panel. The pin cylinder and crank turn through the `spin` naming.

## Prompt

1. Build the music box as its own object (for example `Charm_MusicBox`, `hotspot: 'studio'`) with its own glow mesh fitted to the box. The stump becomes plain scenery with no hotspot.
2. Hover and highlight cover only the box. In the studio view, only a click on the box plays the next song. Keep the cylinder and crank turning while music plays, and keep the hover labels right.
3. **The unified bake.**
   1. `npm run island` (about 13 minutes), then `npm run optimize`.
   2. QA every island view at day, sunrise, sunset and night.
   3. Compare performance and bytes with the last bake (task 72).
   4. Check the tree, the garden and the music corner closely, desktop and phone.
4. Set the Bake column of 117 (and 91, if it waited) to show they shipped in this bake.

## Done when

- [ ] In the studio view, clicking the stump does nothing and clicking the box plays the next song. Hover highlights only the box (a screenshot of each).
- [ ] The full bake is done and optimized. `npm run qa` passes every budget; the numbers versus task 72 are in the Log.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
