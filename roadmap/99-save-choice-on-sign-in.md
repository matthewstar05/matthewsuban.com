# 99 · Signing in keeps your progress: pick a save only when there's a real choice

**Size:** M · **Bake:** – · **Depends on:** 98 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Maybe implement some BTD6-esque system where users select between cloud saves or local or something (make it easy on the user though, lots of non-gamer/tech people might be visiting and if someone loads a new account from a basically blank one I don't even want them to see this selection screen.) add cool animations to this."

## Goal

Signing in never loses progress. Most people never see a choice: when one side is basically empty, the other is used without a word. Only when both this browser and the account have real progress do they get a friendly, animated choice between two saves, and the one not chosen is kept as a backup.

## Prompt

1. **Decide on its own whenever possible.** Define "basically blank" in `economy.ts`: no catches, no pearls, at most about a day's starlights, no purchases. On sign-in:
   - **this browser is blank:** load the account's save, with no screen;
   - **the account is blank:** import this browser's save (task 98's import), with a small toast: "your progress is saved to your account ✨";
   - **both have progress:** show the choice;
   - **already the same save:** nothing.
2. **The choice.**
   - A centred card dialog over the dimmed island, not a full-screen takeover.
   - Two cards, "this browser" and "your account". Each shows when it was last played (relative), pearls, starlights, fish caught, journal species, and the best fish (with its sprite once task 101 has shipped). Big numbers, plain words.
   - Each card has a "keep this one" button, and a line saying what happens: "your account will use this browser's progress".
3. **Low stakes.** The save not chosen is stored for 30 days in the account (written by the server, for example under `private/backups/<time>`). The account overlay (task 109, or `/account/` until then) offers "switch back to the other save".
4. **Animation.** The cards float in on a soft spring and their numbers roll up. The chosen card glows and flies into the account bubble, or the currency counter once task 104 exists, while the other fades away. Under reduced motion, a simple fade.
5. **Accessibility.** A proper dialog: focus trapped inside, labelled. Esc means "decide later": the account's save is used for now, this browser's save is kept, and it asks again at the next sign-in.
6. It works the same in the cottage, where people can also sign in.

## Out of scope

- Merging the two saves (it would invite confusion and abuse). The journal stays per save.

## Done when

- [x] `scripts/test-save-choice.mjs` (emulators) covers the four cases, the backup and switching back, Esc, and the cottage.
- [x] A frame strip of the animation and screenshots of the dialog, desktop and phone, day and night.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

**2026-12-19 · Codex**

The island and cottage load the account save and compare it with this browser's play. A blank browser goes straight to the account save. A blank account takes meaningful browser progress and shows a short confirmation. Matching saves go straight through. The choice shows the last played time, wallet, catches, journal species and longest fish for each save. On the full graphics path the cards float in, the totals count up and the chosen card flies to the account bubble. The low graphics tier and reduced motion use a fade.

### Decisions

- One day of starlights means eight, the three-light daily reward plus five one-light stars. A fish, pearls, a purchase, a chess result or a discovered secret is enough to count as progress. Save comparison ignores bookkeeping timestamps and uses the progress stored in the save.
- Escape and “decide later” use the account save for this sign-in. The browser save stays in place across refreshes and page changes. Signing out resets the defer decision.
- The task 98 import now runs against an empty destination and keeps its existing wallet and inventory clamps. Choosing either side is a replacement. A quiet import also keeps a backup if the near-empty account held a small amount of progress. The journal stays with its save. The server keeps claim cooldowns and action IDs across switches. Pending offline actions stay with the save they were made on.
- The server saves the other copy under the account's private save document for 30 days. The account page offers the most recent alternate. Switching swaps the two saves and gives the outgoing copy 30 days. The server refuses expired copies, prunes them during later save checks and removes backups on account deletion. Firestore's existing default-deny rules cover the private documents.

### Verified

- Ran `scripts/test-save-choice.mjs` and the task 98 `scripts/test-save.mjs` regression suite against the Firebase Auth and Firestore emulators. Covered all four sign-in outcomes, choosing either save, Escape, refresh and a second tab, signing in again, the cottage's reduced-motion path, restoring in `/account/`, expiry and deletion. Checked stale revisions, duplicate restore requests and keeping claim guards across a switch. The island's static entry still has zero Firebase SDK modules.
- Playwright inspected the dialog's accessible name and content, focus on the first control, Tab and Shift+Tab wrapping, Escape, and initial focus on Cancel for the restore confirmation. Captured and inspected the before and after desktop and phone views, day and night. The test harness sent the demo photography feed to Firestore's emulator and stubbed the cottage radio so the save tests could check for console warnings and errors without those external integrations.

[Island before and after](img/99-island.jpg) · [Cottage before and after](img/99-cottage.jpg) · [Account before and after](img/99-account.jpg) · [Switch confirmation](img/99-switch-confirmation.jpg)

![The chosen browser card flying into the island account bubble](img/99-animation.jpg)

### Performance

`npm run typecheck` and `npm run build` passed. The production overview and `#/simple` QA run recorded zero console problems. The isolated performance run reached the island in 1,091 ms against a 1,900 ms budget.

| Overview measurement | Last approved, task 79 | Task 98 | Task 99 |
| --- | ---: | ---: | ---: |
| Frame p95 | 8.7 ms | 5.9 ms | 6.0 ms |
| Draw calls | 125 | 126 | 126 |
| Triangles | 748,906 | 753,798 | 753,798 |
| JavaScript, gzip | 419.7 KB | 446.5 KB | 452.7 KB |
| Models / images | 5.98 / 21.50 MB | 5.98 / 21.51 MB | 5.98 / 21.51 MB |

The desktop budget is 7.5 ms p95, 130 draw calls, 860,000 triangles and 535 KB gzipped JavaScript. The existing opening music can push measured first-load transfer above the 5.8 MB budget. The task 98 build transferred 12.64 MB when “stardust” loaded, and task 99 transferred 8.35 MB when “sunflower” loaded. Removing the opening track's bytes from the measured totals gives 5.29 MB before and 5.30 MB after.

Read the diff after verification. Separate review skipped.

**Still open** Preview review with real Google sign-in. The emulator checks used synthetic accounts.
