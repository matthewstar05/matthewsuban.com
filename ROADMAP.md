# Roadmap

Every idea for the island, broken into numbered tasks and done one at a time. Each task has its own prompt in [`roadmap/`](roadmap/) with the goal, the files involved, the approach, what's out of scope, and how we'll know it's done.

**How to use it:** say "do task 7" (or "next"). Read the board from top to bottom for the planned order. Task numbers stay fixed when items move. A task only becomes ✅ after you've looked at it and said it's good. For a short, plain-language summary of what each finished task changed on the site (and how to undo it), see [STATUS.md](STATUS.md).

`⬜ todo` · `🔄 in progress` · `👀 ready for your review` · `✅ done` · `⛔ waiting on something from you` · `💤 parked`

Size is relative effort: **XS** a few lines · **S** one focused change · **M** several files or a new piece · **L** a new system or a large Blender rework · **XL** split it further before starting.
**Bake** marks tasks that change scene geometry and require a Blender lighting bake. The cottage interior has its own bake.

## Board

### Phase 0: foundations
These make every later task safer to review and ship. Two of them weren't on your list.

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 1 | [QA harness: before/after screenshots + performance numbers](roadmap/01-qa-harness.md) | performance (part) | M | – | – | ✅ |
| 2 | [Cache-safe file names for the island model and lighting](roadmap/02-cache-safe-assets.md) | *(found in the repo)* | S | – | – | ✅ |
| 3 | [Mobile audit: does it run on phones, and what to fix](roadmap/03-mobile-audit.md) | mobile considerations | M | – | – | ✅ |

### Phase 1: quick wins (code only, no bake)

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 4 | [Deeper indigo night sky](roadmap/04-night-sky.md) | night sky indigo | S | – | – | ✅ |
| 5 | [Reeds react less to the cursor](roadmap/05-reeds.md) | reeds vs grass | XS | – | – | ✅ |
| 6 | [Pond glow + night colour flowing into the waterfall](roadmap/06-water-glow.md) | lake glow | S | – | – | ✅ |
| 7 | [Shared CRT screen look; arcade screen flush and unstretched](roadmap/07-crt-screens.md) | arcade glow + stretch | S | – | – | ✅ |
| 8 | [HUD: "back to the island" hover on the name, night toggle on the left](roadmap/08-hud-left.md) | top-left hover, night toggle | S | – | – | ✅ |
| 9 | [Menu button with mute and a settings panel](roadmap/09-menu-settings.md) | hamburger + settings | M | – | – | ✅ |
| 10 | [Remove the Art tab](roadmap/10-remove-art.md) | get rid of art | XS | – | – | ✅ |
| 11 | [Contact: email addresses, LinkedIn, socials and résumé](roadmap/11-contact-links.md) | contact mailto links | S | – | résumé optional; forwarding for `me@` only | 👀 |
| 12 | [Link preview image for shared links](roadmap/12-og-image.md) | *(found in the repo)* | XS | – | – | ✅ |
| 13 | [Play Voxism in the browser](roadmap/13-play-voxism.md) | Voxism subpage | M | – | – | ✅ |

### Phase 2: photography

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 14 | [Photography view: pick a photo, go back by the tree or a button; album + Instagram links](roadmap/14-photo-navigation.md) | initial five from the legacy gallery | M | maybe | specific shared album URL optional | 👀 |
| 15 | [Polaroid photo viewer with zoom and pan](roadmap/15-photo-viewer.md) | single photo zoom; admin editing after 35 | M | – | – | 👀 |

