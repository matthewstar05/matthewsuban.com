# 115 · A small "!" on things you haven't tried yet

**Size:** M · **Bake:** – · **Depends on:** 9, 113 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "show an ! or something next to all new interactables or something so that people don't miss anything when they first hop on the website (for things with subinteractables, only show the exclamation mark if we're nested into it). Make this intuitive, like it doesn't show while the island is doing it's introduction animation, and the interactables are subtle"
>
> "add periodic bump of the left and right side arrows in cottage if they haven't looked at the todo-list or left-side chat before (this is the "!" equivalent for these things; also do the "!" for cottage interactables too!)"

## Goal

First-time visitors notice everything there is to find. A small, subtle "!" floats by each interactable they haven't tried yet. Things nested inside a place show theirs only once you're in that place. In the cottage, the chat and to-do arrows give a little nudge until they've been opened once.

## Where to start

- **Island hotspots.** `exp.island.hotspots`, the hover labels (`labelFor` in `src/main.ts`), and the idle cue in `src/core/Experience.ts:519-523` that already lifts places one at a time.
- **Nested places.** The Creative Grove's charms (photography polaroids, the studio, the arcade, the instruments, the journal, Selene) appear once you're at the tree.
- **The cottage.** Its things: the `#things` nav and the 3D picks in `src/cottage/main.ts`. The chat's notch (`src/cottage/fireside.ts`) and the right panel's notch (task 113).
- **Not the same thing.** `src/shared/discoveries.ts` counts *secrets*. These markers are about "not opened yet".

## Prompt

1. **A seen-registry.**
   - `src/shared/seen.ts`, stored in `localStorage` as `island-seen-v1`, and copied into the save's meta for accounts.
   - It records which interactables a visitor has opened or used.
   - Each interactable has an id and a `since` version, so a feature shipped later shows "!" to returning visitors too.
2. **On the island.**
   - A small "!" (DOM in screen space, or a sprite) by each top-level interactable not yet seen.
   - Subtle: small, with a soft glow and a gentle bob every few seconds rather than constant motion. It fades with distance.
   - It never shows during the intro, during camera flights, or behind an open panel.
   - Nested items show theirs only while you're in their place. A thing counts as seen once opened or used (the windmill spun, an instrument played).
   - It follows the existing "hints" setting.
3. **In the cottage.**
   - The same marker on its things: cabinet, lifting corner, bookshelf, desk, gramophone, fire, cat, window, door, and presents once task 106 has shipped.
   - If the chat (left) or the right panel has never been opened, its notch arrow gives a gentle bump every 20–30 s, a few times per visit, and stops for good once that side has been opened.
4. **Reduced motion.** Still badges, no bobbing, no bumps.

## Done when

- [ ] `scripts/test-new-markers.mjs` covers: a fresh visitor sees markers only after the intro; opening something clears its marker; nested markers show only inside their place; the cottage's arrow bumps stop once opened; a returning visitor sees only items with a newer `since`.
- [ ] Screenshots of both pages (desktop and phone, day and night).
- [ ] `npm run typecheck` and `npm run build` pass. Frame time is unchanged beyond noise. No console errors.

## Log
