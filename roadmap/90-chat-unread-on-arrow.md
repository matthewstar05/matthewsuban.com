# 90 · Fireside chat: an unread count on the › arrow

**Size:** XS · **Bake:** – · **Depends on:** 60 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "chat red notification bubble on the > arrow (counts with how many unread messages)"

## Goal

On desktop, while the fireside chat is folded away, its › arrow carries a small red bubble with the number of unread messages.

## Where to start

- `src/cottage/fireside.ts`. The phone's open button already has a badge (`.fs-badge[data-unread]`, line 119). Unread counting and the collapsed state are at lines 293–304. The desktop arrow is the notch and `reopen` element.
- `src/cottage/fireside.css`.

## Prompt

1. Show the unread count as a red bubble on the desktop › arrow while the chat is collapsed.
   - Count messages from others that arrived while it was folded away, capped at "99+".
   - Reset when the chat opens.
   - Include the count in the arrow's `aria-label`.
   - A small pop when the number goes up (none under reduced motion), and styling for night.
2. Unread also counts across visits. Keep the time of the last message read in `localStorage`, and on load count newer messages from others, up to the cap. The phone badge uses the same count.

## Done when

- [x] A test with two browser contexts: one posts, the other has the chat collapsed and sees the count go up, then opens it and sees it clear. A reload keeps the count. Use the Firestore emulator, as task 60's tests did.
- [x] `npm run typecheck` and `npm run build` pass. Screenshots by day and night are in the Log. No console errors.

## Log

### 2026-12-19 · Codex

The folded arrow carries a red unread count, with the same number on the phone button. The badge stops at `99+` and
clears when the chat opens. The button's accessible name includes the count. The cottage keeps its cream chat panel
and uses a deeper red badge at night.

**Decisions**

- The first visit starts caught up with the latest message Firestore returns. After that, the saved timestamp is shared
  by the desktop arrow, the phone button and tabs on the same browser. Opening the chat or reading to the bottom
  advances it through the newest confirmed message.
- Task 60 already had badge elements on both buttons. The unread count now has its own query so it can reach beyond
  the 50 messages shown in the chat. Signed-in readers' own messages are excluded. The pop is off with reduced motion
  and on the low graphics tier.

**Screenshots**

The same three messages arrived after the reader's saved visit in each comparison.

| View | Before | After |
|---|---|---|
| Desktop, day | [Before](img/90-before-desktop-day.jpg) | [After](img/90-after-desktop-day.jpg) |
| Desktop, night | [Before](img/90-before-desktop-night.jpg) | [After](img/90-after-desktop-night.jpg) |
| Phone, day | [Before](img/90-before-phone-day.jpg) | [After](img/90-after-phone-day.jpg) |
| Phone, night | [Before](img/90-before-phone-night.jpg) | [After](img/90-after-phone-night.jpg) |

**Checks**

- `firebase emulators:exec --config firebase/firebase.json --project demo-fireside-unread --only auth,firestore "node scripts/test-fireside-unread.mjs"`
  passed with two signed-in Chrome contexts. One posted from the cottage and the other saw the count on its folded
  arrow. Verified reloads, counting while away, excluding your own posts, `99+`, and clearing on desktop and phone.
- Tab reaches the desktop arrow with a visible focus ring. Its accessible name and the phone button's name include
  the count. Enter opens the chat, Escape closes it with focus back on its button, and the phone sheet is hidden from
  assistive technology while folded. Reduced motion and the low graphics tier both skip the pop.
- Typecheck and build passed. I inspected the eight screenshots above. The cottage, island QA and simple page
  reported zero browser console problems.

**Island performance**

The task 79 comparison uses the saved QA run for `14c5ae8`. Before uses the task 89 checkout `4464921`.

| Metric | Task 79 | Before | Task 90 | Budget |
|---|---:|---:|---:|---:|
| Frame time, p95 | 6.8 ms | 5.9 ms | 5.9 ms | 7.5 ms |
| Draw calls | 126 | 126 | 126 | 130 |
| Triangles | 753,798 | 753,798 | 753,798 | 860,000 |
| JavaScript, gzip | 415.4 KB | 425.4 KB | 425.3 KB | 535 KB |
| Models and images | 27.48 MB | 27.49 MB | 27.49 MB | |
| First-load transfer | 5.27 MB | 8.77 MB | 8.49 MB | 5.8 MB |
| Ready time | 952 ms | 993 ms | 1,076 ms | 1,900 ms |

The first-load transfer warning predates this task. The chat code loads only in the cottage.

With the chat folded, the cottage measured 4.1 ms p95 before and 4.2 ms after, at 87 draw calls and 150,579
triangles in both builds. The compressed chat JavaScript and CSS grew by 735 bytes.

**Still open** Preview review.
