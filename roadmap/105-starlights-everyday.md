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

- [x] `scripts/test-starlights.mjs` (emulators, fake clock) covers: the 10 s daily claim; rollover at midnight; a time-zone change not giving a second claim; the cottage minute cap and spacing; chess spam refused; first-catch bonuses once per species.
- [x] Screenshots of the celebrations (desktop and phone, day and night).
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

**2026-12-19 · Antigravity (Gemini Helium)**

Added everyday starlight rewards across the island, cottage, chess, and fishing, enforced identically in the shared reducer (`src/shared/economy.ts`) and on the server (`server/saveStore.ts`), with a matching celebration toast (`src/shared/starlights.ts`, `src/shared/starlights.css`) and `"where starlights come from"` list in the wallet dropdown (`src/shared/currencyCounter.ts`).

### What changed

- **Economy table & reducer (`src/shared/economy.ts`, `server/saveStore.ts`, `src/shared/save.ts`)**:
  - Updated `ECONOMY.dailyStarlights` (`3 → 10`) and added `dailyVisitDelayMs: 10_000`, `cottageStarlights: 1`, `cottageMinIntervalMs: 55_000`, `cottageActiveWindowMs: 10 * 60_000`, `cottageDailyCap: 60`, `chessStarlights: { won: 5, drawn: 3, lost: 1 }`, `fishingFirstCatchStarlights: { 2: 1, 3: 2, 4: 5, 5: 15, 6: 50 }`, and `fishingDailyFirstCatchStarlights: 3`.
  - Raised `ECONOMY.dailyStarlightsMax` (`15 → 130`) so legitimate day-1 guest earnings (including daily `10`, cottage up to `60`, island stars `5`, daily first catch `3`, chess, and even a 6★ Old Whiskers `50`) survive import without changing task 98's `daysSinceCreated * dailyStarlightsMax` clamp formula.
  - Added compact per-day cottage tracking (`cottage:<YYYY-MM-DD>` storing `"<count>:<lastAt>"`, one key per day so `maxClaimKeys = 400` never overflows) with `>= 55 s` spacing, `60`/day cap, and a rolling 20 h `recentCottage` cap against timezone flips.
  - Added `daily` cooldown check against `save.claims` in addition to in-memory `activity.lastDailyAt` so a second device or timezone shift never double-claims within 20 h.
  - Added fishing first-catch starlights by species rarity (`2★` 1 → `6★` 50) once per species plus a `+3` daily first-catch bonus (`fish-daily:<YYYY-MM-DD>`, validated ±1 day of UTC with a 20 h gap). Direct `claim` actions targeting `fish-daily:` are rejected with `unknown_claim`.
  - Seeded `lastDailyFishAt`, `lastCottageAt`, and `recentCottage` in `server/saveStore.ts` `seedClaimActivityFromSave` on guest import, excluded repeatable `cottage:` keys from the one-shot `claimLedger` pre-check, and added `isSaveHydrated()` plus optimistic activity updates in `src/shared/save.ts`.
- **Daily & cottage rewards + celebration toast (`src/shared/starlights.ts`, `src/shared/starlights.css`, `src/main.ts`, `src/cottage/main.ts`, `src/cottage/siteMenu.ts`)**:
  - Ten seconds of visible time on the island or cottage (after Auth settles and the save hydrates, or 4 s offline fallback) claims `daily:<YYYY-MM-DD>` and celebrates `"+10 ✦ daily starlights"`. Tab hidden pauses the timer; midnight rollover checks again while respecting the 20 h gap.
  - In the cottage, each full active visible minute (with input within the last 10 minutes) claims `cottage:<YYYY-MM-DD>` up to 60/day and celebrates `"+1 ✦ cottage minute"`.
  - Shared toast uses the currency counter's single starlight SVG inline between amount and label, matches island day/sunrise/sunset/night and cottage cream-at-night glass, shows greyed/desaturated for guests (without flying bursts), slides clear of the open wallet dropdown on wide screens (and steps aside on narrow ones), and respects reduced motion and `low` tier.
  - Zero Firebase imports added to the island's static entry graph.
- **Chess & fishing hooks (`src/chess/game.ts`, `src/fishing/fish.ts`, `src/fishing/Fishing.ts`, `src/fishing/fishing.css`)**:
  - Chess `finish()` and `resign()` read `recordChessResult`'s starlight delta and celebrate win/draw/play (existing 20 s cooldown and 12/hr cap apply automatically).
  - Fishing `record()` passes `localDateKey()` and returns starlight deltas; `Fishing.caught()` renders a starlight bonus badge on the catch card and celebrates from the fish art.
- **Wallet dropdown (`src/content.ts`, `src/shared/currencyCounter.ts`, `src/shared/currencyCounter.css`)**:
  - Added the `"where starlights come from"` list driven directly from `ECONOMY`.

### Decisions

