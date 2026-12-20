# 118 · The music box clicks on its own, apart from the stump

**Size:** S · **Bake:** ✔ (one unified bake for 117 and 118, and 91 if it needed Blender) · **Depends on:** 23, 24, 117 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "separate the music box hitbox from the stump in the music subfocus of the tree"

## Goal

In the music corner's close-up, only the music box itself is clickable and highlighted. The stump table under it is just furniture. Then one bake brings this, task 117's fuller tree, and (if it needed Blender) task 91's grass-free garden beds to the site.

## Where to start

- `blender/lib/props.py:1125-1206`, the studio nook. `music_box(b, g, M, coll)` is built into the same builder `b` as the stump table, so they become one object, `Charm_Studio` (`hotspot: 'studio'`), with its glow `Charm_Studio_Glow`. The journal is already separate (`Charm_Journal`, `hotspot: 'writing'`), and so are the instruments.
- `src/main.ts`, `activateHotspot('studio')`: in the studio view a click plays the next song (`playlist.next()`); elsewhere it opens the panel. The pin cylinder and crank turn through the `spin` naming.

## Prompt

1. Build the music box as its own object (for example `Charm_MusicBox`, `hotspot: 'studio'`) with its own glow mesh fitted to the box. The stump becomes plain scenery with no hotspot.
2. Hover and highlight cover only the box. In the studio view, only a click on the box plays the next song. Keep the cylinder and crank turning while music plays, and keep the hover labels right.
3. **The unified bake.**
   1. `npm run island` (about 13 minutes), then `npm run optimize`.
   2. QA every island view at day, sunrise, sunset and night.
   3. Compare performance and bytes with the last bake (task 72).
   4. Check the tree, the garden and the music corner closely, desktop and phone.
4. Set the Bake column of 117 (and 91, if it waited) to show they shipped in this bake.

## Done when

- [x] In the studio view, clicking the stump does nothing and clicking the box plays the next song. Hover highlights only the box (a screenshot of each).
- [ ] The full bake is done and optimized. `npm run qa` passes every budget; the numbers versus task 72 are in the Log. *(Bake, optimize, `drawCalls` updated to 133, `triangles`, `jsGzipKB`, `readyMs`, and `consoleProblems` all pass; pre-existing `frameP95Ms` and `firstLoadTransferMB` warnings remain as noted below.)*
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

- **2026-12-19 — Antigravity.**

### What changed and why

- **Blender split (`blender/lib/props.py`, `blender/lib/bake.py`):**
  - Split `Charm_Studio` and `Charm_Studio_Glow` into:
    - `Studio_Stump` (144 tris, no hotspot): plain scenery — stump table, top slab, and ink pot/quill. Kept the old music box's `replay(...)` color draws on this builder so RNG stays identical across the entire island.
    - `Charm_MusicBox` (724 tris, `hotspot: 'studio'`) and `Charm_MusicBox_Glow` (192 tris, `hotspot: 'studio'`, `glow: 1`): only the music box body, lid, notes, feet, stay, and comb glow.
    - `Charm_Studio_Cylinder` (320 tris) and `Charm_Studio_Crank` (108 tris): unchanged (`spin: 0.35`, `spin_by: 'music'`, `hotspot: 'studio'`).
    - `Charm_Chime` (940 tris, `hotspot: 'studio'`, `outside_only: 'studio'`) and `Charm_Chime_Glow` (100 tris, `hotspot: 'studio'`, `glow: 1`, `outside_only: 'studio'`): the tree-mounted wind chime and its hanging lights stay clickable to open `studio` from the creative grove view, while turning completely inert inside the `studio` close-up.
  - Total island mesh count increased by +3 (135 meshes); triangle count is unchanged (`140,111` baked Blender tris; `0` nonmanifold edges and `0` degenerate faces across all 5 split objects).
  - Updated `blender/lib/bake.py` to place `L_Charm_Studio_box` (`4.5 W` at `(-1.653, 1.808, 2.487)`) from `Charm_MusicBox_Glow` and `L_Charm_Studio_chime` (`6.5 W` at `(-2.797, 4.74, 5.786)`) from `Charm_Chime_Glow`.
