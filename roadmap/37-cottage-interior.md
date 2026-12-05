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
   - Leave room for [task 26](26-easter-eggs.md) to add a fragrance cabinet inside a closet and a compact weightlifting setup elsewhere in the room, with walkways and the door swing clear.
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
**2026-12-05 · ready for review** (built by Claude; checked, adjusted and finished by Kiro after Claude hit its usage limit)

### What you'll see
- **A new page at `/cottage/`: the cottage's room, cut open like a dollhouse.**
  - You look in through the open gable end. It's the cottage's real shape: the pitched ceiling with its rafters and tie beam, the round window and the arched door on the front wall, and a window in each of the other walls.
  - In the room: a stone fireplace in the back corner (mantle, candles, a clock), a mustard armchair with a knitted throw and a side table (lamp, mug, books), a ring rug, a tall bookshelf, a window seat with cushions under hanging ivy, a desk with the laptop, a desk lamp and sticky notes, a record player on a sideboard with a crate of records, plants, string lights along the beams, and a cat asleep in its bed by the fire.
- **The fire is alive.** Three flame sheets that turn to face you, embers drifting up, a glowing bed of coals, and the fire's light flickering across the whole room with the flames.
- **Day or night.** It follows the island's time (and `?time=`). By day, sky light through the windows and a sunbeam on the floor. At night, moonlight and every lamp, with the room glowing against a deep blue backdrop. The ☾/☀ button switches it.
- **Things to click.** Hover shows a label; a click flies the camera to the thing and opens a small card beside it (a bottom sheet on phones). The picture slides over so the thing stays in view.
  - **Fire:** sparks fly, a loud crackle and a whoomph. "Poke it again" does it once more.
  - **Reading chair:** a short note.
  - **Bookshelf:** your favourite books. The four in `src/cottage/content.ts` are stand-ins, so on the live site it reads "The shelf's still being sorted" until you add yours.
  - **Window:** the sky outside, with a button to wait for nightfall or let the morning in. Weather is task 38.
  - **Record player:** drops the needle on soft generated chords with a little melody and vinyl hiss, and the record spins. Proper lofi is task 38.
  - **Laptop:** a small terminal card with your links. The chat comes in task 39.
  - **Cat:** purrs, and hearts float up.
  - **Door, or "← back to the island":** back to the island's About view.
- **Sound** is generated like the island's: the fire crackling in time with its flicker over a low rumble, the poke, the purr, the record, and small UI clicks. It follows the island's mute and volume settings, and the ♪ button mutes it.
- **Getting there:** for now only by URL. The island's cottage door leads here in task 40.

![By day and by night](img/37-cottage-room.jpg)

![Close-ups at night: the fire, the reading chair, the bookshelf, the window, the record player, the laptop](img/37-cottage-things.jpg)

![A phone at night, the bookshelf card as a bottom sheet on a phone, and the medium tier by day](img/37-cottage-phone.jpg)

### Decisions
- **Its own page, sharing the island's renderer.** The renderer setup, the post-processing chain and its warm grade, the pixel budget and the off-thread picture loading moved out of `src/core/Experience.ts` into `src/core/stage.ts`, unchanged, and both pages use them. The quality tiers, day/night palette and settings are shared too. Vite now builds two pages, `index.html` and `cottage/index.html`.
- **Three bakes in one atlas: day, night, and the fire's light alone.** The page shows `mix(day, night) + fire × flicker`, so the flames light the room without a real-time light. Each bake is 2048² at 384 samples, about 65 s on the GPU (`npm run cottage` takes about 3.5 minutes in all).
- **The open wall is only there while baking**, so the light inside is a closed room's light. It's never exported.
- **Keyboard and screen readers:** every clickable thing is also a button in a list ("Things in the room"). The list is hidden until you Tab into it, then shows as a row of labelled pills with a focus ring. Escape closes a card and returns to the whole room.
- **Low tier:** 1024² light maps, no MSAA, a lower pixel budget and fewer dust motes. **Reduced motion:** the camera cuts instead of flying, the flicker is gentle, and there are fewer embers.
- **Room for task 26.** The prompt gained this line on December 5, after the room was built. So:
  - The desk chair is tucked in, so the door's inward swing (it hinges at the back jamb) is clear. Checked against the geometry: nothing is inside the door's sweep.
  - Two empties mark floor kept free: `Reserve_closet` (0.6 × 0.7 m, 2.2 m tall, the front corner by the round window) and `Reserve_lifting` (1.5 × 0.9 m on the open floor in front of the rug). The lifting area is empty now. The tall potted plant stands in the closet corner and moves when the closet is built.
- **Two close-ups re-framed while checking.** The reading chair's view was from the seat, which put the hearth across the whole screen, overexposed. It now shows the chair, its lamp and throw, the cat and the fire together. The laptop's view now looks over the desk chair's back instead of through it.

### Checked
- `npm run typecheck` and `npm run build` pass. Built and checked on its own from `ba3cee0`, without the other uncommitted work in the tree.
- **Every interactable**, by script at night: fire, chair, books, window, records, laptop, cat and door each respond. The hover label reads "the record player" over the turntable. Tab reaches the back link, the two HUD buttons and all eight things, each with a 3 px focus ring. Enter on "the bookshelf" opens its card, Escape closes it, and "← back to the island" lands on `/#/about`. 0 console errors or warnings in any of it.
- **Budget** (uncapped Chrome on the M4 Pro, 1440×900 at 2×):

  | Tier | Ready | Frame median | p95 | Downloaded |
  |---|---|---|---|---|
  | high, night | 0.5 s | 2.7 ms | 4.4 ms | 2.75 MB |
  | medium, night | 0.5 s | 2.6 ms | 4.1 ms | 2.75 MB |
  | medium, day | 1.1 s | 2.7 ms | 4.1 ms | 2.75 MB |
  | low, night | 1.1 s | 2.3 ms | 3.5 ms | 1.98 MB |

  Medium runs at about 385 fps uncapped, well above 60. The download is under the ~4 MB budget: `room.glb` 0.41 MB and light maps of 0.53, 0.49 and 0.39 MB (0.25, 0.22 and 0.17 MB on low), plus 11 KB gzip of the page's own JS. The rest is three.js, shared with the island and already cached when you come from there. The model is 24 meshes, 20,374 triangles.
- **The island is unchanged.** QA before (`ba3cee0`) and after, all 69 shots: the same views. The only pixel differences are the things that move on their own (petals, fireflies, grass and leaf sway, clouds), 6.5% of pixels on average, as between any two runs. Performance, two alternating runs each:
  - Overview p95 8.3 / 8.5 ms before, 8.3 / 8.1 ms after. 115 draw calls and 744k triangles on both.
  - First load 5.2 MB on both. It's now 10 files instead of 9 (the shared code is its own file). Ready in 1.26–1.27 s before, 1.29–1.30 s after.
  - The island's JS is 259.0 → 260.3 KB gzip.

### Still open
- Your favourite books for the shelf (title, author, a line each) in `src/cottage/content.ts`.
- `npm run qa`'s JS figure counts every page in `dist/`, so it now includes the cottage's 11 KB (279.4 KB of a 285 KB budget) though the island doesn't load it. Parked for the next QA change.
