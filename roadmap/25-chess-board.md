# 25 · Chess board replaces the picnic

**Size:** S · **Bake:** yes · **Depends on:** 16 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "replace the little picnic table with an interactable chess board … I just want it to be a chess board instead of the picnic table for now."

## Goal
At the back of the island, where the picnic blanket is, stands an inviting outdoor chess table. Hovering says "play chess with me", and clicking opens a "coming soon" card until task 41 makes it playable.

## Prompt
1. The picnic is in `extras()` (`blender/lib/props.py`, "picnic on the back-left hill", at (-7.4, 9.2)): a checkered blanket, basket, cup and fruit. Remove it.
2. **Build:**
   - a stone or timber table with an inlaid 8×8 board (light and dark wood)
   - two tree-stump stools
   - a full set of low-poly pieces in the starting position, readable from the close-up (distinct king, queen, bishop, knight, rook and pawn silhouettes)
   - a small lantern or string light for night
3. Pieces as a **separate object** (`ChessPieces`) so task 41 can hide it and draw live pieces instead. Board and table carry `hotspot: 'chess'`. Add `View_chess`/`Look_chess` framing the board from a player's seat.
4. Add `labels.chess` ("Chess with Matthew" · "the chess table"). The click route `#/chess` opens a short panel: "Pull up a stump. Matthew plays here soon (about 750–800 Elo)." Also add it to the simple page.
5. **Budget:** at most about 3k tris, pieces included. Check atlas density.

## Done when
- [x] Renders and in-browser views by day and night. The hover label and panel work. The picnic is gone.

## Log
**2026-12-04 · ready for review**

### What you'll see
- **The picnic is gone.** An outdoor chess table stands on the back-left hill instead, on a small level patch of worn ground.
- **The table:**
  - a timber top on a stone pedestal
  - an inlaid board: maple and walnut squares, a few millimetres below a dark frame
  - each player has a light square at their right hand, as on a real board
- **Two sawn tree stumps** to sit on, with root flares: the visitor's (white) on the near side, Matthew's (black) across the board.
- **A full set in the starting position**, each piece with its own silhouette:
  - pawns with round heads
  - rooks with battlements
  - knights with a horse's head, turned in so their profile shows from the seats
  - bishops with a mitre
  - a queen with a crown and ball
  - a king with a cross
- **A little lantern** hangs over the table from a timber post. At night it lights the board, with a glow and fireflies like the island's other lanterns.
- **Hover the table** and the label says **"Chess with Matthew · the chess table"**.
- **Click it** to fly to a player's-eye view from the visitor's stump, across the board toward the meadow and the windmill. A panel says "Pull up a stump. Matthew plays here soon (about 750–800 Elo)" and has a "coming soon" card for the game.
- **The simple page** has a Chess section with the same text.
- **Every close-up holds still now**, not just this one (the cottage, the studio and the rest too). The island eases out of its float as the camera flies in, so what you're looking at stays put in the frame. Back at the overview it floats again.
- **Zooming in on a close-up no longer slices into things.** Before, the camera cut away anything closer than 0.6 m, which would have opened up the table at the closest zoom.

![Before and after: the picnic corner by day, by night, and from further back](img/25-chess-board-before-after.jpg)

![The chess view by day and night with its panel; zoomed in; low and far views; phone and landscape](img/25-chess-board-views.jpg)

### Decisions
- **The table faces the windmill.** The picnic's spot, turned the obvious way, looked straight into the rocks and edge bushes 1.5–2 m behind the board. Moving the centre 0.4 m (to (-7.1, 9.45)) and turning Matthew's side to face east gives the seat view an open meadow behind the board.
- **A level patch under the table.** Buildings get flattened ground (`SITES` in `terrain.py`), but those also steer the rock scatter away, which would have moved rocks all over the island. A new `PADS` list flattens and wears the ground without touching the scatter.
- **Nothing else on the island changes colour.** The picnic's random colour draws are replayed into a throwaway builder, as in task 23, and all the chess parts use fixed colours.
- **The pieces cast no baked shadows.** Task 41 will move them, and shadows of the starting position would stay behind on empty squares. The board's lighting is baked clean.
- **Ready for task 41:**
  - The pieces are their own object (`ChessPieces`, hotspot `chess`), so task 41 can hide it and draw live pieces.
  - A `Slot_chess` empty marks the centre of the playing surface. In its frame, +x runs from rank 1 to rank 8 and +y from the h-file to the a-file, with squares 5.2 cm across.
