# 79 · "The Arcade": Rotary Lock minigame (Grineer-style 45s blitz)

**Size:** M · **Bake:** – · **Depends on:** 78 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "...and the grineer one being the rotating circle where you tap timing with the locks to put in the pins and ensure that you don't tap at the wrong time or it'll undo the pin. Difficulty scales with speed and switching cw/countercw on pin (see wiki for more information)."

## Goal

Add **Rotary Lock**, an original clockwork timing game, to The Arcade. Seat pins as the hand reaches them, with 45 seconds to clear as many locks as possible.

## Prompt

1. **Grineer-style Rotary Lock mechanics (`src/arcade/`, per Warframe wiki `Hacking`).**
   - Circular outer lock ring with `N` evenly spaced pin slots (`3` slots on starter clears, scaling progressively up to `8` slots on advanced clears) and an orbiting selector needle/reticle sweeping around the perimeter.
   - **Input & Pinning:** click / tap anywhere on the lock dial (or press `Space`) when the selector crosses an unpinned slot's timing window to drive that pin inward into the center locked ring.
   - **Mistimed tap penalty:** pressing while over an empty gap **or** over an already-inserted pin **unpins/ejects** an inserted pin back out to the perimeter (if at least one pin is seated), accompanied by visual recoil and an error buzz in `src/audio/Ambient.ts` so button-mashing cannot brute-force a lock.
2. **Progressive difficulty scaling & 45-second Blitz.**
   - All clears run under a shared **45.0-second blitz** countdown: completing all `N` pins on a ring immediately flashes a solve transition, increments score (`+1`), escalates difficulty, and opens the next lock.
   - **Difficulty curve (per wiki + blitz progression):**
     - Early rounds: fewer slots (`3 → 4`), steady single-direction orbit (`CW`), generous timing arcs.
     - Mid/high rounds: more slots (`5 → 6 → 8`), higher base angular speed, **per-pin speed acceleration** as more pins lock in on the current ring, and **rotational direction switching (`CW ↔ CCW`) whenever a pin is inserted (or unpinned)**!
     - Provide a crisp visual direction chevron/cue on the reticle so switching `CW ↔ CCW` feels fair, readable, and exciting at 60/120 Hz (`requestAnimationFrame` delta-time loop).
3. **Polish, sound, CRT & scorecard.**
   - Register the game cleanly inside `ArcadeDeck`'s hub (`78`), store its separate 45s personal best in `localStorage`, add distinct mechanical pin-lock / unpin-clank / lock-clear Web Audio cues in `src/audio/Ambient.ts`, support `prefers-reduced-motion` cleanly (crisp state highlights without jarring screen shake), and include its icon/preview frame in `Slot_arcade`'s CRT cycle (`src/world/Screens.ts`).

## Out of scope

- Other Warframe-style hacking modes beyond these first two (can be added later into the Task 78 deck hub).

## Done when

- [x] `"The Arcade"` hub offers both **Hex Matrix** (Task 78) and **Rotary Lock** (Task 79) cleanly on desktop and mobile.
- [x] In **Rotary Lock**, clicking/tapping/`Space` on an unpinned slot locks the pin inward; mistiming over an empty space or already-locked slot ejects/unpins a seated pin.
- [x] Completing locks within 45 seconds visibly increases difficulty via faster sweep speed, higher slot counts (`3 → 8`), per-pin speed-up, and `CW ↔ CCW` direction switches on pin/unpin.
- [x] `npm run typecheck`, `npm run build`, and Playwright desktop + mobile checks (including timing hit, mistime unpin, 45s completion, and personal best save) pass with zero console errors.

## Log

- **2026-12-12.** The clockwork dial lights the valid timing arc and shows sweep direction beside the moving hand. A gap or seated pin ejects your most recent pin. Later rounds accelerate and reverse on pin or ejection. Rotary Lock has its own saved best, mechanical sounds, and cabinet CRT frame.
- `node scripts/test-rotary-lock.mjs` passed desktop mouse and Space input and phone taps. The browser clock exercised the 45-second boundary, all seven opening difficulty levels through eight pins, both penalties, advanced direction and speed changes, separate bests, and the CRT's three-frame loop. `node scripts/test-arcade.mjs` passed again with both games registered, including opening the deck from the map. [Desktop dial](img/79-rotary-lock.jpg) and [phone deck](img/79-arcade-phone.jpg).
- **Production access.** The deck and cabinet identify Rotary Lock as WIP. The deck enables Play when the signed-in account has the Firebase admin claim. Signing out returns the player to the game list and ends the active run.
