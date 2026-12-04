# 42 · Fishing minigame at the pond

**Size:** L · **Bake:** no · **Depends on:** 6, 9 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "lake has a stardew valley fishing minigame"

## Goal
Click the pond to cast a line. When something bites, a quick, tense reeling game decides whether you catch it, and your catches fill a little fish journal.

## Prompt
1. **Original game, genre-inspired.** We use the well-loved mechanic (keep a moving fish inside your catch bar to fill a meter) with our own art, fish, names, UI and sounds. Nothing copied from Stardew Valley.
2. **Flow:**
   - Pond hotspot (`fishing`) with label "go fishing".
   - Click: a bobber arcs onto the pond in 3D with a ripple, then a random wait (3–10 s), then the bobber dips and a "!" pops. React within about 1 s to hook.
   - **Reel overlay:** a vertical meter. Hold (mouse, space or touch) to raise your catch zone; release and it falls. The fish darts with its own personality (calm, darting, floaty). Keeping it in the zone fills the progress bar, losing it drains the bar. Success at full, escape at empty.
3. **Fish:** 8–12 original island species with rarity, size range and behaviour, some night-only (moonlight koi, lantern guppy, petal carp…), and a simple illustration for each.
4. **Journal:** caught species, best size and first-catch date, in `localStorage`. It feeds the collections counter from task 26.
5. **Feel and accessibility:** satisfying sounds (splash, reel tick, catch fanfare via `Ambient`), haptics on phones where supported, an "easier reeling" setting, and Escape cancels.

## Done when
- [ ] Bite, reel, catch and escape all work with mouse, keyboard and touch. The journal persists. Frame time is within budget.

## Log
*(filled in while working)*
