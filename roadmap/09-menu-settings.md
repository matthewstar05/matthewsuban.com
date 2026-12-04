# 9 · Menu button with mute and a settings panel

**Size:** M · **Bake:** no · **Depends on:** 3, 8 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add a settings page on the main menu below as well (hamburger menu with mute and settings gear)"

## Goal
One menu button opens a small menu with the sections, mute, and a settings gear. Settings let visitors tune the island to their device and taste, and their choices are remembered.

## Prompt
1. **Menu button** (hamburger) in the HUD, placed where task 3's layout rules say. It opens a compact popover holding:
   - **The section links.** Required: phones have no nav, because `.hud-nav` is hidden under 760 px.
   - **Mute / unmute**, replacing the top-right `#toggle-sound` button.
   - **A ⚙︎ settings entry.**
   - **A "simple version" link.**
   - Placeholders for future entries (map, forum, walk mode) are **not** added until those tasks exist.
2. **Settings** open in the existing side panel at route `#/settings`, so they work with back, Escape and the simple page. Options:
   - **Graphics quality:** auto / low / medium / high. This maps to `?q`; apply it with a reload, and say so in the UI.
   - **Reduce motion:** follow the system setting / on / off. Wire it into `exp.reducedMotion`.
   - **Sound volume:** master, and ambience vs effects if `src/audio/Ambient.ts` can split them cleanly.
   - **Time of day:** follow my clock / always day / always night.
   - **Show hints.**
3. **Persist** everything in `localStorage` under one versioned key. Read it before `Experience` is constructed, so quality applies on load.
4. **Accessibility:** the menu uses the menu-button pattern (`aria-expanded`, focus moves into the menu, Escape closes and returns focus, arrow keys optional). Settings controls are real `<input>`/`<select>` elements with labels.

## Out of scope
Account settings (task 35+). Redesigning the panel.

## Done when
- [ ] Every setting changes what it says. Verify each one, and that a reload keeps it.
- [ ] Phones can reach every section from the menu.
- [ ] Menu and settings pass keyboard-only use. Screenshots for desktop and phone, day and night.

## Log
*(filled in while working)*
