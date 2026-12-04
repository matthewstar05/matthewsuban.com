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
- [ ] The studio panel shows two tabs, music and writing, that still switch correctly. The simple page matches.
- [ ] Typecheck is clean, with no dead types.

## Log
*(filled in while working)*
