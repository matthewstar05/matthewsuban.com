# 41 · Chess against "Matthew" (750–800 Elo)

**Size:** L · **Bake:** no · **Depends on:** 25 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "an interactable chess board that will pop up a chess UI that lets you play against 'me'! who plays around 750-800 ELO. You might have to integrate a backend or something for this"

## Goal
Clicking the chess table opens a game against "Matthew": a bot that plays like a casual ~750–800 player, with a little of your personality.

## Prompt
1. **No backend needed.** A bot at this strength runs fine in the browser in a Web Worker.
   - Rules and move generation: `chess.js` (BSD-2).
   - Engine choice, decide by test:
     - a. A small custom search (depth 1–2, material plus simple positional terms) with deliberate, human-like mistakes: hanging a piece sometimes, missing forks, occasionally preferring "natural-looking" moves. It's tiny and has no licence concerns.
     - b. Stockfish WASM at skill level 0 with a short depth and noise. It's GPL-3, so we'd publish its source alongside, and it's about 1 MB.
   - Lazy-load everything on `#/chess`.
2. **Calibrating "750–800":**
   - Self-play the bot against reference opponents of known strength (e.g. Stockfish at fixed low skill levels with known approximate ratings).
   - Tune the blunder rate until results land in range, and record the method and results in the Log.
   - Be honest that it's an approximation.
3. **UI** (full-screen overlay styled like the island):
   - Board with drag *and* click-to-move, legal move dots, last move highlight, check, promotion picker.
   - Move list, resign and new game, choose colour.
   - Pieces readable on phone.
   - "Matthew" chat bubbles with a few personality lines ("hmm…", "oh no, my queen", "gg!").
   - Keyboard: algebraic move input as a fallback.
4. **3D tie-in:** while a game is open, the board on the island can mirror the position (hide `ChessPieces`, draw live pieces). Do it only if cheap, otherwise note it in the parking lot.
5. Save the game in progress to `localStorage`. A "games won vs Matthew" counter feeds the collections from task 26.

## Done when
- [x] Complete games play legally, including castling, en passant, promotion, stalemate and repetition.
- [x] The calibration log shows about 750–800 performance. It works on phone and keyboard.

## Log

### What shipped (2026-12-05)
- **No backend.** Clicking the chess table (or `#/chess`) sits you down at it, and after the camera arrives the game opens over the island, which dims, blurs and stops rendering behind it. Escape, ✕ or a click outside goes back to where you were; the game is kept, so reopening carries on. Everything loads on first use: the board (16.7 KB gzipped), Matthew's Web Worker (13.9 KB) and the piece sheet (25 KB). Nothing is added to the first load. The simple page's chess section has a "play Matthew ▶" button that opens the same game.
- **Rules:** `chess.js` 1.4 (BSD-2-Clause; its notice ships in the worker bundle). Legal moves, check, mate, stalemate, threefold repetition, fifty moves and insufficient material all come from it.
- **The bot** (`src/chess/engine.ts`, option a of the brief: no Stockfish, no GPL). On each turn Matthew is in one of three moods, the way a casual player's attention comes and goes:
  - *careful* (36%): he looks at your best reply to each move, captures included (2 ply plus captures);
  - *normal* (44%): he sees what can be taken right after his move, but not quiet threats such as forks (1 ply plus captures);
  - *careless* (20%): he only judges the position after his own move, so he can leave a piece hanging.
  Each move's score also gets noise (σ 45 cp) and a taste for natural-looking moves (developing knights and bishops, castling, checks, captures; no early queen or king walks). He spots a mate in one 85% of the time. Positions are judged by material plus piece-square tables, with a push of the losing king to the edge in won endings so he can finish a game. A small book varies his first moves (e4 mostly, sometimes d4, Nf3 or c4; e5, c5, e6 or d5 in reply). His moves take 3 ms (careless) to about 0.5 s (careful, up to 2 s) on an M4 Pro; he always "thinks" for 0.55–1.5 s so replies don't snap back.
