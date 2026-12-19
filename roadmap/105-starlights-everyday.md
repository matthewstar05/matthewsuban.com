# 105 · Starlights for visiting, staying in the cottage, chess and fishing

**Size:** M · **Bake:** – · **Depends on:** 98, 101, 104 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "starlights for going on the website every day (award starlights 10 seconds after a page visit if it's a new day and the starlights are unclaimed), fishing, chess, spending time in the cottage (1/min or something)…"

## Goal

Starlights come from showing up and playing: a daily gift 10 seconds into the first visit of the day, one a minute in the cottage, chess games against Matthew, and fishing milestones. The server checks every one.

## Prompt

1. **Daily.** Ten seconds into a visit to the island or the cottage (with the tab visible), if today's starlights are unclaimed, claim them: `act({ type: 'claim', key: 'daily' })`. A small celebration shows ("+10 ✦ daily starlights") and the stars fly into the counter. Task 98's period rules apply: local date, plus a minimum gap enforced by the server.
2. **The cottage.** One starlight for each full minute in the cottage while the tab is visible and the visitor has done something in the last ~10 minutes, up to a daily cap (start at 60). The server accepts these at least ~55 s apart and enforces the cap.
3. **Chess.** Finishing a game against Matthew earns a few starlights for a win, fewer for a draw, and one for playing. Use the existing chess finish hook. Task 98's chess limits apply.
4. **Fishing.** The first catch of each species earns starlights by stars (for example 2★ 1, 3★ 2, 4★ 5, 5★ 15, 6★ 50), plus a small daily first-catch bonus.
5. **Numbers.** Every amount lives in the economy table. The counter's dropdown gets a short "where starlights come from" list.
6. **Guests.** Guests earn too, locally, shown greyed. Task 98's import caps apply when they sign in.

## Done when

- [ ] `scripts/test-starlights.mjs` (emulators, fake clock) covers: the 10 s daily claim; rollover at midnight; a time-zone change not giving a second claim; the cottage minute cap and spacing; chess spam refused; first-catch bonuses once per species.
- [ ] Screenshots of the celebrations (desktop and phone, day and night).
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
