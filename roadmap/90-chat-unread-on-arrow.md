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

- [ ] A test with two browser contexts: one posts, the other has the chat collapsed and sees the count go up, then opens it and sees it clear. A reload keeps the count. Use the Firestore emulator, as task 60's tests did.
- [ ] `npm run typecheck` and `npm run build` pass. Screenshots by day and night are in the Log. No console errors.

## Log
