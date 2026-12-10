# 54 · The lifting log: facing into the house, the journal first, "Flagged by Hevy" off

**Size:** S · **Bake:** no (camera empties re-exported from the baked blend) · **Depends on:** 47, 51 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Change the default angle of the lifting log to make it so it's facing inwards towards the cottage,
> since right now I can see the missing wall on the left side with the current camera angle when I click on the
> lifting log." · "Also get rid of "the lifting corner" title and description, and move up the training journal to be
> top of the page. Change "Workouts, records and the work behind them." to "my personal lifting diary! updates with
> every workout I do in real time!"" · "Can you disable the "Flagged by Hevy" PR section? Let me maybe enable it
> another time but I want it left out for now"

## Goal

Clicking the lifting setup frames it from the studio's open end, looking back into the house, so the background is
the cottage's interior rather than the open end of the wing. The card opens straight onto the training journal with
your new line under it. The "Flagged by Hevy" list is switched off by a single flag you can turn back on.

## Prompt

1. **The camera (`blender/lib/cottage_room.py`).**
   - Today `focus('lifting', …, Vector((-1.55, 2.75, 0.9)))` stands on the living-room side looking toward +x, out of
     the studio's open end. Mirror it to the open end: about `(+1.6, 2.7, 0.9)`. Then tune it against preview renders
     (`PREVIEW_ONLY=lifting npm run cottage -- --stage preview`):
     - Behind the rack, bench and platform are the studio's back wall, the timber and, past them, the living room.
     - No sky, and no edge of the floor slab.
     - The whole set fits inside `FOCUS_HALF_WIDTH.lifting` on a phone.
     - The set stays clear of the card's slide (the picture shifts left of a side card on desktop).
2. **Export without a re-bake (`blender/cottage_export_only.py`, new).**
   - Open the saved `blender/cottage.blend`. It's the last full bake, with its UVs, so the light maps still fit.
   - Recreate the `Focus_*` / `FocusLook_*` / `View_*` / `Look_*` empties that the script is told to (`-- --empties
     Focus_lifting,FocusLook_lifting`). Read their positions from the same formulas `cottage_room.py` uses: import
     them, don't copy the numbers.
   - Export with `build_cottage.export()` and run the same meshopt step.
   - Check that the new `room.glb` differs from the old one only in those empties: compare each node's name, mesh
     hash and transform.
   - Add the script to `package.json` as `npm run cottage:export -- --empties …`. Task 55 reuses it for the bookshelf
     view.
3. **The card (`src/cottage/liftingCard.ts`, `src/cottage/main.ts`, `src/cottage/content.ts`).**
   - Remove the card title "The lifting corner": the lifting card gets no `<h2>`, so the journal's own heading leads.
     Keep an accessible name: `aria-label="Matthew's lifting journal"` on the card region.
   - Remove the description paragraph (`words.lifting.note`, passed as `note` to `mountLiftingCard`).
   - The "Training journal" intro (eyebrow, "Matthew on Hevy", the visit button) becomes the first thing in the card,
     with the close chip (task 53) beside it and not on top of it.
   - Change the line "Workouts, records and the work behind them." to "my personal lifting diary! updates with every
     workout I do in real time!" Move it into content.
   - Leave `things.lifting.title` in `content.ts` for the secrets list and the keyboard button, but don't show it as
     the card title.
4. **Flagged by Hevy, off (`src/content.ts` or `src/cottage/content.ts`).**
   - `lifting.showHevyFlaggedPrs: false`. `renderRecords` skips that section when it's false.
   - Keep the code and the data path (`w.prs`). Turning it back on is one word.
   - The simple page's lifting log follows the same flag.

## Polish

- The fly into the new angle comes from the room view without passing through the rack: check the in-between frames
  of the 1.4 s flight at desktop and phone sizes.
- Phone: the bottom sheet's top edge no longer starts with a title row, so the journal intro gets the room.

## Out of scope

- Changing the journal's tabs, feed or records beyond removing the flagged list.

## Done when

- [ ] Before/after renders and in-browser captures of the lifting close-up, desktop and phone, day and night: no open
  wall end or sky behind the set.
- [ ] The card opens on "Training journal / Matthew on Hevy / my personal lifting diary! …". No "The lifting corner"
  title or description. No "Flagged by Hevy" section; setting the flag to `true` brings it back (checked once and
  reverted).
- [ ] `room.glb` differs only in the lifting empties. Typecheck, build, and no console errors.

## Log
