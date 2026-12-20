# 113 · The cottage's right side: a to-do list, a pomodoro timer and the ambient controls

**Size:** L · **Bake:** – · **Depends on:** 38, 59, 60 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "on the right side of the cottage page, add an account-based todo-list like virtual cottage 2, and a pomodoro timer and ambient controls (move ambient controls away from the gramophone). Additionally, on mobile let me swipe down the chat or todolist."

## Goal

A cozy column on the cottage's right side, mirroring the fireside chat on the left, with three parts:
- **To-do:** a to-do list tied to your account, like Virtual Cottage 2's.
- **Focus:** a pomodoro timer.
- **Ambience:** the room's sound controls, moved here from the gramophone.

On phones, both the chat and this panel are bottom sheets you can swipe down to close.

## Where to start

- **The chat column to mirror.** `src/cottage/fireside.ts` and `fireside.css`:
  - the collapsed notch and `reopen`;
  - `COLLAPSE_KEY`;
  - the phone sheet (`sheet-open`);
  - `desktopWidth()` at `fireside.ts:397`, which lets the 3D view make room.
- **What's on the right now.** The thing card, `aside#card` (`cottage/index.html:74`).
- **The gramophone card.** `src/cottage/main.ts:483-489` holds the "Fire & weather sounds" and "Chat notification sound" checkboxes. The sounds are in `src/cottage/Sound.ts`, the weather button is `#weather` in the HUD, and the music is `src/cottage/LofiRadio.ts`.
- **Where to-dos are stored.** `sites/{ns}/users/{uid}/settings/{settingId}` is already owner read and write in the rules, so `settings/todo` needs no deploy. The cottage page already loads Firestore for the chat.

## Prompt

1. **The column.** It matches the chat's look: collapsible with a ‹ notch, remembered between visits. When a thing's card opens on the right, the column folds away (or the card stacks), so they never overlap at widths from 1024 to 1920. The 3D view makes room for it, as it does for the chat.
2. **To-do** (in the spirit of Virtual Cottage 2).
   - Add, edit, tick off (a satisfying check animation and a soft sound), reorder by dragging or keyboard, delete, clear the done ones.
   - Signed in: saved to `settings/todo`, working offline.
   - Signed out: kept in `localStorage`, with "sign in to keep your list on every device". It's merged into the account at the first sign-in.
   - Limits: 100 items of 200 characters.
3. **Focus.**
   - A pomodoro of 25/5 by default, with a long break every fourth round. Lengths can be changed.
   - Start, pause, reset, skip. A ring showing progress. A gentle chime that follows mute and volume.
   - While running, the tab title shows the time left.
   - Time is kept with timestamps, so it stays right in a background tab.
   - An optional "pause the radio during breaks".
   - Sessions finished today are counted.
4. **Ambience.**
   - Move the "fire & weather sounds" and "chat notification sound" toggles here.
   - Add a volume slider for each sound (fire, rain, snow wind, room tone) and the weather choice (clear, rain, snow), kept in sync with the HUD's weather button.
   - The gramophone card keeps only the record controls.
5. **Phones.**
   - The chat and this panel each open as a bottom sheet, one at a time.
   - Swiping down on the sheet's handle or header (or on its content, when scrolled to the top) closes it, with momentum. A tap outside also closes it.

## Done when

- [x] `scripts/test-cottage-panel.mjs` (emulators) covers:
  - to-do: add, edit, tick, reorder and delete; persistence for guests and accounts; the merge at sign-in;
  - the pomodoro's timing in a background tab (fake clock);
  - the ambience controls changing the sounds;
  - no overlap with the thing card;
  - swipe-down closing both sheets on a phone.
- [x] Screenshots (desktop widths and a phone, day and night).
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Antigravity

Added a matching cream-paper column on the cottage's right side (`src/cottage/rightPanel.ts`, `rightPanel.css`) with **to-do**, **focus** (pomodoro), and **ambience** tabs, moved the room sound toggles off the gramophone card, and added shared mobile bottom-sheet swipe-down with momentum and tap-outside scrim (`src/cottage/sheetSwipe.ts`) for both the right panel and the fireside chat.

