# 91 · Garden beds without grass blades

**Size:** S · **Bake:** maybe (✔ in 118 if Blender is needed) · **Depends on:** 74 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "remove the grass blades that are on the crops next to the cottage since it doesn't make sense to be there."

## Goal

The vegetable beds beside the cottage show soil and crops, with no grass blades growing through them.

## Where to start

- `blender/lib/props.py:398`, `garden()`: three dirt beds built as boxes with the `M_Ground` material, crop spheres, pumpkins, and a picket fence.
- `src/world/Grass.ts:179-210` scatters grass clumps over **every ground mesh**, weighted by the grass density stored in vertex alpha. Because the beds use `M_Ground`, they probably count as ground at full density. The terrain under them may count too.
- Task 74's tap-to-tuft uses the same clumps.

## Prompt

1. **Find out why grass grows there.** Add a debug view that colours clumps by the mesh they were scattered on, and confirm the source.
2. **Prefer a code-only fix.** If the beds are their own meshes, keep grass off them in `Grass.ts`, by name, by material or by a footprint mask, with no bake needed. Check that grass still meets the fence and the bed edges naturally.
3. **If it has to be Blender** (density zero under the beds, or the beds' vertex alpha), make the change in `blender/` and check it with a fast preview render. Leave the bake to task 118's unified bake, and set this row's Bake to "✔ (118)" on the board. If 118 has already shipped, bake here instead.
4. Check other places grass shouldn't be while you're there (the plaza, path ends, the pier's landing). Fix them only if the cause is the same; otherwise they go to the parking lot.

## Done when

- [ ] Close-ups of the garden, by day and night, before and after, from the About view and in walk mode.
- [ ] Tapping a bed no longer tufts grass.
- [ ] `npm run typecheck` and `npm run build` pass. Grass counts and frame time are unchanged beyond noise. No console errors.

## Log
