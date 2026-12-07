# 26 · Easter eggs: fragrance shelf and gym corner

**Size:** M · **Bake:** yes · **Depends on:** 16 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "collections and easter eggs for the following: fragrances (fragrantica account link), gym/lifting log (hevy account link)"

## Goal
Two small hidden things for curious visitors: a little shelf of perfume bottles and a lifting corner. Finding one pops a small card with a link, and a counter shows how many secrets you've found.

## Prompt
1. **Placement:** tucked away but findable. Show options in renders first. Ideas:
   - **Fragrances:** a crate shelf or windowsill of five or six small glass bottles of different shapes, glass slightly glowing at night, by the cottage's side window or the pond dock.
   - **Gym:** a small rack with a barbell, plates and a kettlebell by the workshop's side, or a pull-up bar on a tree.
2. Each gets its own hotspot id (`fragrances`, `lifting`) with a hover label ("a little fragrance collection", "the lifting log").
3. **Click:** a compact card near the object (not the full side panel), with a one-line note in your words and a link ("my Fragrantica ↗", "my Hevy log ↗"). It's dismissible, keyboard-reachable, and the links go in `src/content.ts` (`secrets`).
4. **Collections:** remember found secrets in `localStorage` and show "secrets found: 1 / 2" in the menu (task 9). Design it so more secrets (Selene, the fishing journal) can join later.
5. The simple page lists the links under a small "elsewhere" heading, so nothing is unreachable without WebGL.

## Done when
- [x] Both are findable in `/cottage/` (and keyboard list), open their cards with hinged doors & live/cached Hevy data, and the shared discovery counter updates and persists across `/` and `/cottage/`.

## Needs from you
Your **Fragrantica** profile URL & personal bottle lineup (`fragrantica.com` returned HTTP `403` to automated checks so no personal bottles or external link were fabricated; update `fragranticaUrl` and `bottles` in `src/cottage/content.ts` plus `elsewhere.links` in `src/content.ts`). **Hevy** is already wired to your verified public profile `https://hevy.com/user/matthesu`.

## Log
- **Blender (`blender/lib/cottage_room.py`, `blender/build_cottage.py`):** Relocated the floor potted plant (`pc = (XI - 0.28, -1.10, 0)`) neatly under the `+X` round window to clear `Reserve_closet`. Built glazed walnut **Fragrance Cabinet** (`FragranceCabinet`, `Fragrance_Glow`, `FragranceBottle_Glow`, 8 stylized flacons across 3 illuminated tiers, `Light_closet_0..2`) with twin outer-jamb hinged mullioned doors (`ClosetDoor_L`, `ClosetDoor_R`) and focus camera `Focus_fragrances`. Built low-profile **Weightlifting Corner** (`LiftingSet` inside `Reserve_lifting`: rubber mat, flat bench, chrome barbell loaded with plates below the `View_room` cat sightline, hex dumbbells, kettlebell, spare plates) and `Focus_lifting`. Ran full 2048px/384spp Cycles bake + meshopt GLB export (`npm run cottage`: `room.glb` `0.48 MB`, `24,294` tris, `total 210.2s`).
- **Live Hevy & Cottage Cards (`api/hevy.ts`, `src/shared/hevyData.ts`, `src/cottage/liftingCard.ts`, `src/cottage/{Room,Sound,content,main}.ts`, `cottage/index.html`, `src/cottage/cottage.css`, `vite.config.ts`):** Added `/api/hevy` Vercel Function + Vite dev/preview middleware querying `https://api.hevyapp.com/public_user_profile/matthesu` (verified `29` workouts, `4` public routines, last session `"boob day"`), with offline fallback & retry. Repivoted `ClosetDoor_L`/`ClosetDoor_R` around outer edge bounds in `Room.ts` (avoiding meshopt center shift) so both doors swing wide (`±1.98 rad`) with a timber latch creak (`Sound.closet`), leaving all 8 bottles unobstructed. Kept fragrance card copy honest pending Matthew's Fragrantica URL & bottle notes.
- **Discoveries & Simple Page (`src/shared/discoveries.ts`, `index.html`, `src/styles.css`, `src/main.ts`, `src/content.ts`, `src/ui/panels.ts`):** Added shared `localStorage` tracker (`island-discoveries-v1`) covering cottage `fragrances`, `lifting`, island `selene`, `fishing-v1`, and `chess-v1`, displayed via cottage HUD pill `#discoveries` (single-row compact pill on `390px` phone + expandable secret checklist card), `#menu-secrets` in island menu, and `#s-elsewhere` in `#/simple`.
- **Verification:** `npm run build` (`197–233ms`, `0` TypeScript errors); Chrome Playwright E2E verified 3D hover/click, outer-hinge door swing (`boxL.z [2.07, 2.19]`, `boxR.z [1.63, 1.75]`), live `/api/hevy`, offline snapshot fallback + retry, single-row `390px` mobile HUD, `#menu-secrets`, and `#/simple`; `npm run qa` passed 7/7 budgets (`overview 219.7 fps`, `p95 5.6 ms`, `123` draw calls, `749,550` tris, `jsGzipKB 335.3 / 337`, `5.47 MB`, `1302 ms`, `0` console problems).