#### Changed
- **Right column & framing (`src/cottage/rightPanel.ts`, `rightPanel.css`, `main.ts`, `cottage.css`, `fireside.css`):**
  - Mirrors the fireside chat's cream paper, dot grid, rounded corners, and `‹` / `›` notch-and-edge-tab collapse (remembered in `cottage-right-panel-collapsed`, active tab in `cottage-right-panel-tab`).
  - Lazy-loaded after the room shows (`rightPanel` `10.05 KB` gzip, `sheetSwipe` `1.49 KB` gzip); adds zero Firebase SDK or cottage panel code to the island's static entry.
  - Folds away cleanly (`suppressed`) whenever a thing card or fragrance cabinet opens so it never overlaps at `1024`–`1920` px, and returns to its previous open/closed state when the card closes.
  - `framed()` and `slide()` now account for both columns symmetrically (using target width rather than mid-transition bounding rect). On `900`–`1180` px both columns narrow to `288 px` and stop cleanly above `.room-nav` so the cottage, side panels, music dock, and room buttons stay separate.
- **To-do list (`settings/todo` + guest `localStorage`):**
  - Add, inline edit (`Enter` saves, `Escape` cancels without closing the panel), tick off with springy SVG checkmark draw + pop ring + soft sound (`Sound.todoCheck` / `todoUncheck`), pointer drag reordering on the grip handle, keyboard reordering (`ArrowUp` / `ArrowDown` on grip, `Alt+ArrowUp` / `ArrowDown`, and accessible up/down buttons), delete, and clear done.
  - Enforces `100` items and `200` characters per item.
  - Signed out: persists in `cottage-todo-v1` with `"sign in to keep your list on every device"` and a Google sign-in button.
  - Signed in: syncs to `sites/{ns}/users/{uid}/settings/todo` (already owner read/write — no Firestore rules deploy needed), keeps an account-scoped offline cache (`cottage-todo-account-v1`) with dirty-write retry on reconnect (`"saved on this device · waiting to sync"`), and merges guest items into the account on sign-in without duplicating existing ids or trimmed lowercase text.
  - Placed the row action buttons (`↑ ↓ ✎ ×`) in a slim right-aligned second line so task text always has full row width and clicking text to edit is never intercepted by an overlaid toolbar.
- **Focus (Pomodoro):**
  - Default `25 / 5 / 15` with a long break every 4th round; lengths configurable (`focusMin` 1–120, `shortMin` 1–60, `longMin` 1–60, `longEvery` 2–8) and persisted in `cottage-pomodoro-v1`.
  - Start/pause/resume, reset, skip, phase switcher pills, SVG progress ring, round dots, gentle chime routed through `fx` (`Sound.pomodoroChime`, respects mute and volumes), live countdown in the tab title while running (restored when stopped), and compact running countdown badge on the collapsed edge tab / mobile button.
  - Timestamp-based (`endsAt`) so background tabs stay accurate. Optional `"pause the radio during breaks"` pauses on entering a break and resumes on returning to focus (clearing if manually restarted during the break). Counts finished focus sessions per local day.
- **Ambience (`src/cottage/Sound.ts`, `main.ts`):**
  - Moved `"fire & weather sounds"` and `"chat notification sound"` out of the gramophone card (which now keeps only `"Drop/Lift the needle"` and `"Next station"`) and removed the unused `.radio-ambience` CSS rule.
  - Added per-sound volume buses and sliders (`fire`, `rain`, `snow wind`, `room tone`) plus a weather picker (`clear`, `rain`, `snow`), all saved in `cottage-v1` and kept in sync with the HUD `#weather` button and fireside chat bell. Added a quiet wood-warmth `roomToneBed()`.
- **Mobile bottom sheets (`src/cottage/sheetSwipe.ts`, `fireside.ts`, `rightPanel.ts`):**
  - Stacked the right-panel trigger button above the fireside chat button on `< 900 px` viewports; only one sheet opens at a time.
  - Added swipe-down to close on either sheet's header/handle or scrollable body when `scrollTop <= 1`, with release-velocity momentum, native-scroll protection, rubber-band resistance, reduced-motion instant close, and a shared translucent scrim (`cottage-sheet-scrim`) so tapping outside closes the open sheet.
- **Words (`src/cottage/content.ts`):**
  - All new copy lives in `rightPanel` inside `src/cottage/content.ts`.

