# 106 · Starlights to find: stars on the island, starbits in the sky, presents under the tree

**Size:** L · **Bake:** – · **Depends on:** 56, 98, 104, 105 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "starlights on the island that you can click to obtain (3d objects that disappear and give starlights on click (Make sure you cant abuse this by leaving and re-entering the cottage), and that they are on a timer or reset at midnight or something), in the sky daily (click to claim, think mario starbits)), and presents at the christmas tree are also interactable for currency."

## Goal

Things to find, each worth a few starlights:
- little glowing **stars** hidden around the island, a fresh set each day;
- a daily cluster of **starbits** drifting through the sky;
- **presents** under the cottage's Christmas tree.

Each can be collected once per period. Reloading, leaving and re-entering the cottage, or a second tab can't collect it again.

## Prompt

1. **Island stars.**
   - About five small glowing 3D stars at hand-picked spots around the island, with positions kept as data. Each local day uses a different subset, resetting at midnight.
   - They bob and twinkle gently as a `System`. On low quality they become a static sprite.
   - The cursor changes over them. A click (or, in walk mode, touching one) makes it pop with a sparkle burst and fly into the counter, and it's gone until tomorrow.
   - Claim keys `star:<slot>:<date>`, checked by the server (task 98).
   - Not clickable during the intro or camera flights, and they never block a building's hotspot.
2. **Sky starbits.** Once a day, a little cluster of starbits drifts across the island's sky, by day and by night. A click bursts them into the counter with a chime and scatter, Mario Galaxy style. If missed, it comes back later that day, up to three times, until claimed. Under reduced motion it stays put and shows no burst.
3. **Presents.**
   - Three to five wrapped presents under the cottage's Christmas tree (task 56): code-built meshes lit to match the room.
   - A click pops the lid and ribbon, sends up a little confetti, and gives starlights or pearls, once a day each (or one present a day; choose and record).
   - The tree shows all year today. Decide whether presents appear only in December and early January, and record it.
4. **Saves.** Everything goes through the save's claims. Guests keep theirs locally.

## Done when

- [ ] `scripts/test-collectibles.mjs` (emulators, fake clock) covers: each collectible claimed once; still claimed after a reload, after leaving and re-entering the cottage, and from a second tab; refreshed after midnight; a time-zone change not repeating a claim.
- [ ] Screenshots and a frame strip of each (desktop and phone, day and night). Frame time is recorded with the stars on screen.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
