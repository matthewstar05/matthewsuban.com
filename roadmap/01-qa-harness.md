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
*(filled in while working)*
