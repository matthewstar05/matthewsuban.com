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

- [ ] Hitting `Perfect!` spawns a crisp burst of particles inside the fishing reel UI (none in the 3D scene; suppressed under reduced motion).
- [ ] `Perfect!`, `Good!`, and `OK` render in three distinct greens in both day and night modes.
- [ ] The timing window stays a fixed visual size across all fish rarities with no sub-band overlays or perfection requirement text, and an unsuccessful reel ends cleanly with `"It got away… Cast again!"`.
- [ ] `npm run typecheck`, `npm run build`, and Playwright day/night fishing checks pass with zero console errors.

## Log
