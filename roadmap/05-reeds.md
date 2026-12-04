# 5 · Reeds react less to the cursor

**Size:** XS · **Bake:** no · **Depends on:** – · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "reeds less affected by mouse movements than the grass"

## Goal
Reeds and cattails around the pond only lean a little when the cursor passes, the way stiff stalks would, while the grass keeps its soft push.

## Prompt
1. `src/world/Flora.ts` builds flowers, reeds and lily pads through `makeInstanced(base, list, day, night, sway, water)`. They share one shader with the pointer push (`uPointer`, `uPointerStrength`).
2. Add a per-instance-set `push` parameter (a uniform such as `uPush`). Reeds get roughly 0.25–0.35, flowers stay at 1.0. Also lower the reeds' maximum bend, so they tilt rather than fold.
3. Optionally add a slight delay or spring: reeds return a bit slower and wobble once. Only do it if it's cheap in the existing shader.

## Done when
- [ ] Moving the cursor across the pond edge clearly bends grass more than reeds. Record a short clip or before/after frames.
- [ ] Wind sway on the reeds is unchanged.

## Log
*(filled in while working)*
