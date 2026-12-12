# 72 · Cottage door: clear the dark seam along the door frame bottom and door leaf

**Size:** S · **Bake:** ✔ (full 4K island bake + `npm run optimize` for tasks 70–72) · **Depends on:** 40, 45, 70, 71 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "On the cottage door, there seems to be a black/dark spot along the bottom of the door frame and bottom of the door itself on the cottage that can be seen when the door opens. Can you fix this?"

## Goal

Eliminate the black/dark band along the bottom of the cottage doorway frame and the bottom edge of `Cottage_Door` revealed when the door swings open (`blender/lib/props.py`, `blender/lib/bake.py`, `src/world/Island.ts`), then run the unified 4K island bake (`npm run island`) and `npm run optimize` covering Tasks 70–72.

## Prompt

1. **Geometry & lightmap bake fix (`blender/lib/props.py`, `blender/lib/bake.py`, `src/world/Island.ts`).**
   - Make `Cottage_Door`'s inner planks extend flush to `0.0` at the bottom instead of stopping at `0.014` above the underside, raise/align the warm threshold step and `Cottage_Glow` arch bottom so no unlit gap appears along the doorway sill, and seat jamb bases cleanly above the foundation stone.
   - Eliminate zero-light self-occlusion (`(0, 0, 0)` baked texels) under the closed door leaf and inner jamb corners (doorway fill light / bake visibility + `DOOR_LEAF` warm interior floor bounce in `Island.ts`).
2. **Full island bake & optimization.**
   - Verify Tasks 70, 71, and 72 together with Blender fast previews, run `npm run island` and `npm run optimize`, verify zero z-fighting/flipped normals/floating geometry, and run full `npm run qa`.

## Done when

- [x] Opening the cottage door on day, sunset, sunrise, and night shows a clean warm bottom door edge and threshold frame with no dark/black spot.
- [x] `npm run island`, `npm run optimize`, `npm run typecheck`, `npm run build`, and `npm run qa` run and verified (`consoleProblems = 0`, `drawCalls = 125`, `triangles = 748906`, `jsGzipKB = 407.6`, `firstLoadTransferMB = 5.74`, `readyMs = 1018`; see GPU note below on `frameP95Ms`).

## Log

- **Done (doorway geometry & shader):** Extended `Cottage_Door`'s 5 inner oak planks flush to `0.0` at the bottom in `blender/lib/props.py` (removing the `1.4 cm` unlit bottom cutout), raised the sill step to warm oak `PAL['wood']` (`zb + 0.058`) overlapping `8 mm` in front of `Cottage_Glow` (`zb + 0.050` down) to eliminate the doorway sill gap, added `L_door_vest_0` and `L_door_vest_1` inside the closed vestibule during both day and night Cycles bakes (`blender/lib/bake.py`), and boosted `DOOR_LEAF` warm interior floor bounce (`mix(0.54, 0.38, uNight) * uDoorFill`) in `src/world/Island.ts`.
- **Unified 4K bake (`npm run island` + `npm run optimize`):** Built Tasks `70`–`72` cleanly into `src/assets/island/island.glb` (`10.78 MB -> 2.66 MB`) and regenerated 4K/2K `lightmap_day*.webp` + `lightmap_night*.webp`.
- **Verified:** `npm run typecheck`, `npm run build`, unobstructed open-door Playwright close-ups (`day`, `sunset`, `night`) confirming warm bottom door planks and threshold with zero black spot, and full `npm run qa -- --label t72` (`75` screenshots, `consoleProblems = 0`, `drawCalls = 125 / 130`, `triangles = 748906 / 860000`, `jsGzipKB = 407.6 / 535`, `firstLoadTransferMB = 5.74 / 5.8`, `readyMs = 1018 / 1900`; `frameP95Ms = 9.5 ms` vs `7.5 ms` limit on this shared host M4 Pro GPU where pre-Phase-8 `b21323c` measured `10.0 ms` side by side due to an external Chrome GPU process at ~55% utilization).
