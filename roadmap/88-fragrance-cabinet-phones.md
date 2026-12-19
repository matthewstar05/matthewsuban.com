# 88 · Fragrance cabinet on phones: the bottle panel shows everything

**Size:** S · **Bake:** – · **Depends on:** 64, 73, 76, 77 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "mobile -> this bottle is buggy right now, where a bunch of info isn't showing, etc. debug mobile in the fragrance cabinet. (small UI)"

## Goal

On a phone, a bottle's "This bottle" panel shows everything the desktop shows, readable and tappable, in a layout made for a small screen.

## Where to start

- `src/cottage/fragrances.ts` (the detail panel, "my take", and the admin editor from task 77) and `src/cottage/fragrances.css`.
- `src/cottage/BottlePreview.ts` (the 3D close-up), the narrow-screen framing in `src/cottage/main.ts` (around line 456), the bottom navs `#rooms` and `#things`, and the plain collection page `src/cottage/collection.ts`.

## Prompt

1. **Audit.** Check 360×640, 390×844, 412×915, 430×932 and landscape 844×390, in Playwright's WebKit (close to iOS Safari) and in Chromium with phone emulation. List every field the desktop panel shows:
   - name and house
   - year and concentration
   - size and price (or the reason there's none)
   - the notes pyramid and accords
   - your rating, rank and review
   - links
   - the admin editor

   Mark which are missing, clipped, hidden behind the navs or the home indicator, or unreachable by scrolling.
2. **Find the causes.** Possible ones: `overflow: hidden`, `100vh` where `100dvh` is needed, media queries hiding things, missing safe-area padding, scroll locking, or the sheet's height fighting the 3D preview.
3. **Fix.** Give the panel a phone layout that scrolls inside its sheet. Text is at least 14 px and tap targets at least 44 px. The 3D preview stays usable without covering the details.
4. **A test** that opens several bottles (one with every field, one with no price, one with your review) at each size, and checks that every desktop field's text is visible or reachable by scrolling.

## Done when

- [x] Screenshots at each size show every field.
- [x] The test passes in WebKit and Chromium. `scripts/test-cottage-admin.mjs` still passes.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Codex

- **Audit.** I compared the desktop panel with all five phone sizes in Chromium and WebKit. Selecting a bottle from the collection always dropped the sheet to peek height. That view deliberately removed fields from layout, so scrolling could never reveal them.

  | Desktop field | Phone before this change |
  | --- | --- |
  | Name, house, year and concentration | Present in the peek header, with less room beside the rating dots. |
  | Size and price, or why there is no US price | Hidden until the sheet was expanded. |
  | Top, heart and base notes, including named accords in the sourced notes | Hidden until the sheet was expanded. The desktop data has no separate accord-strength chart. |
  | Rating, rank and written review | Peek retained the rating dots. It hid the rank and review, and hid the entire “my take” section for unrated bottles. |
  | Price and scent sources, checked dates, Fragrantica links | Hidden until the sheet was expanded. |
  | Admin edit button and form | The button was hidden in peek. Expanding the sheet made the editor reachable. |

- **Changed.** Every sheet height scrolls the full panel, with the tabs, resize button and close button above the scroll area. Selection keeps the current height and starts at the new bottle’s name. The sheet uses the dynamic viewport and pads for the bottom and side safe areas. Phone text is at least 14 px, and controls and links have 44 px tap targets. The cabinet view follows the height of the sheet. The cottage’s bottom navigation stays out of its way.
- **Decisions.** Peek leaves more room for tapping bottles. Full height gives the admin form more space. The old `BottlePreview.ts` was no longer connected to the live cabinet, which highlights the selected bottle in place. I kept that interaction and the existing fragrance data.
- **Screenshots.** I inspected the desktop and all five phone sizes, by day and at night. The field sheets stitch screenshots taken while scrolling. The rating, rank and review in the captures are sample data from the local emulator.

  | View | Before and after, day and night | Fields and editor after the change |
  | --- | --- | --- |
  | Desktop 1440×900 | [Chromium](img/88-1440x900-before-after.jpg) | [All fields](img/88-1440x900-fields.jpg) |
  | 360×640 | [WebKit](img/88-360x640-before-after.jpg) | [All fields](img/88-360x640-fields.jpg) |
  | 390×844 | [WebKit](img/88-390x844-before-after.jpg) | [All fields](img/88-390x844-fields.jpg) |
  | 412×915 | [WebKit](img/88-412x915-before-after.jpg) | [All fields](img/88-412x915-fields.jpg) |
  | 430×932 | [WebKit](img/88-430x932-before-after.jpg) | [All fields](img/88-430x932-fields.jpg) |
  | Landscape 844×390 | [WebKit](img/88-844x390-before-after.jpg) | [All fields](img/88-844x390-fields.jpg) |

- **Verified.** `scripts/test-fragrance-phones.mjs` checked each phone size against the desktop in Chromium and WebKit by day and night. It opened Eternity Aqua for Men for the pyramid, citrus accord, size and price, L’Eau Pure for the no-price explanation, and Touch for Men with an emulator-seeded rating, rank and review. It checked scrolling at peek height, 14 px text, 44 px targets, the labeled rating and form, visible keyboard focus, and Escape returning focus through the editor and cabinet. Typecheck, build and the cottage admin emulator test passed. The browser checks recorded zero site console errors or warnings.
- **Cabinet.** A tap on an exposed 3D bottle selected it in both the 360×640 and 844×390 Chromium views. Cabinet frame p95 was 3.6 ms before and 3.7 ms after at the low graphics tier in the same runs.
- **Site performance.** I compared the approved build at `b3e690f` with the task 88 build using the site QA harness. The island entry chunk had the same SHA-256 before and after this task. The cottage and lazy fragrance JavaScript grew by about 0.1 KB gzip combined. The existing first-load transfer overage includes island audio downloaded during the intro, as recorded in the roadmap parking lot.

  | Metric | Approved build | Task 88 | Budget |
  | --- | ---: | ---: | ---: |
  | Worst frame p95 | 6.0 ms | 5.9 ms | 7.5 ms |
  | Draw calls | 126 | 126 | 130 |
  | Triangles | 753,798 | 753,798 | 860,000 |
  | Site JavaScript, gzip | 418.2 KB | 424.6 KB | 535 KB |
  | Models | 5.98 MB | 5.98 MB | |
  | Images | 21.51 MB | 21.51 MB | |
  | First-load transfer | 12.61 MB | 8.33 MB | 5.8 MB |
  | Ready | 990 ms | 969 ms | 1,900 ms |
  | Console problems | 0 | 0 | 0 |

- **Still open.** Preview review. The existing first-load transfer warning remains on the island.
- **Review.** I read the task diff after the covering checks and skipped a separate review.
