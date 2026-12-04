# 3 · Mobile audit: does it run on phones, and what to fix

**Size:** M · **Bake:** no · **Depends on:** 1 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "mobile considerations (is this even runnable on mobile? if not what's a good alternative here)"

## Goal
A clear answer to "does the island work on phones?", backed by measurements on a real phone, with the cheap problems fixed now and a decision recorded for how every later UI task treats phones.

## Prompt
1. **What exists today:** phones get the `low` tier (`src/core/quality.ts`: 6k grass clumps, 0.42× leaves, no MSAA, a 1.6 MP pixel cap), adaptive resolution in `Experience.adapt()`, a bottom-sheet panel under 760 px, and `#/simple` as a fallback.
2. **Add a `?stats` overlay** (tiny, dev-only unless the parameter is present) showing fps, tier, pixel ratio, draw calls and the GPU name. That way you can open the site on your own phone and read the numbers.
3. **Audit on real conditions:**
   - **First load:** about 7 MB of model, lighting and JS. Time it on simulated 4G.
   - **GPU memory:** two 4096² lightmaps are about 170 MB of GPU memory with mipmaps. That's a crash risk on older iPhones, so note it for task 34's KTX2 work.
   - **Touch:** hover labels never appear on touch, so tapping must work on the first tap. Are hotspots big enough?
   - **Navigation:** `.hud-nav` is hidden under 760 px, so phone users have no section links at all. This must be solved by task 9's menu, so record it as a requirement there.
   - **Safe areas and notches, and landscape orientation.**
   - **The intro:** does the 5-second fly-in feel long on a phone?
4. **Fix the cheap issues now:** tap targets, safe-area padding, the hint text ("drag to look around · click anything that glows when you hover" should say "tap" on touch), and anything that's simply broken.
5. **Decide the fallback strategy** and write it into this task's Log:
   - When to auto-offer the simple page, based on WebGL capability, device memory and a measured first-second fps.
   - Whether a "lite island" is needed (static pre-rendered views).
   - What the phone layout rules are for panels and overlays, which every later task follows.

## Out of scope
The menu itself (task 9). Texture compression (task 34). Rebuilding layouts beyond the cheap fixes.

## Done when
- [ ] Results from at least one real phone (yours) and the emulated matrix from task 1 are in the Log: load time, fps, memory, and what broke.
- [x] Cheap fixes are shipped. Phone screenshots of every view look right.
- [x] A written recommendation answers your question ("yes, with these limits" or "use X instead"), plus the phone layout rules.
- [x] Requirements are added to task 9 (section links in the menu) and task 34 (VRAM).

## Needs from you
Open the 👀 preview link on your phone with `?stats` and send a screenshot, or tell me the model. I can emulate, but only a real device shows real speed and memory.

## Log
**2026-12-03 · approved and shipped (numbers from a real phone still to come: open `https://matthewsuban-com.vercel.app/?stats` on your phone)**

**The answer: yes, the island runs on phones, with two limits.** The first load is about 7 MB (roughly 10 s on 4G before you can step in). It uses about 190 MB of GPU texture memory, enough to get the tab reloaded on older iPhones. The lightmap part of task 34 fixes both, and I'd move it up. A separate "lite island" isn't needed.

### What I measured (emulated in Chrome; only your phone can show real speed and memory)
| | phone 390×844 | small Android 360×780 | phone on its side 844×390 | iPad 820×1180 |
| --- | --- | --- | --- | --- |
| Quality tier | low | low | low | low (coarse pointer) |
| Pixel ratio (cap 1.25) | 1.24 | 1.24 | 1.24 | 1.24 |
| Texture memory | ~187 MB | ~187 MB | ~187 MB | ~187 MB |
| Render targets | 12 MB | 10 MB | 12 MB | 34 MB |
| Console errors | 0 | 0 | 0 | 0 |

- **Texture memory** comes from the two 4096² lightmaps (85 MB each with mipmaps) and two 1600×938 arcade screenshots (8 MB each).
- **First visit on 4G** (9 Mbps, 150 ms latency, 4× slower CPU, empty cache):
  - the loader shows at 0.65 s
  - "step onto the island" is ready at **9.6 s**
  - the intro takes 7.3 s (a 5.2 s fly-in, plus settling on the slowed CPU)
- **Frame rate:** emulation runs on this Mac's GPU, so its fps means nothing for a phone. `?stats` is there to read it on a real one.
- **Tap targets:**
  - 13 controls were under 44 px. The smallest was the "← the creative grove" link, at 16 px tall.
  - On the overview, the mailbox is 39 px wide. In landscape it's 25 × 45 px.
  - The charms are 25–36 px, but tapping one from afar goes to the tree first, which is fine.
- **What was broken:**
  - **Phone close-ups hid their subject.** In photography the camera sat inside the trunk. Every other view put the subject at the sheet's edge, because the sheet covered 72% of the screen.
  - **No safe-area padding,** even though `viewport-fit=cover` was on.
  - **Browsers with only WebGL 1 hung.** They passed the WebGL check, then froze on the loader, because three.js needs WebGL 2.
  - **A lost GPU froze the canvas** with no message.
  - **The hint said "click … when you hover"** on touch screens.
  - **On a phone held sideways, the panel covered half of the section links.**
- **The intro** (5.2 s) is fine as a first impression on a phone. It can't be skipped, though; see the parking lot.

