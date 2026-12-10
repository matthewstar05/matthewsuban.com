# 56 · A Christmas tree with coloured lights in the living room

**Size:** L · **Bake:** ✔ (cottage) · **Depends on:** 55 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Behind the couch and to the left of the bend, put a christmas tree with colorful lights that adds
> colored ambient lighting to the house! Make sure that it's quite detailed and not purely polygons if you know wht I
> mean" (with a screenshot of the spot: the open floor behind the sofa's back, left of the front corner of the living
> room, near where the studio frame's front post stood)

## Goal

A proper fir stands behind the sofa, not a cone of triangles:

- tiers of drooping branches full of needles, with real depth and shadow inside the tree
- glass baubles that catch the light
- a beaded garland
- a glowing star on top
- a tree skirt with a few wrapped presents
- strings of multicoloured bulbs that twinkle

Its light spills colour onto the floor, the sofa's back, the rug and the nearby walls, warmest at night, and the
house feels lit by it.

## Prompt

1. **Where it goes.**
   - From the screenshot: on the open floor behind the sofa's back (the sofa is at `(3.38, 3.38)`, facing 225°), on
     the left of the line from the sofa to the living room's front corner (`(XS, YA)`). That's toward the studio, around
     `(5.6–6.2, 4.2–4.8)`, near where the studio frame's front post stood before task 55.
   - Settle the exact spot with a top-down preview render and the whole-house, living-room and desk views. The tree
     must not cover the desk from the whole-house view, block the walk into the studio, or hide the fireplace. Choose
     the height (about 1.9–2.2 m) to suit.
   - Record the final position and height in the log.
2. **The tree's geometry (`blender/build_xmas_tree.py`, new, `npm run tree` → `src/assets/cottage/tree.glb`).**
   - **Trunk:** a tapered trunk with bark texture in its vertex colour, in a stand or a woven basket on the floor.
   - **Branches:** 9–12 whorls of branches, fewer and longer toward the bottom. Each branch is a curved, tapering
     curve that droops, then lifts slightly at the tip, with side twigs.
   - **Needles:** instanced along every twig with Geometry Nodes (Blender 5.x):
     - small needle-cluster cards built as real geometry, not alpha cards, so they bake and render without sorting
       problems
     - varied green (dark blue-green inside to lighter yellow-green at the tips), with a little random tilt and scale
     - frosted tips on a few
   - Realise the instances and decimate to a budget:
     - LOD0 ≤ 28k triangles (high tier)
     - LOD1 ≤ 12k (medium and low tiers), loaded on low by `detectQuality`
   - **Depth without a light map:** bake ambient occlusion and a soft top-down sky term into the tree's vertex colours
     (Cycles bake to a colour attribute), so the inside of the tree is dark and the tips are bright. This tree is
     **not** in the room's light-map atlas: thousands of needles would waste it.
   - **Ornaments:** 40–60 glass baubles in four or five colours (deep red, gold, teal, ivory, plum), sized
     3.5–6 cm, each with a cap and hook, hung in the gaps between branches so they don't intersect needles (check with
     the interpenetration audit). Plus a few small wooden stars, red bows, a beaded garland spiralling down in three
     loops and a five-point star topper.
   - **Under the tree:** a quilted tree skirt and four or five presents in kraft and coloured paper, with ribbons. These
     are baked into the room like every other prop.
   - **The bulbs:** 110–160 little bulbs along three strings that spiral down the tree. Export each bulb's position
     and colour group as an attribute (or as a separate points mesh) for the runtime.
3. **The tree's light in the room (the bake, `blender/build_cottage.py`).**
   - Add the tree to the cottage bake as a **bake-only proxy**: a lower-resolution copy of the needle volume, so it casts
     soft shadows and blocks light.
   - Add 10–14 coloured point lights clustered on the bulb strings, colours following the bulbs, to a new **tree** bake,
     alone, like the fire's.
   - Output `light_tree.webp`, `light_tree_1k.webp` and `light_tree_2k.webp` at the fire map's sizes. Expect about
     0.15–0.3 MB on a desktop. Check the real number.
   - The presents and the skirt are in the normal day and night bakes.
4. **At runtime (`src/cottage/Tree.ts`, `Room.ts`, `main.ts`).**
   - Load `tree.glb` after the room is showing, as the cat is, so it adds nothing to the first paint.
   - **The needles' material:**
     - vertex colour × hemisphere light that follows day and night (`G.uNight`)
     - plus the fire's warmth by distance (`fireLevel`)
     - plus the bulbs' coloured light: a handful of light clusters evaluated per vertex, with distance falloff and
       wrap lighting, so the needles near a red bulb blush red
     - plus a soft rim
   - **The baubles:** a glossy material with a fake environment reflection (the room's warm palette and the window
     light) and a sharp specular glint from the nearest bulbs and the fire.
   - **The bulbs:** one `InstancedMesh` of small emissive spheres, each with a soft glow sprite for the bloom to catch.
     - **Twinkle:** each string runs its own slow pattern (soft fades, a gentle chase, a rare sparkle), with per-bulb
       phase so it never looks mechanical.
     - **Reduced motion:** bulbs steady, with a slow breathe at most. **Low tier:** a single pattern and no sprites.
   - **The room's light:** add `uTree` (the new map) and `uTreeLevel` to the baked material. The tree map adds coloured
     light on top: about 0.5× by day and 1× at night. It breathes slowly with the twinkle's average, so the room's
     colour shifts gently rather than flickering.
   - **The star topper:** glows warm white, a little stronger at night, with a faint halo sprite.
   - **Interaction:** none for now. The tree isn't a hotspot (living-room interactions are trimmed in task 55). A click
     on it counts as a click on the room.
5. **Fit with the rest.**
   - The tree's GLB, light maps and runtime cost go in the log against task 55's numbers.
   - On the low tier, use LOD1 and the 1K tree map.
   - On a WebGL context loss and restore, the tree comes back too.

## Polish

- **Silhouette:** from the whole-house view, the tree has a believable fir outline, not a cone. Branches layer and droop
  and there are gaps you can see into, where the inside is dark with lights glowing in it.
- **Needles:** never one flat green. Darker and bluer inside, lighter at the tips. Under the fire's light the side
  facing the fireplace warms.
- **The light on the floor:** reads as a pool of mixed colour, not uniform pink. Check that the rug and the sofa's back
  show it at night.
- **Clipping:** baubles and bulbs never sit inside needles or each other, and the skirt doesn't clip the floor. Run task
  51's audits on the tree, skirt and presents.
- **Frame time:** the twinkle is shader-driven with no per-frame CPU work beyond one uniform. The needles' material is
  one draw call per LOD.

## Out of scope

- Making the tree interactive (switching its lights, shaking it). Parking lot if you want it later.
- Seasonal on/off logic. The tree stays until you say otherwise.

## Done when

- [ ] A detailed fir with layered drooping branches, needles, baubles, garland, star, skirt and presents, in the
  screenshot's spot, by day and at night, from the whole house, the living room and up close in a review render.
- [ ] Coloured light from the tree on the floor, sofa and walls at night, gently alive. Bulbs twinkle, and are steady
  with reduced motion.
- [ ] Budgets: tree GLB and tree light-map sizes, triangles, draw calls and p95 frame time on the whole house and the
  living room, compared with task 55. Audits clean. Typecheck, build, and no console errors.

## Log
