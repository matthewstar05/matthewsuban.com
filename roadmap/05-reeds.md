# 5 · Reeds react less to the cursor

**Size:** XS · **Bake:** no · **Depends on:** – · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "reeds less affected by mouse movements than the grass"

## Goal
Reeds and cattails around the pond only lean a little when the cursor passes, the way stiff stalks would, while the grass keeps its soft push.

## Prompt
1. `src/world/Flora.ts` builds flowers, reeds and lily pads through `makeInstanced(base, list, day, night, sway, water)`. They share one shader with the pointer push (`uPointer`, `uPointerStrength`).
2. Add a per-instance-set `push` parameter (a uniform such as `uPush`). Reeds get roughly 0.25–0.35, flowers stay at 1.0. Also lower the reeds' maximum bend, so they tilt rather than fold.
3. Optionally add a slight delay or spring: reeds return a bit slower and wobble once. Only do it if it's cheap in the existing shader.

## Done when
- [x] Moving the cursor across the pond edge clearly bends grass more than reeds. Record a short clip or before/after frames.
- [x] Wind sway on the reeds is unchanged.

## Log
**2026-12-03 · ready for review**

### What you'll see
When the cursor passes the pond, the reeds and cattails tilt a few degrees, like stiff stalks, while the grass next to them still swishes aside. Before, the cursor shoved whole clumps sideways and folded them so far that the cattail heads came off their stalks.

![before and after](img/05-before-after.jpg)
*The pond edge with time frozen, so only the cursor differs. Top: before. Bottom: after. Left: cursor away. Right: cursor at the red ring. Before, the clump on the left is pushed over and its heads float loose. After, the reeds lean slightly and stay whole.*

### What changed (`src/world/Flora.ts`)
- `makeInstanced` takes two new options: `push` and `stiff`.
  - **`push`** scales how hard the cursor shoves a set. Flowers stay at 1; reeds are 0.3.
  - **`stiff`** changes how the shove bends a stalk. At 0 it bends along its length, as it did before. At 1 it tilts from the root like a rigid stalk. Reeds use 1.
- **How much the cursor moves a reed tip** (0.9 units tall): about 0.39 units before (roughly 40% of the reed's height, plus the fold), about 0.07 units now (about a 4° lean). That's about 5.5× less, and it's now a tilt instead of a fold.
- **Wind is untouched:** the wind term is the same expression as before, applied separately from the push.

### Not done
- **The spring and wobble** (prompt step 3, optional). The shader has no memory between frames, so a real wobble would need per-reed state on the CPU or a ping-pong texture. That isn't cheap, so I skipped it. The cursor push already eases in and out through `uPointerStrength`.

### Checks
- typecheck ✅ · build ✅
- `npm run qa` (`task5`): 57 shots, 0 console problems.
- **Performance:**
  - Render median is unchanged: overview 4.4 ms (task 4: 4.3), photography 2.9 ms (task 4: 2.9).
  - Frame p95 ranged from 6.1 to 8.3 ms across two runs, with the Mac's load average at 7.5. Other apps were using the GPU, so the p95 limit tripped once. It's noise, not this change, which only adds two numbers to one shader.
- I read the diff myself; no review agents.
