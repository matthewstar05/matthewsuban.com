# 98 · One save for every visitor, with a server-checked wallet

**Size:** L · **Bake:** – · **Depends on:** 35, 50 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Remember that if a user does a bunch of stuff for the fishing game on their browser without signing in, then when they sign in I want them to retain their progress."
>
> "starlights on the island that you can click to obtain ... (Make sure you cant abuse this by leaving and re-entering the cottage)"
>
> "basically I want someone to be able to save their browser progress into a google account if they (let's say, already caught some fish)."

## Goal

One save format for every visitor:
- **Guests** keep their save in the browser.
- **Signed-in visitors** keep it on the server. A small server API is the only thing allowed to change their pearls, starlights, inventory and claims.

This makes the leaderboards trustworthy, makes claims impossible to repeat, and lets nobody lose progress by signing in. It is the foundation for tasks 99–108. **Nothing new is visible in this task:** progress just keeps working as before, now on the new save.

## Where to start

- **Today's records.**
  - `src/shared/gameRecords.ts`: local records, immutable contributions, the guest → account transfer.
  - `src/shared/firebaseRecords.ts`: owner-only `sites/{ns}/users/{uid}/gameRecords/*`.
  - `src/shared/profileSync.ts`, `src/shared/discoveries.ts`.
  - Task 50's Log: guest import, the legacy keys `chess-v1` and `fishing-v1`, deduplication.
- **The limit.** `validGameRecord` in `firebase/firestore.rules` allows only the 11 current fish ids, so it can't hold task 101's 100+ fish. Move away from client-written records.
- **Server pattern.**
  - `api/hevy-import.ts`, `server/firebaseAdmin.ts` (Admin SDK, `verifyIdToken`), `server/requestBody.ts`.
  - Dev mounting: the `apiRoutes` in `vite.config.ts`.
  - Production already has `FIREBASE_PROJECT_ID` and `FIREBASE_SERVICE_ACCOUNT_JSON` (STATUS.md, "Production cutover").
- **Where catches and chess results are recorded today:** `src/fishing/Fishing.ts`, `src/fishing/fish.ts`, `src/chess/game.ts`.

## Design

Follow this unless the code shows a better way, and record any change under **Decisions** in the Log.

1. **Shared rules in one place: `src/shared/economy.ts`.**
   - Used by both browser and server, with no DOM and no Firebase.
   - It holds:
     - the save schema and version;
     - the currencies (`pearls`, `starlights`);
     - the valid fish ids and size ranges (re-exported from the fishing data);
     - one table of economy constants (prices, caps, cooldowns) for later tasks to tune;
     - a pure reducer, `applyAction(save, action, now) → { save, delta } | { error }`.
   - The **same reducer** runs in the browser for guests and on the server for accounts, so the two can't drift apart.
2. **The save (v2):**
   ```
   { version: 2,
     wallet: { pearls, starlights, earned: { pearls, starlights } },
     fishing: { journal: { [fishId]: { n, best, first } }, inventory: [{ id, fishId, size, caughtAt }], gear: {}, stats: {} },
     chess: { won, lost, drawn }, secrets: [], claims: { [claimKey]: periodOrTime },
     meta: { createdAt, updatedAt, source: 'guest' | 'cloud', importedAt?, importClamp? } }
   ```
   Keep it small: cap the inventory (for example 200 fish) and prune old claim keys.
3. **Guests.**
   - The save lives in `localStorage` (`island-save-v2`).
   - It's migrated once from today's records (`gameRecords`, `chess-v1`, `fishing-v1`, secrets) without losing anything. The originals stay recoverable, as in task 50.
   - If storage is unavailable, keep a copy in memory.
