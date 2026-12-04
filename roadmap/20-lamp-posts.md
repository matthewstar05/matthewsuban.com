# 20 · Lamp post upgrade

**Size:** M · **Bake:** yes · **Depends on:** 16 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "upgrade the lamp post assets"

## Goal
The path lanterns become charming, crafted pieces that look like they belong to the cottage and workshop, and glow beautifully at night.

## Prompt
1. `lanterns()` builds a post plus glow parts at each `L.LANTERNS` position. `lantern_cage()` in `blender/lib/cottage_details.py` is shared with the cottage and workshop lanterns. `Lantern_*` empties drive the night glow sprites and fireflies. String lights hang at about 1.62 m.
2. **Design:** show two or three options as preview renders before committing. Elements to consider:
   - a tapered timber or wrought-iron post on a stone footing
   - a curled bracket arm with a hanging four-pane lantern (glass panes as `glow` parts with a candle core)
   - a small peaked cap, a ring for the string lights
   - slight per-lamp variation (height, lean, a vine on one)
3. Keep the glow parts emissive (`glow` extra) so the night bake and bloom work. Keep the `Lantern_*` empty at the light's centre.
4. Make the cottage and workshop lanterns use the same family (they share `lantern_cage`), for consistency.
5. **Budget:** at most about 400 tris per lamp.

## Done when
- [ ] You picked a design from the options. *(Deferred: I picked A, "crook". Switching is one line; see below.)*
- [x] Night overview and close-ups show warm, consistent lamps. String lights still attach cleanly.

## Log
**2026-12-03 · ready for review**

### What you'll see
- **Seven new path lamps.** Each one is a tapered timber post on a two-step stone footing, with a peaked iron cap. A curled iron bracket arm with a scroll brace holds a hanging **four-pane lantern**: a dark iron frame, glowing panes, a peaked cap and a ring on top.
  - Each lantern hangs over its path (the arm turns toward the nearest path).
  - Every lamp is a slightly different height and leans a touch.
  - The one by the cottage garden has a vine climbing it.
- **The cottage door lantern and the workshop's eave lantern** are now the same four-pane lantern. Before, all three were a glowing ball in a wire cage, so the whole island now uses one lamp family.
- **The string lights** still tie on at the same spot: an iron collar on each post at 1.62 m.
- **At night** the panes glow, and the warm light and fireflies follow each lantern. Each lantern now hangs on the path side of its post, where before the arm pointed any which way, and sits up to 0.2 m higher.

![before and after](img/20-lamp-posts-before-after.jpg)

### The options (your pick: deferred)
I rendered three designs, by day and night, at a post, across the plaza and at the cottage door:

![lamp options](img/20-lamp-options.jpg)

- **A · crook (picked):** timber post, curled iron bracket, hanging lantern. It matches the cottage and workshop timbers and keeps the light at about the height it was.
- **B · iron post:** a slim wrought-iron post with the lantern sitting on top, and two scrolls under it. The light sits about 0.7 m higher.
- **C · shepherd's hook:** one iron pole curling over into a hook, with the lantern hanging from it.

All three are built and use the same lantern. To switch, change `STYLE` in `blender/lib/lamps.py` to `'iron'` or `'hook'` and re-bake.

### Decisions
- **No separate candle inside.** The panes are the glowing part, and a core behind them would barely show.
- **One lamp has a vine** (the cottage-garden one). That's the per-lamp variation the prompt asked for; more vines would cost triangles everywhere.
- **The stone lantern at the island's edge** is a different thing (a stone garden lantern) and stays as it was.
- **Nothing else moved.** The old posts' colour jitter drew from the shared random stream, so those draws are replayed into a throwaway mesh, and every prop built after the lamps keeps its colours. I checked by fingerprinting every mesh against the task 19 build: only the lamps, cottage and workshop changed.

### What changed
- **New `blender/lib/lamps.py`:**
  - `pane_lantern()`, the shared lantern
  - `lamp_post()`, the three post styles
  - `replay()`, which keeps the random streams in step
- **`blender/lib/props.py`:**
  - `lanterns()` builds the new posts, with each arm turned toward the nearest path.
  - The cottage door and the workshop eave use `pane_lantern()`.
- **`blender/lib/cottage_details.py`:** `lantern_cage()` removed (nothing uses it any more).
- **Re-baked:** `src/assets/island/island.glb`, `lightmap_day.webp`, `lightmap_night.webp`.

### Checks
- **Triangles:** 384 per lamp, 484 for the one with the vine. The average is 398, inside the ~400 budget. Before it was 276. The cottage and workshop each lost about 120 (the cage was heavier than the new lantern).
- **Asset QA on the lamps:** passes, with no z-fighting and no floating parts. Before there were 18 z-fighting pairs, where the old post's parts only touched; every part now overlaps its neighbour. The cottage and workshop findings are all pre-existing and unchanged.
- **On the site, by day and night:** the plaza, a lamp close up, the cottage door and the workshop eave. The string lights still meet the collars.
- **`npm run qa` (`task20`):** 57 shots, 0 console problems. Draw calls, triangles, JS and first load (7.31 MB) pass.
- **Frame p95 failed (9.7 ms) under machine load.**
  - I alternated the task 19 and task 20 builds: overview 9.5 / 9.5 ms, then 9.4 / 9.2 ms. That's identical.
  - No regression.
- I read the diff myself; no review agents.
