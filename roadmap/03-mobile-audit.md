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
- [ ] Cheap fixes are shipped. Phone screenshots of every view look right.
- [ ] A written recommendation answers your question ("yes, with these limits" or "use X instead"), plus the phone layout rules.
- [ ] Requirements are added to task 9 (section links in the menu) and task 34 (VRAM).

## Needs from you
Open the 👀 preview link on your phone with `?stats` and send a screenshot, or tell me the model. I can emulate, but only a real device shows real speed and memory.

## Log
*(filled in while working)*
