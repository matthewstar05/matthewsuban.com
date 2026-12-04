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
- [ ] Complete games play legally, including castling, en passant, promotion, stalemate and repetition.
- [ ] The calibration log shows about 750–800 performance. It works on phone and keyboard.

## Log
*(filled in while working)*
