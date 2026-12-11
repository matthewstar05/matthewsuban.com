# 60 · Cottage live chat: a cozy fireside chat column with its whole history

**Size:** L · **Bake:** no · **Depends on:** 35, 39, 55, 59 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Above the music control on the left on desktop, Add a vertical chat bar in the same aesthetic as the
> rest of the UI where users can chat with each other live. Make it so that the live chat is persistent for 1 hour (not
> including stored data in the browser), so if I enter the cottage I can see all of the chats for the last hour. On
> mobile this might have to be like a button somewhere to open up the chat due to the limited space."
>
> **Changed (2026-12-10, after the first draft):** "Fix the fireside chat to show profile pictures in like little
> bubbles, make it not disappear after 1 hour (but you have to scroll up to see cached messages), and then also don't
> make it code-esque. Make it cozy vibes with a font and UI matching the rest of the interactables in the cottage. For
> some reason it has a light and dark mode? make it always cream-colored. Additionally, make it so its collapse button
> is actually a left facing arrow in a notch extended on the right side of the chat, and to open it back up you hit a
> right facing arrow on the very left side of your screen (for desktop, atleast; mobile can have a different system).
> Actually please redesign the chat as a whole to make it more cozy and aesthetic." The plan below follows the change:
> no hour limit, always cream, the notch and the edge tab.

## Goal

Visitors in the cottage can talk to each other live. On a desktop the chat is a tall, cream column on the left, above
the music player, in the cottage's paper-and-ink style (Fredoka and Nunito, like the cards). On a phone it's a round
chat button that opens a sheet. Opening the cottage shows the latest messages, kept on the server; scrolling up brings
older ones back, page by page, to the very first. Reading is open to everyone; writing needs the island's Google
sign-in. The laptop's old chat goes.

## Prompt

1. **Data (`src/cottage/fireside.ts`, new; reuses `sites/{ns}/chatMessages`).**
   - **Query:** the latest 50, `orderBy('createdAt')` with `limitToLast(50)`, live through `onSnapshot`.
   - **Scroll-back:** near the top of the log, the next 40 older (`endBefore` the oldest shown, `limitToLast(40)`) load
     with "gathering older stories…", keeping the reader's place. At the first message: "✦ the very first words by
     this fire ✦". A message that slides out of the live window stays on screen; only a real delete removes one.
   - **New messages:** written as today (`text`, `authorId`, `authorName`, `authorAvatarURL`, `createdAt`). No
     `expiresAt`: nothing expires.
   - **Rules:** the existing rules already allow it (signed in, own `authorId`, 1–500 characters). No rules change and
     no deploy.
   - **Cooldown and length:** a client cooldown of 2.5 s, and 280 characters in the box, with a live counter from 240.
   - **Removed:** the old laptop chat code (`src/cottage/chat.ts`, `mountCottageChat`) and its `.chat-*` CSS. Task 55
     already took it off the desk.
2. **The column (desktop ≥ 900 px wide).**
   - **Placement:** pinned to the left edge (the same edge as "back to the island" and the music dock) above the
     dock: 320 px wide, from below the top HUD to just above the dock.
   - **Style:** always cream paper (`#fffaf0`, a faint dot texture), day and night alike, with rounded corners. No dark
     mode anywhere in the cottage.
   - **Header:** a little flame in a round badge, "fireside chat" and "pull up a chair and say hello", and an ember
     that glows while connected (dim with "reconnecting…" while not).
   - **Collapse:** a left-pointing arrow in a notch on the column's right edge. Collapsed, the column slides away and a
     right-pointing arrow tab waits at the very left edge of the screen, with the unread count. Remembered.
   - **Messages:**
     - the Google picture in a round bubble with a cream ring (or a tinted initial), name, time ("2 min ago",
       refreshed every minute, with the exact time on hover)
     - soft rounded speech bubbles; your own tinted peach and on the right
     - consecutive messages from one person grouped under one picture and name; "today", "yesterday" and dates between
       days
     - "new messages ↓" when you've scrolled up
     - the empty state: "it's quiet by the fire. be the first to say hello ✦"
   - **Composer:**
     - signed in: your picture, a box that grows to three lines, with Enter to send and Shift+Enter for a new line
     - signed out: "sign in to join the conversation by the fire" and a "sign in with google" button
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
   - A soft "tick" on new messages, on the effects bus, off by default, with a little bell in the column's header to switch it (and the same switch in the gramophone's card).