- **The squares get far more light-map detail than the rest of the island.** In the first bake, at the usual prop density, a 5.2 cm square got about one texel and the board baked to a blur. The squares are now their own object (`Chess_Board`) at 195 texels/m, about 10 per square, and the pieces get 95 texels/m; other props are about 25. Adding the corner costs the rest of the island about 3% of its texel density (the cottage 24.9 → 24.1 texels/m); this extra detail is about half a percent of that.
- **Close-ups hold still.** At the seat view, the island's ±0.22 m float moved the board by most of the frame. Now the island eases to rest while the camera flies in, and the camera aims at the resting pose. This applies to every close-up, and the existing views were framed around that middle position anyway.
- **The near plane follows the camera.** It's 0.2× the camera's distance to its target, capped at 0.6 m, so it stays 0.6 m at the overview. At the chess close-up's closest zoom it's 0.19 m. Nothing else reads it, and the depth precision stays well under a millimetre across the island.
- **Light maps at WebP quality 86 instead of 88**, to pay for the corner within the first-load budget. On screen I can't tell them apart (1:1 crops of the cottage roof and the night studio), and both are equally close to the baked PNGs (35–36 dB PSNR). The saving is 0.4 MB.
- **The view and labels follow the brief's step 4**, "Chess with Matthew · the chess table", rather than the goal's "play chess with me".

### What changed
- **New `blender/lib/chess.py`:** the table, board, stumps, lamp post, the 32 pieces (lathe profiles plus battlements, horse heads, mitres, crown and cross), `Slot_chess`, `Lantern_chess` and `View_chess`/`Look_chess`.
- **`blender/lib/props.py`:** the picnic is replaced by `chess_table()`, with its colour draws replayed.
- **`blender/lib/layout.py`:** `CHESS`.
- **`blender/lib/terrain.py`:** `PADS`.
- **`blender/lib/bake.py`:** higher texel density for `Chess_Board` and `ChessPieces`.
- **`blender/build_island.py`:** light maps at quality 86.
- **`src/content.ts`, `src/main.ts`, `src/ui/panels.ts`:** the `chess` section, its label, its panel and its simple-page section.
- **`src/world/Island.ts`:** `settle()`, so the island holds still in close-ups.
- **`src/core/Experience.ts`:** close-ups aim at the island's resting pose, and the near plane follows the camera's distance.
- **`scripts/qa.mjs`:** QA now visits `#/chess` too.
- **Re-baked:** `island.glb` and both light maps.

### Checks
- **Triangles:** 3,176 for the corner, about the brief's 3k:
  - table, stumps and lamp post 468
  - board 128
  - lantern glow 12
  - pieces 2,568
  - The picnic's 352 went, so the island grows by 2,824.
- **Asset QA** on `Chess`, `Chess_Board`, `ChessPieces` and `Chess_Glow`:
  - passes: no z-fighting, no floating parts, no inside-out faces
  - all 64 squares face up
  - the pieces' faces point outward; the 18 that face inward are the battlements' inner walls and the ends of the king's cross, which is correct
- **Nothing else moved or changed colour.** I compared every mesh against a build of task 23 by position and colour, not face order:
  - The only real changes are the corner itself, the ground under it, and the 15 edge-decoration vertices beside the patch, which follow the levelled ground.
  - Everything else matches within the differences between two builds of unchanged code.
  - Removing the picnic did reshuffle which face of each dry-stone wall stone gets which of the same jitter values. It's the same 1,199 colours on the same stones. That's Python's set ordering in `Builder.box()`; see the parking lot.
- **On the site** (a clean build of this commit):
  - Hovering the table shows "Chess with Matthew · the chess table".
  - Clicking goes to `#/chess` and opens the panel.
  - The simple page has the section.
  - In the close-up the board doesn't move on screen (0 px over 6 s, the island's float at 0). Back at the overview, the island floats again (0.19 m range over 4 s).
  - At the closest zoom (0.95 m), the near plane is 0.19 m and nothing is cut.
  - 0 console problems by day and night.
- **Phones and landscape:** the whole board shows above the bottom sheet and beside the side panel.
- **`npm run qa` (`task25`):** 63 shots (the chess view is new), 0 console problems, all budgets pass.
  - Draw calls 110 → 114: the table, board, pieces and glow are their own hoverable meshes.
  - First load 7.65 → 7.45 MB (budget 7.7). The model grew 65 KB, and the light maps shrank 171 KB (day) and 105 KB (night) at quality 86.
- **Frame time, alternating the task 23 and task 25 builds:** overview p95 5.7 / 5.7 ms, then 5.6 / 5.5 ms; render 4.3 / 4.4 ms. That's within run-to-run noise.
