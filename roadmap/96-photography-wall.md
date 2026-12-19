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

- [x] Screenshots of the wall at desktop sizes and on a phone, day and night, plus a frame strip of the layout re-flowing on resize.
- [x] Opening a photo from the wall and coming back works. Back closes the wall. Keyboard and screen reader work.
- [x] `npm run typecheck` and `npm run build` pass. Opening the wall adds nothing to the island's first load. No console errors.

## Log

### 2026-12-19 · Antigravity

- **Changed.**
  - Added an **all photos** expand button (inline diagonal-expand icon, same `chip soft` style) to the left of `← back to the grove` in the photography panel (`src/ui/panels.ts`, `src/styles.css`, `src/content.ts`). `.crumbs` now wraps cleanly and reserves space for the panel close button on phones.
  - Added a lazy-loaded full-screen polaroid wall (`src/ui/photoWall.ts`, `src/ui/photoWall.css`) at `#/creative/photography/all` that displays every published photo in a packed masonry layout, keeping each photo's real aspect ratio with slight deterministic tilts, cream paper frames, captions/notes, and a gentle GPU-composited idle float.
  - Extended `src/ui/photoSync.ts` with `loadAllPublishedPhotos(signal?)`, sharing `parseDocs` with `loadPublishedPhotos()` so the wishing tree and right panel stay capped at the top 5 while the wall fetches all pages (`pageSize=100`, `nextPageToken` loop, client-side `order` sort) only when opened. Captured `localSeed` at module load so local 5-photo variants stay intact after boot sync.
  - Layout reflow uses FLIP Web Animations on window resize (`1920px` → 5 cols, `1440px` → 4 cols, `980px` → 3 cols, `≤760px` → 2 cols) and when late images load with a different natural aspect ratio. First row places curated items left-to-right; subsequent photos pack into the shortest column.
  - Speed: thumbnails use `loading="lazy"`, responsive `srcset` / `sizes` (exact width descriptors for multi-variant photos), and viewport window virtualization past 60 photos (keeping the focused card mounted so keyboard focus never drops on scroll).
  - Accessibility, viewer handoff, and chrome: modal dialog with `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, live count announcement, Tab focus trap, visible focus rings, and `inert` background handling (`#hud`, `#panel`, `#back`). Opening a photo uses `#/creative/photography/all/<n>` over the full wall collection; closing via `Escape`, `×`, swipe down, or Back returns to the wall with focus on the last viewed polaroid. Both overlays share `syncPhotoPause` so the island stays paused across wall ↔ viewer transitions and resumes when both close.
  - Reduced motion disables idle float and FLIP glide (snapping layouts and closing immediately without flick/spring). Low graphics tier (`data-tier="low"`) disables idle float, softens backdrop blur, and scales FLIP/swipe durations.
  - Phones (`≤760px`): two-column layout with a visual pull handle and scroll-safe swipe-down-to-close from the top or header (mirroring task 89's `10px` axis lock, `25%` / `210px` distance, and `0.5 px/ms` flick thresholds).

- **Decisions.**
  - Used `#/creative/photography/all/<n>` for photos opened from the wall (while keeping `#/creative/photography/<n>` for the 5 tree polaroids) so deep links, refreshes, and Back navigation stay inside the full-wall context without changing `viewer.ts`.
  - Kept warm cream polaroid paper frames at night with moonlit blue-glass header/close chrome (matching `viewer.css`) so photographs remain crisp and high-contrast over the dimmed night island.
  - Added a read-only `nextPageToken` loop and omitted Firestore `?orderBy=order` in `loadAllPublishedPhotos` so documents without an explicit `order` field are still included and sorted client-side.

- **Screenshots.**

  | View | Capture |
  | --- | --- |
  | Desktop 1440×900 (day & night, 12 photos) | [96-wall-desktop-day-night.jpg](img/96-wall-desktop-day-night.jpg) |
  | Phone 390×844 (button, 2-col day, mid swipe-down, night) | [96-wall-phone-day-night.jpg](img/96-wall-phone-day-night.jpg) |
  | Resize FLIP reflow strip (1440 → 980 → 640 → 1920) | [96-wall-reflow-strip.jpg](img/96-wall-reflow-strip.jpg) |
  | Expand button & viewer round-trip (`6 / 12`) | [96-wall-button-and-viewer.jpg](img/96-wall-button-and-viewer.jpg) |

- **Site performance.** `photoWall` (`6.27 KB` JS / `2.39 KB` CSS gzip) loads only when `#/creative/photography/all` opens; first-load isolation check confirmed neither the chunk nor `pageSize=100` fires on island boot.

  | Metric | Task 95 | Task 96 | Budget |
  | --- | ---: | ---: | ---: |
  | Overview frame p95 | 5.9 ms | 5.8 ms | 7.5 ms |
  | Photography frame p95 | – | 4.9 ms | – |
  | Draw calls | 126 | 126 | 130 |
  | Triangles | 753,798 | 753,798 | 860,000 |
  | Site JavaScript, gzip | 430.5 KB | 437.9 KB | 535 KB |
  | First-load transfer | 11.21 MB | 12.62 MB | 5.8 MB |
  | Ready | 986 ms | 1,417 ms | 1,900 ms |
  | Console problems | 0 | 0 | 0 |

- **Verified.**
  - `npm run typecheck` and `npm run build` passed.
  - `node scripts/test-photography-catalog.mjs` passed (tree & 5-photo panel regression intact).
  - `node scripts/test-photo-wall.mjs --shots --live` passed with zero console issues: first-load isolation, button placement & chip style beside `← back to the grove`, 5/4/3/2-column responsive layout & zero overlaps/overflow (`1920px` down to `320px`), `srcset`/`sizes`/`loading="lazy"`, idle float on desktop high tier, FLIP resize animations, late aspect-ratio load reflow (`1.5 → 0.5`), low tier & reduced motion, 90-photo pagination & virtualization (`17` top / `16` bottom mounted), Tab focus trap, viewer round-trip (`6 / 12` → `ArrowRight` → `Escape` focus return), Back/Escape/× closing, cold deep link `#/creative/photography/all/6`, CDP phone swipe-down (scrolled drag doesn't close, short pull springs back, long pull closes), and live public Firestore check (`6 photos, 6 cards, 4 cols`, zero broken images).
  - `npm run qa -- --only overview,photography` passed every budget except the pre-existing `firstLoadTransferMB` warning (`12.62 MB` vs `5.8 MB`, opening MP3 inside the intro window, same as tasks 80 & 87–95; `0` console problems).
- **Still open.** Preview review. Pre-existing `firstLoadTransferMB` warning remains. Note: one unused string key `creative.photography.wall.swipeHint` sits in `src/content.ts`.
- **Review.** I read the task diff once after passing tests and skipped a separate review.

### 2026-12-19 · Claude (follow-up, `3e0a836`)

- **Changed.** Uploaded photos (Firebase Storage) now load in the full-screen viewer, and the wall is more compact and starts at the top.
- **Checked.** `npx tsc --noEmit`, `npm run build`, and `scripts/test-photo-wall.mjs` against the built preview, all passing with no console problems; screenshots on desktop and phone, day and night.
