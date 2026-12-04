# 37 · Cottage interior: the cozy room

**Size:** L · **Bake:** yes (its own) · **Depends on:** 34 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "enter the house enters a new 3js house interior website that is like a virtual cottage clone with lofi music, interactables inside the house and a cozy vibe (fireplace, warm lights) …" (music and weather are task 38, chat is task 39, the door is task 40)

## Goal
Stepping inside the cottage opens a warm, cosy room: a crackling fireplace, soft lamps, a window to the sky, and things you can click that tell little stories about you.

## Prompt
1. **A separate Vite page** at `/cottage/`, with its own entry in `src/cottage/`. Share the renderer, post-processing, quality tiers and audio by **extracting** the reusable bits of `src/core/` (renderer setup, composer, quality, loader UI). Keep the island's behaviour identical: run the island QA after the refactor.
2. **The room**, built by script like the island (`blender/build_cottage.py`, reusing `lib/util.py` `Builder` and `PAL`):
   - A timber-framed interior that matches the cottage's exterior shape and window positions.
   - A stone fireplace with a mantle, a reading chair and blanket, a rug, a bookshelf, a desk with a laptop (the chat terminal, task 39).
   - A record player (music, task 38), plants, string lights, a window seat with a cushion, a cat bed.
3. **Lighting:**
   - Baked lightmaps (one warm interior state is enough).
   - Animated fire: a flame shader plus a flickering light term that modulates the baked fire glow, embers and particles.
   - Lamps as `glow` parts, and light bloom.
4. **Camera:** a fixed cosy viewpoint with a gentle look-around (orbit limits like the island close-ups), plus click-to-focus on interactables.
5. **Interactables:** hotspots with hover labels; each opens a small card or does a thing:
   - Bookshelf: favourite books.
   - Fireplace: poke for sparks and a louder crackle.
   - Window: weather, task 38.
   - Record player: music, task 38.
   - Laptop: chat, task 39.
   - Door: "back to the island" (`/#/about`).

   Content in `src/cottage/content.ts`.
6. **Budget:** first load under about 4 MB, 60 fps on the `medium` tier.

## Done when
- [ ] `/cottage/` loads the room by day or night. The fire is alive and every interactable responds. Back to the island works.
- [ ] The island is unchanged after the core refactor: QA comparison shows identical views and performance.

## Log
*(filled in while working)*
