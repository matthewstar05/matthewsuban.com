# 97 · The Creative Grove: a better title and icons

**Size:** M · **Bake:** – · **Depends on:** 14, 23, 78 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "better creative tree title and logos for stuff (I'll leave it up to you to improve this)"

## Goal

The Creative Grove gets a title worth looking at and a matching set of icons for its corners (photography, music, the arcade, writing, and the rest), used consistently wherever the grove shows up.

## Where to start

- The grove's words in `src/content.ts` (the creative section and its titles), and its panel in `src/ui/panels.ts`.
- The die-cut stickers (commit `2b95418`: a camera, a play button, a gamepad, a guitar) in `src/ui/stickers.ts`.
- Hover labels for the tree and its charms, map glyphs in `src/ui/mapGlyphs.ts`, and the simple page.
- The entrance font, Princess Sofia, is already self-hosted (`src/assets/fonts/`).

## Prompt

1. **Title.** Mock up three directions as screenshots in the Log, for example: hand-lettered SVG wordmark with small leaves; Princess Sofia with a leaf flourish; a carved-wood sign. Pick one and say why. Build it as a crisp SVG or a font heading, keeping real heading text for screen readers and search.
2. **Icons.** Draw a consistent set of SVG icons for the grove's corners, hand-drawn in the site's style, working by day and night. Use them in the panel's stickers, the hover labels if they help, the map glyphs where it fits, and the simple page.
3. Everything is drawn in code or by hand as SVG. No paid image generation (see AGENTS.md).

## Done when

- [ ] Before and after screenshots of the grove panel, the stickers, the map and the simple page, desktop and phone, day and night.
- [ ] `npm run typecheck` and `npm run build` pass. The first load grows by less than 15 KB (measured). No console errors.

## Log
