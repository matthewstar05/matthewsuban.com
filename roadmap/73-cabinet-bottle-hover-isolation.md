# 73 · Fragrance cabinet: isolate bottle hover from the whole cabinet

**Size:** XS · **Bake:** – · **Depends on:** 64 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Make it so when I'm in the fragrance cabinet, hovering over a specific bottle doesn't highlight the entire cabinet."

## Goal

Fix hover targeting when focused inside `/cottage/`'s fragrance cabinet (`src/cottage/main.ts`, `src/cottage/Room.ts`, `src/cottage/Bottles.ts`) so hovering an individual bottle highlights only that bottle and its label — never the whole wooden/glazed cabinet around it.

## Prompt

1. **Isolate bottle hover from the cabinet hotspot (`src/cottage/main.ts`).**
   - In `updateHover()` (`src/cottage/main.ts`), when `focused === 'fragrances'` and the pointer hits a bottle (`bottle = room.bottles.get(data.bottleSlot)`), keep `id` / `label` / cursor working for the bottle tooltip (`bottle.label`), **without** passing `'fragrances'` to `room.hover(...)` (`room.hover(bottle ? null : id)`).
   - Background: `Room.hover(id, bottle?)` (`src/cottage/Room.ts`) sets `uHover = 1` across every mesh in `room.things.get('fragrances')` whenever `bottle` is omitted, while `Bottles.hover(slot)` (`src/cottage/Bottles.ts`) already drives the targeted bottle's smooth `0.48` hover lift/glow.
   - Ensure hovering non-bottle cabinet geometry (glass, wood frames, drawers) while already focused inside `'fragrances'` also keeps `room.hover(null)` so the cabinet shell stays unlit, while hovering the cabinet from the whole cottage or apothecary view continues to highlight the cabinet as `"a little fragrance collection"`.
2. **Verify.**
   - Inspect `/cottage/` focused on the fragrance cabinet by day and night: hovering across individual bottles lights only the hovered bottle (plus the currently selected bottle), never the cabinet frame.

## Out of scope

- Changing bottle geometry, lighting, or adding new bottle models.

## Done when

- [ ] Hovering a bottle inside the focused fragrance cabinet lights only that bottle and shows its name; the cabinet shell and shelves do not highlight.
- [ ] Hovering the cabinet from the apothecary or whole cottage view still highlights the cabinet normally.
- [ ] `npm run typecheck`, `npm run build`, and Playwright day/night cottage checks pass with zero console errors.

## Log
