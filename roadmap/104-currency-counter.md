# 104 · Pearls and starlights at the top right

**Size:** M · **Bake:** – · **Depends on:** 50, 98, 99 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Currency counter at the top right (think gacha game currency except you can't top up) has pearls, and starlights currency amounts, greyed out if not logged in, click to login"

## Goal

A small counter at the top right of the island and the cottage shows your pearls and starlights, like a gacha game's currency bar, minus any way to buy more. Signed out, it's greyed and a click signs you in. Signed in, it's in full colour and comes alive when you earn something.

## Where to start

- The island HUD's top right, `index.html` (the account bubble `.icon-btn` around line 82, then ☰), and `src/shared/islandProfile.ts`. The cottage's `.hud-right` (`cottage/index.html:39-52`).
- The save: `src/shared/save.ts` (`subscribeSave`, the `island-save-changed` event) from task 98.

## Prompt

1. **The counter.** A pill left of the account bubble with two entries, each a small pearl or star icon and an amount in compact form (1.2k). No "+" button.
2. **Signed out.** Greyed and desaturated, showing the guest's local amounts, with a tooltip "sign in to keep these". A click starts Google sign-in, which goes through task 99's flow.
3. **Signed in.** Full colour. When an amount changes, the number counts up and pops. When something earns currency on screen, a small icon flies from that spot into the counter (none under reduced motion).
4. **The dropdown.** A click while signed in opens a small dropdown: both balances, "where they come from" (filled in by task 105), and "see leaderboards" (hidden until task 107).
5. **Fit.**
   - It fits beside the other HUD buttons at 360 px wide and in landscape, and never collides with the music dock.
   - It suits day, sunrise, sunset and night.
   - It renders from the local save at once. Signed-in values arrive once Auth has settled.
   - The island's first load stays free of Firebase.

## Done when

- [ ] Screenshots of both pages, signed out and signed in, desktop and 360 px phone, day and night.
- [ ] A test (emulators) covers: greyed signed out; a click opening sign-in; the values updating when the save changes; the dropdown working by keyboard.
- [ ] `npm run typecheck` and `npm run build` pass. The first-load bundle change is recorded. No console errors.

## Log
