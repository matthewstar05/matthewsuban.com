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
- [x] The signpost reads beautifully in the overview and close view.
- [x] The map opens from the sign and the menu, every landmark works, and the transitions feel smooth on desktop and phone.

## Log
**2026-12-04 · ready for review**

### What you'll see
- **A new signpost in the plaza.** It's a landmark now, where it used to be a thin bare post with four small boards.
  - **The post** is carved and octagonal, 3.5 m tall where the old one was 2.2 m. It stands on a stone footing, with collars at its foot and under the roof.
  - **The roof** is shingled, with three courses each side, a ridge cap, gable ends, a finial and four brackets.
  - **A lantern** hangs from an arm near the top. It's lit at night, and in the night bake it lights the post and the boards.
  - **Six chunky arrow boards**, each pointing at its place: GROVE, WORKSHOP, COTTAGE, MAILBOX, CHESS and POND.
    - Each board's arrow end is painted in its place's colour: pink for the grove, teal for the workshop, orange for the cottage, red for the mailbox, black for chess, blue for the pond.
    - The names are carved letters, on both faces of each board. Every letter sits at a slight tilt, as if painted by hand. They're readable in the close view.
  - **The signpost glows when you hover it**, with the label "the island map · where to?". The bench is still there.
- **Click the signpost, or "island map" in the menu, and a map unrolls** (`#/map`).
  - The camera flies to the signpost.
  - A parchment scroll on wooden rollers opens out from its middle beside the signpost: on the right on a desktop, at the bottom on a phone or an upright tablet.
  - The map is drawn from the island itself, seen from straight above in the overview's direction. It shows the cottage, the tree, the windmill, the workshop's roof, the pond, the plaza and the pier.
  - It's done as an old map: cream paper, a watercolour island, inked coastline and ripples, a deckled and slightly burnt edge, and a couple of tea stains.
  - On top of it sit the title ribbon "Matthew's Island", a compass rose, a red ✕ marked "you are here" on the signpost, and inked names for the windmill, the pond and the pier.
- **The places pop in once the scroll is open.** Each is a round badge with a little icon and its name: the cottage, the wishing tree, the chess table, the workshop, the mailbox, and on bigger screens the little arcade.
  - Hovering a place makes it wiggle and shows where it goes (About me, Projects, Game dev…).
  - Choosing one gives it a little bounce. The others fade, the scroll rolls itself up, and the camera flies there with its panel open.
- **Closing it:**
  - Escape, a click outside the map, the ✕ in its corner, or the back button all close it.
  - Each one rolls it up and returns you to wherever you opened it from, for example the About panel.

![Before and after: the plaza in the overview, by day and at night](img/29-signpost-before-after.jpg)

![The map, beside the signpost, on a desktop by day and at night, and on a phone](img/29-map-views.jpg)

![Unrolling, a hovered place, a phone on its side, a tablet held upright](img/29-map-moments.jpg)

![The map art on its own (src/assets/map/map.webp, 97 KB)](img/29-map-art.jpg)

### Decisions
- **The map is drawn from Blender**, so it always matches the island.
  - `npm run map` renders `blender/island.blend` from straight above in Workbench, with flat colour, cavity, outlines and soft shadows. The view is turned 45°, so the map's "up" is the overview camera's view.
  - It adds round crowns where the site grows its foliage, then paints the parchment in numpy.
  - It writes `src/assets/map/map.webp` (2048 px, 97 KB, under the 400 KB target).
  - It also writes `places.json`: where each place lands on the map, from the hotspots' real positions.
  - Rerun it whenever the layout changes. `build_island.py`'s header says so.
- **The places are HTML links, not an SVG overlay.** The brief asked for an SVG overlay for the hotspots, so they'd stay sharp and accessible.
  - Real links positioned over the picture do both, and they get focus, Tab order and screen-reader names for free.
  - The decoration is an SVG layer, hidden from screen readers: the ribbon, the compass, "you are here" and the inked names.