5. **Robustness.**
   - Firebase not configured: the column shows "chat is resting" and never errors.
   - Offline: "reconnecting…", with messages kept on screen.
   - Long words wrap (`overflow-wrap: anywhere`). Text is escaped and never parsed as HTML.
   - A burst of 50 messages renders without jank (one `requestAnimationFrame` batch).
6. **Words** in `src/cottage/content.ts`: titles, the empty state, placeholders, the hour note, sign-in, errors.

## Polish

- **Arrival:** the column eases in from the left 600 ms after the cottage's intro lands, and arriving messages slide up
  1 px with a short fade.
- **Night:** the column stays cream (your call): only the room around it changes.
- **Focus:** Tab reaches the column after the HUD and before the room buttons. The log is `role="log"` with polite
  announcements of new messages ("Anna: hi!"). The composer has a label.
- **Escape:** in the composer, Escape blurs it (task 53's rule), and a second Escape goes on to the room.
- **Frame time:** chat updates cost no 3D frame time (DOM only), and the room's frame budget is unchanged with the
  column open.

## Out of scope

- Who's here (presence). It needs a heartbeat write per visitor and a rules change. Parking lot.
- Links, images and emoji pickers in messages.
- Deleting old messages (the hour limit and its TTL policy, O4, were dropped on 2026-12-10).

## Done when

- [x] Two browsers, two accounts: messages appear live both ways. A third, signed-out browser reads along. Opening the
  cottage shows the latest messages; scrolling up loads older ones, back to the first, without losing your place.
- [x] Desktop column, collapse and unread, the phone button and sheet with the keyboard up, day and night, close-ups
  framed beside the column. Screenshots of each.
- [ ] Admin delete works. Firebase-off and offline states. Keyboard and screen reader. No console errors. Typecheck and
  build.

## Log

### What shipped (2026-12-10 and 11: a draft in the working tree, redesigned by Claude after your note, finished by Codex)

> "Fix the fireside chat to show profile pictures in like little bubbles, make it not disappear after 1 hour … don't
> make it code-esque … always cream-colored … its collapse button is actually a left facing arrow in a notch extended
> on the right side of the chat, and to open it back up you hit a right facing arrow on the very left side of your
> screen"

- **A cozy column** (`src/cottage/fireside.ts`, `fireside.css`) in the cottage's cream and rounded type, the same as its
  cards, in the day and at night (the dark variant is gone). A little campfire heads it ("fireside chat · pull up a chair
  and say hello"). Messages are soft bubbles beside round profile pictures, grouped by person, with "yesterday"-style
  day dividers and "the very first words by this fire" at the very top.
- **The whole history:** the newest 50 come live; scrolling up loads 40 older at a time, back to the first message,
  holding your place. Nothing expires after an hour any more, so no rules change was needed.
- **Folding away (desktop):** a left arrow in a notch on the column's right edge folds it; a right arrow at the very left
  edge of the screen brings it back, with an unread count. It starts folded (your choice in `f310d20`) and remembers.
- **Phone:** a round chat button beside the radio opens a bottom sheet with a handle and a ⌄ to close it, also with the
  unread count.
- **A soft tick** when someone writes, switched by a little bell in the header (and the same switch in the gramophone's
  card), off by default.
- Signed out, you can read along; "sign in with google" sits at the bottom. The admin sees a × on each message. Offline,
  the messages stay and the header's ember says "reconnecting to the chat".
- The old laptop chat (`src/cottage/chat.ts`) and its terminal styles are gone.

### Checked (Claude, Chrome)

- Desktop at night and by day, open and folded; the phone's sheet; aligned with "back to the island" and the radio
  (`qa/60/`).
- Offline and back: "reconnecting to the chat", then connected again by itself, messages kept. (The console's errors
  there are Chrome and Firebase reporting the dropped network.)
- Signed out: the existing message reads along, with the sign-in button.
- **Not checked:** the admin delete and sending from two real accounts. Both need a Google sign-in, so they're for you;
  Codex's emulator run below covers live delivery between two clients.

### Codex's checkpoint

- **2026-12-11, localhost:** An isolated Firebase emulator held 120 synthetic messages. The newest 50 loaded first, older pages brought the total to 120, and a new message arrived in a second browser. A previously paged message stayed present exactly once as the live window advanced. Scroll anchoring held the first visible message within about 4 px during pagination. Browser checks also covered desktop collapse and reopen, mobile sheet controls, cream in both lighting modes and alignment with the radio and back button.
