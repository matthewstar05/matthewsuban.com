# 26 · Cottage easter eggs: fragrance cabinet and weightlifting setup

**Size:** L · **Bake:** yes (cottage) · **Depends on:** 37, 40 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** “collections and easter eggs for the following: fragrances (fragrantica account link), gym/lifting log (hevy account link)”

## Goal
Visitors can open the fragrance cabinet inside the cottage closet, inspect individual bottles, and visit the weightlifting setup elsewhere in the room to see Matthew’s personal records and recent Hevy workouts.

## Prompt
1. **Fragrance cabinet.** Put a hinged cabinet inside the cottage closet. Check in renders that the doors have room to open. Give each fragrance in Matthew’s collection a distinct 3D bottle model based on its actual shape, colours and label. Visitors can open the cabinet, select a bottle and rotate it in a close-up view with its name and any supplied details.
   - Use the public **Perfumes I Have** shelf on [Matthew’s Fragrantica profile](https://www.fragrantica.com/@starlyfe) as the first source for a one-time collection import. Record the brand, fragrance, source link and any explicit concentration or bottle variant. Leave unclear variants for confirmation. Limit the import to the owned shelf.
   - The signed-out check returned an access challenge. If the collection cannot be read through ordinary site access, use Matthew’s copied shelf list or screenshots as the source.
2. **Weightlifting setup.** Set a compact bench, barbell and plates elsewhere in the cottage where they leave the walkways clear. Interacting with the setup opens a panel with PRs by lift and recent workouts. Show the PR weight and unit, plus the rep count and date when available. Use public Hevy records or PRs Matthew confirms.
3. **Recent Hevy posts.** Use [Matthew’s public Hevy profile](https://hevy.com/user/matthesu) and verify which workout fields and media it exposes to signed-out visitors. Load the latest public workouts newest first, with dates, workout descriptions, photos and links to the original posts where available. Fetch them on demand so they add no wait to the cottage load. Keep the profile link available in loading, empty and unavailable states, and give visitors a way to retry a failed request.
   - The profile and a linked workout opened signed out during planning. Check photo and PR coverage on the public pages before choosing how to display them.
   - Buffer public posts in the site's database as the backend sees them. Allow the site admin to preview an older Hevy workout CSV and select which sessions to publish.
4. **Discovery and access.** Save discoveries in the planned `localStorage` counter, with room for future game entries from tasks 41 and 42. Expose the collection and lifting records through the simple HTML view as well. Support touch, labeled keyboard controls, visible focus, Escape to close detail views, and reduced motion.

## Done when
- [ ] The closet cabinet opens and every supplied fragrance has a distinct 3D model that visitors can inspect.
- [ ] The lifting setup opens a panel with verified PRs and the latest public Hevy posts. Descriptions, dates, photos and source links match what the profile makes available.
- [ ] Loading, empty and unavailable states leave the cottage usable. The workout panel can recover after a failed fetch.
- [ ] Discoveries persist. Both interactables work with touch, keyboard and reduced motion, and their content is reachable through the simple view.

## Collection reference
Start with the Fragrantica profile linked from the roadmap. A copied list or screenshots can help if the shelf is inaccessible. Confirm exact bottle variants where the shelf leaves them unclear. Bottle reference photos and separately listed PRs are optional. The cabinet layout and lifting setup can proceed while the inventory is pending.

## Log
- **Blender (`blender/lib/cottage_room.py`, `blender/build_cottage.py`):** Relocated the floor potted plant (`pc = (XI - 0.28, -1.10, 0)`) neatly under the `+X` round window to clear `Reserve_closet`. Built glazed walnut **Fragrance Cabinet** (`FragranceCabinet`, `Fragrance_Glow`, `FragranceBottle_Glow`, 8 stylized flacons across 3 illuminated tiers, `Light_closet_0..2`) with twin outer-jamb hinged mullioned doors (`ClosetDoor_L`, `ClosetDoor_R`) and focus camera `Focus_fragrances`. Built low-profile **Weightlifting Corner** (`LiftingSet` inside `Reserve_lifting`: rubber mat, flat bench, chrome barbell loaded with plates below the `View_room` cat sightline, hex dumbbells, kettlebell, spare plates) and `Focus_lifting`. Ran full 2048px/384spp Cycles bake + meshopt GLB export (`npm run cottage`: `room.glb` `0.48 MB`, `24,294` tris, `total 210.2s`).
- **Live Hevy & Cottage Cards (`api/hevy.ts`, `src/shared/hevyData.ts`, `src/cottage/liftingCard.ts`, `src/cottage/{Room,Sound,content,main}.ts`, `cottage/index.html`, `src/cottage/cottage.css`, `vite.config.ts`):** Added `/api/hevy` Vercel Function + Vite dev/preview middleware querying `https://api.hevyapp.com/public_user_profile/matthesu` (verified `29` workouts, `4` public routines, last session `"boob day"`), with offline fallback & retry. Repivoted `ClosetDoor_L`/`ClosetDoor_R` around outer edge bounds in `Room.ts` (avoiding meshopt center shift) so both doors swing wide (`±1.98 rad`) with a timber latch creak (`Sound.closet`), leaving all 8 bottles unobstructed. At that stage, the fragrance card used development placeholders.
- **Discoveries & Simple Page (`src/shared/discoveries.ts`, `index.html`, `src/styles.css`, `src/main.ts`, `src/content.ts`, `src/ui/panels.ts`):** Added shared `localStorage` tracker (`island-discoveries-v1`) covering cottage `fragrances`, `lifting`, island `selene`, `fishing-v1`, and `chess-v1`, displayed via cottage HUD pill `#discoveries` (single-row compact pill on `390px` phone + expandable secret checklist card), `#menu-secrets` in island menu, and `#s-elsewhere` in `#/simple`.
- **Verification:** `npm run build` (`197–233ms`, `0` TypeScript errors); Chrome Playwright E2E verified 3D hover/click, outer-hinge door swing (`boxL.z [2.07, 2.19]`, `boxR.z [1.63, 1.75]`), live `/api/hevy`, offline snapshot fallback + retry, single-row `390px` mobile HUD, `#menu-secrets`, and `#/simple`; `npm run qa` passed 7/7 budgets (`overview 219.7 fps`, `p95 5.6 ms`, `123` draw calls, `749,550` tris, `jsGzipKB 335.3 / 337`, `5.47 MB`, `1302 ms`, `0` console problems).

### Public workout details and the profile link

- Added the supplied Fragrantica link to the cabinet and simple view. The profile returned HTTP 403 during source checks, so the illustrated flacons remain decor and the named bottle inventory is pending.
- The lifting panel and no-WebGL simple page load the latest public post on demand through `/api/hevy`. It includes the date, description, two photos in the workout observed during QA, and a source link. The public response had no older posts or verified lifetime PRs. The profile link stays available during loading, after failure, and when the feed is empty.
- Chrome production-build checks covered desktop and touch-phone captures at day and night, the opening closet, keyboard focus and Escape, shared discoveries, actual Hevy photos, a failed request, retry, and an empty response. The last measured island run passed all seven budgets: 5.8 ms worst scene p95, 123 draw calls, 749,550 triangles, 335.4 KB gzip JS, 5.47 MB first load, 1.30 s ready, and zero browser console problems. The baseline was 333.1 KB gzip JS and 5.47 MB first load. Cottage geometry and asset bytes are unchanged.

### Workout archive and CSV backfill

- The backend archives verified public workouts in Firestore on scheduled sync or a signed Hevy app event. The log combines the current public post and stored sessions, newest first. It still shows the archive when the public feed is unavailable.
- `/account/` gives the signed-in site admin a local workout CSV preview with explicit selection, then sends selected summaries in retryable batches. Matching sessions are deduplicated between CSV and public sync. The public post retains its original link and photos.
- Local Auth and Firestore emulator checks covered unauthenticated and non-admin rejection, two separate syncs, duplicate delivery, archive fallback, private-workout filtering, and CSV import. In a phone-width Chrome session with an emulator admin account, file selection made no network write and only the checked workout appeared in the archived response after publishing.
- Production capture requires the server credentials and cron secret in [the setup notes](../README.md#hevy-workout-archive). The signed Hevy webhook can trigger a prompt sync, but the public profile offers only the latest record. Posts that arrive between observations can be backfilled from the owner CSV. No lifetime PRs were verified.

### Individual bottle inspection

- The eight existing flacons now export as separate `ScentBottle_*` meshes with stable shelf IDs. The cabinet still opens as before. Select a bottle directly on the shelf or open the keyboard-accessible bottle list. Drag, use the arrow keys, or use the rotate controls in the inspection dialog. Escape returns to the cabinet and restores focus.
- The inspector reuses the cottage renderer, model geometry, and baked lighting. Each sample is identified by its shelf and shape. Verified collection details can be assigned by exported slot in `src/cottage/content.ts` once the matching models are in the cabinet.
- Rebuilt all three lightmaps at 2048 px and 384 samples, plus the phone variants and meshopt GLB. Each bottle has 108 or 172 triangles. The optimized room model grew from 483,188 to 496,832 bytes. The asset check found valid UVs and no z-fighting, floating parts or nonmanifold edges. The existing flat caps, bevel faces and hidden body/neck/cap overlaps account for the accepted topology warnings.
- Chrome verified desktop picking and all eight bottle buttons, phone tapping and drag, 320 px portrait and phone landscape, reduced motion, rotation reset, Escape and focus restoration. See the [cabinet and inspection captures](img/26-bottle-inspector.jpg).
- The island still transfers 5.47 MB on first visit and its reachable JavaScript remains 335.4 KB gzip. All seven island QA budgets passed, with 6.7 ms scene p95, 123 draw calls, 749,550 triangles, and no browser console problems.
