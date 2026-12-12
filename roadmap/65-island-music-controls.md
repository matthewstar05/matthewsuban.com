# 65 · Island music controls: visible back from the cottage and across views, matching the cottage player with light and dark mode

**Size:** S · **Bake:** no · **Depends on:** 58, 59 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "For some reason, the music controls are gone in island view? Can you bring it back and give it the same UI aesthetic as the cottage one except w/ light and dark mode?"

## Goal

Keep the island's music player (`MusicDock`) visible everywhere it belongs on the island — including after returning from `/cottage/` (where `dockFrom` stayed `Infinity`) and while viewing island sections on a desktop — styled identically to the cottage player's proportions and responsive layout while adapting cleanly between light (`day` / `sunrise` / `sunset`) and dark (`night`) mode.

## Prompt

1. **Always restore the dock (`src/main.ts`).**
   - In `leaveCottageDoor()`, set `dockFrom = performance.now()` (or reset `dockFrom` whenever `entered` is set true outside `startIsland`), so stepping back onto the island from the cottage never leaves `musicDock` hidden forever.
   - Show the dock on desktop during overview AND section/creative views when not covered by modal overlays (`viewer`, `map`, `chess`, `fishing`, `simple`, `walkActive`, `doorBusy`, `menu` open).
   - Keep `← back` clear of the dock on desktop section views (e.g., dock sits beside `← back` or `← back` shifts neatly above/left of it without colliding with centered hints or "now playing" toasts). On phones, hide `.music-dock` when `.panel.open` covers the bottom sheet.
2. **Aesthetic parity with light & dark mode (`src/ui/musicDock.css`, `src/styles.css`).**
   - Match the cottage dock's frosted pill geometry, spacing, and mobile volume popup behavior, keeping crisp frosted cream glass in light mode (`day` / `sunrise` / `sunset`) and moonlit blue glass in `body.night`.
   - Ensure the `.toast` ("now playing") and `.hint` clear `.music-dock` at all viewport widths without overlap (`1440 px` desktop as well as narrower laptops and phones).

## Done when

- [x] Entering the island, visiting `/#/about` (or returning from `/cottage/?from=cottage#/about`), and returning to `#/` all show working music controls.
- [x] Desktop and phone views pass without overlap or console errors in day and night.
- [x] Typecheck and build pass.

## Log

### 2026-12-12

- **Restored across island views (`src/main.ts`):** `leaveCottageDoor()` now initializes `dockFrom`, and `showDock` stays visible across section, creative (excluding open photo viewer), and settings views on desktop instead of hiding outside `#/`. Overlays (`viewer`, `islandMap`, `chess`, `fishing`, `simple`, open menu, lightbox) and phone bottom sheets still tuck the dock away cleanly.
- **No-overlap layout & light/dark cottage styling (`src/styles.css`, `src/ui/musicDock.css`):** `.btn-back` stacks above `.music-dock` on desktop when the dock is visible; mid-width hints/toasts shift right of the dock cleanly; frosted cream light glass and frosted moonlit dark glass match the cottage pill proportions and mobile volume popup.
- **Verified:** `npm run typecheck`, `npm run build` (`403.8 KB` gzipped), `npm run qa -- --views overview,about --no-perf --label t65` (`12/12` shots, `0` console problems), plus Playwright desktop/phone checks from `?from=cottage#/about` back to `#/`. (Skipped extra review subagent after passing build/QA and direct diff inspection.)
