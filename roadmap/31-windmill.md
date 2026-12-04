# 31 · Windmill whirl on click with a fog trail

**Size:** M · **Bake:** no · **Depends on:** 1 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "windmill animation faster are more aesthetic with a trail upon clicking. I want the windmill mills to move very fast upon click, and with a cool vfx trail along the diameter of the rotation in like a gray fog that appears when you spin it fast"

## Goal
Clicking the windmill makes the sails whip around fast, then slowly wind down. While fast, a soft grey misty ring trails behind the sail tips, fading as they slow.

## Prompt
1. **Today:** a click sets `exp.island.spinBoost = 7` (`src/main.ts`), which decays with `pow(0.35, dt)` in `Island.update()`. The sails rotate around their local X axis (the `spin` extra).
2. **Spin feel:**
   - Model angular velocity with a quick spin-up (about 0.3 s ease-in) to roughly 6–8× normal speed and a long, satisfying spin-down (about 4–6 s).
   - Repeated clicks add speed up to a cap.
   - The windmill's click sound becomes a rising whoosh, and the sail creak follows speed.
3. **Fog trail:**
   - One disc mesh in the rotor plane, centred on the hub, with a polar-coordinates shader.
   - A soft, noisy grey band at the sail-tip radius, with angular trails behind each of the four sails whose length and opacity scale with angular speed.
   - Animated noise so it billows. Depth-tested, no depth write, additive or premultiplied blending tuned for day and night.
   - A few puffs shed from the tips at peak speed using the existing particle style (`src/world/Particles.ts`).
   - Invisible at normal speed.
4. **Quality:** `low` tier uses a simpler shader. Reduced motion means no boost and no trail; the click just plays the sound.

## Done when
- [ ] A clip or frame sequence shows spin-up, the misty ring at speed, and a graceful fade. Day and night both look good.
- [ ] No frame-time regression beyond budget while spinning.

## Log
*(filled in while working)*