4. **Signed in.**
   - The save lives at `sites/{ns}/users/{uid}/private/save` (or similar). Only the server writes it, through the Admin SDK.
   - The browser calls `POST /api/save` with the Firebase ID token:
     - `{ op: 'load' }`
     - `{ op: 'act', actions: [{ id, type, … }] }`, where `type` is one of: catch, sell, buy, equip, claim, chessResult, discover
     - `{ op: 'import', save }`, for guest → account (task 99 decides when)
   - Actions carry ids made in the browser, so retries are harmless. Keep a bounded set of recent ids.
   - Offline, actions queue in the browser and replay in order.
5. **What the server checks** (the point of all this):
   - Every action runs through the shared reducer on **server time**.
   - **Reject** what's impossible:
     - unknown fish, or sizes outside the species' range;
     - selling fish you don't have, or buying without the balance;
     - a claim before its period or cooldown;
     - chess results faster than a minimum game length, or more than a few an hour;
     - catches closer together than the shortest cast → bite → reel (about 4 s), or more than a sensible number an hour.
   - **Daily claims** (`daily:2026-12-19`) use the visitor's local date, but the server also requires about 20 h between them. Changing the clock or the time zone can't claim twice.
   - **Island-star claims** (`star:<slot>:<period>`) can't be collected again by reloading, by leaving and re-entering the cottage, or from a second tab.
   - **Guest imports** are accepted once per account and clamped to plausible amounts:
     - pearls up to what the imported catches could have sold for;
     - starlights up to the daily maximum × the days since the guest save was created.
     
     The clamp is noted in `meta`.
   - A **rate limit** per uid: for example, a token bucket kept in the save document and updated in its transaction.
6. **Firestore.**
   - The browser never reads or writes the new documents directly. No rule is needed: anything unmatched is denied. If you add a rule anyway, test it on the emulators.
   - Existing `gameRecords` stay readable for migration. Stop writing them once a visitor has migrated.
7. **The browser module: `src/shared/save.ts`.**
   - `getSave()`, `subscribeSave(cb)`, `act(action)`, `syncNow()`, and an `island-save-changed` event.
   - `act` updates at once for guests. For accounts it updates optimistically and settles to the server's answer. A refused action rolls back with a gentle message.
   - **The island's first load stays free of Firebase.** Guests never load Firebase for the save. Accounts use an ID token from the Auth module that's already loaded. No Firestore SDK is needed for the save at all.
8. **Move today's callers to the new save:** the fish journal, chess totals, the secrets counter, and the island profile's totals.
9. **Account deletion** (`/account/`) deletes the save too.

## Prompt

Build the design above, then:
- add "Pearls, starlights, inventory and claims change only through `/api/save` (task 98)" to *Fit the codebase* in ROADMAP.md;
- add a row to README's *Where things live*.

## Out of scope

- Any currency display (104), the save-choice screen (99), the new fish (101), the shop (102).

## Done when

- [x] `scripts/test-save.mjs` passes on the Auth and Firestore emulators, calling the API through `vite preview` or the handlers directly. It covers:
  - migration from the legacy keys; guest play; import on sign-in; two devices;
  - the offline queue replaying; repeated action ids being harmless;
  - and each refusal above: a forged size, a second daily claim after a time-zone change, collecting a star again after a reload, catches too fast, NaN, negative or huge numbers, buying without the balance, another user's uid, a missing or expired token.
- [x] Deleting the account removes the save.
- [x] Today's fishing, chess and secrets still count, unchanged, for guests and accounts.
- [x] The production build's island entry still reaches zero Firebase modules for a signed-out visitor (measured as in task 50).
- [x] `npm run typecheck` and `npm run build` pass. No console errors. The Log documents the API, the caps and every Decision.

## Log

**2026-12-19 · Antigravity (Gemini Helium)**

Built the unified v2 save and server-checked wallet foundation with no visible UI changes (currencies, save-choice screen, new fish and shop stay out of scope for tasks 99–108).

### What changed