- **The board** (`src/chess/game.ts`, `chess.css`): the table's maple and walnut squares in a dark frame, and the island's own low-poly pieces, rendered from `blender/lib/chess.py` by a new `npm run chess-pieces` (`blender/render_chess_pieces.py`; pawns and knights drawn a little larger than on the real board so they read on a phone). Click a piece and then a square, or drag it; legal moves show as dots and captures as rings; the last move and a king in check are lit; a picker for promotion (Escape cancels it). You can choose white, black or either; the board turns for black. Resign asks once more. The move list, and a box to type a move ("e4", "Nf3", "O-O", "exd5", or "g1f3", "e7e8q"). Matthew's avatar says a line now and then: "hi! you're white, so you go first.", "hmm…", "oh no, my queen", "check!", "yoink. your queen!", "gg, you got me! nice one.", "checkmate! gg, that was fun. again?".
- **Keyboard and screen reader:** the board is one Tab stop; the arrow keys move a focus square, Enter or Space picks a piece and then its square. Every square has a name ("e4, white pawn, move here"); each move is announced ("Matthew played knight g8 to f6."). Tab stays inside the game; Escape closes it.
- **Saved** in `localStorage` (`chess-v1`): the game in progress, your colour, the result, and your record against him (won, lost, drawn; shown under the buttons). `record.won` is the "games won against Matthew" count for task 26 (`loadRecord()` in `src/chess/game.ts`).
- **Phones:** the board takes the width (43 px squares on a 390 px phone) with everything else below it. Turned sideways, the board takes the height (44 px squares at 844 × 390) and the rest goes beside it.

### Calibration
Method: `scripts/chess-calibrate.mjs` plays Matthew against Stockfish 19 (the npm `stockfish` build, single-threaded lite, used only by this script and not shipped) with `UCI_LimitStrength` at `UCI_Elo 1320`, its weakest setting, and 100 ms a move. Colours alternate, games end by the rules (or as a draw after 300 plies), and the rating is 1320 plus the Elo difference the score implies, with a 95% range from the per-game results.

| Matthew's moods (careful / normal / careless) | games | result vs Stockfish 1320 | score | rating (95% range) |
|---|---|---|---|---|
| 30% / 45% / 25% | 240 | +7 =1 −232 | 3.1% | 723 (514–819) |
| **36% / 44% / 20% (shipped)** | **480** | **+16 =5 −459** | **3.9%** | **761 (660–827)** |

475 of the 480 games ended in mate; median length 57 plies.

**A cross-check, and why it's only an approximation.** A score of 4% is a long way from 50%, so the range is wide. To narrow it I measured a stronger version of the same bot as a stepping stone (always careful, σ 20, always sees mate): 300 games against Stockfish 1320, +107 =8 −185, 37.0%, so 1228 (1186–1267). Matthew then lost all 100 games to it, which by itself would put him below about 650. The two routes disagree because ratings aren't transitive between such different players. Weakened Stockfish makes occasional large random mistakes, which Matthew's habit of checking captures punishes. The careful bot never leaves a piece hanging to a one-move threat, and Matthew does in about one move in five. Human players near 750–800 blunder pieces much as Matthew does, so I kept the Stockfish anchor, which is what the brief asked for. "About 750–800" is on Stockfish's scale at its weakest setting. Games against real players are the honest test: if he feels too strong or too weak, the moods are one line at the top of `engine.ts` (`MATTHEW`).

### Checks
- `npm run typecheck` and `npm run build` pass.
- Playwright, production build, desktop: e2 shows dots on e3 and e4; moves by click, drag and typing; an illegal typed move is refused with a message; castling by moving the king two squares (O-O); en passant by drag (exd6); promotion opens the picker, Escape cancels it without closing the game, and a knight can be chosen (hxg8=N); Loyd's ten-move stalemate ends "A draw: stalemate."; the third repetition ends "A draw: the same position three times."; fool's mate (you as black) ends "Checkmate. You won!" with the record updated; a keyboard game (Enter, ↑, ↑, Enter plays e4) shows a visible focus ring; Escape returns to the overview and un-pauses the island, and reopening resumes the saved game. A whole game through the UI against random moves ran 93 plies to "Checkmate. Matthew won."
- Phone (390 × 844, touch): tapping d2 then d4 plays d4, no sideways scroll. The simple page's button opens the game and Escape closes it. 0 console errors or warnings (the AudioContext notice from scripted loads is the same on the commit before).
- QA (`npm run qa -- --views chess,overview,simple`, a quiet GPU): overview p95 5.6 ms, 121 draw calls, 744k triangles, first load 5.43 MB in 16 files and ready in 1058 ms, all as in task 44. JS 277.8 → 308.2 KB gzipped: the game's two chunks, which load only on `#/chess`. I raised `jsGzipKB` in `qa/budget.json` from 285 to 315 on purpose for this, with the reason in its note. `npm run qa` now waits for the chess game, not a panel, at the chess view.

### Not done
- **The 3D board doesn't mirror the game.** The island is blurred and paused behind the game, so live pieces on the table wouldn't be seen, and the baked `ChessPieces` is one mesh: it would need a mesh per piece type. In the parking lot.
- On a slow phone a careful move may take a few seconds. If that shows up, lower the capture depth in careful mode.
