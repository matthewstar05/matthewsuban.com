# 19 · Organic tree: smooth trunk, branch and root joins

**Size:** L · **Bake:** yes · **Depends on:** 18 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "trunk-branch-root connections look choppy. The place where the tree connects to its branches and the roots are not smooth at all and it's very obvious that they are different sections of the polygon tree. I want it to look more organic"

## Goal
The wishing tree reads as one living piece of wood: branches swell out of the trunk, roots flow out of the base, and there are no visible seams where parts meet.

## Prompt
1. **Why it's choppy:** `grove()` in `blender/lib/props.py` builds a sculpted trunk, then separate `b.tube(...)` branches (`BRANCHES` via `_catmull_chain`) and separate root tubes that just overlap it. Overlapping tubes show hard intersection lines and lighting seams in the bake.
2. **Approach (try in order, compare renders):**
   - a. **Unified mesh:** generate trunk + branches + roots as before, join, then remesh into one surface (voxel remesh, or Geometry Nodes Mesh to Volume → Volume to Mesh with an appropriate voxel size). Smooth only near the joins (a weight mask from the distance to intersection lines), then decimate to budget. Keep the faceted style: low-poly but continuous.
   - b. **Collars:** if (a) loses too much shape, keep the parts but add flared branch collars and root buttresses (lofted transitions) that blend radius and direction over about 1–2× the branch radius.
3. **Keep the contracts:**
   - `hotspot: 'creative'` on the trunk.
   - `Anchor_*` empties where real-time limbs leave the baked branches. The seams between baked branch ends and runtime limbs in `src/world/Foliage.ts` count as "joins" too: match their radius and direction.
   - `_branch_point()` stays valid for the swing (task 27) and charms.
   - Bark vertex colours: re-apply the height gradient after remeshing.
4. **Budget:** tree triangles at most about 1.3× today's (measure first). Atlas density as now or better.
5. Use the blender-asset-qa checks (non-manifold, flipped normals, degenerate faces) before baking.

## Done when
- [x] Close-up renders of the trunk–branch and trunk–root joins (creative view, plus a low angle) show smooth, continuous transitions. Compare side by side with today's.
- [x] No visible gaps at the baked → runtime limb hand-off.
- [x] Swing, charms, polaroids and lanterns still hang correctly.

## Log
**2026-12-03 · ready for review**

### What you'll see
- **The wishing tree is one piece of wood.**
  - The branches swell out of the trunk with a collar, and the little side branches grow out of their branches the same way.
  - The roots flow out of the base like buttresses.
  - The dark V-shaped lines on the trunk where each root used to plug in are gone (second column below), and so are the creases where branches crossed into the trunk.
- **Where a branch ends and the leafy limbs take over**, the limbs now grow out of the end of the branch, carrying on its direction. Before, they sprouted sideways beside a flat-capped stub.
- **Everything else on the tree is where it was:** the swing, the polaroid garland, the film lantern, the charms, the string lights and the mushrooms. The leaves shifted a little, because the limbs they grow on start differently, but there are as many and the canopy has the same shape.

![before and after](img/19-organic-tree-before-after.jpg)

### Decisions
- **Approach (a), one fused surface.**
  - The trunk, the 5 branches with their 10 side branches, and the 8 roots with their 4 offshoots are still built exactly as before.
  - They're then turned into a single signed-distance field (3.5 cm voxels) and **closed by 0.35 m**: grown by 0.35 m, then shrunk back by 0.35 m. A closing only fills creases narrower than that, so it adds a collar or buttress wherever two parts meet and leaves the rest of the shape alone. That's the "smooth only near the joins".
  - The result (about 284,000 triangles) is decimated back to low-poly.
  - I used offsets rather than Blender's SDF Fillet node because their size is set directly in metres.
- **Why 0.35 m:** I compared 0.22, 0.35 and 0.5 m. 0.22 left the crotches pinched. 0.5 webbed the crown into a fan and merged neighbouring roots into plates.
- **Shading:** the tree was already smooth-shaded. Decimating keeps it low-poly, so it matches the rest of the island.
- **The limb hand-off:**
  - Only the five branch tips carry a direction. The limbs there start just inside the tip and leave along the branch.
  - Limbs from mid-branch anchors still leave at an angle, which reads as side shoots.
  - The small round trees are unchanged.
  - A small colour step remains between the lightmapped branch and the real-time limbs. That's the lighting, not a gap.
- **Kept:** the hotspot on the trunk, every `Anchor_*` and `Canopy_*`, `_branch_point()` (so the swing and charms are placed exactly as before), the bark colour gradient (repainted after fusing), and the root details.
- **Nothing else moved.** The old per-face colour jitter drew from the shared random stream; those draws still happen, so every prop built after the tree gets the same numbers.
  - I checked by fingerprinting every mesh against a build of the previous commit. Only the tree differs consistently.
  - Four props (`Charm_Studio`, `Lanterns`, `Edge_Decor`, `Extras`) differ between any two builds, even of unchanged code, in a few jittered colours. That's pre-existing, not visible, and not from this task.

### What changed
- **`blender/lib/props.py`:**
  - New `_grown_wood()`: the signed-distance union, the closing, the decimation and the bark repaint, as a Geometry Nodes group that's applied and then removed.
  - `grove()` passes the trunk, branches and roots through it.
  - The tip anchors carry their branch's heading as `dir`.
- **`src/world/Island.ts`:** reads an anchor's `dir`.
- **`src/world/Foliage.ts`:** limbs from an anchor with a `dir` start inside the tip and leave along it. The random sequence is unchanged.
- **Re-baked:** `src/assets/island/island.glb`, `lightmap_day.webp`, `lightmap_night.webp`.

### Checks
- **Triangles:**
  - Tree: 8,516 → 10,880 (1.28×; the budget was 1.3×). That's wood 5,036 → 7,400; the root details are unchanged at 3,480.
  - Island bake: 123k → 126k. On the site: overview 821k → 823k, draw calls unchanged (105).
- **Atlas:** the tree keeps its sharpness (25.7 → 25.9 texels per metre). It has 38% less surface (201 → 125 m²) because the hidden overlaps inside the old tubes are gone. That frees atlas space, so the rest of the island gets slightly sharper (cottage 26.4 → 26.9, ground 15.7 → 16.0).
- **Asset QA on the tree:** passes. The wood is closed and manifold: 0 open edges, 0 inside-out parts, 0 degenerate faces, 0 inconsistent normals.
- **Things hanging from the tree**, counted as vertices sunk into the wood, before → after:
  - swing ropes 8 → 8
  - film lantern 4 → 4
  - polaroid garland 165 → 161
  - studio charm 20 → 18
  - string lights 94 → 98

  Nothing gained a gap.
- **Renders:** close-ups of the crown, the underside of the crown, the roots from two sides and the creative view, in Blender and on the site by day and night. Also shots with the leaves hidden, to see the limbs leave the branch tips.
- **`npm run qa` (`task19`):** 57 shots, 0 console problems. Draw calls, triangles, JS and first load (7.23 MB) pass.
- **Frame p95 failed (10.1 ms) under heavy machine load (load average 11–13).**
  - I alternated the task 18 and task 19 builds: overview 10.5 / 10.3 ms, then 10.9 / 11.2 ms. That's identical.
  - No regression.
- typecheck ✅ · build ✅
- I read the diff myself; no review agents.
