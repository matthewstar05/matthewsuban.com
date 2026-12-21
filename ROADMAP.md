# Roadmap

Every idea for the island, broken into numbered tasks and done one at a time. Each task has its own prompt in [`roadmap/`](roadmap/) with the goal, the files involved, the approach, what's out of scope, and how we'll know it's done.

**How to use it:** say "do task 7", "next", or just "work on the roadmap" (any agent: Claude, Codex or Antigravity; the procedure is in [AGENTS.md](AGENTS.md)). Check the board below to see where things stand. A task only becomes ✅ after you've looked at it and said it's good. For a short, plain-language summary of what each finished task changed on the site (and how to undo it), see [STATUS.md](STATUS.md).

**Overnight:** `node scripts/roadmap-runner.mjs` works through the board one task at a time with no one at the keyboard. It switches between Antigravity (Gemini Helium, xhigh) and Codex (GPT-6.2-Sol, xhigh) when one runs out of usage, and waits for the next reset when both have. `--status` shows where it is; `--stop` stops it after the current task. Details are in [AGENTS.md](AGENTS.md#the-overnight-runner).

`⬜ todo` · `🔄 in progress` · `👀 ready for your review` · `✅ done` · `⛔ waiting on something from you` · `💤 parked`

Size is relative effort: **XS** a few lines · **S** one focused change · **M** several files or a new piece · **L** a new system or a large Blender rework · **XL** split it further before starting.
**Bake** = the task changes the island's geometry, so it ends with the ~13-minute Blender lighting bake.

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
| 11 | [Contact: every email address, LinkedIn, résumé](roadmap/11-contact-links.md) | contact mailto links | S | – | email list, LinkedIn | ✅ |
| 12 | [Link preview image for shared links](roadmap/12-og-image.md) | *(found in the repo)* | XS | – | – | ✅ |
| 13 | [Play Voxism in the browser](roadmap/13-play-voxism.md) | Voxism subpage | M | – | – | ✅ |

### Phase 2: photography

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 14 | [Photography view: pick a photo, go back by the tree or a button; album + Instagram links](roadmap/14-photo-navigation.md) | separate pictures, album link | M | maybe | album URL, @mattypops_fuji link | ✅ |
| 15 | [Polaroid photo viewer with zoom and pan](roadmap/15-photo-viewer.md) | single photo zoom | M | – | your 5 favourite photos | ✅ |

### Phase 3: island upgrades (Blender)

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 16 | [Fix-ups: move the mailbox lantern, cottage z-fighting](roadmap/16-fixups.md) | mailbox lamp, z-fighting | S | ✔ | – | ✅ |
| 17 | [Pier that actually meets the island](roadmap/17-pier.md) | bridge connection | S | ✔ | – | ✅ |
| 18 | [Cliffs and rocks: detail, blending, no see-through gaps](roadmap/18-cliffs.md) | rocks below the surface, clipping | L | ✔ | screenshot of the see-through spot | ✅ |
| 19 | [Organic tree: smooth trunk, branch and root joins](roadmap/19-organic-tree.md) | choppy tree joins | L | ✔ | – | ✅ |
| 20 | [Lamp post upgrade](roadmap/20-lamp-posts.md) | upgrade lamp posts | M | ✔ | – | ✅ |
| 21 | [Arcade cabinet upgrade](roadmap/21-arcade-cabinet.md) | upgrade arcade machine | M | ✔ | – | ✅ |
| 22 | [Workshop: computer screen + a lived-in interior](roadmap/22-workshop.md) | workshop aesthetic | M | ✔ | what goes on the screen (optional) | ✅ |
| 23 | [Music corner: music box, guitar and viola](roadmap/23-music-corner.md) | music assets, instruments | M | ✔ | – | ✅ |
| 24 | [Music box plays songs; Spotify link](roadmap/24-music-box-songs.md) | change song, Spotify | S | – | songs, Spotify URL | ✅ |
| 25 | [Chess board replaces the picnic](roadmap/25-chess-board.md) | chess (board) | S | ✔ | – | ✅ |
| 27 | [Swing on the right branch, thicker, vines and string lights](roadmap/27-swing.md) | move the swing | M | ✔ | – | ✅ |
| 28 | [Selene the cat, asleep on the swing](roadmap/28-selene.md) | cat on the swing | L | – | likeness review | ✅ |
| 29 | [Signpost upgrade + island map navigator](roadmap/29-map-navigator.md) | center sign, map | L | ✔ | – | ✅ |

### Phase 4: motion and effects

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 31 | [Windmill whirl on click with a fog trail](roadmap/31-windmill.md) | windmill spin + trail | M | – | – | ✅ |
| 32 | [More visible falling pink petals](roadmap/32-petals.md) | falling petals | S | – | – | ✅ |
| 33 | [Big soft particle clouds](roadmap/33-clouds.md) | clouds as VFX | L | – | – | ✅ |
| 34 | [Performance pass](roadmap/34-performance.md) | performance improvements | M | maybe | – | ✅ |

### Phase 5: new places and games

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 35 | [Accounts: Firebase + Google sign-in for the island](roadmap/35-accounts.md) | (needed by forum, chat) | M | – | optional rules review | ✅ |
| 37 | [Cottage interior: the cozy room](roadmap/37-cottage-interior.md) | house interior | L | ✔ | – | ✅ |
| 38 | [Cottage interior: lofi music, rain and snow](roadmap/38-cottage-ambience.md) | lofi, weather toggles | M | – | lofi tracks (or generated) | ✅ |
| 39 | [Cottage interior: the chatroom](roadmap/39-cottage-chat.md) | chatroom | M | – | – | ✅ |
| 40 | [Cottage door swings open and leads inside](roadmap/40-cottage-door.md) | door opens, enter house | M | ✔ | – | ✅ |
| 26 | [Cottage fragrance cabinet and weightlifting setup](roadmap/26-easter-eggs.md) | [Fragrantica owned shelf](https://www.fragrantica.com/@starlyfe) and public Hevy workouts | L | ✔ (cottage) | owned-shelf copy or screenshots if Fragrantica stays inaccessible; confirmed PRs; prod archive env vars | ✅ |
| 41 | [Chess against "Matthew" (750–800 Elo)](roadmap/41-chess-bot.md) | chess bot | L | – | – | ✅ |
| 42 | [Fishing minigame at the pond](roadmap/42-fishing.md) | fishing minigame | L | – | – | ✅ |
| 43a | [Walk mode: controller, collisions, fall and respawn](roadmap/43-walk-mode.md) | walking around | L | – | third person (explorer spirit proxy) | ✅ |
| 43b | [Walk mode: third-person avatar](roadmap/43-walk-mode.md) → now [task 63](roadmap/63-walk-mode-cat.md) | walking around | M | – | – | 💤 |
| 44 | [Diary pages for the journal](roadmap/44-diary.md) | writing → diary (low priority) | M | – | – | ✅ |
| 36 | [The 90s forum: posts, replies, your blog](roadmap/36-forum.md) | forum subpage | L | – | – | ✅ |

### Phase 6: cottage and island refresh

| # | Task | From your list | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 45 | [Island and cottage thresholds](roadmap/45-thresholds.md) | December site refresh | L | ✔ | – | ✅ |
| 46 | [Cottage cutaway and furnishings](roadmap/46-cottage-cutaway.md) | December site refresh | L | ✔ | – | ✅ |
| 47 | [Complete Hevy viewer](roadmap/47-hevy-profile.md) | December site refresh | L | – | Complete owner export when available | ✅ |
| 48 | [Pond rhythm and island notifications](roadmap/48-pond-rhythm.md) | December site refresh | L | – | – | ✅ |
| 49 | [Map opening and gallery links](roadmap/49-map-and-gallery.md) | December site refresh | S | – | – | ✅ |
| 50 | [Island Google profile and game records](roadmap/50-island-profile.md) | December site refresh | L | – | – | ✅ |
| 51 | [The cottage as an open L, with a kitchen and a study desk](roadmap/51-cottage-l-redesign.md) | Virtual Cottage 2 reshape | L | ✔ | – | ✅ |

### Phase 7: the December 10 notes
From your notes of Dec 8–10: the cottage cleaned up and decorated, music on both sides of the door, a live chat by the fire, walk mode made solid, and the fragrance cabinet rebuilt around your real bottles.

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 52 | [Menus: ☰ always top right, cottage ↔ island in the menu, secrets in the menu, the forum for admins](roadmap/52-menus-and-forum-gate.md) | hamburger buttons, secrets away, forum admin-only | M | – | – | ✅ |
| 53 | [Cottage cards: a close button you can see; Esc back to the whole cottage](roadmap/53-cottage-close-and-escape.md) | X button, esc in studio/apothecary | S | – | – | ✅ |
| 54 | [The lifting log: facing into the house, the journal first, "Flagged by Hevy" off](roadmap/54-lifting-log-facing-in.md) | lifting log angle, title, subtitle, Flagged by Hevy | S | – | – | ✅ |
| 55 | [The living room: the study desk and the bookshelf; the studio beam comes down](roadmap/55-living-room-desk-and-shelf.md) | disable interactables, beam, Study Desk, bookshelf view | M | ✔ | – | ✅ |
| 56 | [A Christmas tree with warm lights](roadmap/56-christmas-tree.md) | christmas tree | L | ✔ | – | ✅ |
| 57 | [Cottage sky: windows match the night outside, a deeper indigo, real snow](roadmap/57-cottage-sky-and-snow.md) | window brightness, darker indigo, realistic snow | M | – | – | ✅ |
| 58 | [Island music: your MP3s, an opening track, a shuffled playlist and a little player](roadmap/58-island-playlist.md) | mp3 upload, playlist, music controls | L | – | the MP3s (works with the island's own tunes until then) | ✅ |
| 59 | [Cottage music: the Lofi Girl stream, the same player with volume, quiet ambience](roadmap/59-cottage-lofi-girl.md) | lofi girl stream, ambient off, volume | M | – | – | ✅ |
| 60 | [Cottage live chat: a cozy fireside chat column with its whole history](roadmap/60-cottage-live-chat.md) | vertical live chat, scroll back | L | – | – | ✅ |
| 61 | [About: the cottage door invites you in](roadmap/61-door-invite.md) | door blink indicator | S | – | – | ✅ |
| 62 | [Walk mode: a steady camera, smooth collisions, a reliable door, highlights](roadmap/62-walk-mode-steady.md) | rubber banding, collisions, step-inside freeze, highlight | L | – | – | ✅ |
| 63 | [Walk mode: you play as a ginger cat](roadmap/63-walk-mode-cat.md) | cat walk character (was 43b) | L | – | – | ✅ |
| 64 | [Fragrance cabinet: your real bottles, a detail panel and a browsable collection](roadmap/64-fragrance-cabinet.md) | all 42 owned bottles, notes/MSRP details, collection list | L | ✔ | optional personal ratings, ranking and notes | ✅ |

### Phase 8: the December 12 notes
From your December 12 feedback: bringing back the island music player across views, sunrise and sunset lighting with glowing lamps, keeping cottage snow outdoors, lifting log polaroids with zoom, Animal Crossing fishing cues and precision timing, and wishing-tree / doorway polish (tree polaroids fit + lighting, wind-chime post + lights, cottage door bottom fix).

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 65 | [Island music controls: visible back from the cottage and across views, matching the cottage player with light and dark mode](roadmap/65-island-music-controls.md) | music controls gone in island view, cottage aesthetic w/ light & dark mode | S | – | – | ✅ |
| 66 | [Sunrise (4 am–10 am) and sunset (4 pm–7 pm) island variants with glowing lamps and dominant-daytime toggle](roadmap/66-sunrise-sunset-variants.md) | sunrise/sunset variants keeping island lighting glowing, light/dark toggle | M | – | – | ✅ |
| 67 | [Keep cottage snowfall outside the house](roadmap/67-cottage-snow-outdoors.md) | fix snow particles over the house / living room | S | – | – | ✅ |
| 68 | [Lifting log polaroid gallery frames with hover expand and zoomable photo viewer](roadmap/68-lifting-polaroid-gallery.md) | lifting log polaroid picture frames, hover expand, click to zoom | M | – | – | ✅ |
| 69 | [Fishing: Animal Crossing-style fish approach indicators and tiered timing intervals](roadmap/69-fishing-approach-and-intervals.md) | Perfect/Good/OK center intervals, harder fish smaller window + mostly perfects, AC fish approach cues | L | – | – | ✅ |
| 70 | [3D tree polaroids: aspect fit without stretching and warm tree lighting](roadmap/70-polaroids-fit-and-lighting.md) | 3D polaroids fit instead of stretched, lighting near tree polaroids | M | ✔ (72) | – | ✅ |
| 71 | [Tree wind chime: mount on a tree-fixed post with hanging lights](roadmap/71-tree-chime-post-and-lights.md) | fix chime clipping into tree, post fixed into tree with chime + lights | M | ✔ (72) | – | ✅ |
| 72 | [Cottage door: clear the dark seam along the door frame bottom and door leaf](roadmap/72-cottage-door-dark-seam.md) | fix black/dark spot along bottom of door frame & door when opening + unified bake | S | ✔ | – | ✅ |

### Phase 9: the December 12 afternoon notes
More updates from your notes: isolating fragrance-cabinet bottle hover from the whole cabinet, tufting island grass when tapped, UI particles + all-green tiers + hidden fixed window for fishing, finishing the 42-bottle MSRP/pyramid metadata search, an admin editor inside the site for books and fragrances, and turning "The Arcade" into a minigame deck (moving Game dev to Projects) starting with Corpus- and Grineer-style 45-second hacking blitzes.

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 73 | [Fragrance cabinet: isolate bottle hover from the whole cabinet](roadmap/73-cabinet-bottle-hover-isolation.md) | hovering a bottle shouldn't highlight the whole cabinet | XS | – | – | ✅ |
| 74 | [Island grass: tuft the grass when tapping or clicking a grass area](roadmap/74-grass-tufts-on-tap.md) | tap in a grass area to tuft the grass | S | – | – | ✅ |
| 75 | [Fishing UI: Perfect particles, all-green hit tiers, and fixed hidden timing window](roadmap/75-fishing-perfect-particles-and-hidden-window.md) | Perfect UI particles, all-green tiers, fixed hidden window ("fish got away") | S | – | – | ✅ |
| 76 | [Fragrance collection: fill missing MSRP prices, sizes, years, and note pyramids via search](roadmap/76-fragrance-collection-metadata-search.md) | finish updating fragrance info via search (missing MSRPs/pyramids) | M | – | – | ✅ |
| 77 | [In-site admin editor for Books and Fragrances](roadmap/77-admin-books-and-fragrances-editor.md) | signed-in admin editor for books + fragrance prices, sizes, /10 ratings & reviews | L | – | – | ✅ |
| 78 | [The Arcade deck and Hex Matrix](roadmap/78-the-arcade-deck-and-hex-cipher.md) | The Arcade map landmark, games in Projects, 45-second hex puzzle | L | – | – | ✅ |
| 79 | [The Arcade: Rotary Lock (WIP, admin only)](roadmap/79-the-arcade-rotary-lock.md) | 45-second timing game, pin ejection, faster and reversing sweeps | M | – | – | ✅ |

### Phase 10: the December 14–16 notes · quick fixes and polish
From your notes of Dec 14–16. The things that feel broken or laggy today come first, then small pieces of polish. All code only.

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 80 | [Fishing feel: strike on the press, a 1–10 s wait for a bite, no "cast here" at the pond](roadmap/80-fishing-feel.md) | hit on down-press, waiting period before a bite, "pond: cast here" | S | – | – | ✅ |
| 81 | [Walk mode: the camera stays back, and Selene no longer locks the screen](roadmap/81-walk-mode-camera-and-selene.md) | cat camera too zoomed in, Selene soft lock | M | – | – | ✅ |
| 82 | [Cottage snow: round flakes indoors, never stretched](roadmap/82-cottage-snow-round.md) | stretched snow indoors | S | – | – | ✅ |
| 83 | [Entering the cottage: the door always opens, and the screen never freezes](roadmap/83-cottage-entry-reliable.md) | door animation skipped, freeze on entering | M | – | – | ✅ |
| 84 | ["Currently based in", and the Arcade's description for the admin only](roadmap/84-small-words.md) | about me wording, arcade description | XS | – | – | ✅ |
| 85 | [Music: a scrubbable progress bar on the island; LIVE and a steady size on the cottage radio](roadmap/85-music-progress-and-live.md) | progress bar, live indicator, radio size | S | – | – | ✅ |
| 86 | [Book page: synopsis open, Goodreads in its label, your rating always, reviews only when written, no overlap](roadmap/86-book-page-polish.md) | read more, Goodreads link, Matthew's rating, review, overlap | S | – | – | ✅ |
| 87 | [Bookshelf: genre tags, and every book loaded before you open it](roadmap/87-bookshelf-genres-and-preload.md) | genre tags, buffer the bookshelf | M | – | – | ✅ |
| 88 | [Fragrance cabinet on phones: the bottle panel shows everything](roadmap/88-fragrance-cabinet-phones.md) | mobile bottle info missing | S | – | – | ✅ |
| 89 | [Polaroids: swipe down to put them away on phones](roadmap/89-polaroid-swipe-down.md) | swipe down polaroids (photography, gym) | S | – | – | ✅ |
| 90 | [Fireside chat: an unread count on the › arrow](roadmap/90-chat-unread-on-arrow.md) | red notification bubble | XS | – | – | ✅ |
| 91 | [Garden beds without grass blades](roadmap/91-garden-beds-no-grass.md) | grass on the crops | S | maybe | – | ✅ |
| 92 | [The cottage by day: a blue sky](roadmap/92-cottage-day-blue-sky.md) | day cottage blue sky | S | – | – | ✅ |
| 93 | [The day/night bubble opens into four times of day](roadmap/93-time-of-day-selector.md) | 4-time selector | S | – | – | ✅ |

### Phase 11: lifting, photography and the grove

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 94 | [Lifting log: Statistics, with a 30-day vs all-time hexagon](roadmap/94-lifting-statistics-hexagon.md) | muscle distribution → statistics, hexagon | M | – | – | ✅ |
| 95 | [Personal records as multiples of bodyweight](roadmap/95-prs-bodyweight-multiples.md) | bw mult on PRs | S | – | your bodyweight (entered on the site) | ✅ |
| 96 | [Photography: a full-screen wall of floating polaroids](roadmap/96-photography-wall.md) | expand button, more polaroids | M | – | – | ✅ |
| 97 | [The Creative Grove: a better title and icons](roadmap/97-grove-title-and-icons.md) | better creative tree title and logos | M | – | – | ✅ |

### Phase 12: saves and sign-in
The foundation for everything with currencies: one save per visitor that a server checks, so the leaderboards can be trusted and nobody loses progress by signing in.

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 98 | [One save for every visitor, with a server-checked wallet](roadmap/98-save-and-wallet.md) | keep progress on sign-in, can't abuse | L | – | – | ✅ |
| 99 | [Signing in keeps your progress: pick a save only when there's a real choice](roadmap/99-save-choice-on-sign-in.md) | BTD6-esque cloud/local choice, animations | M | – | – | ✅ |
| 100 | [First visit: a small "save your progress" nudge](roadmap/100-sign-in-nudge.md) | recommend a sign-in | S | – | – | ✅ |

### Phase 13: the fishing overhaul

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 101 | [A pond of 100+ fish: 2★ to 6★, seasons, times of day and pixel-art sprites](roadmap/101-fish-catalogue.md) | 100+ fish, rarities, seasonal fish, pixel art | L | – | – | ✅ |
| 102 | [The tackle shack: inventory, shop, journal, stats and pearls](roadmap/102-tackle-shack.md) | fishing home base, selling by size, bait, prices by time and season | L | – | – | ✅ |
| 103 | [Five rods, from the Cloud Catcher up, each with its own bobber](roadmap/103-fishing-rods.md) | rod upgrades | M | – | – | ✅ |

### Phase 14: currencies and starlights

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 104 | [Pearls and starlights at the top right](roadmap/104-currency-counter.md) | currency counter | M | – | – | ✅ |
| 105 | [Starlights for visiting, staying in the cottage, chess and fishing](roadmap/105-starlights-everyday.md) | daily starlights, cottage time, chess, fishing | M | – | – | ✅ |
| 106 | [Starlights to find: stars on the island, starbits in the sky, presents under the tree](roadmap/106-starlights-to-find.md) | island stars, sky starbits, presents | L | – | – | ✅ |
| 107 | [Leaderboards for starlights and pearls](roadmap/107-leaderboards.md) | leaderboards | M | – | – | ✅ |
| 108 | [Pearls to starlights, once the shop is bought out](roadmap/108-pearl-exchange.md) | pearls → starlights | S | – | – | ✅ |

### Phase 15: accounts and admin

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 109 | [Settings and account as an overlay on the island and in the cottage](roadmap/109-settings-account-overlay.md) | settings/account overlay | L | – | – | ✅ |
| 110 | [Upload a profile picture and fit it in a circle](roadmap/110-profile-picture-upload.md) | pfp upload + circle editor, no links | M | – | – | ✅ |
| 111 | [A prettier account overview around your picture](roadmap/111-account-overview.md) | aesthetic account overview, ▾ in the bubble | M | – | – | ✅ |
| 112 | [Edit any of the site's words in place, as the admin](roadmap/112-admin-text-editing.md) | edit static text as admin | L | – | – | ✅ |

### Phase 16: the cottage's right side, and finding things

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 113 | [The cottage's right side: a to-do list, a pomodoro timer and the ambient controls](roadmap/113-cottage-right-panel.md) | to-do list, pomodoro, ambient controls, swipe down | L | – | – | ✅ |
| 114 | [Pictures in the fireside chat](roadmap/114-chat-image-attachments.md) | chat attachments | M | – | – | ✅ |
| 115 | [A small "!" on things you haven't tried yet](roadmap/115-new-things-markers.md) | "!" on new interactables, arrow bumps | M | – | parked 2026-12-19 (taken out of the release) | 💤 |
| 116 | [The cottage sways gently when you're idle](roadmap/116-cottage-idle-sway.md) | idle fan rotation | S | – | – | ✅ |

### Phase 17: the island in Blender
Two island changes, one bake at the end (like tasks 70–72).

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 117 | [A fuller wishing tree, with hanging vines and lights along the leaves](roadmap/117-fuller-wishing-tree.md) | more leaves, vines, christmas lights | L | ✔ (baked in 118) | – | ✅ |
| 118 | [The music box clicks on its own, apart from the stump](roadmap/118-music-box-hitbox.md) | separate the music box hitbox | S | ✔ | – | ✅ |

### Phase 18: redesigns and experiments

| # | Task | From your notes | Size | Bake | Needs from you | Status |
|---|---|---|---|---|---|---|
| 119 | [The simple version becomes a professional site](roadmap/119-professional-site.md) | complete redesign of the simple version, island icon | L | – | – | ✅ |
| 120 | [The prodev., portfolio. and pro. subdomains](roadmap/120-subdomains.md) | pro / prodev / portfolio subdomains | M | – | – | ⬜ |
| 121 | [Fragrance bottles that look real: a three-bottle prototype](roadmap/121-bottle-glass-prototype.md) | near-photorealistic bottles | L | – | parked 2026-12-19 (taken out of the release) | 💤 |
| 122 | [Real-looking glass for every bottle](roadmap/122-bottle-glass-rollout.md) | near-photorealistic bottles | L | – | parked with 121 (2026-12-19) | 💤 |

### Ideas for later
Things from your notes you asked to keep as notes, not tasks. When one becomes a task, it gets a number and a prompt like the rest. Agents never start these on their own.

- **A second island.**
- **A bedroom and a spa** in the cottage.
- **The study desk as a little computer** (an emulator, "meowOS"). Just an idea.
- **Chat rooms** for the fireside chat.
- **Fishing catch types** that scale with difficulty.
- **An island map redesign.**
- **The windmill:** spin it 10× fast for sparkles, a reward and a cooldown.
- **New island accounts:** log them, private messaging, emails to the user.
- **An idle game in the arcade** with a third, idle currency.

### Outside the repo
Account and domain chores. I can walk you through them, but they happen in your accounts, not in code.

| # | Task | Status |
|---|---|---|
| O1 | Point matthewsuban.com at the island project (`matthewsuban-com`, with `/photography` redirecting to `vercel-msweb.vercel.app/photography`). | ✅ |
| O2 | Email forwarding for `@matthewsuban.com` (`me@` → your inbox). Your DNS is on Vercel, so use a forwarder such as ImprovMX or Forward Email plus their MX/TXT records. **Must be working before task 11 publishes `me@`.** | ⬜ |
| O3 | Auto-archive the emails you mentioned ("starployment sort checs"). I need a clarification first: which sender, and archive everything or only some? | ⛔ |
| O4 | ~~Turn on a Firestore TTL policy for `chatMessages.expiresAt`, so cottage chat messages are deleted after an hour (task 60).~~ No longer needed: on 2026-12-10 the chat became persistent, with scroll-back. | – |
| O5 | Google sign-in says "the island" instead of the project name. Two places, both in your accounts: (1) Google Cloud console for project `msweb-29031` → Google Auth Platform → Branding → App name "the island" (plus logo and the privacy-policy link https://matthewsuban.com/privacy/; a name change may need Google's re-verification). (2) The account chooser's "to continue to msweb-29031.firebaseapp.com" line only changes with a custom auth domain: `authDomain` = `matthewsuban.com`, with `/__/auth/*` proxied to Firebase and the new redirect URI added to the OAuth client. Step 2 can be its own task if you want it. | ⬜ |
| O6 | Add `prodev.matthewsuban.com`, `portfolio.matthewsuban.com` and `pro.matthewsuban.com` to the `matthewsuban-com` Vercel project (DNS is already on Vercel). Matthew OK'd Claude adding them once task 120 is approved (2026-12-19). | ⬜ |

## Why this order

1. **Foundations first.** Task 1 gives every later task real before/after screenshots and frame-rate numbers instead of "looks fine to me". Task 2 has to land before the first re-bake: the model and lighting are cached for a year, so without it returning visitors would keep the old island. Task 3 decides how the HUD, menu and every panel must behave on phones, so it comes before any of them.
2. **Quick wins next.** They're code-only, low-risk, and fix things you see every visit. Voxism sits here because it's high value and fully separate from the island.
3. **Photography** is self-contained panel and camera work that doesn't need a bake.
4. **Blender upgrades** each end in a bake, ordered from smallest to largest. Fixes come before new assets, because the cliff and tree rework changes what later props sit on. The swing comes before Selene, and the signpost comes before the map that opens from it.
5. **Effects** come after the geometry they sit on, followed by a dedicated performance pass. Clouds, petals and trails are the frame-rate risks, so the pass comes right after them.
6. **New places and games** are the biggest pieces. Most of them live on their own pages, so they don't slow the island down. Accounts come first because the forum and chat both need sign-in. The cottage interior and entry come before the fragrance cabinet and weightlifting setup. The forum is last on the board.

7. **The December 10 notes** run from quick to large. The menus, the close button and the lifting card come first (small, code only). The two cottage bakes come next, back to back: the living room clean-up takes the beam down, then the Christmas tree stands where it was. The sky and snow follow; they're code only. The island's music player comes before the cottage's, which reuses it, and the chat sits above that player, so it comes after both. Walk mode's fixes come before its cat, so each can be judged on its own. The fragrance cabinet is last: it's the largest, and it depends on reading your Fragrantica shelf.
8. **The December 12 notes** run code-only fixes first (`65`–`69`: music dock restoration, sunrise/sunset lighting, cottage snow boundary, lifting polaroid viewer, fishing cues and intervals), then the three island Blender updates (`70`–`72`: polaroids fit + lighting, chime post + lights, cottage door bottom fix) tested via fast preview renders and finished with one unified 4K island bake + `npm run optimize`.
9. **The December 12 afternoon notes** tackle the three fast UX/rendering fixes first (`73` bottle hover isolation, `74` grass tap tufts, `75` fishing UI particles + all-green tiers + hidden fixed window), then complete the 42-bottle dataset (`76`) so the in-site Books & Fragrances admin editor (`77`) starts from full MSRP/pyramid coverage and supports price/size overrides cleanly, and finally turn "The Arcade" into a lazy-loaded minigame deck (moving Game dev into Projects and launching **Hex Matrix**, `78`) followed by **Rotary Lock** (`79`).
10. **The December 14–16 notes** start with what feels broken: fishing input lag, walk mode's camera and soft lock, stretched snow, the door and the freeze (`80`–`83`). Small polish follows (`84`–`93`), then the lifting log, photography and the grove (`94`–`97`). The currency features need one trustworthy save first (`98`): a server checks every pearl and starlight, so leaderboards can't be faked and signing in never loses progress. The save choice and the sign-in nudge build on it (`99`, `100`). Fishing comes next (`101`–`103`), because pearls come from selling fish. The counter, starlights and leaderboards come after (`104`–`108`), once there is something to count. Accounts and admin editing follow (`109`–`112`): the overlay is built first, so the picture upload and the new overview go straight into it. Then the cottage's right side, and the "!" markers that point to it (`113`–`116`). The two island Blender changes share one bake (`117`–`118`). The two redesigns that need your answers or your eye come last (`119`–`122`).

## Rules every task follows

**Scope.** One task at a time, and only what its prompt says. Anything else I notice goes to the parking lot below, not into the change. If the prompt turns out to be wrong about the code, I stop and say so instead of improvising. *In an unattended run* (nobody to ask), I find where the code really is, note the difference in the task's Log and carry on, as long as the goal is still clear. If the goal itself is unclear, or the task needs something only you can give, it goes to ⛔ with the question written down, and I move to the next task. [AGENTS.md](AGENTS.md) has the full procedure, including what an agent never does on its own.

**Fit the codebase.**
- All words, links and media go in `src/content.ts`. Panels are built in `src/ui/panels.ts`. Anything shown in a panel also shows on the simple page (`#/simple`), which is the fallback for no-WebGL and for search engines.
- Island geometry changes only through `blender/` scripts, never by hand-editing the GLB. Coordinates live in `blender/lib/layout.py`. The web app finds objects by the naming contract at the top of `blender/lib/props.py` (`hotspot`, `glow`, `sway`, `spin`, `Slot_*`, `View_*`/`Look_*`, `Lantern_*`, …).
- New per-frame behaviour is a `System` registered with `exp.add()`. Shared shader values live in `G` (`src/core/globals.ts`); change their `.value`, never replace them.
- Every new effect has a low-quality path in `src/core/quality.ts` (cheaper or off on `low`) and respects reduced motion (`exp.reducedMotion`).
- New subpages (Voxism, forum, cottage interior) are separate Vite pages, so the island's own bundle doesn't grow.
- Pearls, starlights, inventory and claims change only through `/api/save` (task 98).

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

- **Forum privacy (task 52):** the admin-only forum is a front-end gate. Firestore rules still let anyone read posts; hiding them needs a rules change and a deploy.
- **Music upload from the browser (task 58):** an admin upload on /account/ would need file storage (Firebase Storage needs the Blaze plan; Vercel Blob is the other option). `npm run add-song` covers it for now.
- **Lofi Girl's video on the desk laptop (task 59):** a CSS3D overlay could show the live stream on the laptop screen.
- **Who's in the cottage (task 60):** presence needs a heartbeat write per visitor and a rules change.
- **Fragrance notes from the browser (task 64):** → task 77 (scheduled in Phase 9 alongside Books editing and price/size overrides).
- **Snow settling on the roof and sills (task 57):** would need a bake per weather.
- **Desktop overview music dock vs hint pill (noticed in task 80):** on a `1440×900` overview screenshot, the bottom-left music player slightly overlaps the left end of the `drag to look around` hint pill.
- **QA `firstLoadTransferMB` vs opening MP3 (noticed in task 80):** the 3.4 MB opening track (`public/music/island/the-wind-still-carries-your-scent-f4e17261.mp3`) can finish inside the intro window, pushing QA's `firstLoadTransferMB` from ~5.3 MB to ~8.6 MB.
- **Selene's walk-mode badge anchor and wake label (noticed in task 81):** `targetPosition('selene')` uses `hotspot.center` `(0, 0, 0)` so the floating prompt falls back above the ginger cat instead of Selene, and its hint still reads `"shh, she's sleeping"` while she wakes.
- **Fireside chat muted text contrast (noticed in task 92):** `.fireside-root`'s `--fs-soft` (`#7a7183`) on `#fffaf0` measures `4.47:1`, just under WCAG AA `4.5:1`.
- **Cottage reduced-motion fade delay (noticed in task 92):** `cottage.css` zeroes `transition-duration` under `prefers-reduced-motion` but leaves `.hud` / `.room-nav`'s `0.6s` `transition-delay`.
- **Cottage four-time selector (from task 93):** matching expanding `sunrise` / `daytime` / `sunset` / `night` picker for `#time` in `cottage/index.html:44`.
- **Simple-page lifting log active tab pill (noticed in task 94):** `liftingCard.css` styles `.lift-tabs button[aria-selected='true']` with `--picked` and `--picked-ring`, which are only defined in `cottage.css`, so the selected tab on `#/simple` has no pill fill.
- **Simple-page masonry caption contrast at night (noticed in task 97):** `.simple .masonry figure` keeps a white background in night mode while caption ink switches to light `--ink` / `--ink-soft`. *(Resolved in task 119's redesigned professional site.)*
- **`/account/` horizontal overflow in `test-prs-bodyweight.mjs` (noticed in task 119):** `account-admin: horizontal doc overflow` failed on `/account/` before the script reached `#/simple`.
- **`test-admin-only-links.mjs` single `403` console message (noticed in task 119):** all 3 visibility assertions passed on the island and `#/simple`, and `#/simple` alone returned zero errors; check the island photography panel's guest/visitor requests under the emulator.
- **`scripts/test-island-profile.mjs` stops at "Secrets found: 1 of 5. View list":** the cottage button it waits for isn't found under that name any more. The same line fails on `6a83b2a`, before the 2026-12-20 starlights change, so the test needs updating.

## Baseline (2026-12-03, commit `a733037`)
- Typecheck and build pass. JS bundle 900 KB (242 KB gzipped). CSS 13 KB.
- `island.glb` 2.74 MB, `lightmap_day.webp` 2.10 MB, `lightmap_night.webp` 1.82 MB.
- 127 meshes, 73.6k baked triangles. Grass up to 15k clumps on the high tier.
- Full bake: about 13 minutes on an M4 Pro (day 5 min, night 8 min, 4096 px, 256 spp).
- Live at https://matthewsuban.com (and https://matthewsuban-com.vercel.app).
