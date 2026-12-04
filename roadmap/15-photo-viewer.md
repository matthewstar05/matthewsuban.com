# 15 · Polaroid photo viewer with zoom and pan

**Size:** M · **Bake:** no · **Depends on:** 14 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "clicking on a single photo zooms it in and makes the whole page about that picture (my 5 favorite photos). This way users can admire each photo, zooming in on it, etc. I want it to show up as a polaroid that frames the picture accurately showing up on the screen, allowing me to zoom in and out to check out certain parts of the photo as well."

## Goal
Opening a photo fills the screen with a polaroid that fits the picture's real proportions. You can zoom right into the detail, pan around, read its caption and story, and step to the next favourite.

## Prompt
1. **Route** `#/creative/photography/<n>` (from task 14) opens a full-screen viewer over the island. The island dims and blurs behind it, and the camera can drift slowly toward the tree.
2. **The polaroid:**
   - A cream frame with the classic thicker bottom border, sized to the photo's real aspect (portrait or landscape), never cropped.
   - A slight paper texture and drop shadow.
   - The caption in a handwritten-style font (add one webfont, subset, under 30 KB).
   - Optional details: place, date, camera / film simulation.
   - The opening animation flies the polaroid from its spot on the tree to the centre. Reduced motion: fade.
3. **Zoom and pan:**
   - Wheel, trackpad pinch and touch pinch zoom around the cursor or fingers. Drag to pan. Double-click or double-tap toggles fit / 2.5×. `+`/`-`/`0` keys.
   - Panning is clamped so the photo never leaves the frame.
   - Load a large version only when zoomed past about 1.5×, so the first view stays fast.
4. **Next and previous:** arrows on screen, ←/→ keys, swipe on phones. Wraps around. Each move updates the URL.
5. **Photo pipeline:** put originals in `photos/` (outside `public/`). Add a `sharp`-based script (`npm run photos`) that writes `public/photos/<id>-{1600,3200}.webp`, reads EXIF for the optional details, and writes width/height into `content.ts`, or a generated `photos.json` imported by it.
6. **Accessibility:** the viewer is a dialog with focus trapped, the alt text and caption announced, and Escape back to the photography view.

## Done when
- [ ] Your 5 photos open as polaroids with correct proportions. Zooming reveals full-resolution detail. Panning is clamped, smooth at 60 fps on desktop and usable on phone.
- [ ] Opening a photo downloads under about 600 KB until you zoom.
- [ ] Next/previous, deep links, Escape and the browser back button all work.

## Needs from you
Your 5 favourite photos (full-resolution exports), plus a caption and an optional short story for each.

## Log
*(filled in while working)*
