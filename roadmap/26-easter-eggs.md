# 26 · Easter eggs: fragrance shelf and gym corner

**Size:** M · **Bake:** yes · **Depends on:** 16 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "collections and easter eggs for the following: fragrances (fragrantica account link), gym/lifting log (hevy account link)"

## Goal
Two small hidden things for curious visitors: a little shelf of perfume bottles and a lifting corner. Finding one pops a small card with a link, and a counter shows how many secrets you've found.

## Prompt
1. **Placement:** tucked away but findable. Show options in renders first. Ideas:
   - **Fragrances:** a crate shelf or windowsill of five or six small glass bottles of different shapes, glass slightly glowing at night, by the cottage's side window or the pond dock.
   - **Gym:** a small rack with a barbell, plates and a kettlebell by the workshop's side, or a pull-up bar on a tree.
2. Each gets its own hotspot id (`fragrances`, `lifting`) with a hover label ("a little fragrance collection", "the lifting log").
3. **Click:** a compact card near the object (not the full side panel), with a one-line note in your words and a link ("my Fragrantica ↗", "my Hevy log ↗"). It's dismissible, keyboard-reachable, and the links go in `src/content.ts` (`secrets`).
4. **Collections:** remember found secrets in `localStorage` and show "secrets found: 1 / 2" in the menu (task 9). Design it so more secrets (Selene, the fishing journal) can join later.
5. The simple page lists the links under a small "elsewhere" heading, so nothing is unreachable without WebGL.

## Done when
- [ ] Both are findable from the overview by orbiting, open their cards, and the links are correct. The counter updates and persists.

## Needs from you
Your Fragrantica and Hevy profile URLs. Where you'd like them, if you have a preference.

## Log
*(filled in while working)*
