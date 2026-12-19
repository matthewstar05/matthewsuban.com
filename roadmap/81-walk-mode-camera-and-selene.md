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

- [x] On the open-meadow part of the route, the median camera distance is at least 90% of the chosen distance (before and after numbers in the Log). Next to walls, the camera never clips.
- [x] Interacting with Selene in walk mode never locks anything. Esc and "exit walk" always work, and every hotspot passes the same check.
- [x] `scripts/test-walk-mode.mjs` passes. `npm run typecheck` and `npm run build` pass. Screenshots of the walk camera at three spots, before and after, are in the Log. No console errors.

## Log

- **2026-12-19 · Antigravity.** Done on the `island` branch (walk mode stays admin-only beta).
  ![Meadow camera before and after](img/81-meadow-before-after.jpg)
  ![Tree camera before and after](img/81-tree-before-after.jpg)
  ![Pier and pond camera before and after](img/81-pier-pond-before-after.jpg)
  ![Waking Selene while still walking](img/81-selene-walking.jpg)
  ![Wishing Tree camera, desktop day](img/81-tree-day.jpg)
  ![Wishing Tree camera, phone night](img/81-phone-night-tree.jpg)
  - **Root causes found.**
    - **Camera too zoomed in (`src/world/WalkMode.ts`).** `clearCameraArm()` tested every non-floor collider as a square box (inflating cylinders by +41% at the corners) using wide `±0.23 m` offsets and a `0.30 m` margin, including thin poles (`lantern_*`, `signpost`), low props you look over (`studio`, `plaza_bench`, `pier_rail_*`, `wheelbarrow`), and flat/see-through colliders (`pond`, `garden`). Any minor dip re-armed `cameraHold = 0.6 s` every frame, and recovery crept out at only `2.5 m/s`. Across the fixed route, `walkSurfaces` rays never triggered (all pull-ins came from `clearCameraArm()`).
    - **Selene soft lock (`src/world/WalkMode.ts`, `src/main.ts`).** `WalkMode` unconditionally called `this.exit(false)` before `onInteract(id)` on both `KeyE` and the action button. `exit(false)` set `walk.active = false`, hid `#walk-ui`, removed `body.walking`, and never re-enabled `exp.controls.enabled`. For hotspots that stay on the island without calling `flyTo()` or navigating (`selene`, `windmill`, `guitar`, `viola`), the visitor was stranded with no walk mode, no exit button, no Escape handling, and disabled orbit controls.
  - **Before vs after camera route (`camDist = 4.90 m`, `under70` = `< 3.43 m`).**
    - `open_meadow` (96 samples): before median `4.90 m (100%)`, min `0.75 m`, **27/96 (28.1%) under 70%** (`signpost` 7, `lantern_1` 5, `lantern_2` 4, `lantern_3` 4, `plaza_bench` 2, `lantern_4` 1, `lantern_6` 1, `workshop` 1, `garden` 1, `cottage` 1) → after median `4.90 m (100%)`, min `1.85 m`, **3/96 (3.1%) under 70%** (`cottage` 2, `workshop` 1).
    - `tree` (24 samples): before median `4.90 m (100%)`, min `0.75 m`, **8/24 (33.3%) under 70%** (`wishing_tree` 4, `studio` 2, `arcade` 2) → after median `4.90 m (100%)`, min `1.46 m`, **4/24 (16.7%) under 70%** (`wishing_tree` 4 only).
    - `cottage` (60 samples): before median `4.71 m (96.1%)`, min `0.75 m`, **29/60 (48.3%) under 70%** (`cottage` 12, `lantern_2` 5, `lantern_6` 4, `arcade` 3, `plaza_bench` 2, `lantern_4` 1, `studio` 1, `signpost` 1) → after median `4.90 m (100%)`, min `0.75 m`, **15/60 (25.0%) under 70%** (`cottage` 12, `arcade` 3 only).
    - `pond_pier` (52 samples): before median `4.90 m (100%)`, min `0.75 m`, **21/52 (40.4%) under 70%** (`pier_rail_0` 7, `pier_rail_1` 7, `ed_l_0` 2, `ed_lr_0` 2, `garden` 2, `pond` 1) → after median `4.90 m (100%)`, min `4.90 m`, **0/52 (0%) under 70%**.
    - `windmill` (24 samples): before median **`2.53 m (51.6%)`**, min `0.75 m`, **14/24 (58.3%) under 70%** (`windmill` 4, `tree_3` 4, `hay` 2, `wheelbarrow` 2, `tree_5` 2) → after median **`4.90 m (100%)`**, min `0.75 m`, **7/24 (29.2%) under 70%** (`windmill` 4, `hay` 3 only).
    - Wall & recovery: standing 1.1 m from the cottage door facing away, `wallClip = false` (`arm = 0.85 m`); `0` underground camera samples across the route and at minimum pitch `0.14`; recovering from `1.2 m` to `4.9 m` completes in `1.0 s`.
  - **What changed.**
    - **`src/world/WalkMode.ts`, `src/styles.css`:** Added `cameraDebug()` and the dev-only `?walkdebug` HUD readout (`.walk-debug`: chosen distance, arm, target, hold timer, surface limiter + mesh, collider limiter + name, winner). Added `blocksCamera()` to ignore thin poles, low see-over props, water, and fences (`pond`, `garden`, `signpost`, `mailbox`, `plaza_bench`, `sawhorse`, `wheelbarrow`, `studio`, `chess`, `lantern_*`, `pier_rail_*`, `tree_*`, `ed_l_*`, `ed_lr_*`, `ed_b_*`, `ed_t_*`, `ed_tr_*`, `ed_r2_*`) while keeping solid buildings, trunks, boulders, hay, hives, and the arcade cabinet. Replaced cylinder-as-box checks with exact `intersectVerticalCylinder()`. Tightened probe offsets `±0.23 m → ±0.12 m` horizontal / `±0.10 m` vertical and margin `0.30 m → 0.25 m`. Added hold hysteresis (only re-arm when pulling in by `> 0.08 m`), shortened `CAMERA_HOLD_S` `0.6 → 0.22 s`, and raised `CAMERA_RECOVER_MPS` `2.5 → 5.5 m/s`. Removed unconditional `this.exit(false)` from `KeyE` (also ignoring `e.repeat`) and the action button click handler, and re-enabled `exp.controls.enabled` on `exit(false)` whenever `!exp.tweening`.
    - **`src/main.ts`:** `onInteract(id)` keeps walk mode active for `STAY_IN_WALK` (`selene`, `windmill`, `guitar`, `viola`) so Selene wakes and purrs while you keep walking, and calls `stopWalk(false)` before `enterCottage()` / `activateHotspot()` for everything that opens a view or navigates away.
    - **`scripts/test-walk-mode.mjs`:** New Playwright regression test (dev server with `?skip&forumAdmin&walkdebug`) covering the `?walkdebug` readout, all five route segments, cottage wall clipping, low-pitch ground clearance, 1 s recovery, Selene interact → stay walking → exit with `Escape` and with `"exit walk"`, and interact-then-exit for every hotspot.
  - **Decisions.**
    - Kept exact `walkSurfaces` ray checks (they reported zero false hits across the route and at `pitch = 0.14`, while protecting against steep uphill terrain behind the cat).
    - Chose collider filtering + exact cylinder ray intersection + tighter probe offsets over shrinking solid walls, so the camera stays safely outside cottage/workshop walls, the windmill, the wishing tree trunk, boulders, hay, hives, and the arcade cabinet.
    - Kept thin lamp posts unblocked rather than zooming in (see meadow before/after: at that single static angle `lantern_1` crosses the view briefly, whereas moving slightly clears it cleanly instead of snapping to 1.87 m for ~2 s).
    - Deferred two unrelated Selene badge details noticed in `81-selene-walking.jpg` to the parking lot: `targetPosition('selene')` reads `(0, 0, 0)` so the prompt falls back above the ginger cat, and the badge still says `"shh, she's sleeping"` while she is awake.
  - **Hotspot sweep (`scripts/test-walk-mode.mjs`).**
    - **Pass (in-place, stays walking, `Esc` exits):** `selene`, `guitar`, `viola`.
    - **Pass (view/panel, exits walk, `Esc` returns to overview with controls enabled):** `chess` (`#/chess`), `fishing` (`#/fishing`), `games` (`#/creative/games`), `contact` (`#/contact`), `projects` (`#/projects`), `studio` (`#/creative/studio`), `map` (`#/map`).
    - **Pass (page navigation, intercepted cleanly in isolated contexts):** `writing` (`/diary/`), `door` (`/cottage/?from=door`).
    - **Unreachable from ground (`dy > 2.4 m`):** `windmill` (`y=7.48`, also in `STAY_IN_WALK` as a safeguard), `photo:0` (`y=7.62`), `photography` (`y=7.74`), `about` (`y=2.89`, superseded by `door`), `video` (`y=8.09`), `creative` (`y=7.09`).
  - **Checks.**
    - `npm run typecheck` and `npm run build` passed.
    - `node scripts/test-walk-mode.mjs --shots qa/81` passed (zero console errors).
    - `node scripts/walk-door.mjs` passed 20/20 (desktop E, desktop touch, phone touch).
    - `npm run qa -- --label task81 --no-build --views overview,simple` + `--perf-only` rerun: 9 shots, `0` console problems, `overview` `214.8 fps` / `5.8 ms` p95 / `126` calls / `754k` tris, `photography` `4.9 ms` p95, `fishing` `5.1 ms` p95, `readyMs` `1203 ms`, `jsGzipKB` `419.6 KB` (`+0.7 KB` vs task 80's `418.9 KB`, in the lazy `WalkMode` chunk). Pre-existing `firstLoadTransferMB` `8.48 MB` (same 3.4 MB opening MP3 noted in task 80; `t80b` was `8.43 MB`).
    - Inspected desktop and phone, day and night screenshots across all three spots plus `after-selene-walking.jpg` and the three before/after composites.
    - Skipped a separate review agent because typecheck, build, `test-walk-mode.mjs`, `walk-door.mjs`, and QA all passed; read the full diff once.
  - **Still open:** Pre-existing `firstLoadTransferMB` includes the opening MP3 (see parking lot). Selene's walk-mode badge falls back above the ginger cat because `hotspot.center` is `(0, 0, 0)`, and its label stays `"shh, she's sleeping"` while she wakes (added to parking lot).