#### Decisions
- Default the right column to collapsed on first visit (matching `fireside.ts`'s `COLLAPSE_KEY` convention) so first-time visitors see the full cottage with symmetrical edge tabs (`›` left, `‹` right), and remember the user's open/closed choice between visits.
- Keep an account-scoped `localStorage` offline cache alongside Firestore's `onSnapshot` because `src/shared/firebase.ts` uses default in-memory Firestore cache; this guarantees offline edits survive a full page reload and sync cleanly on reconnect without altering Firebase initialization across the rest of the site.
- Leave `registerCottageCopy` untouched for task 113 to avoid expanding task 112's editable copy key registry outside this task's scope.
- Advance completed pomodoro sessions to the next phase in a paused state with a gentle chime and announcement rather than auto-starting unattended sessions.

#### Checked
- `npm run typecheck` and `npm run build` pass (`island` static entry has `0` Firebase / `rightPanel` / `fireside` / `sheetSwipe` chunks).
- `firebase emulators:exec --config firebase/firebase.json --project demo-cottage-panel --only auth,firestore "node scripts/test-cottage-panel.mjs"` — **PASS** (`0` unexpected console errors):
  - Guest to-do CRUD, Escape-cancels-edit without closing panel, pointer drag + keyboard reorder, reload persistence, clear done, 200-char clamp & 100-item cap.
  - Guest-to-account merge (deduplicated existing text, cleared `cottage-todo-v1`, persisted to `sites/main/users/alice/settings/todo`), offline edit + reconnect sync, and Firestore rules refusing cross-account read/write (`403`, `403`).
  - Pomodoro under Playwright fake clock: countdown + tab title, background fast-forward past 25 min, `1` → `4 sessions today`, long break after round 4, radio pause on break & resume on focus, custom length persistence.
  - Ambience switches, HUD `#weather` ↔ Ambience sync, fireside bell ↔ Ambience sync, channel sliders persisted in `cottage-v1`, gramophone card keeps only record controls, zero overlap between columns, `room-nav`, music dock, and cards across `1024×768`, `1280×800`, `1440×900`, and `1920×1080`.
  - Mobile `390×844`: non-overlapping floating buttons, mutual exclusivity between sheets, tap-outside scrim close, header swipe-down, momentum flick, small-drag snap-back, scroll-top swipe-down vs scrolled-down safety, and `Escape`.
- `npm run qa -- --views overview,simple --no-build --label t113-after`:
  - `overview`: `181.7 fps`, `p95 7.2 ms` (max `7.5`), `render 4.3 ms`, `130` calls (max `130`), `754,018` tris (max `860,000`), `jsGzipKB 548.3 KB` (max `550`, `+0.8 KB` from `cottage/content.ts` in lazy copy registry), `consoleProblems 0`.
  - Pre-existing warnings unchanged: `firstLoadTransferMB 11.26 MB` (max `5.8`, opening audio MP3) and transient `readyMs 3,179 ms` (max `1,900`).
- Visually inspected all screenshots (fixed two real issues found along the way: `1024 px` `.room-nav` clearance and full-width to-do row layout so action buttons never intercept click-to-edit).
- Skipped extra review subagents because all emulator, UI, build, and QA checks pass (lean reviews rule).

#### Screenshots
- ![Desktop 1440 day, to-do](img/113-desktop-1440-day-todo.jpg)
- ![Desktop 1440 night, to-do](img/113-desktop-1440-night-todo.jpg)
- ![Desktop 1440 night, focus](img/113-desktop-1440-night-focus.jpg)
- ![Desktop 1440 day, ambience](img/113-desktop-1440-day-ambience.jpg)
- ![Desktop 1024 day, both columns](img/113-desktop-1024-day-both.jpg)
- ![Desktop 1024 day, gramophone card open](img/113-desktop-1024-day-records.jpg)
- ![Phone 390 day, collapsed buttons](img/113-phone-390-day-closed.jpg)
- ![Phone 390 day, to-do bottom sheet](img/113-phone-390-day-todo-sheet.jpg)
- ![Phone 390 night, fireside chat bottom sheet](img/113-phone-390-night-chat-sheet.jpg)

#### Still open
- Preview review on Vercel with real Google sign-in and touch swipe testing on a physical phone.
- Note: `jsGzipKB` is now `548.3 / 550 KB`.
- Pre-existing `firstLoadTransferMB` and transient `readyMs` QA warnings remain.

### 2026-12-19 · Claude (follow-up)

- **Changed.** The to-do list's "sign in with google" box and its "nothing on your list yet" note stayed on screen when they should hide: their own `display` rules beat the `hidden` attribute. Added `[hidden]` rules for both, so signed-in visitors no longer see the sign-in box and the empty note goes away once there are tasks.
- **Checked.** `scripts/test-cottage-panel.mjs` on the emulators, with two new checks (no sign-in box once signed in, no empty note with tasks); all checks pass with no console errors.
