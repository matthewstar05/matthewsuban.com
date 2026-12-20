# 111 · A prettier account overview around your picture

**Size:** M · **Bake:** – · **Depends on:** 50, 104, 107, 109, 110 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "more aesthetic island-account overview with pfp; make it so that when I click my profile picture (when I'm signed in), I see a more aesthetic UI that has my PFP focused into it, and then when this is expanded, replace where my old pfp used to be with a down arrow in that bubble). Just make this UI more aesthetic and synced with all of the previous features I talked about."

## Goal

Clicking your picture opens a lovely account card with your picture as its centrepiece. While it's open, the bubble you clicked shows a ▾. The card pulls together everything from the recent tasks: currencies, fishing, chess, secrets, leaderboards, settings.

## Where to start

- `src/shared/islandProfile.ts` and `islandProfile.css`: the bubble and today's card (totals, sign in and out, forum, privacy and account).
- The cottage's `#cottage-account-root`.

## Prompt

1. **The signed-in card.**
   - Your picture is the hero: a large circle with a soft glowing ring, your name beneath, "here since <month year>".
   - A row of stats: starlights, pearls, fish species (x / N), chess wins, secrets found.
   - Shortcuts:
     - leaderboards (107)
     - the tackle shack (102)
     - settings and account (109)
     - "change picture" (110)
     - the forum
     - sign out
2. **Motion.**
   - On open, your picture flies from the bubble into the card (a shared-element FLIP), and the bubble turns into a ▾ chevron.
   - On close, both reverse.
   - Esc or a click outside closes it. Under reduced motion it fades.
3. **Signed out.** The bubble opens a sign-in card saying what signing in gives you: keeping progress, the leaderboards, the chat.
4. **Fit.** The island and the cottage share it. On phones it's a sheet from the top right. Day, sunrise, sunset and night.

## Done when

- [x] Screenshots, signed in and out, of both pages (desktop and phone, day and night), and a frame strip of the open and close.
- [x] Keyboard: Enter opens, Tab moves through the shortcuts, Esc closes and returns focus.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Antigravity (Gemini Helium)

Redesigned the top-right account popover shared by the island and the cottage into a keepsake card anchored around your profile picture, with a shared-element FLIP open/close animation and a chevron toggle inside the bubble.

#### What changed

