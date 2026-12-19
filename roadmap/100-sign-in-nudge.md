# 100 · First visit: a small "save your progress" nudge

**Size:** S · **Bake:** – · **Depends on:** 48, 98, 99 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "For a user's first website visit -> recommend a sign in? (browser cache this, and just a little notif, not a popup covering the whole screen) I guess we need to browser cache for this but basically I want someone to be able to save their browser progress into a google account if they (let's say, already caught some fish)."

## Goal

New visitors get one small, polite note suggesting they sign in to keep their progress, and one more the first time they actually have progress worth keeping. That's all.

## Prompt

1. **The first-visit note.**
   - A small toast in the island's own notification style (task 48's), never a modal.
   - It appears about 20–30 s after the intro has finished and the visitor has started looking around. Never during the intro or a camera flight, and never over an open panel on a phone.
   - Text along the lines of "sign in with Google to keep your progress on every device", with **sign in** and **not now** (×).
2. **The progress note.** Once, the first time a guest has real progress (their first fish, or their first starlights), for example "you caught your first fish! sign in to keep it". It uses the same component.
3. **Remember.** Use `localStorage` (`island-nudge-v1`). After "not now" twice, or after signing in, never again. Signed-in browsers never see it. The simple page doesn't show it.
4. **Both pages.** The cottage page shares the component, since a first visit can start there.
5. **Accessibility.** `role="status"`, no focus stealing, reachable by keyboard. Signing in from it goes through task 99's flow.

## Done when

- [x] A test with a fresh browser and a fake clock covers: shown once after the intro; never during the intro; "not now" honoured; the progress note after the first catch; nothing for signed-in visitors.
- [x] Screenshots, desktop and phone, day and night.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

**2026-12-19 · Codex**

The island and cottage share a small toast that gives guests time to look around before suggesting Google sign-in. The first fish or starlights can earn a second note. Both use the existing account sign-in and save flow, so a new account can keep the catches already in that browser.

### Decisions

- The welcome waits about 25 seconds after arrival. Flights, menus and panels defer it on both screen sizes. At the pond, the progress note waits until the catch card is closed and the rod is idle.
- The browser remembers each note when it appears, so a reload or a visit to the other scene cannot repeat it. Escape and the × both count as “not now.” One dismissal leaves the other note available. Two dismissals or a successful sign-in anywhere on the site retire the toast for that browser.
- Existing guest catches and starlights can trigger the progress note. It can take priority over a welcome that was hidden for a flight or panel. The starlights message invites the guest to start saving to an account because task 99 treats one day of free starlights as a blank save.
- The toast uses the island’s cream and dark blue notification colors, with a still appearance on low graphics and reduced motion.

### Verified

- Ran `scripts/test-sign-in-nudge.mjs` against the Firebase Auth and Firestore emulators. Fresh browsers and a fake clock covered the intro delay, first catch and starlights, phone panel and flight deferral, two dismissals, reload and cross-page history, and suppression for a signed-in browser after sign-out. The toast opened the Google emulator sign-in, and task 99’s import kept the catch in the new account.
- Playwright checked the status live region, Tab order, visible focus, Escape, focus staying where it was when the note appeared, and reduced motion. Reviewed the before and after captures at 1440×900 and 390×844, by day and night. Verified the simple page and 3D views with zero browser console warnings or errors.
- `npm run typecheck` and `npm run build` passed. The island’s static entry has no Firebase or nudge chunks.

| Before and after | Desktop | Phone |
| --- | --- | --- |
| Island welcome | [Desktop](img/100-overview-desktop.jpg) | [Phone](img/100-overview-phone.jpg) |
| First catch at the pond | [Desktop](img/100-fishing-desktop.jpg) | [Phone](img/100-fishing-phone.jpg) |
| Cottage welcome | [Desktop](img/100-cottage-desktop.jpg) | [Phone](img/100-cottage-phone.jpg) |

### Performance

| Overview measurement | Last approved, task 79 | Before | After | Budget |
| --- | ---: | ---: | ---: | ---: |
| Frame p95 | 8.7 ms | 5.9 ms | 5.8 ms | 7.5 ms |
| Draw calls | 125 | 126 | 126 | 130 |
| Triangles | 748,906 | 753,798 | 753,798 | 860,000 |
| JavaScript, gzip | 419.7 KB | 452.7 KB | 454.2 KB | 535 KB |
| Models / images | 5.98 / 21.50 MB | 5.98 / 21.51 MB | 5.98 / 21.51 MB | |
| Ready time | | 961 ms | 997 ms | 1,900 ms |

The existing opening track brought measured first-load transfer to 12.64 MB. The rest of the measured load accounted for 5.30 MB against the 5.80 MB budget, matching task 99’s measurement.

Read the diff after the checks passed. Separate review skipped.

**Still open** Preview review with a real Google account. The sign-in and import checks used synthetic accounts in the emulators.
