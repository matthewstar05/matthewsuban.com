# 86 · Book page: synopsis open, Goodreads in its label, your rating always, reviews only when written, no overlap

**Size:** S · **Bake:** – · **Depends on:** 55, 77 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "automatically read more on book expansion"
>
> "make it so that the goodreads link instead of being at the bottom is just hyperlinked into the goodreads link"
>
> "and then always show matthew's rating: ... and just grey it out if I haven't rated it yet."
>
> "only add my review under my rating if i wrote it"
>
> "On desktop, the book ui overlapping with the selector"

## Goal

Opening a book shows its whole synopsis right away. The "Goodreads" label in the details is itself the link, and the separate link at the bottom goes. "Matthew's rating" is always there, greyed when you haven't rated the book. Your review shows only when you've written one. On desktop, the book page never covers the shelf's selector.

## Where to start

- `src/cottage/bookshelf.ts`, around lines 120–160, renders the book page:
  - the details list with `<dt>Goodreads</dt>`;
  - the synopsis with its `book-more` "Read more" toggle and `synopsisOpen`;
  - the bottom "on Goodreads ↗" link.
- `src/cottage/main.ts:344` ("an open book's page sits beside the card") and `src/cottage/cottage.css` place the page.
- Task 77's Log and commit `5eb756e`.

## Prompt

1. **Synopsis open.** A book opens with its synopsis fully expanded. The page scrolls on its own if it's long. A "show less" toggle may stay for very long synopses.
2. **Goodreads in its label.** When the book is linked to Goodreads, the "Goodreads" label in the details list becomes the link: `Goodreads ↗`, opening in a new tab with `rel="noopener"`. Remove the separate link at the bottom. Unlinked books just show no Goodreads row.
3. **Matthew's rating, always.** The row "Matthew's rating" is always present. If you've rated the book, it shows your stars. If not, it shows muted stars and "not rated yet".
4. **Review only when written.** Your review appears under your rating only when it's non-empty after trimming. No placeholder text.
5. **No overlap on desktop.** Find why the open page overlaps the shelf's book selector (the covers and arrows). Lay them out so both are fully visible at 1024×768, 1280×720, 1440×900 and 1920×1080. Phones keep today's behaviour (the page over the card).

## Done when

- [x] Screenshots at those four desktop sizes, plus a phone, show the page and selector clear of each other: a rated book with a review, a rated one without, an unrated one, and an unlinked one.
- [x] `scripts/test-cottage-admin.mjs` (emulators) and `scripts/test-goodreads.mjs` still pass.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Codex

- The book page shows the full synopsis as soon as Goodreads replies. Long entries scroll inside the book page. The Goodreads label opens the linked book in a new tab, and books without a link omit that row.
- Matthew’s rating is always visible. Unrated books show gray stars and “not rated yet.” A written review sits immediately below the scores. Empty and whitespace-only reviews leave no heading or paper.
- **Decisions.** Removed the optional synopsis toggle so there is one scroll area and the full text is available every time. The desktop page already sat to the left of the shelf when settled, but slid 26 px toward it across a 14 px gap as it opened. Changed that entrance to a fade so the gap stays 14 px throughout. The phone page still slides over the card.
- **Screenshots.** I inspected all ten before and after comparisons from Chrome. They use sample books and reviews with fixture Goodreads responses.

  | Viewport | Book | Before and after |
  | --- | --- | --- |
  | 1024 × 768 | Rated with a review and a long synopsis | [Day](img/86-1024x768-day.jpg) · [Night](img/86-1024x768-night.jpg) |
  | 1280 × 720 | Rated with a blank review | [Day](img/86-1280x720-day.jpg) · [Night](img/86-1280x720-night.jpg) |
  | 1440 × 900 | Unrated | [Day](img/86-1440x900-day.jpg) · [Night](img/86-1440x900-night.jpg) |
  | 1920 × 1080 | Unlinked with a saved 0 / 5 | [Day](img/86-1920x1080-day.jpg) · [Night](img/86-1920x1080-night.jpg) |
  | 390 × 844 | Phone overlay with a rating and review | [Day](img/86-390x844-day.jpg) · [Night](img/86-390x844-night.jpg) |

- **Verified.** Chrome measured the gap at five points during the entrance in every desktop size. The first frame went from 12 px of overlap to 14 px of clearance. The shelf covers remained clickable on desktop and the phone made the controls behind the page inert. Tab reached the close button, scroll area and named Goodreads link with visible focus. End scrolled to the last synopsis paragraph. Escape closed the page and returned focus to the selected book. The Auth and Firestore emulator suite and `scripts/test-goodreads.mjs` passed, along with `npm run typecheck` and `npm run build`.
- **Performance.** `npm run qa -- --no-build --views overview,simple --label t86-after` and the book-page run recorded zero browser console errors or warnings. The island entry JS was identical to the task 86 baseline, the lazy bookshelf chunk shrank from 5,600 to 5,527 gzip bytes, and the built models and images matched byte for byte.

  | Metric | Approved build `b3e690f` | Before 86 (task 85 QA) | After 86 | Budget |
  | --- | ---: | ---: | ---: | ---: |
  | Worst frame p95 | 6.0 ms | 6.0 ms | 5.9 ms | 7.5 ms |
  | Draw calls | 126 | 126 | 126 | 130 |
  | Triangles | 753,798 | 753,798 | 753,798 | 860,000 |
  | Island JS gzip | 418.8 KB | 424.6 KB | 424.6 KB | 535 KB |
  | Models | 5.98 MB | 5.98 MB | 5.98 MB | |
  | Images | 21.51 MB | 21.51 MB | 21.51 MB | |
  | First-load transfer | 11.21 MB | 9.84 MB | 9.84 MB | 5.8 MB |
  | Ready | 1245 ms | 1056 ms | 1001 ms | 1900 ms |

- **Still open.** Preview review. Site QA exited on the existing first-load warning at 9.84 MB, the same as task 85. See the roadmap parking lot for the opening audio counted inside the intro window.
- **Review.** I read the task diff after the covering checks and skipped a separate review.
