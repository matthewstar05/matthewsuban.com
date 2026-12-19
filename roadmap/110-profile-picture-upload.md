# 110 · Upload a profile picture and fit it in a circle

**Size:** M · **Bake:** – · **Depends on:** 50, 109 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Allow users to upload a profile picture in the profile menu instead of just linking something (actually disable the image link feature). and allow them to resize their pfp using a circle bubble thing like instagram's pfp editor"

## Goal

Visitors upload their own picture and fit it inside a circle by dragging and zooming, like Instagram's editor. Pasting an image link is no longer possible.

## Where to start

- `src/shared/auth.ts:161-170`. `updateMyProfile` allows only `https://` or `data:image/svg+xml` avatar URLs of up to 1000 characters. Also `saveCustomProfile` in `src/shared/firebaseProfile.ts`.
- Rules: `users/{uid}.avatarURL` must be a string of at most 1000 characters (`firebase/firestore.rules`).
- The profile editor: the account overlay (task 109).

## Prompt

1. **Upload, not links.** Replace the image-link field with "upload a picture": a file picker, drag and drop and paste on desktop, the camera roll on phones. Accept whatever the browser can decode (jpg, png, webp, and heic where supported), up to 10 MB. Keep "use my Google photo" and "remove picture".
2. **The circle editor.**
   - The picture sits under a circular mask. Drag to move it; pinch, the wheel or a slider zooms it, never smaller than the circle.
   - Arrow keys and ± work from the keyboard.
   - A live preview at three sizes.
3. **Output.** Crop in the browser to a 512×512 WebP of about 60 KB or less. Respect orientation and strip metadata.
4. **Storage, with no new infrastructure.**
   - `POST /api/avatar` (with the ID token) checks the bytes (magic number, size, decodability), rate-limits (about 10 a day), and stores the image in Firestore through the Admin SDK at `sites/{ns}/avatars/{uid}`, at most about 120 KB.
   - It sets `avatarURL` to a same-origin `/api/avatar?uid=…&v=<hash>`, which `GET /api/avatar` serves with long immutable caching.
   - Update the browser's validation to accept that path. The rules don't change: it's still a short string.
   - If Firebase Storage is already enabled for the project, it's an acceptable alternative. **Don't** enable billing or Storage yourself.
5. **Everywhere.** Uploaded pictures show wherever avatars do: the island bubble, the cottage chat, the forum, the leaderboards. Old link avatars keep working until changed. No new link avatars can be set.
6. **Deletion.** Deleting the account removes the avatar.

## Done when

- [ ] `scripts/test-avatar.mjs` (emulators) covers: an upload, crop and display round trip; wrong types and oversized files refused; another uid refused; the rate limit; deletion.
- [ ] Screenshots of the editor (desktop and phone, day and night).
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
