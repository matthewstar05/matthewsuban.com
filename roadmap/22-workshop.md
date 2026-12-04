# 22 · Workshop: computer screen + a lived-in interior

**Size:** M · **Bake:** yes · **Depends on:** 7 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "make the project workshop a little more aesthetic (put something on the computer screen, maybe png editable with the png glowing or having a VHS effect to make it fit with the screen aesthetic? The workshop itself also just looks kind of plain on the inside."

## Goal
Looking into the workshop feels like peeking into your real build space: a glowing retro computer showing your work with a VHS/CRT look, and an interior full of tools and project mementos.

## Prompt
1. `workshop()` in `blender/lib/props.py` (lines ~352–418): workbench along the back wall, retro computer with an `M_Glow` screen box at `(-D/2 + 0.76, 0.55, 1.4)`, size `(0.03, 0.44, 0.34)`, a hanging lantern. The `projects` hotspot and `View_projects`.
2. **Screen:**
   - Replace the glow box with a recessed screen opening, and add a `Slot_workshop` empty.
   - In `src/world/Screens.ts`, attach a `CrtScreen` material (task 7) showing an image set in `src/content.ts` (`workshop.screen`, a PNG you can swap any time).
   - Default image: a terminal-style "matthew@workshop ~ $ npm run build ✓" with a project list, made as an SVG so it's crisp at any size. It can cycle through project screenshots like the arcade.
3. **Interior:**
   - a pegboard with tools, shelves with project mementos (a little voxel cube for Voxism, a crystal for Stratafall)
   - blueprints pinned to the wall, a desk lamp (`glow`), coiled cables, a stool, crates, a small rug, a plant
   - warm under-shelf light strips
   - a cork board where future projects could pin up

   Everything in the island palette and faceted style.
4. Re-frame `View_projects` so the screen and interior read with the panel open, and give the screen a nice glow at night.
5. **Budget:** at most about +4k tris. Check the bake atlas density for small props, which take the highest density by default.

## Done when
- [x] The `projects` view by day and night shows the glowing screen and a visibly richer interior. Compare side by side.
- [x] Swapping `workshop.screen` to another PNG works without a rebuild of Blender.

## Needs from you
Optional: a PNG you want on the screen. Otherwise I'll make the terminal-style default.

## Log
**2026-12-04 · ready for review**

### What you'll see
- **A retro computer on the bench:**
  - a beige desktop case (floppy slot, a green power light) with a CRT monitor on it
  - the screen is a **real CRT** (the same shader as the arcade): scanlines, curved glass, a soft glow, brightest at night
  - by default it shows a **terminal**: `matthew@workshop ~ $ npm run build`, three green ✓ lines, then `ls projects/` listing your four projects, and a cursor
  - a brass badge and two knobs under the screen, and the keyboard's curly cable
- **A lived-in build space round it:**
  - **Shelves** (right of the tools) holding keepsakes from your projects: a **grass voxel block** (Voxism), a **beacon crystal** that glows teal at night (Stratafall), a **little model of this island** on a display stand, and some books.
  - **Warm light strips** under every shelf. The long one over the tool board lights the tools at night.
  - **A cork board** (left of the tools): notes, a photo, and a blank pink card waiting for the next project.
  - **Blueprints** pinned to both side walls.
  - **An angle-poise desk lamp** with a glowing bulb.
  - **A coil of extension cable** on a hook.
  - **A stool** at the bench.
  - **Two crates** under the bench, one spilling spare parts.
  - **A small oval rug.**
  - **A potted plant** by the front.
- **The `projects` view** is a little closer and lower, so the interior reads with the panel open.

![before and after](img/22-workshop-before-after.jpg)

*Left to right: the `projects` view by day, by night without the panel, the screen close up, and the bench at night.*

![details](img/22-workshop-details.jpg)

*Shelves and keepsakes, the cork board, the floor (rug, stool, crates), and the swap test: a PNG on the screen at night, set in `content.ts` with no Blender run.*

### Changing what's on the screen
In `src/content.ts`, `workshop.screen` is the path of any image in `public/` (PNG, JPG or SVG). It's cropped to fill the 4:3 screen without stretching. To show several, give a list and they take turns every 6 s, like the arcade. Reload to see it; no Blender needed.

### Decisions
- **No PNG from you, so the default is an SVG** (`public/workshop/terminal.svg`, crisp at any size), as the prompt suggested. It lists the four projects from `content.ts`. It's static, so if you rename a project, edit the SVG or swap in your own image.
- **The keepsakes are made-up shapes:** a generic grass block, a crystal, a tiny island. No copied art.
- **The crystal glows cool teal** and keeps its colour at night; the shader only turns warm colours amber. Everything else that glows is warm.
- **Atlas density:** the interior adds about 16 m² of small parts to the shared lightmap atlas, so every object's texel density drops about 3% (the workshop 27.4 → 26.5 texels/m, the arcade 27.2 → 26.4). Giving the interior a lower density of its own would blur the very things the view is for, so I left it.
- **The old computer's colour draws are replayed** so nothing else on the island changes colour (checked by fingerprinting every mesh: only the workshop changed).

### What changed
- **New `blender/lib/workshop_interior.py`:**
  - `computer()`: the case and monitor, the 4:3 bezel and its backing, and `Slot_workshop` at the screen's centre
  - `interior()`: shelves, keepsakes, light strips, cork board, blueprints, desk lamp, cable coil, crates, rug, plant and stool
- **`blender/lib/props.py`:**
  - `workshop()` uses those; the cyan glow box is gone
  - the `projects` view moved closer and lower
- **`blender/lib/arcade.py`:** `stool()` takes a position and a height (the arcade's stool is unchanged).
- **`src/world/Screens.ts`:**
  - the CRT setup and the load-and-crossfade loop are shared by the arcade and the workshop
  - the workshop's screen is 0.363 × 0.273 m, 8 mm out
- **`src/content.ts`:** `workshop.screen`.
- **New `public/workshop/terminal.svg`.**
- **Re-baked:** `src/assets/island/island.glb`, `lightmap_day.webp`, `lightmap_night.webp`.

### Checks
- **Triangles:** the workshop went from 7,668 to 11,316 (+3,648, inside the +4k budget). Its glow parts went from 24 to 92.
- **Asset QA on the workshop:** no new problems.
  - It reports exactly the same 14 coplanar pairs and 5 floating parts as before; all are pre-existing, on the roof battens and eaves.
  - I found and fixed the new ones on the way:
    - the rug layers
    - the blueprint strokes
    - a book
    - the card pins
    - a rug edge sitting on a plank edge
- **On the site, by day and night:**
  - the `projects` view with and without the panel
  - the screen front-on and at an angle (flush, no rim, true proportions)
  - the bench up close
- **The swap test:** a site build with `workshop.screen` pointing at a PNG shows it on the CRT by day and night (last image above).
- **Phones:** the whole workshop shows above the bottom sheet.
- **`npm run qa` (`task22`):** 57 shots, 0 console problems, all budgets pass.
  - Frame p95 was 5.7 ms.
  - Draw calls went from 105 to 106 (the new screen).
  - First load went from 7.34 to 7.49 MB (the lightmaps have more in them); the budget is 7.7.
- **Frame time, alternating the task 21 and task 22 builds:** overview 5.6 / 5.6 ms, then 5.5 / 5.7 ms. No regression.
- I read the diff myself; no review agents.
