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

- [ ] `scripts/test-save.mjs` passes on the Auth and Firestore emulators, calling the API through `vite preview` or the handlers directly. It covers:
  - migration from the legacy keys; guest play; import on sign-in; two devices;
  - the offline queue replaying; repeated action ids being harmless;
  - and each refusal above: a forged size, a second daily claim after a time-zone change, collecting a star again after a reload, catches too fast, NaN, negative or huge numbers, buying without the balance, another user's uid, a missing or expired token.
- [ ] Deleting the account removes the save.
- [ ] Today's fishing, chess and secrets still count, unchanged, for guests and accounts.
- [ ] The production build's island entry still reaches zero Firebase modules for a signed-out visitor (measured as in task 50).
- [ ] `npm run typecheck` and `npm run build` pass. No console errors. The Log documents the API, the caps and every Decision.

## Log
