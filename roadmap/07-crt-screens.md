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
- [ ] No glowing rim is visible around the picture, front-on or at an angle, by day or night.
- [ ] Screenshots keep their proportions. Compare a known 16:9 image before and after.
- [ ] The CRT effect is noticeable up close and calm from the overview, with no shimmer or moiré at a distance. Check the overview at the phone size.

## Log
*(filled in while working)*