- **The lettering is in the site's rounded font (Fredoka)**, set in the map's ink colour, rather than true hand-lettering. The icons are line drawings in the site's icon style, not illustrations.
- **The subpage pinned is the little arcade (Game dev)**, where Voxism is played from.
  - The brief's other subpages don't exist yet: the forum and the cottage interior. Chess is a full section and is pinned.
  - The polaroids, film lantern and music box hang too close together on the tree to pin. The tree leads on to them.
  - **On phones, the map pins the five sections only.** There the arcade sits about 26 px from both the cottage and the tree, and no placement of its name stays clear of them.
- **Some names sit above or to the side, so none overlap at any size.** The chess table's and the tree's are above their badges, the cottage's to the left, the arcade's up and to the left.
  - I checked every badge and name against every other, at 1920×1080, 1440×900, 1280×720, 768×1024, 844×390 and 390×844: none overlap.
- **The map isn't modal.** Like the panels, it leaves the name, the section links and the menu at the top in reach. A click anywhere outside the map closes it.
  - Opening it moves focus to its title, so a screen reader hears "Matthew's Island", and Tab goes on to the places.
  - Each place's name for screen readers is its name and where it goes, for example "the workshop, Projects".
- **On phones and upright tablets the scroll sits at the bottom**, and the camera frames the signpost in the space above it, as with the panels. There the back button hides, since the scroll covers its corner and has its own ✕.
- **With reduced motion, the map just fades in and out** (200 ms), with no unrolling, wiggle or bounce.
- **The boards include the pond and chess.** The brief listed those for "later". The forum isn't on the island yet, so it has no board.
- **The bench's backrest was floating over its seat** (it already did before this task). It now has two uprights from the seat.
- **Nothing else on the island changes colour.** The old signpost's colour draws are replayed, and the new one uses fixed colours. The shared colour stream after the plaza is identical (I hashed its state in both builds).

### What changed
- **New `blender/lib/signpost.py`:** the signpost (`Signpost`), its lantern glass (`Signpost_Glow`), `Lantern_signpost`, and the `View_map` / `Look_map` camera framing.
  - The board letters come from Blender's built-in font, turned into geometry.
- **New `blender/render_map.py`** and `npm run map`: the map art and `src/assets/map/places.json`.
- **`blender/lib/props.py`:** the plaza replays the old signpost's colour draws, adds the bench uprights and builds the new signpost.
- **`blender/lib/util.py`:** `Builder.decal()`, for flat one-sided faces like the letters. The build keeps their winding as given, where it used to guess and could flip them.
- **New `src/ui/map.ts`** (the map), plus styles in `src/styles.css`.
- **`src/main.ts`:** the `#/map` route, which remembers where it was opened from, and the signpost's hover label.
- **`index.html`:** the menu's "island map" item. It fills the free slot in the landscape phone menu's 4 × 2 grid.
- **`scripts/qa.mjs`:** QA shoots the map too. It waits for the map, not a panel.
- **Re-baked:** `island.glb` and both light maps.

### Checks
- **Triangles:**
  - `Signpost` 1,598, letters included; `Signpost_Glow` 12; `Plaza` 480.
  - The island grows by 1,090 (138,092 → 139,182 in the model).
- **Asset QA** on `Signpost`, `Signpost_Glow` and `Plaza`: passes, with no z-fighting, floating parts or inside-out pieces.
  - The one warning is four places where two parts sit flush against each other: 8 hidden triangles, harmless.
  - The first runs found three real problems, all now fixed:
    - the roof's shingle courses z-fighting;
    - the two slopes meeting in one shared edge;
    - the post's footing buried in the plaza, because the plaza disc is 0.32 m tall.
- **Light map:** the signpost's density is 0.93× the plaza's, at the usual prop density (the cottage is 0.91×, the swing 0.90×).
- **Nothing else moved.** I compared every mesh against task 27's build by position and colour:
  - Only the plaza's shape changed: the old signpost went and the bench uprights arrived.
  - The only colour changes are the known face-order reshuffle (see the parking lot): 184 face corners of small boxes in `Extras` swapped tints, almost all for colours already on the same box.
  - `Charm_Studio` and `Edge_Decor` differ by as much as they do between two builds of the same commit.
