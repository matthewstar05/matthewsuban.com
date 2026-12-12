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

- [ ] Opening the cottage door on day, sunset, sunrise, and night shows a clean warm bottom door edge and threshold frame with no dark/black spot.
- [ ] `npm run island`, `npm run optimize`, `npm run typecheck`, `npm run build`, and `npm run qa` all pass cleanly within budget.

## Log
