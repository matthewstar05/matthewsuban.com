# 28 · Selene the cat, asleep on the swing

**Size:** L · **Bake:** no · **Depends on:** 27 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "make an animated cat sleeping that can be touched and reacts, rig a cat model, cute cozy genshin impact style … sleeping on the swing"

## Goal
Selene curls up asleep on the swing cushion, breathing softly. Touch her and she wakes a little, stretches or looks at you, purrs, then settles back to sleep. She should look recognizably like Selene, the real tuxedo cat, with a soft, cute anime-game look inspired by the cats in Genshin Impact and suited to the island.

## Prompt
1. **Reference and model:** use [Selene's Instagram](https://www.instagram.com/selene_lady_in_tux/) to study her face, tuxedo markings, body shape and visible poses. Build an original cat mesh with her actual markings, rounded stylized proportions and soft shading. Use Genshin Impact's cats as a broad visual reference for cuteness and mood. Create Selene's own design, mesh and textures.
   - Build and refine the model in Blender, with vertex colours or a small texture. If useful, a Meshy image-to-3D generation can provide a starting point within the user's authorized generation scope, followed by retopology and restyling in Blender.
   - Start from the supplied account. Request additional face, side or markings photos only if its accessible material lacks the views needed to identify or model her.
2. **Rig:** an anatomically believable feline armature with spine, head, ears, tail chain and legs. Fit it to Selene's proportions and check the skin weights in curled, stretched and raised poses.
3. **Animations:** create original feline motion for `sleep_loop` (gentle breathing, an occasional ear flick and tail twitch), `wake_react` (head lift, slow blink, a small stretch or paw knead), and `settle` back down. Keep the timing and weight believable for a resting cat. Blend the clips with `AnimationMixer`.
4. **Runtime** (`src/world/Selene.ts`, a `System`):
   - Load `selene.glb` lazily after the island.
   - Attach her to `Slot_selene`, so she sways with the swing.
   - Light her to match the baked scene: sample the lightmap colour under her, the way grass and flora match the lightmap, warmed by the swing lights at night.
   - Hover label: "Selene · shh, she's sleeping".
   - Click: `wake_react`, a soft purr or meow (synthesized or a short recording of her), little "z z" or heart particles. Then back to sleep, with a cooldown.
   - Reduced motion: breathing only. The `low` tier: a lower-poly LOD.
5. **Budget:** under 6k tris, under 400 KB compressed, one draw call.

## Done when
- [x] She sleeps convincingly, reacts to clicks and taps, and follows the swing.
- [x] Her rig deforms cleanly in the sleep, wake, stretch and settling poses, and her motion reads as feline.
- [x] Her appearance reflects the accessible Selene reference and uses original model and animation assets.
- [ ] You say she looks like Selene.

## Needs from you
The supplied Instagram account shows posts to signed-out visitors. Ask for specific face, side or markings photos only if those angles are missing from the visible material. A short recording of her purr or meow is optional.

## Log
**Ready for local review.**

Selene sleeps on the swing cushion in the Creative Grove. Pet her to watch her lift her head, blink, knead and settle again. The Creative Grove panel has a keyboard-accessible **Pet Selene** button. With reduced motion, she keeps breathing and responds with a purr.

![Selene waking in the Blender pose preview](img/28-selene-awake.jpg)

![Selene on the swing in the Creative Grove at night](img/28-selene-grove.jpg)

- The original Blender model has a 24-bone rig. The high and low meshes are 4,924 and 2,524 triangles, each with one material. The browser draws one detail level, and the compressed model is 204 KB. Checked normalized skin weights, topology and continuous pose boundaries across all three clips. The mesh sits slightly into the cushion for contact.
- The production build and browser checks passed. Verified lazy loading, the desktop and phone detail levels, hover, click, touch, keyboard activation and reduced motion.
- Side-by-side QA measured 9.9 ms p95 for the updated overview and 10.5 ms for the baseline on this machine. Both exceeded the 7.5 ms target. Load size held at 5.43 MB, draw calls went from 121 to 122, and the checked build had zero console problems.
