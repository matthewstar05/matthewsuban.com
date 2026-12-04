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
- [x] With a panel open (desktop and phone), the night toggle is visible and works.
- [x] Hovering or focusing the name shows the caption. Clicking it still flies to the overview.
- [x] Keyboard: Tab reaches both, with a visible focus ring.

## Log
**2026-12-03 · ready for review**

### What you'll see
- **The day/night switch is on the left.** On a computer it sits under your name card; on a phone (upright or on its side) it sits beside the name. An open panel no longer covers it, in any view.
- **Hovering your name** (or tabbing to it) shows a small caption beside it: "click for island overview". Clicking still flies back to the whole island.
- **At the overview there's no caption.** I hid it there rather than saying "you're looking at the whole island": the name doesn't do anything at the overview, so saying nothing is cleaner.
- **On touch screens there's no caption** (there's no hover).
- **The sound button stays top-right.** An open panel still covers it on a desktop and on a phone on its side, as before. Task 9 moves it into the menu.

![the new HUD](img/08-hud.jpg)

### Layout decisions
- **On a computer:** the switch goes under the name, as the prompt asked. The panel only ever covers the right side.
- **On phones** (narrower than 760 px, or a phone on its side): the switch sits *beside* the name. Task 3 frames close-ups in the strip of island between the name card and the bottom sheet (`freeFrame()` in `main.ts`). A switch under the name would have cut about 55 px off that strip. Beside the name, the strip keeps its height and nothing needed re-framing.
- **Where the caption goes:** to the right of the name. In the phone layout the switch is there, so a keyboard-focused name drops its caption below instead.

### What changed
- **`index.html`:** a new `.hud-left` group holds the name card (plus the caption) and `#toggle-time`. Sound stays in `.hud-tools`.
- **`src/styles.css`:**
  - The `.hud-left` column, with only its buttons catching the pointer, so the gap between them still lets you drag the island.
  - The `.brand-hint` caption: the same paper look and soft fade as the hover labels, shown on `:hover` only where hover exists, and on `:focus-visible`.
  - The row layout for phones and landscape.
- **`src/main.ts`:** the body gets an `at-overview` class at the overview, which hides the caption.

### Checks
- typecheck ✅ · build ✅
- `npm run qa` (`task8`): 57 shots, 0 console problems, every budget passes ✅
- **Panel open, the switch works:**
  - On a desktop, Cottage panel open: clicked it, day → night ✅.
  - On a phone (390 × 844) and a phone on its side (844 × 390): tapped it with the panel open, day → night ✅. On the phone on its side, the switch (x 244–291) is clear of the panel (from x 358).
- **The name:**
  - Hover shows the caption away from the overview and nothing at the overview.
  - Clicking it from the Cottage goes to `#/`, closes the panel and flies back ✅.
- **Keyboard:**
  - From the top of the page, Tab goes name → switch → section links. Each has the visible focus ring ✅.
  - A focused name shows the caption (opacity 1).
  - Enter on the switch toggles night ✅.
- I read the diff myself; no review agents.
