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

- [x] Close-ups of the garden, by day and night, before and after, from the About view and in walk mode.
- [x] Tapping a bed no longer tufts grass.
- [x] `npm run typecheck` and `npm run build` pass. Grass counts and frame time are unchanged beyond noise. No console errors.

## Log

### 2026-12-19 · Codex + Antigravity

Codex diagnosed the source and wrote the code-only fix before stopping at a usage limit; Antigravity verified the geometry,
debug view, tap-to-tuft behavior, walk-mode and phone views, performance numbers, and finished the task.

The three dirt beds next to the cottage are now free of grass blades and wildflowers, while grass still meets the picket
fence and outer edges naturally. No Blender edit or bake was needed.

**Why grass grew there**

Using the dev-only `?grass-sources=unmasked` debug view (pink = source `0`, `Ground_Main`), `Ground_Main` is the only
ground mesh in `island.glb`. Even though `blender/lib/props.py` assigns `M_Ground` to the soil boxes, the exported mesh
is named `Garden` (not `Ground_*`), so `Island.ts` never scatters grass on it. Instead, `Ground_Main` runs underneath
the raised soil boxes (352 vertices inside the bed footprint, average grass weight `0.818`, range `0.078–0.957`), and
the lightmap exposure cutoff (`0.32`) let 36 clumps root directly inside the beds (70 within the `0.18 m` clearance
margin).

**What changed**

- `src/world/Grass.ts`: added `inGardenBeds()`, mapped from `props.py`'s `garden()` boxes into `Col_garden`'s local
  frame (`x ∈ [-1.3, 1.0]`, `z ∈ [-1.3, 1.1]`, verified against the `Garden` mesh vertices in `island.glb`). Scattering
  skips points inside the bed footprint with a `0.18 m` margin so leaning blades stay clear of the soil, and `tap()`
  returns `false` inside the bed footprint. Added the dev-only `?grass-sources` debug mode (`=unmasked` also shows
  excluded roots) and `console.table` count; verified stripped from `dist/assets/`.
- `src/core/Experience.ts`: passed the `garden` collider from `Island.colliders` to `Grass`.
- `src/world/Island.ts`: saved the `Garden` mesh reference and raycast it in `occluded()` so tapping on or across the
  beds/fence does not tuft turf behind them, while open turf beside the fence still responds.

**Decisions**

- Masked the combined bed rectangle (`[-1.3, 1.0] × [-1.3, 1.1]`) with a `0.18 m` margin rather than three separate
  strips, because the `0.25 m` aisles between beds are narrower than a single grass clump (`0.62 m` wide) and clumps
  there poke straight through the adjacent beds.
- Left the `0.18 m` margin tight to the left fence (`0.20 m` gap from bed 0 to the fence) so grass continues right up
  to the outside of the picket fence instead of leaving a bare strip.
- Kept `?grass-sources` gated behind `import.meta.env.DEV` so production builds drop it completely.
- Checked other surfaces in the same pass: the plaza (`0` clumps within `2.2 m` of the signpost), pier deck (`0` clumps
  on `pier_floor`), windmill stone ring, workshop stoop, and pond fishing dock are clean; `Flora` has `0` wildflowers in
  the garden beds.

**Screenshots**

The desktop About view only catches the far-left edge of the picket fence behind the cottage, so the close-up, top-down,
and walk-height views cover every angle of the beds by day and night.

- Source debug (`?grass-sources=unmasked`, top-down): [Ground_Main covers the beds](img/91-sources-unmasked-top.jpg)

| View | Before | After |
|---|---|---|
| Desktop close-up, day | [Before](img/91-before-desktop-day-closeup.jpg) | [After](img/91-after-desktop-day-closeup.jpg) |
| Desktop close-up, night | [Before](img/91-before-desktop-night-closeup.jpg) | [After](img/91-after-desktop-night-closeup.jpg) |
| Desktop top-down, day | [Before](img/91-before-desktop-day-top.jpg) | [After](img/91-after-desktop-day-top.jpg) |
| Desktop walk height, day | [Before](img/91-before-desktop-day-walk.jpg) | [After](img/91-after-desktop-day-walk.jpg) |
| Desktop walk height, night | [Before](img/91-before-desktop-night-walk.jpg) | [After](img/91-after-desktop-night-walk.jpg) |
| Phone close-up, day | [Before](img/91-before-phone-day-closeup.jpg) | [After](img/91-after-phone-day-closeup.jpg) |
| Phone close-up, night | [Before](img/91-before-phone-night-closeup.jpg) | [After](img/91-after-phone-night-closeup.jpg) |
| Desktop About view, day / night | – | [Day](img/91-after-desktop-day-about.jpg) · [Night](img/91-after-desktop-night-about.jpg) |

**Checks**

- `npm run typecheck` and `npm run build` pass. Confirmed `grass-sources`, `bedCandidates`, and `vSource` do not appear
  in `dist/assets/`.
- Real DOM click tests on desktop day (close-up): before (`qa/91-before-dist`), clicking `bed0`, `bed1`, `bed2`,
  `aisle`, `behindBed`, `outsideWest`, and `outsideNorth` all tufted grass; after (`dist/`), `bed0`, `bed1`, `bed2`,
  `aisle`, and `behindBed` did not tuft (`tufted: false`), while `outsideWest` and `outsideNorth` still tufted.
- Checked grass counts: `15,000` clumps before and after on the high tier (`0` inside the bed footprint and `0` inside
  the `0.18 m` margin after).
- Checked real walk mode (`?forumAdmin&walkdebug`) outside the garden fence and captured matching before/after day and
  night views from that exact camera pose (without debug wireframes).
- Verified zero console errors or warnings on desktop, phone, About view, walk mode, and `#/simple`.
- No new UI controls were added, so keyboard navigation, focus rings, and Escape behavior are unchanged.
- Read the full diff once; skipped extra review agents because typecheck, build, visual checks, click checks, and QA
  all passed.

**Island performance**

Task 79 uses the saved run for `14c5ae8`; Task 90 uses `qa/90-final/perf.json`.

| Metric | Task 79 | Task 90 | Task 91 | Budget |
|---|---:|---:|---:|---:|
| Frame time, p95 | 6.8 ms | 5.9 ms | 5.9 ms | 7.5 ms |
| Render median | – | 4.1 ms | 4.0 ms | – |
| Draw calls | 126 | 126 | 126 | 130 |
| Triangles | 753,798 | 753,798 | 753,798 | 860,000 |
| Grass clumps (high) | 15,000 | 15,000 | 15,000 | – |
| JavaScript, gzip | 415.4 KB | 425.3 KB | 423.6 KB | 535 KB |
| Models and images | 27.48 MB | 27.49 MB | 27.49 MB | – |
| First-load transfer | 5.27 MB | 8.49 MB | 8.59 MB | 5.8 MB |
| Ready time | 952 ms | 1,076 ms | 1,038 ms | 1,900 ms |

The first-load transfer warning predates this task (opening MP3 finishes inside the intro window, logged in the parking
lot in task 80). An initial QA run spiked to `readyMs: 3,983 ms` right after screenshot capture; a clean `--perf-only`
re-run measured `1,038 ms`.

**Still open:** Preview review.
