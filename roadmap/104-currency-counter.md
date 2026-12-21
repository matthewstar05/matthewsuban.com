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

- [x] Screenshots of both pages, signed out and signed in, desktop and 360 px phone, day and night.
- [x] A test (emulators) covers: greyed signed out; a click opening sign-in; the values updating when the save changes; the dropdown working by keyboard.
- [x] `npm run typecheck` and `npm run build` pass. The first-load bundle change is recorded. No console errors.

## Log

**2026-12-19 · Antigravity (Gemini Helium)**

Added a pearls-and-starlights currency counter pill (`src/shared/currencyCounter.ts`, `src/shared/currencyCounter.css`, `currencyWords` in `src/content.ts`) beside the account bubble on both the island (`index.html`, `src/main.ts`) and the cottage (`cottage/index.html`, `src/cottage/main.ts`, `src/cottage/siteMenu.ts`).

### What changed

- **Immediate, Firebase-free mount:** renders directly from `getSave()` at page boot on both pages with compact formatting (`999`, `1.2k`, `12k`, `1.4m`) and pure inline SVG pearl and starlight icons (no `<defs>` IDs, no `+` button, no way to buy currency). Listens to `island-save-changed` so local and cross-tab updates stay in sync. Deferred Auth attaches through `connectAuth(subscribeAuth, signInWithGoogle)` alongside `mountIslandProfile`, with a lazy `import('./auth')` fallback if clicked before Auth attaches.
- **Signed out:** muted desaturated pill with a crisp solid border, `"sign in to keep these"` tooltip, and exact values in the accessible label. Clicking triggers Google sign-in through task 99's save-choice flow (and surfaces a polite message if sign-in is unavailable or fails).
- **Signed in:** full colour with subtle sunrise/sunset sheen and moonlit blue glass at night on the island, while keeping warm cream paper surfaces day and night in the cottage. Updating amounts counts smoothly up and pops (snapping cleanly on mount, account switches, `low` quality, or reduced motion). Exporting `emitCurrencyEarned(currency, amount, from)` sends small flying icons arcing into the counter from fish sales in `src/fishing/Fishing.ts` and `src/fishing/tackleShack.ts` (skipped under reduced motion and `low` tier).
- **Dropdown & coordination:** clicking while signed in (or pressing `Enter` / `Space` / `ArrowDown`) opens a compact wallet dropdown with exact balances, `"where they come from"` (placeholder ready for task 105), a hidden `"see leaderboards"` button (`[data-currency-leaderboards]`, ready for task 107), and `"Earned by playing — never sold."`. `Escape` closes the dropdown and returns focus to the pill before closing panels or rooms underneath. Added `hud-popover-open` coordination with `src/shared/islandProfile.ts`, the menu, the time picker, and `signInNudge`'s `canShow`.
- **Task 99 hand-off:** updated `src/shared/saveChoice.ts` so the chosen save card flies into `[data-currency-toggle]` when present, falling back to the account bubble.
- **Small screens & landscape:** on the island at `<= 440 px` (including `360 px`), `"matthew suban"` stacks on two short lines and outer HUD icon faces trim to `40 px` (`44 px` hit areas via `::after`) so all five controls fit one clean row with zero collisions. In the cottage at `<= 520 px`, the pill tucks cleanly right-aligned beneath the account and menu buttons (with `.sign-in-nudge` shifted below it) so row 1 keeps full tap targets.

### Decisions

