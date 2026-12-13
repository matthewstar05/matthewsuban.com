# 78 · "The Arcade": rename arcade, move Game dev to Projects, build Minigame Deck & Hex Matrix

**Size:** L · **Bake:** – (3D cabinet `"PLAY"` marquee already matches; no re-bake required) · **Depends on:** 7, 13, 21, 29 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Let's replace the arcade with an actual interactable minigame deck. Instead of just showing my game dev work, rename the arcade machine 'The Arcade', in the map and everything, and just move the other stuff that was preivously in there to projects. instead, I want there to be a bunch of mini games to play. For starters, make two mini minigames that are a replica of the corpus and grineer hacking systems in warframe, with a challenge to complete as many as you can in 45 seconds. They'll get progressively harder as you complete each one. The systems should be identical to the warframe ones but rename them to something else; the corpus one being the hexagons that rotate with right and left click (I guess one direction only on mobile by tap) in order to get all the lines to face each other..."

## Goal

Move Voxism and Stratafall into **Projects**, give **The Arcade** its own map landmark, and replace the cabinet panel with a lazy-loaded minigame deck. **Hex Matrix** is an original 45-second hex-rotation puzzle that gets harder with each clear.

## Prompt

1. **Move Game dev → Projects (`src/content.ts`, `src/ui/panels.ts`, `src/style.css`).**
   - Merge full `Voxism` (including `{ label: 'Play Voxism ▶', href: '/play/voxism/v1/index.html' }` and the 9 screenshots) and `Stratafall` from `creative.games.list` into `projects` cleanly (no duplicate cards).
   - Extend `Project` and `card()` in `src/ui/panels.ts` to render optional `play` buttons and horizontal draggable/auto-scrolling `.strip` galleries (`mountStrips(body)` already wires strips on `#/projects` and `#/simple`).
2. **Rename to "The Arcade", separate its `#/map` landmark, and update CRT attract art (`src/content.ts`, `src/ui/map.ts`, `src/ui/mapArt.ts`, `src/world/Screens.ts`, `src/main.ts`).**
   - Rename `labels.games` to `{ title: 'The Arcade', hint: 'play minigames' }`, update `creative.games.blurb`, the `#/creative` sticker label/description, and `#/simple`.
   - Extract `ART.arcade` out of `ART.tree` (`src/ui/mapArt.ts`) and register `"The Arcade"` as its own `MapPlace` in `PLACES` (`src/ui/map.ts`) at `site('games')` from `src/assets/map/drawing.json`, with its own hover lift/glow/ring and `"THE ARCADE"` cartouche (`play minigames`) linking to `#/creative/games` (checked on desktop & `< 520 px` sheets so labels never collide with Cottage or Wishing Tree).
   - Update `Slot_arcade` in `src/world/Screens.ts` (which used to load Voxism screenshots) to render dedicated arcade/minigame attract graphics through `CrtScreen` (`PLAY` / hex-circuit preview frames).