- **Compact `cottage:<YYYY-MM-DD>` key (`"<count>:<lastAt>"`)**: avoids generating 60 claim keys/day (which would evict `daily:` and `star:` keys past `maxClaimKeys = 400`).
- **Keep task 98's `daysSinceCreated * dailyStarlightsMax` import formula**: raising `dailyStarlightsMax` from `15` to `130` lets honest day-1 guests keep all legitimate rewards (including 6★ Old Whiskers) while still capping tampered guest saves and keeping `scripts/test-save.mjs` unchanged.
- **Rolling 20 h cap on `recentCottage` and `fish-daily:`**: matches task 98's timezone-flip defense for `daily:` and `star:`.
- **Defer auto-claims until Auth settles & `isSaveHydrated()`**: prevents a signed-in user on a second device from briefly firing a guest claim or double-celebrating before their cloud save loads.
- **Single SVG star icon in toast**: kept the exact `STARLIGHT_ICON_SVG` between `+amount` and the label so the pill reads `+10 ✦ daily starlights` without duplicating the star.

### Verified

- `npm run typecheck` and `npm run build` pass (0 errors/warnings).
- `firebase emulators:exec --config firebase/firebase.json --project demo-starlights --only auth,firestore "node scripts/test-starlights.mjs --shots"` passed:
  - pure unit tests: daily `+10`, duplicate/tz-flip/20 h cooldown, cottage `+1`/`55 s`/60 cap/20 h rolling cap/pruning/forged normalization, direct `fish-daily:` claim rejected, chess `+5/+3/+1` & spam refused, fishing `2★=1..6★=50` once per species + daily `+3` + tz-flip guard, and `dailyStarlightsMax = 130` import clamp;
  - production island static entry graph has **0 Firebase SDK chunks** (10 static chunks);
  - server `/api/save` & `saveStore`: daily, cottage `55 s` spacing & `60/day` cap, chess spam, fishing first-catch once per species, forged `fish-daily:` rejection, and guest import cooldown preservation;
  - browser fake-clock tests (`page.clock`): island 10 s visible daily claim (paused when hidden), flying starlights when signed in, wallet dropdown `"where starlights come from"` list with zero toast overlap, guest greyed claim + midnight rollover (blocked `< 20 h`, allowed `>= 20 h`), chess `+5` & fishing `wishstar` (`+5 + +3` then `+0` repeat), cottage minute claim (and fake-clock second claim rejected by real server wall time), cottage `~10 min` idle pause and resume on interaction;
  - **0 console or page errors**.
- Regressions all passed on Firebase emulators:
  - `node scripts/test-save.mjs` (project `demo-save`) — PASS.
  - `node scripts/test-save-choice.mjs` (project `demo-save-choice`) — PASS.
  - `node scripts/test-currency-counter.mjs` (project `demo-currency-counter`, updated the dropdown `"no + button"` check from `textContent` to `<button>` text so earned `+10` labels aren't misread as top-up buttons) — PASS.
- **QA & bundle comparison** (`npm run qa -- --views overview,chess,fishing,simple --no-build --label t105-after` vs `t104-after`):
  - `overview`: `210.8 fps` · `p95 6.0 ms` (`5.9 ms` in `t104-after`, max `7.5`) · `126` draw calls (`126`) · `753,798` triangles (`753,798`).
  - `fishing`: `272.2 fps` · `p95 5.3 ms` (`5.2 ms`) · `65` draw calls (`65`) · `531k` triangles.
  - `jsGzipKB`: `488.6 KB` (`485.8 KB`, **`+2.8 KB` gzip**, max `535 KB`).
  - `cssGzipKB`: `42.4 KB` (`41.7 KB`, **`+0.7 KB` gzip**).
  - `consoleProblems`: **`0`**.
  - Pre-existing warnings: `firstLoadTransferMB` `12.65 MB` (`10.69 MB` in `t104-after`, max `5.8 MB` — opening MP3 inside intro window) and transient `readyMs` `6,063 ms` (`13,619 ms` in `t104-after`, max `1,900 ms`).
- Visually inspected all 10 screenshots (and caught/fixed the duplicate star icon, wallet dropdown overlap on desktop, and settled real night sky renders).
- Lean review: read own diff once; no separate review agent spawned because unit, emulator, browser, regression, and QA checks all pass.

![Island desktop day daily celebration](img/105-island-desktop-day-daily.jpg)
![Island desktop night daily celebration](img/105-island-desktop-night-daily.jpg)
![Island wallet dropdown starlight sources](img/105-island-dropdown-sources.jpg)
![Island guest greyed daily celebration](img/105-island-guest-greyed.jpg)
![Island phone 360px day daily celebration](img/105-island-phone-day-daily.jpg)
![Island phone 360px night daily celebration](img/105-island-phone-night-daily.jpg)
![Cottage desktop day minute celebration](img/105-cottage-desktop-day-minute.jpg)
![Cottage desktop night minute celebration](img/105-cottage-desktop-night-minute.jpg)
![Cottage phone 360px day minute celebration](img/105-cottage-phone-day-minute.jpg)
![Cottage phone 360px night minute celebration](img/105-cottage-phone-night-minute.jpg)

**Still open:**
- Preview review on Vercel (where real Google sign-in and `/api/save` run against production Firestore).
- Pre-existing `firstLoadTransferMB` and transient `readyMs` QA warnings (tracked in the roadmap parking lot).

### Follow-up · 2026-12-20 · Claude

- Everyday starlights now need an account. Signed out there is no daily gift, no cottage minutes, and no starlights for chess or first catches. The ten seconds for the daily gift still count before you sign in, so it can arrive right after. Details and checks are in [task 104's follow-up](104-currency-counter.md#follow-up--2026-12-20--claude).
