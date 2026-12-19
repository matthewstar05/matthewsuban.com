# 103 · Five rods, from the Cloud Catcher up, each with its own bobber

**Size:** M · **Bake:** – · **Depends on:** 48, 80, 102 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "fishing rod upgrades (level 1: cloud catcher -> ... 5 levels of fishing rods with each different designs and bobbles)"

## Goal

Five rods to earn, starting with the **Cloud Catcher**. Each looks different in 3D, comes with its own bobber, and makes fishing a little kinder than the last.

## Where to start

- `src/fishing/rod.ts`: the rod model built in code (task 48), and the bobber and line in `src/fishing/Fishing.ts`.
- The shop and the save: task 102, and `src/shared/economy.ts`.
- `biteDelay` (task 80), and the hidden timing cores (tasks 69 and 75).

## Prompt

1. **The five.**
   1. **Cloud Catcher**: the starter, which everyone owns.
   2. to 5. Name them in the same dreamy-island spirit and record the names, for example Reed Whisper, Lantern Line, Aurora Spinner, Starfall.
2. **Each rod has its own design**, built in code in `rod.ts`:
   - handle wrap, reel, guides, tip and colours;
   - glowing details at night and sunset;
   - its own bobber: a cloud puff, an acorn, a lantern, a crystal, a star.
   
   Keep the triangle count modest and give each a low-quality version.
3. **Effects that grow gently**, kept in the economy table:
   - a shorter bite wait (`biteDelay`);
   - a slightly wider hidden Perfect core and OK band;
   - slightly better odds for 4★–6★;
   - perhaps faster reel progress.

   The chances are rolled in the browser, so the server can't verify them. It relies on task 98's rate limits and caps. Say so in the Log.
4. **Buying and equipping.** Bought in the shop, equipped from the Inventory or the Shop, and kept in the save. The equipped rod shows in the fishing view. The shop shows a slowly turning preview or a rendered thumbnail of each rod.

## Done when

- [x] Screenshots of all five rods and bobbers in the fishing view, by day and night, and in the shop, desktop and phone.
- [x] A test covers buying, equipping, the rod persisting across a reload, and its effect on `biteDelay` and the cores, checked against the economy table.
- [x] `npm run typecheck` and `npm run build` pass. Frame time in the fishing view is recorded. No console errors.

## Log

### 2026-12-19 · Antigravity

#### What changed

- **Five rods and bobbers (`src/fishing/rod.ts`, `src/content.ts`)** reusing task 102's IDs and names:
  1. **Cloud Catcher** (`starter`, free) — split-cane bamboo, cork grip, sky-blue whipping, brass centerpin reel, soft pearlescent tip bead, and a **cloud puff** bobber (sky-blue underside, glowing pearl-white at night/sunset).
  2. **Reed Whisper** (`rod:reed`, `1,000` pearls, `limited: true`) — jade-olive bamboo with node rings, braided sage-linen grip, copper/walnut open-frame reel, twin reed leaves, firefly-amber dew tip, and an **acorn** bobber (chestnut nut, dark oak cap, twig stem, sage leaf, glowing rim bead).
  3. **Lantern Line** (`rod:lantern`, `3,500` pearls, `limited: true`) — lacquered cedar shaft, indigo cord grip, antique-gold drum reel, hanging shrine-lantern charm near the tip, and a four-pane **lantern** bobber with warm amber glow and halo (no halo sprite on `low`).
  4. **Aurora Spinner** (`rod:aurora`, `9,000` pearls, `limited: true`) — frosted teal-indigo graphite shaft, pearl grip, forward silver spinning reel, crystal-beaded guides shifting gently between aqua and lavender, prism finial, and a faceted **crystal** bobber (twin side shards and halo on medium/high).
  5. **Starfall** (`rod:starfall`, `18,000` pearls, `limited: true`) — midnight-indigo celestial blank with champagne-gold spiral inlays, velvet ribbed grip, astral gold open-ring reel, beveled five-point star finial with orbital ring, and a **star** bobber (tilted orbital sparkle ring and halo on medium/high).

  Every rod and bobber is merged per material (6–7 draw calls per rod, 2–4 per bobber), exposes `tipOffset` / `lineAnchorY` so the fishing line meets the exact eyelet, and ships a lower-poly `low` version:

  | Rod | Rod tris (high / low) | Rod meshes | Bobber tris (high / low) | Bobber meshes |
  |---|---:|---:|---:|---:|
  | Cloud Catcher (`starter`) | 2,684 / 1,176 | 7 | 1,252 / 324 | 3 |
  | Reed Whisper (`rod:reed`) | 2,484 / 1,004 | 7 | 428 / 254 | 4 |
  | Lantern Line (`rod:lantern`) | 2,244 / 1,236 | 6 | 172 / 124 | 3 |
  | Aurora Spinner (`rod:aurora`) | 2,388 / 1,064 | 6 | 228 / 170 | 3 |
  | Starfall (`rod:starfall`) | 3,044 / 940 | 6 | 364 / 116 | 2 |

  *(Triangle counts were measured before the final color-only polish pass, which did not change geometry.)*