- **On the site** (a clean build of this commit):
  - The map opens from the signpost (hover shows its label; a click opens the map), from the menu and from a link straight to `#/map`.
  - Every place goes where it should: About, the grove, Chess, Projects, Contact and Game dev.
  - Escape, the backdrop and the ✕ all close it, back to where it was opened from (tested from the overview and from About).
  - Opening another section from the HUD while the map is open rolls it away.
  - Reduced motion gives a single 200 ms fade.
- **QA:** 69 shots, every budget passes, and no console problems.
  - Overview p95 6.9 ms.
  - Draw calls 115 → 117 (the signpost and its glow).
  - First load 7.18 → 7.20 MB. The map art loads only when the map first opens.
  - Frame times alternated against task 27's build (overview p95 11.2 and 18.6 ms before, 14.9 and 16.6 after) are within run-to-run noise.

## Redrawn: an inked fantasy map (after review)

Codex's flat redraw of the map didn't land, and the ask was a fantasy-style map, like the pencil-drawn one in the reference or a game's world map, with the places drawn into the map rather than shown as bubbles.

- **The map is drawn by the site now,** in SVG (`src/ui/mapArt.ts`), from the island's own layout.
  - `blender/render_map.py` no longer renders an image. It exports what the map draws to `src/assets/map/drawing.json` (5 KB), headless and without the .blend:
    - the coastline, from the same rim function the terrain uses;
    - paths, the pond and its stream, and the plaza;
    - every building and prop site, plus trees, bushes, lanterns, rocks and hills.
  - The projection is the overview camera's, with north up and to the right. The old `places.json` spots matched to the pixel.
  - `map.webp` and `places.json` are gone.
- **The look:** ink and watercolour on parchment.
  - Paper grain, two coffee stains, burnt edges and a double ruled border with corner flourishes.
  - **The island:** a wobbly hand-inked coast with a second, finer pen line and watercolour washes, and cliff ticks round the far rim.
  - **Underneath:** the rocky underside hangs at the front, with strata, hatching, roots and dripping points, so it reads as floating.
  - **On the land:**
    - hills as humps with a shaded, hatched side;
    - grass in tufts, and patches of flowers;
    - dotted trails and a flagstone plaza;
    - the pond with lily pads and cattails, and its stream running off the edge as a waterfall;
    - the pier and its boat;
    - scalloped trees and bushes, and lamp posts that glow at night.
  - **Round the island:** the sea of clouds is echo lines, curled cloud motifs, birds, a wind swirl ("where the winds turn") and a hot-air balloon.
  - **The furniture:**
    - a sun-faced compass rose, turned 45° with the map;
    - "the Sea of Clouds" lettered along an arc;
    - a scale bar ("a stone's throw") and a dotted "way up";
    - a ribbon cartouche, "Matthew's Island".
  - Lettering is IM Fell English (Google Fonts). The browser fetches it only when the map is first shown.
- **The places are drawn as themselves, and each drawing is the link:**
  - the cottage (smoking chimney, window boxes);
  - the wishing tree (blossom, charms, the swing);
  - the workshop (teal roof, gear sign, tools);
  - the red mailbox with a letter;
  - the chess table with its stools;
  - the little arcade cabinet.
  - The windmill, which isn't a link, turns slowly and speeds up when you point at it.
  - **Hover or keyboard focus:** the drawing lifts, wiggles and glows over a ring, and its ribbon names where it goes ("About me"). Choosing one gives a flourish, dims the rest and rolls the map up, as before.
  - **Ribbons:** each place's name hangs on a ribbon in a layer above everything, so no tree or roof hides it. The ribbon is a second, unfocusable, aria-hidden link to the same place, and pointing at either lights both.
  - **Small sheets:** ribbons grow (`--fs`, up to 1.6×) away from their place, from the edge nearest it, so the names stay about 10 px or larger and never cover the drawing.
  - **Touch:** every place has at least a 48 px target.
  - **The arcade is back on phones.**
- **Kept as it was:** the scroll, rollers, unroll and roll-up animations, how the camera frames the signpost beside it, focus on open, Escape, backdrop, ✕ and back.

