# 88 · Fragrance cabinet on phones: the bottle panel shows everything

**Size:** S · **Bake:** – · **Depends on:** 64, 73, 76, 77 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "mobile -> this bottle is buggy right now, where a bunch of info isn't showing, etc. debug mobile in the fragrance cabinet. (small UI)"

## Goal

On a phone, a bottle's "This bottle" panel shows everything the desktop shows, readable and tappable, in a layout made for a small screen.

## Where to start

- `src/cottage/fragrances.ts` (the detail panel, "my take", and the admin editor from task 77) and `src/cottage/fragrances.css`.
- `src/cottage/BottlePreview.ts` (the 3D close-up), the narrow-screen framing in `src/cottage/main.ts` (around line 456), the bottom navs `#rooms` and `#things`, and the plain collection page `src/cottage/collection.ts`.

## Prompt

1. **Audit.** Check 360×640, 390×844, 412×915, 430×932 and landscape 844×390, in Playwright's WebKit (close to iOS Safari) and in Chromium with phone emulation. List every field the desktop panel shows:
   - name and house
   - year and concentration
   - size and price (or the reason there's none)
   - the notes pyramid and accords
   - your rating, rank and review
   - links
   - the admin editor

   Mark which are missing, clipped, hidden behind the navs or the home indicator, or unreachable by scrolling.
2. **Find the causes.** Possible ones: `overflow: hidden`, `100vh` where `100dvh` is needed, media queries hiding things, missing safe-area padding, scroll locking, or the sheet's height fighting the 3D preview.
3. **Fix.** Give the panel a phone layout that scrolls inside its sheet. Text is at least 14 px and tap targets at least 44 px. The 3D preview stays usable without covering the details.
4. **A test** that opens several bottles (one with every field, one with no price, one with your review) at each size, and checks that every desktop field's text is visible or reachable by scrolling.

## Done when

- [ ] Screenshots at each size show every field.
- [ ] The test passes in WebKit and Chromium. `scripts/test-cottage-admin.mjs` still passes.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