### Phase 3: island upgrades (Blender)

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 16 | [Fix-ups: move the mailbox lantern, cottage z-fighting](roadmap/16-fixups.md) | mailbox lamp, z-fighting | S | ✔ | – | ✅ |
| 17 | [Pier that actually meets the island](roadmap/17-pier.md) | bridge connection | S | ✔ | – | 👀 |
| 18 | [Cliffs and rocks: detail, blending, no see-through gaps](roadmap/18-cliffs.md) | rocks below the surface, clipping | L | ✔ | screenshot of the see-through spot | 👀 |
| 19 | [Organic tree: smooth trunk, branch and root joins](roadmap/19-organic-tree.md) | choppy tree joins | L | ✔ | – | 👀 |
| 20 | [Lamp post upgrade](roadmap/20-lamp-posts.md) | upgrade lamp posts | M | ✔ | – | 👀 |
| 21 | [Arcade cabinet upgrade](roadmap/21-arcade-cabinet.md) | upgrade arcade machine | M | ✔ | – | 👀 |
| 22 | [Workshop: computer screen + a lived-in interior](roadmap/22-workshop.md) | workshop aesthetic | M | ✔ | what goes on the screen (optional) | 👀 |
| 23 | [Music corner: music box, guitar and viola](roadmap/23-music-corner.md) | music assets, instruments | M | ✔ | – | 👀 |
| 24 | [Music box plays songs; Spotify link](roadmap/24-music-box-songs.md) | change song, Spotify | S | – | audio files optional | 👀 |
| 25 | [Chess board replaces the picnic](roadmap/25-chess-board.md) | chess (board) | S | ✔ | – | 👀 |
| 27 | [Swing on the right branch, thicker, vines and string lights](roadmap/27-swing.md) | move the swing | M | ✔ | – | 👀 |
| 28 | [Selene the cat, asleep on the swing](roadmap/28-selene.md) | rigged, stylized Selene | L | – | likeness review | 👀 |
| 29 | [Signpost upgrade + island map navigator](roadmap/29-map-navigator.md) | center sign, map | L | ✔ | – | 👀 |

### Phase 4: motion and effects

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 31 | [Windmill whirl on click with a fog trail](roadmap/31-windmill.md) | windmill spin + trail | M | – | – | 👀 |
| 32 | [More visible falling pink petals](roadmap/32-petals.md) | falling petals | S | – | – | 👀 |
| 33 | [Big soft particle clouds](roadmap/33-clouds.md) | clouds as VFX | L | – | – | 👀 |
| 34 | [Performance pass](roadmap/34-performance.md) | performance improvements | M | maybe | – | 👀 |

