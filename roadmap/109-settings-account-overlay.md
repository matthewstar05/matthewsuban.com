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

- [ ] The parity checklist is complete.
- [ ] `scripts/test-account-profile.mjs` and `scripts/test-cottage-admin.mjs` pass against the overlay, adapted where needed and run on the emulators. A new check opens it from both pages' menus without navigating.
- [ ] Screenshots of every section on both pages (desktop and phone, day and night).
- [ ] `npm run typecheck` and `npm run build` pass. First-load numbers are unchanged. No console errors.

## Log
