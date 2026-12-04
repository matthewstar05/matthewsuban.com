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
- [ ] Before/after renders, plus the in-browser `games` view by day and night.
- [ ] The screen is flush and correctly proportioned (re-check task 7's criteria).

## Log
*(filled in while working)*
