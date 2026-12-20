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

- [x] `scripts/test-leaderboards.mjs` (emulators) covers: ranking; your rank when outside the top 50; the opt-out removing you; an admin hide; the browser's direct writes refused; the cache header present.
- [x] Screenshots of the panel (desktop and phone, day and night).
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

**2026-12-19 · Codex**

Added two boards to the currency menu on the island and in the cottage. The simple page has the same panel. Visitors can see the top 50, switch currencies with the arrow keys, and close the panel with Escape. The first three places have gold, silver and bronze rows. Signed-in visitors get a highlighted row, pinned below the list when they place outside the top 50.

**Decisions**

- Rank by lifetime earnings on the active account save. Spending never lowers the score. Equal totals sort by descending account ID for a stable order. Each board starts listing an account after it earns that currency. Existing saves join when they first sync. Guest imports follow the existing save validation and earning caps.
- The save API updates the board in the same transaction as earnings or visibility changes. The default-on account preference follows the account through save switches. Admins can hide a listed player from both boards, and earning or opting back in leaves the moderation decision in place. Account deletion removes the entry.
- The leaderboard API reads current public profile names and pictures. Guest responses are cacheable for 60 seconds. Personalized requests use a separate URL variant and private no-store headers. Guests can see an opted-out or hidden row until a previously cached guest response expires. [Vercel CDN cache behavior](https://vercel.com/docs/caching/cdn-cache)
- Task 104’s guest counter opened Google sign-in directly. It now opens the wallet so guests can reach the boards, with sign-in available from the wallet and the boards.

**Verified**

- The leaderboard emulator suite covers both rankings, ties, spending and earning, a place outside the top 50, persistent opt-out, admin hide, rejected direct writes and public/private cache headers.
- Browser checks cover the settings switch, guest browsing, Tab, arrow keys, Escape and focus return, and accessible tab, list and rank announcements. The island, cottage, account settings and simple page passed with a clean browser console.
- Typecheck, build, and the currency-counter and save emulator suites passed. The build check found zero Firebase SDK modules in the island's initial static bundle.
- Read the diff once after the tests. No separate review pass.

[Before Task 107](img/107-before.jpg) shows the signed-in wallets, account page and simple page. The screenshots below use emulator accounts.

| View | Desktop | Phone |
| --- | --- | --- |
| Island, day | [View](img/107-island-desktop-day.jpg) | [View](img/107-island-phone-day.jpg) |
| Island, night | [View](img/107-island-desktop-night.jpg) | [View](img/107-island-phone-night.jpg) |
| Cottage, day | [View](img/107-cottage-desktop-day.jpg) | [View](img/107-cottage-phone-day.jpg) |
| Cottage, night | [View](img/107-cottage-desktop-night.jpg) | [View](img/107-cottage-phone-night.jpg) |
| Account settings | [View](img/107-account-desktop.jpg) | [View](img/107-account-phone.jpg) |
| Simple page, guest | [View](img/107-simple-desktop-guest.jpg) | [View](img/107-simple-phone-guest.jpg) |

**Still open** Preview review with real Google sign-in and the live CDN.

**2026-12-19 · Antigravity**

Picked up Codex’s staged task 107 changes on `248e446` (after tasks 80–106 were approved) and reviewed the full diff and all screenshots. All implementation files were sound, so I kept them as written, re-ran typecheck, build, the three emulator suites (`test-leaderboards.mjs --shots`, `test-currency-counter.mjs`, `test-save.mjs`), and site QA on the current base, and visually checked the refreshed island screenshots (which now include the updated task 85 music player with zero overlap).

#### Performance

Chrome on Apple M4 Pro, high graphics at 1440 × 900 (`qa/t107-rebased`, base `248e446`).

| Overview | Task 106 | Task 107 | Budget |
|---|---:|---:|---:|
| Frame p95 | 9.3 ms | 8.2 ms | 7.5 ms |
| Draw calls | 130 | 130 | 130 |
| Triangles | 754,018 | 754,018 | 860,000 |
| Island JavaScript, gzip | 500.8 KB | 501.8 KB | 535 KB |
| First-load transfer | 8.38 MB | 8.38 MB | 5.8 MB |
| Ready | 1,020 ms | 1,067 ms | 1,900 ms |
| Console problems | 0 | 0 | 0 |

- The leaderboard panel itself is lazy-loaded (`leaderboards` chunk `2.52 KB` gzip JS, `1.23 KB` gzip CSS). Asset totals stayed at `5.98 MB` models and `21.51 MB` images. The `1.0 KB` gzip increase over task 106 includes tasks 85, 93 and 96 merged in `248e446` alongside the currency-menu hook. CSS total is `44.2 KB` gzip.
- The `frameP95Ms` (`8.2 ms`, lower than task 106's `9.3 ms`; Codex's paired `b3e690f` baseline read `7.9 ms`) and `firstLoadTransferMB` (`8.38 MB`, identical to task 106 from the opening audio track) warnings are pre-existing. Budgets are unchanged.
- Read the staged diff once after the checks passed. No separate review agent.

**Still open** Preview review with real Google sign-in and the live CDN. Pre-existing `frameP95Ms` and `firstLoadTransferMB` QA warnings remain.
