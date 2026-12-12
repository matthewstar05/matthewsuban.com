# 79 · "The Arcade": Rotary Lock minigame (Grineer-style 45s blitz)

**Size:** M · **Bake:** – · **Depends on:** 78 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "...and the grineer one being the rotating circle where you tap timing with the locks to put in the pins and ensure that you don't tap at the wrong time or it'll undo the pin. Difficulty scales with speed and switching cw/countercw on pin (see wiki for more information)."

## Goal

Add the second launch minigame to `"The Arcade"` deck (`src/arcade/`, `src/audio/Ambient.ts`, `src/world/Screens.ts`): a 45-second progressively harder blitz replica of Warframe's Grineer circular lock-pin hacking system (renamed originally, e.g. **Pulse Tumbler** or **Cipher Ring**).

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

- [ ] `"The Arcade"` hub offers both **Hex Matrix** (Task 78) and **Rotary Lock** (Task 79) cleanly on desktop and mobile.
- [ ] In **Rotary Lock**, clicking/tapping/`Space` on an unpinned slot locks the pin inward; mistiming over an empty space or already-locked slot ejects/unpins a seated pin.
- [ ] Completing locks within 45 seconds visibly increases difficulty via faster sweep speed, higher slot counts (`3 → 8`), per-pin speed-up, and `CW ↔ CCW` direction switches on pin/unpin.
- [ ] `npm run typecheck`, `npm run build`, and Playwright desktop + mobile checks (including timing hit, mistime unpin, 45s completion, and personal best save) pass with zero console errors.

## Log
