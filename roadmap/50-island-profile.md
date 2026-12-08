# Task 50 · Island Google profile and game records

## Goal

Place the Google sign-in control and account photo immediately left of the hamburger. Use the shared forum account, and persist chess totals and the fish journal per signed-in visitor with migration of local records.

## Acceptance

Verify signed-out play, account change, a fresh browser session, private cross-account data, reload persistence, and shared forum identity using a safe test account or emulator.

## Log

Planned against `0eadd3e`.


**2026-12-08 · implemented and emulator verified, deployment pending**
- Added lazy `mountIslandProfile(host)` in `src/shared/islandProfile.ts` with standalone theme-aware CSS: Google photo/initials bubble, accessible disclosure, totals, sign-in/sign-out, shared forum and privacy links. The island integration places its host immediately before the hamburger and imports it after entry, preserving the Firebase-free initial island path.
- Shared forum/cottage/account auth initializes the same profile sync. Auth generations discard stale asynchronous profile responses when accounts change; the new identity is published before network profile reads.
- Added a Firebase-free record store and private `sites/main/users/{uid}/gameRecords/{contributionId}` sync. Immutable per-action contributions merge counts across devices, preserve each fish's largest catch and earliest date, and deduplicate reconnect/reload retries. Legacy `chess-v1` and `fishing-v1` totals are imported once; guest records transfer to exactly one account, with separate later guest records and per-account unfinished chess sessions. Original legacy keys remain recoverable. Corrupt fields are bounded/filtered, unavailable storage retains a memory copy, and missing Firebase configuration preserves guest play.
- Chess, fishing and discovery counters now read the current identity. Privacy copy discloses private records; explicit account deletion removes cloud game records and that browser's account cache/session before deleting the profile/account.
- Verified via `npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-island-profile --only auth,firestore 'node scripts/test-island-profile.mjs'` using synthetic accounts and isolated Chrome contexts. Checks cover guest play, legacy migration, sign-out/account change, reload and fresh browser persistence, forum identity, two-device totals/best/first dates, offline reconnect, missing configuration, quota-error memory retention, actual chess finish/fishing record hooks, HUD disclosure/Escape, account deletion, owner reads/list/create/delete, immutable updates, and 20 denied cross-account/anonymous/schema/role-escalation attempts. Emulator compiled the rules successfully. No production writes or Google login were performed.
- Rules audit for the new private collection: `{"score":5,"summary":"Owner-only immutable contributions with bounded validated fields; tested in isolated emulators","findings":[]}`. Existing public legacy collections were preserved rather than broadened. No separate review stage was added after covering checks passed.
- Live limitation: the private rules are versioned but **not deployed**. Production cross-device sync remains pending the owner's explicit rules-deployment approval and a real Google sign-in check. Public config was read only to confirm the existing `(default)` database is STANDARD / FIRESTORE_NATIVE; no identity or provider settings were changed.

**2026-12-08 · integration import boundary and measured SDK cost**
- Replaced auth's ineffective dynamic import of the already statically imported sync module with a static deletion-helper import. `initProfileSync(subscribeAuth)` now receives the shared observer from its callers; its AuthState import is type-only, so auth and sync have no runtime module cycle. Island mounting API and sign-in/migration/deletion behavior are unchanged.
- Re-ran TypeScript, diff whitespace checks, the complete isolated emulator/browser fixture, and production Vite builds into `/tmp/msweb-profile-split`. All passed; the production build no longer reports `INEFFECTIVE_DYNAMIC_IMPORT`.
- Build graph measurement: the island entry plus all recursively reachable static chunks contains **zero Firebase modules**. Its account feature remains dynamically loaded after island entry. The HUD module is 3,409 bytes raw / 1,640 gzip; the shared Firebase/auth module is 603,187 bytes raw / 180,437 gzip in this build.
- Rendered source attribution before final chunk minification: Firestore 426,161 bytes, Firestore's `re2js` dependency 229,389, Auth 151,716, Firebase app/util/transport helpers 114,712, and Storage 41,006; other helpers and app wrappers account for the remainder. These attribution sizes cannot be added to estimate gzip bytes. Auth supports Google identity/popup/redirect/persistence, while full Firestore supports the required listener and transaction behavior. `re2js` is an actual dependency of the installed full Firestore SDK, rather than profile UI code.
- A meaningful additional split would separate an Auth-only initializer and defer Firestore/profile sync until there is a signed-in user. Storage can also move to an account-only initializer because island profiles do not upload assets. Both require coordinated shared Firebase initializer and account-page changes beyond this integration fix. Merely renaming chunks or changing the SDK's static imports into equivalent imports would not reduce transferred bytes. Current initial-island loading remains Firebase-free.

**2026-12-08 · finished and checked by Claude after Codex hit its usage limit**
- Codex's last step, splitting Firebase Auth from Firestore, was complete when it stopped: `firebaseAuth.ts`, `firebaseProfile.ts`, `firebaseRecords.ts` and `firebaseStorage.ts` are separate lazy modules, the build has no ineffective-dynamic-import warning, and the full emulator suite above passes again on the final code.
- What a signed-out visitor downloads (production build): the 3 KB profile chunk and the Auth SDK (103 KB raw, 31.7 KB gzipped), about a second after entering. Firestore (138 KB gzipped) is fetched only once someone signs in. `qa/budget.json` raises `jsGzipKB` 343 → 535 for this on purpose (the QA figure counts every chunk the island can ever load).
- The bubble sits immediately left of the hamburger, follows day and night, and its panel closes with Escape (checked at 1440×900 and 390×844).
- Still needs you: deploy the Firestore rules (from `firebase/`: `firebase deploy --only firestore:rules`, project `msweb-29031`) and sign in with a real Google account once in production.