- **Signed-in overview card (`src/shared/islandProfile.ts`, `src/shared/islandProfile.css`, `src/content.ts`):**
  - Hero header with a 96 px circular portrait inside a double glowing gradient ring and soft breathing ambient halo, display name beneath, `"here since <month year>"` (earliest valid date from `profile.createdAt` and Firebase `user.metadata.creationTime`), and a subtle sync indicator (announced once for screen readers via a single `role="status"` node; offline/error banners expand inline when needed).
  - Single row of five stat tiles reusing the shared currency icons and compact formatting (`currencyCounter.ts`) plus `FISH_IDS.length` (`114`, already bundled through `economy.ts` / `save.ts`): **starlights**, **pearls**, **species** (`x / 114`), **chess wins**, and **secrets** (`x / 5`), each with full exact accessible labels/titles.
  - 2×3 shortcut grid (`min-height: 44px` tap targets): **leaderboards** (opens task 107's dialog), **tackle shack** (flies to `#/fishing?shack=1` and opens task 102's shack on the island, or leaves the cottage via its dark veil to `/?from=cottage#/fishing?shack=1`), **settings & account** (opens task 109's overlay on Account), **change picture** (opens task 109's overlay on Account and scrolls/focuses `#profile-upload-btn`), **forum** (respects task 52's WIP tag and gate), and **sign out**.
  - Added graceful broken-`<img>` fallback swapping to the initial letter or guest silhouette instead of a broken image icon.
- **Motion & bubble chevron (`src/shared/islandProfile.ts`, `src/shared/islandProfile.css`):**
  - Replaced `root.innerHTML` redraws with a persistent button + panel shell so bubble transitions and Web Animations run cleanly without tearing down nodes during auth/save updates.
  - Clicking or pressing `Enter` on the bubble crossfades/rotates its avatar into a downward chevron (`▾`), spawns a GPU-composited `.ip-flip-ghost` circle that flies from the bubble into the glowing hero ring (while card sections stagger gently in), and hides `.ip-hero-media` until landing so there is never a double image.
  - Closing via the bubble, `Escape`, or a click outside reverses both: the portrait flies back into the bubble while the chevron folds away and focus returns to the bubble. Rapid toggles cancel prior animations cleanly.
  - Under `prefers-reduced-motion: reduce` or `body.reduce-motion`, the FLIP ghost and halo pulse are skipped and the card fades cleanly. Low-tier devices also skip the idle halo pulse.
- **Signed-out card:**
  - Welcoming guest passport featuring a glowing silhouette emblem, short heading, the three benefits (**keep your progress**, **join the leaderboards**, **fireside chat**), an optional strip of local guest progress when non-zero, a prominent **sign in with Google** button, status text (preserving unconfigured-Firebase messaging), and secondary links (**leaderboards**, **settings & account**, **forum**).
- **Theme, phone & page wiring (`src/main.ts`, `src/cottage/main.ts`, `src/cottage/siteMenu.ts`, `src/cottage/cottage.css`, `src/shared/accountSettings.ts`):**
  - Island follows day cream, sunrise apricot wash, sunset blush-rose wash, and deep moonlit blue glass under `body.night`. Cottage keeps warm lamplight cream paper day and night.
  - Phones (`<= 520px`) open as a top-right sheet (`min(366px, calc(100vw - 24px))`), verified to fit down to `320×720` with zero horizontal overflow. Narrow `<= 348px` wraps the 5 stats into 3 columns and shortcuts into 1 column cleanly.
  - Added optional `focus?: 'avatar'` to `openAccountSettingsOverlay` / `setSection` so **change picture** focuses `#profile-upload-btn` once the profile card is visible (yielding immediately if the user changes tabs).
  - Made `#/fishing?shack=1` open the tackle shack directly after entering fishing (or immediately when already on `#/fishing`), clearing the `?shack=1` query via `replaceState`.
  - Removed the two legacy `.cottage-account` overrides in `src/cottage/cottage.css` that fought the shared styles and narrow-phone sheet width.

#### Decisions

- **Kept `aria-label="Account for <name>"` on the open bubble** (with `aria-expanded="true"` and `title="Close account overview"`) so screen readers announce the toggle state and existing selectors remain intact.
- **Used `FISH_IDS.length` (`114`) from `src/fishing/saveCatalogue.ts`** rather than importing the full `catalogue.ts`, adding 0 bytes for the species total since `economy.ts` already imports it.
- **Kept `[data-profile-account]` opening the `account` tab** on both signed-in and signed-out cards so `scripts/test-settings-overlay.mjs` and existing parity stay unbroken, while **change picture** jumps straight to `#profile-upload-btn`.
- **Moved `island-profile` copy into `src/content.ts` (`islandProfileWords`)** matching the site's warm lowercase voice.
- **Reused `currencyCounter.ts` SVG icons and `formatCompactCurrency`** (already in the island's static entry bundle) so visuals stay identical with minimal bundle cost.
- **Added `aria-hidden="true"` to the visual `.ip-sync-chip`** so screen readers announce sync status once via the `role="status"` element rather than reading `"synced synced"`.

#### Screenshots

| Surface | Sheet |
|---|---|
| Shared-element FLIP open & close frame strip | [111-flip-strip.jpg](img/111-flip-strip.jpg) |
| Island signed-in desktop (day, sunrise tint, sunset tint, night) | [111-island-desktop.jpg](img/111-island-desktop.jpg) |
| Island signed-out desktop (day & night) | [111-island-guest.jpg](img/111-island-guest.jpg) |
| Island phone 390×844 (signed-in & guest, day & night) | [111-island-phone.jpg](img/111-island-phone.jpg) |
| Cottage desktop (signed-in & guest, day & night) | [111-cottage-desktop.jpg](img/111-cottage-desktop.jpg) |
| Cottage phone 390×844 (signed-in & guest, day & night) | [111-cottage-phone.jpg](img/111-cottage-phone.jpg) |

*(Note: in `111-island-desktop.jpg`, the sunrise/sunset/night tiles show the card's instant theme palette shift over the island while the 3D sky was still mid-fade; the full dark-night 3D island appears in `111-island-guest.jpg` and `111-island-phone.jpg`.)*

#### Verification

- `npm run typecheck` and `npm run build` pass (`islandProfile` lazy chunk `6.15 kB` gzip; confirmed zero Firebase SDK modules and zero `islandProfile` code in the island's 11 static entry chunks).
- `firebase emulators:exec --config firebase/firebase.json --project demo-account-overview --only auth,firestore "node scripts/test-account-overview.mjs"` (with `SHOTS=qa/t111`) passes with 0 console/page errors: seeds a 512×512 WebP uploaded avatar and rich save, checks `Enter` open, FLIP ghosts on open & close, `Tab` through all 6 shortcuts, `Escape` closing & focus return, outside click, reduced-motion fade with no ghost, `change picture` focusing `#profile-upload-btn`, `leaderboards` dialog, `tackle shack` flying to `#/fishing` and opening `.tackle-sheet`, `390×844` and `320×720` overflow checks, cottage sign-out, and all desktop/phone day/night/sunrise/sunset captures.
- Regression suites on Firebase emulators: `scripts/test-settings-overlay.mjs` and `scripts/test-avatar.mjs` both pass with 0 console errors. (Restored `roadmap/img/110-*.jpg` overwritten when `test-avatar.mjs` ran.)
- Lean review: read own diff once; no separate review agent spawned because covering emulator, browser, screenshot, and QA checks passed.

#### Performance

Chrome on Apple M4 Pro, high graphics at `1440 × 900` (`npm run qa -- --views overview,about,simple --no-build --label t111-after`):

| Metric | Task 110 | Task 111 | Budget |
|---|---:|---:|---:|
| Overview frame p95 (ms) | 8.2 | 8.2 | 7.5 |
| Overview draw calls | 130 | 130 | 130 |
| Overview triangles | 754,018 | 754,018 | 860,000 |
| Island JS incl. lazy chunks (KiB gzip) | 528.7 | 533.6 | 535 |
| CSS (KiB gzip) | 49.9 | 52.9 | — |
| Ready time (ms) | 1,057 | 1,045 | 1,900 |
| First-load transfer (MiB) | 11.26 *(31 files)* | 10.00 *(33 files)* | 5.8 |
| Console problems | 0 | 0 | 0 |

Pre-existing `frameP95Ms` (8.2 ms, identical to tasks 109 and 110) and `firstLoadTransferMB` (opening MP3 inside measurement window) warnings remain.

**Still open:**
- Preview review on Vercel with real Google sign-in (checking real profile creation dates, live `/api/avatar` FLIP transition, and cottage-to-island tackle shack redirect).
- Pre-existing `frameP95Ms` and `firstLoadTransferMB` QA warnings (tracked in the roadmap parking lot).
- `jsGzipKB` is now `533.6 / 535 KB` — future tasks adding lazy JS to the island will likely need a deliberate budget bump or bundle trim.

### 2026-12-19 · Claude (follow-up)

Matthew noticed that from the second open onwards, the bubble's picture stalled for a moment before reaching the ring. Frame captures (headless Chrome on the GPU, an emulator account with a picture) showed why. The first open landed cleanly. Every later open flew to a spot up and to the right of the ring, sat there showing a crescent of the ring for about 300 ms, then snapped in. The open and close `finish` handlers emptied `activeAnims` without cancelling them. So the close's filled panel animation (`scale(0.92) translateY(-8px)`, `fill: forwards`) stayed on the hidden panel, and the next open measured the ring while the panel was still shrunk toward its corner. Closing had a related flaw: it measured the bubble's avatar mid-transition from the open state's `scale(0.5)`. The picture landed half-size, vanished, and the avatar then faded in over an empty ring.

- The open's `finish` keeps its animations listed, so the next `clearMotion` cancels them before anything is measured. The close's `finish` cancels its own.
- Closing adds `is-returning` before measuring, which drops the avatar's transition, so the picture lands filling the bubble. The avatar then appears at once instead of fading in, so the swap is invisible.
- The bubble's grid gets one fixed cell (`grid-template: minmax(0, 1fr) / minmax(0, 1fr)`). A picture that isn't square can no longer stretch the avatar's box, which the flip measures. Uploaded and Google pictures are square, so this only guards older links.

![Second open before and after](img/111-followup-flip.jpg)

**Verified:** frame captures of four opens and closes in a row: every flight now lands centred, open and close, with no long frames. `scripts/test-account-overview.mjs` passes. Typecheck and build pass. `scripts/test-island-profile.mjs` fails at the menu's secrets count (`1 / 5`). It fails the same way on `island` without this change, so it predates it (the secrets total has changed since).
