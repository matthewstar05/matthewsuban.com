# 53 · Cottage cards: a close button you can see; Esc steps back to the whole cottage

**Size:** S · **Bake:** no · **Depends on:** 51 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "For all of the cottage focus menus, make the distinction of the X button at the top right slightly
> easier to see." · "Make it so when in the studio or apothecary, but not selecting something, "esc" will bring me back
> to the whole cottage view"

## Goal

Every card in the cottage (the lifting journal, the fragrance cabinet, the secrets list, the study desk, and any card
that comes back later) has a close button that reads clearly as a button against the card, by day and at night. Escape
steps back one level at a time: from a close-up to its room, then from a room to the whole cottage.

## Prompt

1. **The close button (`src/cottage/cottage.css`, `cottage/index.html`).**
   - Replace the bare "×" glyph with a 40 px round chip and a 44 px hit area (an invisible pad around the chip).
     - Fill: a solid cream slightly darker than the card.
     - A 1.5 px ink border and a soft drop shadow.
     - The cross: an inline SVG with two 2 px round-capped strokes.
   - **Hover:** the fill darkens a step and the cross turns 90° over 180 ms. **Active:** the chip presses down 1 px.
     **Focus-visible:** the cottage's focus ring.
   - **Night:** the card's night palette, keeping at least 3:1 contrast between the chip and the card. Measure it.
   - Same position in every card. The lifting card's wide layout (`.lifting-open`) and any scrolled card keep it
     pinned at the top right (sticky inside the card, not scrolled away).
   - The bottle dialog's "Back to cabinet" button picks up the same chip style. It goes away in task 64.
   - Desktop only: a small "esc" tooltip after a 600 ms hover.
2. **Escape, one level at a time (`src/cottage/main.ts`).** In the capture-phase keydown handler, in this order:
   1. the bottle preview is open: close it (as today)
   2. the site menu is open: leave it to `siteMenu.ts`, which already stops the event
   3. a card is open or a thing is focused: `release()`, which goes back to the room you were in, or the whole house
   4. nothing focused and `place` is a room: `goTo('whole')`
   5. at the whole house: do nothing
   - Never swallow Escape when the focus is in a text field (the chat in task 60). Let the field handle it first.
     Escape blurs the field, and a second Escape steps back.
3. **Announce it.** The room buttons already flip `aria-pressed`. Add a polite live region that says "whole cottage" or
   the room's name when Escape moves you, so a screen reader hears it.

## Polish

- The fly back to the whole house uses the same 1.4 s ease as a room button. Pressing Escape again mid-flight is
  ignored until the flight lands, so it doesn't stack flights.
- On a phone held upright, where the cottage starts in the living room, Escape from a room still goes to the whole
  house, framed for portrait (`frameViews`).

## Out of scope

- Restyling the cards themselves. Only the close chip changes.

## Done when

- [ ] Before/after crops of the close chip on the lifting, fragrance, secrets and desk cards, by day and at night, on a
  desktop and a phone. The contrast numbers are in the log.
- [ ] Escape: close-up → room → whole house in the studio, the apothecary and the living room. Escape in a text field only
  blurs it. Escape with the menu open only closes the menu.
- [ ] Keyboard-only and VoiceOver check. No console errors. Typecheck and build.

## Decisions

- **2026-12-10:** Escape from the living room also goes to the whole house, not just from the studio and the apothecary,
  so it works the same in every room. Nothing else uses Escape there.

## Log
