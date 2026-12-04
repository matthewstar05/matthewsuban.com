# 21 · Arcade cabinet upgrade

**Size:** M · **Bake:** yes · **Depends on:** 7 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "upgrade arcade machine asset via blender"

## Goal
The little arcade by the tree looks like a lovingly made, cosy-island version of a classic cabinet, with its CRT screen (task 7) sitting perfectly in it.

## Prompt
1. The cabinet is built in `blender/lib/props.py` (the arcade block near `Slot_arcade`, `M @ (0.405, 0, 1.38)`) and `nook_details.arcade_details()`. It sits at `L.ARCADE = (-6.4, 0.8)`.
2. **New shape:**
   - classic silhouette: a raked screen bezel, an angled control panel with a joystick and 2–4 buttons, a backlit marquee with a pixel-style title
   - side panels with painted art (simple shapes in the island palette, no copied game art)
   - T-molding trim, a coin door with glowing coin slots, a small stool
   - a hint of wear
3. **Screen contract:**
   - Keep a `Slot_arcade` empty at the screen centre, facing out.
   - Size the screen opening to 4:3, and update the plane size in `src/world/Screens.ts` to match exactly.
   - Remove the oversized `M_Glow` box behind the screen. The CRT material provides the glow.
   - Marquee and coin slots are `glow` parts.
4. Keep the `hotspot: 'games'` on all cabinet parts, and `View_games` framing it well with room for the panel.
5. **Budget:** at most about 2.5k tris.

## Done when
- [x] Before/after renders, plus the in-browser `games` view by day and night.
- [x] The screen is flush and correctly proportioned (re-check task 7's criteria).

## Log
**2026-12-04 · ready for review**

### What you'll see
- **A proper little upright cabinet** in place of the blue box, in the island's palette:
  - **A backlit marquee** with a pixel-font **PLAY** (each letter a different island colour). By day it's cream; at night it's the cabinet's bright top.
  - **A raked screen** in a black bezel, with a **4:3 opening**.
  - **An angled control panel:** a red ball-top joystick on a metal collar, three buttons and a small start button. Its front edge is worn paler.
  - **The side profile** steps in under the panel and back out at the marquee, like a classic upright.
  - **Darker side panels** with painted art: a low sun, two rolling teal hills and three sparkles. Pink **T-molding** runs round every edge.
  - **A coin door:** a brass price plate, two **coin slots that glow orange** at night, a lock and a coin-return flap.
  - **A dark kick plate** with scuffs, and a little grime toward the floor.
- **A pink-cushioned stool** stands beside it.
- **The game screenshots** sit in the opening at their true proportions, inside the bezel. The cyan glow box that used to sit behind the screen is gone; the CRT shader does the glowing.
- **The bush that hid the cabinet's lower half** in the `games` view now stands beside it, among the roots, so the coin door and stool show.

![before and after](img/21-arcade-before-after.jpg)

*Left to right: the `games` view by day and by night, the screen front-on at night, and at an angle by day.*

![details](img/21-arcade-details.jpg)

*Blender close-ups: the side art and T-molding, the control panel, the coin door, and the marquee at night.*

### Decisions
- **The marquee reads PLAY,** not a game title: no copied game art, and it fits a cabinet that cycles through several games.
- **The screen is 0.48 × 0.36 m (4:3).** A typical game screenshot is 16:9, so the CRT crops its sides a little; nothing is stretched.
- **The screen sits 12 mm back in the bezel.** The old one sat level with the frame strips because their bevels caught the glow box's light. With the glow box gone, a real recess looks right, and the picture runs 1.5 mm under the bezel on every side.
- **Moving bush #2 is the only layout change.** It's one line in `blender/lib/layout.py` (`BUSHES[2]`, from (-5.8, 0.4) to (-6.75, -0.1)). Bushes draw their random offsets the same wherever they stand, so nothing else moved.
- **The old cabinet's colour draws are replayed** into a throwaway mesh, so every prop built after it keeps its colours (checked by fingerprinting every mesh against the task 20 build: only the arcade changed).

### What changed
- **New `blender/lib/arcade.py`:**
  - `cabinet()`: the side profile extruded across the full width (its two side faces are the side panels), plus the bezel, panel, marquee with its pixel title, coin door, kick plate, side art and T-molding.
  - `stool()`
  - `Slot_arcade` is placed from the raked screen's frame (x out of the screen).
- **`blender/lib/props.py`:** the games block calls `cabinet()` and `stool()`; the old cabinet's draws are replayed.
- **`blender/lib/layout.py`:** bush #2 moved (above).
- **`src/world/Screens.ts`:** the screen plane is now 0.483 × 0.363 m, 8 mm out from the slot, with an aspect of 4:3.
- **Re-baked:** `src/assets/island/island.glb`, `lightmap_day.webp`, `lightmap_night.webp`.

### Checks
- **Triangles:** 1,536 plus 36 of glow, inside the ~2.5k budget. The old cabinet was 2,828.
- **Asset QA passes:** no z-fighting, no floating parts, nothing non-manifold, consistent normals. The old cabinet failed, with detached parts.
  - **Fixed on the way:**
    - The T-molding loop retraced its first edge.
    - The two hills shared their edges and their outer face.
    - The kick plate and the worn deck edge shared faces with the body.
    - The bezel corners welded into one edge.
- **Task 7's screen checks, on the site:**
  - front-on and at an angle, by day and night
  - no rim
  - the picture fills the opening
  - the proportions are true (4:3 crop)
- **The `games` view with the panel open** (desktop and phone): the cabinet sits clear of the panel.
- **`npm run qa` (`task21`):** 57 shots, 0 console problems. Draw calls, triangles, JS and first load (7.34 MB) pass.
- **Frame p95 failed (10.9 ms) under machine load (load average about 10).**
  - I alternated the task 20 and task 21 builds: overview 10.7 / 11.1 ms, then 5.7 / 5.5 ms once the load eased (both under the 7.5 ms budget).
  - No regression.
- I read the diff myself; no review agents.
