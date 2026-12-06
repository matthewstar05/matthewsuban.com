# 14 · Photography view: select a photo, return to the grove, and open the Fuji page

**Size:** M · **Bake:** maybe · **Depends on:** 7 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** “once in the photography section, separate the pictures, and make it so I can either select on each photo or select the tree to go back, or select go back on the right side” · “right bar has a photo album link that goes to a different 3js photo album website, and a link to @mattypops_fuji, which is also on the photo album subpage as a linnk”

## Goal
In the photography view, each polaroid on the tree is independently selectable. Selecting one opens that photo. Selecting the tree or a clear back control returns to the grove. The panel links to Matthew’s photography page and Instagram.

## Prompt
1. **Today:** the eight `Slot_photo_0..7` empties (`blender/lib/props.py`, `charms()`) get runtime picture planes in `src/world/Screens.ts`. All of them share `hotspot = 'photography'`, and the panel shows a masonry grid.
2. **Initial photo set.** Choose five from the [public legacy photography gallery](https://matthewsuban.com/photography) for the initial tree, panel and viewer. The route is in `../legacy stuff/port/legacy-website/src/app/photography/page.tsx`. Keep the real images and available captions and alt text. Capture the selected assets and their metadata in a local seed before the legacy domain moves.
   - The signed-out planning check on December 5, 2026 loaded six distinct photos.
3. **Per-photo picking:** give each plane its own id (`photo:0` … `photo:N`). Hover lifts and highlights just that polaroid, with the label showing its real caption. Clicking routes to `#/creative/photography/<n>`. Until task 15 exists, that opens the existing lightbox. Extend the router in `src/main.ts` for the new route, including back, Escape and deep links.
4. **Separate the pictures:**
   - First try runtime-only: from the photography camera (`View_photography`), check whether each polaroid is a comfortable click target. Nudge the camera framing if needed.
   - If they overlap too much, respace them along the garland in Blender. That means a bake: say so in chat before doing it.
5. **Going back:** clicking the tree trunk or canopy while in the photography view goes to `#/creative`. The panel gets a visible “← back to the grove” button at the top of the right side. Clicking empty sky already goes up one level; keep that.
6. **Links.** Show [@mattypops_fuji on Instagram](https://www.instagram.com/mattypops_fuji/) in the panel and simple page. Use the legacy public photography page as the dedicated gallery link while its route is live, and verify its destination again at domain cutover. Add a separate shared-album link if Matthew provides a specific album to make public. Keep photo links in `src/content.ts` (`creative.photography.links`).
7. **Phones:** tap a polaroid to open it. Tap targets follow task 3’s rules.

## Done when
- [ ] Each polaroid highlights on its own and opens its own photo. Tree, back button, sky and Escape all go back.
- [ ] Deep link `#/creative/photography/2` works on a fresh load.
- [ ] Five real legacy-gallery photos appear in the initial set, with truthful captions and alt text and a working local fallback seed.
- [ ] The Fuji Instagram link is correct on the panel and simple page. The dedicated photography link targets a verified gallery route; a distinct album link appears only for a verified album.

## Needs from you
No photo selection is needed for the initial five. A particular shared album URL is optional.

## Log
**2026-12-05 · ready for review**

### What you'll see
- **Your photos are on the tree.** The five polaroids show the first five photos from your legacy gallery, in its order from left to right: Sequoia National Park, Morro Rock, Big Sur, Joshua Tree National Park and Montaña De Oro. Each is cropped to fill its polaroid.
- **At the photography view, each polaroid is its own thing.** Hover one and it comes forward a few centimetres, grows a little and lights up, and the label shows its caption ("Big Sur · take a closer look"). From further away the garland still lights up as one, as before.
- **Click one and it opens** at `#/creative/photography/<n>` (1 to 5), for now in the existing lightbox, with the gallery's caption and note ("Big Sur · PC: Will Toll") and alt text. Task 15 replaces the lightbox with the polaroid viewer.
- **Going back.** Escape, a click on the open photo, or the browser's back button returns to the photography view. From there, the tree, the new "← back to the grove" button at the top of the panel, the sky, or Escape go to the grove.
- **The panel** shows the five photos in its grid, with captions and notes. Clicking one opens the same route. Under them: "the full gallery" (matthewsuban.com/photography) and "@mattypops_fuji".
- **The simple page** has the same photos, captions and links. A click opens the photo in the lightbox.
- **Phones:** a tap on a polaroid opens it. On a 390 px wide phone each polaroid measures 41–46 × 55–58 px (105–117 × 137–153 on a desktop), about task 3's 44 px minimum, and a tap that misses still finds a polaroid within 22 px. So I left the camera framing as it was.

![Hovering a polaroid at the photography view](img/14-polaroids-hover.jpg)

![The photography view with its labelled polaroids, a photo opened from a deep link at night, and a tapped polaroid on a phone](img/14-photos.jpg)

### Decisions
- **The seed:** the six photos the legacy gallery shows signed-out come from its public Firestore collection (`sites/main/photography` in `msweb-29031`). I took the first five in your order. Captions and notes are the gallery's own (`title`, `description`). Camera, date and exposure come from the gallery's EXIF fields and the file's own metadata, and only where present: Big Sur and Montaña De Oro have none. The alt text is mine, written from looking at each photo, because the gallery has none. Each photo's Firestore id is kept as `source` so it can be re-synced later.
- **Sizes** in `public/photos/`: 640 px (the tree and the grid, 220 KB for all five), 1600 px (opening a photo, 110–320 KB each) and 3200 px for task 15's zoom (2048 px for Morro Rock, whose original is that size). 4.6 MB in all, none of it in the first load except the 640s.
- **No re-spacing, so no bake.** Each polaroid is cut out of the baked garland at load: the card, its picture, corners and tape (not its peg), with its baked light. That's what lets one lift and light up on its own. The cut is by position on the slot, measured from `charms()` in `blender/lib/props.py`.
- **Hotspots** `photo:0` … `photo:4` belong to the `photography` group, so the whole charm still lights up as one from the grove or the overview. A polaroid only answers as itself at the photography view.
- **The panel's grid images** load with the same CORS mode as three.js, so the polaroid on the tree and the grid share one download (it was two before I matched them).

### Checked
- `npm run typecheck` and `npm run build` pass.
- **In the browser** (desktop day and night, and a phone):
  - All five polaroids hover separately, each with its own caption.
  - A click on the third opens `#/creative/photography/3` with Big Sur's 1600 px file, caption and alt text. Escape returns to `#/creative/photography`. So does the browser's back button after opening one.
  - The panel grid's fourth photo opens `/4`, and a click on the open photo closes it.
  - The trunk below the garland picks `creative` and goes to `#/creative`. "← back to the grove" does too.
  - The deep link `#/creative/photography/2`, on a fresh load at night, opens Morro Rock straight away. Escape goes back to the photography view.
  - A phone tap on the fourth polaroid opens `/4`.
  - The simple page shows all five, both links, and opens the 1600 px photo in the lightbox. Escape closes it.
  - 0 console errors or warnings in all of it.
- **Download:** the photography view loads 220 KB of photos (the five 640s, once each). Opening a photo adds 270 KB.
- **QA** (`npm run qa`, 69 shots): every budget passes. Overview p95 5.4 ms, 120 draw calls (115 before: one more for each separate polaroid card), 744k triangles. First load 5.41 MB (5.2 before: the five 640 px photos on the tree) of the 5.8 MB budget, ready in 1.26 s. JS 282.3 KB gzip of 285 (this counts the cottage page too; see the parking lot). 0 console problems.

### Still open
- Re-check "the full gallery" link when matthewsuban.com moves to this project (O1). After that, the legacy route won't be there.
- A specific shared album link, if you'd like one shown.