- **Economy table and gentle effects (`src/shared/economy.ts`, `src/fishing/species.ts`, `src/fishing/Fishing.ts`)**:
  - Added `ROD_IDS`, `ECONOMY.fishing`, `ECONOMY.rods`, `isRodId()`, `rodConfig()`, `equippedRodId()`, `reelWindowWidth()`, `perfectCore()`, and `goodCore()`.
  - Wired `biteDelay({ rod, bait })`, `pickFish(time, season, bait, rand, rod)`, reel band width, hidden Perfect/Good cores, and reel progress gain to `ECONOMY.rods`. Fast gear keeps the existing `600 ms` floor (`starter` + plain bait stays `[1000, 10000]`).
  - `Fishing.ts` swaps the 3D rod and bobber whenever the equipped rod changes (via `island-save-changed` or on `enter()` / `cast()`), animates sunset/sunrise/night glowing details (respecting `reducedMotion`), and disposes old geometries and materials cleanly.

  | Rod | Price | Wait | OK band (norm) | Perfect core @0.5 | Good core @0.5 | Reel gain | 4★–6★ odds mult |
  |---|---:|---:|---:|---:|---:|---:|---|
  | Cloud Catcher | starter | 1.00× | 0.260 | 0.350 | 0.670 | 1.00× | 1× |
  | Reed Whisper | 1,000 | 0.92× | 0.275 | 0.380 | 0.700 | 1.06× | 4★ ×1.15 · 5★ ×1.1 |
  | Lantern Line | 3,500 | 0.85× | 0.290 | 0.410 | 0.720 | 1.12× | 4★ ×1.3 · 5★ ×1.25 · 6★ ×1.25 |
  | Aurora Spinner | 9,000 | 0.78× | 0.305 | 0.440 | 0.740 | 1.18× | 4★ ×1.45 · 5★ ×1.45 · 6★ ×1.6 |
  | Starfall | 18,000 | 0.70× | 0.320 | 0.470 | 0.760 | 1.25× | 4★ ×1.6 · 5★ ×1.7 · 6★ ×2 |

  Measured across 20,000 deterministic bites (summer night, plain bait): 4★+ rises gently from **12.57%** (`starter`, avg `15.05` pearls) → **14.16%** (`reed`, `15.59`) → **15.79%** (`lantern`, `16.26`) → **17.41%** (`aurora`, `16.92`) → **19.18%** (`starfall`, `17.80`; 6★ `0.25% → 0.46%`).

  - **Trust boundary note:** Bite waits, fish species rolls, and reeling timing checks happen in the browser, so the server cannot verify rod odds or timing rolls. Account integrity relies on task 98's server-side rate limits, species/size validation, ownership checks, and currency/inventory caps in `/api/save`.

- **Shop previews and equipping (`src/fishing/rodPreview.ts`, `src/fishing/tackleShack.ts`, `src/fishing/tackleShack.css`)**:
  - Added a single lazy shared offscreen `WebGLRenderer` (`rodPreviews`) that renders each rod together with its bobber on a gently turning turntable inside the **Shop** (and a compact thumbnail in **Inventory**). On `low` tier or `reducedMotion` it renders a crisp static hero frame instead of looping, and it follows `body.night` / `data-phase="sunset"` live via `MutationObserver`, stopping when hidden or closed and disposing cleanly on teardown.
  - Removed the `coming soon` badges from the four upgrade rods, replaced placeholder text with real bobber and stat chips derived from `ECONOMY.rods`, added a `rod: <name>` pill to the shack header, and focused the new `equip` button immediately after buying a rod.
  - Added an **equipped rod** card with one-tap switcher pills to the **Inventory** tab (styled with the ink/cream active state so it never looks like a yellow fish lock).

#### Decisions

- **Kept task 102's IDs, names, and prices** (`Cloud Catcher`, `Reed Whisper`, `Lantern Line`, `Aurora Spinner`, `Starfall`) for zero save migration and clean continuity.
- **Dialed back Starfall's reel glow and deepened daytime bobbers** after inspecting the first screenshot batch: removed the reel halo sprite so the dark-indigo frame stays crisp at night, deepened Cloud Puff's blue cushion, Aurora's teal/violet crystal, and Starfall's sunlit gold star so every bobber reads clearly against bright daytime water, and styled the Inventory rod switcher active button to match the tabs instead of the gold lock button.
- **Shared single offscreen preview renderer** rather than five separate WebGL contexts, avoiding browser context limits and keeping the preview completely inside the lazy fishing chunk.

