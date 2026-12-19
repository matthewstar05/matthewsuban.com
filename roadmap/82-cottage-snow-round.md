# 82 · Cottage snow: round flakes indoors, never stretched

**Size:** S · **Bake:** – · **Depends on:** 38, 57, 67 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "(Some of) the snow particles indoors are vertically stretched, can you fix this?"

## Goal

Every snowflake you can see from inside the cottage, past the windows and in the room, is soft and round at any window size and screen size.

## Where to start

- `src/cottage/Snow.ts`: point snow. `gl_PointSize` is set at line 84, and points are square, so a point can't stretch by itself. Check its fragment shader for streak or motion shaping, and how the pixel-ratio and aspect uniforms are fed.
- `src/cottage/Scenery.ts`, `skyGlass()` (around lines 90–130). The sky *inside the window glass* draws "rain or snow falls past" in the plane's UV space. In a tall window, or one whose UVs aren't square, those flakes stretch vertically. "Some of" makes this the prime suspect.
- Task 67 moved the room snow outdoors; keep that boundary.

## Prompt

1. **Find which snow is stretched.** Take screenshots at night with snow on, desktop and phone: each window close up, and the whole room. Crop the flakes and say which system draws them.
2. **Fix the aspect.**
   - For window-glass snow, scale the snow coordinates by each window's real width and height (an aspect uniform per window or per material, or world-space coordinates on the glass), so flakes are round in every window.
   - For point snow, fix any pixel-ratio or aspect mismatch the same way.
   - Keep the soft edges, the parallax and the low-quality path.
3. **Check the rest of the weather.** Rain drops on the glass should stay elongated: that's intended. Snow should look the same through every window.

## Out of scope

- Snow settling on sills (parking lot), changes to the weather toggle.

## Done when

- [ ] Before and after crops of every window and the room (desktop 1440×900, phone 390×844) show round flakes.
- [ ] No change in frame time beyond noise (numbers in the Log).
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
