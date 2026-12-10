# 60 · Cottage live chat: a fireside chat column with an hour of history

**Size:** L · **Bake:** no · **Depends on:** 35, 39, 55, 59 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Above the music control on the left on desktop, Add a vertical chat bar in the same aesthetic as the
> rest of the UI where users can chat with each other live. Make it so that the live chat is persistent for 1 hour (not
> including stored data in the browser), so if I enter the cottage I can see all of the chats for the last hour. On
> mobile this might have to be like a button somewhere to open up the chat due to the limited space."

## Goal

Visitors in the cottage can talk to each other live. On a desktop the chat is a tall, narrow column on the left, above
the music player, in the cottage's cream-and-ink glass style. On a phone it's a chat button that opens a sheet. Opening
the cottage shows every message from the last hour, kept on the server rather than in the browser. Older messages fall
away on their own. Reading is open to everyone; writing needs the island's Google sign-in. The laptop's old chat moves
here.

## Prompt

1. **Data (`src/cottage/fireside.ts`, new; reuses `sites/{ns}/chatMessages`).**
   - **Query:** `where('createdAt', '>=', Timestamp.fromMillis(now − 60 min))`, `orderBy('createdAt')`, `limit(200)`,
     live through `onSnapshot`.
   - **Pruning:** a 30 s timer drops messages as they pass the hour, each fading out first.
   - **New messages:** written as today (`text`, `authorId`, `authorName`, `authorAvatarURL`, `createdAt`), with
     `expiresAt` = now + 1 h, so a Firestore TTL policy can delete them (that switch is an account chore, O4 below).
   - **Rules:** the existing rules already allow it (signed in, own `authorId`, 1–500 characters). No rules change and
     no deploy.
   - **Cooldown and length:** a client cooldown of 2.5 s, and 280 characters in the box, with a live counter from 240.
   - **Removed:** the old laptop chat code, `mountCottageChat` and its CSS. Task 55 already took it off the desk.
2. **The column (desktop ≥ 900 px wide).**
   - **Placement:** pinned to the left edge above the music dock: about 300 px wide, from below the top HUD to just
     above the dock, with a 12 px gap.
   - **Style:** frosted cream glass by day and night glass at night, as the HUD pills are, with rounded corners.
   - **Header:** "fireside chat", a small live dot that pulses gently while connected (grey with "reconnecting…" while
     not), and a collapse chevron. Collapsed, it's a slim tab with the unread count. Remember the state in
     `cottage-v1`.
   - **Messages:**
     - avatar (Google picture or initial), name, time ("2m ago", refreshed every 30 s, with the exact time on hover)
     - your own messages tinted and right-aligned
     - consecutive messages from one person grouped under one name
     - a soft fade at the top edge of the scroll area
     - "New messages ↓" when you've scrolled up
     - the empty state: "No one's said anything in the last hour. Say hello by the fire."
   - **Composer:**
     - signed in: a single-line box that grows to three lines, with Enter to send and Shift+Enter for a new line
     - signed out: "sign in with Google to chat" through the shared auth widget, compact
     - **The hour:** a quiet note under the box, "messages fade after an hour".
   - **Admin:** a small × on each message to delete it (the existing rule).
   - **Making room:** the column takes space from the picture. Make `slide()` in `main.ts` frame close-ups in the space
     between the column and a side card, so the thing you clicked isn't hidden behind the chat. When the column is
     collapsed, it doesn't count.
3. **The button and sheet (phones and narrow screens).**
   - A round chat button at the bottom left, above the music dock, with an unread badge.
   - It opens a bottom sheet with the same chat: a drag handle, about 70% of the screen, and the keyboard pushes the
     composer up (`visualViewport`).
   - Swipe down or × closes it, and Escape too.
   - While the sheet is open the room stays visible above it, and the room's own bottom sheet (a card) closes the chat
     first.
4. **Unread and sound.**
   - Unread counts messages that arrive while the column is collapsed or the sheet is closed, not your own.
   - A soft "tick" on new messages, on the effects bus, off by default, with a switch in the column's ⋯ menu.
5. **Robustness.**
   - Firebase not configured: the column shows "chat is resting" and never errors.
   - Offline: "reconnecting…", with messages kept on screen.
   - Long words wrap (`overflow-wrap: anywhere`). Text is escaped and never parsed as HTML.
   - A burst of 50 messages renders without jank (one `requestAnimationFrame` batch).
6. **Words** in `src/cottage/content.ts`: titles, the empty state, placeholders, the hour note, sign-in, errors.

## Polish

- **Arrival:** the column eases in from the left 600 ms after the cottage's intro lands, and arriving messages slide up
  1 px with a short fade.
- **Night:** the column's glass darkens to the night palette with warm text, so it doesn't glare beside the fire.
- **Focus:** Tab reaches the column after the HUD and before the room buttons. The log is `role="log"` with polite
  announcements of new messages ("Anna: hi!"). The composer has a label.
- **Escape:** in the composer, Escape blurs it (task 53's rule), and a second Escape goes on to the room.
- **Frame time:** chat updates cost no 3D frame time (DOM only), and the room's frame budget is unchanged with the
  column open.

## Out of scope

- Who's here (presence). It needs a heartbeat write per visitor and a rules change. Parking lot.
- Links, images and emoji pickers in messages.
- The TTL policy itself (account chore O4).

## Done when

- [ ] Two browsers, two accounts: messages appear live both ways. A third, signed-out browser reads along. Opening the
  cottage shows the last hour (checked with a message seeded 59 and 61 minutes old). A message disappears as it passes
  the hour.
- [ ] Desktop column, collapse and unread, the phone button and sheet with the keyboard up, day and night, close-ups
  framed beside the column. Screenshots of each.
- [ ] Admin delete works. Firebase-off and offline states. Keyboard and screen reader. No console errors. Typecheck and
  build.

## Log
