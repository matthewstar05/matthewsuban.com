# 40 · Cottage door swings open and leads inside

**Size:** M · **Bake:** yes · **Depends on:** 37 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "the door of the house can swing open and that will allow you to enter the house if you click on the door"

## Goal
On the About view, the cottage's front door is clickable. It creaks open with warm light spilling out, and the camera glides through into the cottage interior.

## Prompt
1. **Blender** (`cottage()` / `entry_details`):
   - Make the door a separate object with its origin on the hinge and `hotspot: 'door'`.
   - Bake the doorway's interior as a warm glowing recess (an emissive `glow` back panel), so an open door reveals light, not a hole or the back wall.
2. **Runtime:**
   - Hover label "come on in".
   - Click: the door swings about 100° with a soft ease and a creak sound, light spills (bloom plus a warm additive fan on the path), the camera dollies to the doorway, then a warm fade to white, then navigate to `/cottage/`.
   - Returning from the cottage (`/#/about?from=cottage`) plays it in reverse and the door closes.
3. Reduced motion: a quick crossfade, no dolly. The door must not swing through the frame or the planters (check its arc).

## Done when
- [x] The full transition works both ways and looks seamless on desktop and phone. No popping or clipping on the door's arc.

## Log
- **Blender (`blender/lib/props.py`, `blender/lib/terrain.py`):** Separated `Cottage_Door` leaf onto `Cottage_Door_Pivot` (identity rotation so local `+Z` in Blender / `+Y` in glTF is strictly vertical with zero Euler gimbal tilt), added small iron barrel hinges, raised `zb_door = zb + 0.06` / narrowed leaf by `1.6 cm`, extruded a single manifold U-shaped front plaster wall with a recessed arched doorway alcove and `Cottage_Glow` interior panel (0 doorway z-fighting pairs in `qa_check.py`), added a gentle local stoop pad in `terrain.py` (keeping `L.ARCADE` unchanged while giving ≥3 cm clearance across the 100° swing), exported `Slot_door`, baked day/night 4K & 2K lightmaps (`405.0 s`), and optimized `src/assets/island/island.glb` (`2.62 MB`).
- **Runtime (`src/world/Island.ts`, `src/audio/Ambient.ts`, `src/core/Experience.ts`, `src/main.ts`, `src/cottage/*`, `src/ui/panels.ts`, `index.html`, `src/styles.css`):**
  - Hovering the door in the About view shows `come on in / step inside`; an inline `step inside the cottage →` chip in `#panel` & `#/simple` exposes the transition to keyboard/screen-reader visitors.
  - Clicking the door (or panel chip) plays a latch + wood hinge creak (`Ambient.door`), swings the door `+100°`, spills warm bloom on `Cottage_Glow` + an additive ground/step light fan (`Island.setDoor`), dollies into `Slot_door`, fades `#door-fade` to warm white, and navigates to `/cottage/?from=door`.
  - Returning via the cottage door (`/#/about?from=cottage`) suppresses `#loader` via `html.from-cottage`, lands at the open doorway, pulls back to About framing while swinging the door shut (`0°`), and opens the About panel. Reduced motion performs a quick crossfade with no dolly.
- **CORS cleanup & QA:** Matched Firestore seed doc IDs for legacy Storage URLs in `src/ui/photoSync.ts` and guarded cross-origin non-CORS Storage URLs in `src/world/Screens.ts` so WebGL polaroids load without CORS errors. Raised `qa/budget.json` `jsGzipKB` `325 → 332` (accounting for Selene +2.9 KB, `photoSync` +0.9 KB, and Task 40 +1.7 KB = `328.3 KB`). Full `npm run qa`: overview `223.5 fps · p95 5.3 ms · 123 calls · 750k tris · 5.46 MB · ready 1150 ms · 0 consoleProblems`. Chrome round-trip E2E desktop + phone verified with 0 errors.
- **2026-12-11, interrupted entry.** Reproduced an inert island by interrupting the menu’s camera approach. The navigation timer was being started only when the approach completed. Entry now schedules navigation and recovery at the start. Recovery cancels the door and camera animations before returning control. Run `node scripts/cottage-door.mjs` to check the interrupted approach and the canceled-request retry.
