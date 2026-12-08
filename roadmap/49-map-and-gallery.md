# Task 49 · Map opening and gallery links

## Goal

Remove the first-open map hitch and place @mattypops_fuji and the full-gallery link before the photography images on both views.

## Acceptance

Measure cold and warm map opening, verify direct route and keyboard behavior, and confirm both links appear above all photos.

## Log

Planned against `0eadd3e`.

### What shipped (2026-12-08, started by Codex, finished and verified by Claude)
- **Map hitch:** the map's painted landscape is now a pre-rendered image (`src/assets/map/painting.webp`, made by `scripts/render-map-painting.mjs`, which `npm run map` runs after the Blender render) instead of being drawn on the main thread on first open. The island warms the map (decodes the image and builds the clickable landmarks) in an idle moment after you enter, and its lettering loads without blocking.
- **Gallery links:** the photography panel and its simple-page section show @mattypops_fuji and the full gallery link above every photo.

### Checks
- First open of the map: ~1.8 s before; now 77 ms cold / 52 ms warm on desktop and 61 / 42 ms on the phone profile, with no long tasks during the open. Landmarks take keyboard focus; Escape closes the map and returns to where it was opened.
- Both links precede the first photo in the panel; the simple page uses the same builder (`creativePanel`), so it has the same order.
