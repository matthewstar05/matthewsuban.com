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

- [x] Before and after crops of every window and the room (desktop 1440×900, phone 390×844) show round flakes.
- [x] No change in frame time beyond noise (numbers in the Log).
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Antigravity

**What changed and why**
- **Root cause:** Contrary to the prompt's initial guess about plane UVs, `skyGlass()` and `backdrop()` in `src/cottage/Scenery.ts` both share `outside(d)` → `snow(vec3 d, float t)`. Line 44 projected snow in `vec2(atan(d.x, d.z) * scale, d.y * scale * 0.6)`. The hardcoded `0.6` factor stretched every shader snowflake vertically by `1 / 0.6 = 1.67×` even at the horizon, and omitting `asin(d.y)` / `cos(elevation)` added another `1 / cos²(elevation)` stretch when looking up or down (`~2×+` overhead and beneath the cutaway floor).
- **`src/cottage/Scenery.ts`:** Switched `snow()` to equal-angle spherical coordinates (`az = atan(d.x, d.z)` guarded near the poles, `elev = asin(clamp(d.y, -1.0, 1.0))`, equal `scale` on both axes) and scaled `delta.x` by `cosElev = max(length(d.xz), 0.12)` so every flake stays circular at any viewing angle, window proportion, or viewport. Clamped radius gently near zenith/nadir (`min(size, 0.45 * cosElev)`) and scaled `offset.x` so large swayed flakes never clip against cell edges. Left `rain()`, `drops()`, `LAYERS` low-quality path, `uCalm` reduced motion, and window/backdrop `outside()` parity untouched.
- **`src/cottage/Snow.ts`:** Replaced the clipped hexagon SDF (`max(p.y, p.x * 0.866 + p.y * 0.5)`, which clipped horizontally at the sprite edge when crisp) with `length(gl_PointCoord - 0.5) * 2.0` so near and far 3D point flakes are smoothly round while preserving task 67's cutaway exclusion (`columnOut * sightOut`), softness, warm window tint, and `uPixels` (`innerHeight * dpr`) sizing.

**Measured flake aspect ratio (height ÷ width in pure-sky crops, desktop 1440×900)**
- `seat` window: median `1.70 → 1.00` (mean `1.64 → 1.02`, n=16/18)
- `desk` window: median `1.75 → 1.00` (mean `1.69 → 1.00`, n=14/15)
- `studio` window: median `1.67 → 1.00` (mean `1.68 → 1.03`, n=16/14)
- `sink` window: median `1.75 → 1.00` (mean `1.76 → 1.02`, n=20/18)
- `apothecary` arched window: median `1.67 → 1.00` (mean `1.67 → 0.96`, n=13/10)
- high-angle sky (~40° up): median `2.00 → 1.00` (mean `1.96 → 0.98`, n=111/103)

**Performance (uncapped headless Chrome, Apple GPU, night + snow)**
- Desktop `1440×900` @2× (whole cottage): before `p50 3.1 ms / p95 3.8 ms / avg 2.49 ms`, `87` draw calls, `150,579` tris, `2,953` points → after `p50 3.1 ms / p95 3.9 ms / avg 2.48 ms`, `87` draw calls, `150,579` tris, `2,953` points.
- Phone `390×844` @3× (`low` tier, living room): before `p50 1.7 ms / p95 3.5 ms / avg 1.77 ms`, `69` draw calls, `103,177` tris, `1,098` points → after `p50 1.2 ms / p95 3.4 ms / avg 1.77 ms`, `69` draw calls, `103,177` tris, `1,098` points.

**How it was checked**
- `npm run typecheck` and `npm run build` pass (built in `298 ms`).
- Captured and inspected before/after screenshots of all 5 windows (`seat`, `desk`, `studio`, `sink`, `apothecary`), whole cottage, living room, studio, apothecary, high-elevation sky, day snow, night rain (streaks and running drops stay elongated), and phone low-tier views (`0` console errors or warnings).
- Verified `reducedMotion: 'reduce'` on `/cottage/?time=night` with snow (`0` console errors or warnings).
- Verified `Scenery.ts` / `Snow.ts` are only imported by `/cottage/` (no island bundle impact).

**Screenshots**
- [Desktop windows before/after (all 5 panes, 1:1 crops)](img/82-windows-desktop-before-after.jpg)
- [Phone windows before/after (all 5 panes, 1:1 crops)](img/82-windows-phone-before-after.jpg)
- [Rooms and high-angle sky before/after](img/82-room-and-sky-before-after.jpg)
- [Day snow, night rain streaks check, and phone whole cottage](img/82-day-rain-phone-check.jpg)

**Still open:** None.
