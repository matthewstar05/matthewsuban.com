# 10 · Remove the Art tab

**Size:** XS · **Bake:** no · **Depends on:** – · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "get rid of the 'art' section"

## Goal
The music box corner is about music and writing only.

## Prompt
1. Remove `creative.studio.art`, the `Artwork` type, the Art tab and pane in `src/ui/panels.ts` (`creativePanel('studio')`), and the art empty-state text.
2. Rename the label from "Music, words & art" to "Music & words" (`labels.studio` in `src/content.ts`, the simple-page heading in `simplePage()`). Update `studio.blurb` ("Music, words and drawings…").
3. Grep for leftovers (`art`, `drawings`, `public/art`) in `src/`, `index.html` and the README.

## Done when
- [x] The studio panel shows two tabs, music and writing, that still switch correctly. The simple page matches.
- [x] Typecheck is clean, with no dead types.

## Log
**2026-12-03 · ready for review**

### What you'll see
The music box panel is now **"Music & words"**, with two tabs, music and writing. The art tab and its "sketchbook pages coming soon" note are gone, and the blurb reads "Music and words. The quieter corner of the grove." The simple page matches.

![before and after](img/10-before-after.jpg)

### What changed
- `src/content.ts`: removed the `Artwork` type and `creative.studio.art`; renamed `labels.studio` and updated the blurb.
- `src/ui/panels.ts`: removed the art tab and pane. The simple page's heading now comes from `labels.studio`, so the two can't drift apart again.
- Searched `src/`, `index.html` and the README for `art`, `drawings` and `public/art`: nothing left (there was no `public/art/` folder).

### Checks
- typecheck ✅ (no dead types) · build ✅
- `npm run qa` (`task10`): 57 shots, 0 console problems, every budget passes ✅
- Scripted: the panel shows exactly `music` and `writing`, and both switch back and forth. The simple page has the same heading and tabs, its writing tab switches, and it no longer mentions art.
- I read the diff myself; no review agents.
