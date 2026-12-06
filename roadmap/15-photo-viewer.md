# 15 · Polaroid photo viewer with zoom and pan

**Size:** M · **Bake:** no · **Depends on:** 14 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** “clicking on a single photo zooms it in and makes the whole page about that picture (my 5 favorite photos). This way users can admire each photo, zooming in on it, etc. I want it to show up as a polaroid that frames the picture accurately showing up on the screen, allowing me to zoom in and out to check out certain parts of the photo as well.”

## Goal
Opening one of the five curated photography-view photos fills the screen with a polaroid that fits the picture’s real proportions. Visitors can zoom into detail, pan around, read its caption and story, and move to another favourite.

## Prompt
1. **Route** `#/creative/photography/<n>` (from task 14) opens a full-screen viewer over the island. The island dims and blurs behind it, and the camera can drift slowly toward the tree.
2. **Initial five photos.** Use the legacy gallery items chosen for task 14, with their source images and available captions and alt text.
3. **The polaroid:**
   - A cream frame with the classic thicker bottom border, sized to the photo’s real aspect ratio, portrait or landscape, never cropped.
   - A slight paper texture and drop shadow.
   - The real caption in a handwritten-style font (add one webfont, subset, under 30 KB).
   - Optional place, date, camera or film details only when present in source metadata.
   - The opening animation flies the polaroid from its spot on the tree to the centre. Reduced motion uses a fade.
4. **Zoom and pan:**
   - Wheel, trackpad pinch and touch pinch zoom around the cursor or fingers. Drag to pan. Double-click or double-tap toggles fit / 2.5×. `+`/`-`/`0` keys.
   - Panning is clamped so the photo never leaves the frame.
   - Load a large version only when zoomed past about 1.5×, so the first view stays fast.
5. **Next and previous:** arrows on screen, ←/→ keys, swipe on phones. Wraps around. Each move updates the URL.
6. **Photo delivery and admin follow-up.** Use image variants of around 1600 and 3200 pixels when the source images support them, and load the larger variant on zoom. The viewer can ship with task 14’s local seed. After task 35, let Matthew manually replace photos, reorder the five, and edit captions and optional stories. Reuse the legacy photo library and its admin workflow where possible. Enforce the admin claim on every save. Keep public read access and use the local seed if the published selection is empty or unavailable.
7. **Accessibility:** the viewer is a dialog with focus trapped, the alt text and caption announced, and Escape back to the photography view. Expose zoom controls and photo navigation to keyboard and assistive technology.

## Done when
- [ ] The five selected legacy photos open as polaroids with correct proportions and real captions and alt text. Zoom reveals full-resolution detail. Panning is clamped, smooth at 60 fps on desktop and usable on phone.
- [ ] Opening a photo downloads under about 600 KB until zoom.
- [ ] Next/previous, deep links, Escape and the browser back button all work.
- [ ] The local fallback seed continues to work if backend reads are empty or unavailable.
- [ ] Once task 35 auth is available, an authenticated admin can replace, reorder and caption photos, and backend authorization rejects non-admin writes. Public visitors can still read the published photos.

## Needs from you
No initial photo exports or captions are needed. The initial five come from the actual legacy photography gallery. After task 35, an admin can replace or edit them.

## Log
**2026-12-05 · ready for review** (the public viewer. Admin editing waits on task 35.)

