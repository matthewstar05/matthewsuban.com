# 87 · Bookshelf: genre tags, and every book loaded before you open it

**Size:** M · **Bake:** – · **Depends on:** 77, 86 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "buffer bookshelf so the covers load instantly if I've been sitting in the cottage for awhile? Eg. can we have the bookshelf load the images of the books and goodreads listings, etc. while the shelf isn't open so when I do, every book is already loaded?"
>
> "add genre tags to the books at the top"

## Goal

While you sit in the cottage, the shelf quietly fetches every book's Goodreads details and cover, so opening it later is instant. Each book page shows its genres as small tags at the top.

## Where to start

- `src/cottage/bookshelf.ts:24-40`: the `details` map and `askGoodreads(id)`, which calls `/api/goodreads?id=`.
- `api/goodreads.ts` and `server/goodreads.ts` (what's parsed from the Goodreads page, and whether genres are already in the data it fetches), `src/shared/goodreads.ts` (`GoodreadsBook`, `coverUrl`), `scripts/test-goodreads.mjs`.
- Book data and the admin editor: `src/shared/cottageConfig.ts` (task 77).

## Prompt

1. **Preload.**
   - Once the cottage has settled (the room shown, then about 5–10 s, using `requestIdleCallback`), fetch Goodreads details for every book on the shelf in small batches (2–3 at a time), then preload each cover at the size it's shown and decode it (`img.decode()`).
   - Skip or slow down on `saveData` or slow connections.
   - Cache the details in `localStorage` for about 24 hours, so a revisit is instant.
   - On the server, add CDN caching to `/api/goodreads` (`s-maxage` plus `stale-while-revalidate`) if it isn't there.
   - If the shelf opens before preloading has finished, fetch the open book first.
2. **Genres.**
   - Extend the server parser to return a book's top 3–5 Goodreads genres, leaving out entries that aren't genres ("Audiobook", "Owned"…).
   - Show them as small tags at the top of the book page.
   - Add an optional admin override, `genres`, to the book editor and to `cleanBook` in `cottageConfig.ts`.
3. **Tests.** Extend `scripts/test-goodreads.mjs` with a saved page fixture for genre parsing (no live network in tests). Add a browser check: after the idle preload, opening the shelf makes no new cover or detail requests.

## Done when

- [x] A network log shows zero cover or detail requests when the shelf opens after a minute in the cottage.
- [x] Genre tags show on linked books. The admin's override wins.
- [x] The tests pass, and so does `scripts/test-cottage-admin.mjs`. `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Codex

- **Changed.** The cottage waits 6.5 seconds after the room appears, then uses idle time to fetch Goodreads details and decode covers for Reading, Planned and Read. The book page puts genre tags under the title and cover. Edit shelf accepts a comma-separated override. Clearing the field restores the Goodreads tags.
- **Decisions.** The shelf and book page share a cover sized for the larger view, 104 CSS px wide and capped at 2× density. Two jobs run at a time, with a third slot available when someone opens a queued book. Data Saver and 3G or slower keep loading on demand. Successful details expire from browser storage after 24 hours. The API already caches successful responses at the CDN for a day with stale-while-revalidate. The parser keeps the first five distinct genres, skipping format and reading-status shelves.
- **Screenshots.** I inspected before and after pairs for the shelf, book page and editor on desktop and phone. The captures use sample books and covers.

  | View | Desktop | Phone |
  | --- | --- | --- |
  | Shelf | [Day](img/87-shelf-1440x900-day.jpg) · [Night](img/87-shelf-1440x900-night.jpg) | [Day](img/87-shelf-390x844-day.jpg) · [Night](img/87-shelf-390x844-night.jpg) |
  | Book | [Day](img/87-book-1440x900-day.jpg) · [Night](img/87-book-1440x900-night.jpg) | [Day](img/87-book-390x844-day.jpg) · [Night](img/87-book-390x844-night.jpg) |
  | Editor | [Day](img/87-editor-1280x900-day.jpg) · [Night](img/87-editor-1280x900-night.jpg) | [Day](img/87-editor-390x844-day.jpg) · [Night](img/87-editor-390x844-night.jpg) |

- **Verified.** Typecheck, build, `scripts/test-goodreads.mjs` and the Auth and Firestore emulator suite passed. The emulator verified saving, reloading and clearing the override. Tab reached the labeled field and the back button with visible focus. Chrome exposed the genres as a named list, and Escape returned focus to the selected book.
- **Network log.** The desktop shelf opened at 60.002 seconds with four detail responses and four decoded covers already in memory, and made zero further cover or detail requests. Chrome also recorded zero after-opening requests in the desktop night and both phone runs. This includes switching among all three tabs and opening books. The same fixture recorded eight requests after opening on the before build. `scripts/test-bookshelf-preload.mjs` writes the trace to `qa/87-after/network.json` and also checks cache reuse, expiry, queue priority, Data Saver and 3G.
- **Performance.** `npm run qa -- --no-build --views overview,simple --label t87-after` recorded zero console problems. The island entry chunk had the same filename and content as task 86. The cottage room and lazy bookshelf chunks grew by about 0.15 KB and 0.93 KB gzip, respectively.

  | Metric | Approved build, from task 86’s comparison | Before 87 | After 87 | Budget |
  | --- | ---: | ---: | ---: | ---: |
  | Worst frame p95 | 6.0 ms | 5.9 ms | 6.1 ms | 7.5 ms |
  | Draw calls | 126 | 126 | 126 | 130 |
  | Triangles | 753,798 | 753,798 | 753,798 | 860,000 |
  | Island JS gzip | 418.8 KB | 424.6 KB | 424.6 KB | 535 KB |
  | Models | 5.98 MB | 5.98 MB | 5.98 MB | |
  | Images | 21.51 MB | 21.51 MB | 21.51 MB | |
  | First-load transfer | 11.21 MB | 9.84 MB | 8.67 MB | 5.8 MB |
  | Ready | 1,245 ms | 1,001 ms | 1,341 ms | 1,900 ms |

- **Still open.** Preview review. The site QA command exited on the existing first-load transfer warning, which includes island audio downloaded during the intro. See the roadmap parking lot.
- **Review.** I read the task diff after the covering checks and skipped a separate review.
