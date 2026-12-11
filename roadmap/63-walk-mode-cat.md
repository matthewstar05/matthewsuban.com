# 63 · Walk mode: you play as a ginger cat

**Size:** L · **Bake:** no · **Depends on:** 28, 62 · **Supersedes:** 43b · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "make the walk around character one of the cat models"

## Goal

In walk mode you are a cat: the **ginger** design from 43b's concepts, a marmalade tabby with a white muzzle, bib and
socks, green eyes, and a teal collar with a small brass bell. It's clearly not Selene. It's built with the same care as
Selene (smooth, painted and rigged, not blocky) and it moves like a cat:

- breathes and flicks its tail at rest
- walks with a proper four-legged gait, and bounds when you run
- crouches and springs on a hop, stretches its legs out when falling and lands with a little squash
- sits down and washes a paw if you leave it alone
- looks toward whatever you're about to interact with

## Prompt

1. **The model (`blender/build_walker.py`, new, `npm run walker` → `src/assets/walker/ginger.glb`).** Reuse Selene's
   pipeline (`build_selene.py`): import its helpers rather than copying them.
   - **Body:** metaballs for the body and head and for the legs and tail, plus ears; a voxel remesh, smoothing and
     decimation to LOD0 ≤ 5k triangles and LOD1 ≈ 2.5k.
   - **Proportions:** a standing cat, about 0.42 m to the shoulder at walk-mode scale, and a little larger than life so
     it reads from the follow camera. Chubbier cheeks and a slightly bigger head than Selene, for a friendlier
     third-person read.
   - **Paint (`markings()`):**
     - ginger base with darker mackerel stripes along the back, the tail's rings and the forehead "M"
     - white muzzle, chin, bib, belly and four socks
     - pink nose and ear insides
     - green eyes with highlights
     - the teal collar and brass bell as separate small parts in the same atlas
     - baked to one 768 px atlas, one material
   - **Rig:** Selene's feline armature, with more neck freedom, the four legs as two-bone IK-friendly chains and a
     6-bone tail. Weights refined at the shoulders and hips for the gait.
2. **The clips (30 fps; root motion off; the runtime moves the cat):**
   - `idle_loop` (4 s): breathing, a tail sway, an ear flick, a slow blink
   - `walk_loop`: a four-beat lateral-sequence walk, with the head steady, the shoulders and hips rolling, and the tail
     carried up with a gentle S
   - `run_loop`: a bounding gallop with spine flex
   - `hop`: crouch, spring, tuck
   - `fall_loop`: legs reaching down, tail as a rudder
   - `land`: a squash and recover
   - `sit` → `groom_loop`: sits down, then licks a paw and washes its face. It plays after 8 s of standing still and
     breaks out instantly on input.
   - Each loop's stride length is measured and written into the GLB's extras, so the runtime can match speed to stride.
3. **At runtime (`src/world/WalkCat.ts`, new, used by `WalkMode.ts`).**
   - **Loading:** `ginger.glb` loads when walk mode is first opened, after the spirit proxy shows, then crossfades in.
     The proxy stays as the fallback if loading fails.
   - **Locomotion blend:**
     - idle ↔ walk ↔ run by ground speed
     - each clip's `timeScale` = speed ÷ its stride length, so the paws don't slide
     - hop, fall and land driven by the physics phase
   - **Procedural touches on top:**
     - lean into turns (the spine bends a little toward the turn, the body rolls a few degrees)
     - head look-at toward the highlighted interactable from task 62, within ±50° yaw, eased
     - the tail swishes faster after a quick turn
   - **Paws:**
     - footsteps from the gait's contact phases, on the existing `audio.walk('step')`, softer and a little different
       for each paw
     - the bell jingles very softly when running, with a randomised pitch
   - **Lighting:** lit like Selene on the island (`G.uLightDir`, `uLightColor`, `uAmbient`, fog), plus a soft rim, so it
     sits in the island's light by day and at night. The existing shadow disc goes under it, sized to the body.
   - **Reduced motion:** clips play at a calmer amplitude, and no grooming fidget.
   - **Low tier:** LOD1.

## Polish