- **Solid desaturated border for signed-out state:** replaced an initial dashed border with a subtle solid muted border (`rgba(84, 80, 92, 0.26)` day, `rgba(206, 212, 220, 0.26)` night) so the rounded capsule stays sharp at 1x and 2x resolution.
- **Cottage keeps cream HUD at night:** the cottage adds `body.night` while keeping light `--ink` variables, so island dark-glass overrides are scoped to `body.night .currency-host:not(.currency-host-cottage)`.
- **Cottage 360 px placement:** placing all six cottage controls plus the currency pill on one `360 px` row would leave no space for margins or touch targets, so below `520 px` the pill sits right-aligned immediately beneath the account/menu buttons while staying inline left of the account bubble on wider phones, landscape, tablets, and desktops.
- **Flying icons & count-up gated to signed in:** matching prompt item 3, signed-out balances update quietly in desaturated grey while signed-in balances animate and celebrate earnings.
- **Task 99 target updated:** switched `saveChoice.ts` fly target to prefer `[data-currency-toggle]` as specified in task 99's prompt.
- **Subscribe via `SAVE_CHANGED_EVENT`:** caught a cottage timing bug where seeding localStorage after module boot updated `island-save-changed` without firing `subscribeSave`; listening to `SAVE_CHANGED_EVENT` keeps both pages and cross-tab updates synchronized.

### Verified

- `npm run typecheck` and `npm run build` pass (0 errors/warnings).
- `firebase emulators:exec --config firebase/firebase.json --project demo-currency-counter --only auth,firestore "node scripts/test-currency-counter.mjs --shots"` passed:
  - `formatCompactCurrency` edge-case unit tests;
  - production island static entry graph has **0 Firebase SDK chunks** (10 static chunks);
  - island signed out (greyed filter, tooltip, no `+` button, click opens Auth emulator Google sign-in popup, day/sunrise/sunset/night, `360×800`, `844×390` landscape overlap checks);
  - island signed in (full colour, live fish sale updates exact balance + `2.5k`, flying pearl icon spawns, `Tab` focus-visible ring, `Enter`/`ArrowDown` opens dropdown, `"where they come from"` visible, `"see leaderboards"` hidden, `Escape` closes and restores focus);
  - reduced motion suppresses flying icons;
  - cottage signed out/signed in across desktop, `360×800`, `844×390` landscape, day and night (verifying cream panel background at night and `Escape` focus return);
  - **0 console or page errors**.
- Regression run `firebase emulators:exec --config firebase/firebase.json --project demo-save-choice --only auth,firestore "node scripts/test-save-choice.mjs"`: all 3 save-choice scenarios passed (1 transient `fonts.googleapis.com` `net::ERR_CONNECTION_CLOSED` console error unrelated to app code).
- Visual inspection of all 19 saved screenshots plus QA overview/fishing/simple views caught and verified fixes for the cottage night dark-glass contrast bug and the crisp signed-out border.
- **QA & bundle comparison** (`npm run qa -- --views overview,fishing,simple --no-build --label t104-after` vs `t103-perf`):
  - `overview`: `209.3 fps` · `p95 5.9 ms` (`5.9 ms` in `t103-perf`, max `7.5`) · `126` draw calls (`126`, max `130`) · `753,798` triangles (`753,798`, max `860k`).
  - `fishing`: `273.2 fps` · `p95 5.2 ms` (`5.0 ms`) · `65` draw calls (`65`) · `532,422` triangles (`531,382`).
  - `jsGzipKB`: `485.8 KB` (`481.8 KB` in `t103-perf`, **`+4.0 KB` gzip**, max `535 KB`).
  - `cssGzipKB`: `41.7 KB` (`40.2 KB`, **`+1.5 KB` gzip**).
  - `modelsMB` / `imagesMB`: `5.98 MB` / `21.51 MB` (unchanged).
  - `consoleProblems`: **`0`**.
  - Pre-existing warnings: `firstLoadTransferMB` `10.69 MB` (`11.24 MB` in `t103-perf`, max `5.8 MB` — opening MP3 inside intro window) and transient `readyMs` `13,619 ms` (`2,058 ms` in `t103-perf`, max `1,900 ms`).
- Lean review: read own diff once; no extra review agents spawned.

