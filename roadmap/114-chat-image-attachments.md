# 114 · Pictures in the fireside chat

**Size:** M · **Bake:** – · **Depends on:** 60, 98 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add attachments to the chat channels in the cottage (images, max size 5mb or something)"

## Goal

Signed-in visitors can share a picture in the fireside chat. A file of up to 5 MB goes in; a light, sensibly sized image comes out, shown in the message and opening full size.

## Where to start

- The chat: `src/cottage/fireside.ts` and `fireside.css`. Messages are `sites/{ns}/chatMessages`: signed-in create, public read, admin delete (`firebase/firestore.rules`).
- Server pattern: `server/firebaseAdmin.ts`, `api/*.ts`, and `vite.config.ts`'s `apiRoutes`. Vercel limits request bodies to 4.5 MB, so images are shrunk in the browser first.

## Prompt

1. **Attach.** One image per message, by picker, paste or drag and drop: jpg, png, webp or gif, up to 5 MB.
   - The browser shrinks it to at most 1600 px on the long edge as WebP (about q 0.82, aiming at ≤ 600 KB) and strips metadata.
   - A GIF stays animated if it's at most 1 MB; otherwise its first frame is used.
2. **Upload, with no new infrastructure, and no rules deploy.**
   - `POST /api/chat-image` takes the ID token, the image and the message text.
   - It checks the bytes (magic number, size), rate-limits (about 1 a minute and 20 a day per person), and stores the image in Firestore through the Admin SDK (split into chunks under 1 MiB if needed).
   - It **creates the chat message itself**, with `attachment: { id, w, h, color }`. The browser's own message rules don't need to change.
   - `GET /api/chat-image?id=` serves the image with long immutable caching.
   - Record the expected Firestore storage cost in the Log.
3. **Show.** A thumbnail in the message bubble, with a placeholder of the right shape until it loads (lazy). A click opens a full-size viewer styled like the photo viewer.
4. **Moderation.** The admin deleting a message deletes its image. The existing reports flow covers pictures too.

## Done when

- [ ] `scripts/test-chat-images.mjs` (emulators) covers: an upload showing for another visitor; wrong types and oversized files refused; the rate limit; a signed-out visitor refused; the admin's delete removing the image.
- [ ] Screenshots (desktop and phone, day and night).
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