3. **Arcade Deck shell + Minigame 1: Hex Matrix (`src/arcade/`, `src/audio/Ambient.ts`, `src/main.ts`).**
   - Lazy-load `src/arcade/` on demand when opening `#/creative/games` (mirroring `src/chess/` — dims/blurs/pauses the island cleanly behind the deck, returns via `Escape` / `✕` to `#/creative` or `#/`, plus a launcher in `#/simple` and zero extra bytes on initial island load).
   - **Deck Hub:** clean game-selector card layout built for a growing shelf of minigames, displaying rules, controls, and local best 45s score (`localStorage`), launching directly into selected games.
   - **Minigame 1 — Corpus-style Hex Cipher (renamed originally, e.g. `Hex Matrix`):**
     - **Board & Mechanics (per Warframe wiki):** 7-hex honeycomb cluster (center hex + 6 outer ring hexes; early levels can feature fewer active perimeter hexes and 1–2 spoke tiles, scaling into dense 7-hex puzzles with 1-, 2-, 3-, and multi-spoke junction tiles). Each tile's spoke directions live on the 6 flat-edge directions (`60°` steps).
     - **Controls:** Desktop **left-click** rotates a hex clockwise (`+60°`), **right-click** (`contextmenu` prevented on hexes) rotates counter-clockwise (`-60°`); mobile/touch **tap** rotates clockwise (`+60°`); keyboard support (focusable tiles + `Enter`/`E` CW, `Shift+Enter`/`Q` CCW).
     - **Solvable generation & detection:** generate puzzles from solved connected graphs where every spoke meets an active neighbor spoke cleanly, then scramble each non-empty hex by a non-trivial random rotation (`!= 0 mod symmetry`) so puzzles never spawn pre-solved. Detect solve automatically the instant all active edge connections match.
     - **45-second Blitz & Scaling:** single 45.0 s countdown timer across consecutive solves; clearing a puzzle immediately chimes, increments score (`+1`), ramps board complexity/spoke count, and deals the next puzzle. End-of-run scorecard records total solves & personal best, with Web Audio SFX (`src/audio/Ambient.ts`) and `prefers-reduced-motion` support.

## Out of scope

- Grineer-style rotating lock minigame (Task 79).
- Modifying `blender/lib/arcade.py` (`"PLAY"` marquee already fits; no 13-minute island re-bake).

## Done when

- [x] `Voxism` (with `Play Voxism ▶` and 9 screenshots) and `Stratafall` appear cleanly inside `#/projects` and `#/simple`; zero duplicate entries remain.
- [x] Every island, grove, simple-page, and `#/map` reference reads **"The Arcade"**, and `#/map` renders **"The Arcade"** as its own clickable landmark + cartouche.
- [x] Clicking `#/creative/games` / The Arcade opens the lazy-loaded minigame deck, plays **Hex Matrix** for a 45-second progressively harder blitz with left-click CW / right-click CCW (tap CW on mobile), detects solves accurately, updates personal bests, and `Slot_arcade` displays crisp CRT arcade attract art.
- [x] `npm run typecheck`, `npm run build`, `npm run qa` (within `qa/budget.json` initial load & runtime budgets), desktop + mobile day/night captures, and keyboard/ARIA checks pass with zero console errors.

## Log

- **2026-12-12.** The Arcade has an original cream-and-plum deck and a CRT attract loop. Voxism and Stratafall moved to Projects, and the cabinet has a separate map target. Hex Matrix generates connected, solvable boards, grows from four to seven tiles, and stores the best blitz in this browser.
- `node scripts/test-arcade.mjs` passed independent board solving, mouse, keyboard and touch input, focus and Escape, personal bests, map labels, and the Projects and simple pages. The 844×390 layout now keeps the entire board beside its controls.
- `npm run qa -- --views games,map,projects,simple --label arcade-78-final` produced 21 day and night captures with zero console problems. All budgets passed. First load was 5.37 MB, JS was 414.8 KB gzip, and worst frame p95 was 6.2 ms. [Hex Matrix in landscape](img/78-hex-matrix.jpg) and [the map landmark](img/78-arcade-map.jpg).
- **Admin only for now (your request).** Everyone but the admin who opens The Arcade (cabinet, grove sticker, map, menu or link) sees the cabinet's panel with a **Coming soon** badge, and the deck's code never loads. On the simple page, the button shows the same note when pressed. The admin gets the deck. If the admin signs out while the deck is open, it closes. Rotary Lock keeps its WIP badge inside the deck. `src/shared/siteAdmin.ts` makes the check: it settles auth, then reads the `admin` claim. This is a courtesy gate only, since the games' code still ships with the site. On the auth emulator, the arcade test covers three visitors (signed out, signed in but not the admin, and the admin), and the Rotary Lock test covers the same. Both pass, and the QA run (`t78soon`, 75 shots) had zero console problems.
