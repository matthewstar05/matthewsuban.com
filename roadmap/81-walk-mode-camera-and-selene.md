# 81 · Walk mode: the camera stays back, and Selene no longer locks the screen

**Size:** M · **Bake:** – · **Depends on:** 43a, 62, 63 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "In the 3d walk mode, the cat third-person camera wayy too zoomed in most of the time, I don't know what's causing it"
>
> "If you are in 3d walk mode and -> interact with selene = soft lock, where the screen gets stuck and you can't exit."

## Goal

In walk mode, the third-person camera sits at the distance you chose and only moves in when something really hides the cat. Interacting with Selene, or anything else, never traps you: you keep control, and Esc or "exit walk" always works.

## Where to start

- **The camera.** `src/world/WalkMode.ts:433-498`, `updateCamera()` and `clearCameraArm()`.
  - The arm starts at `camDist`: 4.9 m, and the wheel sets 3.0–7.6 m.
  - Two things shorten it:
    - a ray from the head along the camera direction against `island.walkSurfaces` (down to 1.2 m);
    - `clearCameraArm()`, which tests every non-floor collider's box from several `CAMERA_OFFSETS` (down to 0.75 m).
  - Once it is pulled in, `cameraHold` keeps it there for 0.6 s, and it eases back out at only 2.5 m/s.
  - Suspects to measure, not guess:
    - collider boxes far bigger than the thing they stand for (the tree, bushes, fences, lamp posts), caught by the side offsets;
    - the surface ray hitting the ground behind the cat at low pitch;
    - the head-height-versus-`topY` test;
    - the hold re-arming every frame.
  - `addDebugOverlay()` already draws the colliders.
- **Interacting.** `src/main.ts:771-781`: `onInteract(id)` calls `activateHotspot(id)`, and `activateHotspot('selene')` (`main.ts:599`) calls `selene.poke()` (`src/world/Selene.ts:118`). In walk mode itself, see `WalkMode.ts:204` (pointer-lock exit) and `WalkMode.ts:672, 753` (the `onInteract` calls).
- Walk mode is admin-only beta. Tasks 62 and 63 tested it with a dev override; reuse theirs. `scripts/walk-door.mjs` drives the walker.

## Prompt

1. **Diagnose the camera first.**
   - Add a debug readout behind `?walkdebug`: the chosen distance, the result of each limiter, and which collider won.
   - Walk a fixed route: around the tree, the cottage front, the pond and pier, the windmill, and open meadow.
   - Record how often the arm is under 70% of `camDist`, and why. Put the numbers in the Log.
2. **Fix it.**
   - In open ground, the camera stays at the chosen distance. It pulls in only when something truly blocks the line of sight to the cat. It recovers smoothly once that's clear: hysteresis so it doesn't pump, a shorter hold, a quicker return.
   - Options to weigh, then record which you chose and why:
     - camera-specific proxies tighter than the walking colliders;
     - ignoring or fading thin things you can see past (posts, lamp posts, branches) instead of zooming in;
     - a smaller probe radius;
     - skipping colliders entirely below the sight line;
     - using the ground ray only when the camera really dips into terrain.
   - It must still never enter solid geometry (cottage walls, cliffs, the trunk) or look up through the island from below.
3. **Selene's soft lock.**
   - Reproduce it: walk to Selene and interact.
   - Find out why input or exit stops working. Possible causes: a camera flight or label flow from `poke()`, `exp.tweening` stuck on, pointer-lock state, an overlay capturing input, `syncWalk()` leaving controls disabled, or the touch `flash`.
   - Fix it so Selene wakes and purrs while you keep walking.
   - Then try every hotspot the walker can reach: door, windmill, instruments, polaroids, chess, fishing, arcade, mailbox, workshop, journal, studio, map. Record each result. Fix the ones that share the cause; anything else goes to the parking lot.
4. **A regression test.** Add `scripts/test-walk-mode.mjs` (Playwright, with the admin override). It covers the route's camera-distance numbers, interacting with Selene then exiting with Esc and with the button, and interact-then-exit for every hotspot.

## Out of scope

- Opening walk mode to everyone (it stays admin-only beta), new walker animations, new colliders for unrelated props.

## Done when

- [ ] On the open-meadow part of the route, the median camera distance is at least 90% of the chosen distance (before and after numbers in the Log). Next to walls, the camera never clips.
- [ ] Interacting with Selene in walk mode never locks anything. Esc and "exit walk" always work, and every hotspot passes the same check.
- [ ] `scripts/test-walk-mode.mjs` passes. `npm run typecheck` and `npm run build` pass. Screenshots of the walk camera at three spots, before and after, are in the Log. No console errors.

## Log
