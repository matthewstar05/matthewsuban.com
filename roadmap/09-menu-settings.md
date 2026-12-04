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

## Requirements from task 3 (mobile audit)
- Follow the phone layout rules in [task 3's Log](03-mobile-audit.md#phone-layout-rules-every-later-task-follows-these).
- **The menu is the only way phone users reach sections.** The menu button sits in the HUD's top-right row, is at least 44 × 44 px, and stays inside the safe area.
- **On phones** (width < 760), the popover opens full width under the HUD.
- **On a phone held sideways** (height < 500), the section links fade while a panel is open (task 3). The menu replaces them there too.
- **Settings is a panel,** so on phones it is the 60 dvh bottom sheet. Use `exp.flyTo(…, freeFrame())` if it gets a camera view.
- **Consider an intro option:** a tap during the intro fast-forwards it (parking lot, from task 3). "Reduce motion" already skips it.
- **Graphics quality** should let iPads choose medium; they get the low tier today because of their coarse pointer.

## Out of scope
Account settings (task 35+). Redesigning the panel.

## Done when
- [ ] Every setting changes what it says. Verify each one, and that a reload keeps it.
- [ ] Phones can reach every section from the menu.
- [ ] Menu and settings pass keyboard-only use. Screenshots for desktop and phone, day and night.

## Log
*(filled in while working)*
