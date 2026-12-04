# 28 · Selene the cat, asleep on the swing

**Size:** L · **Bake:** no · **Depends on:** 27 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "make an animated cat sleeping that can be touched and reacts, rig a cat model, cute cozy genshin impact style … sleeping on the swing"

## Goal
Selene curls up asleep on the swing cushion, breathing softly. Touch her and she wakes a little, stretches or looks at you, purrs, then settles back to sleep. She's unmistakably *your* cat, in a soft, cute, stylized anime look that suits the island.

## Prompt
1. **Model, two routes** (pick with you):
   - a. **Hand-built in Blender** by script and sculpt: stylized proportions (bigger head, soft rounded forms), the island's faceted shading, and her real coat colours and markings painted as vertex colours or a small texture.
   - b. **Meshy** image-to-3D from your photos, then retopology and restyling in Blender. This costs Meshy credits (about 30 for a textured model, 5 to rig, 3 per animation). I'll confirm the exact cost before spending anything.
2. **Rig:** a simple cat armature (spine, head, ears, tail chain, legs). Weights checked with deformation tests.
3. **Animations:** `sleep_loop` (breathing, an occasional ear flick and tail twitch), `wake_react` (head lift, slow blink, a little stretch or paw knead), `settle` back down. Runtime-blended with `AnimationMixer`.
4. **Runtime** (`src/world/Selene.ts`, a `System`):
   - Load `selene.glb` lazily after the island.
   - Attach her to `Slot_selene`, so she sways with the swing.
   - Light her to match the baked scene: sample the lightmap colour under her, the way grass and flora match the lightmap, warmed by the swing lights at night.
   - Hover label: "Selene · shh, she's sleeping".
   - Click: `wake_react`, a soft purr or meow (synthesized or a short recording of her), little "z z" or heart particles. Then back to sleep, with a cooldown.
   - Reduced motion: breathing only. The `low` tier: a lower-poly LOD.
5. **Budget:** under 6k tris, under 400 KB compressed, one draw call.

## Done when
- [ ] She sleeps convincingly, reacts to clicks and taps, and follows the swing.
- [ ] You say she looks like Selene.

## Needs from you
Three to five photos of Selene (side, face, markings). The image in your message didn't come through. Optionally a short purr or meow recording. Route a or b.

## Log
*(filled in while working)*
