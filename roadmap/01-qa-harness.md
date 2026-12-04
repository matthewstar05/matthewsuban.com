# 1 · QA harness: before/after screenshots + performance numbers

**Size:** M · **Bake:** no · **Depends on:** – · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "performance improvements (especially with all the things I'm adding, keep this in mind)" — this is the measuring half; task 34 is the fixing half.

## Goal
One command that photographs every view of the site and records how fast it runs, so each later task can show you real before/after pictures and numbers instead of "looks fine".

## Prompt
Add `scripts/qa.mjs` and an `npm run qa` script.

1. **Run against the production build.** Build, start `vite preview` on a free port, run the shots, stop the server. A `--dev` flag can target an already-running dev server.
2. **Views.** Overview, `about`, `projects`, `contact`, `creative`, and `creative/photography|games|video|studio`, all with `?skip`, plus `#/simple` (full page). For each view, wait until the camera tween finishes (`exp.tweening === false`) and the panel is open, then capture.
3. **Matrix.** Desktop 1440×900 and phone 390×844 (touch, DPR 3, which makes the app choose the `low` tier). Day and night for every view.
4. **Deterministic time of day.** Add a `?time=day|night` URL parameter to `src/world/DayNight.ts` that sets the state instantly with no 4 s tween. It's useful to you too, for sharing links. The harness uses it, so it doesn't have to wait for the tween or depend on the clock (the app picks night between 20:00 and 06:00).
5. **Performance.** On the overview, desktop, and on the photography view, sample for 6 seconds: median and 95th-percentile frame time from `requestAnimationFrame`, plus `exp.renderer.info.render.calls`, `.triangles`, `info.programs.length`, JS heap if available, and `exp.q.tier`. Also record bundle and asset sizes from `dist/` and `public/`.
6. **Output.** `qa/<label>/` holds the PNGs and `perf.json`. `--label` defaults to the short git commit. Write `qa/compare.html`, which puts two labels side by side (`npm run qa -- --compare before after`), so you can open one file to review a task.
7. **Budget.** Commit `qa/budget.json` with today's numbers plus headroom (e.g. frame time p95, draw calls, triangles, JS gzip KB, total asset MB). The script prints a ✅/⚠️ table against it. Everything else in `qa/` is gitignored.
8. **Browser.** Use Playwright driving the installed Google Chrome (`channel: 'chrome'`), so there's no 150 MB browser download. Log `WEBGL_debug_renderer_info` and check it reports the real GPU (Apple M4), not SwiftShader. If headless falls back to software rendering, run headed for the perf pass, because software-rendered frame times are meaningless.
9. Document it in the README.

## Out of scope
Pixel-diff testing (wind and clouds move, so pixels never match exactly). Fixing any performance problem it finds; note them for task 34.

## Done when
- [ ] `npm run qa` produces the full matrix (about 40 PNGs) plus `perf.json` in under about 3 minutes.
- [ ] `qa/compare.html` shows two runs side by side, labelled by view, viewport and time of day.
- [ ] `qa/budget.json` exists and the script reports against it.
- [ ] `?time=night` opens straight into night with no tween. Without it, the app behaves exactly as before.
- [ ] The perf run confirms it's using the hardware GPU.

## Notes and risks
- Playwright's Chrome channel needs Chrome installed (it is). Pin the Playwright version.
- Keep the harness out of the production bundle: it lives in `scripts/` and only reads `window.exp`.
- Frame times from a desktop GPU don't predict phones. Task 3 covers real devices.

## Log
**2026-12-03 · approved and shipped**

What changed:
- `scripts/qa.mjs` + `npm run qa`: builds, serves `dist/`, and photographs 9 island views × desktop/phone × day/night, plus the simple page (38 shots in about 65 s, run in parallel). Then it measures performance on its own in a second Chrome with vsync off. A full run takes about 1.5 minutes.
- Each run writes `qa/<label>/` (screenshots, `perf.json`, an `index.html` contact sheet). `--compare a b` writes `qa/compare.html` with a metrics table (with changes) and every view side by side.
- `qa/budget.json`: limits checked on every run. The command exits non-zero on a blown budget or a console error or warning.
- `?time=day|night` (`src/world/DayNight.ts`) pins the time of day with no tween. Same code, one bug fix: a site loaded at night never got the `body.night` class, so the HUD kept its day styling until you toggled. It now gets the class at start.
- README section "Checking a change". Playwright pinned at 1.65.2, driving the installed Chrome (no browser download).

Baseline numbers (M4 Pro, desktop 2×, high tier, vsync off):

| | overview | photography |
|---|---|---|
| fps / p95 frame | 218–220 fps / 5.4–6.0 ms | 317–320 fps / 4.4–4.6 ms |
| draw calls / triangles | 103 / 815k | 61–62 / 642–651k |
| first load | 6.95 MB (10 files) | |
| JS | 879 KB (233.5 KB gzip) | |

Noise between identical runs: fps ±2%, p95 ±0.6 ms, and the load time ("ready ms") varies a lot, so it isn't budgeted.

Departures from the prompt, on purpose:
- Screenshots are JPEG (quality 88), not PNG: 8.5 MB per run instead of about 100 MB, and still sharp enough to judge.
- Frame times come from Chrome with vsync and the 60 fps cap off. With them on, every run read a flat 60 fps / 16.7 ms and would have hidden any regression.
- The only console message filtered out is Chrome's "AudioContext was not allowed to start". `?skip` presses enter from script; a real click doesn't trigger it.

Already useful: the baseline shows the mailbox lantern filling the night contact view (task 16), and the phone photography camera sitting inside the tree trunk (added to the parking lot).

Checks: typecheck ✅ · build ✅ · `npm run qa` all budgets ✅, 0 console problems · I read the diff myself; no review agents (the harness itself is what was tested, end to end).
