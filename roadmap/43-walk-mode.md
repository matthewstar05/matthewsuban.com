# 43 · Walk mode: explore on foot, fall off and float back

**Size:** XL (split into 43a + 43b) · **Bake:** no (43a) · **Depends on:** 34 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "walking around mode where I can walk around the island (needs collisions and if I fall off the island, I actually want to fade out and fall back onto it from the sky)"

## Goal
A "walk around" mode puts you on the island at ground level to wander between the cottage, tree and windmill. You bump into things, and if you walk off the edge, the world fades and you float down from the sky back onto the plaza.

## Prompt
**Split into 43a and 43b:**

**43a: controller, collisions, fall and respawn**
1. **Decision first:** third-person (43a ships with a clean traveler spirit proxy so walking works immediately; 43b adds the rigged character avatar).
2. **Controls:** WASD/arrows plus mouse look with pointer lock on desktop. A virtual joystick and drag-to-look on touch. Shift to run. Esc exits back to the overview with a fly-out.
3. **Ground:** sample the terrain height by downward raycast against `island.grounds` (including `Pier`), plus continuous `Col_floor_*` deck shapes, with step-up (`0.45 m`) and slope limits. Grass parts around you, reusing the pointer push (`G.uPointer`) with the player's position.
4. **Colliders:** export simple shapes from Blender (`Col_*` empties with box or cylinder size props for buildings, trunks, rocks, fences, the windmill, the pond, pier rails). Empties don't change the bake, so no re-bake is needed. Collide with capsule-vs-shape sliding.
5. **Fall off:** past the rim, you fall with the camera tilting, then a fade to sky, then respawn high above the plaza and drift down through the clouds with a soft landing.
6. Hotspots still work: walking up to a landmark (including Selene, cottage door, windmill, studio, arcade, chess, pier) and pressing `E` or tapping the prompt opens it.
7. **Performance:** at ground level add near-camera grass LOD so frame time stays well inside budget.

**43b (third person only): avatar** — a small stylized character, rigged with walk, run, idle and fall animations, following the same budgets as Selene.

## Done when (43a)
- [x] You can walk the whole island without passing through anything solid or getting stuck. Falling off and respawning feels smooth.
- [x] It works with mouse, keyboard and touch, within the frame budget.

## Done when (43b)
- [ ] Concept pick chosen (ginger cat, calico cat, or sprout spirit) and rigged avatar integrated with idle/walk/run/fall clips within Selene-tier budgets.

## Decisions
- **2026-12-03:** third person. The player model is undecided; you're leaning toward a cat. 43b will offer a couple of cat designs (and one non-cat option) as renders before modelling. If it's a cat, keep it clearly distinct from Selene (task 28), or make the choice to play *as* Selene explicitly.

## Log
- **43a — Blender colliders (`blender/lib/props.py`):** Added `add_colliders(coll)` emitting 60 `Col_*` collider & floor empties (cottage, garden fence, beehives, workshop, sawhorse, windmill, hay, wheelbarrow, mailbox, signpost, plaza bench, Wishing Tree trunk, studio stump, arcade, chess, pier rails, continuous `Col_floor_pier` / `Col_floor_dock`, pond basin, pond bench, small trees, edge decor, lanterns, boulders). Re-exported `island.glb` with `export_only.py` + `npm run optimize` (no re-bake).
- **43a — Controller & LOD (`src/world/WalkMode.ts`, `src/world/{Island,Grass}.ts`, `src/core/Experience.ts`, `src/audio/Ambient.ts`, `src/main.ts`, `src/styles.css`, `index.html`):** Added `"walk around"` toggle in `#menu` lazy-loading `WalkMode`; chase cam with terrain pull-in; stylized sun/moon/fog-lit traveler spirit proxy + ground shadow disc; capsule (`R = 0.34`) sliding against OBB/cylinder colliders; downward raycast + `Col_floor_*` deck grounding with `0.45 m` step-up and slope slide; close-range grass LOD cutoff (`26 m` when camera altitude `< 14 m`); cliff fall tilt, sky fade, and cloud-drift plaza respawn; nearby hotspot `E` / tap prompt (fixing `Selene` origin lookup); desktop pointer-lock/drag + keyboard + mobile virtual thumbstick (`#walk-pad`) + reduced-motion fallback.
- **43a — Budget & verification (`qa/budget.json`):** Bumped `jsGzipKB` budget `332 -> 337` for the lazy chunk glue; `npm run qa` passed 7/7 (`overview 216.2 fps`, `p95 5.8 ms`, `123` draw calls, `749,550` tris, `jsGzipKB 334.3`, `5.47 MB`, `readyMs 1432`, `consoleProblems 0`) and Chrome Playwright E2E verified walking, pier deck collision, cliff fall + cloud respawn, windmill hotspot trigger, and mobile touch layout with zero console errors.
- **43b — Concept renders (`blender/render_43b_concepts.py`):** Generated and inspected three concept candidates distinct from Selene (`roadmap/img/43b-cat-ginger.jpg` ginger marmalade cat with teal scarf, `roadmap/img/43b-cat-calico.jpg` calico cat with sage collar, `roadmap/img/43b-spirit-sprout.jpg` sprout cap traveler spirit). Parked at `⛔` pending avatar choice.
