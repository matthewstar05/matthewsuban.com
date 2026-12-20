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

- [x] `scripts/test-avatar.mjs` (emulators) covers: an upload, crop and display round trip; wrong types and oversized files refused; another uid refused; the rate limit; deletion.
- [x] Screenshots of the editor (desktop and phone, day and night).
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Antigravity (Gemini Helium)

Replaced the profile image-link input with picture upload (file picker / camera roll on phones, drag-and-drop, and desktop paste) plus an Instagram-style circular crop editor that exports a metadata-free 512×512 WebP stored in Firestore through `/api/avatar`.

#### What changed

- **Upload instead of links (`src/shared/avatarUrl.ts`, `src/shared/auth.ts`, `src/shared/firebaseProfile.ts`, `src/shared/accountSettings.ts`, `src/content.ts`):**
  - Removed the `#profile-url` link field and replaced it with a dashed upload dropzone (**upload a picture**, **use my Google photo**, **remove picture**), keeping preset emoji choices and **Use my Google name & photo**.
  - `accept="image/*"` lets phones pick from the camera roll and desktops pick/drop/paste JPG, PNG, WebP, or HEIC (where supported), up to 10 MB source size.
  - `updateMyProfile` and `saveCustomProfile` now refuse any new arbitrary image link. They allow `null`, built-in presets, the signed-in user's own Google photo, their own `/api/avatar?uid=<uid>&v=<hash>` path, or their already-saved legacy link unchanged (so old link avatars keep working and renaming never wipes them).
- **Circle crop editor (`src/shared/avatarCrop.ts`, `src/shared/avatarEditor.ts`, `src/shared/accountSettings.css`):**
  - Pure normalized crop geometry (`panX`/`panY` in circle diameters, `zoom` in `[1, 4]`) keeps the image covering the entire circle — never smaller than the mask — and guarantees pixel-identical parity between previews and export.
  - Decodes via `createImageBitmap(file, { imageOrientation: 'from-image' })` with an `Image` fallback, capping huge photos at 2048 px on the long side for smooth mobile interaction.
  - Nested modal `<dialog>` (`#avatar-crop-dialog`) inherits island day/night and cottage cream themes, supports mouse/touch drag, two-finger pinch zoom, wheel zoom anchored at cursor, slider/`−`/`+`/`reset`, and keyboard controls (arrow keys pan, `+/−` zoom, `0` resets). Escape closes only the crop editor and returns focus to **upload a picture**.
  - Shows three live circular `<canvas>` previews (`profile` 64 px, `island` 44 px, `chat` 28 px) and exports a 512×512 WebP (stepping quality down from `0.86` to `0.22` to target ≤ 60 KB, stripping EXIF/metadata).
  - Updated `avatarEditor` so discrete keyboard, slider, and button zoom actions render synchronously instead of waiting for the next animation frame.
- **Server API & storage (`server/avatars.ts`, `api/avatar.ts`, `vite.config.ts`, `server/saveStore.ts`):**
  - `POST /api/avatar` verifies the Firebase ID token, refuses cross-uid overrides (`403`), requires `Content-Type: image/webp` (`415`), enforces the 120 KB hard limit (`413`), validates RIFF/WEBP magic bytes, exact RIFF chunk framing, non-animated VP8/VP8L/VP8X structure, allowed chunks only (no trailing `EXIF`/`XMP `), and dimensions `<= 512×512` in pure TypeScript (no native image dependencies), applies a rolling 10-uploads-per-24-hours limit (`429` with `Retry-After`) in `sites/{ns}/avatarLimits/{uid}`, stores raw bytes in `sites/{ns}/avatars/{uid}`, and sets `users/{uid}.avatarURL` to `/api/avatar?uid=<uid>&v=<hash>` with `customProfile: true` in one transaction.
  - `GET /api/avatar?uid=<uid>&v=<hash>` serves `image/webp` with `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: same-origin`, `ETag` + `304`, `public, max-age=31536000, immutable` when `v` matches, and `public, max-age=60` otherwise.
  - `DELETE /api/avatar` removes the caller's stored avatar bytes while preserving `avatarLimits/{uid}` (so deleting doesn't bypass the daily limit). Switching away from an uploaded avatar in `updateMyProfile` sends a best-effort `DELETE /api/avatar`.
  - `deleteUserSave` in `server/saveStore.ts` deletes both `sites/{ns}/avatars/{uid}` and `sites/{ns}/avatarLimits/{uid}`, so deleting the account removes the avatar completely.
  - Updated `vite.config.ts` to mount `/api/avatar` (`GET`/`POST`/`DELETE`) and send binary `Buffer` bodies (plus empty `204`/`304` bodies) instead of `response.text()`.
