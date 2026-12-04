# 29 · Signpost upgrade + island map navigator

**Size:** L · **Bake:** yes · **Depends on:** 9, 16 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "upgrade the center directional sign to make it larger and more aesthetic and make it interactable, it opens up a web of the entire island like a club penguin navigator, and selecting it goes to that with a cool fade out animation of the map as a rustic asset (interactable in the center of the island)"

## Goal
The signpost in the plaza becomes a big, characterful landmark. Clicking it unrolls an illustrated map of the whole island, and choosing a place on the map rolls it away and takes you there.

## Prompt
1. **Signpost** (`plaza()` in `blender/lib/props.py`, at `L.PLAZA`; four thin boards today):
   - About 1.6× taller, with a sturdy carved post, a little roof and a lantern.
   - Chunky arrow boards for each destination (cottage, workshop, grove, mailbox, plus later the pond, chess and forum), with painted ends in each place's colour.
   - Lettering as geometry or baked, readable in the close view.
   - Hotspot `map`, label "the island map · where to?". Keep the bench.
2. **The map art:** a rustic parchment map of *this* island.
   - Generate the base from Blender: an orthographic top-down render with toon or flat shading, so it always matches the real layout.
   - Then a parchment treatment: paper texture, ink outlines, a compass rose, hand-lettered place names, little illustrated icons.
   - Export as a webp (about 2048 px, under 400 KB) plus an SVG overlay for the hotspots, so the labels stay sharp and accessible.
3. **Map UI** (route `#/map`, also in the menu from task 9):
   - It unrolls (scale and unfurl animation).
   - Landmarks are buttons with hover wiggle and tooltips: sections, plus subpages as they ship (Voxism, forum, chess, cottage interior).
   - Choosing one plays a fade or roll-up and flies the camera there (`exp.flyTo`), or navigates to the subpage.
   - Escape and click-outside close it. Keyboard and screen readers get a list of places.
4. The "Club Penguin" idea is about the feel of the UX. The art and layout stay entirely original.

## Done when
- [ ] The signpost reads beautifully in the overview and close view.
- [ ] The map opens from the sign and the menu, every landmark works, and the transitions feel smooth on desktop and phone.

## Log
*(filled in while working)*
