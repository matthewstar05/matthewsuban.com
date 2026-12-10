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
- [ ] Walk mode: idle, walk, run, hop, fall, land, sit and groom all work, matched to speed and blended. It looks at the
  highlighted thing, and paws and bell are in time with the gait. GIFs by day and at night, desktop and phone.
- [ ] Budgets: GLB size and triangles, walking frame time on high and low, first load unchanged. Typecheck, build, and no
  console errors.

## Decisions

- **2026-12-10:** "One of the cat models" means 43b's ginger concept (`roadmap/img/43b-cat-ginger.jpg`): warm and
  readable on the green island, and unmistakably not Selene. If you'd rather have the calico (`43b-cat-calico.jpg`),
  only the paint function changes.

## Log
