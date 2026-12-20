# 108 · Pearls to starlights, once the shop is bought out

**Size:** S · **Bake:** – · **Depends on:** 102, 103, 105 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "pearls -> starlights conversion in the fishing menu too, where you can convert excess pearls (after you unlock everything in the shop and purchased all limited items (eg. not unlimited baits, just like all the rod tiers or soemthing)( into starlights"

## Goal

Once someone owns every one-time item in the shop (all the rods and anything else marked `limited`), the tackle shack lets them turn spare pearls into starlights.

## Prompt

1. **Locked.** An "exchange" section in the Shop tab, locked with progress ("3 / 5 rods owned") until every `limited: true` item is owned.
2. **Unlocked.** Convert pearls to starlights at a fixed rate (start at 250 pearls for 1 ✦, and tune it so it's a sink for leftovers, not a way to farm). A stepper or slider, a preview, and a confirmation.
3. **The server.** A save action the server enforces (task 98): unlocked only when everything is owned, and checked against the balance. Record whether converted starlights count towards lifetime earned (and so the leaderboard).

## Done when

- [x] A test (emulators) covers: locked until everything is owned; exchanging at the rate; refused without the balance or while locked.
- [x] Screenshots, locked and unlocked (desktop and phone).
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Antigravity (Gemini Helium)

Added the pearls-to-starlights exchange at the bottom of the tackle shack's **Shop** tab, unlocked once every `limited: true` item in `SHOP_ITEMS` is owned and enforced identically in the shared reducer (`src/shared/economy.ts`) and `/api/save`.

#### What changed

- **Economy & server reducer (`src/shared/economy.ts`)**:
  - Added `ECONOMY.pearlExchangeRate: 250` (pearls per 1 starlight) and `ECONOMY.pearlExchangeMaxBatch: 1_000`.
  - Added `pearlExchangeStatus(save, shop)` to check every `limited: true` item in `shop` (requiring all of them to be `true` in `save.fishing.gear`, with `totalLimited > 0`). Reports both `ownedLimited` / `totalLimited` and `ownedRods` / `totalRods` (including the free starter **Cloud Catcher**) so the UI shows `"3 / 5 rods owned"` while all limited items are rods and falls back to `"X / Y one-time items owned"` if non-rod limited items are added later.
  - Added `exchangePearls` (`{ type: 'exchangePearls'; starlights: number }`) and error code `exchange_locked`. Enforces unlock state, integer batch bounds (`1..1,000`), safe integer cost, pearl balance (`insufficient_funds`), and starlight ceiling (`max_owned`). Updates `wallet.pearls`, `wallet.starlights`, `wallet.earned.starlights`, `stats.pearlsSpent`, `stats.pearlsExchanged`, and `stats.starlightsExchanged`.
  - Allowed `stats.pearlsExchanged` up to `ECONOMY.maxCurrency` in `normalizeSave` and `importGuestSave` (matching `stats.pearlsSpent`).
  - No changes needed in `server/saveStore.ts` or `api/save.ts`: `/api/save` already runs `applyAction` in a transaction, deduplicates action IDs, and calls `updateLeaderboard` whenever `wallet.earned.starlights` changes.
- **Tackle shack exchange UI (`src/fishing/tackleShack.ts`, `src/fishing/tackleShack.css`, `src/content.ts`)**:
  - Added an **exchange** section at the bottom of the Shop tab (day and night glass, desktop side sheet and `360 px` phone bottom sheet, `>= 44 px` touch targets, reduced-motion safe).
  - **Locked:** dashed card with `locked` badge, `"3 / 5 rods owned"` progress (or one-time item count if non-rod limited items exist), accessible `progressbar`, and the `250 pearls → 1 starlight` rate.
  - **Unlocked:** `unlocked` badge, `"5 / 5 rods owned"`, `−` / numeric input (native spin arrows hidden so digits sit dead-center) / `+` / `max` stepper, synced range slider, live preview (`750 pearls → 3 starlights` plus `after:` balances using the shared `PEARL_ICON_SVG` and `STARLIGHT_ICON_SVG`), insufficient-balance hint when under `250` pearls, and confirmation `alertdialog` before spending. Confirming emits flying starlights to the top-right counter; canceling or pressing `Escape` closes the dialog and restores focus to the opener button.
- **Wallet dropdown (`src/content.ts`, `src/shared/currencyCounter.ts`)**:
  - Added one short line to `"where starlights come from"` noting the tackle shack exchange rate.
- **Tests (`scripts/test-pearl-exchange.mjs`)**:
  - Added pure reducer tests, Firebase emulator `/api/save` + `/api/leaderboard` checks, Playwright E2E checks (locked progress, stepper, slider, `max`, `Escape` focus restore, confirmation, reload persistence, touch target heights, zero console errors), and `--shots` day/night screenshot capture.

#### Decisions

- **Kept the rate at `250` pearls per `1 ✦`:** from task 102 and 103 simulations, fishing with the **Starfall** rod averages `~17.8` pearls per catch (`~1,780–2,136` pearls/hour at `100–120` catches/hour), which converts to **`~7–8 ✦/hour`** — far slower than the daily visit (`10 ✦` in 10 s), island stars (`10 ✦/day`), sky starbits (`5 ✦/day`), or cottage minutes (`1 ✦/min`, up to `60/day`). At `250`, it stays a clean sink for leftover pearls rather than a way to farm starlights.
- **Converted starlights count toward `wallet.earned.starlights` (and therefore the starlights leaderboard):** this keeps `wallet.earned.starlights >= wallet.starlights` consistent with every other starlight reward and syncs automatically through `server/saveStore.ts`. Spending pearls never lowers `wallet.earned.pearls`. The exchange card states this clearly.
- **Kept `importGuestSave`'s existing `daysSinceCreated * dailyStarlightsMax` cap unchanged:** avoids giving forged guest saves a way to inflate `starlightsMax` via fake `pearlsExchanged` stats.
- **Used integer `starlights` as the action argument:** prevents fractional pearl math or rounding drift between browser preview and server.

#### Verification

- `npm run typecheck` and `npm run build` pass.
- `firebase emulators:exec --config firebase/firebase.json --project demo-exchange --only auth,firestore "node scripts/test-pearl-exchange.mjs --shots && node scripts/test-tackle-shack.mjs"` passes (all unit, emulator `/api/save` refusals, idempotency, leaderboard sync, Playwright E2E, touch target checks, screenshot generation, and full tackle shack regressions; zero console/page errors).
- `firebase emulators:exec --config firebase/firebase.json --project demo-save --only auth,firestore "node scripts/test-save.mjs && node scripts/test-currency-counter.mjs"` passes (including **0 Firebase SDK modules** across the island's 10 static entry chunks).
- `firebase emulators:exec --config firebase/firebase.json --project demo-leaderboards --only auth,firestore "node scripts/test-leaderboards.mjs"` passes. *(An initial chained run on `demo-save` hit `55 !== 53` from `test-save.mjs`'s leftover accounts in the shared emulator DB; isolated run passed cleanly.)*
- Visually inspected all five screenshots (day & night, desktop & `360 px` phone), catching and fixing Chrome's native number-input spinner gutter so the stepper count sits centered.
- Lean review: read own diff once; no separate review agent spawned because unit, emulator, browser, regression, screenshot, and QA checks all pass.

#### Screenshots

| View | Desktop (day & night) | Phone (day & night) |
|---|---|---|
| Locked (`3 / 5 rods owned`) | [108-locked-desktop.jpg](img/108-locked-desktop.jpg) | [108-locked-phone.jpg](img/108-locked-phone.jpg) |
| Unlocked (`5 / 5 rods owned`) | [108-unlocked-desktop.jpg](img/108-unlocked-desktop.jpg) | [108-unlocked-phone.jpg](img/108-unlocked-phone.jpg) |
| Confirmation dialog | [108-confirm-desktop.jpg](img/108-confirm-desktop.jpg) | *(same centered sheet modal)* |

#### Performance

Chrome on Apple M4 Pro, high graphics at `1440 × 900` (`npm run qa -- --views overview,fishing,simple --no-build --label t108-after`):

| Metric | Task 107 | Task 108 | Budget |
|---|---:|---:|---:|
| Overview frame p95 (ms) | 8.2 | 8.0 | 7.5 |
| Overview draw calls | 130 | 130 | 130 |
| Overview triangles | 754,018 | 754,018 | 860,000 |
| Fishing frame p95 (ms) | — | 7.1 *(67 calls, 532k tris)* | 7.5 |
| Island JS incl. lazy chunks (KiB gzip) | 501.8 | 504.3 | 535 |
| CSS (KiB gzip) | 44.2 | 44.7 | — |
| Ready time (ms) | 1,067 | 1,069 | 1,900 |
| First-load transfer (MiB, 31 files) | 8.38 | 12.77 | 5.8 |
| Console problems | 0 | 0 | 0 |

Lazy-loaded fishing chunks: `Fishing-CKjxy9jI.js` `84.55 kB` (`24.43 kB` gzip) and `Fishing-DFMq5CN3.css` `27.28 kB` (`6.02 kB` gzip). Pre-existing `frameP95Ms` (`8.0 ms`, slightly lower than task 107's `8.2 ms`) and `firstLoadTransferMB` (`12.77 MB`, opening MP3 inside measurement window) warnings remain.

**Still open:**
- Preview review on Vercel with real Google sign-in (confirming live `/api/save` exchange and starlights leaderboard update).
- Pre-existing `frameP95Ms` and `firstLoadTransferMB` QA warnings (tracked in the roadmap parking lot).
