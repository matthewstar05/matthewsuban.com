# 96 · Photography: a full-screen wall of floating polaroids

**Size:** M · **Bake:** – · **Depends on:** 14, 15 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "photography, expand button to the left of the <- back to the grove button that shows way more polaroids, basically as an overlay that covers the whole page with a bunch of the polaroid-esque floating stuff that you see in the UI to the right, automatically resizing and moving each other to stay aesthetic"

## Goal

In the photography view, an expand button to the left of "← back to the grove" opens a full-page wall of polaroids. Every photo in the collection floats gently in a layout that rearranges itself whenever the screen or the set of photos changes.

## Where to start

- `src/ui/panels.ts:90`: the `crumbs` with "← back to the grove". Also the photography panel in `creativePanel('photography')` and its polaroid thumbnails: these are "the polaroid-esque floating stuff in the UI to the right". Find their CSS in `src/styles.css`.
- The photo catalogue: `src/ui/photoSync.ts` (curated photos from Firestore plus the legacy gallery) and `scripts/test-photography-catalog.mjs`.
- Opening a photo: `src/ui/viewer.ts` (task 15).

## Prompt

1. **The button.** An expand button (⤢ "all photos") to the left of "← back to the grove", with the same chip style.
2. **The wall.**
   - A full-page overlay showing every photo in the catalogue (not just the tree's five) as slightly tilted polaroids, in the same style as the panel's.
   - A packed, masonry-like layout that keeps each photo's real shape and never overlaps awkwardly.
   - A gentle idle float. Under reduced motion it holds still.
   - When the window resizes or photos finish loading, the polaroids glide to their new places (FLIP animation).
   - The island is dimmed, blurred and paused behind it, as with the viewer.
3. **Opening photos.** A click opens the existing viewer, navigating the whole set. Closing the viewer returns to the wall.
4. **Leaving.** × or Esc closes the wall. It has a route (`#/creative/photography/all`) so Back works.
5. **Speed.** Thumbnails load lazily with `srcset`. If there are more than about 60 photos, only what's near the viewport is rendered.
6. **Phones.** Two columns, and swipe down to close (task 89's gesture, if it has shipped).

## Done when

- [ ] Screenshots of the wall at desktop sizes and on a phone, day and night, plus a frame strip of the layout re-flowing on resize.
- [ ] Opening a photo from the wall and coming back works. Back closes the wall. Keyboard and screen reader work.
- [ ] `npm run typecheck` and `npm run build` pass. Opening the wall adds nothing to the island's first load. No console errors.

## Log