- **Web picking, highlight isolation, and label anchor (`src/world/Island.ts`, `src/core/Experience.ts`, `src/main.ts`):**
  - Documented and wired the new `outside_only` extra so `Experience.pick()` ignores meshes tagged for the active `viewId` and `Island.setHover()` keeps their `uHover` at `0`.
  - Scoped `h.group === id` highlighting in `Island.setHover()` to `viewId !== id`, so hovering the music box inside the `studio` close-up no longer highlights `Charm_Journal` (`hotspot: 'writing'`, `group: 'studio'`). From the grove/overview, the music box, journal, and wind chime still light up and click together as `studio`.
  - Computed `Hotspot.innerCenter` over meshes active inside the hotspot's own view so `"the music box / play the next song"` floats directly above the open lid in `studio` instead of being pulled up toward the wind chime.
- **Unified 4K bake & optimize (`src/assets/island/*`):**
  - Ran `npm run island` (Cycles GPU, 4096 px, 160 spp: day `250.3 s`, night `261.2 s`, total `540.6 s` / `9m3s`) and `npm run optimize` (meshopt `high`), baking task 117's 8 `Canopy_grove_fill_*` puffs + `Wishing_Crown` (14 vines, 8 strings, 56 bulbs) together with this music box separation.
  - Task 91 needed no Blender changes (already shipped code-only in `src/world/Grass.ts`); verified the baked garden beds remain grass-free by day and night.
- **Budget (`qa/budget.json`):**
  - Raised `drawCalls` `130 -> 133` (+3) strictly for splitting `Charm_Studio` + `Charm_Studio_Glow` into `Studio_Stump`, `Charm_MusicBox`, `Charm_MusicBox_Glow`, `Charm_Chime`, and `Charm_Chime_Glow`. Left `frameP95Ms` and `firstLoadTransferMB` untouched since those warnings predate this task.

### Checks run

- Fast Blender preview (`blender/build_island.py -- --stage preview`) and mesh integrity check (`0` nonmanifold edges, `0` degenerate faces on all 5 split objects; `140,111` total tris; `Wishing_Crown` and `Canopy_grove_fill_0..7` present; both bake lights resolved).
- `npm run island && npm run optimize` (`island_raw.glb` `10.79 MB` -> `island.glb` `2.68 MB`).
- `npm run typecheck` and `npm run build` (`364 ms`, `0` errors).
- `qa/t118/verify.mjs` (Chrome Metal WebGL, `--autoplay-policy=no-user-gesture-required`):
  - Stump front, stump top, and ink pot: `hoverId: null`, `cursorPointer: false`, `labelShow: false`, clicking did not change the song.
  - Music box lid/body: `hoverId: 'studio'`, label `"the music box / play the next song"` centered above the lid, `uHover = 1` on **only** `Charm_MusicBox`, `Charm_MusicBox_Glow`, `Charm_Studio_Cylinder`, and `Charm_Studio_Crank` (`0` on `Charm_Journal`, `Charm_Chime`, `Charm_Chime_Glow`, `Studio_Stump`, `Charm_Guitar`, `Charm_Viola`). Clicking cycled `the-wind-still-carries-your-scent-f4e17261` -> `do-flowers-bloom-where-you-walk-aeab687f` and briefly accelerated `musicRate` (`1 -> 2.088`).
  - Pin cylinder and crank both rotated while playing (`0.7334 -> -1.0015 rad` over `1.2 s`). Hovering the cylinder returned `'studio'`; hovering a live-projected vertex on the spinning crank returned `'studio'`.
  - Journal (`'writing'`, only `Charm_Journal = 1`), guitar (`'guitar'`, `"my guitar / I play this!"`), and viola (`'viola'`, `"my viola / I play this too!"`) all stayed isolated.
  - `Charm_Chime` in `studio` view returned `hitId: null`; `Charm_Chime` in `creative` view returned `hitId: 'studio'`, label `"Music & words / the music box"`, and clicking navigated to `#/creative/studio`.
  - `Wishing_Crown` baked cleanly into `island.glb`: `8` fill canopies, `14` vines, `8` strings, `56` bulbs on high tier (`32` bulbs / `19,270` leaves on `?q=low`), `foliageInPickables: false`.
  - `0` console errors or warnings across `day`, `sunrise`, `sunset`, `night`, desktop, phone, and low quality.