### Phase 5: new places and games

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 35 | [Accounts: Firebase + Google sign-in for the island](roadmap/35-accounts.md) | photo editor, forum, chat | M | – | – | ⬜ |
| 37 | [Cottage interior: the cozy room](roadmap/37-cottage-interior.md) | house interior | L | ✔ | – | 👀 |
| 38 | [Cottage interior: lofi music, rain and snow](roadmap/38-cottage-ambience.md) | generated lofi, weather toggles | M | – | licensed tracks optional | 👀 |
| 39 | [Cottage interior: the chatroom](roadmap/39-cottage-chat.md) | chatroom | M | – | – | ⬜ |
| 40 | [Cottage door swings open and leads inside](roadmap/40-cottage-door.md) | door opens, enter house | M | ✔ | – | ⬜ |
| 26 | [Cottage easter eggs: fragrance cabinet and weightlifting setup](roadmap/26-easter-eggs.md) | bottle list from the [Fragrantica owned shelf](https://www.fragrantica.com/@starlyfe), lifting PRs and recent workouts | L | ✔ (cottage) | – | ⬜ |
| 41 | [Chess against "Matthew" (750–800 Elo)](roadmap/41-chess-bot.md) | chess bot | L | – | – | 👀 |
| 42 | [Fishing minigame at the pond](roadmap/42-fishing.md) | fishing minigame | L | – | – | 👀 |
| 43 | [Walk mode: explore on foot, fall off and float back](roadmap/43-walk-mode.md) | walking around | XL | – | – (third person; avatar maybe a cat) | ⬜ |
| 44 | [Diary pages for the journal](roadmap/44-diary.md) | writing → diary (low priority) | M | – | – | 👀 |
| 36 | [The 90s forum: posts, replies, your blog](roadmap/36-forum.md) | forum subpage | L | – | – | ⬜ |

### Outside the repo
Account and domain chores. I can walk you through them, but they happen in your accounts, not in code.

| # | Task | Status |
|---|---|---|
| O1 | Point matthewsuban.com at the island project. It's on the old Next.js project today: remove it there under Settings → Domains, then add it to the `matthewsuban` project. | ⬜ |
| O2 | Email forwarding for `@matthewsuban.com` (`me@` → your inbox). Your DNS is on Vercel, so use a forwarder such as ImprovMX or Forward Email plus their MX/TXT records. **Must be working before task 11 publishes `me@`.** | ⬜ |
| O3 | Auto-archive the emails you mentioned ("starployment sort checs"). I need a clarification first: which sender, and archive everything or only some? | ⛔ |

## Why this order

1. **Foundations first.** Task 1 gives every later task real before/after screenshots and frame-rate numbers instead of "looks fine to me". Task 2 has to land before the first re-bake: the model and lighting are cached for a year, so without it returning visitors would keep the old island. Task 3 decides how the HUD, menu and every panel must behave on phones, so it comes before any of them.
2. **Quick wins next.** They're code-only, low-risk, and fix things you see every visit. Voxism sits here because it's high value and fully separate from the island.
3. **Photography** is self-contained panel and camera work that doesn't need a bake.
4. **Blender upgrades** each end in a bake, ordered from smallest to largest. Fixes come before new assets, because the cliff and tree rework changes what later props sit on. The swing comes before Selene, and the signpost comes before the map that opens from it.
5. **Effects** come after the geometry they sit on, followed by a dedicated performance pass. Clouds, petals and trails are the frame-rate risks, so the pass comes right after them.
6. **New places and games** are the biggest pieces. Most of them live on their own pages, so they don't slow the island down. Accounts come first because the forum and chat both need sign-in. Build the cottage and its entry before adding the fragrance cabinet and weightlifting setup inside. The diary can ship with its own entries, and the forum comes last.

## What can proceed now

- **Contact, photography, generated music and Selene** have enough to start when their dependencies are ready. Select and save five public photos from the legacy gallery as the seed before moving the custom domain. The photo viewer uses that seed while Google sign-in is being set up.
- **Accounts and admin editing** can be developed and tested locally. Matthew confirmed the site-admin Google account in task 35, and the local Firebase CLI can read the legacy project `msweb-29031`. Verify the admin claim and live permissions before testing admin photo saves, chat or forum posting.
- **Cottage collections** can start once the interior and entry are ready. Use the [Fragrantica owned shelf](https://www.fragrantica.com/@starlyfe) for the initial bottle list. A copied list or screenshots can help if the shelf is inaccessible. Check the actual public Hevy workout pages before relying on any workout field, photo or PR.
- **Owner actions** remain for production approvals, the custom-domain move, forwarding for `me@matthewsuban.com`, and the separate email auto-archive request. A résumé, licensed tracks, extra Selene photos and a specific shared album are optional inputs.

## Rules every task follows

**Scope.** One task at a time, and only what its prompt says. Anything else I notice goes to the parking lot below, not into the change. If the prompt turns out to be wrong about the code, I stop and say so instead of improvising.

**Fit the codebase.**
- All words, links and media go in `src/content.ts`. Panels are built in `src/ui/panels.ts`. Anything shown in a panel also shows on the simple page (`#/simple`), which is the fallback for no-WebGL and for search engines.
- Island geometry changes only through `blender/` scripts, never by hand-editing the GLB. Coordinates live in `blender/lib/layout.py`. The web app finds objects by the naming contract at the top of `blender/lib/props.py` (`hotspot`, `glow`, `sway`, `spin`, `Slot_*`, `View_*`/`Look_*`, `Lantern_*`, …).
- New per-frame behaviour is a `System` registered with `exp.add()`. Shared shader values live in `G` (`src/core/globals.ts`); change their `.value`, never replace them.
- Every new effect has a low-quality path in `src/core/quality.ts` (cheaper or off on `low`) and respects reduced motion (`exp.reducedMotion`).
- New subpages (Voxism, forum, cottage interior) are separate Vite pages, so the island's own bundle doesn't grow.

**Definition of done.** Before a task goes to 👀:
- [ ] `npm run typecheck` and `npm run build` pass.
- [ ] QA screenshots (task 1) of every view the task touches: desktop and phone, day and night, before and after. I look at them myself.
- [ ] No console errors or warnings on load, on the views touched, or on the simple page.
- [ ] Performance numbers compared against the last ✅ task: frame time, draw calls, triangles, JS bundle size, asset bytes. Any regression is explained and stays within the budget set in task 1.
- [ ] Keyboard and screen reader: new controls are reachable with Tab, have labels and a visible focus ring, and Escape closes what it opened.
- [ ] Blender tasks: fast preview renders while iterating, then one full bake and `npm run optimize`. New geometry is checked for z-fighting, flipped normals, gaps and floating parts before the bake.
- [ ] I read my own diff once. No extra review agents unless something isn't covered by the checks (see CLAUDE.md).

**Shipping.**
1. One commit per task on the `island` branch ("Task N: …"), holding only that task's work and its own `roadmap/NN-*.md` Log, so `git revert` undoes exactly one task. The board and [STATUS.md](STATUS.md) are updated in a separate "Status: …" commit right after it. Pushed; Vercel builds a preview (it needs your Vercel login to view).
2. The task goes to 👀 with a short summary, screenshots and numbers in its Log section.
3. You say "approve N": I move `main` forward and push, which deploys to production, and the task becomes ✅. Or you ask for changes, and it goes back to 🔄.

## Parking lot
Things noticed while doing a task that belong to a different one, or to none yet.

- **Night contact view:** confirmed that the lantern at `LANTERNS[0]` fills the bottom of the frame. → task 16.
- **The arcade keeps downloading screenshots** (about 0.8 MB more over the first minute) while it cycles through them. Fine now; worth lazy-loading or downsizing in task 34.
- **`island-meta.json`'s `bake.samples` is unreliable:** `export_only.py` hard-codes 128, the build default is 160, and the last bake log says 256 spp. Nothing reads it today; fix when the bake pipeline is next touched (task 16).
- **QA screenshots move with the island's bob,** so desktop shots differ by up to ~10% of pixels between runs even when nothing changed. → task 34 (pin the bob while shooting). Since task 25, close-ups hold still; the overview still floats.
- **Frame p95 in `npm run qa` is sensitive to other apps using the GPU** (it swung 6.1 → 8.3 ms between two runs of the same build in task 5, while the render median held at 4.4 ms). The first-load figure has the same problem: a slow intro once let a lazily loaded file count toward it (10 files instead of 9, task 6). Consider budgeting the render median, or the better of two runs, and stopping the first-load count at a fixed event. → task 34.
- **`npm install` reports audit warnings** in dev dependencies. Look at them in task 34.
- **The 3D chess board doesn't mirror a game in progress** (task 41). The island is blurred and paused behind the game, so live pieces wouldn't be seen; drawing them needs a mesh per piece type instead of the one baked `ChessPieces`. Worth it if the game ever gets a 3D view.
- **Colour jitter depends on Python's memory layout.** `Builder.box()` collects a primitive's faces from a set, so the order it paints them in follows object addresses. Adding or removing geometry earlier in a builder reshuffles which face gets which jitter draw on later props: the same colours on different faces (the dry-stone walls in task 25). This is probably also the small difference between two builds of unchanged code (tasks 19 and 23). Sorting the faces by index would make it repeatable, at the cost of one island-wide reshuffle. → task 16 or 34.

## Baseline (2026-12-03, commit `a733037`)
- Typecheck and build pass. JS bundle 900 KB (242 KB gzipped). CSS 13 KB.
- `island.glb` 2.74 MB, `lightmap_day.webp` 2.10 MB, `lightmap_night.webp` 1.82 MB.
- 127 meshes, 73.6k baked triangles. Grass up to 15k clumps on the high tier.
- Full bake: about 13 minutes on an M4 Pro (day 5 min, night 8 min, 4096 px, 256 spp).
- Live at https://matthewsuban-com.vercel.app (matthewsuban.com is still on the old project, see O1).
