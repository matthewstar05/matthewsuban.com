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

- [ ] A network log shows zero cover or detail requests when the shelf opens after a minute in the cottage.
- [ ] Genre tags show on linked books. The admin's override wins.
- [ ] The tests pass, and so does `scripts/test-cottage-admin.mjs`. `npm run typecheck` and `npm run build` pass. No console errors.

## Log
