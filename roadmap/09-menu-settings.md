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
- [x] Every setting changes what it says. Verify each one, and that a reload keeps it.
- [x] Phones can reach every section from the menu.
- [x] Menu and settings pass keyboard-only use. Screenshots for desktop and phone, day and night.

## Log
**2026-12-03 · ready for review**

### What you'll see
- **A menu button (☰) at the top right** where the sound button was. It opens a small menu:
  - the four sections
  - **sound on / off**
  - **⚙︎ settings**
  - **simple version**

  On a phone it opens full width under the name. On a phone on its side, it's two columns, so it fits the short screen.
- **The settings panel** (`#/settings`) opens like any other panel. Back, ×, Escape and tapping the sky close it. The island stays in view; there's no camera move. It holds:
  - **Graphics quality:** auto (the label says what auto picks here) / low / medium / high. Changing it shows a **Reload now** button, because the tier is fixed when the island is built. iPads can now choose medium or high; auto gives them low because of their touch screen.
  - **Motion:** follow my device / reduce / full. "Full" overrides a device that asks for reduced motion. Applies at once: camera flights, the overview's slow spin, the arcade CRT's flicker and band, and the panels' sliding.
  - **Fly up through the clouds when I arrive:** turn the intro off.
  - **Sound:** on/off, overall volume, **music and nature** (wind, pads, birds, crickets, chimes) and **clicks and swooshes** (UI sounds). The audio split cleanly into those two groups.
  - **Time of day:** follow my clock (night from 8 pm to 6 am) / always day / always night. The sun/moon button still switches for the current visit.
  - **Show hints:** "drag to look around", the small hint line under hover labels, and the caption on your name.
  - **Reset to defaults.**
- **The side panel now starts below the top row** on anything wider than a phone. The menu and the section links stay visible while a panel is open. Before, the panel covered the top-right button, and on windows narrower than about 1000 px it covered part of the section links.
- **A tap, click or key press during the intro flight skips to the end of it** (the task 3 parking-lot idea).
- **After the intro, you can drag straight away.** It used to fly from the overview to the overview, locking the controls for two seconds.

![menu and settings](img/09-menu-settings.jpg)

### Decisions
- **Where the menu sits:** top right everywhere, as task 3 asked for phones. To keep it reachable with a panel open on wider screens, the panel moved down rather than the button moving. On a phone on its side, the name's tagline hides so the top row stays 44 px tall; the side panel there is 303 px tall instead of 358.
- **The menu doesn't close when you toggle sound.** The item flips between "sound on" and "sound off", so you see the change. Every link closes it.
- **The "hints" setting covers** the bottom hint, the small hint line under hover labels (e.g. "give it a spin"), and the name's caption from task 8. Place names on hover stay.
- **Quality applies with a button, not straight away.** You can change several settings first; the button only shows when quality differs from what's running.
- **URL options win** (`?q`, `?time`). Shared links and the QA screenshots keep working. If a link sets the quality, the settings panel says so.

### What changed
- **New `src/core/settings.ts`:**
  - Loads, checks and saves the settings under `island-settings-v1`; bad or old values fall back to defaults.
  - Migrates the old `island-muted` key.
  - Read when the page loads, before the island is built.
- **New `src/ui/settings.ts`:** the panel's form. Real `<select>`, `<input>` and radio controls, each with a `<label>`, grouped in `<fieldset>`s with `<legend>`s.
- **`src/main.ts`:**
  - the `#/settings` route
  - the menu: menu-button pattern, arrow keys, Home and End, Escape and Tab
  - applying and saving each setting live
  - intro skip and intro-off
  - no `flyTo` on arrival
- **`src/audio/Ambient.ts`:**
  - Two volume groups (ambience and effects) between the voices and the reverb send.
  - Master volume follows the setting.
  - Mute is saved in the settings.
- **`src/core/quality.ts`:** the settings choice, after `?q`. `autoTier()` is split out so the panel can name it.
- **`src/world/DayNight.ts`:** the settings choice, after `?time`. `clockSaysNight()` is split out.
- **`src/core/Experience.ts`:**
  - `reducedMotion` comes from the setting.
  - `intro(done, play)` can skip the flight.
  - New `skipIntro()`.
- **`src/world/Screens.ts` and `CrtScreen.ts`:** the CRT's calm mode can change while the page is running.
- **`index.html`:** the menu replaces the sound button.
- **`src/styles.css`:**
  - the menu and settings form
  - the side panel's top
  - `body.reduce-motion` replaces the `prefers-reduced-motion` media query, so the setting can override the device
  - `body.no-hints`
  - the HUD above panels (z-index 35)
- **Task 3's phone rules** gained rule 10: the HUD row is never covered.

### Checks
- typecheck ✅ · build ✅
- **`npm run qa` (`task9`):** 57 shots, 0 console problems; draw calls, triangles, JS (240.5 KB gzipped, +2.3 KB) and first load all pass.
- **Frame p95 failed (9.1 ms) under heavy machine load (load average 12).**
  - I alternated the task 8 and task 9 builds: overview 9.5 / 9.3 ms, then 9.5 / 7.2 ms as the load eased.
  - No regression; nothing in this task touches rendering.
- **Scripted against the real page** (34 checks, all ✅):
  - **Keyboard menu:**
    - Tab reaches ☰ with a focus ring.
    - Enter opens it with focus on "about".
    - Arrows and End move.
    - Escape closes it and returns focus to ☰ without leaving the page.
    - ArrowUp on ☰ opens at the last item.
  - **Mouse:** menu → settings opens `#/settings` in the panel and closes the menu. Every control has a label.
  - **Each setting applies at once:**
    - reduce motion
    - intro off
    - sound on (the menu item agrees)
    - volume 40 / music 25 / clicks 70 → the page sets gains of 0.36 (0.9 × 0.4), 0.25 and 0.7
    - always night
    - hints off (hint hidden)
    - quality low (Reload button appears)
  - **After Reload, everything is kept:**
    - tier low, reduced motion, no intro flight
    - starts at night, hints off, sound on
    - the settings panel shows every value
  - **Reset** restores the defaults (keeping your sound choice) and offers a reload because quality changed.
  - **A device set to reduce motion:** followed by default; "full motion" overrides it.
  - **The intro:** with it on, a key press part-way skips to the end with the controls free. With it off (motion still full), the island appears at once with the controls free.
  - **Phone (390 × 844):**
    - the menu is full width with 48 px rows
    - the menu reaches about, projects, creative and contact (each panel opens with its own title)
    - the settings sheet scrolls to the end
    - dropdowns use 16 px text (no iOS zoom)
  - **Fit:** at 844 × 390, 667 × 375, 390 × 844 and 320 × 568, no control overflows the panel and the menu fits on screen without scrolling.
  - **A phone on its side and a 900 px desktop:** the menu button and section links sit above the open panel.
- I read the diff myself; no review agents.
