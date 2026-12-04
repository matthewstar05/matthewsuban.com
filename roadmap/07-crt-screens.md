# 7 · Shared CRT screen look; arcade screen flush and unstretched

**Size:** S · **Bake:** no · **Depends on:** 1 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "game dev arcade machine lighting clips around the pngs (make it flush); you can see the corner of the arcade machine screen as a glowing thingg around the png … Take inspiration from the computer screen idea … it seems like the PNGs are stretched in the arcade machine screen, can we fix that?"

## Goal
The arcade screen looks like a real CRT built into the cabinet: no glowing rim around the picture, screenshots at their true proportions, and a gentle VHS/CRT feel. The same screen material is then reused for the workshop computer in task 22.

## Prompt
1. **Why it glows around the edges:** `src/world/Screens.ts` puts a 0.54 × 0.42 m picture on `Slot_arcade`. The baked cabinet has a glowing `M_Glow` box behind it (0.58 × 0.46, in `blender/lib/props.py` near the arcade, plus the frame strips in `nook_details.arcade_details`). The glow shows around the picture's edges.
2. **Make it flush without a re-bake:** measure the visible opening inside the black frame strips from the Blender numbers. Size the runtime plane to fill that opening exactly, with 1–2 mm tucked behind the strips. Check with a close-up QA shot from the `games` view and from an angle.
3. **Fix the stretching:** the opening is about 4:3, and the screenshots are wider. Add a "cover" crop in the shader, scaling UVs per texture from `image.width/height` once loaded. Keep the important centre and crop the sides. Never stretch.
4. **Shared CRT material:** create `src/world/CrtScreen.ts` (a `ShaderMaterial` factory) with:
   - scanlines (already there, lighter)
   - slight barrel curvature and vignette
   - a hint of RGB channel offset and phosphor glow
   - a slow rolling VHS band and subtle flicker
   - the existing crossfade between images
   - dimming by day and glowing at night (it stays the brightest thing in the cabinet)

   Reduced motion and the `low` tier turn off the rolling band and flicker. Use it for the arcade now.
5. Keep `userData.hotspot = 'games'` on the screen, so clicking it still opens Game dev.

## Out of scope
Changing the cabinet geometry (task 21). The workshop computer (task 22).

## Done when
- [x] No glowing rim is visible around the picture, front-on or at an angle, by day or night.
- [x] Screenshots keep their proportions. Compare a known 16:9 image before and after.
- [x] The CRT effect is noticeable up close and calm from the overview, with no shimmer or moiré at a distance. Check the overview at the phone size.

## Log
**2026-12-03 · ready for review**

### What you'll see
The arcade screen now sits flush in its cabinet like a little CRT:
- **No glowing rim.** The bright cyan line along the bottom (and the top and sides at an angle) is gone, by day and by night.
- **Screenshots aren't squeezed.** They fill the screen at their true proportions: the sun in the Voxism shot is round again, not a tall oval. The sides are cropped instead, so a sliver of the game's own HUD at the left and right edges is off-screen.
- **A gentle CRT look:**
  - slightly curved glass with darker rounded corners and a vignette
  - soft scanlines up close
  - a hint of colour fringing and phosphor glow
  - a slow VHS band rolling up the screen and a faint flicker
  - the same crossfade between screenshots as before

  From the Game dev view and the overview it's calm: the scanlines fade out before they'd shimmer.

![before and after](img/07-before-after.jpg)
*Top: before. Middle: after. Left to right: day front-on, night front-on, night at an angle. Bottom: a close-up of the top-left of the screen. The cyan rim and the squeezed sun are on the left, the CRT edge and the round sun on the right.*

### Why it glowed, and the fix
- The prompt guessed the glowing box behind the screen showed around a too-small picture. That was only a small part of it.
- I raycast the loaded cabinet in its screen frame. The picture's edges already tucked under the black frame strips. What glowed was the **strips' own inner bevels** (6–8 mm wide). They face the lit box behind the screen, so the lighting bake painted them bright cyan.
- Without a re-bake, the fix is to move the picture forward, level with the strips' front faces (9 mm out from the slot), and size it to the front-face opening (0.56 × 0.4475 m). It overlaps the strips by 1.5–3 mm, so no bevel shows from any angle and no edge floats in front.
- When the cabinet is reworked (task 21), the bake could drop that box's light onto the strips; then the picture could sit back in the frame.

### What changed
- **New `src/world/CrtScreen.ts`:** a CRT screen material, ready for the workshop computer in task 22.
  - **Crossfade:** between two pictures, with a "cover" crop per picture, worked out from the image size once it loads (`cover()`, `show()`).
  - **Curvature:** curved glass with an anti-aliased dark edge, plus a vignette.
  - **Scanlines:**
    - 120 lines across the screen, at 13% strength.
    - They fade out once a line gets finer than about 2 px on screen, which is what stops moiré at a distance.
  - **Colour fringing:** grows toward the edges.
  - **Phosphor glow:** a blurry mip level added back at 12%.
  - **Rolling VHS band:** with a slight sideways wobble.
  - **Flicker:** a faint flicker that changes 14 times a second. A 60 Hz flicker would strobe against the frame rate, so I avoided it.
  - **Day and night:** 0.95× brightness by day, 1.22× at night, still the brightest thing in the cabinet.
  - **Calm mode:** reduced motion, or the `low` tier (phones), turns off the rolling band and the flicker.
- **`src/world/Screens.ts`:**
  - **Screen:** the arcade uses the CRT, sized and placed as above, and keeps `userData.hotspot = 'games'`.
  - **Loading:** each screenshot loads first and fades in only once it's ready. Before, the fade could start toward a texture that hadn't loaded, which showed as black.
  - **Memory:** the outgoing texture is freed. The old loop leaked one GPU texture per cycle; in a test, the renderer's texture count went 27 → 32 in 20 s before and held at 28 after.
  - **The polaroids' material:** simplified to the one thing it was doing (dimming at night); they look the same.
- **`src/main.ts`:** passes calm mode (`reducedMotion` or the `low` tier) to the screens.

### Checks
- typecheck ✅ · build ✅
- `npm run qa` (`task7`): 57 shots, 0 console problems, every budget passes ✅
  - overview p95 6.0 ms, render 4.5 ms; 103 draw calls; JS 238.1 KB gzipped (+1.1 KB)
- Close-ups front-on and at about 30°, by day and night (above): no rim.
- Crop factor measured in the page: 0.734 = screen aspect 1.25 ÷ screenshot aspect 1.71. Nothing is stretched.
- Game dev view, desktop: calm and clear. Phone night overview: the arcade reads as a small, steady screen.
- I read the diff myself; no review agents.
