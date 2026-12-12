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

- [x] Signed-out visitors see published Books (title, author, rating, Goodreads link, review/note) and Fragrances (with admin ratings, reviews, and any overridden price/bottle size) without loading Firestore write SDKs.
- [x] Signed in as admin (`admin: true` claim, verified via Firebase Auth/Firestore emulators), Matthew can add/edit/reorder/delete books and update/overwrite any fragrance's MSRP price, bottle size, `/10` rating, rank, and review paragraph inside `/cottage/` (and `/cottage/collection/`), persisting across reloads.
- [x] Non-admin signed-in users never see edit controls and are rejected by Firestore rules on write attempts.
- [x] `npm run typecheck`, `npm run build`, emulator tests, and Playwright checks pass with zero console errors.

## Log

**2026-12-12 — built (Claude).** ![The shelf editor, a saved bottle, and the cabinet's editor on a phone](img/77-admin-editor.jpg)

- **Reading the shelves** (`src/shared/cottageConfig.ts`, new). One masked GET lists `sites/{ns}/config` (`mask.fieldPaths=items,bottles`), so both shelves arrive in one request with no SDK. A doc that doesn't exist yet comes back 200 and absent. Reading the doc directly would be a 404, which every visitor's console logs in red, and in production neither doc exists until the first save. Everything read is cleaned before use:
  - ratings are halves in range (out of 5 for books, out of 10 for bottles), and ranks and years are whole numbers in range;
  - links must be `https:`, Goodreads links must be on goodreads.com, and prices are three-letter currencies with `YYYY-MM-DD` dates;
  - text is length-capped, and the shelf holds at most 80 books.

  If it can't be read, the built-in content shows.
- **Saving.** Saves import `firebase/firestore` only when the admin presses Save. A bottle's save re-reads the saved layer first, so an edit made in another tab isn't overwritten. If that read fails, nothing is saved. A refused write says "Only the admin account can save this."
- **Rules.** Left unchanged and confirmed: `config/{docId}` is `read: true`, `write: isAdmin()`. The emulator test shows a signed-in non-admin's writes to both docs being refused. Nothing needs deploying.
- **Who sees the editors.** `watchCottageAdmin` follows the `admin` claim.
  - The cottage subscribes straight away, since its menu already loads auth.
  - The plain collection page only loads auth if this browser has a Firebase session database (`firebaseLocalStorageDb`), so a visitor who never signed in loads no Firebase at all there. The test checks this request by request.
  - `/cottage/` itself already loads Firestore for the fireside guestbook (task 55). The editors add nothing to that.
- **The bookshelf** (`src/cottage/bookshelf.ts`, new). The card mounts itself and shows the saved shelf: title, author, ★ rating "4.5 / 5", a line about the book, and "on Goodreads ↗". Until a shelf is saved, the placeholders show in development and the empty-shelf line shows in production; once a shelf is saved, the placeholders are gone everywhere. The admin gets **Edit shelf**:
  - **+ Add book**, plus ↑ ↓, Edit and Delete on each book. Delete asks inline ("Remove it?" with Yes, remove / Keep), not in a browser dialog.
  - The form has title, author, rating, Goodreads link and a line about it. Each change saves straight away and updates the card.
  - Focus follows the work: onto the new book's Edit button, along with a book as it moves, and onto the error when a field is wrong. What was typed survives an error.
  - Escape in the form cancels the edit and leaves the card open. The cottage's own Escape now leaves the editor forms alone.
- **Fragrances** (`src/cottage/fragrances.ts`). The sourced JSON stays as it is, and the admin's overrides layer over it in place, so sorting, filters, the price buckets and the cabinet all read the same values.
  - **Edit bottle** sits in "my take" on both `/cottage/` and `/cottage/collection/`. Its form is pre-filled with what the page shows: rating out of 10, rank, review, concentration, year, and the price (amount, currency, size, source, checked), or **Show no price**.
  - Only what differs from the sourced details is stored, so a later correction to the JSON still comes through. **Back to the sourced details** removes a bottle's override.
  - On a phone the cabinet's sheet opens all the way for the form.
  - A bottle with no size drops the "· size" from its price, and one with no checked date drops "Checked".
- **Account and deep links.** `/account/` has a **Cottage shelves** card, admin-only, linking to `/cottage/?open=books`, `/cottage/?open=fragrances` and the collection page. `?open=` opens any enabled card once the room is up (the door excepted).
- **Checks.**
  - `scripts/test-cottage-admin.mjs` passes on the Auth and Firestore emulators: `npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-cottage-admin --only auth,firestore "node scripts/test-cottage-admin.mjs"`. It covers:
    - visitors: no editor, no Firebase SDK on the collection page;
    - the non-admin: no controls, both writes refused;
    - the admin's shelf: add, bad link, reorder, edit, Escape, delete, reload;
    - bottles: bad rating, clearing a price, overriding price, size, year, rank and review, then filters and sort;
    - a signed-out visitor seeing the edits; undo; phone layouts; sign-out removing the tools.

    It allows zero console errors from the site's own origin. The radio's YouTube frame logs its own picture-in-picture refusal, which is deliberate (an earlier task barred it from PiP).
  - `npm run typecheck` and `npm run build` pass, and the live preview's console is clean.
  - First load is unchanged: the island imports none of this. The collection page preloads only its catalog chunk; the Firebase chunks are reached only through dynamic imports.
- **Still open.** There's nothing on either shelf until Matthew signs in and saves his first book and bottle. Until then the production bookshelf says "The shelf's still being sorted…".
