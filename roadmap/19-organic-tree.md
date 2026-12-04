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
- [ ] Close-up renders of the trunk–branch and trunk–root joins (creative view, plus a low angle) show smooth, continuous transitions. Compare side by side with today's.
- [ ] No visible gaps at the baked → runtime limb hand-off.
- [ ] Swing, charms, polaroids and lanterns still hang correctly.

## Log
*(filled in while working)*