### What changed
- **`?stats` overlay** (`src/ui/stats.ts`, loaded only when the parameter is present). It shows fps, slowest frame, tier, pixel ratio, drawing-buffer size, draw calls, triangles, textures, JS heap (Chrome only), GPU name and RAM (Chrome on Android only).
- **Phone close-ups:**
  - On small screens (width < 760 or height < 500), `main.ts` passes `exp.flyTo` the part of the screen the UI leaves uncovered.
  - `Experience.fitInto()` backs the camera off along the authored view until the desktop framing fits that area. If a trunk or canopy is in the way, it tries the view tilted up or swung sideways.
  - A lens shift (`camera.setViewOffset`) puts the subject in the middle of the uncovered area, so dragging still orbits around it.
  - Rotating the phone re-fits the view.
  - The desktop path is unchanged: the about-view camera pose matches the old formula to three decimals.
- **Bottom sheet:** 60 dvh instead of 72 vh. The separate back button is hidden on phones, because the sheet's × does the same thing.
- **Safe areas:**
  - The HUD, hint, back button, panel, lightbox close button, simple page, notices and stats all pad by `env(safe-area-inset-*)`.
  - Checked with a notch emulated: 59 px on the left and right, 21 px at the bottom.
- **Touch:**
  - The hint reads "drag to look around · tap a place to visit it" on devices without hover.
  - Dragging a finger no longer triggers hover labels, highlights or sounds.
  - A tap that misses looks for a hotspot within 22 px. A tap 28 px right of the mailbox's centre hit nothing before; now it opens Contact.
  - On touch screens, every hit area is at least 44 px. Icon buttons grow to 44 px; chips, tabs and small links get a larger invisible hit area and look the same.
- **Phone held sideways:** the section links fade out while a panel is open.
- **Fallbacks:**
  - No WebGL 2, or any error during start-up → the simple page.
  - GPU lost → a notice with "Reload" and "simple version".
  - Under 22 fps for 4.5 s with the resolution already at its floor → a notice offering the simple version, once per visit.
- **QA:**
  - A third viewport, `landscape` (844×390), so every later task checks phones held sideways. That makes 57 shots per run.
  - `npm run qa` now prints Vite's error when the preview server can't start.

### Fallback strategy
1. **The site can't run the island** (no WebGL 2, or start-up fails): switch to the simple page automatically. *Done.*
2. **The device is slow:** offer the simple page, never force it. *Done,* with the threshold above. I don't use `navigator.deviceMemory`: only Chrome exposes it, and a 4 GB phone runs the low tier fine.
3. **The GPU is lost:** explain what happened and offer reload or the simple version. *Done.*
4. **No "lite island" of pre-rendered stills.** Revisit only if, after task 34, a real phone runs the low tier under about 30 fps.
5. **GPU memory and download size:** task 34. Requirements are added there.

### Phone layout rules (every later task follows these)
1. "Phone" means width < 760 px (bottom sheet) or height < 500 px (phone held sideways, side panel). Check the `phone` and `landscape` shots in `npm run qa`.
2. On phones, panels are bottom sheets, 60 dvh tall, scrolling inside, with the × as the only close control. Use `dvh`, not `vh`.
3. A new close-up goes through `exp.flyTo(id, done, freeFrame())`, and its phone shot must show the subject above the sheet.
4. Anything pinned to a screen edge pads with `env(safe-area-inset-*)`.
5. On touch screens, every hit area is at least 44 × 44 px (an invisible `::after` is fine). 3D objects get the 22 px tap slop automatically through `pickAt()`.
6. Nothing exists only on hover. Every hover label, glow or tooltip has a tap or always-visible equivalent, and hint text says "tap" under `(hover: none)`.
7. On phones, overlays (viewers, minigames, chat) are full-screen, with the close button top-right inside the safe area. Escape and back close them.
8. Text inputs use at least a 16 px font; below that, iOS zooms the page. This matters for the chat, forum and diary tasks.
9. Every new effect needs a low-tier version (off, fewer or smaller) that keeps the phone shot within budget.
10. *(Added in task 9.)* The HUD row (name, day/night, section links, menu) is never covered. Wider than 760 px, the side panel starts below it, so the old "section links fade on a sideways phone" rule is gone. On phones the menu is the only way to the sections. New menu entries go in `#menu` as `role="menuitem"`.

### Departures from the prompt
- **No real-phone numbers yet,** because you deferred that. The first checkbox stays open. Once this is live, open `https://matthewsuban-com.vercel.app/?stats` on your phone and send a screenshot or the phone model.
- **I used a lens shift instead of lowering the look target** (the old approach). It keeps orbiting centred on the subject and needs no per-view tuning.
- **The qa budget reported frame p95 at 8.5 ms (max 7.5). That's machine load, not this change.**
  - Running the task 2 and task 3 builds alternately gave the same overview p95: 8.8 and 8.6 ms for task 2, 8.6 and 8.7 ms for task 3.
  - The Mac was busier than for earlier runs: Safari's GPU process and Arc were both rendering.
  - I didn't raise the limit.
- **Desktop screenshots differ from task 2 by up to about 10% of pixels.** The cause is the island's slow bob (±0.22) caught at different moments; the camera pose is identical. Parked: freeze the bob for QA shots.

Checks:
- typecheck ✅ · build ✅
- `npm run qa` (`task3`): 57 shots, 0 console problems ✅. Budget ⚠️ frame p95, because of machine load (see above).
- Targeted checks ✅: first tap, near-miss tap, finger drag, GPU loss, notch, rotation.
- I read the diff myself. No review agents, because the checks cover the change.
