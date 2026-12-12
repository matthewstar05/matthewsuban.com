# 68 · Lifting log polaroid gallery frames with hover expand and zoomable photo viewer

**Size:** M · **Bake:** no · **Depends on:** 15, 47 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "In the lifting log, instead of just taking the images from hevy and slapping them on there, can you do something like the polaroids page, where there are picture frames that expand on hover and clicking on them focuses the image where I can zoom in and stuff? Feel free to reuse a lot of the code for that but I just want the pictures part of the hevy post to be much more aesthetic."

## Goal

Render Hevy workout photos in `src/cottage/liftingCard.ts` inside tilted matte polaroid picture frames (matching `.masonry` from `src/styles.css` / `src/ui/panels.ts`) that straighten and expand smoothly on hover/focus, and open the zoomable, pannable polaroid viewer (`src/ui/viewer.ts`) when clicked.

## Prompt

1. **Polaroid frames (`src/cottage/liftingCard.ts`, `src/cottage/liftingCard.css`).**
   - Wrap workout images in interactive tilted polaroid `<figure>` cards (`padding: 0.45rem 0.45rem 1.05rem`, warm cream card, soft shadow, subtle tilt `--tilt`, workout name / date caption underneath), expanding smoothly (`rotate(0) scale(...)`) on hover/focus with keyboard-accessible `<button type="button">` triggers. Respect `prefers-reduced-motion`.
2. **Reuse the zoomable polaroid viewer (`src/ui/viewer.ts`, `src/ui/viewer.css`, `src/cottage/cottage.css`).**
   - Open `Viewer` lazily on demand when a lifting photo is clicked, using natural image dimensions (`naturalWidth`/`naturalHeight`, updated once loaded) so images never stretch or crop inside the focus viewer.
   - Support wheel/pinch/double-click zoom, drag-to-pan, prev/next across that workout's (or loaded workouts') photos, Escape closing only the viewer (not the lifting card or room), and returning focus to the clicked polaroid. Hide cottage HUD/docks cleanly while `body.viewing` is active.

## Done when

- [x] Workout photos render as tilted polaroid frames that expand on hover/focus and open the zoomable viewer on click.
- [x] Keyboard navigation (Tab, Enter/Space, `+`/`-`/`0`, arrows, Escape) and screen-reader labels work cleanly without overlapping the cottage HUD.
- [x] Typecheck and build pass with zero console errors.

## Log

- **Done:** Replaced raw `<img>` attachments in `src/cottage/liftingCard.ts` and `src/cottage/liftingCard.css` with tilted cream `.lift-polaroid` frames (clean blank polaroid borders without repeating the workout title/date), hover/focus straighten + scale animations (honoring `prefers-reduced-motion`), and lazy-loaded zoomable focus viewer integration.
- **Shared viewer updates:** Extended `src/ui/viewer.ts` (`closeOnEscape`, `setPhotos()`, `destroy()`, natural-dimension `load` re-layout, single-photo prev/next button disabling), updated `src/ui/viewer.css` (`body.viewing` cottage UI fade-out and `body.night` contrast tokens), and updated `src/cottage/main.ts` `overlayOpen()` so `Escape` closes only `.viewer` while keeping `#card.lifting-open` open.
- **Verified:** `npm run typecheck && npm run build`; Playwright (`channel: 'chrome'`) on `/cottage/` desktop (`1440×900`) and phone (`390×844`) verified `"v4's got nothing on me"` climbing polaroid tilt, hover expand, Viewer open + zoom, `Escape` closing only `.viewer` while returning focus to `.lift-polaroid-btn`, and zero lifting/viewer console errors (inspected screenshots with `read_file`).
