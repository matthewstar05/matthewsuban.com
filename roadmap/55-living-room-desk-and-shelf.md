# 55 · The living room: the study desk and the bookshelf; the studio beam comes down

**Size:** M · **Bake:** ✔ (cottage) · **Depends on:** 51, 53, 54 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Disable all of the interactables in the Living Room except for the laptop and the bookshelf, and also
> make it so the beams of the house don't highlight themselves as a selectable either. I might enable these later but
> for now they seem pointless. Actually, get rid of just the beam of the house connecting the studio and the living
> room; I still want these to be separate rooms but it's obstructing the desk. Additionally, make it so that the laptop
> is actually a "Study Desk" and the entire desk and chair gets highlighted when hovering over it. Put a placeholder
> here for the interactable part since I'm moving the chatroom." · "Since the other interactables have been disabled,
> make the bookshelf view a little more zoomed out covering a view of the cat, chair, and fireplace."

## Goal

In the living room only two things answer the pointer: the **study desk** (the whole desk and its chair light up
together) and the **bookshelf**. The timber frames between rooms no longer glow or act like buttons. The frame between
the studio and the living room is gone, so the desk is in clear view, though the two rooms stay separate places. The
bookshelf close-up pulls back to take in the cat, the reading chair and the fire. Everything switched off stays one flag
away from coming back.

## Prompt

1. **Switch the living room's other things off (`src/cottage/content.ts`, `src/cottage/main.ts`, `src/cottage/Room.ts`).**
   - Add `export const DISABLED_THINGS: ThingId[] = ['fire', 'chair', 'window', 'cat', 'kitchen', 'door']` with a
     comment saying how to bring each back.
   - A disabled thing:
     - keeps its geometry
     - loses its hotspot: no hover glow, no label, no pointer cursor
     - a click on it counts as a click on the room, so clicking it from the whole house still walks into the room
     - is left out of the keyboard list `#things`
     - is never reachable through `activate()`
   - `Room` strips `hotspot` from a disabled thing's meshes, and those meshes use the shared base material, so they
     cost no draw calls of their own.
   - The fire still flickers and crackles; the cat still breathes and sleeps. Only the interaction goes.
   - The record player and the fragrance cabinet are in the apothecary and the lifting set in the studio. They stay on.
2. **Frames that don't glow (`Room.ts`, `main.ts`).**
   - A `Passage_*` mesh no longer sets `uHover` or shows "into the …" when the pointer is over it.
   - A click on the remaining frame (living room ↔ apothecary) goes into the room on its far side. Moving between rooms
     by clicking the next room's floor or walls stays as it is, with its "into the …" label.
3. **Take the studio frame down (`blender/lib/cottage_shell.py`, `blender/lib/cottage_living.py`).**
   - Build only `Passage_Apothecary` in `threshold_frames`. Remove `Passage_Studio`: both posts, the stone plinths, the
     tie beam and the knee braces.
   - Keep the oak threshold strip on the floor at `x = XS`, so the two rooms still read as two.
   - The trailing ivy hung from that tie beam (`plants()`, `hook` at `XS - 0.09`) needs a new home. Hang it from a small
     iron bracket on the back wall's plate above the desk's right end, or drop it if nothing fits. Don't leave it
     floating.
   - `roomAt` and the `Layout` empty are unchanged: the rooms are still split at `XS`.
4. **The study desk (Blender + `content.ts` + `main.ts`).**
   - Rename the thing `laptop` to `desk`:
     - label "the study desk"
     - title "The study desk"
     - focus empties `Focus_desk` / `FocusLook_desk`, framing the whole desk, its chair and the window over it
       (`FOCUS_HALF_WIDTH.desk ≈ 0.95`)
   - In `study()` every part of the desk carries `hotspot: 'desk'`: the desk with its drawers, the laptop and its
     screen, the lamp, books, globe, mug, notebook, pinboard, the shelf by the window and the chair. Split `Desk` so the
     chair is part of it.
   - Hover lights the whole set at once (they share the hotspot's materials), and the hover label follows the pointer.
   - The card is a placeholder in `content.ts`:
     - **Title:** "The study desk"
     - **Body:** "A desk under the window: the laptop, a lamp, a globe and a pinboard full of notes. Something new is
       moving onto this desk soon."
     - A muted line: "The chat now lives in the panel on the left." This line goes in with task 60. Until 60 lands,
       keep the contact links that the laptop card showed.
   - `mountCottageChat` no longer mounts in the desk card. The chat moves to its own column in task 60.
5. **The bookshelf view (`cottage_room.py`).**
   - Pull `focus('books', …)` back and up so the frame takes in:
     - the bookshelf on the left third
     - the cat curled in her bed
     - the reading chair and lamp
     - the fireplace
   - Raise `FOCUS_HALF_WIDTH.books` to match.
   - Check it at 1440×900 with the card open (the picture slides left) and at 390×844 with the bottom sheet up.
6. **Bake.** Preview renders while iterating, then `npm run cottage` (4K, 256 samples). The frame's shadow and its
   bounce leave the floor, the desk and the sofa, so this needs the full bake, not the export-only script.

## Polish

- **The desk's hover** uses the same warm lift and rim as everything else. Check that the chair, seen from behind,
  catches the rim too, so it reads as one object.
- **The "into the studio" label** sits where the frame used to be. With the frame gone, the hover label for walking
  into the studio comes from the studio's floor and wall just as it does in the apothecary.
- **Audits:** run task 51's coplanar and interpenetration audits again on the changed area: the threshold strip, the
  ivy's new bracket and the floor where the plinths stood.

## Out of scope

- The Christmas tree (task 56), even though it stands near where the frame was.
- What the desk will eventually do. It's a placeholder until you decide.

## Done when

- [ ] In the living room, only the desk (desk, chair and everything on it, highlighted together) and the bookshelf
  respond. Fire, chair, window, cat, kitchen and door don't glow or open anything, and the keyboard list matches.
- [ ] No frame highlights. The studio frame is gone, the desk is unobstructed from the whole-house and living-room views,
  and the studio is still its own room (room buttons, clicking into it, Escape).
- [ ] The bookshelf close-up shows the shelf, the cat, the chair and the fire, on desktop and phone.
- [ ] The audits are clean in the changed area. Day and night captures of the whole house, the living room, the desk and
  the bookshelf. Draw calls and triangles recorded. Typecheck, build, and no console errors.

## Decisions

- **2026-12-10:** "All of the interactables in the living room except the laptop and the bookshelf" includes the
  **front door**. Leaving goes through the ← pill and the new menu item (task 52). If you want the door back, it's one
  word in `DISABLED_THINGS`.

## Log
