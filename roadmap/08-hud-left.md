# 8 · HUD: "back to the island" hover on the name, night toggle on the left

**Size:** S · **Bake:** no · **Depends on:** 3 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "top left hover to show 'click for island overview'!" · "move night mode toggle to always be visible (somewhere on the left)"

## Goal
Hovering your name in the top-left says it takes you back to the whole island. The day/night switch moves to the left, where an open panel can't cover it.

## Prompt
1. **Why it's hidden now:** the panel (`.panel`, z-index 30, `top/right: 1rem`) slides over the top-right `.hud-tools`, which hold both the day/night and sound buttons. The brand link already goes to `#/` and has `aria-label="Back to the island overview"`.
2. **Brand hover:** on hover and keyboard focus, show a small tooltip-style caption, "click for island overview". Use a soft fade that matches `.label`. When you're already at the overview, either hide it or say "you're looking at the whole island". Pick the cleaner one and note it. On touch, show nothing (there's no hover).
3. **Night toggle:** move `#toggle-time` to the left, directly under the brand card. Give it the same `icon-btn` look, keep it visible in every view, and keep it clear of the back button (`.btn-back`, bottom-left) and the phone bottom sheet. Sound stays top-right until task 9 moves it into the menu.
4. Follow the phone layout rules from task 3.

## Done when
- [ ] With a panel open (desktop and phone), the night toggle is visible and works.
- [ ] Hovering or focusing the name shows the caption. Clicking it still flies to the overview.
- [ ] Keyboard: Tab reaches both, with a visible focus ring.

## Log
*(filled in while working)*