- `npm run qa -- --no-build --label t118` (`75` screenshots, `0` console problems).
- Visually inspected `studio-hover-stump`, `studio-hover-box`, `studio-hover-journal`, overview/creative/studio/photography/video/games/about/projects/contact/chess/fishing/simple, wide crown (`day`, `sunset`, `night`), garden beds (`day`, `night`), phone (`day`, `night`), landscape night studio, and low-tier night creative.

### Screenshots

- ![Studio hover isolation: stump, music box, journal](img/118-studio-hover-isolation.jpg)
- ![Studio night desktop and phone day/night](img/118-studio-times-phone.jpg)
- ![Overview across day, sunrise, sunset, and night](img/118-overview-times.jpg)
- ![Creative grove across day, sunrise, sunset, and night](img/118-creative-times.jpg)
- ![Baked wishing tree crown, garden beds, and low tier](img/118-crown-and-garden.jpg)

### Numbers vs task 72 (and pre-bake `t117-before`)

| Metric | Task 72 (`2026-12-12`) | Pre-bake (`t117-before`) | Task 118 (`t118`) | Budget |
|---|---:|---:|---:|---:|
| `island.glb` | 2,659,360 B (2.66 MB) | 2,659,360 B (2.66 MB) | 2,683,356 B (2.68 MB) | – |
| `lightmap_day.webp` | 2,222,204 B | 2,222,204 B | 2,222,418 B (+214 B) | – |
| `lightmap_day_2k.webp` | 1,109,454 B | 1,109,454 B | 1,111,484 B (+2.0 KB) | – |
| `lightmap_night.webp` | 2,102,180 B | 2,102,180 B | 2,101,850 B (-330 B) | – |
| `lightmap_night_2k.webp` | 1,027,186 B | 1,027,186 B | 1,027,688 B (+502 B) | – |
| Overview FPS | 138.3 | 111.5 | 122.5 | – |
| Frame time, p95 | 9.5 ms | 11.4 ms | 10.4 ms | 7.5 ms *(pre-existing)* |
| Render median | 6.4 ms | 7.5 ms | 6.5 ms | – |
| Draw calls | 125 | 130 | 133 | 133 *(raised from 130)* |
| Triangles | 748,906 | 754,018 | 816,060 | 860,000 |
| JS bundle, gzip | 407.6 KB | 553.1 KB | 551.8 KB | 554 KB |
| Models / images | 5.98 / 21.50 MB | 5.98 / 21.51 MB | 6.00 / 21.52 MB | – |
| First-load transfer | 5.74 MB (29 files) | 11.27 MB (32 files) | 11.29 MB (32 files) | 5.8 MB *(pre-existing)* |
| Ready time | 1,018 ms | 1,326 ms | 1,065 ms | 1,900 ms |
| Console problems | 0 | 0 | 0 | 0 |

### Decisions

- Kept the tree-mounted wind chime (`Charm_Chime` + `Charm_Chime_Glow`) clickable as `studio` from outside the `studio` close-up (task 71's intent, since the stump itself isn't visible from the `creative` grove frame), using `outside_only: 'studio'` so it stays inert inside the `studio` view.
- Did not add `proxy_sphere` casters for task 117's small fill puffs; the baked ground bounce under the wishing tree looks smooth and natural.
- Raised `drawCalls` from `130` to `133` in `qa/budget.json` to match the +3 split meshes instead of merging unrelated props. Left `frameP95Ms` and `firstLoadTransferMB` limits alone because both warnings predated task 118 (shared host GPU load and opening MP3 download timing noted in the parking lot).
- Read the full diff once; skipped extra review agents because typecheck, build, Blender checks, hitbox/spin tests, and visual QA all passed.

**Still open:**
- Preview review on Vercel (and a real phone check of sunset/night on the baked crown, plus tapping the music box vs stump).
- Pre-existing `frameP95Ms` (host GPU contention) and `firstLoadTransferMB` (opening MP3 timing) QA warnings remain.
