# 67 · Keep cottage snowfall outside the house

**Size:** S · **Bake:** no · **Depends on:** 57 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "fix snow particles showing up over the house, since it doesn't make sense to be able to see the snow inside of the living room."

## Goal

Prevent snowflakes in `/cottage/` (`src/cottage/Snow.ts`) from appearing over or inside the cutaway rooms (living room, studio, apothecary).

## Prompt

1. **Remove the height leak and widen cutaway exclusion (`src/cottage/Snow.ts`).**
   - In the snow vertex shader, `outdoors` currently uses `max(smoothstep(...), smoothstep(3.0, 3.7, p.y))`, which turns snow back on directly above the cutaway house (`p.y >= 3.0`), letting flakes fall right across the camera's sightline into the living room.
   - Remove the `p.y >= 3.0` override so any flake over the L-shaped house footprint stays hidden, expand the exclusion padding cleanly around the eaves/open cutaway, and fade any foreground flake whose camera-to-flake line passes over the open cutaway interior or screen center of the house so snowflakes only fall outside and around the cottage backdrop.
2. **Verify across views.**
   - Inspect `whole cottage`, `living room`, `studio`, and `apothecary` at desktop and phone viewports under `snow` weather (day and night).

## Done when

- [ ] Zero snowflakes render over/inside the cottage living room, studio, or apothecary from any room camera view while outdoor snow around the house still falls smoothly.
- [ ] Typecheck, build, and console checks pass.

## Log