![Island desktop day signed out](img/104-island-desktop-day-signedout.jpg)
![Island desktop night signed out](img/104-island-desktop-night-signedout.jpg)
![Island desktop day signed in dropdown](img/104-island-desktop-day-signedin.jpg)
![Island desktop night signed in dropdown](img/104-island-desktop-night-signedin.jpg)
![Island desktop sunrise signed out](img/104-island-desktop-sunrise-signedout.jpg)
![Island desktop sunset signed in](img/104-island-desktop-sunset-signedin.jpg)
![Island phone 360px day signed out](img/104-island-phone-day-signedout.jpg)
![Island phone 360px night signed in](img/104-island-phone-night-signedin.jpg)
![Island landscape signed out](img/104-island-landscape-signedout.jpg)
![Cottage desktop day signed out](img/104-cottage-desktop-day-signedout.jpg)
![Cottage desktop day signed in dropdown](img/104-cottage-desktop-day-signedin.jpg)
![Cottage desktop night signed in dropdown](img/104-cottage-desktop-night-signedin.jpg)
![Cottage phone 360px day signed out](img/104-cottage-phone-day-signedout.jpg)
![Cottage phone 360px night signed in](img/104-cottage-phone-night-signedin.jpg)

(Additional shots saved in `roadmap/img/104-island-phone-day-signedin.jpg`, `104-island-phone-night-signedout.jpg`, `104-cottage-desktop-night-signedout.jpg`, `104-cottage-phone-day-signedin.jpg`, `104-cottage-phone-night-signedout.jpg`.)

**Still open:**
- Preview review with real Google sign-in on Vercel preview.
- `"where they come from"` list details (task 105) and unhiding `"see leaderboards"` (task 107).
- Pre-existing `firstLoadTransferMB` (`10.69 MB` vs `5.8 MB`) and transient `readyMs` (`13,619 ms` vs `1,900 ms`) QA warnings.

### Follow-up · 2026-12-20 · Claude

- **What changed:** Matthew asked for three things. This entry covers all of them, and tasks 105 and 106 point here.
  - **Starlights need an account.** Signed out, nothing pays starlights: no daily gift, cottage minutes, chess, first catches or pearl exchange. The island's stars, the sky starbits and the cottage presents stay in the scene, but they have no hover label, click, tap, walk-through pickup or keyboard button until you sign in. The rule is in the shared reducer (`guest` in `applyAction`, error `sign_in_required`) as well as the UI.
  - **Pearls show only at the pond.** The counter shows starlights everywhere, and pearls join it on `#/fishing`. They also left the account card, the settings save card, the sign-in perks and the leaderboards. The pearl board opens only from the pond.
  - **The greyed counter asks first.** Clicking it opens a small "save your progress" prompt with **sign in with Google** and **not now**. Only that first button opens Google. Escape closes the prompt and returns focus to the counter.
- **Decisions:**
  - The four presents now pay 3 starlights each. Two of them used to pay 35 and 55 pearls, which would have shown pearls in the cottage.
  - Guests can still fish, sell fish, earn pearls and play chess, and all of that still comes along when they sign in. Starlights a guest earned before this change are kept too, and so are pearls from older presents.
  - A species first caught while signed out doesn't pay its first-catch starlights later.
  - Starbits that drift past while signed out don't use up the account's three tries for the day.
  - The save-choice dialog still lists pearls, because people need them to tell two saves apart.
- **How I checked it:** Typecheck and build pass. On the Firebase emulators, these suites pass: currency counter, starlights, collectibles, sign-in nudge, pearl exchange, leaderboards, save, save choice, tackle shack, fishing rods, account overview and settings overlay. The new checks cover guests on the island, at the pond and in the cottage, and signing in partway through a visit. I looked at the prompt, the pond, the leaderboards, the account card and the exchange on desktop and phone, day and night. QA found no console problems, 133 draw calls and 563.4 KB of JS (the live build has 563.3). Frame p95 and first-load size were over budget for both builds on a busy machine, so I compared them back to back; median render time was no higher. I read the diff once and didn't run a separate review.
- **Tests:** The fake-clock tests now answer `/api/save` at the page's own time (`scripts/lib/page-time-saves.mjs`). Before, they only worked close to the date written in them.

![The sign-in prompt on the island by day and on a phone at night, pearls at the pond, and the prompt in the cottage](img/104-followup-sign-in-prompt.jpg)
