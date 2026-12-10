# 57 · Cottage sky: windows that match the night outside, a deeper indigo, and snow that looks like snow

**Size:** M · **Bake:** no · **Depends on:** 51 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "For some reason, when I look outside of the windows of the house, the window view is brighter than
> seeing the cottage outside of the main view, make sure it's around the same, and make dark mode a darker indigo if
> you can" · "Make the falling snow particles more realistic, I'm talking variations in the size of the particles,
> falling snow that varies in terms of the sway left and right, etc."

## Goal

A window shows the same sky as the backdrop around the cottage: the same colour and brightness, the same stars, the
same weather. It reads as a hole in the wall, not a lit poster. At night that sky is a deeper indigo than today's
navy. The snow becomes a real particle snowfall:

- flakes of many sizes, mostly small with the odd large one
- each flake falling at its own pace and swaying on its own rhythm and amplitude
- a shared, slowly gusting wind
- depth: near flakes big and soft, far ones small and crisp, behind and in front of the house

## Prompt

1. **One sky (`src/cottage/Scenery.ts`).**
   - Move the backdrop's colour into one GLSL function `outside(vec3 dir)`: gradient, overcast, stars, the day and
     night dimming. Both `backdrop()` and `skyGlass()` call it.
   - The glass's own touches stay on top, small: raindrops on the pane, and the faint warm reflection of the room at
     night (kept under about 4% of the sky's luminance).
   - Remove the glass's separate gradient, clouds and stars, and its `×1.0 / ×0.85` brightness. Those made the windows
     brighter.
   - Measure it: sample the sky's average luminance through the study-desk window and in the backdrop just outside the
     same wall, by day and at night, before and after. The ratio after should be 0.9–1.1. Put the numbers in the log.
2. **A deeper indigo at night.**
   - Retune the backdrop's night multiplier from the navy `vec3(0.1, 0.115, 0.155)` to a deeper indigo, around
     `#0d0b26`–`#15113a` at the zenith with a slightly lighter violet-indigo near the horizon.
   - Stars and the overcast blend stay readable against it.
   - The page background and `theme-color` (`cottage/index.html`, the veil) follow the new night colour, and the day
     colour stays as is.
   - Show two or three variants side by side before choosing, as task 4 did.
3. **Real snow (`src/cottage/Snow.ts`, new).**
   - **The particles:** one `Points` system, about 2,400 flakes on high, 1,200 on medium and 500 on low, in a box
     around the house that stretches from well behind it to in front of the camera.
   - **Size:** each flake's size is drawn from a skewed distribution: about 80% small (1–2.5 px at the house's
     distance), 18% medium, 2% large (soft 6–10 px flakes close to the camera).
   - **Fall:** speed comes from size and a per-flake random, 0.35–1.1 m/s, so big flakes drift slower than you'd expect.
   - **Sway:** per-flake amplitude (2–25 cm), frequency (0.2–0.9 Hz) and phase, on two axes, plus a slow tumble that
     makes larger flakes flicker in brightness.
   - **Wind:** a shared field of two slow sines and a bit of noise that gusts every 8–20 s, pushing all flakes sideways
     together, more in the open air than near the house.
   - **Depth:**
     - near flakes are bigger and softer (blurred disc) and fade as they near the near plane
     - far flakes are crisp and dimmer
     - each flake is shaded as a soft hexagonal-ish disc, not a square
     - they take the scene's light: bluish-white at night, warm near the lit windows and the open front
   - **The house:** no flake falls through the roofed part of the L. Flakes inside the footprint below the roof line
     fade out before they enter, so you never see snow falling inside a room.
   - **Recycling:** flakes recycle at the bottom of the box with new random parameters.
   - The whole motion runs in the vertex shader on `uTime`, with no per-frame CPU updates.
   - **Weather:** snow fades in and out with `weather.uSnow`, as today. Reduced motion makes it slower and lighter,
     never stopped.
   - **The far snow in the backdrop and windows:** keep the shader snow for the far distance, but reworked to match:
     per-flake size from the cell hash (a few big, most small), per-flake sway amplitude and frequency, the same wind
     offset, and fewer, finer layers. That way the windows and the backdrop agree with the 3D snow.
4. **Rain** keeps its look but uses the same `outside()` sky, so a rainy window matches the backdrop too.

## Polish

- **No popping:** flakes are born and die with a fade, including at the box's edges.
- **Overdraw:** check frame time with snow at full on the high tier with 2× pixels and on a phone. Additive blending
  is off (snow is soft alpha) and depth write is off. A big flake's fragment cost is bounded by capping its on-screen
  size.
- **Hazy night:** the snowy night looks a touch hazier near the horizon, as falling snow does, without washing out the
  indigo.

## Out of scope

- Snow on the island. It has none today, and this task doesn't add it.
- Settled snow on the roof or sills (would need a bake). Parking lot.

## Done when

- [ ] Window vs backdrop luminance within ±10% by day and at night, with the numbers logged. Side-by-side captures.
- [ ] The night backdrop is a deeper indigo (variants shown, one chosen), with the page and theme colours matching.
- [ ] A short screen recording (GIF) of the snow: varied sizes, individual sway, gusts, depth, nothing falling indoors.
  Reduced-motion and low-tier captures.
- [ ] Frame time and draw calls before and after on the whole house. Typecheck, build, and no console errors.

## Log
