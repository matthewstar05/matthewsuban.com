# 75 · Fishing UI: Perfect particles, all-green hit tiers, and fixed hidden timing window

**Size:** S · **Bake:** – · **Depends on:** 42, 48, 69 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Add particles for when I hit a perfect in the fishing game (in the UI, not the world), and make all of the perfect/good/ok different variants of green. Make sure that the timing window doesn't resize based on the perfect conditions and actually keep it hidden (it should be abstracted, and just say that the fish got away or something if the person was unable to catch it)"

## Goal

Refine the Task 69 fishing rhythm meter (`src/fishing/Fishing.ts`, `src/fishing/fishing.css`) so `Perfect!` hits pop with UI-only celebratory particles, `Perfect!`, `Good!`, and `OK` are all distinct variants of green, the visual timing window stays a constant size without exposing sub-bands or perfection requirements, and failing hidden catch conditions simply lets the fish slip away (`"It got away… Cast again!"`).

## Prompt

1. **UI-only particles on `Perfect!` (`src/fishing/Fishing.ts`, `src/fishing/fishing.css`).**
   - When the player lands a `Perfect!` strike, burst short-lived CSS/DOM UI particles anchored at the strike position inside the `.reel` / `.reel-track` widget (never in the 3D pond scene).
   - Clean up particle nodes after animation finishes; skip particle bursts when `prefers-reduced-motion` / `body.reduce-motion` is enabled.
2. **All-green hit tier palette (`src/fishing/fishing.css`).**
   - Update `.reel[data-tier="perfect"]`, `.reel[data-tier="good"]`, and `.reel[data-tier="ok"]` `.reel-result` styles (for both day and `body.night`) to three clearly legible, distinct shades of green (replacing the amber `#8c6423` / `#f2cf84` styling on `OK`; keep `Miss` in warm coral/red).
   - If active meter feedback uses green highlights, keep every hit tier consistent with the green palette.
3. **Constant visual timing window & abstracted/hidden perfection rules (`src/fishing/Fishing.ts`, `src/fishing/fishing.css`).**
   - Keep `.reel-zone` a single constant visual height (`--zone`) regardless of fish difficulty or `minPerfects` requirements — do **not** visually resize the target zone or reveal `.reel-zone-good` / `.reel-zone-perfect` sub-bands.
   - Remove visible requirement giveaways (`.reel-req`, `"Aim for the bright center (Perfect)!"`, `"Perfects: X/Y needed"`, `"Need mostly Perfect"`, `"Need Perfects!"`) and keep normal hit text (`"Perfect!"`, `"Good!"`, `"OK"`).
   - Keep internal `Perfect` / `Good` / `OK` ratios and `canLand()` perfection criteria abstracted behind the scenes; if the player fails to meet the hidden catch condition (or progress drains out), let the catch resolve cleanly as a loss (`"It got away… Cast again!"`) without revealing hidden quotas.

## Out of scope

- Changing 3D fish shadow approach behavior, species tables, or pond geometry.

## Done when

- [x] Hitting `Perfect!` spawns a crisp burst of particles inside the fishing reel UI (none in the 3D scene; suppressed under reduced motion).
- [x] `Perfect!`, `Good!`, and `OK` render in three distinct greens in both day and night modes.
- [x] The timing window stays a fixed visual size across all fish rarities with no sub-band overlays or perfection requirement text, and an unsuccessful reel ends cleanly with `"It got away… Cast again!"`.
- [x] `npm run typecheck`, `npm run build`, and Playwright day/night fishing checks pass with zero console errors.

## Log

- **2026-12-12 · Claude.** Done on localhost (`#/fishing`). ![the reel's Perfect burst by day, by night and on a phone, and the four tier words in both modes](img/75-fishing-perfect.jpg)
  - **One band, one size.** The band is now a fixed 0.26 of the lane for every fish (0.34 with Easier reeling, which is your setting, not the fish's). The Good/Perfect sub-bands, their divs and their CSS are gone, along with the `data-zone-tier` highlight that lit them. All of the visible band counts as at least OK, so what you see is what you can hit. When the marker is inside, the band gives a soft green glow.
  - **The rules stay hidden.** Perfect and Good are now cores inside the band, and they shrink as fish get harder. A Perfect is about 0.11 of the lane for a Mossback Minnow and 0.065 for Old Whiskers, close to what task 69 had when the whole window shrank. Only the hit word ever shows. `.reel-req`, "Aim for the bright center (Perfect)!", "Need Perfects!", "Perfect! Keep going!" and every "Perfects: X/Y" line are removed. The hook hint is now "Press Space or click Reel while the marker is in the band." ("Tap Reel…" on touch). The screen-reader help says "Strike while the marker is inside the band: the nearer its middle, the better."
  - **Failing quietly.** `minPerfects` and `canLand` are unchanged and internal. A hard fish held at the 90% brink now allows 3 more non-Perfect strikes before it slips off with "It got away… Cast again!", instead of saying "Need Perfects!" forever. Perfects at the brink don't count against you, so the right idea is never punished. A fish that drains to zero ends the same way.
  - **Perfect burst.** A ring and 16 sparks (round mint and cream dots plus four-point twinkles) fly out from the strike point inside the reel, and the word does a small bounce. Each node removes itself on `animationend`/`animationcancel`, and a new hook clears any left over. Nothing is added under reduced motion, whether from the OS setting or the site's `reduce-motion` class (checked with a MutationObserver: 0 nodes added, no bounce). Sparks spread more vertically than sideways to suit the tall lane. On a 390 px phone they stay inside the viewport (no horizontal scroll).
  - **Greens, brighter the better.** By day: Perfect is a vivid emerald `#0f7f47`, Good a leaf green `#3c7d35`, OK a quiet sage `#56705a`. By night: `#8ff0b2`, `#a9dc8f`, `#b8ceb3`. Miss stays coral (`#943e35` / `#ffc3ab`). The amber OK is gone. Contrast on the reel's paper is 4.8–5.2:1 by day and 5.5–6.7:1 by night.
  - **Checks.**
    - Played real reels by keyboard: centre strikes landed a Lily Loach, a Mossback Minnow and Old Whiskers on 3 Perfects each. OK-only strikes on a hard fish stalled at 0.90, then "It got away… Cast again!".
    - A touch run on a phone, using real `pointerdown`s on the lane, landed a Pebble Perch.
    - Day and night bursts were frozen mid-flight for the screenshots. No sparks were left after any run.
    - Console clean. typecheck and build pass. The fishing chunk is lazy-loaded, so first load doesn't change.