- **Pure fish species data (`src/fishing/species.ts`)**: split `FISH`, `FISH_IDS`, `FISH_BY_ID`, `pickFish` and `pickSize` out of `src/fishing/fish.ts` so both browser and server share the exact same species table and size ranges with no CSS, DOM, Firebase or save-store imports. `src/fishing/fish.ts` re-exports them.
- **Shared economy rules (`src/shared/economy.ts`)**: defines `SAVE_VERSION = 2`, `SAVE_KEY = 'island-save-v2'`, the v2 `Save` schema, `CURRENCIES`, `SECRET_IDS`, `ECONOMY` caps/cooldowns, `SHOP_ITEMS`, `fishSellPrice()`, `pruneClaims()`, `applyAction()`, `normalizeSave()`, `mergeLegacyRecordIntoSave()`, `importGuestSave()` and `hasSaveProgress()`. Re-exports `FISH`/`FISH_IDS`/`FISH_BY_ID`. Zero DOM or Firebase imports.
- **Server save store and endpoint (`server/saveStore.ts`, `api/save.ts`, `server/firebaseAdmin.ts`, `vite.config.ts`)**:
  - Stores cloud saves at `sites/{ns}/users/{uid}/private/save` (unmatched by `firebase/firestore.rules`, so browser reads/writes default-deny; Admin SDK only).
  - Added `verifyUserToken(token)` to `server/firebaseAdmin.ts` using `verifyIdToken(token, true)` (checks revocation) and a `GCLOUD_PROJECT` fallback when `FIRESTORE_EMULATOR_HOST` is set.
  - Mounted `POST /api/save` in `vite.config.ts` `apiRoutes` (dev and preview). Non-POST requests return `405`; responses use `Cache-Control: no-store`.
  - Operations:
    - `{ op: 'load' }`: returns `{ save, appliedIds }`; on first v2 load, migrates any existing task-50 `sites/{ns}/users/{uid}/gameRecords/*` docs inside the same transaction (`meta.migratedFromGameRecords = true`).
    - `{ op: 'act', actions: [{ id, type, … }] }`: runs 1–25 actions in order through `applyAction` on server time inside a transaction; tracks recent `appliedIds` so repeated ids return `{ status: 'duplicate' }`; returns `{ save, results, appliedIds }` with per-action `applied` / `duplicate` / `rejected` outcomes.
    - `{ op: 'import', save }`: accepted once per account (`409 already_imported` thereafter); validates and clamps imported pearls (to `sum(journal[id].n * fishMaxSellPrice(id))`), inventory counts (capped per species to `journal[id].n` so smuggling extra inventory can't bypass the pearl clamp), and starlights (to `dailyStarlightsMax × daysSinceCreated` with `createdAt` clamped to `[max(2026-01-01 UTC, now - 3650d), now]`); records `meta.importClamp` when clamped; seeds claim cooldown timestamps from imported `claims` into server activity tracking.
    - `{ op: 'delete' }`: deletes `private/save` and any legacy `gameRecords/*` docs in batches (≤ 400 per batch) for the verified `uid`.
  - Security checks: missing/malformed/expired/revoked token → `401`; body `uid` mismatching token `uid` → `403`; body > 64 KB → `413`; invalid JSON / unknown `op` / bad action count → `400`; per-uid token bucket kept in the save doc returns `429` with `Retry-After` when drained.
- **Browser save module (`src/shared/save.ts`)**: Firebase-free store exposing `getSave()`, `getSaveOwner()`, `getSaveNotice()`, `subscribeSave()`, `subscribeSaveStatus()`, `act()`, `syncNow()`, `initSaveSync()`, `deleteAccountSave()`, `clearLocalAccountSave()`, `chessSessionKey()`, `recordChessResult()`, `recordFishCatch()` and `recordDiscovery()`, plus `island-save-changed` and `island-save-rejected` events.
  - Guests store `island-save-v2` in `localStorage` (with in-memory fallback on quota/storage errors) and migrate once from `island-game-records-v2` (or `v1`), `chess-v1`, `fishing-v1` and `island-discoveries-v1`, leaving original legacy keys intact.
  - Signed-in visitors update optimistically, queue actions offline in `localStorage['island-save-v2']`, replay on reconnect / `syncNow()`, settle to the server's authoritative save, and roll back refused actions with a gentle notice shown in the island profile panel.
  - Cross-tab `storage` updates merge pending queues and keep newer confirmed saves; `visibilitychange` refreshes from the server (throttled to 5 s) so two devices stay in sync without Firestore client SDK listeners.
  - Account deletion (`src/shared/auth.ts`) calls `deleteAccountSave()` (`POST /api/save { op: 'delete' }`) and clears local account buckets and `chess-session-v2:${uid}` before deleting the public profile and Auth user.
- **Callers moved to `src/shared/save.ts`**: `src/fishing/fish.ts`, `src/fishing/Fishing.ts`, `src/chess/game.ts`, `src/shared/discoveries.ts`, `src/shared/islandProfile.ts`, `src/shared/auth.ts`, `src/shared/authWidget.ts`, `src/main.ts`, `src/cottage/main.ts`, `src/cottage/siteMenu.ts`. No app code imports `gameRecords.ts`, `profileSync.ts` or `firebaseRecords.ts` anymore (left in place only so `scripts/test-island-profile.mjs` stays unbroken).
- **Docs**: added `"Pearls, starlights, inventory and claims change only through /api/save (task 98)."` to *Fit the codebase* in `ROADMAP.md` and added the v2 save row (plus `species.ts`) to *Where things live* in `README.md`.

### Economy caps and cooldowns (`ECONOMY` in `src/shared/economy.ts`)

| Setting | Value |
| --- | --- |
| `inventoryCap` | `200` fish |
| `recentActionIdsCap` | `150` ids |
| `maxClaimKeys` / `claimRetentionMs` | `400` keys / `45` days |
| `maxCount` / `maxCurrency` | `1,000,000` / `100,000,000` |
| `catchMinIntervalMs` / `catchMaxPerHour` | `4,000` ms / `120` per hour |
| `chessMinIntervalMs` / `chessMaxPerHour` | `20,000` ms / `12` per hour |
| `dailyMinIntervalMs` / `dailyStarlights` | `20` h / `3` starlights |
| `starStarlights` / `starMaxPerDay` | `1` starlight / `5` per 20 h |
| `dailyStarlightsMax` (guest import clamp) | `15` per day since `meta.createdAt` |
| `rateBucketCapacity` / `rateBucketRefillPerSec` | `40` requests / `1` token per second |
| `maxActionsPerRequest` / `maxRequestBytes` | `25` actions / `64,000` bytes |
| `fishBasePearls` (size multiplier `1×` → `2.5×`) | common `6`, uncommon `15`, rare `40`, legendary `120` |

### Decisions

- **Pure species module (`src/fishing/species.ts`)**: `src/fishing/fish.ts` imports CSS and `save.ts`, so importing it from `economy.ts` on Node/Vercel would fail and create a cycle. Extracting the data table into `species.ts` keeps `economy.ts` pure and lets `fish.ts` re-export the exact same `FISH` array.
- **Unexposed `SHOP_ITEMS['bait:basic']` (25 pearls, consumable, max 99)**: included so `POST /api/save` can exercise real balance checks (`insufficient_funds`, buying, equipping) until task 102 builds the tackle shack catalog. Nothing displays it in the UI.
- **Strict `star:<slot>:<period>` validation and daily cap**: `<slot>` matches `/^[a-z0-9-]{1,24}$/`, `<period>` must be a real calendar date within ±1 day of server UTC (optionally suffixed `-am`, `-pm`, or `-00`..`-23`), and rolling 20 h `starMaxPerDay = 5` prevents inventing arbitrary keys to mint unlimited starlights.
- **Inventory smuggling guard on import**: normalized imported inventory keeps at most `journal[fishId].n` items per species (total capped at `200`), so a tampered guest save cannot smuggle unsellable legendary fish past the pearl clamp.
- **Sign-in guest transfer before task 99**: when an account has no `meta.importedAt` yet and the guest save has progress, `syncNow()` imports it once and clears the guest bucket (matching task 50). If the account already has `importedAt`, the guest bucket is left intact rather than silently dropped until task 99 adds the save-choice screen.
- **Batch `op: 'act'` status code**: returns `200` with `{ save, results, appliedIds }` where each entry reports `applied` / `duplicate` / `rejected` (with `error` and gentle `message`), so valid queued actions in a batch still commit while refused ones roll back individually on the client.
- **No `firestore.rules` change**: `sites/{ns}/users/{uid}/private/save` is unmatched and default-denies all browser access; existing `gameRecords` stay readable for migration and are no longer written by the browser. No rules deploy is needed for task 98.

### Verified

- `npm run typecheck` and `npm run build` pass (zero warnings/errors).
- `firebase emulators:exec --config firebase/firebase.json --project demo-save --only auth,firestore "node scripts/test-save.mjs"` passes:
  - pure unit tests for all 7 actions, immutability, cooldowns, hourly caps, inventory cap, claim pruning, and import/inventory smuggling clamps (including pre-2026 backdated `createdAt`);
  - production island entry static graph has **zero Firebase SDK modules** (`8` static chunks; `assets/save-CS6DUJHq.js` contains no Firebase/Firestore strings);
  - `POST /api/save` checks: `405` GET, `401` missing/malformed/expired/revoked tokens, `403` cross-uid, `400` unknown op/invalid JSON, `413` oversized body, `429` token bucket limit, legacy Firestore `gameRecords` migration on first load, forged sizes, unknown fish, NaN/negative/huge numbers, second daily claim after timezone shift, star re-claim after reload, catch/chess too fast, repeated action ids, buying without balance, sell→buy→equip flow, clamped import + `409 already_imported`, and guest daily cooldown preserved across import;
  - Firestore client SDK denied `getDoc`/`setDoc`/`deleteDoc` on `sites/main/users/save-a/private/save` for owner, other user and guest;
  - Playwright browser flows: legacy key migration (originals preserved), guest play, import on sign-in, reload persistence, A/B isolation, two devices, offline queue replay, `QuotaExceededError` memory fallback, missing-config guest play with real `ChessGame` and `fish.record()`, account deletion removing `private/save` + legacy `gameRecords` + local cache + Auth user, and `vite preview` serving `POST /api/save`.
- `npm run qa -- --label t98-after --views overview,chess,fishing,simple --no-build` (21 shots, inspected desktop and phone day/night views): `overview` `211.5 fps`, `p95 5.9 ms` (`5.8 ms` in `t97-after`), `126` draw calls (`126`), `753,798` tris (`753,798`), `jsGzipKB 446.5 KB` (`441.8 KB`, max `535 KB`), `readyMs 1664 ms` (max `1900 ms`), `consoleProblems 0`. `firstLoadTransferMB` read `8.35 MB` vs `5.8 MB` (same pre-existing opening MP3 inside intro window noted in `t97-after`: `8.34 MB`, and the parking lot).
- Lean review: read own diff once; no separate review agent spawned because unit, emulator, browser, rules-denial, bundle and QA checks all pass.

![Island overview day](img/98-overview-day.jpg)
![Island overview night](img/98-overview-night.jpg)
![Fishing phone day](img/98-fishing-phone-day.jpg)
![Chess desktop night](img/98-chess-desktop-night.jpg)

**Still open:**
- Preview review (and verifying a real Google sign-in + reload on the Vercel preview deployment, where `FIREBASE_PROJECT_ID` and `FIREBASE_SERVICE_ACCOUNT_JSON` are already configured).
- Pre-existing `firstLoadTransferMB` QA warning (`8.35 MB` vs `5.8 MB`, opening MP3 inside intro window; already in the parking lot).
- `src/shared/gameRecords.ts`, `src/shared/profileSync.ts` and `src/shared/firebaseRecords.ts` remain in the repo only for `scripts/test-island-profile.mjs` and can be removed once that script is retired or migrated.
