# 43 · Walk mode: explore on foot, fall off and float back

**Size:** XL (split before starting) · **Bake:** no · **Depends on:** 34 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "walking around mode where I can walk around the island (needs collisions and if I fall off the island, I actually want to fade out and fall back onto it from the sky)"

## Goal
A "walk around" mode puts you on the island at ground level to wander between the cottage, tree and windmill. You bump into things, and if you walk off the edge, the world fades and you float down from the sky back onto the plaza.

## Prompt
**Split this into 43a and 43b before starting**, and add them to the board.

**43a: controller, collisions, fall and respawn**
1. **Decision first:** first-person (no character model, simplest) or third-person (needs a small avatar, which becomes 43b).
2. **Controls:** WASD/arrows plus mouse look with pointer lock on desktop. A virtual joystick and drag-to-look on touch. Shift to run. Esc exits back to the overview with a fly-out.
3. **Ground:** sample the terrain height analytically or by downward raycast against `island.grounds`, with step-up and slope limits. Grass parts around you, reusing the pointer push with the player's position.
4. **Colliders:** export simple shapes from Blender (`Col_*` empties with box or cylinder size props for buildings, trunks, rocks, fences, the windmill, the pond edge). Empties don't change the bake, so no re-bake is needed. Collide with capsule-vs-shape sliding.
5. **Fall off:** past the rim, you fall with the camera tilting, then a fade to white or sky, then respawn high above the plaza and drift down through the clouds with a soft landing.
6. Hotspots still work: walking up to the cottage and pressing E or clicking opens About.
7. **Performance:** at ground level the grass and foliage near the camera are much denser on screen. Measure and add near-camera LOD.

**43b (third person only): avatar** — a small stylized character, rigged with walk, run, idle and fall animations, following the same budgets as Selene.

## Done when (43a)
- [ ] You can walk the whole island without passing through anything solid or getting stuck. Falling off and respawning feels smooth.
- [ ] It works with mouse, keyboard and touch, within the frame budget.

## Decisions
- **2026-12-03:** third person. The player model is undecided; you're leaning toward a cat. 43b will offer a couple of cat designs (and one non-cat option) as renders before modelling. If it's a cat, keep it clearly distinct from Selene (task 28), or make the choice to play *as* Selene explicitly.

## Log
*(filled in while working)*