### What you'll see
- **Opening a photo** (a polaroid on the tree, the panel's grid, or a link to `#/creative/photography/<n>`) fills the screen with that photo as a polaroid.
  - The island dims and blurs behind it and holds still. The header and back button step aside.
  - The polaroid flies out of the spot you clicked, tilting slightly as it comes. A deep link fades it up from just below centre. With reduced motion it simply fades in.
- **The polaroid** fits the photo's real shape, never cropped: cream card with a light paper grain and a soft drop shadow. The frame is 5% of the photo's width on the sides and top and 20% at the bottom. The caption and note are handwritten in the bottom border ("Morro Rock", "PC: Caden Upson"). Under the card, in small type, the camera and exposure, only for photos whose files carry them: "Fujifilm X100VI · f/2.0 · 1/75 s · ISO 500 · +0.33 EV · June 19, 2026". Big Sur and Montaña De Oro have no metadata, so they show none.
- **Zooming:**
  - The mouse wheel or a trackpad pinch zooms around the pointer, and a two-finger pinch around your fingers.
  - A double-click or double-tap toggles between fit and 2.5×.
  - The `+`, `−` and `0` keys and the toolbar's − / fit / + buttons do the same.
  - Up to 6×. Dragging pans, and the photo always fills its window, however far you drag. When zoomed in, the arrow keys pan.
  - Past 1.5× the large copy (3200 px, or 2048 px for Morro Rock) swaps in once it's decoded.
- **Moving between photos:** ‹ › in the toolbar, ← / → when not zoomed, or a swipe at fit on a phone. It wraps from 5 to 1 and back, and the URL follows ("2 / 5" in the toolbar).
- **Closing:** Escape, the × button, a click outside the polaroid, or the browser's back button (one photo at a time, as the URL changed) return to the photography view.

![Opening Morro Rock from the tree (mid-flight, then open), zoomed in on the rock, and Big Sur (portrait) at night](img/15-viewer.jpg)

![Joshua Tree on a phone](img/15-viewer-phone.jpg)

### Decisions
- **Loaded only when a photo opens.** The viewer is its own chunk: 3.9 KB gzip of JS, 1.6 KB of CSS and the font. The first load is unchanged (5.41 MB). Opening a photo downloads 318 KB in all: the 1600 px photo (283 KB for Morro Rock), the viewer and the font. That's under the ~600 KB limit until you zoom.
- **The font:** Caveat Medium (SIL Open Font License, the licence file is next to it), cut down to Latin letters, accents and punctuation. That's 20 KB, against 51 KB for Google's Latin file. It's self-hosted with the viewer, so nothing loads from Google for it.
- **The island pauses** 0.7 s after a photo opens (after the flight) and starts again on closing. The blur behind then costs nothing, and panning has the whole frame budget.
- **Keyboard and screen readers:**
  - The viewer is a modal dialog labelled by the caption, and Tab cycles inside it.
  - It takes the focus on opening, so the keys work at once, and gives it back on closing.
  - Each photo is announced as "Photo 2 of 5: Morro Rock." followed by its alt text, and zoom changes as "Zoomed to 221 percent". Zoom buttons that can't do anything are disabled.
  - The photo itself can be focused, and its label is the alt text plus how to zoom and move.
- **The simple page** keeps its lightbox: it has no photo routes.
- **Not done:** the island's camera drifting toward the tree behind the photo (the prompt's "can"). The pause makes more difference.

### Checked
- `npm run typecheck` and `npm run build` pass.
- **Desktop browser script:**
  - Clicking polaroid 2 on the tree opens `#/creative/photography/2`, focused, announced, with the 1600 px file, and the island pauses.
  - Six wheel steps zoom to 2.2× around the pointer and swap in `morro-rock-2048.jpg`.
  - A 3000 px drag is clamped exactly at the edge: translate 463.8 × 309.2 px at 2.21× in a 768 × 512 window.
  - `0` fits, `+` gives 1.6×, `−` goes back to fit. A double-click gives 2.5×, another fits.
  - → goes to /3. ← from 1 wraps to /5, and → from 5 to /1. Three quick ← presses from 4 land on /1.
  - Tab stays inside the dialog.
  - Back steps through the photos' URLs, forward reopens, Escape closes to `#/creative/photography`, and the island runs again.
  - A grid photo opens /5, and a click outside the polaroid closes it.
- **Every photo's shape** at 1440 × 900: the landscapes' windows are 768 × 512 (3:2) in an 845 × 704 card, the portraits' 402 × 603 (2:3) in a 442 × 703 card.
- **Phone** (390 × 844, touch): a two-finger pinch zooms to 3.7×, a double tap fits again, and a swipe left goes from /4 to /5.
- **Reduced motion:** opening runs only a fade, with no flight or scale.
- **Panning** (uncapped Chrome, pointer moves every frame for 2 s): frames stay well under 1 ms. 0 console errors or warnings in all of the above.
- **QA** (`npm run qa`, 69 shots): every budget passes. p95 6.0 ms, 120 draw calls, 744k triangles, first load 5.41 MB, ready in 1.14 s, JS 276.0 KB gzip (+4.3), 0 console problems.

### Still open
- **Admin editing (prompt step 6, the last "Done when").** Replacing, reordering and captioning the five photos, enforcing the admin claim on every save, and keeping public reads with the local seed as the fallback. All of it needs task 35's sign-in, which is waiting on Firebase access.