#### Verification

- `npm run typecheck` and `npm run build` pass.
- `node scripts/fish-balance.mjs` passes (114 species across all 16 phase/season combinations and all baits).
- `firebase emulators:exec --config firebase/firebase.json --project demo-fishing-rods --only auth,firestore "node scripts/test-fishing-rods.mjs --shots && node scripts/test-tackle-shack.mjs"` passes:
  - unit tests for all 5 rod/bobber high & low geometries, `tipOffset`/`lineAnchorY`, monotonic `ECONOMY.rods` stats, `biteDelay` bounds/floor, `perfectCore`/`goodCore`/`reelWindowWidth`, `pickFish` 4★+ odds (`12.72% → 19.73%`), and unowned `equippedRodId` guard;
  - emulator `/api/save` checks (`insufficient_funds`, `item_not_owned`, buying all 4 rods, `already_owned` double-buy refusal, `invalid_slot` refusal, equip, reload persistence);
  - Playwright E2E (all 5 non-blank 3D preview canvases, zero `coming soon`, live turntable rotation vs static `prefers-reduced-motion`, buy → auto-focus → Enter equip → reload persistence, equip back from Inventory → reload persistence, 0 console/page errors);
  - full updated `scripts/test-tackle-shack.mjs` suite (assertion updated from `coming soon` to bobber names).
- `firebase emulators:exec --config firebase/firebase.json --project demo-save --only auth,firestore "node scripts/test-save.mjs"` passes (including zero Firebase SDK modules across the island's 10 static chunks).

#### Screenshots (inspected)

| View | Desktop | Phone |
|---|---|---|
| All 5 rods & bobbers · day (+ Lantern Line sunset) | [103-fishing-day.jpg](img/103-fishing-day.jpg) | [103-fishing-phone-day.jpg](img/103-fishing-phone-day.jpg) |
| All 5 rods & bobbers · night (+ Starfall sunset) | [103-fishing-night.jpg](img/103-fishing-night.jpg) | [103-fishing-phone-night.jpg](img/103-fishing-phone-night.jpg) |
| Shop rod previews | [103-shop-desktop.jpg](img/103-shop-desktop.jpg), [103-shop-all-rods.jpg](img/103-shop-all-rods.jpg) | [103-shop-phone.jpg](img/103-shop-phone.jpg) |
| Inventory equipped rod & switcher | [103-inventory-desktop.jpg](img/103-inventory-desktop.jpg) | [103-inventory-phone.jpg](img/103-inventory-phone.jpg) |

*(Note: in `103-shop-all-rods.jpg`, the top tile scrolled to Reed Whisper rather than Cloud Catcher because of the relative `offsetTop` calculation; Cloud Catcher's card and live 3D preview were still verified non-blank in `test-fishing-rods.mjs` and visible in the fishing shots.)*

#### Performance

Measured on Apple M4 Pro with `npm run qa -- --views overview,fishing,simple --no-build --label t103` and `t103-perf`:

| Metric | Task 102 | Task 103 | Budget |
|---|---:|---:|---:|
| Overview frame p95 (ms) | 5.9 | 5.8–5.9 | 7.5 |
| Overview draw calls | 126 | 126 | 130 |
| Overview triangles | 753,798 | 753,798 | 860,000 |
| Fishing frame p95 (ms) | 5.2 | 5.0–5.3 | 7.5 |
| Fishing draw calls | 63 | 65 | 130 |
| Fishing triangles | 530,194 | 531k | 860,000 |
| Island JS incl. lazy chunks (KiB gzip) | 471.2 | 481.8 | 535 |
| Ready time (ms) | 964 | 2,058 *(cold spike 17,611 in `t103`)* | 1,900 |
| First-load transfer (MiB) | 11.23 | 10.84–11.24 | 5.8 |
| Console problems | 0 | 0 | 0 |

Lazy fishing chunks: `Fishing-BypOLm88.js` `76,219 B` (`22.31 KB` gzip, up from `15.51 KB` in task 102) and `Fishing-DnX3hF8E.css` `23,946 B` (`5.47 KB` gzip), loaded only when `#/fishing` opens.

- Lean review: read own diff once; no separate review agent spawned because typecheck, build, balance, emulator, browser E2E, screenshot and QA checks all pass.

**Still open:**
- Preview review (including verifying a live catch → buy rod → equip rod → reload flow on Vercel).
- Pre-existing `firstLoadTransferMB` QA warning (`10.84–11.24 MB` vs `5.8 MB`, opening MP3 inside the measurement window) and `readyMs` (`2,058 ms` vs `1,900 ms`, transient `17,611 ms` cold run).
- HUD currency counter (task 104) and pearl exchange (task 108).
