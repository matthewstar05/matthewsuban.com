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
- [ ] Renders and in-browser views by day and night. The hover label and panel work. The picnic is gone.

## Log
*(filled in while working)*
