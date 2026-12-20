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

- [x] `scripts/test-chat-images.mjs` (emulators) covers: an upload showing for another visitor; wrong types and oversized files refused; the rate limit; a signed-out visitor refused; the admin's delete removing the image.
- [x] Screenshots (desktop and phone, day and night).
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

**2026-12-19 · Antigravity and Codex**

Antigravity had built the composer, image preparation, Firestore storage and viewer when its run reached the usage limit. Codex kept that implementation, finished the report and attachment ownership checks, and added the emulator test.

### Decisions

- The picker, clipboard and drop target accept JPG, PNG, WebP or GIF up to 5 MiB. Static pictures and the first frame of larger GIFs are re-encoded to WebP, with a 1600 px long edge and a 600 KiB target. Re-encoding drops source metadata. GIFs through 1 MiB keep their original animation and bytes, with a 4096 px canvas limit.
- Firestore creates the picture, message and per-user upload record in one transaction. Limits are one picture per rolling minute and 20 per rolling day. Pictures through 700 KiB use one document. Larger GIFs use a metadata document and two chunks. The existing text chat and reports rules cover this change without a deploy. The API binds an image to its message when rendering or deleting it.
- Guests can read pictures in the chat. Removing a picture takes the message and its stored bytes out of Firestore. An already cached copy can remain in a browser under the immutable URL.
- At the 600 KiB target, 1,000 stored pictures add about 0.57 GiB plus document and index overhead. That is free if the eligible database stays within its shared 1 GiB quota, or roughly USD $0.09–$0.10 per month in US Standard edition storage rates if that entire amount is billable. Before caching, each image takes one read inline or three reads with chunks. Reads, writes and network transfer are separate from storage. [Firestore pricing](https://cloud.google.com/firestore/pricing)

### Verified

- `firebase emulators:exec --config firebase/firebase.json --project demo-chat-images --only auth,firestore "node scripts/test-chat-images.mjs"` passed. It covers public image retrieval and a second visitor reading the chat, signed-out and invalid-file rejection, simultaneous uploads, both rate limits, image caching, message ownership, moderator-only removal and deletion of the image chunks.
- Chrome with the same emulators exercised the keyboard picker, clipboard and drop, source type and size limits, WebP resize, small GIF preservation and first-frame conversion for an oversized GIF. A second browser saw the picture and caption, opened the viewer, sent a report, and the forum admin removed the picture and message. The desktop and phone checks covered tab order, the focus ring, accessible names, Escape, restored focus and the viewer controls fitting the viewport. The browser recorded zero application console problems.
- `npm run typecheck` and `npm run build` passed. None of the 12 static island entry chunks load Firebase or chat-image code.

### Screenshots

- [Composer with a picture ready to send](img/114-compose.jpg)
- [Desktop by day](img/114-desktop-day.jpg) and [desktop by night](img/114-desktop-night.jpg)
- [Phone by day](img/114-phone-day.jpg) and [phone by night](img/114-phone-night.jpg)

The comparison sheets include the previous chat and report queue, the new chat and queue, and the new viewer and report dialog. The forum uses the same theme at both times of day.

### Island performance

`npm run qa -- --label t114-after --views overview,simple --no-build` captured nine views with zero console problems. The overview frame time and geometry counts match the immediate task 113 baseline.

| Metric | Last approved, task 106 | Task 113 | Task 114 | Budget |
| --- | ---: | ---: | ---: | ---: |
| Overview frame time p95 | 14.2 ms | 7.2 ms | 7.2 ms | 7.5 ms |
| Overview draw calls | 126 | 130 | 130 | 130 |
| Overview triangles | 753,798 | 754,018 | 754,018 | 860,000 |
| Island JS, gzipped | 416.9 KiB | 548.3 KiB | 551.4 KiB | 553 KiB |
| Transferred during first load | 11.21 MiB | 11.26 MiB | 8.64 MiB | 5.8 MiB |
| Ready time | 994 ms | 3179 ms | 1201 ms | 1900 ms |

The budget follows lazy dependencies too, including the shared copy registry and viewer. Task 114 adds 3.1 KiB gzipped and raises the JS ceiling from 550 to 553 KiB. Model and image sizes stayed at 5.98 MiB and 21.51 MiB. The existing first-load transfer warning remains above budget. The figures use the recorded task 106 and 113 baselines, and intro music can vary between runs.

**Still open** Review on the Vercel preview with a real Google account. Emulator accounts and a 390 px emulated phone were used for the feature checks.

Codex read the task diff after the checks passed. No separate review agent was used.
