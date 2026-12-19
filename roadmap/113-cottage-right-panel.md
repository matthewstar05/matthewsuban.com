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

- [ ] `scripts/test-cottage-panel.mjs` (emulators) covers:
  - to-do: add, edit, tick, reorder and delete; persistence for guests and accounts; the merge at sign-in;
  - the pomodoro's timing in a background tab (fake clock);
  - the ambience controls changing the sounds;
  - no overlap with the thing card;
  - swipe-down closing both sheets on a phone.
- [ ] Screenshots (desktop widths and a phone, day and night).
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
