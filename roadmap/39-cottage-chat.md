# 39 · Cottage interior: the chatroom

**Size:** M · **Bake:** no · **Depends on:** 35, 37 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Chatroom inside of the house too pulled from the logic of my legacy website"

## Goal
The laptop on the cottage desk opens a live chatroom where signed-in visitors can talk, using the same messages as your legacy site's chat.

## Prompt
1. **Port the logic** of `useLiveChat.ts` (legacy `src/hooks/`) to plain TypeScript in `src/cottage/chat.ts`:
   - The `chatMessages` collection via `getCollections()`.
   - The last 100 by `createdAt`, the `getDocs` probe then the `onSnapshot` listener.
   - `addDoc` with author fields from the auth profile.
   - Message shape `ChatMessage` (`src/types/community.ts` in legacy): text 1–500 characters.
2. **UI:** a cosy chat window styled like the laptop screen (CRT-ish from task 7, warm): avatars, names, timestamps, auto-scroll that pauses when you scroll up, "sign in to chat" from task 35.
3. Unsubscribe when the window closes. Basic throttle on sending. Plain-text rendering only.
4. **Moderation:** admin can delete messages. Check the rules allow exactly that.

## Done when
- [x] Two browsers signed in as different users see each other's messages live (`sites/main/chatMessages`, `getDocs` probe + `onSnapshot`, `limitToLast(100)`). Signed-out users can read chat cleanly and see the Google Sign-In widget to post.
- [x] Plain-text XSS escaping verified (`<script>` / `<img onerror>` rendered literally), client send throttle (`2.5 s`) + 500-char limit, pause-on-scroll auto-scroll with jump button, admin delete (`isAdmin` claim), and clean listener unsubscribe on card close.

## Log
**2026-12-06 · ready for review**
- Ported legacy `useLiveChat` logic to plain TypeScript in [src/cottage/chat.ts](../src/cottage/chat.ts), loaded lazily only when clicking **Matthew's laptop** inside `/cottage/` ([src/cottage/main.ts](../src/cottage/main.ts)).
- Added warm retro CRT laptop chat styling in [src/cottage/cottage.css](../src/cottage/cottage.css) using the shared Google sign-in widget (`mountAuthWidget`).
- Verified in Firebase Auth + Firestore Emulators with two Playwright browser contexts (`desktop` + `phone`): real-time cross-browser delivery, XSS escaping, live admin message deletion propagating to both clients, card close cleanup, and 0 console errors.