- **Displayed everywhere (`src/shared/islandProfile.ts`, `src/shared/authWidget.ts`, `src/cottage/fireside.ts`, `src/forum/main.ts`, `server/leaderboards.ts`):**
  - Updated all avatar allow-lists to accept `/api/avatar?uid=…&v=<hash>` via shared `isSafeAvatarUrl` / `isValidUploadedAvatarPath` alongside legacy `https://` and preset `data:image/svg+xml,` URLs. Added `object-fit: cover` and broken-image removal on forum comments so removed avatars never show broken icons.
  - No changes to `firebase/firestore.rules` (the stored URL stays a short string).

#### Decisions

- **Firestore bytes instead of Firebase Storage:** kept zero new infrastructure and zero billing/Storage setup, matching the prompt's preferred option and working identically on the Auth + Firestore emulators.
- **Pure-TS WebP validation instead of `sharp`:** avoided native binaries that complicate Vercel builds while strictly checking magic bytes, RIFF framing, chunk allowlist (blocking `ANIM`/`ANMF`/`EXIF`/unknown chunks), keyframe sync codes, and `<= 512×512` bounds.
- **Keep rate-limit doc separate from avatar bytes:** `DELETE /api/avatar` deletes only `avatars/{uid}` so users cannot reset the 10/day quota by deleting and re-uploading; account deletion removes both docs.
- **Keep `#profile-google` ("Use my Google name & photo") alongside the new "use my Google photo" and "remove picture" buttons** so existing account parity stays intact.

#### Screenshots

| Surface | Sheet |
|---|---|
| Circle crop editor · desktop (day & night) | [110-editor-desktop.jpg](img/110-editor-desktop.jpg) |
| Circle crop editor · phone 390×844 (day & night) | [110-editor-phone.jpg](img/110-editor-phone.jpg) |
| Profile card · upload dropzone & saved avatar (day & night) | [110-profile-card.jpg](img/110-profile-card.jpg) |

*(Note: the broken thumbnail in the first radio slot of `110-profile-card.jpg` is the offline test user's fake `https://example.com/alice-google.png` URL; the uploaded `/api/avatar` preview renders crisply. Also slightly widened horizontal padding on the editor's `reset` button after inspecting the first desktop sheet.)*

#### Verification

- `npm run typecheck` and `npm run build` pass (`island` entry `88.82 kB` gzip vs `88.80 kB` in task 109; lazy `accountSettings` chunk `17.63 kB` gzip; confirmed zero Firebase modules and zero `accountSettings` in static island entry chunks).
- `firebase emulators:exec --config firebase/firebase.json --project demo-avatar --only auth,firestore "node scripts/test-avatar.mjs"` passes (`stored 6054 bytes WebP 512×512`, 0 console/page errors): covers link removal, direct link refusal, legacy link preservation, upload + drag/wheel/slider/keyboard crop + 3-size previews, drag-and-drop, desktop paste, Escape closing only the crop dialog, Google photo / remove picture previews, non-image and >10 MB rejections, Firestore bytes/dimensions/size, immutable caching + `304` + stale-`v` short cache, display in auth strip / island bubble / leaderboards API / cottage chat / forum comment, `401`/`403` cross-uid/`415` bad types & animated WebP/`400` truncated & `EXIF` chunk/`413` oversized/`400` traversal, 10/day rate limit persisting across `DELETE`, and account deletion removing both avatar and limit docs.
- Adapted `scripts/test-account-profile.mjs` (asserts `#profile-url` is gone and `#profile-upload-btn` is visible) and ran `test-account-profile.mjs`, `test-leaderboards.mjs`, and `test-settings-overlay.mjs` on Firebase emulators — all pass with 0 console errors.
- Lean review: read own diff once; no separate review agent spawned because covering emulator, browser, screenshot, and QA checks passed.

#### Performance

Chrome on Apple M4 Pro, high graphics at `1440 × 900` (`npm run qa -- --views overview,about,simple --no-build --label t110-after`):

| Metric | Task 109 | Task 110 | Budget |
|---|---:|---:|---:|
| Overview frame p95 (ms) | 8.2 | 8.2 | 7.5 |
| Overview draw calls | 130 | 130 | 130 |
| Overview triangles | 754,018 | 754,018 | 860,000 |
| Island JS incl. lazy chunks (KiB gzip) | 523.4 | 528.7 | 535 |
| CSS (KiB gzip) | 49.3 | 49.9 | — |
| Ready time (ms) | 1,097 | 1,057 | 1,900 |
| First-load transfer (MiB) | 8.48 *(32 files)* | 11.26 *(31 files)* | 5.8 |
| Console problems | 0 | 0 | 0 |

Pre-existing `frameP95Ms` (8.2 ms) and `firstLoadTransferMB` (opening MP3 inside measurement window) warnings remain.

**Still open:**
- Preview review on Vercel with real Google sign-in (testing phone camera roll / HEIC decoding on Safari/iOS, live `/api/avatar` serverless upload & immutable CDN headers).
- Pre-existing `frameP95Ms` and `firstLoadTransferMB` QA warnings (tracked in the roadmap parking lot).
