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

- [x] In the living room, only the desk (desk, chair and everything on it, highlighted together) and the bookshelf
  respond. Fire, chair, window, cat, kitchen and door don't glow or open anything, and the keyboard list matches.
- [x] No frame highlights. The studio frame is gone, the desk is unobstructed from the whole-house and living-room views,
  and the studio is still its own room (room buttons, clicking into it, Escape).
- [x] The bookshelf close-up shows the shelf, the cat, the chair and the fire, on desktop and phone.
- [x] The audits are clean in the changed area. Day and night captures of the whole house, the living room, the desk and
  the bookshelf. Draw calls and triangles recorded. Typecheck, build, and no console errors.

## Decisions

- **2026-12-10:** "All of the interactables in the living room except the laptop and the bookshelf" includes the
  **front door**. Leaving goes through the ← pill and the new menu item (task 52). If you want the door back, it's one
  word in `DISABLED_THINGS`.

## Log


### What shipped (2026-12-10, Claude)

- **Only the desk and the bookshelf answer in the living room.**
  - `DISABLED_THINGS` in `src/cottage/content.ts` lists the fire, reading chair, window seat, cat, kitchen and front door.
  - A switched-off thing stays in the room: the fire still burns and crackles, the cat still sleeps and the kettle still
    sits on the stove. It just doesn't light up, show a label or a pointer, or open a card, and it isn't in the
    keyboard list.
  - A click on one counts as a click on the room it stands in: from the whole house it walks you into the living room.
  - `activate()` refuses a switched-off thing, so nothing else can open it either.
  - To bring one back, delete its name from the list. Its words, close-up and card are all still in place.
  - In `Room.ts` a switched-off hotspot is stripped from the mesh and keeps the shared material. A hotspot the page has
    no words for is ignored the same way, so an older `room.glb` can't break the page.
- **The frames don't glow.**
  - The apothecary's frame (the only one left) no longer lights up, labels itself or turns the pointer into a hand.
    The room's floor and walls still say "into the apothecary".
  - A click on the frame still walks you through to the room beyond. Checked from the living room: it landed in the
    apothecary.
  - The frames no longer get their own hover material.
- **The studio frame is down** (`threshold_frames`): both posts, the plinths, the tie beam and the braces.
  - The oak strip in the floor at `x = 6.9` still marks where the studio starts, and the studio is still its own room:
    room buttons, clicking into it, Escape.
  - From the whole house and the living room the desk is now in clear view.
- **The ivy has a new home.**
  - It hung from the studio frame's tie beam. It now hangs on three ropes from a small wrought-iron bracket on wall L's
    timber post at `x = 6.38`, between the pinboard and the fig.
  - The bracket: a back plate with two nails, an arm reaching 0.36 m into the room at 2.17 m, a strut, a scroll and a
    finial.
  - The strands are a little shorter than before so they clear the fig below.
- **The study desk** (was "the laptop", id `desk`).
  - In `study()` the whole set carries the one hotspot: desk, drawers, chair, laptop and screen, lamp and its glow,
    books, globe, mug, notebook, pinboard and the shelf by the window. Hover lights all of it at once, labelled "the
    study desk", from the whole house and the living room.
  - Its close-up frames the whole desk, its chair and the window over it: look point Blender `(5.5, 0.45, 1.12)`,
    camera standing `(-0.45, 3.3, 0.68)` back plus 0.25 up, `FOCUS_HALF_WIDTH.desk = 0.95`.
  - The card is a placeholder: "A desk under the window: the laptop, a lamp, a globe and a pinboard full of notes.
    Something new is moving onto this desk soon." Then "Until then, say hello here:" with the contact links as soft
    chips.
  - The guestbook chat no longer mounts here. `chat.ts` stays for task 60.
