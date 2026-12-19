# 83 · Entering the cottage: the door always opens, and the screen never freezes

**Size:** M · **Bake:** – · **Depends on:** 40, 45, 61, 62 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "interacting with the door still sometimes skips the door opening animation, can you ensure that it always plays?"
>
> "enter the cottage -> freezes screen sometimes? can you debug this?"

## Goal

Every way into the cottage shows the door swinging open from start to finish. The trip from the island into the room never looks frozen.

## Where to start

- **The island side.** `src/main.ts`: `enterCottage()`, `doorBusy`, and the `exp.tweening` gate at `main.ts:571` ("The door is already visible near the end of a camera flight and can take over from it").
  - The Logs of tasks 40, 45, 61 and 62.
  - Recent commits `9d54c24` (keep the door animation visible under reduced motion) and `c4be237` (keep cottage entry animated).
  - `scripts/cottage-door.mjs` and `scripts/walk-door.mjs` drive the door.
- **The cottage side.** `cottage/index.html` (the `#veil` loader), `src/cottage/entry.ts`, the load sequence in `src/cottage/main.ts`, and `src/core/stage.ts`.
  - What loads on arrival: `room.glb`, the light maps, shaders, Auth and Firestore for the fireside chat, and the YouTube player.

## Prompt

1. **Reproduce both, with numbers.** Write a stress script that enters the cottage through every path:
   - clicking the door from the overview and from About;
   - the menu's "cottage" item, and the map;
   - walk mode;
   - mid camera flight;
   - a double click, and fast repeated clicks.

   Run each with and without reduced motion, on a cold and a warm cache, with CPU throttled ×4 and ×6, and on a slow network, on desktop and with phone emulation, 20 or more runs per case. Record frames (a screencast or timed screenshots), the time the door was visible, and the longest main-thread task. Write down which paths skip the swing, and when the screen stalls.
2. **The door always opens.**
   - Navigation waits until the door's open frame has actually been shown: wait for a presented frame, not just a timer.
   - A click during a camera flight finishes the flight, then opens the door.
   - Repeat clicks can't start a second entry or cut the first one short.
   - Reduced motion keeps the short, clearly visible version from `9d54c24`.
3. **No freeze.**
   - Find the cause with performance traces: long tasks, shader compilation on the first frame, decoding large light maps on the main thread, parsing `room.glb`, starting Firebase or YouTube, or a lost WebGL context.
   - Fixes to consider:
     - `renderer.compileAsync()` before the first frame;
     - `createImageBitmap` decoding;
     - staggering the setup;
     - keeping the veil animating in pure CSS while the main thread is busy;
     - starting the cottage's downloads (`<link rel=prefetch>` or `modulepreload`) while the door is opening.
   - Measure before and after: the longest task, the time to the room's first frame, and how long the veil stays up.
4. **Keep the script** (`scripts/test-cottage-entry.mjs`) so it can be rerun after future cottage changes.

## Out of scope

- Redesigning the veil or the door, and cottage features unrelated to arrival.

## Done when

- [ ] 50 of 50 scripted entries across the paths above show the full door swing (frames in the Log).
- [ ] No visible stall during entry: the veil or the room animates throughout. The longest task stays under a budget you set and record, measured with ×4 CPU throttling. Before and after numbers are in the Log.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors on either page.

## Log
