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
- [x] Bite, reel, catch and escape all work with mouse, keyboard and touch. The journal persists. Frame time is within budget.

## Log

### What shipped (2026-12-06)
- **No re-bake.** `src/fishing/pond.ts` makes the baked `Water_Pond` mesh the `fishing` hotspot ("the pond · go fishing") and sets up a `fishing` view at the end of the little dock, looking out over the water, from the pond's bounds. `#/fishing` is its route. The game itself (`src/fishing/Fishing.ts`, 5.3 KB gzipped, and `fish.ts`, 3.0 KB) loads only when you get there.
- **Casting:** at the dock, the hover label says "cast here". A click (or tap) on the water casts there: a red-and-white bobber arcs out on a sagging line from a rod in the lower right of the view, lands with a ripple and a splash, bobs, and maybe nibbles once or twice (a small ripple and plop). After 3–10 s it dips, a "!" pops over it and you have 1.0 s (1.45 s with easier reeling) to click, tap or press Space. Too early: "Nothing on the line yet. Cast again!"; too late: "Too slow! It took the bait and swam off."
- **The reel:** a vertical meter beside the pond. Hold the mouse button, a finger or Space to lift the green catch zone; let go and it sinks (it has weight, so it coasts and bounces off the bottom). The fish moves by its temper: calm ones wander, darting ones jump about, floaty ones hang high and sometimes dive, sinkers hug the bottom, stubborn ones mix both with bursts; harder fish turn more often and swim faster. While the fish is in the zone the bar on the right fills (it starts at 30%); outside it drains. Full and it's caught, empty and it gets away. It runs on `requestAnimationFrame` at the display's rate.
- **Fish:** eleven original species, each an SVG drawing with its own colours and markings: Mossback Minnow, Pebble Perch, Lily Loach (common); Reed Darter, Cloud Carp, Sunscale Trout (day only), Lantern Guppy (night only) (uncommon); Petal Carp (day), Moonlight Koi (night), Starfin Eel (night) (rare); and Old Whiskers (legendary). Each has a rarity weight, a size range (bigger ones rarer), a temper, a difficulty and a one-line note.
- **The catch card** shows the drawing, "new to your journal!" or "your biggest yet!", the length and your best, with "cast again" (focused; it casts straight away) and "fish journal".
- **The fish journal** ("fish journal" button at the dock, or the card): all eleven species, caught ones drawn in colour with best size, count and first-catch date; the rest as silhouettes with "???", their rarity and when they bite. Saved in `localStorage` (`fishing-v1`). `speciesCaught()` in `fish.ts` is the count for task 26's collections counter. The simple page has a "Fishing at the pond" section whose button shows the same journal.
- **Sounds** (`Ambient.fishing`): cast whoosh, splash, nibble, bite, hook, reel ticks while you hold, a five-note fanfare for a catch and a falling pluck when one gets away. Phones that support it buzz on the bite, the catch and a loss.
- **Settings → Easier reeling** (`easyReel`): a bigger zone, slower fish, a faster-filling and slower-draining bar, and a longer bite window.
- **Keyboard:** Space casts out ahead of the dock, hooks, and reels while held. Escape closes the journal or the card, then reels in a cast ("Reeled in."), then leaves the dock. Focus goes to the card's "cast again" and the journal's close button, and back afterwards.

### Tuning
I simulated the reel (the same code, 1500 fights per fish) with a player who reacts 180 ms late and allows for where the fish and zone are heading, and a sloppier one (250 ms, less anticipation). Shipped numbers:

| fish | normal, decent player | normal, sloppy player | easier reeling |
|---|---|---|---|
| commons (minnow, perch, loach) | 92–97% | 76–80% | 100% |
| darting uncommons (darter, sunscale, guppy) | 70–78% | 22–30% | 100% |
| floaty (cloud carp, petal carp, moonlight koi) | 86–97% | 42–68% | 100% |
| Starfin Eel / Old Whiskers | 48% / 41% | 28% / 20% | 100% |

A fight takes about 7–21 s (3–6 s with easier reeling). The first numbers I tried gave the decent player 72–87% on common fish and 36–46% on darting ones, which felt too hard for a portfolio's side game.

### Checks
- `npx tsc --noEmit` and `npm run build` pass.
- `qa/t42/check.mjs` (Playwright, real pointer, keyboard and touch input), by day and night, on the dev server and the production build: the pond hovers "the pond / go fishing" from the overview and a click flies to the dock; there it hovers "cast here"; a click casts ("Wait for it…"); the bite shows the "!", Space hooks and a scripted player reels it in to the card (e.g. "NEW TO YOUR JOURNAL! Moonlight Koi 54 cm", at night), with focus on "cast again" and the catch in `fishing-v1`; Escape closes the card; a late hook says "Too slow!"; an early click says "Nothing on the line yet."; reeling badly on purpose ends "It got away… Cast again!"; keyboard only, Space casts, hooks and reels to a catch, and Space on the focused "cast again" casts again; Escape mid-cast reels in and a second Escape leaves to `#/`; the journal lists 11 species with the caught ones lit and focuses its close button; after a reload the simple page's journal shows the same catches. Phone (390 × 844, touch): a tap casts, a tap hooks, a held finger lifts the zone (0 → 0.36 in 0.45 s) and letting go drops it. 0 console errors or warnings in every run. `qa/t42/sounds.mjs`: all eight sounds play with no errors.
- While reeling (headless, vsync on): 16.7 ms median, 16.8 ms p95, 63–71 draw calls.
- QA (`npm run qa -- --label t42 --views overview,fishing,simple`): overview p95 6.1 ms, 121 draw calls, 744k triangles; the fishing view, now sampled by `npm run qa` too, p95 5.4 ms, 57 draw calls; first load 5.43 MB in 16 files and ready in 1065 ms, as in task 41. Side by side with task 41's build on the same machine, overview p95 read 6.1 ms (before) and 6.2 ms (after). JS 308.2 → 318.2 KB gzipped: 8.3 KB is the lazy fishing chunks, about 1.7 KB is on the first load (the pond hotspot, its route and sounds). I raised `jsGzipKB` in `qa/budget.json` from 315 to 325 on purpose for this, with the reason in its note.

### Still open
- Task 26 doesn't have a collections counter yet; when it does, it can read `speciesCaught()`.
- There is no fish in the 3D water and no fish shown on the line when it's caught; the card shows the catch instead.
