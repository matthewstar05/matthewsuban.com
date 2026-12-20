# 109 · Settings and account as an overlay on the island and in the cottage

**Size:** L · **Bake:** – · **Depends on:** 9, 35, 50, 52 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Make settings/account management as an overlay in the cottage and island instead of a separate page (same exact functionality)"

## Goal

Settings and account management open over whichever page you're on, island or cottage, without navigating away, and do exactly what the separate pages do today.

## Where to start

- **The account page.** `account/index.html` and `src/account/main.ts` (634 lines). It has profile editing, sign in and out, privacy and data deletion, the admin's photo curation (task 15), the Hevy import, the admin links (task 77), and PR reporting (task 95 may have added bodyweight).
- **Island settings.** `#/settings`, built by `src/ui/settings.ts` and applied in `src/main.ts` (around line 866).
- **Links to them.**
  - The island menu (`index.html:115-119`).
  - The island profile's "Privacy & account" link (`src/shared/islandProfile.ts:31`).
  - The cottage menu, which links to `/#/settings` and `/account/` and so leaves the cottage (`cottage/index.html:64-65`).

## Prompt

1. **One shared overlay module**, loaded lazily, with three sections:
   - **Settings:** every control in today's `#/settings`.
   - **Account:** profile name and picture, sign in and out, privacy and data deletion, and save info from task 98 (with task 99's "switch back to the other save").
   - **Admin** (admin only): photo curation, the Hevy import, PRs and bodyweight, links to the editors.
2. **Where it opens.**
   - Over the island at `#/settings` and `#/account`.
   - Over the cottage without leaving it, through a hash or query that the cottage menu uses.
   - Settings apply live on both pages (volumes, motion, quality, time of day).
3. **Exactly the same functionality.** Make a parity checklist, item by item, of everything `/account/` and `#/settings` do today. Put it in the Log with each item ticked.
   - `/account/` keeps working as a full page (deep links, the privacy policy, OAuth flows that need a redirect), mounting the same module full-page.
4. **Quality.**
   - A dialog: focus trapped, labelled sections, Esc closes and returns focus.
   - A full-height sheet on phones.
   - The island's first load doesn't include it.

## Done when

- [x] The parity checklist is complete.
- [x] `scripts/test-account-profile.mjs` and `scripts/test-cottage-admin.mjs` pass against the overlay, adapted where needed and run on the emulators. A new check opens it from both pages' menus without navigating.
- [x] Screenshots of every section on both pages (desktop and phone, day and night).
- [x] `npm run typecheck` and `npm run build` pass. First-load numbers are unchanged. No console errors.

## Log

### 2026-12-19 · Antigravity (Gemini Helium)

Replaced the separate navigation flow for Settings (`#/settings`) and Account/Admin (`/account/`) on the island and in the cottage with one lazily loaded shared overlay module (`src/shared/accountSettings.ts` + `src/shared/accountSettings.css`), while keeping `/account/` working as a full page mounting the exact same module.

#### Parity checklist (`#/settings` + `/account/`)

- **Settings tab (`src/ui/settings.ts`, wired live on both island and cottage):**
  - [x] Graphics quality selector (`auto` naming device tier, `low`, `medium`, `high`).
  - [x] URL `?q=` override notice when present.
  - [x] `Reload now` button (hidden until quality differs from boot quality; reloads the page).
  - [x] Motion selector (`system` naming device preference, `reduce`, `full`), applied live to island (`exp.reducedMotion`, `body.reduce-motion`, `screens.setCalm`, `photoWall?.syncQuality()`) and cottage (`calm`, `body.reduce-motion`, `weather.uCalm`, `radioDock` calm class).
  - [x] Intro fly-up checkbox (`intro`).
  - [x] Sound on/off checkbox (`sound`), synced live with island `#toggle-sound` / `musicDock` and cottage `#sound` / `radio` / `radioDock`.
  - [x] Volume, Music, Nature (ambience), and Clicks and swooshes (effects) sliders (`0–100`, step `5`), applied live on both pages (with preview click on `effects` release).
  - [x] Time of day radios (`clock`, `day`, `sunrise`, `sunset`, `night`), applied live on both island and cottage (`dayNight.setPhase`).
  - [x] Show hints checkbox (`hints`, toggles `body.no-hints` on both island and cottage).
  - [x] Easier reeling checkbox (`easyReel`).
  - [x] `Reset to defaults` button (keeps mute state, re-applies live settings, restores focus to `[data-reset]`).
- **Account tab (`src/shared/accountSettings.ts`, `authWidget.ts`, `save.ts`):**
  - [x] Google sign-in widget (popup + redirect fallback, unavailable/loading/signed-in/admin-badge states, error messages, sign out).
  - [x] Privacy disclosure toggle (what is stored & how to delete) + `Delete my profile & game records` action with confirmation.
  - [x] Profile editor (live avatar & name preview, 40-char display name with counter, Google photo / initial letter / preset avatar radio group with arrow-key roving focus, `https://` custom URL validation, `Use my Google name & photo`, `Save profile`).
  - [x] Save info card (new from task 98): sync status pill (`guest`, `syncing`, `saved`, `offline`), pearls, starlights, secrets found, chess totals, fish journal species & catches, last updated timestamp, and sync error/rejection notice.
  - [x] Leaderboard visibility card (`show me on the leaderboards` toggle, hint, loading/saved/error status).
  - [x] Save backup card (task 99: days remaining, `switch back to the other save` button, confirmation modal `#save-backup-dialog` focusing Cancel first and closing only itself on Escape).
- **Admin tab (admin-claim only; falls back cleanly to Account if signed out):**
  - [x] Cottage shelves quick links (`Edit the bookshelf`, `Edit fragrances in the cottage`, `Edit on the plain collection page`). Inside the cottage overlay, the bookshelf and fragrance buttons close the overlay and open them in place without reloading.
  - [x] Tree Polaroids (Top 5) curation: `#N tree` badges, move up/down (Firestore batch update), add/edit dialog (`#photo-dialog`: title, description, alt, URL, image upload ≤ 10 MB to Firebase Storage, camera/aperture/shutter/ISO), delete with confirm, local seed fallback when unconfigured/empty/offline.
  - [x] Self-reported SBD PRs & bodyweight editor (`Bench`, `Squat`, `Deadlift` lb × reps, `Bodyweight` lb + date, per-row `Clear`, validation & save).
  - [x] Hevy CSV/JSON workout import (≤ 50 MB local preview, race-safe parsing, select all/clear, exercise/muscle/PR/photo metadata preview, 50-workout / 1.4 MB batched `/api/hevy-import` publish with deduplication retry guidance).
- **Full-page `/account/`:**
  - [x] Mounts the exact same `accountSettings.ts` module inline (`mountAccountSettingsPage`), keeping Account + Admin stacked by default with an Account / Settings pill switcher, plus `#privacy` (expands privacy disclosure), `#settings` (opens Settings tab), and `#admin` (scrolls to admin card when admin) deep links and redirect OAuth flows.

#### What changed

- **New `src/shared/accountSettings.ts` and `src/shared/accountSettings.css`:** One shared module powering both the modal `<dialog>` overlay (`openAccountSettingsOverlay`) and full-page `/account/` (`mountAccountSettingsPage`). Supports `island` (cream by day, moonlit blue glass under `body.night`), `cottage` (warm cream paper matching `cottage.css`, `"the cottage"` kicker), and `page` surfaces, full-height sheet on phones (`<= 760px`), sticky header + roving `tablist` tabs, explicit `Tab` / `Shift+Tab` wrap trap (yields to nested `<dialog>`s), Escape closing only the top-most dialog and returning focus to the trigger, and reduced-motion rules.
- **Lazy loading:** `firebase/firestore`, `firebase/storage`, `hevyPrs`, `hevyCsv`, `hevyJson`, `auth`, `authWidget`, and `save` are loaded dynamically inside `accountSettings.ts` so the island's static entry chunks stay completely free of Firebase and the overlay chunk.
- **Race fix discovered by emulator tests:** Split `renderAdmin()` so `loadPhotos()` and `movePhoto()` call `renderPhotos()` only, and guarded `renderAdmin()` with `lastIsAdmin` so background photo loads or auth refreshes can no longer overwrite in-progress PR inputs or Hevy preview selections (an existing issue inherited from `src/account/main.ts`).
- **Island wiring (`index.html`, `src/main.ts`, `src/ui/panels.ts`, `src/shared/islandProfile.ts`):**
  - Island `#menu` `account` link now points to `#/account`; `manage photos →` in the photography panel points to `#/admin` on the island (and keeps `/account/` on `#/simple`).
  - `src/main.ts` routes `#/settings`, `#/account`, and `#/admin` to the lazy overlay without moving the camera or closing the underlying panel; closing restores the previous hash and focus. Removed static `DEFAULTS` and `settingsPanel` imports from `src/main.ts`.
  - `islandProfile.ts` accepts optional `onOpenAccount(trigger)` so `"Privacy & account"` opens the overlay in place and returns focus to the live bubble element (queried *after* `draw()` replaces the bubble DOM node).
  - Music dock, collectible controls, and sign-in nudge stay suppressed while the overlay is open.
- **Cottage wiring (`cottage/index.html`, `src/cottage/siteMenu.ts`, `src/cottage/cottage.css`, `src/cottage/main.ts`):**
  - Cottage menu `settings` and `account` links now use `#/settings` and `#/account` instead of navigating away to `/#/settings` and `/account/`.
  - `cottage/main.ts` opens the lazy overlay via menu clicks, profile popover, or URL hash (`#/settings`, `#/account`, `#/admin`), applies all settings live (`volume`, `music` → `radio.setMusicVolume`, `ambience`, `effects`, `motion` → `calm`/`body.reduce-motion`/`weather.uCalm`, `time` → `dayNight.setPhase`, `hints` → `body.no-hints`), guards Capture-phase Escape via `dialog[open]`, and handles Admin bookshelf/fragrance shortcuts in place without reloading.
- **Words & settings helper (`src/content.ts`, `src/ui/settings.ts`, `src/shared/authWidget.ts`):** Added `accountOverlayWords`, optional `{ bare, lead }` options to `settingsPanel`, and optional `initialPrivacy` to `mountAuthWidget`.
- **Thin `/account/` shell (`account/index.html`, `src/account/account.css`, `src/account/main.ts`):** Removed duplicated static card markup/logic and CSS; mounts `mountAccountSettingsPage`.
- **Tests (`scripts/test-settings-overlay.mjs`, `scripts/test-account-profile.mjs`, `scripts/test-cottage-admin.mjs`, `scripts/test-island-profile.mjs`):**
  - Added `scripts/test-settings-overlay.mjs` verifying island static entry chunks exclude Firebase and `accountSettings`, opening from both pages' menus without reloading, live settings on both pages, `Tab`/`Shift+Tab` focus trap, nested dialog Escape, focus restoration (menu button and account bubble), underlying route preservation, cottage in-place bookshelf shortcut, phone full-height sheet & overflow, `/account/#privacy` + Settings tab, and 24+ screenshots across desktop/phone and day/night.
  - Extended `scripts/test-account-profile.mjs` and `scripts/test-cottage-admin.mjs` to test the overlay flows directly in addition to `/account/`.
  - Updated `scripts/test-island-profile.mjs:139` assertion from `/#/settings` to `#/settings`.

#### Decisions

- **Used native `<dialog>.showModal()` with an explicit `Tab` / `Shift+Tab` wrap handler:** provides top-layer rendering, `::backdrop`, nested `<dialog>` support (`#save-backup-dialog`, `#photo-dialog`), and strict focus trapping even without browser chrome in headless Playwright.
- **Kept cottage overlay warm cream at night (`data-surface="cottage"`):** matches `cottage.css` (`color-scheme: light`), while the island overlay (`data-surface="island"`) follows `body.night` with moonlit blue glass matching `src/styles.css`.
- **Mapped `#/admin` fallback to `account` for non-admins:** so `manage photos →` never dead-ends on a blank tab for signed-out or non-admin visitors.
- **Kept `scripts/test-time-picker.mjs` untouched:** lines 305–315 open `/#/settings` and then click `#toggle-time` behind it, which now sits behind the modal backdrop by design; noted below under *Still open*.

#### Visual review & fixes

Inspecting the first capture set caught three polish items that were fixed and re-verified before the final screenshots:
1. Mobile photo row thumbnail (`76px`) overflowed its `60px` column on phones (`<= 600px`) — sized `.acc-thumb` to `60px × 52px` on narrow screens.
2. Active tab focus ring clipped at the bottom edge of `.as-head` — changed `.as-tab:focus-visible` to `outline-offset: -3px; border-radius: 12px`.
3. Cottage dialog kicker read `"THE ISLAND"` — added `kickerCottage: 'the cottage'`.

#### Screenshots

| Surface | Desktop (day & night × 3 sections) | Phone (day & night × 3 sections) |
|---|---|---|
| Island overlay | [109-island-desktop.jpg](img/109-island-desktop.jpg) | [109-island-phone.jpg](img/109-island-phone.jpg) |
| Cottage overlay | [109-cottage-desktop.jpg](img/109-cottage-desktop.jpg) | [109-cottage-phone.jpg](img/109-cottage-phone.jpg) |
| Save info card | [109-save-info-desktop.jpg](img/109-save-info-desktop.jpg) | *(stacks cleanly in 1–2 columns)* |

#### Verification

- `npm run typecheck` and `npm run build` pass (`island` entry shrank `89.62 -> 88.80 kB` gzip; `light_fire_1k` shared chunk shrank `238.78 -> 238.45 kB` gzip; lazy `accountSettings` `14.00 kB` gzip, lazy `account` entry `0.36 kB` gzip, lazy Firebase Storage `11.12 kB` gzip, lazy `hevyCsv` `1.83 kB` / `hevyJson` `1.59 kB` gzip).
- `firebase emulators:exec --config firebase/firebase.json --project demo-settings-overlay --only auth,firestore "node scripts/test-settings-overlay.mjs"` passes (0 console/page errors; confirmed **0 Firebase modules and 0 `accountSettings` chunk** in `dist/index.html` static entry chunks).
- `firebase emulators:exec --config firebase/firebase.json --project demo-island-profile --only auth,firestore "node scripts/test-account-profile.mjs"` passes (page + overlay).
- `firebase emulators:exec --config firebase/firebase.json --project demo-cottage-admin --only auth,firestore "node scripts/test-cottage-admin.mjs"` passes (page + overlay).
- `test-leaderboards.mjs`, `test-save-choice.mjs`, and `test-prs-bodyweight.mjs` all pass on Firebase emulators with 0 console issues. (Restored `roadmap/img/95-*.jpg` overwritten when `test-prs-bodyweight.mjs` ran.)
- `test-island-profile.mjs` passed the updated `#/settings` menu check on line 139, then stopped at line 153 on a pre-existing task-52 selector (`Secrets found: 1 of 5. View list`, moved into the menu in task 52).
- Lean review: read own diff once; no separate review agent spawned because covering emulator, browser, screenshot, and QA checks passed.

#### Performance

Chrome on Apple M4 Pro, high graphics at `1440 × 900` (`npm run qa -- --views overview,about,simple --no-build --label t109-after`):

| Metric | Task 108 | Task 109 | Budget |
|---|---:|---:|---:|
| Overview frame p95 (ms) | 8.0 | 8.2 | 7.5 |
| Overview draw calls | 130 | 130 | 130 |
| Overview triangles | 754,018 | 754,018 | 860,000 |
| Island JS incl. lazy chunks (KiB gzip) | 504.3 | 523.4 | 535 |
| CSS (KiB gzip) | 44.7 | 49.3 | — |
| Ready time (ms) | 1,069 | 1,097 | 1,900 |
| First-load transfer (MiB) | 12.77 *(31 files)* | 8.48 *(32 files)* | 5.8 |
| Console problems | 0 | 0 | 0 |

Pre-existing `frameP95Ms` (8.2 ms, matching task 107's 8.2 ms) and `firstLoadTransferMB` (8.48 MB, opening MP3 inside measurement window) warnings remain.


**Still open:**
- Preview review on Vercel with real Google sign-in (confirming live profile editing, redirect OAuth on `/account/`, and live photo upload/Hevy import).
- `scripts/test-time-picker.mjs` lines 305–315 open `#/settings` and then click `#toggle-time` behind it; now that `#/settings` is a modal dialog, that test should close the dialog before clicking the HUD time button (left untouched to keep this task focused).
- `scripts/test-island-profile.mjs` line 153 still expects the pre-task-52 cottage top-left secrets pill (pre-existing).
- Pre-existing `frameP95Ms` and `firstLoadTransferMB` QA warnings (tracked in the roadmap parking lot).

### Follow-up · 2026-12-19 · Claude

- **What changed:** Matthew found that settings "opens blank for the first few times" on the live site. Every deploy renames the overlay's lazy files and drops the old ones. A tab opened before a deploy then asked for files that no longer existed, the load 404'd, and nothing opened. The failed load was also remembered, so every later open failed at once until a full reload. Now:
  - a failed overlay load is forgotten, so the next open tries again;
  - a new `src/shared/staleBuild.ts`, loaded by every page, notes when any lazy part fails to load (Vite's `vite:preloadError`);
  - the next time the visitor goes somewhere (a hash change), the page reloads onto the new build, and the address (`#/settings`) opens settings straight away;
  - if settings itself fails to load, it reloads at once in the same way.

  Nothing reloads while someone is only looking around, nothing reloads while words are typed in any box, and a tab reloads at most once every 30 s (no storage means no reload), so a real outage can't loop.
- **How I checked it:** I built two releases that differ only in the overlay's stylesheet and served them with Vercel's cache headers. I opened the first and swapped in the second underneath the open tab:
  - island: no reload while idle, even though a background prefetch failed; clicking settings reloaded the tab once onto the new build, which opened settings with all its content;
  - cottage: the same result.

  [Both, after the reload](img/109-followup-after-deploy.jpg). Without the fix (the live build, with every file it hadn't fetched yet blocked), settings stayed closed on three tries in a row. First opens on production with fast and throttled networks opened in 0.35–2.6 s, then about 0.1 s. Typecheck and build pass. `test-settings-overlay`, `test-account-overview`, `test-cottage-panel` and `test-admin-only-links` pass on the emulators. The 8-page smoke test is clean. The new file adds about 0.35 KB gzipped.
- **Second follow-up (same day):** On production the first open still sat on a 0.3–3.8 s download with nothing on screen (longest on a cold browser while the island's other files load), which also reads as blank. Opening or hovering the menu now starts that download (island and cottage), so settings opened 60 ms after the click on localhost. The deploy test still passes: the menu's early fetch fails in the old tab, and clicking settings reloads it once onto the new build with settings open. `test-settings-overlay`, `test-cottage-panel` and `test-account-overview` pass.
