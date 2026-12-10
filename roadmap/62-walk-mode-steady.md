# 62 · Walk mode: a steady camera, smooth collisions, a reliable door, and the next thing to open, highlighted

**Size:** L · **Bake:** no (collider empties re-exported if needed) · **Depends on:** 43a · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "fix a lot of the bugs of the walking mode, right now when walking around in third person, the camera
> rubber bands extremely often and the collision boxes for the island are not smooth" · "When in the third person walk
> mode, make it so the nearest interactable ("press E" to interact or whatever), highlights itself so I know what I'm
> about to interact with before I press the interact button." · "Debug step inside freezing / not entering sometimes;
> I reproduced the bug by entering walk mode and walking to the door to enter"

## Goal

Walking feels like a small, well-made game:

- **The camera** follows smoothly at a steady distance and only pulls in when something really is in the way, without
  snapping back and forth.
- **Collisions:** you glide along walls, fences and rocks instead of sticking, jittering or stair-stepping, and walking
  downhill stays on the ground.
- **What E will open** glows and shows a little "E" badge before you press anything.
- **Walking up to the cottage door and pressing E** always goes inside.

## Prompt

1. **The rubber banding: root cause (found while planning).**
   - `Experience`'s loop calls `controls.update()` every frame, before the walk system runs. OrbitControls clamps even
     when disabled, and walk mode starts with the overview's limits still set (`minDistance 14`, polar 0.32–1.45).
   - So every frame the orbit controls pull the camera out to at least 14 m from the walker, then the walk camera lerps
     20% back toward 4.9 m. The two fight constantly.
   - **Fix:** while `walkActive`, skip `controls.update()`, and call `openLimits()` on enter. On exit, the fly-out
     restores the limits as usual.
2. **A proper follow camera (`src/world/WalkMode.ts`).**
   - **Keep the camera as yaw, pitch and arm length around a pivot.** Don't lerp the position in world space, which cuts
     through the arc when you turn.
   - **The pivot (head height):** follows the walker in x and z exactly. In y it's a critically damped spring (~0.12 s),
     so steps and bumps don't jolt the view.
   - **Yaw:** mouse/drag input applies directly. With no input, after 1.5 s of moving forward the camera eases toward
     the walker's back (soft auto-follow, ~0.6 rad/s), and never fights the player's own look.
   - **Arm length:**
     - Cast 5 rays (centre plus four offsets at 0.25 m) from the pivot toward the wanted camera position, against the
       solid island meshes (`exp.solids`, not just the ground) and the colliders' boxes.
     - Take the nearest hit minus 0.3 m.
     - Pull in quickly (~12/s, eased) but push back out slowly (~2.5 m/s, after a 0.25 s hold), so a blade of grass or
       a fence post passing behind doesn't pump the camera.
   - **Ground clearance:** if the camera's spot is less than 0.6 m above the ground under it, raise the pitch first,
     then shorten the arm. Hills behind you lift the camera instead of shoving it into your back.
   - **Fall and drift** keep their tilt and roll, eased.
