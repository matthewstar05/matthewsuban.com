# 111 · A prettier account overview around your picture

**Size:** M · **Bake:** – · **Depends on:** 50, 104, 107, 109, 110 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "more aesthetic island-account overview with pfp; make it so that when I click my profile picture (when I'm signed in), I see a more aesthetic UI that has my PFP focused into it, and then when this is expanded, replace where my old pfp used to be with a down arrow in that bubble). Just make this UI more aesthetic and synced with all of the previous features I talked about."

## Goal

Clicking your picture opens a lovely account card with your picture as its centrepiece. While it's open, the bubble you clicked shows a ▾. The card pulls together everything from the recent tasks: currencies, fishing, chess, secrets, leaderboards, settings.

## Where to start

- `src/shared/islandProfile.ts` and `islandProfile.css`: the bubble and today's card (totals, sign in and out, forum, privacy and account).
- The cottage's `#cottage-account-root`.

## Prompt

1. **The signed-in card.**
   - Your picture is the hero: a large circle with a soft glowing ring, your name beneath, "here since <month year>".
   - A row of stats: starlights, pearls, fish species (x / N), chess wins, secrets found.
   - Shortcuts:
     - leaderboards (107)
     - the tackle shack (102)
     - settings and account (109)
     - "change picture" (110)
     - the forum
     - sign out
2. **Motion.**
   - On open, your picture flies from the bubble into the card (a shared-element FLIP), and the bubble turns into a ▾ chevron.
   - On close, both reverse.
   - Esc or a click outside closes it. Under reduced motion it fades.
3. **Signed out.** The bubble opens a sign-in card saying what signing in gives you: keeping progress, the leaderboards, the chat.
4. **Fit.** The island and the cottage share it. On phones it's a sheet from the top right. Day, sunrise, sunset and night.

## Done when

- [ ] Screenshots, signed in and out, of both pages (desktop and phone, day and night), and a frame strip of the open and close.
- [ ] Keyboard: Enter opens, Tab moves through the shortcuts, Esc closes and returns focus.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