**Checks**
- **Builds:** tsc is clean, and a clean build of this commit works on its own.
- **Desktop (1440×900), phone (390×844 touch), landscape, day and night:**
  - All six places open the right page, whether you click the drawing or the ribbon.
  - Reopening works.
  - Keyboard: Tab goes top to bottom (chess, tree, arcade, cottage, workshop, mailbox) with a visible ring and ribbon outline.
- **Cost:** the turning sails cost nothing measurable. With the map open and the CPU throttled 4×, frame times are the same with every map animation on or off: median 8.3 ms, p95 10.1 ms.
- **QA:** 69 shots, no console problems.
- **Images:**
  - `img/29-map-redrawn.jpg`: desktop by day, phone, desktop at night;
  - `img/29-map-redrawn-close.jpg`: a close-up;
  - `img/29-map-redrawn-focus.jpg`: keyboard focus on the wishing tree.

## Repainted after Fu Baoshi (after review)

The inked fantasy map's look didn't land: too busy and too generic. The ask was a map after Fu Baoshi, with the same interaction, no separate Arcade place, cleaner spacing and less ornament.

- **The look** (`src/ui/mapArt.ts`): the island as a floating mountain in ink and light colour (淺絳) on xuan paper, seen a little from the side. It's mounted as a hanging scroll: a silk border, dark hardwood rods.
  - The rock under the island hangs down in peaks. Its texture is split-brush strokes running down each face, darker on the shaded side, over ochre and indigo washes. It dissolves into mist.
  - The top is pale ochre with blue-green washes. Paths are bare paper. Trees are pines and dotted-leaf trees, bushes are moss dots, and the falls are a ribbon of bare paper off the edge.
  - A red sun by day and the moon at night, a little boat in the clouds below the pier, pines leaning off the cliff.
  - The inscription is 云中浮岛 ("an island floating in the clouds"), in Long Cang running script, outlines only (`src/ui/mapGlyphs.ts`, 3 KB gzip, SIL OFL). It has an "MS" seal and "Matthew's Island" running down beside it.
  - Gone: the compass rose, balloon, birds, cloud curls, scale bar, "where the winds turn", "the Sea of Clouds", the ribbon banners and IM Fell. IM Fell no longer loads with the page; the map's lettering is EB Garamond, fetched with the map's chunk.
- **Two layers.** The painting is one SVG full of filters, shown as an image so the browser rasterises it once. Over it, a light inline SVG holds the places, labels, sails, lanterns and sun or moon. Hovering re-rasterises nothing heavy.
- **The places,** each drawn in fine line with a light wash, each drawing the link, as before: cottage, wishing tree, chess table, workshop, mailbox. **The arcade is no longer its own place.** Its cabinet is drawn under the wishing tree's left bough, as part of the tree's link (it opens the Creative Grove). The arcade on the island is unchanged.
- **Labels:** a small ruled cartouche per place, as old Chinese maps label towns, with where it goes in italics under it. They're sized to the measured text. On hover the cartouche turns seal-red, and the drawing lifts and sways a little with a soft red halo. Sheets under 520 px use a second label layout so the bigger lettering doesn't collide (the cottage's label moves to its left). On phones and in landscape, the ✕ sits outside the scroll, clear of the inscription.
- **Kept:** the unroll and roll-up, camera framing, focus on open, Escape, backdrop, ✕, back, 48 px touch targets, `--fs` label growth.

**Checks**
- tsc and the build are clean. The map chunk is 16.0 KB gzip (12.6 before; the glyphs are 3 KB of it). First load drops the two IM Fell faces.
- Desktop, phone and landscape, day and night: the cottage drawing, workshop label, arcade cabinet, chess drawing and mailbox label each open the right page (the arcade opens #/creative). Tab order is chess, tree, cottage, workshop, mailbox, ✕.
- A hover sweep over every place (3 rounds, vsync off): no frame over 30 ms. Building the live layer takes 15 ms.
- QA: 69 shots, no console problems (`qa/map-ink/`, against `qa/map-before/`).