3. **Smooth collisions.**
   - **Sub-steps:** split each frame's move into steps of at most 0.12 m, so the capsule can't tunnel into a box.
   - **Colliders:** for each collider, find the contact normal (rounded-box or cylinder, `pushOutObb` already rounds
     corners) and remove the velocity's component into the normal, so you slide along it rather than stopping.
     - Resolve against the deepest contact first, two or three passes.
     - Corners of two colliders don't jitter. Check the fence's corners and the bench.
   - **Terrain slopes:**
     - Replace the "try X, then try Z" fallback with sliding along the slope's contour. Take the ground normal's
       horizontal part, remove the move's component into the uphill direction, and keep the rest.
     - Walking diagonally into a cliff edge glides along it.
   - **Going downhill:** when grounded and the ground is within 0.45 m below, snap to it (step-down) instead of going
     airborne. Steps and slopes down no longer bounce.
   - **Visual smoothing:** the visible body follows the physics position with a short y-spring, so step-ups (up to
     0.45 m) rise smoothly rather than popping.
   - **A collider audit (`?walkdebug`):** draw every `Col_*` box, cylinder and floor in wireframe, the walk surfaces
     tinted, and the capsule. Walk the whole island (rim, pier, pond, fences, bench, tree, workshop, cottage, windmill,
     arcade, chess) and fix colliders that are too big, missing or misplaced:
     - in `blender/lib/props.py` (`add_colliders`)
     - re-exported with `blender/export_only.py` (empties don't change the bake)
     - list each change in the log
4. **The door: find out why "step inside" freezes or doesn't go in.**
   - **Reproduce first, automated (`scripts/walk-door.mjs`, Playwright):** enter walk mode, warp near the cottage, walk
     to the door from three angles, press E, and expect navigation to `/cottage/?from=door` within 2.5 s. Run it 20
     times. Also with pointer lock (a mouse click before), by tapping the on-screen act button, and on a phone
     viewport. Log every failure with the console, the frames (brightness, for a white or NaN frame) and the state
     (`walk.state()`, `doorBusy`, `exp.tweening`).
   - **Suspects to check:**
     - (a) the nearest hotspot is `about`, the cottage building, rather than `door`, so E flies to the About view
       instead of entering ("not entering")
     - (b) the walk camera, near the door, starts inside or touching the doorway's light-spill mesh, so a degenerate
       view vector gives NaN in its shader, which the bloom spreads over the frame ("freezing", the same family as task
       45's bug)
     - (c) `exit(false)` leaves the orbit controls with walk-era limits, or leaves `exp.controls.enabled` false, and
       `enterCottage`'s glide or the 8 s recovery then fails to restore anything
     - (d) a second E press, or key repeat, lands during the flight
     - (e) pointer lock exiting during the keydown
   - Fix the actual causes found. Whatever the cause, entering from walk mode goes through one path: exit walk, then the
     same door flight as a click, with a guard against double entry.
   - The script stays in the repo as a regression check.
5. **Highlight the next thing to open.**
   - **Choosing it:**
     - score each hotspot by distance, plus a penalty for being behind the walker and the camera's forward direction
       (dot product), minus a bonus for small parts (`door`, `writing`, the instruments) over whole buildings
     - must be within 2.75 m and in line of sight (one ray from the walker's chest)
     - **Hysteresis:** switch only when a new candidate scores 0.4 m better, so two things side by side don't flicker
   - **Showing it:**
     - the chosen hotspot gets the hover glow (`island.setHover(nearId)`)
     - a small world-anchored badge floats above it: the "E" keycap and the label's title, using the hover label's
       style. On touch the badge is the tap target, replacing the bottom bar's act button.
     - The badge eases in and out in 150 ms and tracks the object every frame.
   - **Announce:** a polite live region reads "Press E: step inside" when the target changes, throttled to one
     announcement per second.

## Polish

- **Pointer lock:** the cursor hides while you look around. A small "click to look · Esc to release" hint shows once.
- **Feel:**
  - speeds stay as they are (walk 3.1, run 5.5)
  - acceleration and deceleration ramps (~0.15 s), so starts and stops aren't instant
  - turning the body is a smooth slerp
- **Frame time:** the extra rays (5 for the camera, 1 for the highlight, a few for the ground) stay well under 0.3 ms on
  a phone. Measure walking frame time on high and low.

## Out of scope

- The cat avatar (task 63). This task keeps the spirit proxy, so camera and collision fixes can be judged on their own.

## Done when

- [ ] A 30 s recording walking the whole island: no camera pumping, smooth slides along fences, rocks and the cottage
  walls, smooth steps up and down, a steady camera over hills.
- [ ] The `?walkdebug` collider audit done, with every collider fix listed.
- [ ] `scripts/walk-door.mjs`: 20/20 entries from walk mode across the variants. The cause of the freeze or no-entry
  written up in the log.
- [ ] The nearest interactable glows and shows the E badge, without flicker between neighbours, on desktop and touch.
- [ ] Walking frame time on high and low. Typecheck, build, QA budgets, and no console errors.

## Log
