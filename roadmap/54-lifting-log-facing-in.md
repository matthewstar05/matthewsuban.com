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

- [x] Before/after renders and in-browser captures of the lifting close-up, desktop and phone, day and night: no open
  wall end or sky behind the set.
- [x] The card opens on "Training journal / Matthew on Hevy / my personal lifting diary! …". No "The lifting corner"
  title or description. No "Flagged by Hevy" section; setting the flag to `true` brings it back (checked once and
  reverted).
- [x] `room.glb` differs only in the lifting empties. Typecheck, build, and no console errors.

## Log

### What shipped (2026-12-10, Claude)

- **The camera turns round.** The lifting close-up used to stand inside the house and look out through the studio's
  open end, so the missing wall and the night sky filled the left of the frame. It now stands at the open end and looks
  back in:
  - behind the rack: the panelled back wall, the chalkboard and the cork board
  - to the right: the living room through the posts
  - no sky and no edge of the floor slab, day or night, desktop or phone (the phone backs off as before and still
    shows only the room)
  - Offset from the look point: Blender `(2.0, 3.3, 1.08)` plus 0.04 up, was `(-1.55, 2.75, 0.9)`. The look point is
    unchanged.
- **Moving a camera without a re-bake.**
  - Every close-up's offset now lives in one table, `FOCUS_BACK`, in `blender/lib/cottage_room.py`, with a
    `focus_pos()` helper. The full build reads it.
  - `npm run cottage:export -- --empties Focus_lifting` (`blender/cottage_export_only.py`) does the rest:
    1. Opens the baked `cottage.blend` and moves the named empties to where that table now puts them.
    2. Re-exports with `build_cottage.export()`. `build_cottage.py` is importable now; it only builds when run as a
       script.
    3. Compares every node of the new raw export against the last one: name, transform, extras, and a hash of each
       mesh's vertex data. If anything other than the named empties moved, it refuses and restores the old raw file.
    4. Runs the same meshopt step as the full build.
  - This run reported 130 nodes compared, only `Focus_lifting` changed. Comparing the shipped `room.glb` against the
    old one also found one node changed and the binary chunk byte-identical. The light maps are untouched.
- **The card opens straight onto the journal.**
  - "The lifting corner" title and its description are gone. The card starts at "Training journal / Matthew on Hevy /
    my personal lifting diary! updates with every workout I do in real time!"
  - The card keeps an accessible name, "Matthew's lifting journal", via `aria-label` while the title is hidden. Every
    other card (and the secrets card, even when opened straight from the journal) gets its title and
    `aria-labelledby` back.
  - The words live in `src/content.ts` as `liftingJournal`, shared by the cottage card and the simple page's lifting
    log, which shows the same intro.
- **"Flagged by Hevy" is off.**
  - `liftingJournal.showHevyFlaggedPrs: false` hides that list under the big three, in the cottage and on the simple
    page.
  - Setting it to `true` brings the list back. Checked once in the browser ("Flagged by Hevy" reappeared above
    "Heaviest set per exercise") and reverted.

### Checked

- Captures in `qa/54/`:
  - before: `before-desktop`
  - camera tries: `try-a`, `try-b`, `try-b-phone`
  - after: `after-desktop` (night), `after-desktop-day`, `after-phone`
  - simple page: `simple-log`
- Typecheck and build pass.
- `npm run qa -- --label task54 --no-build --views overview,about,simple`: every budget green.

  | Measure | Result |
  |---|---|
  | Overview frame time | p95 5.8 ms |
  | Draw calls | 125 |
  | JS | 393.5 KB gzipped |
  | First load | 5.56 MB |
  | Ready | 968 ms |
  | Console problems | 0 |

- No console errors in the cottage.

### Notes

- `npm run cottage -- --stage preview` still saves an unbaked `cottage.blend` over the baked one. Run the export-only
  step before a preview, or re-bake after one.
