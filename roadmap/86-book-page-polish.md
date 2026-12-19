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

- [ ] Screenshots at those four desktop sizes, plus a phone, show the page and selector clear of each other: a rated book with a review, a rated one without, an unrated one, and an unlinked one.
- [ ] `scripts/test-cottage-admin.mjs` (emulators) and `scripts/test-goodreads.mjs` still pass.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
