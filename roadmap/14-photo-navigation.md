# 14 · Photography view: pick a photo, go back by the tree or a button; album + Instagram links

**Size:** M · **Bake:** maybe · **Depends on:** 7 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "once in the photography section, separate the pictures, and make it so I can either select on each photo or select the tree to go back, or select go back on the right side" · "right bar has a photo album link that goes to a different 3js photo album website, and a link to @mattypops_fuji, which is also on the photo album subpage as a linnk"

## Goal
In the photography view, each polaroid on the tree is its own clickable thing. Clicking one opens that photo, clicking the tree goes back to the grove, and the side panel has a clear "go back", an album link and your @mattypops_fuji link.

## Prompt
1. **Today:** the eight `Slot_photo_0..7` empties (`blender/lib/props.py`, `charms()`) get runtime picture planes in `src/world/Screens.ts`. All of them share `hotspot = 'photography'`, and the panel shows a masonry grid.
2. **Per-photo picking:** give each plane its own id (`photo:0` … `photo:N`). Hover lifts and highlights just that polaroid, with the label showing its caption. Clicking routes to `#/creative/photography/<n>`. Until task 15 exists, that opens the existing lightbox. Extend the router in `src/main.ts` for the new route, including back, Escape and deep links.
3. **"Separate the pictures":**
   - First try runtime-only: from the photography camera (`View_photography`), check whether each polaroid is a comfortable click target. Nudge the camera framing if needed.
   - If they overlap too much, respace them along the garland in Blender. That means a bake: say so in chat before doing it.
   - Decide with you how many polaroids hang (8 slots today vs your "5 favourites").
4. **Going back:** clicking the tree trunk or canopy while in the photography view goes to `#/creative`. The panel gets a visible "← back to the grove" button at the top of the right side. Clicking empty sky already goes up one level; keep that.
5. **Panel content:** blurb, then "Photo album ↗" (your album site) and "@mattypops_fuji ↗" as chips. Put both URLs in `src/content.ts` (`creative.photography.links`). The simple page gets the same links.
6. Phones: tap a polaroid to open it. Tap targets follow task 3's rules.

## Done when
- [ ] Each polaroid highlights on its own and opens its own photo. Tree, back button, sky and Escape all go back.
- [ ] Deep link `#/creative/photography/2` works on a fresh load.
- [ ] Album and Instagram links are correct, on the panel and the simple page.

## Needs from you
- The photo album site URL. Is the "3js photo album website" already built somewhere? If not, it becomes its own task, and this one links to whatever exists.
- Confirm @mattypops_fuji is Instagram.
- 5 or 8 polaroids?

## Log
*(filled in while working)*
