# 77 · In-site admin editor for Books and Fragrances

**Size:** L · **Bake:** – · **Depends on:** 35, 55, 64, 76 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "admin system to update books (book title, rating, goodreads link, etc.) and fragrances (fragrance price, bottle size, rating/10, review paragraph, etc. also allowing me to overwrite any price and bottle size information) as an interface within the website i can interact with when signed into my account"

## Goal

Build an admin-gated, in-site editing system backed by Firestore (`sites/{ns}/config/books` and `sites/{ns}/config/fragrances`, already readable publicly and writable only by `isAdmin()` in `firebase/firestore.rules`) so when Matthew is signed into his account he can manage his Bookshelf and Fragrance entries directly inside the website — including overwriting any bottle's price and bottle size, setting `/10` ratings and review paragraphs, and managing book titles, ratings, Goodreads links, and notes.

## Prompt

1. **Shared zero-SDK-on-read config sync (`src/shared/cottageConfig.ts`, new; mirroring `src/shared/hevyPrs.ts`).**
   - Fetch `sites/{ns}/config/books` and `sites/{ns}/config/fragrances` over Firestore REST (`cache: 'no-store'`) so signed-out visitors pay zero Firestore SDK bytes on `/cottage/` and `/cottage/collection/`, gracefully falling back to static defaults when unconfigured or offline.
   - Save updates using dynamically imported `firebase/firestore` `setDoc(...)`, gated behind `admin` custom claim (`watchForumAccess` / `subscribeAuth`).
   - Confirm `firebase/firestore.rules` (`match /config/{docId}`) already enforces `allow read: if true; allow write: if isAdmin();` without weakening security or requiring manual data loss.
2. **Bookshelf schema, display & admin UI (`src/cottage/content.ts`, `src/cottage/main.ts`, `src/cottage/cottage.css`).**
   - Extend `Book` to `{ id?: string; title: string; author: string; rating?: number; goodreadsUrl?: string; note?: string; placeholder?: boolean }`.
   - Render book rating (e.g. `4.5 / 5` or stars/dots) and validated `https://` Goodreads link (`on Goodreads ↗`) cleanly in `case 'books'` in `/cottage/` (and hide dev placeholder books in production whenever live books exist or in prod builds).
   - When signed in as admin, display inline bookshelf management inside the bookshelf card (`+ Add book`, `Edit`, reorder up/down, delete, fields for title, author, rating, Goodreads URL, review/note, `Save` / `Cancel`) that persists to `sites/{ns}/config/books` and updates the card immediately.
3. **Fragrance overrides & in-panel admin editor (`src/cottage/fragrances.ts`, `src/cottage/fragrances.css`, `src/cottage/main.ts`, `src/cottage/collection.ts`).**
   - Merge per-bottle Firestore overrides (`rating` `0–10` with `0.5` step, `rank`, `notes` review paragraph, plus explicit overrides for `msrp.amount`, `msrp.size`, `msrp.currency`, `msrp.sourceUrl`, `msrp.checked`, `clearPrice`, `concentration`, `year`) over `fragranceDetails.json` across both `/cottage/` (cabinet) and `/cottage/collection/`.
   - When signed in as admin, render an `"Edit bottle"` toggle/form directly inside the `"This bottle"` detail panel (`fragrances.ts`) pre-filled with the bottle's effective values so Matthew can **overwrite any MSRP price or bottle size** (or clear it), set his rating out of 10, rank, and review paragraph, and immediately see the updated dots, price, sort order, and filters reflect the saved change.
   - Add a small admin quick-links note/card on `/account/` (`src/account/main.ts`) pointing to `/cottage/`'s Bookshelf and Fragrance editors (and verifying admin session state).

## Out of scope

- Uploading custom book cover textures or 3D bottle shapes from the browser.
- Public visitor editing (strictly admin-only writes).

## Done when

- [ ] Signed-out visitors see published Books (title, author, rating, Goodreads link, review/note) and Fragrances (with admin ratings, reviews, and any overridden price/bottle size) without loading Firestore write SDKs.
- [ ] Signed in as admin (`admin: true` claim, verified via Firebase Auth/Firestore emulators), Matthew can add/edit/reorder/delete books and update/overwrite any fragrance's MSRP price, bottle size, `/10` rating, rank, and review paragraph inside `/cottage/` (and `/cottage/collection/`), persisting across reloads.
- [ ] Non-admin signed-in users never see edit controls and are rejected by Firestore rules on write attempts.
- [ ] `npm run typecheck`, `npm run build`, emulator tests, and Playwright checks pass with zero console errors.

## Log
