# 107 · Leaderboards for starlights and pearls

**Size:** M · **Bake:** – · **Depends on:** 98, 104 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add a starlights leaderboard, pearls leaderboard, that you can see if you click on your own currency -> see leaderboard"

## Goal

Two leaderboards, starlights and pearls, open from your own currency counter. They show the top 50 and your place, and only the server can write them, so they can't be faked.

## Prompt

1. **Data.**
   - `/api/save` updates a public leaderboard entry whenever a wallet's lifetime earnings change. Rank on **lifetime earned**, so spending never drops you; record the choice.
   - `GET /api/leaderboard?board=starlights|pearls` returns the top 50 plus the caller's rank (when signed in), cached at the CDN for about 60 s.
   - The browser never writes leaderboard data.
2. **Privacy.**
   - A "show me on the leaderboards" toggle in account settings (on by default, stored in the save).
   - Entries show the profile's display name and picture.
   - The admin can hide an entry.
3. **The panel.**
   - "see leaderboards" in the counter's dropdown (task 104) opens a panel with two tabs.
   - The top three get a podium style (gold, silver, bronze). Your row is highlighted and pinned at the bottom if you're outside the top 50. A quiet "updated just now".
   - Guests can look, with "sign in to join".
   - Desktop and phone, day and night, keyboard and screen reader.

## Done when

- [ ] `scripts/test-leaderboards.mjs` (emulators) covers: ranking; your rank when outside the top 50; the opt-out removing you; an admin hide; the browser's direct writes refused; the cache header present.
- [ ] Screenshots of the panel (desktop and phone, day and night).
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