- **The bookshelf view pulls back.**
  - It looks into the corner between the shelf, the reading chair, the cat's bed and the fire: look point
    `(1.5, 0.9, 0.72)`, camera `(3.2, 3.85, 1.48)` back plus 0.25 up, across the rug.
  - The shelf fills the left third, then the reading chair and its lamp, the fire in the middle and the cat curled in
    front.
  - `FOCUS_HALF_WIDTH.books` went from 0.6 to 1.5, so a phone keeps all four above the sheet.
- **Tools.**
  - `npm run cottage:audit -- --box x0,y0,z0,x1,y1,z1 …` (`blender/cottage_audit.py`) brings back task 51's two checks,
    which were never saved:
    - same-facing faces under 2.5 mm apart
    - triangles of two objects crossing
  - It builds the room fresh, takes only faces inside the boxes, and prints the hits by object pair.
  - `npm run cottage` now ends in `--`, so `npm run cottage -- --stage preview` really renders previews. Before, the
    flag went to Blender, the script never saw it, and it ran the full bake (which is how this task's bake started).
  - The `window.cottage` debug hook has `hoverAt(x, y)`, which works out what the pointer would light and say
    immediately rather than on the next frame.

### Checked

- **Audit** (desk and ivy box `4.4,0,0 → 6.9,1.6,2.6`, threshold box `6.4,0,-0.05 → 7.4,4.6,0.35`), compared with the
  same boxes on the old build:
  - The 190 hits on the old frame are gone (113 against the timber, 64 against the floor, 13 against the shell).
  - The only new hit was the bracket's back plate flush on the post face. It now stands 0.5 mm off the post, and the
    run is back to baseline.
  - What remains was there before and stays hidden: undersides on the floor, bulbs on their cord, lamp glows inside
    their shades.
- **Bake:** full, 4096², 256 samples, about 16 minutes. Sizes, with task 51's in brackets:

  | File | Size |
  |---|---|
  | `room.glb` | 1.88 MB (1.89) |
  | Day light map (full / 2K / 1K) | 2.61 / 1.22 / 0.48 MB |
  | Night light map (full / 2K / 1K) | 2.20 / 1.03 / 0.41 MB |
  | Fire light map (full / 1K) | 0.36 / 0.16 MB |

- **Draw calls and triangles** (desktop, whole frame):
  - whole house: 95 calls (96 in task 51), 115k triangles
  - living room: 65 calls, 95k triangles
- **Hover:** with `hoverAt`, from the living room:
  - fire, cat bed, reading chair, window seat, door, kettle, kitchen: nothing
  - bookshelf: "the bookshelf"
  - chair, globe and shelf books of the desk: "the study desk"
  - apothecary frame from the whole house: nothing
  - the switched-off fire from the whole house: "into the living room"
- **Keyboard list:** books, desk, lifting, records, fragrances.
- **Captures** in `qa/55/`:
  - camera tries: `books-try-a`, `books-try-b`, `desk-try-a`
  - whole house: `whole-night`, `whole-day`
  - living room: `living-desk-hover-night`
  - desk: `desk-night`, `desk-day`, `desk-phone`
  - bookshelf: `books-night`, `books-phone`
- Typecheck and build pass. No console errors or warnings.
- **`npm run qa`** (island; unchanged by this task):
  - Every budget is green: p95 6.1 ms, 125 calls, 393.5 KB of JS.
  - A first run went over on p95 (8.6 ms) while the cottage was still rendering in another tab. It's green with that
    tab idle.
  - First load read 5.56 MB, then 5.66 MB, between the two runs.

### After review (2026-12-10)

- **The front door answers again.** You asked for it back: it's out of `DISABLED_THINGS`.
  - It lights up and says "back outside" from the living room and the whole house.
  - It's back in the keyboard list.
  - A click walks you out to the island's about page, as before.
  - The fire, reading chair, window seat, cat and kitchen stay switched off.
  - Checked with `hoverAt` and `activate('door')`. Screenshot: `qa/55/door-hover-night`. Typecheck passes.