- **Silhouette:** from the follow camera, ears, tail and gait read clearly against grass, cliffs and sky, day and night.
- **Feet:** sit on the ground on slopes. Lift the pelvis to the lower foot's ground, and leave per-leg IK out of v1.
- **Transitions:** idle to walk, walk to run, run to hop and back, and sit to walk all blend within 0.2–0.3 s, with no
  pops.
- **Sizes:** the GLB ≤ 300 KB, and it adds no bytes to the first load (it's lazy).

## Done when

- [ ] Review renders of the cat (turnaround, close-up of the face, a contact sheet of every clip), approved as the ginger
  concept made smooth and lovable.
- [x] Walk mode: idle, walk, run, hop, fall, land, sit and groom all work, matched to speed and blended. It looks at the
  highlighted thing, and paws and bell are in time with the gait. GIFs by day and at night, desktop and phone.
- [x] Budgets: GLB size and triangles, walking frame time on high and low, first load unchanged. Typecheck, build, and no
  console errors.

## Decisions

- **2026-12-10:** "One of the cat models" means 43b's ginger concept (`roadmap/img/43b-cat-ginger.jpg`): warm and
  readable on the green island, and unmistakably not Selene. If you'd rather have the calico (`43b-cat-calico.jpg`),
  only the paint function changes.

## Log

### What shipped (2026-12-11, Claude; Codex's first cat replaced)

- **The cat** (`blender/build_walker.py`, `npm run walker` → `src/assets/walker/ginger.glb`), built on Selene's helpers
  (`import build_selene as S`). `build_selene.py` now only builds Selene when run itself, and its bake's cage and reach
  are parameters, because the cat is bigger. Her own output is unchanged.
  - Metaballs for the body, head, cheeks, legs and paws, the tail from Selene's tail mesh, ears, then a voxel remesh,
    smoothing and decimation: **LOD0 4,992 triangles, LOD1 2,592**. One 768 px atlas, one material, with the collar and
    bell in it.
  - Paint: ginger with a darker spine line, wavy mackerel stripes that thin toward the belly, tail rings and a white tip,
    three forehead stripes (the "M"), a white muzzle, chin, bib, belly and four socks, pink nose and ear insides, and
    green eyes with two highlights. The teal collar and brass bell are their own small parts.
  - Size: **0.35 m at the shoulder**, 0.58 m to the top of the head, 0.65 m to the tail tip. That's lower at the shoulder
    than the 0.42 m above, because the chibi head carries the height.
  - Rig: 28 bones (root, hips, spine, chest, neck, head, three bones a leg, a 6-bone tail, ears, eyes). Each leg is
    weighted only to its own bones, so the joints no longer tear, and the skull is rigid.
  - **Clips:**
    - `idle_loop`, 4 s: two breaths, a tail sway, a slow blink, a look to the side, and an ear flick.
    - `walk_loop`: a trot, posed by a two-bone leg solver.
    - `run_loop`: a gallop with spine flex.
    - `hop`: a crouch, push, tuck and reach.
    - `fall_loop`.
    - `land`: a squash.
    - `sit` (the tail wraps round her feet) and `groom_loop` (she licks her right paw, then washes her face with it).
  - **Strides:** measured and written into the GLB's extras: 0.667 m per trot loop, 1.10 m per gallop loop.
  - **`blender/trim_channels.mjs`:** drops the 479 of 672 animation channels that never leave the rest pose. Blender
    exports every bone's every channel, which made the file 363 KB. It's now **272 KB**.
- **At runtime** (`src/world/WalkCat.ts`, used by `WalkMode.ts`):
  - She loads when walk mode first opens, and grows in as the wisp shrinks away (0.45 s; instant with reduced motion).
    The wisp stays if she fails to load.
  - The trot and gallop are played by distance, not time: one loop per stride, so the paws stay planted at any speed.
    Idle, trot and gallop blend by speed.
  - Hop, fall and land follow the physics: the hop plays out, then the fall loop, then a landing if she was in the air
    for more than 0.3 s.
  - After 8 s standing still she sits, then washes now and again; any input breaks out at once.
  - She leans into turns, swishes her tail harder after a quick one, and turns her head (up to 50°) toward whatever is
    highlighted.
  - Each paw taps as it lands (the trot's diagonal pairs make one tap), each paw a little different and the front ones
    lighter. The bell jingles on every other bound of the gallop.
  - Lit by the island's sun or moon, ambient light and fog, with a soft rim and a warm lift at night so she isn't lost
    in the blue.
  - The shadow is an oval her length, turned with her.
  - She tilts with the slope she stands on (up to 17°), so front and back paws both meet it.
  - **Reduced motion:** no sitting, washing, leaning, swishing or looking about, and the idle only breathes.
  - **Low tier:** LOD1.
- **Fixes found on the way:**
  - The plaza's raised deck wasn't walkable, so you walked on the ground underneath it, hidden. Now it is
    (`Island.ts`), and the map's prompt shows there.
  - The ground's fast raycast (task 34, `src/core/FastPick.ts`) gave no surface normal, so walk mode read the whole
    island as flat. That meant **task 62's "steep slopes slide" never worked on the main ground**. It now reports the
    hit triangle's normal: the slide works, and so does the cat's tilt.
  - When the highlighted thing is behind or beside the camera, its prompt used to pin itself to the top-left corner,
    under the name. Now it hangs over the cat's head, which turns toward the thing.
  - Holding a pose (the end of the sit), three.js stops rewriting a bone whose clip value hasn't changed. Resetting the
    head each frame would have left it at rest, so the head turn and tail swish are now taken off again before the
    mixer runs.

### Checked (Claude, Blender and Chrome)

- **Blender QA** (`qa_check.py --profile game`): both LODs pass, with no non-manifold or open edges, no unweighted
  vertices and at most 4 influences. The ear-cap n-gons flagged in Codex's checkpoint are gone. Two warnings accepted:
  - 5.5% UV overlap, because both eyes share one painted eye.
  - The paws sit 2 mm into the ground, for contact.
- **Renders:** [turnaround](img/63-cat-turnaround.jpg), [face](img/63-cat-face.jpg), [every clip](img/63-cat-clips-sheet.jpg),
  and [in game, day and night](img/63-cat-in-game.jpg).
- **In game:**
  - Recordings: by day and at night on desktop and phone (`qa/63/moves-*.gif`). Stills: day, night, phone, a slope.
  - Trot at 3.1 m/s and gallop at 5.5 m/s switch by speed. The hop goes to the fall and lands in 0.53 s, and back to
    idle.
  - Sit after 8 s; the wash 1.5 s later. A key mid-wash is back to trotting within 0.13 s.
  - The head held its sit pose exactly.
  - Steps over 1.2 s: 10 at the trot and 23 at the gallop, from all four paws, with two bell jingles.
  - Reduced motion plus low tier: LOD1 (2,592 triangles), breathing only, no sit, lean or look over 9.5 s.
  - No console errors or warnings.
- **Walking:** 120 Hz on high and low (frame p95 9.2 ms, vsync-bound); her update costs at most 0.1 ms; one draw call.
- **Task 62's checks, re-run:**
  - The 12-waypoint route reaches all 12, at the same two stuck points as before this task. The camera's pumping
    count is unchanged at 13.
  - The cat's drawn height now jerks up to 4 cm, only at the plaza's edges, a real 16 cm step eased over about six
    frames (1.5 cm elsewhere).
  - `scripts/walk-door.mjs`: 20/20.
- **Budgets** (`npm run qa`):
  - Overview p95 5.8 ms, 125 draw calls, 753k triangles, JS 402 KB gzip.
  - First load 5.6 MB in 27 files, unchanged: the cat isn't in it.
  - Ready in 1.2 s. Typecheck and build pass.

### Still open (for you)

- **Approve the renders** (the first box), or say what to change: face, stripes, size, the calico instead.
- **The trot, not a four-beat walk.** Walking is 3.1 m/s, which is a trot for a cat this size. A four-beat walk would
  need a shorter stride at that speed, and its paws scuttled. The trot cycles about 4.6 times a second.
- **Footsteps:** about 9 taps a second at the trot and 19 at the gallop, very soft. Say if that's too busy, and I'll make
  it one tap a stride.
- **Slopes:** she tilts as a whole rather than lifting the pelvis to the lower paw. There's no per-leg IK, as planned.

### Codex's checkpoint

- **2026-12-11, localhost:** The ginger cat uses a 161 KB GLB with 4,888 triangles, four articulated legs and a tail. The alternating gait was observed in the live scene. Blender QA flagged two planar ear-cap n-gons. The full clip set, contact-timing captures and device budgets remain open.
