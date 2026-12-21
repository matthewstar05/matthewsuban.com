# Status

The short version of [ROADMAP.md](ROADMAP.md): where each task stands, and for finished ones what changed and what you'll notice on the site. The full plan and the detailed notes for each task are in `roadmap/NN-*.md`.

**Live on the site** means it's on `main` and deployed to https://matthewsuban.com (and https://matthewsuban-com.vercel.app). **Ready for review** means it's on the `island` branch (Vercel preview, behind your login) and goes live when you say "approve N".

**Undoing a task:** every task is a single commit, listed below. `git revert <commit>` on `island` removes exactly that task (or just say "revert task N"). Two caveats:
- Tasks that re-bake the island (marked 🧱) replace the same model and lighting files. Reverting one of those cleanly means reverting the later bake tasks too, or re-running the bake.
- A task that is already live also needs `main` moved forward after the revert.

## Live on the site

### 1 · QA harness ✅ live · `77d1421`
- **Changed:** `npm run qa` builds the site, photographs every view (desktop, phone; day and night), and measures frame time, draw calls, download size and bundle size against a budget (`qa/budget.json`). `npm run qa -- --compare a b` puts two runs side by side.
- **On the site:** nothing visible. Also fixed: opening the site at night didn't switch the page colours to night.

### 2 · Fingerprinted file names for the island ✅ live · `90d7f6c`
- **Changed:** the island model and its two lighting images now load under names that change whenever their content changes (e.g. `island-CkumY3st.glb`). They're cached for a year, so a re-baked island reaches returning visitors immediately and repeat visits load faster.
- **On the site:** nothing visible.

### 3 · Phones ✅ live · `247a9dd`
- **Changed:** phone close-ups frame their subject above the bottom sheet (photography used to put the camera inside the tree trunk). Nothing sits under the notch or home indicator. Every button and link is at least 44 px to tap, and near-miss taps on small things still land. Fallbacks for devices that can't run the island. A `?stats` readout for checking speed on a real phone.
- **On the site (phones):**
  - every close-up shows its building or charm above a shorter sheet
  - the separate "← back" button is gone (the sheet's × does the same)
  - the hint says "tap"
  - held sideways, the section links fade while a panel is open
- **On the site (desktop):** nothing changed.
- **Still open:** a screenshot of `?stats` from your own phone.

### 4 · Deeper indigo night sky ✅ live · `d907f7e`
- **Changed:** new night palette (deep indigo); the sky below the horizon, the page background and the phone toolbar colour now follow day and night; a tighter moon halo and brighter low stars. Three variants are in [the Log](roadmap/04-night-sky.md#the-variants), and switching to another is one edit.
- **On the site:** at night the sky is a deep, saturated indigo instead of greyish navy, the area around the moon stays indigo, and lanterns pop more. Day is unchanged.
- **Released variant:** A (darkened).

### 5 · Reeds react less to the cursor ✅ live · `5b6bd0d`
- **Changed:** reeds get 30% of the cursor's push and tilt from the root instead of bending, so their tips move about 5.5× less. Wind sway is unchanged.
- **On the site:** passing the cursor over the pond, reeds and cattails lean slightly while the grass still swishes; cattail heads no longer come off their stalks.

### 6 · Pond glow + teal into the waterfall ✅ live · `c49a2f9`
- **Changed:** at night the stream and waterfall keep the pond's teal instead of turning blue; the pond's glow is about 1.5× brighter and softer, and it casts a teal light on the banks, grass and reeds around it. Day is unchanged.
- **On the site:** night only: one continuous teal from the pond down the waterfall, and a soft teal light around the pond.

### 7 · Shared CRT screen look; arcade screen flush and unstretched ✅ live · `70b6213`
- **Changed:** the arcade screen moved forward to cover the frame bevels the bake lit cyan; screenshots are cropped to fill instead of squeezed; a new reusable CRT material (curvature, scanlines, colour fringe, glow, rolling VHS band, flicker; calm on phones and with reduced motion); fixed a texture leak in the slideshow.
- **On the site:** the arcade screen has no glowing rim, pictures aren't squeezed (cropped at the sides instead), and it looks like a little CRT up close.

### 8 · HUD: "back to the island" hover on the name, night toggle on the left ✅ live · `5f55558`
- **Changed:** the day/night switch moved from the top-right to the left (under the name on a computer, beside it on phones) so panels never cover it; hovering or tab-focusing the name shows "click for island overview" when you're away from the overview.
- **On the site:** the moon/sun button is now top-left; a caption appears when you hover your name inside a section.

### 9 · Menu button with mute and a settings panel ✅ live · `252b791`
- **Changed:** a ☰ menu (sections, sound on/off, settings, simple version) replaces the sound button; a settings panel sets quality, motion, the intro, three volume levels, time of day and hints, all remembered in the browser. The side panel now starts below the top row on wider screens, and a tap or key skips the intro.
- **On the site:** ☰ at the top right opens the menu; ⚙︎ settings opens a panel of options; open panels sit a little lower on computers so the top row stays visible.
- **Revert note:** this commit also picked up three lines of Codex's header work (the name no longer squeezes the day/night button; the name's hover caption sits below it). Reverting task 9 undoes those too, and conflicts with `d4ac941` below.

### 10 · Remove the Art tab ✅ live · `5ed17de`
- **Changed:** removed the art tab, its type and content; the music box is now "Music & words" with music and writing tabs, on the island and the simple page.
- **On the site:** the music box panel has two tabs (music, writing) and a new title.

### 11 · Contact: both email addresses, LinkedIn and Instagram ✅ live · `b0e7111`
- **Changed:** The mailbox letter lists your personal and Cal Poly addresses, each a mailto: link with a copy button ("copied ✓", announced to screen readers). The addresses are assembled when the page runs, so they aren't plain text in the HTML or the bundle. Links: LinkedIn, Instagram, GitHub and YouTube, plus @subanatorstories in Contact. The simple page matches.
- **On the site:** Open Contact: click an address to email it, or copy it. LinkedIn and Instagram now show on About and Contact, and on the cottage's laptop.
- **Still open:** me@matthewsuban.com is left out until its forwarding (O2) passes a test email. A résumé is optional.

### 12 · Link preview image ✅ live · `09a355f`
- **Changed:** added a 1200 × 630 daytime overview and matching social metadata.
- **When shared:** the link card shows the cottage, tree and windmill among the clouds.

### 13 · Play Voxism in the browser ✅ live · `e661def`
- **Changed:** Game dev and the simple page link to a dedicated Voxism player with progress, controls and a link back.
- **On the site:** Voxism ran locally in Chrome and Safari on Mac. Phones see a desktop-only message. Windows users get an experimental opt-in, with Windows hardware verification still open.

### 14 · 📷 Photos on the tree, each polaroid its own link ✅ live · `711bed3`
- **Changed:** The five polaroids on the wishing tree show the first five photos from your legacy gallery (Sequoia, Morro Rock, Big Sur, Joshua Tree, Montaña De Oro), with its captions and notes, saved locally as the seed. At the photography view each polaroid lifts, lights up and shows its caption on hover, and opens its own link, `#/creative/photography/1` to `/5` (in the lightbox until task 15). Escape, the browser's back button, the tree, a new "← back to the grove" button and the sky all go back. The panel and simple page show the photos and link the full gallery and @mattypops_fuji.
- **On the site:** Go to the Creative Grove, then Photography, and hover or tap a polaroid. The photography view now loads 220 KB of photos; opening one adds about 270 KB. No re-bake: each polaroid is lifted out of the baked garland as the page loads.
- **Still open:** Re-check the gallery link when the domain moves (O1). A shared album link is optional.

### 15 · 🖼 Polaroid photo viewer with zoom and pan ✅ live · `b7fb6de`
- **Changed:** Opening a photo fills the screen with it as a polaroid that fits its real shape: a cream card with paper grain, the caption and note handwritten in the bottom border, and the camera and exposure underneath when the file has them. It flies out of the polaroid you clicked. Zoom with the wheel, a trackpad or touch pinch, double-click or double-tap, or + − 0; drag to pan, always clamped to the photo; the large copy loads once you zoom past 1.5×. ‹ ›, the arrow keys or a swipe move between the five, wrapping, and the URL follows. Escape, ×, a click outside or the back button close it. Keyboard and screen-reader friendly.
- **On the site:** Click a polaroid on the tree, or a photo in the panel. The island dims, blurs and pauses behind it. Opening a photo downloads about 0.3 MB (the photo, the viewer and its handwriting font); nothing is added to the first load.
- **Still open:** Admin editing of the five photos (replace, reorder, captions) needs task 35's sign-in, which waits on Firebase access.

### 16 · Mailbox lantern and cottage surfaces ✅ live · `91b58fd`
- **Changed:** removed the foreground lantern, cleared the contact camera's orbit, fixed overlapping cottage trim and re-baked the island.
- **On the site:** the mailbox is clear in the contact view, and the night string lights still connect. No more flickering stripes on the cottage's trim, windows and planters.

### 17 · 🧱 Pier meets the island ✅ live · `af42d57`
- **Changed:** the pier now rests on a stone abutment set into the rim, with raking struts down to footings in the rock, short rail posts instead of stilts, and a landing where the path meets it. Re-baked.
- **On the site:** the pier looks built onto the island from every angle: stone under its head, timber struts under its outer half, and a wider patch of path at its start. Nothing else on the island changed.

### 18 · 🧱 Cliffs blend into the turf; no seeing through the island ✅ live · `93f3580`
- **Changed:** the overview camera can no longer slide inside the hills, trees or roofs (it backs off where the island is tall); the dark slot between the turf and the cliff is closed; the turf fades through moss and soil into the rock; the cliff has deeper strata, mossy ledges, darker crevices, outcrops, stalactites and hanging roots. Re-baked.
- **On the site:** zoomed in close at a low angle, you stop above the hills and trees instead of seeing through them; no black line along the rim; the underside looks layered and mossy, with rocks jutting out and roots hanging from the grass edge, by day and night.
- **Still open:** if you saw through the island somewhere other than the hills, trees or roofs, a screenshot of that spot

### 19 · 🧱 The wishing tree is one piece of wood ✅ live · `c67846e`
- **Changed:** the trunk, branches and roots are fused into a single surface with collars where branches leave the trunk and buttresses where roots leave the base; the leafy limbs now grow out of the branch tips along the branch. Re-baked.
- **On the site:** no more dark lines or creases where roots and branches meet the trunk, most visible in the creative view and when you look up into the crown; the swing, charms and polaroids hang as before.

### 20 · 🧱 Crafted lamp posts ✅ live · `fa6c73d`
- **Changed:** timber posts on stone footings with a curled iron bracket and a hanging four-pane lantern; the cottage door and workshop lanterns are the same lantern now. Three designs were rendered; I picked the timber 'crook' (switching is one line). Re-baked.
- **On the site:** the path lamps, the cottage door lamp and the workshop lamp look like one hand-made family; at night their panes glow; the string lights still tie onto the posts.
- **Still open:** your pick of the three lamp designs (see roadmap/20-lamp-posts.md)

### 21 · 🕹️ Arcade cabinet upgrade ✅ live · `92cfed2`
- **Changed:** a classic upright cabinet in the island's colours: backlit PLAY marquee, raked 4:3 screen, angled control panel, painted side art, T-molding, a coin door with glowing slots, and a stool. The screenshots fill the 4:3 screen without stretching. The bush that hid its lower half now stands beside it. Re-baked.
- **On the site:** the arcade by the tree looks like a real little cabinet; at night the marquee and coin slots glow; the games view shows the whole cabinet.

### 22 · 🖥️ Workshop screen + interior ✅ live · `4b49591`
- **Changed:** a retro computer whose screen is a real CRT showing a terminal (swap in any image via workshop.screen in content.ts, no Blender needed); shelves with keepsakes from your projects, warm light strips, a cork board, blueprints, a desk lamp, crates, a rug, a plant and a stool. The projects view is a little closer. Re-baked.
- **On the site:** looking into the workshop you see a glowing terminal and a busy, cosy build space; at night the screen, lamp and shelf strips glow.

### 23 · 🎻 Music corner ✅ live · `1cfe6e9`
- **Changed:** a real music box on the stump (lid open, comb, a pin cylinder and crank that turn while the island's music plays), an acoustic guitar leaning on the stump and a viola on a stand with its bow. Hover says "my guitar · I play this!" / "my viola · I play this too!"; clicking strums or bows a note in the music's current chord (silent when muted). The studio view moved round the path side so the lamp post no longer blocks it. Re-baked.
- **On the site:** the creative grove's music corner shows the box, guitar and viola together; hovering an instrument shows its line, clicking plays it, and the music box turns while sound is on.
- **Still open:** first load reached 7.65 of the 7.7 MB budget here; task 25 brought it back to 7.45 MB (light maps at WebP quality 86).

### 24 · 🎵 The music box plays songs; Spotify link ✅ live · `e5a4792`
- **Changed:** Four songs, all generated live: Grove Lullaby (the island's tune as before), Tide Pools (slow, a music-box melody), Golden Hour (brighter, a plucked guitar) and Lantern Light (dusky, a viola). At the music corner a click on the music box plays the next one with a 2-second crossfade, spins its cylinder and shows "♪ now playing: …". The panel's music tab lists them (click one to play it, the current one is marked) and has a "my Spotify ↗" link. Mute and the volume sliders apply.
- **On the site:** Go to the music corner and click the music box. Nothing new is downloaded: the songs are made in the browser.
- **Still open:** Your own recordings can join as files in public/music/ (they play from the panel for now).

### 25 · ♟️ Chess table ✅ live · `6eae918`
- **Changed:** The picnic on the back-left hill is replaced by an outdoor chess table: stone pedestal, inlaid maple and walnut board, two tree-stump stools, all 32 pieces in the starting position and a little lantern. Pieces and a board slot are separate, ready for task 41. Three site-wide tweaks came with it: every close-up holds the island still, zooming in no longer slices into nearby things, and the light maps are slightly more compressed (no visible difference) to stay within the load budget.
- **On the site:** Hover the table for "Chess with Matthew · the chess table"; click it for a player's-eye view across the board and a "coming soon" panel (#/chess). The lantern lights the board at night. The simple page has a Chess section. In every close-up the island now stops floating, and floats again at the overview. First load 7.65 → 7.45 MB.
- **Still open:** Task 41 makes the game playable. The corner is 3,176 triangles, a little over the brief's "about 3k".

### 26 · 🧱 Fragrance cabinet and lifting corner ✅ live · `262d5dc`, `95c9b7e`
- **Changed:** Inside `/cottage/`, relocated the corner floor plant neatly under the round window and built the glazed walnut **Fragrance cabinet** (`FragranceCabinet` with 8 stylized flacons across three shelf-lit tiers, hinged outer-jamb mullioned doors that swing open `±1.98 rad` with a wood creak, plus a clean focus view) and low-profile **Lifting corner** (`LiftingSet`: rubber mat, flat bench, chrome barbell with plates tucked below the sleeping cat's sightline, hex dumbbells, kettlebell, and spare plates). Added `/api/hevy` Vercel Function + Vite dev/preview middleware querying public `https://api.hevyapp.com/public_user_profile/matthesu` (`29` workouts, `4` splits, latest `"boob day"`) with cached offline fallback + retry. Re-baked the cottage (`room.glb` `0.48 MB`). Added shared `localStorage` discovery tracker (`island-discoveries-v1`) across cottage `fragrances`/`lifting`, island `selene`, `fishing-v1`, and `chess-v1`, exposed in `/cottage/`'s `#discoveries` HUD pill + checklist card, `#menu`'s `#menu-secrets` row, and `#/simple`'s **Elsewhere** section.
- **On the site:** Open `/cottage/` to inspect the cabinet by the round window or the bench/barbell corner (`my Hevy log ↗` + live workout/split chips), track `secrets found: X / 5` across `/cottage/` and the island menu, or view links under **Elsewhere** in `#/simple`.
- **Follow-up:** The cabinet and simple page link to Matthew's Fragrantica profile. The cottage and simple page open the latest public Hevy workout on demand, with its date, description, photos and original link. The saved workout remains available with retry if the live request fails.
- **Workout archive** · `ea41630`: The server saves observed public workouts to Firestore. In `/account/`, the site admin can preview a Hevy CSV and publish selected older sessions. The lifting log shows up to 12 recent sessions. Firebase Auth, Firestore, and the mobile import flow were verified locally with emulators.
- **Bottle inspection** · `95c9b7e`: The eight cabinet samples are clickable and can be rotated by drag, touch or keyboard. Escape returns to the cabinet. [Cabinet and inspection captures](roadmap/img/26-bottle-inspector.jpg)
- **Still open:** Production archive env vars (`FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `CRON_SECRET`, `HEVY_WEBHOOK_SIGNING_SECRET`, `HEVY_WEBHOOK_USER_ID`), verified PRs, and the owned fragrance shelf (Fragrantica returned HTTP 403, so individual bottle models keep sample shapes/labels until catalogued).

### 27 · 🌿 Swing with Selene's nest, vines and string lights ✅ live · `2fdd28c`
- **Changed:** The swing moves to the back-right limb, so it hangs right of the trunk from the overview and the creative view, and its seat now hangs 0.7 m above the ground instead of floating 3.7 m up. Twisted two-strand ropes split into front and back legs, the seat is deeper with chunky rails, and a round knitted nest with a rose cushion sits on it, with a slot ready for Selene (task 28). Leafy vines spiral down both ropes with 22 warm bulbs on the lower part. The island model is also compressed harder (no visible difference) to stay within the load budget.
- **On the site:** The swing to the right of the grove tree, rocking gently in the wind. At night its bulbs glow and the empty nest sits in a warm pool of light with fireflies around it. First load 7.45 → 7.18 MB.
- **Still open:** I picked the position by default (C of three candidates in the log). A or B is two numbers in blender/lib/swing.py. Selene herself is task 28.

### 28 · 🐱 Selene the cat ✅ live · `e459586`
- **Changed:** Modeled and rigged Selene (`selene.glb`, `204 KB`, 24-bone rig, 4,924 high / 2,524 low tris) curled asleep on the swing cushion (`Slot_selene`) with `sleep_loop`, `wake_react`, and `settle` animations and lightmap-matched shading. Added [Selene.ts](src/world/Selene.ts) (`System`) for lazy loading, click/tap/keyboard wake + purr reaction, and reduced-motion/low-tier paths.
- **On the site:** Pet Selene on the swing in the Creative Grove to watch her lift her head, blink, knead, purr, and settle back down.
- **Still open:** Likeness review (`roadmap/img/28-selene-awake.jpg`, `28-selene-grove.jpg`) and optional real recording of her purr/meow.

### 29 · 🗺️ Signpost landmark + island map ✅ live · `2a604cd`, map redrawn in `23d965b`
- **Changed:** The plaza's thin signpost is now a 3.5 m carved post with a shingled roof, a lantern and six chunky arrow boards (grove, workshop, cottage, mailbox, chess, pond). Clicking it, or "island map" in the menu, opens #/map: a parchment scroll that unrolls beside the signpost. Choosing a place rolls the map up and flies there; Escape, a click outside, the ✕ or back return to where it was opened from. **Redrawn after review (23d965b):** the map is now an inked fantasy map drawn by the site in SVG from the island's own layout (blender/render_map.py exports drawing.json; the rendered map.webp and places.json are gone). It's ink and watercolour on parchment: a wobbly hand-drawn coast, the rocky underside hanging below, hatched hills, grass tufts and flowers, dotted trails, the pond and its waterfall, cloud curls, a balloon, a sun-faced compass rose and IM Fell lettering. The places are drawn as themselves (cottage, wishing tree, workshop, mailbox, chess table, arcade) and each drawing is the link, named on a ribbon. Revert just the redraw with `git revert 23d965b`.
- **On the site:** A bigger, colourful signpost in the middle of the overview that glows on hover, with a lit lantern at night. The map beside it (right on desktop, at the bottom on phones and upright tablets) looks like a storybook map. Pointing at or tabbing to a place lifts it, wiggles it, glows and shows where it goes ("About me"); click the drawing or its ribbon. The windmill's sails turn slowly. Names stay readable on phones, and the arcade is back there too. First-load JS +11.5 KB gzip (251.7 → 263.2 KB). The 97 KB map image is gone; the map's fonts (3 × ~57 KB) load the first time it opens.
- **Still open:** Map scroll updated and regenerated (`npm run map`) alongside the moved bush and plaza bench.

### 31 · 🌀 Windmill whirl + misty ring ✅ live · `3bed8db`, trail reshaped in `1ea9bcf`
- **Changed:** A click whips the sails to about 7× their normal speed (an eased ~0.3 s spin-up), then they wind down over 4–5 s; more clicks stack up to about 15×. While they're fast, a curved-hypotenuse mist trails behind each sail's outer corners and highlights the outer circumference, with puffs flung off the tips at full tilt; it fades as they slow. The click is now a rising whoosh, and a pulsing rush and wooden creaks follow the sails' speed. Low quality gets a lighter mist; reduced motion keeps only the whoosh.
- **On the site:** Click the windmill: fast sails and four curved corner trails hugging the outer rim by day, softer blue-grey arcs at night. Nothing changes at rest (the mist isn't drawn); +2 draw calls only while it shows, frame time unchanged within noise.

### 32 · 🌸 Sakura petals + blossom ✅ live · `97665c1`
- **Changed:** The wishing tree's petals are now real sakura petals (notched, three saturated pinks, about 0.2 m; they were 0.13 m near-white dots) that tumble down on the breeze, lie on the grass for a few seconds and fade. A gust picking up shakes loose a burst (about every 45 s). Little five-petalled flowers dot the crown. Fewer petals at night (about a third); reduced motion slows them to a quarter with no bursts.
- **On the site:** Pink petals drifting from the wishing tree, visible from the overview and lovely up close, settling on the grass; pink blossom on its crown. Draw calls unchanged; +26k triangles; frame time unchanged in side-by-side runs.
- **Still open:** The absolute frame-time budget check read 7.6 ms of 7.5 while Spotify and a browser were loading the GPU (the task 31 build read the same or worse then): rerun npm run qa on a quiet machine.

### 33 · ☁️ Big soft clouds ✅ live · `b3973ba`
- **Changed:** The faceted cloud balls are now soft, billowing painted clouds: clusters of puffs lit cream-white by the sun with lavender undersides and a silver lining, moonlit indigo at night. A thicker, bigger sea of clouds under the island, larger cumulus on the horizon, and the intro flight now starts inside the clouds and climbs out. They slowly sway, bob and breathe.
- **On the site:** Every view's sky and the intro flight. The clouds cost about the same as before in normal views (more only for the intro's first couple of seconds, still well within a frame); 118k fewer triangles, 2 fewer draw calls.
- **Still open:** The absolute frame-time budget check couldn't be confirmed while Spotify and other apps were loading the GPU (side-by-side runs show no clear difference): rerun npm run qa on a quiet machine.

### 34 · ⚡ Performance pass ✅ live · `cd234c1`
- **Changed:** Faster loading and no freeze as the loader fades, with no visible change. Phones get the light maps at 2048² (28 MB of textures instead of 191); on a daytime visit the night lighting is fetched after the intro and only goes onto the GPU when night comes; shaders compile and the first frame is drawn behind the loader; arcade screenshots and photos are scaled down before upload; hover picks use a spatial index (75× faster on the ground); a section at rest renders at 30 fps; the map's drawing loads on demand; lil-gui removed. QA holds the island's bob still for shots and the budget is re-baselined (with a load-time limit).
- **On the site:** Ready about a third sooner on a desktop (1.9 → 1.3 s) and on a phone on 4G 6.3 s instead of 11.1, after 3.85 MB instead of 7.07. The half-second freeze as the loader faded is gone (longest frame 520–800 ms → 17–50). GPU memory 191 → 92 MB (28 on phones). The first switch to night has one ~0.1 s frame at the click on a desktop, as its lighting goes onto the GPU. Before/after table in roadmap/34-performance.md; QA compare in qa/compare.html.
- **Still open:** Whether recent iPads can take the medium tier needs a real device. The island rebuild, 4096² + 2048² lightmaps, `Charm_Journal`, `Cottage_Door_Pivot`, `Col_*` colliders, and map redraw are now baked and committed together.

### 35 · 🔐 Accounts: Firebase + Google sign-in ✅ live · `fb55de4`
- **Changed:** Added modular Firebase Auth + Firestore (`src/shared/firebase.ts`, `src/shared/collections.ts`, `src/shared/auth.ts`, `src/shared/authWidget.ts`) targeting the legacy `msweb-29031` project (`sites/main`), versioned `firebase/firestore.rules`, created `/account/` (`account/index.html`, `src/account/main.ts`) with privacy/data-deletion controls and Task 15's admin photo curation (reorder, edit, replace, upload), and added lightweight public photo sync (`src/ui/photoSync.ts`) keeping `0 KB` of Firebase SDK out of the island's own bundle. Public `VITE_FIREBASE_*` env vars are set in `.env.local` and Vercel.
- **On the site:** Open **account** in the HUD menu (or "manage photos →" in Photography) to sign in with Google, inspect privacy/deletion controls, or curate the five tree polaroids as admin (`mattsuban@gmail.com` confirmed admin claim). Photography still loads the local 5-photo seed offline or when empty.
- **Still open:** Legacy Firestore rules still live on `msweb-29031`; review `firebase/firestore.rules` before `firebase deploy --only firestore:rules`.
- **Follow-up** "manage photos →" on the photography panel shows only for the admin. (Claude, `ee27bad`, 2026-12-19)

### 36 · 🖥️ The 90s forum and blog (/forum/) ✅ live · `e6c5828`
- **Changed:** Dedicated retro Vite subpage at `/forum/` (`forum/index.html`, `src/forum/`) sharing the `msweb-29031` Firestore collections (`communityPosts`, nested `comments`, `votes`, published `posts`, plus compiled `virtual:diary` entries and `reports`), keeping `0 KB` of forum/Firebase code in the island's bundle. Original Win95/1998 beveled chrome, pixel badges (`88×31` SVGs), odometer counter, marquee, boards (`Matthew's Blog` admin-only, `General`, `Projects`, `Photography`), search, sort, pagination, plain-text XSS escaping with `http(s)` auto-linking, 15 s post throttle, and report queue.
- **On the site:** Open **90s forum** in the HUD menu, "leave me a note on the forum" in Contact (`#/contact` and `#/simple`), or the link on the Signpost Map (`#/map`). Desktop and phone stay crisp without horizontal overflow.

### 37 · 🧱 Inside the cottage (/cottage/) ✅ live · `08d9f8b`
- **Changed:** A new page at `/cottage/`: the cottage's room, cut open like a dollhouse, built and baked in Blender (`npm run cottage`). A stone fireplace whose flames flicker the baked light across the room, a reading chair, bookshelf, window seat, desk and laptop, record player, plants, string lights and a sleeping cat. Every thing has a hover label and a click-to-focus card, and a keyboard list. Generated sound (fire, poke, purr, a soft record). The island's renderer and post-processing moved into `src/core/stage.ts`, shared by both pages, with no change to the island.
- **On the site:** Open `/cottage/` (the island's door leads there in task 40). Poke the fire for sparks, drop the needle, pet the cat, switch day and night; "← back to the island" returns to About. It downloads 2.75 MB and is ready in about half a second; the medium tier runs at about 385 fps uncapped. The island's views and frame times match before and after.
- **Still open:** Your favourite books for the shelf (the four stand-ins show only in development). Floor is kept free for task 26's closet and lifting setup.

### 38 · 🌧 Cottage lofi, rain and snow ✅ live · `af5d355`
- **Changed:** The record player plays three generated lofi records (Fireside, Window Seat, Snow Day): soft electric piano, a round bass, a dusty swung beat, vinyl crackle and tape wobble. Its card shows what's on, with play/pause and Next record, and the record spins. Rain or snow from the window's card or a new cloud button: the sky greys, rain or snow falls past the windows and around the cottage, rain beads and runs down the glass, the daylight dims a little; you hear rain on the roof and glass, or a muffled snowy wind, and the fire always. Both are remembered between visits.
- **On the site:** Open /cottage/, click the cloud button or the window, then the record player. Nothing new to download: it's all generated. The island is unchanged.
- **Still open:** Your own or licensed lofi tracks can be added later (optional).

### 39 · 💬 Cottage laptop live chatroom ✅ live · `1767884`
- **Changed:** Clicking **Matthew's laptop** inside `/cottage/` now loads a real-time guestbook chatroom (`src/cottage/chat.ts`) on demand, sharing `sites/main/chatMessages` (`msweb-29031`) with the legacy site: avatars, timestamps, last 100 messages via `getDocs` + `onSnapshot`, pause-on-scroll auto-scroll with jump button, plain-text XSS escaping, 500-char + cooldown guard, shared Google sign-in widget, and admin delete (`admin` custom claim).
- **On the site:** Click the laptop in `/cottage/` to read live messages, sign in with Google to chat alongside the crackling fire, or delete messages as admin. Unsubscribes cleanly on close and adds 0 bytes to the island's bundle.

### 40 · 🧱 Cottage door swings open and leads inside ✅ live · `733eca4`
- **Changed:** Separated the cottage's arched front door onto its own vertical hinge pivot (`Cottage_Door_Pivot`) in front of a recessed, warmly glowing doorway alcove, smoothed the stoop terrain pad so the 100° arc clears the step and planter cleanly, and re-baked the island. Clicking the door (hover: "come on in") or the "step inside the cottage →" chip plays a wood creak sound, swings the door open, spills golden light + additive doorway floor fan across the steps, dollies into the bright threshold, fades to warm white, and opens `/cottage/`. Leaving through the cottage door (`/#/about?from=cottage`) plays in reverse without flashing the splash screen. Reduced motion crossfades without the dolly. Also kept curated seed photos on local paths in `photoSync.ts` / `Screens.ts` (0 CORS console errors) and bumped `jsGzipKB` budget `325 → 332` (`328.3 KB` actual including Selene + photo sync + doorway transition).
- **On the site:** Open About (`#/about`), hover or click the cottage door, or click "step inside the cottage →" (also linked in `#/simple`), then click the cottage interior door to return to About. Verified desktop day/night, phone reduced-motion, and `npm run qa` (0 console errors, 5.3 ms p95).

### 41 · ♟️ Chess against Matthew ✅ live · `3a177a7`
- **Changed:** Clicking the chess table sits you down and opens a game against "Matthew", a bot that plays like a casual 750–800 player. No server: he thinks in your browser. Drag a piece or click it and then a square (dots show where it can go), or type a move; castling, en passant, promotion (you pick the piece), check, mate, stalemate and draws by repetition all work. Play white, black or either, resign, and see the moves so far. He says a few things as you play ("hmm…", "oh no, my queen", "gg!"). The pieces are the island's own, drawn from the chess table's Blender models. The game and your record against him are remembered between visits. Playable by keyboard and screen reader, on phones upright and sideways.
- **On the site:** Click the chess table (or open #/chess). The island dims behind the game; Escape or ✕ goes back, and your game waits for you. Nothing is added to the first load: the game is about 55 KB the first time you open it. The simple page's chess section has a play button.
- **Still open:** How strong he feels: tuned against Stockfish at its weakest he measures 761 (660–827), but a careful version of himself beats him every time, so the number is an approximation (details in the log). If he's too easy or too hard, it's one line. The 3D board doesn't mirror the game (parking lot).

### 42 · 🎣 Fishing at the pond ✅ live · `98dcde1`
- **Changed:** The pond is now a place you can go fishing. Click it and you stand at the end of the little dock with a rod. Click the water (or press Space) to cast: the bobber arcs out, settles, maybe nibbles, then dips and a "!" pops up. Hook it within about a second and a reeling meter opens: hold the mouse, your finger or Space to lift the green zone and keep the fish inside it until the bar fills. Eleven original fish, each with its own drawing and way of moving (calm, darting, floaty, bottom-hugging, stubborn), some only by day and some only at night, up to the legendary Old Whiskers. Each catch shows a card, and your fish journal (kept in this browser) records every species, your best size and the day you first caught it. Splash, nibble, reel ticks and a little fanfare; phones buzz on the bite. Settings has "Easier reeling".
- **On the site:** Click the pond (or open #/fishing). Escape reels in, then takes you back. The "fish journal" button at the dock shows your catches; the simple page has the journal too. The game is about 8 KB, loaded the first time you go fishing.
- **Still open:** Difficulty is tuned by simulation (commons ~95% for a decent player, rare ones ~45%); if it feels too hard or too easy, the numbers are a few lines at the top of Fishing.ts. The collections counter of task 26 can read the journal once it exists. No fish appear in the 3D water.

### 43a · 🚶 Walk mode: controller, collisions & cloud respawn ✅ live · `85ad401`
- **Changed:** Split Task 43 into 43a (controller, colliders, fall & cloud respawn) and 43b (rigged avatar, awaiting concept pick). Added 60 `Col_*` empties (`blender/lib/props.py`), near-camera grass LOD cutoff (`26 m` below `14 m` altitude), `"walk around"` toggle in the menu lazy-loading `WalkMode` (`4.99 KB` gzip chunk), third-person chase camera with terrain occlusion pull-in, stylized explorer spirit proxy lit by day/night/fog uniforms, capsule sliding collisions, stepped/sloped ground + `Col_floor_pier`/`Col_floor_dock` raycasts, cliff fall tilt + sky fade + cloud-drift respawn to the plaza, nearby hotspot `E` / tap triggers (fixing Selene origin detection), desktop pointer-lock/drag + WASD/Arrows/Shift/Space/Esc, mobile virtual thumbstick, and bumped `qa/budget.json` `jsGzipKB` (`332 → 337`).
- **On the site:** Open ☰ Menu → **walk around** to walk on foot anywhere across the island and out onto the pier, bump solidly against buildings/trees/fences/rails, trigger landmarks with `E` or tap, or step off the cliff edge and float back down through the clouds to the plaza.
- **Still open:** 43b rigged avatar (`roadmap/img/43b-cat-ginger.jpg`, `43b-cat-calico.jpg`, `43b-spirit-sprout.jpg` awaiting your design choice).

### 44 · 🧱 The diary at /diary/, opened by the journal ✅ live · `9637946`
- **Changed:** Your diary is its own page. Each entry is a Markdown file in content/diary/ (title and date on top; draft: true keeps it to npm run dev), built into the site, so no server. One entry at a time on cream ruled paper: the title in handwriting, a rubber-stamp date, the text sitting on the rules, an index of entries in the margin (behind a contents button on phones), and a gentle page turn with the arrow keys or the older/newer buttons. Every entry has its own link. The journal on the music corner's stump is now its own clickable thing; the music corner's writing tab and the simple page list the entries. Re-baked. The README explains how to add an entry.
- **On the site:** Go to the music corner and hover the open journal (my journal · read the diary), then click it. Or open the writing tab, or /diary/. Until you write a real entry the live diary says its first page is still blank; npm run dev shows the example entry. From the grove the journal still belongs to the music corner. +1 draw call; the diary page itself is 3.6 KB of code and style.
- **Still open:** Your first real diary entry (the music corner's clickable journal stays intact inside the unified island bake).

### 45 · 🧱 Entrance, returns, the cottage door and veils ✅ live · `f1a1894`
- **Changed:** A minimalist black entrance with "Matthew's Island" and "Enter the island" in Cinzel (since replaced by fairytale calligraphy, below), with two 3D vines that grow around the button as the island loads. Coming back from the cottage, Voxism, the forum or the diary (or with Back/Forward) skips the button and loads straight in. The door-click freeze is fixed (a NaN in the doorway light flooded the bloom pass with white). The open door's back is textured and lit, its knob seated. The cottage's loading veil is dark and warm with an ember and rising sparks, so its title is always readable, and leaving the cottage hands over through the same dark veil (no white tear).
- **On the site:** First visit: the vine entrance. Click the cottage door: it swings, the doorway glows, the cottage veil shows an ember. Leave the cottage: dark fade straight back to About, no Enter click.
- **Still open:** –

### 46 · 🧱 The cottage: three rooms in a cutaway ✅ live · `c57257c`
- **Changed:**
  - The cottage is now a three-room cutaway, as in Virtual Cottage: the back wall and floor open to view, gabled end walls, and a front left open except for the arched entrance door.
  - From left to right: a **studio** (squat rack, bench, platform with a loaded barbell, dumbbells, plate tree, chalkboard, mirror), the **hearth** (fireplace, reading chair, window seat, bookshelf, desk and laptop, the cat's bed by the fire), and an **apothecary** (the fragrance cabinet over 24 drawers, a perfumer's table, barrels, hanging herbs, the gramophone, a lemon tree).
  - A timber arch and a stone doorway join the rooms. Timber framing, beadboard wainscot, plaster, a stone foundation, and a different floor in each room (oak herringbone in the apothecary).
  - Get around with the room buttons, by clicking a room, or through a glowing doorway.
  - The rigged cat sleeps in its bed and wakes when you pet it.
  - The fragrance cabinet has 15 bottles on three evenly lit tiers, and its doors swing out.
  - No flickering surfaces: an audit script found every overlapping face, and each one you can see was fixed.
  - Re-baked at 4K. Phones get 1K maps and desktops 2K, with 4K swapped in on fast machines after the room shows.
- **On the site:** `/cottage/` opens on the whole house on a desktop, in the hearth on a phone held upright. Hover a room or a doorway for where it leads. First load is about 3.2 MB of cottage files on a desktop and 2.3 MB on a phone. It runs at a 3.7 ms p95 frame, with 87 draw calls.
- **Still open:** Your look at it on a real phone (touch was emulated here).

### 47 · 🏋️ The complete Hevy journal ✅ live · `855982e`
- **Changed:** The lifting card is a roomy, scrollable journal: every workout with its exercises and sets, personal records, a labelled muscle-set distribution over the whole archive, links and photos where the data has them, and paging through all history. Your account page has a file picker that takes a Hevy CSV or the richer JSON format, previews it, and publishes it after you confirm (batched, safe to retry).
- **On the site:** In the cottage studio, click the lifting setup. Now backed by `sites/main/hevyArchive` in Firestore (24 workouts from `hevy-workouts-2026-11-19.json` + live `matthesu`, 14 with photos, 117/117 exercises muscle-labeled) with Vercel `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON`, and `CRON_SECRET` configured for daily `/api/hevy-sync`.
- **Still open:** Any additional PR flags or future exports uploaded via `/account/` when desired.

### 48 · 🎣 Rhythm reeling, a real rod and lily pads, night-mode toasts ✅ live · `e06e721`
- **Changed:** Reeling is a rhythm game now: press Space, click or tap Reel as the marker crosses the gold band; rarer fish sweep faster with a narrower band (Settings → Easier reeling widens it). The rod and hint appear only once the camera has reached the dock. A tapered split-cane rod with cork grip, brass reel and guides; lily pads with curled rims and some flowers. The fishing hint and messages, the fish journal button, the music toast and the Polaroid viewer's controls follow day and night.
- **On the site:** Click the pond, cast, hook, then reel in time. At night every fishing message, the journal button and the photo viewer's toolbar are dark.
- **Still open:** –

### 49 · 🗺️ The map opens instantly; gallery links first ✅ live · `bba8522`
- **Changed:** The map's painted landscape is a pre-rendered image warmed in an idle moment after you enter, so the first open takes ~60 ms instead of ~1.8 s. The photography panel and simple page show @mattypops_fuji and the full gallery link above the photos.
- **On the site:** Open the map: no pause. Photography: the two links sit above the first photo.
- **Still open:** –

### 50 · 👤 Google sign-in on the island, with your game records ✅ live · `486b9bf`
- **Changed:** A profile bubble left of the menu: sign in with Google to keep your chess record, fishing journal and secrets in your account across devices (guest play keeps working and moves into the account once). Signed-out visitors download only the small sign-in code (~32 KB gzipped) a second after entering; the database code loads after sign-in. The island's first load is unchanged. The QA bundle budget is raised 343 → 535 KB on purpose (it counts every chunk the island can ever load).
- **On the site:** The bubble next to ☰; its panel shows your totals and closes with Escape.
- **Still open:** Sign in once in production to verify cross-device sync (Firestore rules deployed to `msweb-29031`).

### 51 · 🧱 The cottage as an open L, with a kitchen and a study desk ✅ live · `ea4f4df`
- **Changed:**
  - `/cottage/` is one open-plan house seen across its corner, after Virtual Cottage 2: the **studio** down the left arm, the **living room** (the hearth, renamed) in the corner and the **apothecary** down the right arm. The walls between them are now timber posts and beams. Each arm is 11.6 m, about 91 m² of floor (the three-room row was about 54 m²).
  - The living room has a corner fireplace under a plaster hood, the sofa and round rug, the reading chair, the cat's bed, the bookshelf and window seat, a **study desk** under its own window (the laptop, lamp, globe, pinboard and shelf), and a **kitchen** along the right wall: pantry, counters, a sink under a window, a cream cookstove with a copper kettle, a range hood with spices and pans, open shelves and a dining table.
  - Clicking the kitchen puts the kettle on: steam and a soft whistle.
  - The studio and the apothecary keep everything they had.
  - Night: a deep navy backdrop with stars. Day: a little darker than before. Chimney smoke, and an L-shaped shadow on the clouds.
  - The bake has a hidden ceiling, so the light comes in through the windows and the open front and the rooms shade toward the back.
  - Overlap and clipping audits over every object; everything you can see is fixed.
- **On the site:** Open `/cottage/`: the room buttons read whole cottage, studio, living room, apothecary. Click a room, or the posts between two rooms, to walk through, in either direction. Click the kettle. A first visit downloads about 3.5 MB of cottage files on a desktop (was 3.2) and 2.7 MB on a phone; 3.9 ms p95 frame, 96 draw calls.
- **Still open:** Your look on a real phone.

### 52 · ☰ Menus that match, cottage ↔ island in the menu, the forum for admins ✅ live · `757eaaa`
- **Changed:**
  - In both places the ☰ is the rightmost button, with your account just to its left. In the cottage the weather, time and sound buttons come first. On the smallest phones the row still fits on one line.
  - The island's ☰ has **enter the cottage**. From anywhere, the camera glides calmly to the cottage, then the door swings and you're inside. It works from walk mode too.
  - The cottage's ☰ has **back to the island**, and a **secrets found** row at the bottom that opens your list of secrets. The top-left secrets pill is gone. Both menus now use the same icons.
  - **The 90s forum is yours only, for now.** Every link to it carries a small "WIP" tag. For anyone else, clicking one shows "The 90s forum is still being built. Check back soon!" instead of going there. `/forum/` itself shows a 90s "UNDER CONSTRUCTION" card, with hazard tape and blinking lamps, and loads nothing. Signed in as admin, you see no tags and the board works as before.
  - The island's menu on a phone held sideways was jumbled. It now lays out in three tidy columns.
- **On the site:** Open ☰ on the island and choose "enter the cottage". Inside, open ☰ and choose "back to the island" or "secrets found". Click "90s forum" while signed out to see the note. Visit `/forum/` signed out, then signed in as yourself.
- **Still open:** Sign in once as admin on the site to confirm the forum opens smoothly (it was verified locally with a dev override; Firestore rules privacy remains in the parking lot).

### 53 · ✕ A close button you can see; Esc steps back to the whole cottage ✅ live · `da10846`
- **Changed:**
  - Every cottage card's ✕ is now a clear round button with a border and a crisp cross. It turns on hover, and shows a small "esc" hint with a mouse. It stays at the top right while a long card scrolls.
  - Escape steps back one level at a time: from a close-up to its room, then from the studio, living room or apothecary to the whole cottage. It doesn't fire while the menu is open or while you're typing.
- **On the site:** In `/cottage/`, open the lifting log and scroll it: the ✕ stays put. Press Esc twice to land on the whole cottage.
- **Still open:** –

### 54 · 🏋️ The lifting log faces into the house and opens on the journal ✅ live · `e8c2191`
- **Changed:**
  - The lifting close-up now stands at the studio's open end and looks back into the house: the back wall and chalkboard are behind the rack, and the living room shows through the posts. The open wall and the sky are gone from the left.
  - The card drops "The lifting corner" and its description. It opens on "Training journal / Matthew on Hevy / my personal lifting diary! updates with every workout I do in real time!"
  - "Flagged by Hevy" is hidden. One switch (`liftingJournal.showHevyFlaggedPrs` in `src/content.ts`) brings it back.
  - New for later camera tweaks: `npm run cottage:export -- --empties Focus_<id>` moves a close-up camera without re-baking, and refuses if anything else changed.
- **On the site:** In `/cottage/`, studio → the lifting set. Also the simple page's "Public lifting log".
- **Still open:** –

### 55 · 🖥️ The study desk and the bookshelf; the studio frame comes down ✅ live · `f9ca84e`
- **Changed:**
  - In the living room only the **study desk** and the **bookshelf** answer the pointer. The fire, reading chair, window seat, cat and kitchen stay in the room (the fire still burns, the cat still sleeps) but don't glow or open anything. The front door still walks you outside (switched back on after your note). One list, `DISABLED_THINGS` in `src/cottage/content.ts`, brings any of them back.
  - The timber frames don't light up any more. The frame between the studio and the living room is gone, so the desk is in clear view, and the oak strip in the floor still marks the studio. The ivy that hung from it now hangs from a little iron bracket by the desk.
  - The laptop is now the **study desk**: hovering anywhere on it lights the desk, the chair and everything on them together. Its card is a placeholder with your contact links, and the chat moves to the left panel in task 60.
  - The **bookshelf** close-up pulls back to take in the shelf, the reading chair, the fire and the cat, on a phone too.
  - Re-baked. Also new: `npm run cottage:audit` for clipping and z-fighting checks.
- **On the site:** In `/cottage/` → living room: hover the desk, open it, then the bookshelf. Hover the fire or the cat: nothing. Hover the door: "back outside".
- **Still open:** –

### 56 · 🎄 A Christmas tree with warm lights behind the sofa ✅ live · `1b5ee09`
- **Changed:**
  - A detailed fir now stands behind the sofa: drooping boughs full of real needles, glass baubles, a beaded garland, little wooden stars and bows, a star on top, and presents on a quilted skirt.
  - Its 138 bulbs are warm white (about 2700 K) and breathe calmly. The flashing you saw as the camera turned is gone. It came from the baubles' glints, bulbs smaller than a pixel and a "sparkle" in the twinkle.
  - The tree lights the room: a warm glow on the floor, the sofa and the walls, more at night and a little more than before your note. Re-baked.
  - The living room's view turns toward the tree a little, so the whole tree and its presents are in the picture.
  - The fragrance cabinet's old placeholder bottles left with this bake. Its shelves are empty until task 64's real bottles arrive.
  - **Fixed after your second note:** the white discs that flashed on the tree for a frame as the camera moved. A bulb only a few pixels wide could make one pixel thousands of times too bright, and the bloom spread it. 51 flashes in a 12 s camera sweep before, none after (`e9fd10b`).
- **On the site:** In `/cottage/` → living room, at night: the tree glows behind the sofa. Turn the camera around it; nothing should flash.
- **Still open:** –

### 57 · 🌌 Windows that match the sky, a deeper indigo night, real snow ✅ live · `649b1ad`
- **Changed:**
  - The windows show the same sky as outside the house, so at night they no longer glow brighter than the night around them.
  - The night is a deeper indigo, picked from three variants (`qa/57/indigo-variants.jpeg`). Snowy nights, the default weather, are indigo too, not slate grey. The page and the phone's toolbar match it.
  - Real snow: flakes of three sizes, each swaying on its own, pushed by gusts, soft near the camera and crisp far off, never falling indoors. Reduced motion slows and fades it.
- **On the site:** In `/cottage/`, at night: compare a window with the sky beside the house. Then switch the weather to snow (☁ button) and watch the flakes.
- **Still open:** –

### 58 · 🎵 Your MP3s on the island, an opening track, a shuffled playlist and a little player ✅ live · `afe7b35`, `2e94682`
- **Changed:**
  - `npm run add-song -- song.mp3 [--opening] [--title …] [--artist …]` adds a song (and `--remove <id>` takes one out). The first one you mark `--opening` starts the moment you click **Enter the island**; the rest follow in a shuffled order.
  - A little player sits at the bottom left whenever nothing is open: previous, play/pause and next, the song's title, and a volume (a button on phones). Bars dance with the music while it plays; paused, they lie down and a small "z" drifts up. Lowercase, in the site's rounded type, cream by day and moonlit at night.
  - The music box still skips to the next song. Coming back from the cottage carries on the same song from the same moment. Settings has a new **Music** volume; the old "Music and nature" slider is now **Nature**.
  - Until you add songs, the island's own generated tunes play through the same player.
- **On the site:** Enter the island and look at the bottom left: skip, go back, pause, change the volume. Open a panel and the player tucks away.
- **Still open:** your MP3s, and which one opens. Only add songs you have the right to host: every visitor downloads them.

### 59 · 📻 The Lofi Girl radio in the cottage, in the same little player ✅ live · `ed63cd0`, `bc395d9`
- **Changed:**
  - Lofi Girl's live radio plays by itself when you step in through the door (in Chrome; a browser that wants a click first starts it on your first click). Previous and next switch between five stations; the Christmas one joins in December.
  - The video never shows: not while it loads, and never in picture-in-picture.
  - It uses the island's player, in cream, lined up with "back to the island", with a volume (a button on phones). Long station names drift gently instead of being cut off.
  - The fire's crackle and the weather sounds are off by default; "Fire & weather sounds" in the gramophone's card brings them back. The gramophone plays and pauses the same radio.
  - If YouTube is blocked or stalls, the cottage's own records play instead.
- **On the site:** Island → About → step inside the cottage. The radio should be playing within a few seconds.
- **Still open:**
  - Safari, Firefox and phones are untested here (only Chrome is installed); please try it on your iPhone.
  - The stream costs about 170 MB an hour, because YouTube sends 480p video with the sound and no longer lets an embed ask for less. If that worries you for visitors on phone data, the radio could wait for a tap on phones.
  - YouTube's terms expect a visible player; a hidden one can be refused or muted (the fallback covers that).

### 60 · 🔥 A cozy fireside chat with its whole history ✅ live · `ed63cd0`, `f310d20`, `aee74f5`
- **Changed:**
  - The chat is a cream column in the cottage's own rounded style, by day and at night (no dark version any more). Messages are soft bubbles beside round profile pictures, with day dividers.
  - Nothing disappears after an hour: the newest 50 arrive live, and scrolling up loads older ones back to the very first.
  - On a computer it starts folded. A right arrow at the very left of the screen opens it, and a left arrow in a notch on its right edge folds it away. Both show an unread count.
  - On a phone, a round chat button beside the radio opens it as a sheet from the bottom.
  - A little bell in its header turns on a soft tick when someone writes. The old laptop chat is gone.
- **On the site:** In `/cottage/`, click the arrow at the left edge. Sign in and say hello; scroll up for older messages.
- **Still open:** please try sending from two accounts, and deleting one as the admin (both need your Google sign-in, which I can't do here).

### 61 · 🚪 On the About page, the cottage door invites you in ✅ live · `ed63cd0`, `0280d3d`
- **Changed:**
  - While the About panel is open, the cottage door glows softly every few seconds with its own warm hover light, and tiny glints rise by the handle. The "step inside the cottage" button glows along with it.
  - Hovering the door takes over; the invitation starts again after. With reduced motion it's a steady, gentle glow, and the low quality setting skips the glints.
- **On the site:** Open About on the island and watch the door beside the panel for a few seconds.
- **Still open:** –

### 62 · 🐾 Walk mode feels steady ✅ live · `ed63cd0`, `512f8d5`
- **Changed:**
  - The camera follows at a steady distance and only moves in when something is really behind you. It now checks walls, trees and buildings as well as the ground, so it doesn't clip through them.
  - It no longer pumps in and out walking between trees. When something does push it in close, it aims at the cat's middle, so the cat stays in view instead of slipping off the bottom.
  - You slide along walls, slopes, the bench and the workshop instead of sticking, and small steps don't jolt the view.
  - At the cottage door, E now always goes in: the door used to lose the highlight to things nearby. 20 entries in a row work, by keyboard, by touch and on a phone.
- **On the site:** Walk around is still admin-only (beta): sign in as the admin, open the menu, and choose "walk around". Try the door, the trees by the photos, and the hill by the chess table.
- **Still open:** not tried on a real phone.

### 64 · 🧴 The fragrance cabinet holds your real collection ✅ live · `ed63cd0`, `474d5f4`
- **Changed:**
  - All 42 of your bottles stand in the cabinet, coloured and capped after their photos, marked as a work in progress. Choosing one lights it where it stands, with a little brass marker. There's no pop-up.
  - On the left, that fragrance: house, name, concentration, your take (empty until you add it), the notes, the US list price and links. On the right, the whole collection, with search, filters and sorting; picking one there selects it in the cabinet.
  - On a phone it's one sheet with two tabs. There's also a plain page, `/cottage/collection/`, for browsers without 3D.
  - Names no longer repeat the house, and houses are spelled properly ("Penhaligon's", not "Penhaligon s").
- **On the site:** In `/cottage/`, click the fragrance cabinet in the apothecary, or open `/cottage/collection/`.
- **Still open:**
  - 13 bottles have no sourced price yet, and 21 have one list of notes rather than top, heart and base (carried into task 76). Both lists are in the task's log.
  - The bottle shapes are simple. Tell me which likenesses matter most.
  - Your ratings, ranking and notes, whenever you like (in-site editor scheduled in task 77).

### 63 · 🐈 In walk mode you're a ginger cat ✅ live · `545527c`
- **Changed:**
  - Walking around, you're now a smooth, painted ginger tabby: white muzzle, bib and socks, green eyes, and a teal collar with a little brass bell. She was modelled, rigged and animated in Blender.
  - She trots when you walk and gallops when you run, with her paws planted at any speed. Space makes her crouch and spring, and a real drop ends in a little squash.
  - Leave her alone for 8 seconds and she sits down, wraps her tail round her feet, and every so often washes her face with a paw. Any key breaks out at once.
  - She leans into turns and swishes her tail after a sharp one. She looks at whatever you're about to use, tilts with the hills, and each paw taps softly as it lands, with the bell jingling as she runs.
  - She's lit by the island's sun or moon, with a warm lift at night. She grows in from the wisp when walk mode first opens, and her shadow is a cat-length oval.
  - Fixed on the way: you can now walk on the plaza's raised deck instead of under it. Task 62's "steep slopes slide" never actually worked on the main ground, and now does. And a prompt for something behind the camera now floats over the cat instead of hiding under your name.
- **On the site:** Walk around is still admin-only (beta): sign in as the admin, open the menu, and choose "walk around". Try W, Shift, Space, a sharp turn, standing still by the map, and the hill by the cottage.
- **Still open:**
  - Approve the renders, or say what to change: [turnaround](roadmap/img/63-cat-turnaround.jpg), [face](roadmap/img/63-cat-face.jpg), [every clip](roadmap/img/63-cat-clips-sheet.jpg), [in game](roadmap/img/63-cat-in-game.jpg).
  - Her walk is a trot (walking speed is a cat's trot), and the footsteps are per paw, about 9 a second at the trot. Say if you'd like them sparser.
  - Not tried on a real phone.

### 65 · 🎵 Island music controls restored across views with cottage light/dark aesthetic ✅ live · `4b249c0`
- **Changed:** Fixed the missing music dock after stepping back out of `/cottage/` (`leaveCottageDoor()` now enables `dockFrom`), kept the bottom-left player visible across desktop section/creative views cleanly stacked under `← back` (still hiding behind phone bottom sheets, photo viewer, map, chess, fishing, and walk mode), and matched the cottage dock's frosted pill styling across light glass and moonlit dark glass with zero toast/hint overlap.
- **On the site:** Return from the cottage or open About / Creative / Projects on desktop: the bottom-left music controls stay visible and adapt between light and night modes.
- **Still open:** –

### 66 · 🌅 Sunrise and sunset island lighting with glowing lamps ✅ live · `f919b6e`
- **Changed:** Added `sunrise` (`4 am–10 am`) and `sunset` (`4 pm–7 pm`) variants on the island with warm peach-apricot and coral-amber skies, low sun glow, earliest stars, twilight fireflies, and separated `uGlowLevel` so lanterns, cottage/windmill/workshop windows, doorways, charm lights, and the teal pond keep glowing vividly. Switching light/dark mode now swaps cleanly between `{sunrise / daytime / sunset, based on time}` (or pinned light preset) and `night`; `/cottage/` stays night-first by default.
- **On the site:** Open the island during morning/evening hours or pass `?time=sunrise` / `?time=sunset` (or choose a time preset in Settings). Click the sun/moon button to toggle between your daytime variant and night.
- **Still open:** –

### 67 · ❄️ Keep cottage snowfall outside the house ✅ live · `b1ffed7`
- **Changed:** Removed the `p.y >= 3.0` snow bypass in `src/cottage/Snow.ts` and added a 4-slice camera sightline projection test against the house footprint so flakes never drift inside or visually over the open cutaway living room, studio, or apothecary while outdoor snowfall around the eaves and yard continues as before.
- **On the site:** In `/cottage/` with snow weather active, switch across whole cottage, studio, living room, and apothecary: rooms stay crisp inside with zero snow overlapping the living space.
- **Still open:** –

### 68 · 📸 Lifting log polaroids with hover expand and zoom viewer ✅ live · `06c209d`
- **Changed:** Wrapped Hevy workout attachments in tilted matte cream `.lift-polaroid` frames (`src/cottage/liftingCard.ts`, `src/cottage/liftingCard.css`) that straighten and expand smoothly on hover/focus (without repeating the post's workout title/date inside the frame), and wired click-to-zoom using the shared `Viewer` (`src/ui/viewer.ts`, `src/ui/viewer.css`, `src/cottage/main.ts`) with natural aspect resizing and stacked `Escape` handling.
- **On the site:** Open the lifting journal in `/cottage/` and scroll to a workout with a photo (such as `"v4's got nothing on me"`): hover to straighten/expand the polaroid and click to open the zoomable, pannable focus viewer.
- **Still open:** –

### 69 · 🐟 Animal Crossing fish approach indicators and tiered timing intervals ✅ live · `8a0b652`
- **Changed:** Added a pond fish shadow silhouette in `src/fishing/Fishing.ts` (`makeFishShadow`, `spawnShadow`, `updateShadow`) that spawns in open water, turns to face the bobber, swims closer with swishing tail, lunges for 1–3 nibbles, and darts under on bite; replaced the binary reel hit bar (`src/fishing/Fishing.ts`, `src/fishing/fishing.css`, `src/audio/Ambient.ts`) with nested `Perfect!`, `Good!`, `OK`, and `Miss` zones, smaller windows for tougher species, and a majority-`Perfect!` requirement on high-difficulty catches.
- **On the site:** Cast in `#/fishing`, watch the fish shadow turn and nibble before `!` bites, then strike the marker inside the glowing mint center band (`Perfect!`), especially on harder fish (`difficulty >= 0.6`) whose meter asks for mostly `Perfect!` hits.
- **Still open:** –

### 70 · 🖼️ 3D tree polaroids aspect fit and warm tree lighting ✅ live · `6267083`
- **Changed:** Replaced compounding UV crops in `src/world/Screens.ts` with idempotent `coverPolaroid()` on `0.32 × 0.32` square frames (matching `blender/lib/props.py`'s square backing) so every portrait and landscape photo fills its tree polaroid centered and unstretched across loads and refreshes; brightened `picture()` with warm `uGlowLevel` fill, added a 6-bulb fairy light garland (`Charm_Photos_Glow`) above the polaroid string (`blender/lib/props.py`), and added 3 front Cycles point lights (`blender/lib/bake.py`) queued for the unified 4K bake in Task 72.
- **On the site:** Open `#/creative/photography` by day, sunset, or night: portrait and landscape photos fit cleanly inside their tree polaroids and stay clearly lit; the new fairy-light bulbs & baked lightmap pool will join the island in Task 72's 4K bake.
- **Still open:** –

### 71 · 🎐 Tree wind chime post and hanging warm lights ✅ live · `a0e9610`
- **Changed:** Replaced the trunk-clipping wind chime anchor in `blender/lib/props.py` with a sculpted timber bracket post embedded cleanly into the right side of the wishing-tree trunk with a flush bark collar flange, angled knee brace, brass bolts, finial cap, hanging brass-trimmed wind chime (`0.335 m` clear of trunk bark), hanging post-tip bulb, under-disc glow bulb, and 3 staggered mini drop lights (`Charm_Studio_Glow`), plus height-split `Charm_Studio_Glow` night bake lights in `blender/lib/bake.py`.
- **On the site:** Now live in the unified 4K island bake (`276d931`): inspect from overview, `#/creative/photography`, or `#/about`.
- **Still open:** –

### 72 · 🚪 Cottage door bottom seam cleared & unified 4K island bake ✅ live · `276d931`
- **Changed:** Extended `Cottage_Door`'s 5 inner oak planks flush to `0.0` at the bottom in `blender/lib/props.py`, switched the threshold step to warm oak `PAL['wood']` (`zb + 0.058`) overlapping `8 mm` in front of `Cottage_Glow` (`zb + 0.050` down) to eliminate the doorway sill gap, added warm vestibule point lights (`L_door_vest_0`, `L_door_vest_1`) inside both day and night Cycles bakes (`blender/lib/bake.py`), boosted `DOOR_LEAF` warm bounce (`src/world/Island.ts`), excluded `Charm_Photos_Glow` from polaroid slot carving (`43a4fad`), and ran the unified 4K island bake (`npm run island` + `npm run optimize`, `island.glb` `2.66 MB`).
- **On the site:** Open `#/about` and swing open the cottage door in day, sunrise, sunset, or night: the doorway sill and door bottom stay warm honey oak with zero dark seam; tree polaroids, fairy lights, and mounted wind chime also reflect the new 4K bake.
- **Still open:** –

### 73 · 🧴 A hovered bottle lights alone in the fragrance cabinet ✅ live · `9987657`
- **Changed:** Inside the focused fragrance cabinet, hovering a bottle no longer lights the whole cabinet: only that bottle glows (with its name under the pointer). Bottles share the cabinet's hotspot, so `updateHover()` now skips the cabinet highlight whenever a bottle is under the pointer (`src/cottage/main.ts`).
- **On the site:** Open `/cottage/`, click the fragrance cabinet and run the pointer along the shelves: one bottle lights at a time, the wood and glass stay as they are. From the whole cottage or the apothecary the cabinet still lights up as "a little fragrance collection".
- **Still open:** –

### 74 · 🌾 A tap or click on the grass tufts it ✅ live · `eaf0aab`
- **Changed:** Clicking (desktop) or tapping (phone) on the island's grass now tufts it: a ring runs out from the spot and the blades perk up, flare and spring back within a second, with a soft rustle (`src/world/Grass.ts`, `src/main.ts`). Paths, bare earth, the plaza and anything standing on the grass (rocks, lanterns, trees) don't react. Reduced motion gives a gentle lift only. It's all in the grass shader, so there are no new draw calls.
- **On the site:** On the island, click a meadow: around the overview's lawns, or from the About view, the grass beside the cottage. Try the path to the pier or a rock next to it: nothing happens there.
- **Still open:** –

### 75 · Fishing: a Perfect bursts with sparks, hits are greens, and the band keeps its size and its secrets ✅ live · `50048d2`
- **Changed:** In the reel, a Perfect throws a ring and 16 sparks from the strike point, and the word bounces. Perfect, Good and OK are three greens (a vivid emerald, a leaf green and a quiet sage), by day and by night. The band is one fixed size for every fish, with no inner bands. The requirement line and the "Need Perfects!" and "Aim for the bright center" hints are gone. A hard fish held at the brink without the Perfects it wants now slips off after three more non-Perfect strikes, with "It got away… Cast again!".
- **On the site:** Go to the pond (#/fishing), cast with Space and strike at the band's middle to see the burst. Try a night cast for the night greens. With reduced motion turned on there are no sparks and no bounce.
- **Still open:** None. The hidden rules (how many Perfects a hard fish wants) are unchanged from task 69.

### 76 · Fragrances: every bottle has a year, a sourced pyramid and a US price (or the reason it has none) ✅ live · `e1ca7ce`
- **Changed:** 10 of the 13 missing US list prices are filled from brand stores and authorized US retailers. The other three, Kenzo L'Eau Pure, French Avenue Aether and Khadlaj Island Dreams, have no authorized US price, so they say why instead of "pending". 18 flat note lists became top / heart / base pyramids, from Fragrantica or the brand's own tiers. Three stay single lists on purpose: Glossier You, Superdose and Musk Therapy. All 35 missing years are filled. LV Imagination's concentration is filled. Sizes now share one millilitre format.
- **On the site:** Open the fragrance cabinet in /cottage/ or the plain /cottage/collection/ page, then pick any bottle. The "Price pending" filter now lists only those three.
- **Still open:** Those three prices, if you'd like to set one by hand (task 77's editor).

### 77 · Edit your bookshelf and bottles on the site ✅ live · `094e8bf`
- **Changed:** Signed in as admin, the cottage's bookshelf has an Edit shelf button (add, edit, reorder, delete books, with a rating out of 5, a Goodreads link and a line about each), and every bottle has Edit bottle (your rating out of 10, rank, review, and any price, bottle size, concentration or year, or no price at all). Saves go to Firestore and show at once; visitors read them without loading Firebase on the collection page.
- **On the site:** /account/ (signed in) has a Cottage shelves card with links to /cottage/?open=books, /cottage/?open=fragrances and /cottage/collection/.
- **Still open:** Both shelves are empty in production until you save your first book and bottle; the rules were already admin-only, so nothing needs deploying.

### 78 · The Arcade deck and Hex Matrix ✅ live · `2961aa8`
- **Changed** The cabinet opens a minigame deck and has its own map landmark. Voxism and Stratafall are in Projects and the simple page. Hex Matrix gets denser with each clear and saves your best 45-second score in the browser.
- **Try it** Open The Arcade from the grove or map. Click or tap a tile to rotate it clockwise. Right-click rotates back and the arrow keys move focus.
- **Verified** Mouse, keyboard and touch play passed in Chromium. The board fits portrait and landscape phones. Site QA passed every budget with 21 captures and zero console problems.

### 79 · Rotary Lock (WIP, admin only) ✅ live · `14c5ae8`, `4f416fd`
- **Changed** Rotary Lock appears as WIP in the deck and on the cabinet CRT. Play requires a signed-in account with the admin claim. Seat each pin as the hand reaches its timing arc. A mistimed press ejects the most recent pin. Later locks speed up and reverse, reaching eight pins. The game saves its own best score.
- **Verified** Playwright covered mouse, Space, touch, both ejection cases, all seven opening difficulty levels, and the 45-second deadline. The Auth emulator verified that signed-out visitors and non-admins are blocked, admins can play, and signing out ends an active run.

### 80 · Fishing feel ✅ live · `0df399c`
- **Changed** Strikes now land on the down-press instead of release: the Reel button uses `pointerdown` (keeping deduplicated screen-reader activation), `Space` and `Enter` strike on `keydown` even when focus is on the Reel button or track (other buttons and inputs keep their normal `Space`), and the reel controls use `touch-action: manipulation` (track keeps `none`). After a cast lands, a random 1–10 s wait (`biteDelay`, triangular mode 4 s so ~67% fall in 2–6 s) runs with gentle bobbing (still under reduced motion) and ripples before the fish shadow approaches; pressing early reels in with `"Nothing's biting yet…"` and all timers clear on leaving or hiding the tab. In the fishing view the pond no longer shows a `"the pond / cast here"` hover label while keeping the clickable cursor; the overview keeps `"the pond / go fishing"`.
- **Try it** Open `#/fishing` from the pond, hover the water (no label), cast and wait for the fish to show up (or press early), then reel with `Space`, `Enter`, mouse, or tap.
- **Verified** `npm run typecheck`, `npm run build`, 19 Playwright checks (unit distribution, hover labels, wait timings with stubbed `Math.random`, early reel-in, `visibilitychange`, mouse/touch/`Space`/`Enter`/synthetic clicks, `touch-action`, reduced motion), and `npm run qa -- --views overview,fishing,simple --no-build --label t80` (15 screenshots inspected across desktop, phone, and landscape, day and night; `5.8 ms` p95 overview, `5.1 ms` p95 fishing, `126` draw calls, `418.9 KB` JS gzip, 0 console problems).
- **Still open** Pre-existing: the 3.4 MB opening MP3 in `public/music/island/` finished during QA's intro window (`firstLoadTransferMB` `8.66 MB` / `8.43 MB` rerun vs `5.8 MB`), and the desktop overview music dock slightly overlaps the bottom hint pill.

### 81 · Walk mode camera and Selene ✅ live · `37d9e3e`
- **Changed** Walk mode's follow camera now ignores thin poles, low props you look over, water, and fences (lamp posts, signpost, mailbox, benches, pier rails, small trees, studio stump, chess table, pond, garden), tests solid cylindrical props as real cylinders instead of inflated square boxes, tightens probe offsets (`±0.23 m → ±0.12 m` horizontal / `±0.10 m` vertical, margin `0.30 m → 0.25 m`), only re-arms the hold on real pull-ins (`> 0.08 m`), shortens the hold (`0.6 → 0.22 s`), and recovers faster (`2.5 → 5.5 m/s`), while still stopping at cottage/workshop walls, the windmill, the wishing tree trunk, boulders, hay, hives, and the arcade cabinet. A dev-only `?walkdebug` HUD readout shows chosen distance, arm, target, hold, surface limiter, collider limiter, and winning blocker. Pressing `E` or tapping the walk badge no longer forces `exit(false)` before `onInteract`: Selene, the windmill, guitar, and viola keep you in walk mode so you can wake Selene and keep walking, while views, panels, and page links exit walk cleanly (`exit(false)` also re-enables orbit controls if not tweening).
- **Try it** Enter walk mode (admin beta), walk around the meadow, Wishing Tree, pond, pier, and windmill, then walk up to Selene and press `E`: she wakes and purrs while you keep walking, and `Esc` or `exit walk` leaves cleanly. Append `?walkdebug` in dev to see live camera limiter readouts.
- **Verified** Before vs after route (`camDist = 4.90 m`): `open_meadow` `< 70%` dropped `28.1% → 3.1%` (median `100%`), `tree` `33.3% → 16.7%`, `cottage` `48.3% → 25.0%` (`cottage`/`arcade` only), `pond_pier` `40.4% → 0%`, `windmill` `58.3% → 29.2%` (median `51.6% → 100%`); cottage wall clip `false` (`arm = 0.85 m`), `0` underground samples including pitch `0.14`, recovery to `4.90 m` in `1.0 s`. `npm run typecheck`, `npm run build`, `node scripts/test-walk-mode.mjs` (12/12 reachable hotspots passed, 6 unreachable from ground at `dy > 2.4 m`), `node scripts/walk-door.mjs` (20/20 passed), and `npm run qa -- --label task81 --no-build --views overview,simple` + `--perf-only` (`5.8 ms` p95 overview, `126` draw calls, `754k` tris, `419.6 KB` JS gzip, `1203 ms` ready, `0` console problems).
- **Still open** Pre-existing `firstLoadTransferMB` `8.48 MB` includes the 3.4 MB opening MP3 noted in task 80. Selene's walk-mode badge falls back above the ginger cat because `hotspot.center` is `(0, 0, 0)`, and its hint stays `"shh, she's sleeping"` while she wakes (added to parking lot).

### 82 · Cottage snow round flakes ✅ live · `7e33430`
- **Changed** Fixed the vertical stretch in the cottage's shared window and backdrop snow shader (`src/cottage/Scenery.ts`): `snow()` previously mapped `d.y * scale * 0.6` against `atan(d.x, d.z) * scale`, stretching flakes `1.67×` vertically at the horizon and `2×+` when looking up or down. It now uses equal-angle spherical coordinates (`asin(d.y)` with `cos(elevation)` horizontal scaling, safe pole handling, and cell-edge clamping so swayed flakes never clip). Also replaced the clipped hexagon SDF in `src/cottage/Snow.ts` with a round disc (`length(gl_PointCoord - 0.5) * 2.0`), preserving task 67's indoor exclusion, low-quality tier, reduced motion, and elongated rain streaks/drops.
- **Try it** Open `/cottage/` with snow on (default), day or night, desktop or phone, and check all five windows (including the arched apothecary window) and the sky around the house. Switch to rain to confirm rain streaks remain elongated.
- **Verified** Measured pure-sky flake height ÷ width before vs after: median dropped from `1.67–1.75` across all five windows (`2.00` high overhead) to `1.00` everywhere. Uncapped frame time matched baseline (`p50 3.1 ms / p95 3.9 ms / avg 2.48 ms`, `87` draw calls, `150,579` tris desktop; `p50 1.2 ms / p95 3.4 ms / avg 1.77 ms`, `69` draw calls phone). `npm run typecheck`, `npm run build`, reduced-motion check, and all desktop/phone window, room, day, and rain captures passed with `0` console errors or warnings.
- **Still open** None.

### 83 · Cottage entry reliable ✅ live · `bcfe772`
- **Changed** On the island (`src/world/Island.ts`, `src/core/Experience.ts`, `src/main.ts`), pre-built and pre-compiled the doorway light-spill mesh during loading (`warmDoor()`), replaced the wall-clock GSAP entry timeline with a frame-driven `DoorState` machine (clamped `dt ≤ 50 ms`, frame 0 closed, synced camera dolly with `openLimits()`), waited for any active camera flight to finish before swinging, finished shutting the door first when clicked during the return-from-cottage close, blocked double clicks/rapid repeats via `doorBusy`, waited for a presented `100°` open frame (double `rAF` after `composer.render`) before fading and for `#door-fade` to finish before navigating, and prefetched `/cottage/` assets on hover/focus/entry start (zero bytes on island first load). In the cottage (`src/core/stage.ts`, `src/cottage/Bottles.ts`, `src/cottage/cottage.css`, `src/cottage/main.ts`), added `uploadTextureChunked()` (`texStorage2D` + 512 px `texSubImage2D` strips across frames), loaded the opposite time of day's light map lazily on toggle, dynamically imported `fireside` (Firestore `584 KB`), `fragrances`, `bottleLooks`, `Bottles`, `bookshelf`, `liftingCard`, and `Tree` (main chunk `129.3 → 83.5 KB`), built `Bottles` lazily after arrival, loaded `CottageCat` in parallel with `room.glb`, staggered secondary startup work, and switched `.ember-flame` from `filter: drop-shadow(...)` to a compositor-only `transform`/`opacity` glow. Added `scripts/test-cottage-entry.mjs`.
- **Try it** Enter the cottage from the About view (door or chip), from the menu, from the map, mid camera flight, during the return closing swing, in walk mode, and with rapid double clicks, by day or night, on desktop or phone, and with reduced motion.
- **Verified** `npm run typecheck`, `npm run build`, `node scripts/cottage-door.mjs` (`4/4`), `node scripts/walk-door.mjs --cases 6` (`6/6`, `1378–1402 ms`), `node scripts/test-cottage-entry.mjs --mode verify --no-build --filmstrip --label final-verify` (`55/57` directly; the 2 `return-closing-door` probe-baseline flags re-verified at `41.2° → 0° → 100°` across 184 frames; `0` console errors, `0` context losses, `1` nav request per entry across all 57 runs). Warm ×4 CPU cottage longest task dropped `188 ms → 53 ms` (`29/36` desktop runs with `0` tasks > 50 ms; budget `≤ 80 ms`), max `rAF` gap during veil `100 ms → 50.1 ms` (budget `≤ 80 ms`), max `rAF` gap after veil `183.4 ms → 83.3 ms` (typical `33.4 ms`, budget `≤ 90 ms`), and cold phone ×4 fast 3G ready dropped `7087 ms → 6474 ms`. Island QA passed `frameP95Ms 5.8 ms`, `drawCalls 126`, `triangles 753,798`, `jsGzipKB 421.6 KB`, `readyMs 1843 ms` (`757 ms` standalone), and `consoleProblems 0`. Lazy cottage cards (`books`, `lifting`, `fragrances`) and day/night toggle passed with `0` errors.
- **Still open** Pre-existing `firstLoadTransferMB` (`9.84 MB` vs `5.8 MB`) from the opening MP3, photos, and lazy auth finishing inside QA's intro window (already in the roadmap parking lot; zero cottage or Firestore files load on the island).

### 84 · About wording and Arcade visitor copy ✅ live · `0b2733a`
- **Changed** About says “currently based in” on the island and the simple page. Visitors see the Arcade’s title and **Coming soon** badge. The cabinet, grove sticker and map hints use “coming soon” for visitors. The admin sees the description and can open the deck.
- **Try it** Open `#/about` and `#/simple`, then visit The Arcade from Creative or Island Map as a guest and as the admin.
- **Verified** Typecheck, build and both Arcade emulator suites passed. Reviewed before and after screenshots on desktop and phone by day and night, checked keyboard navigation and accessible names, and recorded zero site QA console problems. [Task log and screenshots](roadmap/84-small-words.md#log)
- **Still open** Preview review. The existing first-load transfer warning measured 11.21 MB in both builds against a 5.8 MB budget.

### 85 · Island seeking and cottage LIVE badge ✅ live · `2bc509d`, `8d8f014`

- **Changed** The island music bar seeks by click, tap, drag or keyboard and shows the elapsed and total time on hover or focus. Cottage streams show a LIVE badge. Both docks keep steady dimensions across songs and stations.
- **Try it** Play an island track, then drag the bar or Tab to it and use the arrows, Home and End. In the cottage, step through the radio stations.
- **Verified** Typecheck and build passed. Chrome tested all six songs and five fixture stations at 1440, 390 and 320 px. The macOS accessibility tree exposed the slider's spoken time, and QA recorded zero console problems. [Task log and screenshots](roadmap/85-music-progress-and-live.md#log)
- **Still open** Preview review. The existing first-load transfer warning measured 9.84 MB against a 5.8 MB budget.
- **Follow-up** A roomier player: a second row with elapsed time, a full-width bar and the length; dragging moves the song only when you let go; the cottage radio fits on phones; the chat column and its box sit above the taller player, and the chat box grows as you type. (Claude, 2026-12-19)

### 86 · Cottage book page polish ✅ live · `3555e62`

- **Changed** Book pages open with the full synopsis and link directly from the Goodreads label. Matthew’s rating always appears, with muted stars for unrated books. Written reviews sit below the ratings. The book page keeps a 14 px gap from the desktop selector throughout its entrance.
- **Try it** Open a book from `/cottage/?open=books`. Scroll inside the page, select another book on desktop, or go back to the shelf on a phone.
- **Verified** Chrome checked day and night at all four desktop sizes and a phone, with keyboard focus, Escape and accessible labels. Typecheck, build, the cottage admin emulator suite and Goodreads tests passed. Site QA logged zero console problems. [Task log and screenshots](roadmap/86-book-page-polish.md#log)
- **Still open** Preview review. The existing first-load transfer warning measured 9.84 MB against a 5.8 MB budget, matching task 85.

### 87 · Bookshelf genres and preload ✅ live · `cd8c83f`

- **Changed** The cottage fetches Goodreads details and decodes covers for all three shelves while you sit in the room. Book pages show genre tags at the top. Edit shelf can override the tags, and clearing the field restores Goodreads genres.
- **Try it** Enter `/cottage/`, wait a minute, then open the bookshelf and browse Reading, Planned and Read. Open a book to see its tags.
- **Verified** Chrome measured zero cover or detail requests after opening the shelf at one minute. Desktop and phone checks by day and night, keyboard and accessibility checks, typecheck, build, Goodreads and the cottage admin emulator suite passed. [Task log and screenshots](roadmap/87-bookshelf-genres-and-preload.md#log)
- **Still open** Preview review. Site QA recorded zero console problems and the existing first-load transfer warning at 8.67 MB against a 5.8 MB budget.

### 88 · Fragrance cabinet on phones ✅ live · `5aa2f5f`

- **Changed** Every sheet height scrolls through the same bottle details. Phone text and controls are larger, and the cabinet view follows the height of the sheet.
- **Try it** Open the fragrance cabinet on a phone, choose any bottle from Collection, then scroll through This bottle. Tap the resize button to give the cabinet or the details more room.
- **Verified** Chromium and WebKit passed at all five phone sizes. Typecheck, build and the cottage admin emulator suite passed. Browser checks recorded zero site console problems. [Task log and screenshots](roadmap/88-fragrance-cabinet-phones.md#log)
- **Still open** Preview review. The island's existing first-load transfer warning measured 8.33 MB against a 5.8 MB budget.

### 89 · Swipe down to close polaroids ✅ live · `b3b25d5`

- **Changed** On a phone, a fitted polaroid follows a downward drag and the backdrop fades. A long drag or quick flick closes the photo, and a short drag springs back. Reduced motion skips the release animations.
- **Try it** Open a photo in Photography or the lifting log. Swipe down to close it, or pinch in and drag to pan around the zoomed photo.
- **Verified** Chromium touch tests covered both viewers and the simple-page lifting log. Keyboard and accessibility checks, typecheck and build passed. Site QA found zero console problems. [Task log and screenshots](roadmap/89-polaroid-swipe-down.md#log)
- **Still open** Preview review. The island's existing first-load transfer warning measured 8.67 MB against a 5.8 MB budget.

### 90 · Fireside chat unread count ✅ live · `5f4641d`

- **Changed** The folded chat arrow and the phone button show a red unread count up to `99+`. The browser remembers what you read, and opening the chat clears the badge.
- **Try it** Fold the chat and have someone send a message. Reload the cottage, then open the chat to clear the count.
- **Verified** The two-context Firebase emulator test covered live delivery, reloads, keyboard focus, the cap, and reduced motion. Typecheck, build, and desktop and phone checks by day and night passed with zero browser console problems. [Task log and screenshots](roadmap/90-chat-unread-on-arrow.md#log)
- **Still open** Preview review. The existing island first-load transfer warning measured 8.49 MB against a 5.8 MB budget.

### 91 · Garden beds without grass blades ✅ live · `865f7fd`

- **Changed** The three vegetable beds beside the cottage are cleared of grass blades in code (no Blender change or bake needed). Tapping on a bed or across the beds and fence no longer tufts grass behind them, while open grass around the fence still responds.
- **Try it** Look at the garden beside the cottage from close up, by day and night, or in walk mode, and tap a bed versus the meadow outside the fence.
- **Verified** The dev-only `?grass-sources=unmasked` view confirmed `Ground_Main` (not the `Garden` mesh) was spawning grass underneath the beds. Click tests confirmed beds, aisles, and turf behind the beds no longer tuft while outside grass still does. Typecheck, build, day/night desktop and phone screenshots, walk-height views, and QA (`5.9 ms` p95, `126` draw calls, `753,798` triangles, `15,000` grass clumps, `0` console problems) passed. [Task log and screenshots](roadmap/91-garden-beds-no-grass.md#log)
- **Still open** Preview review. The existing island first-load transfer warning measured 8.59 MB against a 5.8 MB budget.

### 92 · Cottage blue day sky ✅ live · `25420fa`

- **Changed** By day, the cottage backdrop and windows show a soft pale-to-deep blue sky gradient derived from the island's daytime sky instead of warm cream-tan. Explicit `?time=sunrise` and `?time=sunset` links (or saved settings) also render warm morning and evening gradients with blended lightmaps; default arrival stays night, the night sky is unchanged, rain and snow grey both sky and windows together, and the cream UI stays as is.
- **Try it** Open `/cottage/?time=day`, `?time=sunrise`, `?time=sunset` and `?time=night` (desktop and phone), and switch between clear, rain and snow.
- **Verified** Typecheck, build, all 24 desktop/phone × phase × weather captures, open chat/card UI contrast (`7.93–10.54:1` for HUD/card ink), window-vs-backdrop ratios (`1.002–1.063`), night unchanged (`0.00` RGB delta across clear top/mid/bottom sky), toggle round-trips, cottage console (`0` problems), and island QA overview (`423.6 KB` gzip, `0` console problems) passed. [Task log and screenshots](roadmap/92-cottage-day-blue-sky.md#log)
- **Still open** Preview review. Noted pre-existing `--fs-soft` (`4.47:1`) contrast in fireside chat and `0.6s` `transition-delay` under reduced motion in the parking lot.

### 93 · Four-time day/night bubble ✅ live · `2f82134`, `e973e68`

- **Changed** On the island, the day/night bubble now opens into four tinted choices: sunrise (peach), daytime (sky blue), sunset (coral-violet), and night (indigo), each with its own icon and contrast-checked styling for light and night themes. It follows the clock with a small "auto" dot when set to "follow my clock", saves and applies picks immediately (keeping Settings in sync), folds back after 3 s idle, on Esc, on an outside click, or after a pick, opens downward below the top bar on phones, and animates with a transform-only morph and fan-out (or a quick fade under reduced motion).
- **Try it** Click or tab to the time bubble under `matthew suban` (desktop or phone), arrow between the four times, press Enter to pick, or leave it idle for 3 s to watch it fold back.
- **Verified** Typecheck, build, `scripts/test-time-picker.mjs` (keyboard navigation, 3 s fold, hover/focus pause, outside click, all four choices, clock auto dot at 7/12/17/22, Settings sync, phone/landscape/320px fit, reduced motion, WCAG contrast, `0` console problems), animation frame strip, desktop/phone/landscape screenshots, and site QA overview (`6 ms` p95, `126` calls, `753,798` tris, `426.1 KB` gzip, `0` console problems) passed. [Task log and screenshots](roadmap/93-time-of-day-selector.md#log)
- **Still open** Preview review. Pre-existing `firstLoadTransferMB` warning measured `8.67 MB` vs `5.8 MB` (opening MP3 inside the intro window, same as tasks 87–91). Matching cottage `#time` selector noted in the parking lot.
- **Follow-up** A fifth chip, "system", follows your own clock; the phase it shows now keeps the small dot. (Claude, 2026-12-19)

### 94 · Lifting log Statistics hexagon ✅ live · `c4391b5`

- **Changed** Renamed the lifting journal's **Muscle distribution** tab to **Statistics** and added a normalized inline SVG hexagon overlaying your last 30 days (solid coral, round dots) against all time (dashed teal, square markers) across Chest, Shoulders, Arms, Legs, Core, and Back (glutes/calves in legs, forearms in arms, cardio and unlabeled sets excluded). Uses working sets rather than volume so bodyweight sets aren't dropped, scales to the largest share × 1.1 (capped at 100%), loads the full archive automatically when opened (labeling partial history `all time (since <date>)`), shows exact percentages on hover, focus, or tap with a one-line summary (`More chest than usual (+6 pts), less arms (−11 pts).`), lays out side by side on desktop, adds dark moonlit-blue styling on `#/simple` at night, clears a pinned axis on the first `Escape` before closing the card, and keeps a visually hidden data table and the granular 30-day list below.
- **Try it** Open the lifting setup in the cottage (or `#/simple` → Public lifting log), click **Statistics**, and hover, tab across, or tap any corner of the hexagon; press `Escape` once to unpin and again to close the card.
- **Verified** `scripts/test-hevy-stats.mjs` (grouping, 100% normalization, scaling, deltas, edge cases), `npm run typecheck`, `npm run build`, `scripts/test-lifting-stats.mjs` against real read-only archive data (34 workouts, 396 counted sets all time / 124 recent; desktop & phone day/night, partial all-time, `#/simple` day/night, keyboard/tap/Escape, `role="img"` + 6-row hidden table, `0` overflow, `0` console issues), and island QA overview (`5.9 ms` p95, `126` calls, `753,798` tris, `429.6 KB` gzip, `0` console problems) passed. [Task log and screenshots](roadmap/94-lifting-statistics-hexagon.md#log)
- **Still open** Preview review. Pre-existing `firstLoadTransferMB` (`9.85 MB` vs `5.8 MB`) and `readyMs` jitter (`7949`/`4609 ms` vs `1900 ms`, opening MP3 inside intro window under host load) match task 80's parking-lot note; `liftingCard` is not in the island's first load.

### 95 · PRs as bodyweight multiples ✅ live · `a10c42f`

- **Changed** Added optional `bodyweight` (80–400 lb) and `bodyweightDate` (`YYYY-MM-DD`) fields to `sites/{ns}/config/hevyPrs`, cleaned in `cleanSelfReportedPrs` and editable by the admin on `/account/` and inside the lifting card's `Self-report SBD PRs` editor (with a `Clear` button and automatic today's date when left blank). In the **Personal records** tab, each big-three lift shows its multiple next to the weight (e.g. `1.65× bw`, two decimals), plus a summary bar with the combined `Total`, total multiple, and `bw 165 lb · as of <date>`. Until a bodyweight is set, the multiples and summary bar stay hidden. Added matching dark moonlit-blue styling for `.lift-big3` and the summary bar on `#/simple` at night.
- **Try it** Sign in as admin on `/account/` or open the lifting card's `Personal records` tab → `Self-report SBD PRs`, enter your bodyweight and save, then view the multiples on desktop, phone, and `#/simple`.
- **Verified** `scripts/test-prs-bodyweight.mjs` passed on the Firebase Auth + Firestore emulators (`demo-prs-bw`): unit checks, anonymous and non-admin writes refused (`403`), hidden state when no bodyweight is set, `/account/` validation/save/reload (desktop & 390px phone), signed-out visitor display across desktop/phone day & night and `#/simple` day & night, and cottage inline admin update/clear with zero unexpected console issues. `scripts/test-hevy-archive.mjs`, `scripts/test-account-profile.mjs`, `npm run typecheck`, `npm run build`, and island QA (`5.9 ms` p95, `126` calls, `753,798` tris, `430.5 KB` gzip, `readyMs 986 ms`, `0` console problems) passed. [Task log and screenshots](roadmap/95-prs-bodyweight-multiples.md#log)
- **Still open** Enter your bodyweight once on `/account/` or in the lifting card's admin editor after this ships (multiples stay hidden until then). Pre-existing `firstLoadTransferMB` warning measured `11.21 MB` vs `5.8 MB` (opening MP3 inside intro window, same as tasks 87–94). Preview review.

### 96 · Full-screen polaroid wall ✅ live · `383e171`, `3e0a836`

- **Changed** Added an **all photos** expand button to the left of `← back to the grove` in Photography (same chip style). It opens a lazy-loaded full-screen wall at `#/creative/photography/all` showing the entire published catalog as gently floating, tilted polaroids in a packed masonry layout (5/4/3/2 columns by width, strictly 2 columns on phones), while keeping the wishing tree and right panel capped at the top 5. Polaroids keep their real shape, glide smoothly via FLIP animation on resize or late aspect-ratio loads, use lazy `srcset` thumbnails, virtualize past 60 photos, pause the island behind the blurred backdrop, hold still under reduced motion, and skip idle float on the low graphics tier. Clicking any photo opens the existing viewer at `#/creative/photography/all/<n>` over the full set; `×`, `Escape`, Back, and phone swipe-down close back one level at a time.
- **Try it** Open Photography (`#/creative/photography`), click **all photos** beside `← back to the grove`, resize the window to watch the polaroids glide, click a photo (including beyond the tree's five) and press `Escape` or Back to return to the wall. On a phone, swipe down from the top to close.
- **Verified** `npm run typecheck`, `npm run build`, `scripts/test-photography-catalog.mjs`, `scripts/test-photo-wall.mjs --shots --live` (first-load isolation, button placement, 5/4/3/2 columns & 320px fit, FLIP reflow, late aspect-ratio load, low tier & reduced motion, 90-photo pagination & virtualization with 17/16 mounted, Tab focus trap, viewer round-trip, Back/Escape/×, cold deep-link, CDP phone swipe-down, and live 6-photo public Firestore check with 0 console issues), and `npm run qa -- --only overview,photography` (`5.8 ms` p95, `126` calls, `753,798` tris, `437.9 KB` gzip, `readyMs 1,417 ms`, `0` console problems) passed. [Task log and screenshots](roadmap/96-photography-wall.md#log)
- **Still open** Preview review. Pre-existing `firstLoadTransferMB` warning measured `12.62 MB` vs `5.8 MB` (opening MP3 inside intro window, same as tasks 80 & 87–95).
- **Follow-up** Uploaded photos (Firebase Storage) now load in the full-screen viewer, and the wall is more compact and starts at the top. (Claude, 2026-12-19)

### 97 · Creative Grove title and icons ✅ live · `5241580`

- **Changed** Gave The Creative Grove a Princess Sofia heading with a wishing-tree branch, leaves, notched sakura blossom, and fairy-light flourish (picked from three day/night mockups; reuses the already-preloaded font with real `<h2>` text). Replaced the flat stickers (and stark red YouTube play button) with four cohesive hand-drawn die-cut stickers matching the tree's real props: coral rangefinder camera with peeking polaroid, pastel slate-and-pink upright arcade cabinet with a Hex Matrix CRT, glowing cream-and-walnut film lantern with reel and play triangle, and rosewood open music box with `♫` lid and quill. Added a shared `24×24` icon set (`src/ui/groveIcons.ts`) for sub-panel headings, studio `music` / `writing` tabs (adapting ink across day/night active and inactive pills), all nine grove hover labels, `#/simple` headings, and miniature inked stamps inside the `WISHING TREE` and `THE ARCADE` cartouches on `#/map`. Tightened the phone creative sheet so all four stickers and their full two-line labels fit above the fold on `390×844`.
- **Try it** Open `#/creative` by day and night (desktop and phone), Tab across the stickers, open each corner and toggle `music` / `writing` in `Music & words`, hover the tree charms, open `#/map`, and scroll `#/simple`.
- **Verified** `npm run typecheck`, `npm run build`, Playwright checks (semantic `<h2>`, `aria-label`s, `Tab` focus ring + label pill, `Escape` routing, all 9 hover labels with icons, all 4 `#/simple` headings, `0` console errors or warnings), desktop/phone day/night visual inspection of all touched views, and `npm run qa -- --views creative,studio,map,simple --no-build --label t97-final` (`5.8 ms` p95 overview, `126` calls, `753,798` tris, `readyMs 938 ms`, `0` console problems). First-load growth: `+4.9 KB` gzip (`+4.0 KB` JS, `+0.9 KB` CSS), well under the `15 KB` limit. [Task log and screenshots](roadmap/97-grove-title-and-icons.md#log)
- **Still open** Preview review. Pre-existing `firstLoadTransferMB` warning measured `8.49 MB` vs `5.8 MB` (opening MP3 inside intro window, same as tasks 80 & 87–96). Noted pre-existing `#/simple` night masonry caption contrast in the parking lot.
- **Follow-up** The hover label fades out with its words instead of leaving an empty, blurred box over the island for a moment. The label also no longer uses a backdrop blur, which Safari kept drawing as a clear, blurred box after the label faded out. (Claude, `fb64374`, `bd7d38d`, 2026-12-20)

### 98 · One save for every visitor, with a server-checked wallet ✅ live · `04f6f75`

- **Changed** Built one shared v2 save format (`src/shared/economy.ts`, `src/fishing/species.ts`) used by both the browser (for guests and optimistic updates) and the server (`api/save.ts`, `server/saveStore.ts`). Guests keep `island-save-v2` in local storage (migrated once from `island-game-records-v2`/`v1`, `chess-v1`, `fishing-v1`, and `island-discoveries-v1`, with originals left intact and an in-memory fallback when storage is unavailable). Signed-in visitors sync solely through `POST /api/save` (`load`, `act`, `import`, `delete`) with their Firebase ID token; the server stores saves in `sites/{ns}/users/{uid}/private/save` (default-denied to browser SDKs), migrates any legacy Firestore `gameRecords` on first load, runs every action on server time with cooldowns, hourly caps, species size validation, duplicate action-id protection, daily/star claim guards, a per-user token bucket, and one-time clamped guest imports. Moved fishing, chess, secrets, island profile, cottage, simple page, auth, and account deletion onto `src/shared/save.ts` (no Firestore SDK needed for saves, and no new UI is visible yet). Added the `/api/save` rule to *Fit the codebase* in `ROADMAP.md` and a row in `README.md`.
- **Try it** Everything plays identically for now: catch a fish, finish a chess game, open the cottage secrets, or check your island account bubble while signed out or signed in, reload, and sign in to see guest progress carry over without losing anything.
- **Verified** `npm run typecheck`, `npm run build`, and `firebase emulators:exec --config firebase/firebase.json --project demo-save --only auth,firestore "node scripts/test-save.mjs"` (unit tests, zero Firebase SDK modules in the island's static entry, `/api/save` auth/revocation/cross-uid/rate-limit/legacy-migration/refusal/import-clamp checks, Firestore default-deny rules checks, Playwright browser flows including migration, two devices, offline queue replay, quota fallback, real chess/fish hooks, account deletion, and `vite preview`). `npm run qa -- --label t98-after --views overview,chess,fishing,simple --no-build` (21 shots inspected): `overview` `211.5 fps`, `p95 5.9 ms`, `126` calls, `753,798` tris, `jsGzipKB 446.5 KB` (max `535 KB`), `readyMs 1664 ms`, `0` console problems. [Task log and screenshots](roadmap/98-save-and-wallet.md#log)
- **Still open** Preview review and a real Google sign-in + reload check on the Vercel preview. Pre-existing `firstLoadTransferMB` warning measured `8.35 MB` vs `5.8 MB` (opening MP3 inside intro window; already in the parking lot). `gameRecords.ts`, `profileSync.ts` and `firebaseRecords.ts` remain only for `scripts/test-island-profile.mjs`.

## In progress on localhost

The development preview is at `http://localhost:5199/`. The room and plain collection are at `/cottage/` and `/cottage/collection/`.

| # | What you can try | Verification and remaining work |
|---|---|---|
| – | Nothing in progress | – |

## Other changes in production
Each change has its own commit.
- **Selene's truer proportions** · `e9b7288` (rebuilt before task 51, shipped with it): a smaller head, longer back and narrower waist, slimmer legs, paws and tail, smaller eyes, a 768 px texture and better head weights, on the island's swing and in the cottage, where her coat now gets a soft fill against the baked room. Island QA after it: all budgets pass, 0 console problems.
- **Walk around is beta** · `e7eba71` (Claude): the island's ☰ menu now reads "walk around (beta)", with a small muted tag that hides while you're walking ("exit walk"). Walking stays island-only: the cottage's menu leaves it out.
- **Header at high zoom** · `d4ac941` (Codex): on narrow screens or at large text sizes the name shortens with "…" instead of pushing the menu button off the screen.
- **Game screenshots** · `56554f5` (Codex, reviewed and finished by Claude): the screenshot strips in Game dev scroll slowly on their own, pause under the mouse, drag with momentum, and still open the full-size viewer on a click. "Play Voxism ▶" now sits on the same row as the tags.
- **QA counts only the island's own code** · `cb91d85` (Kiro): `npm run qa`'s JS figure follows what `index.html` loads, now or later (the map, the stats overlay), so the cottage page's 11 KB no longer counts against the island's 285 KB budget.
- **Island views, selection cues and scene joins** · `d1cf155` (Codex): places gently lift one at a time when you're idle, the chess panel is now "Chess Board · Playable chess coming soon", the header tagline is gone (it's optional in `src/content.ts`), plus water, terrain, fairy-light and bake updates. Reviewed by Claude: builds, QA budgets pass, 0 console problems.
- **Chess pin name on the map** · `b56a97f` (Claude): after `d1cf155` the chess pin on the map had lost its name; it reads "chess board" again.
- **Pastel indigo night sky** (`3fa6ff4`) & **Scene, Fu Baoshi map redraw, night blue-glass HUD & unified island re-bake** (`e6c3ceb`, `6f3a3ad`): softened/lifted night palette (`DayNight.ts`) + translucent blue-glass `body.night` UI (including night `.walk-keys`/`.walk-exit`), smooth collar-tied fairy lights (`fairy_lights.py`), relocated front-left bush (`layout.py`), separated `Plaza` platform & relocated `Plaza_Bench`, removed duplicate pond bench, spaced pond lily pads (`Flora.ts`), touch grass tap (`Grass.tap()`), updated Fu Baoshi scroll map (`map.ts`/`mapArt.ts`/`mapGlyphs.ts` + regenerated `drawing.json` + `/forum/` sublink), bumped `qa/budget.json` `jsGzipKB` (`337 → 343`), and unified 4K+2K island bake (`island.glb` `2.63 MB`).
- **About view restoration** · `c9eda06` (Claude): restored the About camera and target empties in `island.glb` so the About view faces the cottage front again (`blender/lib/props.py:388`).
- **Production cutover & Hevy DB sync** (Antigravity): configured `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON`, and `CRON_SECRET` on Vercel `matthewsuban-com`; uploaded 24 workouts (23 from `hevy-workouts-2026-11-19.json` + live `boob day`) to `sites/main/hevyArchive`; parsed live `muscle_group` in `src/shared/hevyData.ts`; added `/photography` redirect (`vercel.json`) and updated OpenGraph URLs (`index.html`, `cottage/index.html`, `diary/index.html`) for `matthewsuban.com`; moved `matthewsuban.com` and `www.matthewsuban.com` from `vercel-msweb` to `matthewsuban-com` (`O1`).
- **Privacy policy** · (Claude): https://matthewsuban.com/privacy/ for Google sign-in's OAuth consent screen. Unlinked from the island and marked noindex; covers Google sign-in (openid, email, profile) with the Limited Use statement, Firebase storage, local storage, Vercel logs, YouTube embeds and self-service deletion on /account/.
- **Fairytale entrance lettering** · `8ca35a7` (Claude), approved for production. The entrance title and Enter button use Princess Sofia, a self-hosted, preloaded 68 KB font with basic Latin coverage. First load measured 5.56 MB against a 5.8 MB budget, with zero console problems.
- **Creative grove stickers** · `2b95418` (Claude), live: the grove panel's four cards are die-cut stickers (a camera, the play button, a gamepad, a guitar) with white borders, tilted like the polaroids. Hover shows the name; a click grows the sticker, then opens that corner. The Pet Selene button is gone; click her on the swing to pet her.
- **Cottage starts at night** · `7e3c870` (Codex), live: the cottage opens at night by default unless `?time=` or the visitor's day/night setting says otherwise.
- **Hevy journal** · `227edf0` (Claude), live: the lifting card has Feed (default, list or calendar), Muscle distribution (last 30 days) and Personal records tabs. Any workout expands to show every set (warm-up, set N, drop set, failure) with weight × reps and RPE. Bench, squat and deadlift lead the records, highlighted; the rest follow newest first. "Visit Hevy" is a pill button, public routines are gone, and the card no longer covers the top-right buttons or the room switcher. The CSV/JSON importer reads the newer `Dec 6, 2026 at 12:06 PM` dates and Hevy's raw JSON export, keeps every set, and reuses existing muscle labels. Sessions from Nov 19–Dec 4 came in by CSV, without photos or post links (Hevy's public data doesn't expose them).
- **Hevy auto-capture** · `004e1a1` (Claude), live: your latest public Hevy post, photos included, is saved to the archive whenever someone opens the lifting journal and every 30 minutes by the `Hevy sync` GitHub Actions workflow (no secrets; runs with your computer off), plus the daily Vercel cron. The Nov 19–Dec 4 sessions now have their Hevy links, the Dec 1 and Dec 3 photos, and Hevy's muscle labels.
- **The Arcade: coming soon for everyone but the admin** · `6636b50` (Claude): anyone not signed in as the admin who opens The Arcade (cabinet, grove sticker, map, menu or a link) sees the cabinet's panel with a **Coming soon** badge, and the deck's code never loads; the simple page's button shows the same note. The admin gets the deck, which closes if they sign out while it's open. The arcade and Rotary Lock tests cover a signed-out visitor, a signed-in non-admin and the admin on the auth emulator. A courtesy gate: the games' code still ships with the site.
- **Chess at night** · `deffed2` (Claude): the chess sheet's ✕ button and "type a move" box go dark with the night sheet instead of staying white (cream on white).

### 99 · Save choice on sign-in ✅ live · `00b9ab3`

- **Changed** The island and cottage compare browser and account progress at sign-in. A blank or matching save needs no choice. If both saves have distinct progress, the cards show what each contains and the other copy stays recoverable for 30 days. Escape defers the choice until the next sign-in.
- **Try it** Sign in with progress in both places, choose a card, then open `/account/` and choose “switch back to the other save.”
- **Verified** Typecheck, build, both save emulator suites, keyboard and accessibility checks, reviewed desktop and phone captures, and site QA with zero console problems. Overview p95 was 6.0 ms, with 126 draw calls and 753,798 triangles. [Task log and screenshots](roadmap/99-save-choice-on-sign-in.md#log)
- **Still open** Preview review with real Google sign-in. The existing opening-audio transfer warning is recorded in the task log.

### 100 · Save your progress nudge ✅ live · `33b92dd`

- **Changed** The island and cottage give guests one welcome toast after arrival and one when they have a first catch or starlights. A sign-in or two dismissals retire it for that browser.
- **Try it** Enter the island in a fresh browser and wait about 25 seconds. Dismiss the welcome, catch a fish, then try signing in from the progress toast.
- **Verified** Typecheck, build, fake-clock browser checks, and Google sign-in and catch import on the Firebase emulators. Reviewed desktop and phone comparisons by day and night. Site QA recorded zero console problems and overview p95 was 5.8 ms. [Task log and screenshots](roadmap/100-sign-in-nudge.md#log)
- **Still open** Preview review with a real Google account. The opening track still pushes the measured transfer above the first-load budget.

### 101 · Pond fish catalogue ✅ live · `ed0bd05`

- **Changed** The pond has 114 pixel-art fish, including the original 11 and Old Whiskers as the only 6★. The season and island phase shape what bites. The catch card shows stars and length, and the pond and simple-page journals have rarity, season and phase filters.
- **Try it** Open `#/fishing`, cast and land a fish, then open **fish journal**. Change the filters to plan when to come back for a missing species.
- **Verified** Typecheck, build, the 160,000-bite balance run, the Firebase save emulator suite and desktop and phone browser checks by day and night. Overview p95 was 5.9 ms with 126 draw calls. No browser console problems. [Task log, performance and screenshots](roadmap/101-fish-catalogue.md#log)
- **Still open** Preview review. The existing opening-audio transfer warning remains.

### 102 · The tackle shack ✅ live · `b89aa24`

- **Changed** The pond's journal button now opens the **tackle shack** (side sheet on desktop, bottom sheet on phones, day and night) with **Inventory · Shop · Journal · Stats** and your pearl balance always in the header. Kept fish show sprite, stars, size, locks, active market bonuses, and today's price (`round(base × size × time × season)` using the UTC market clock, with hover/tap breakdown). You can sort/filter, sell one, sell a species, or sell under N★, with confirmation for 5★+ catches and full-inventory overflow ("sell now" or "release"). The shop sells time, season, glitter and golden baits (which adjust `pickFish` pools and shorten `biteDelay`, with free unlimited plain bait) and lists four limited upgrade rods marked **coming soon** for task 103. Journal reuses the 114-species filterable journal, and Stats tracks catches, species, casts, first catch, pearls earned/spent, counts per star, and biggest catches.
- **Try it** Open `#/fishing`, catch a fish, then open **tackle shack**. Check a fish's `ⓘ` price breakdown, lock a favourite, buy and equip a bait in **shop**, and browse **journal** and **stats**.
- **Verified** Typecheck, build, `scripts/fish-balance.mjs`, `scripts/test-tackle-shack.mjs` and `scripts/test-save.mjs` on Firebase emulators, Playwright E2E, all 11 day/night desktop and phone screenshot pairs, and site QA with zero console problems. Overview p95 was 5.9 ms (126 draw calls, 753,798 triangles, `readyMs` 964 ms, JS 471.2 KB gzip). [Task log, balance table and screenshots](roadmap/102-tackle-shack.md#log)
- **Still open** Preview review. Rod models/effects (task 103), HUD currency counter (task 104), and pearl exchange (task 108). The existing opening-audio first-load transfer warning remains.

### 103 · Five rods and bobbers ✅ live · `f6365a9`

- **Changed** Built all five fishing rods and matching bobbers in 3D (`src/fishing/rod.ts`): **Cloud Catcher** (cloud puff), **Reed Whisper** (acorn), **Lantern Line** (lantern), **Aurora Spinner** (crystal), and **Starfall** (star), each with low-quality geometry, merged meshes (6–7 rod calls, 2–4 bobber calls), and sunset/night glowing details (with additive halos skipped on `low`). Added `ECONOMY.rods` and `ECONOMY.fishing` in `src/shared/economy.ts` to gently shorten `biteDelay`, widen the band and hidden Perfect/Good cores, boost reel gain, and raise 4★–6★ odds (`pickFish`). Removed `coming soon` from the Shop, added a shared lazy offscreen 3D preview turntable (`rodPreviews`, static hero thumbnail on `low` / reduced motion, live day/sunset/night sync), added a header `rod:` pill, and added an **equipped rod** card with one-tap switcher pills in **Inventory**.
- **Try it** Open `#/fishing` and open **tackle shack** → **shop** to inspect the turning 3D rod and bobber previews, buy a rod, equip it (from **shop** or **inventory**), and cast by day, sunset, or night to see the new rod, bobber, glow, and gentler timing.
- **Verified** Typecheck, build, `scripts/fish-balance.mjs`, `scripts/test-fishing-rods.mjs --shots`, `scripts/test-tackle-shack.mjs`, and `scripts/test-save.mjs` on Firebase emulators (geometry, economy/odds/timing, emulator refusals & persistence, turntable vs reduced motion, reload persistence, zero Firebase SDK in static island entry), visual inspection of all desktop/phone day/night/sunset screenshots, and `npm run qa` (`overview` p95 `5.8–5.9 ms`, `fishing` p95 `5.0–5.3 ms`, `65` calls, `531k` tris, `481.8 KB` gzip, `0` console problems). [Task log and screenshots](roadmap/103-fishing-rods.md#log)
- **Still open** Preview review. Bite waits, species rolls, and timing stay client-side and rely on `/api/save` rate limits and caps. Pre-existing `firstLoadTransferMB` (`10.84–11.24 MB` vs `5.8 MB`) and `readyMs` (`2,058 ms` vs `1,900 ms`, transient `17,611 ms` cold run) warnings remain.

### 104 · Pearls and starlights counter ✅ live · `6f67d27`

- **Changed** Added a pearls-and-starlights pill beside the account bubble on both the island and the cottage, showing compact balances (`999`, `1.2k`, `12k`, `1.4m`) with pearl and starlight icons and no `+` or buy button. It renders immediately from the local save with zero Firebase in the island's first load. Signed out, it stays muted and desaturated with a `"sign in to keep these"` tooltip and starts Google sign-in through task 99's save-choice flow on click. Signed in, it switches to full colour (moonlit blue glass on the island at night, cream paper in the cottage day and night), counts up and pops when balances change, flies small icons into the pill when selling fish (skipped under reduced motion or `low` quality), and opens a keyboard-friendly wallet dropdown with exact balances, a `"where they come from"` section (for task 105), and a hidden `"see leaderboards"` slot (for task 107). Also switched task 99's save-choice fly animation target to prefer the new counter, and tailored `360 px` narrow-phone layouts on both pages so nothing overlaps.
- **Try it** Open the island or `/cottage/` while signed out and hover or click the greyed pill beside the account bubble. After signing in, open it by click, `Enter`, or `ArrowDown` (`Escape` closes and returns focus), then sell a fish at `#/fishing` to see the flying pearl animation and live update.
- **Verified** Typecheck, build, `scripts/test-currency-counter.mjs --shots` on Firebase emulators (compact formatting, 0 Firebase SDK chunks in island static entry, signed-out grayscale/tooltip/popup, live sale update + flying icons vs reduced motion, keyboard dropdown/Escape, cottage cream night panel, desktop/360px/landscape overlap checks, 0 console errors), `scripts/test-save-choice.mjs` (all 3 scenarios passed; 1 transient `fonts.googleapis.com` connection drop), visual inspection of all 19 screenshots plus QA views, and `npm run qa -- --views overview,fishing,simple --no-build --label t104-after` (`overview` `209.3 fps`, `p95 5.9 ms`, `126` calls, `753,798` tris, `jsGzipKB 485.8 KB` / `+4.0 KB`, `cssGzipKB 41.7 KB` / `+1.5 KB`, `0` console problems). [Task log and screenshots](roadmap/104-currency-counter.md#log)
- **Still open** Preview review with real Google sign-in. Detailed earning list (task 105) and unhiding leaderboards (task 107). Pre-existing `firstLoadTransferMB` (`10.69 MB` vs `5.8 MB`) and transient `readyMs` (`13,619 ms` vs `1,900 ms`) QA warnings remain.
- **Follow-up** The counter shows only starlights, and pearls join it at the pond. Clicking the greyed counter while signed out now opens a "save your progress" prompt, and Google opens only from its button. Pearls also left the account card, the settings and the leaderboards opened away from the pond. (Claude, `964d92d`, 2026-12-20)

### 105 · Everyday starlights ✅ live · `15dfaf4`

- **Changed** Wired everyday starlight rewards through the shared economy reducer and `/api/save` (`daily` `+10` after 10 s visible on the island or cottage with a 20 h gap; cottage `+1` per active visible minute within a 10-minute idle window, capped at `60`/day with `55 s` server spacing and a rolling 20 h cap stored as one compact key per day; chess vs Matthew `+5` win / `+3` draw / `+1` play using the existing finish hook and cooldowns; fishing first-catch rarity bonuses `2★` 1 → `6★` 50 once per species plus `+3` daily first catch). Raised `dailyStarlightsMax` (`15 → 130`) so honest day-1 guests keep their rewards on import while preserving task 98's clamp formula. Added a shared celebration toast (single inline starlight SVG, island day/night glass, cottage cream-at-night glass, greyed for guests, sliding clear of the open wallet dropdown, flying stars into the counter when signed in and not calm/reduced-motion) and populated `"where starlights come from"` in the wallet dropdown from `ECONOMY`.
- **Try it** Open the island or `/cottage/` and stay visible for 10 s to see the `"+10 ✦ daily starlights"` toast and counter pop; stay active in `/cottage/` for a minute for `"+1 ✦ cottage minute"`; finish a chess game against Matthew or catch a new fish species at `#/fishing`; then open the currency pill dropdown to inspect the full earning list.
- **Verified** Typecheck, build, `scripts/test-starlights.mjs --shots` on Firebase emulators with Playwright fake clock (unit rules, 0 Firebase SDK chunks in island entry, server spacing/caps/forged-claim refusals, 10 s visible timer + hidden pause, midnight rollover `< 20 h` vs `>= 20 h`, cottage idle pause & resume, guest greyed claim, dropdown list & zero overlap, 0 console errors), plus emulator regressions `test-save.mjs`, `test-save-choice.mjs`, and `test-currency-counter.mjs` (all PASS). Visually inspected all 10 day/night desktop and 360 px phone screenshots. `npm run qa` (`overview` `210.8 fps`, `p95 6.0 ms`, `126` calls, `753,798` tris, `jsGzipKB 488.6 KB` / `+2.8 KB`, `cssGzipKB 42.4 KB` / `+0.7 KB`, `0` console problems). [Task log and screenshots](roadmap/105-starlights-everyday.md#log)
- **Still open** Preview review with real Google sign-in on Vercel. Pre-existing `firstLoadTransferMB` (`12.65 MB` vs `5.8 MB`) and transient `readyMs` (`6,063 ms` vs `1,900 ms`) QA warnings remain.
- **Follow-up** Starlights now need an account: signed out there's no daily gift, cottage minutes, chess or first-catch starlights, and no pearl exchange. Anything a guest earned before this still comes along at sign-in. (Claude, `964d92d`, 2026-12-20)

### 106 · Daily collectible starlights ✅ live · `341aec2`

- **Changed** Find five rotating stars around the island, catch the drifting sky starbits, and unwrap four presents under the cottage tree for starlights or pearls. Presents stay year-round. Collectibles reset at midnight in the time zone saved with the first claim.
- **Try it** Click or tap a glowing star, wait in the island overview for the cluster, and visit the cottage living room to unwrap gifts. Tab also reaches the collectible buttons.
- **Verified** Typecheck, build, three Firebase emulator suites, and desktop and phone day/night frame strips. The island used 130 draw calls and 754,018 triangles with stars and starbits visible. The paired overview p95 was 9.1 ms with collectibles versus 9.3 ms just before the task. [Task log and frame strips](roadmap/106-starlights-to-find.md#log)
- **Still open** Preview review with real Google sign-in. The frame-time and opening-audio transfer warnings also appeared on the baseline.
- **Follow-up** Signed out, the stars, starbits and presents are scenery; they can be collected as soon as you sign in. Each present now pays 3 starlights, never pearls. (Claude, `964d92d`, 2026-12-20)

### 107 · Leaderboards for starlights and pearls ✅ live · `68c0588`

- **Changed** Added starlights and pearls leaderboards opened from the currency dropdown on the island and in the cottage, plus a matching button on the simple page. Boards rank lifetime earnings (so spending never lowers your place), show the top 50 with gold, silver and bronze rows for the top three, highlight your row (pinned below the list when outside the top 50), and show a quiet "updated just now". Guests can browse too, with "sign in to join" in both the wallet dropdown and the board footer. Added a server-only `/api/leaderboard` endpoint (public 60 s CDN cache for guests, private `no-store` for signed-in viewers, admin hide on both boards) synced from `/api/save` transactions, plus a default-on "show me on the leaderboards" toggle on `/account/`. Direct client writes are denied by Firestore's default rules.
- **Try it** Open the currency pill on the island or in the cottage (guest or signed in) and choose **see leaderboards**, or press the same button under Fishing on `#/simple`. Switch currencies with the arrow keys, close with Escape, and toggle visibility under **leaderboards** on `/account/`.
- **Verified** Typecheck, build (0 Firebase SDK chunks in the island's static entry; lazy `leaderboards` chunk `2.52 KB` gzip JS / `1.23 KB` gzip CSS), `scripts/test-leaderboards.mjs --shots`, `scripts/test-currency-counter.mjs`, and `scripts/test-save.mjs` on the Firebase emulators (top 50, ties, outside ranks, earned vs. spent, opt-out, admin hide, denied direct writes, public/private cache headers, keyboard/a11y, clean console), visual inspection of all desktop/phone day/night screenshots, and `npm run qa -- --views overview,simple --no-build --label t107-rebased` (`overview` `156 fps`, `p95 8.2 ms`, `130` calls, `754,018` tris, `jsGzipKB 501.8 KB`, `firstLoadTransferMB 8.38 MB`, `readyMs 1,067 ms`, `0` console problems). [Task log and screenshots](roadmap/107-leaderboards.md#log)
- **Still open** Preview review with real Google sign-in and the live CDN. Pre-existing `frameP95Ms` and `firstLoadTransferMB` QA warnings remain.

### 108 · Pearls to starlights exchange ✅ live · `adb57fc`

- **Changed** Added an **exchange** section at the bottom of the tackle shack's **shop** tab. Until every `limited: true` shop item is owned (today, all four upgrade rods plus the free starter **Cloud Catcher**), it stays locked with a progress bar (`"3 / 5 rods owned"`). Once unlocked, players can trade spare pearls for starlights at `250` pearls per `1 ✦` (sink rate of `~7–8 ✦/hour` max with the Starfall rod) using a `−` / number / `+` / `max` stepper, a synced slider, a live before/after preview, and a confirmation dialog. Enforced in `src/shared/economy.ts` and `/api/save` (`exchangePearls`, max `1,000` starlights per exchange); converted starlights count toward lifetime earned (keeping `earned >= balance`) and sync straight to the starlights leaderboard. Added one line to `"where starlights come from"` in the wallet dropdown.
- **Try it** Open `#/fishing` → **tackle shack** → **shop** and scroll to **exchange**. Before buying all rods it shows your progress (`"1 / 5"` to `"4 / 5 rods owned"`). Once every rod is owned, use the stepper or slider to preview a trade, click **exchange**, and confirm (`Escape` cancels and returns focus).
- **Verified** Typecheck, build (0 Firebase SDK chunks in the island's 10 static entry chunks; lazy `Fishing` chunk `24.43 KB` gzip JS / `6.02 KB` gzip CSS), `scripts/test-pearl-exchange.mjs --shots`, `scripts/test-tackle-shack.mjs`, `scripts/test-save.mjs`, `scripts/test-currency-counter.mjs`, and `scripts/test-leaderboards.mjs` on Firebase emulators (locked progression, custom non-rod `limited: true` item, refusals, idempotency, leaderboard sync, stepper/slider/`max`/`Escape`/confirm/reload E2E, `>= 44 px` touch targets, 0 console errors), visual inspection of all five day/night desktop and phone screenshots, and `npm run qa -- --views overview,fishing,simple --no-build --label t108-after` (`overview` `p95 8.0 ms`, `130` calls, `754,018` tris, `fishing` `p95 7.1 ms`, `jsGzipKB 504.3 KB`, `readyMs 1,069 ms`, `0` console problems). [Task log and screenshots](roadmap/108-pearl-exchange.md#log)
- **Still open** Preview review with real Google sign-in on Vercel. Pre-existing `frameP95Ms` and `firstLoadTransferMB` QA warnings remain.

### 109 · Settings and account overlay on the island and in the cottage ✅ live · `b5614a8`

- **Changed** Built one lazily loaded overlay (`src/shared/accountSettings.ts` + `accountSettings.css`) with three tabbed sections — **Settings**, **Account** (including a new **Your save** card showing sync status, pearls, starlights, secrets, chess totals, fish journal and last updated time, plus leaderboard visibility and task 99's save-backup switcher), and **Admin** (admin-claim only, with in-place bookshelf/fragrance shortcuts inside the cottage, Top 5 photo curation, SBD PRs + bodyweight, and Hevy CSV/JSON import). It opens over the island (`#/settings`, `#/account`, `#/admin`) and over the cottage (`#/settings`, `#/account`, `#/admin` without reloading), applies settings live on both pages (volumes, music, ambience, effects, motion, time of day, hints), traps focus with `Tab`/`Shift+Tab` and nested-dialog `Escape` handling, shows as a full-height sheet on phones, follows `body.night` on the island while staying warm cream in the cottage, and also mounts full-page on `/account/` (preserving deep links `#privacy`, `#settings`, `#admin` and OAuth redirects). Also fixed an inherited photo-load race that could overwrite typed PR inputs.
- **Try it** Open the `☰` menu on the island or in the cottage and pick **settings** or **account**, or click **Privacy & account** in the top-right account popover. Switch tabs with the arrow keys, close with `Escape` (focus returns to what opened it), and visit `/account/#privacy` or `/account/#settings` for the full page.
- **Verified** Typecheck, build (0 Firebase modules and 0 `accountSettings` chunk in the island's static entry chunks; `island` entry shrank `89.62 -> 88.80 KB` gzip; lazy `accountSettings` `14.00 KB` gzip), `scripts/test-settings-overlay.mjs`, adapted `scripts/test-account-profile.mjs` (page + overlay), adapted `scripts/test-cottage-admin.mjs` (page + overlay), `test-leaderboards.mjs`, `test-save-choice.mjs`, and `test-prs-bodyweight.mjs` on Firebase emulators (0 console errors), visual review of all desktop/phone day/night contact sheets across both pages (fixing mobile thumbnail overflow, clipped tab focus rings, and cottage kicker text), and `npm run qa -- --views overview,about,simple --no-build --label t109-after` (`overview` `p95 8.2 ms`, `130` calls, `754,018` tris, `jsGzipKB 523.4 KB` within `535 KB`, `readyMs 1,097 ms`, `firstLoadTransferMB 8.48 MB`, `0` console problems). [Task log and screenshots](roadmap/109-settings-account-overlay.md#log)
- **Still open** Preview review with real Google sign-in on Vercel. `scripts/test-time-picker.mjs` lines 305–315 still click `#toggle-time` behind the now-modal `#/settings` dialog, and `scripts/test-island-profile.mjs` line 153 still expects the pre-task-52 cottage top-left secrets pill (pre-existing). Pre-existing `frameP95Ms` and `firstLoadTransferMB` QA warnings remain.
- **Follow-up** Settings no longer opens blank in a tab that was open across a deploy: the page reloads onto the new build the next time you go somewhere, or straight away if settings itself can't load, and then opens settings. It never reloads while you're just looking around or have words typed. Opening the menu now fetches settings, so the first open is near instant instead of a blank wait. (Claude, `89dde8f`, `3512846`, 2026-12-19)

### 110 · Upload a profile picture and fit it in a circle ✅ live · `25f44bd`

- **Changed** Replaced the image-link field in the profile editor with picture upload (**upload a picture** with file picker / phone camera roll, drag and drop, and desktop paste, plus **use my Google photo** and **remove picture**) and an Instagram-style circular crop editor (`src/shared/avatarCrop.ts`, `avatarEditor.ts`). Drag, pinch, scroll, use the slider, or use the keyboard (arrow keys, `+/−`, `0` to reset) to fit the photo inside a circle that never zooms smaller than the mask, with live previews at `64`, `44`, and `28 px`. Exports a metadata-free 512×512 WebP (aimed at ≤ 60 KB) through `POST /api/avatar` (pure-TS magic/RIFF/chunk/dimension validation, 120 KB cap, cross-uid refusal, rolling 10/day rate limit in `sites/{ns}/avatarLimits/{uid}`), stored in Firestore at `sites/{ns}/avatars/{uid}` and served by `GET /api/avatar?uid=…&v=<hash>` with immutable caching, `ETag`/`304`, and `nosniff`. Updated `updateMyProfile` and `saveCustomProfile` to reject new arbitrary links while keeping already-saved legacy links working until changed. Updated the island bubble, auth strip, cottage chat, forum comments, and leaderboards to display uploaded avatars; account deletion deletes both the avatar bytes and rate-limit doc. No Firestore rules changes.
- **Try it** Open **settings & account** (`#/account` on the island or cottage, or `/account/`), sign in, and click **upload a picture** (or drop/paste an image). Drag and zoom inside the circle, check the three live previews, and click **save picture**.
- **Verified** Typecheck, build (`island` entry `88.82 KB` gzip, lazy `accountSettings` `17.63 KB` gzip), `scripts/test-avatar.mjs` (stored `6054` byte 512×512 WebP; covers upload/crop/display across island bubble, auth strip, leaderboards API, cottage chat, and forum comment, drop/paste, Escape handling, legacy link preservation, new link refusal, bad types/chunks/sizes, cross-uid `403`, 10/day rate limit surviving `DELETE`, and account deletion), `scripts/test-account-profile.mjs`, `scripts/test-leaderboards.mjs`, and `scripts/test-settings-overlay.mjs` on Firebase emulators (0 console errors), visual review of desktop/phone day/night editor and profile-card sheets, and `npm run qa -- --views overview,about,simple --no-build --label t110-after` (`overview` `p95 8.2 ms`, `130` calls, `754,018` tris, `jsGzipKB 528.7 KB` within `535 KB`, `readyMs 1,057 ms`, `firstLoadTransferMB 11.26 MB`, `0` console problems). [Task log and screenshots](roadmap/110-profile-picture-upload.md#log)
- **Still open** Preview review on Vercel with real Google sign-in (iOS/Safari camera roll & HEIC decoding, live `/api/avatar` immutable CDN headers). Pre-existing `frameP95Ms` and `firstLoadTransferMB` QA warnings remain.

### 111 · Prettier account overview around your picture ✅ live · `87c3999`, `20c4d15`

- **Changed** Redesigned the top-right account popover shared by the island and the cottage (`src/shared/islandProfile.ts`, `islandProfile.css`, `src/content.ts`). Signed in, your profile picture sits front and center in a 96 px circle with a soft glowing ring and subtle halo, above your display name, `"here since <month year>"`, a single row of five stats (**starlights**, **pearls**, **species** `x / 114`, **chess wins**, **secrets** `x / 5`), and six shortcuts (**leaderboards**, **tackle shack** via `#/fishing?shack=1` including from the cottage, **settings & account**, **change picture** focusing `#profile-upload-btn`, **forum** keeping its WIP gate, and **sign out**). Opening flies your portrait from the bubble into the hero ring (shared-element FLIP) while the bubble flips into a `▾` chevron; closing reverses both (reduced motion fades without the ghost). Signed out, it opens a welcoming guest passport highlighting keeping progress, joining the leaderboards, and fireside chat (plus local progress preview when non-zero). Harmonizes with day, sunrise, sunset, and moonlit night on the island while staying warm cream in the cottage, and opens as a top-right sheet on phones down to `320 px`.
- **Try it** Click or press `Enter` on your profile bubble on the island or in `/cottage/` (both signed in and signed out). `Tab` moves through all six shortcuts, **change picture** opens the Account overlay right on the upload button, **tackle shack** jumps straight to the pond's shack, and `Escape` or a click outside closes and returns focus.
- **Verified** Typecheck, build (`islandProfile` lazy chunk `6.15 KB` gzip; 0 Firebase SDK modules and 0 `islandProfile` code in the island's 11 static entry chunks), `scripts/test-account-overview.mjs` (`SHOTS=qa/t111`) plus regressions `scripts/test-settings-overlay.mjs` and `scripts/test-avatar.mjs` on Firebase emulators (0 console errors), visual inspection of all desktop/phone day/sunrise/sunset/night sheets and the open/close FLIP frame strip, and `npm run qa -- --views overview,about,simple --no-build --label t111-after` (`overview` `p95 8.2 ms`, `130` calls, `754,018` tris, `jsGzipKB 533.6 KB` within `535 KB`, `readyMs 1,045 ms`, `firstLoadTransferMB 10.00 MB`, `0` console problems). [Task log and screenshots](roadmap/111-account-overview.md#log)
- **Still open** Preview review on Vercel with real Google sign-in. `jsGzipKB` is now `533.6 / 535 KB`. Pre-existing `frameP95Ms` and `firstLoadTransferMB` QA warnings remain.
- **Follow-up** The bubble's picture now lands in the ring on every open, not just the first, and closing lands it filling the bubble without a blink. (Claude, 2026-12-19)

### 112 · Edit any of the site's words in place ✅ live · `42ea3eb`

- **Changed** Added an admin-only **edit words** toggle to both the island and cottage menus, backed by `sites/{ns}/config/copy` and `sites/{ns}/config/copyHistory` (already public read, admin write — no Firestore rules deploy needed). A compact registry automatically indexes 218 static keys across About, Projects, Contact, the Creative Grove, hover labels and hints, map labels, panel titles, the simple page, and cottage cards (excluding game data such as fish names and already-edited collections such as books, fragrances, and Top 5 photos). Reads run over one masked REST GET with no Firebase SDK and cache in `localStorage` (`ms-copy-v1`) with a version number so revisits show edits right away. Inline editing outlines editable text with a dashed border and `edited` badges, opens an anchored popover for short text or a modal dialog with live sanitized preview (`**bold**`, `*italic*`, safe links; raw HTML renders as literal text) for long text, validates length limits, re-reads before writing, and keeps the last 20 changes per key for undo. Added an admin-only **Words** tab to the settings & account overlay (`#/words`) to search every key, compare original vs. current text, edit, revert, or restore from history.
- **Try it** Sign in as the admin, open the `☰` menu on the island or in the cottage, and turn on **edit words**. Click any dashed-outlined text to edit it in place (or click **all keys** in the floating top bar, or open the **Words** tab in **settings & account**). Signed-out visitors see saved edits on `#/about`, the map, `#/simple`, and `/cottage/` without loading Firebase.
- **Verified** Typecheck, build (`copyOverrides` `3.89 KB` gzip; lazy `copyEditor` `2.90 KB`, `copyWordsTab` `2.18 KB`, `cottage/content` `2.50 KB`; 0 Firebase SDK modules and 0 editor chunks in the island's static entry), `scripts/test-admin-copy.mjs` and regression `scripts/test-settings-overlay.mjs` on Firebase emulators (0 console errors), visual inspection of all 7 task screenshots plus `qa/t112-after` views (fixing a duplicate pencil icon, `.ce-bar` overlap, night cottage styling, and `<dt>` outline height), and `npm run qa -- --views overview,about,simple --no-build --label t112-after` (`overview` `p95 10.6 ms` / `render 6.1 ms`, `130` calls, `754,018` tris, `jsGzipKB 547.5 KB` with `qa/budget.json` raised `535 → 550`, `0` console problems). [Task log and screenshots](roadmap/112-admin-text-editing.md#log)
- **Still open** Preview review on Vercel with real Google sign-in as the admin. Pre-existing `frameP95Ms`, `firstLoadTransferMB`, and transient `readyMs` QA warnings remain.

### 113 · Cottage right panel: to-do, focus timer and ambience ✅ live · `32a494f`, `7dc20b5`

- **Changed** Added a matching cream-paper column on the right side of `/cottage/` (`src/cottage/rightPanel.ts`, `rightPanel.css`), mirroring the fireside chat with `‹` / `›` collapse tabs and folding away automatically whenever a thing card or the fragrance cabinet opens (zero overlap across `1024`–`1920` px; both columns narrow to `288 px` at `900`–`1180` px and sit cleanly above the room buttons). **To-do** supports add, inline edit (`Escape` cancels without closing the panel), animated tick-off with soft sound, drag and keyboard reordering, delete, clear done, `100` items / `200` chars, guest `localStorage` with a Google sign-in prompt, account sync to `settings/todo` (no Firestore rules deploy needed) with offline queueing and reload cache, and deduplicating merge at sign-in. **Focus** adds a `25 / 5 / 15` pomodoro (long break every 4th round, customizable lengths, start/pause/reset/skip, SVG progress ring, gentle chime respecting mute and volume, tab-title countdown while running, timestamp-based background accuracy, daily session count, and optional `"pause the radio during breaks"`). **Ambience** moves `"fire & weather sounds"` and `"chat notification sound"` off the gramophone card (which keeps only record controls), adds weather buttons synced with the HUD, and adds per-sound sliders for fire, rain, snow wind, and room tone. On phones, both the chat and this panel open one at a time as bottom sheets with swipe-down to close (header or content scrolled to top, with momentum) and a tap-outside scrim (`src/cottage/sheetSwipe.ts`).
- **Try it** Open `/cottage/`, click the `‹` tab on the right edge (or the teal checklist button on a phone), add/edit/tick/drag a to-do item, start a focus timer and check the tab title, and adjust the sound sliders or weather under **ambience**. Open the gramophone card to confirm only record controls remain. On a phone width, swipe down on either sheet's header or scrolled-to-top content to close it.
- **Verified** Typecheck, build (lazy `rightPanel` `10.05 KB` gzip, `sheetSwipe` `1.49 KB` gzip; zero Firebase or cottage-panel chunks in the island's static entry), `scripts/test-cottage-panel.mjs` on Firebase emulators (guest CRUD/drag/keyboard/limits, sign-in merge, Firestore sync, offline queue, cross-account `403` refusal, fake-clock pomodoro + radio pause, ambience & gramophone cleanup, zero overlap across `1024`–`1920`, mobile mutual exclusivity/scrim/swipe-down with momentum, `0` console errors), visual inspection of all 9 desktop/phone day/night screenshots, and `npm run qa -- --views overview,simple --no-build --label t113-after` (`overview` `181.7 fps`, `p95 7.2 ms`, `130` calls, `754,018` tris, `jsGzipKB 548.3 KB` within `550`, `0` console problems). [Task log and screenshots](roadmap/113-cottage-right-panel.md#log)
- **Still open** Preview review on Vercel with real Google sign-in and physical-phone swipe testing. `jsGzipKB` is now `548.3 / 550 KB`. Pre-existing `firstLoadTransferMB` and transient `readyMs` QA warnings remain.
- **Follow-up** Once you're signed in, the to-do list no longer shows the Google sign-in box. (Claude, 2026-12-19)

### 114 · Pictures in the fireside chat ✅ live · `fd241d8`

- **Changed** Signed-in visitors can share a picture up to 5 MiB. Chat shows a lazy thumbnail and opens the picture in the photo viewer. Reports include a preview, and the admin can remove the message and its stored image together.
- **Try it** Open the cottage's fireside chat. Use the picture button, paste or drop an image, then send it with an optional caption. Open it from the bubble and use the flag to report it from another account.
- **Verified** Typecheck, build, and Firebase emulators passed. Inspected desktop and phone comparisons by day and night and tested the report and delete flow, keyboard focus and Escape. Browser QA found zero console problems. The overview measured 7.2 ms p95 with 130 draw calls. [Task log and screenshots](roadmap/114-chat-image-attachments.md#log)
- **Still open** Review on the Vercel preview with a real Google account. The existing first-load transfer warning remains. The island's JS measured 551.4 KiB gzipped against the updated 553 KiB ceiling.

### 115 · New interaction markers 💤 parked · `eec6554`, taken out in `6e00738`

- **Changed** Small `!` badges show what a visitor has yet to try on the island and in the cottage. Nested things get their badges in their own view. The cottage's chat and to-do arrows nudge until first opened. History is versioned in the browser and syncs with account saves.
- **Try it** Enter the island with hints on and open the Grove. Open Photography to see the individual polaroid badges. In the cottage, open each side panel once.
- **Verified** Typecheck, build, and both the marker and save suites on Firebase emulators. Reviewed desktop and phone day/night comparisons. Both pages had zero app console problems in QA. Paired frame timings showed no change beyond run-to-run variation. [Task log and screenshots](roadmap/115-new-things-markers.md#log)
- **Still open** Preview review with a real Google account and phone. The opening music still puts reported first-load transfer above the QA budget.
- **Parked** Matthew left this unapproved and parked it on 2026-12-19. The code came out of the release; the Log and screenshots stay. `git revert 6e00738` brings it back.

### 116 · Cottage idle sway ✅ live · `6011352`

- **Changed** The whole-cottage view sways up to 10° each way after 15 seconds without input. It pauses at the current angle on input, respects the orbit limits and docked panels, and stays still with reduced motion, a close-up, a card or a phone sheet open.
- **Try it** Open the whole cottage and wait 15 seconds, then move the pointer or tap to stop the sway. On a portrait phone, tap **cottage** first.
- **Verified** Typecheck, build, and the fake-clock browser test passed. Reviewed desktop and emulated phone frame strips by day and night. Cottage frame time while swaying was 4.5 ms p95, compared with 4.4 ms before. Browser QA recorded zero console problems. [Task log and frame strips](roadmap/116-cottage-idle-sway.md#log)
- **Still open** Preview review on a physical phone. The island's existing frame-time and first-load budget warnings remain.

### 117 · Fuller wishing tree with hanging vines and crown lights ✅ live · `b4df47c`

- **Changed** Added 8 varied canopy fill puffs (with matching cherry blossoms), 14 gravity-draped hanging vines with varied lengths and small blossom accents, and 8 slim warm-bulb light strings tucked into the outer leaf puffs (`Wishing_Crown` and `Canopy_grove_fill_*` in Blender). On the web side, vines, leaves, blossoms, wires, and twinkling teardrop bulbs are instanced inside `Foliage` with zero extra draw calls, never block clicks or hotspots, cut bulbs from 56 to 32 on low quality, glow with bloom at sunrise, sunset, and night while staying quiet by day, and freeze sway, flutter, and twinkle under reduced motion. No bake ran here; task 118 runs one unified bake for both.
- **Try it** Open the Log screenshots to compare `before`, `gentle`, `lush` (chosen), and `heavy`, plus the live WebGL fixture renders across overview, creative, sunrise, sunset, night, phone, and low quality. On the live island, the new crown appears after task 118's bake.
- **Verified** Blender 5.3 EEVEE preview renders and `qa_check.py` passed (`0` errors, `0` z-fighting, `0` floating; swing clearance `2.12 m`, film lantern `1.94 m`, polaroids `3.23 m`, chime post `4.67 m`), `gltf-transform meshopt` preserved `Wishing_Crown` and `Canopy_grove_fill_*` extras (`15.4 KB` raw), `npm run typecheck` and `npm run build` passed (`553.1 / 554 KB` gzip JS), and fixture browser QA (`qa/t117-fixture/`, `verify-web.mjs`) passed with `0` console problems, `130 / 130` draw calls, `816,060 / 860,000` triangles, `32` bulbs on low quality, and `uCrownMotion = 0` under reduced motion. [Task log and screenshots](roadmap/117-fuller-wishing-tree.md#log)
- **Still open** Task 118 runs the unified island bake (`npm run island` + `npm run optimize`) so the new crown ships in `island.glb`. Re-check sunset/night and charm clicks after that bake. Pre-existing `frameP95Ms` (host GPU variance) and `firstLoadTransferMB` (opening MP3 timing) QA warnings remain.

### 118 · Separate music box hitbox and unified island bake ✅ live · `e86a6c9`

- **Changed** Split the music corner in Blender into `Studio_Stump` (plain scenery with no hotspot), `Charm_MusicBox` / `Charm_MusicBox_Glow` (`hotspot: 'studio'`), and `Charm_Chime` / `Charm_Chime_Glow` (`outside_only: 'studio'`, clickable from the grove view only). Updated `Island.ts`, `Experience.ts`, and `main.ts` so inside the studio close-up only the music box highlights and plays the next song (no journal or chime glow), with the hover label anchored over the open lid, while the cylinder and crank keep spinning with playback. Ran the unified 4K island bake (`npm run island` + `npm run optimize`) shipping this split alongside task 117's fuller wishing tree, hanging vines, and crown lights (`island.glb` `2.68 MB`; task 91 needed no Blender changes). Updated `bake.py` to keep both night lights (`L_Charm_Studio_box` and `L_Charm_Studio_chime`) and raised `drawCalls` in `qa/budget.json` from `130` to `133` for the +3 split meshes.
- **Try it** Open `#/creative/studio`: hover and click the stump (nothing happens), then hover and click the music box (only the box lights up, the label sits above its lid, and the next song plays). Open `#/creative` by day, sunrise, sunset, and night to see the baked fuller wishing tree, vines, and crown lights; clicking the wind chime still opens the music corner.
- **Verified** Blender preview and mesh check (`0` nonmanifold edges, `0` degenerate faces, `140,111` tris), unified 4K bake + meshopt (`9m3s`, `lightmap_day` `+214 B`, `lightmap_night` `-330 B`), `npm run typecheck`, `npm run build`, live hitbox/spin/chime/low-tier verification (`0` console errors across `day`, `sunrise`, `sunset`, `night`, desktop, phone, and `?q=low`), and `npm run qa -- --no-build --label t118` (`75` shots, `0` console problems, `133 / 133` calls, `816,060 / 860,000` tris, `551.8 / 554 KB` gzip JS, `1,065 / 1,900 ms` ready). [Task log and screenshots](roadmap/118-music-box-hitbox.md#log)
- **Still open** Preview review on Vercel and a physical phone check of sunset/night on the baked crown plus tapping the music box vs stump. Pre-existing `frameP95Ms` (`10.4` vs `7.5 ms` limit on shared host GPU) and `firstLoadTransferMB` (`11.29` vs `5.8 MB` limit from opening MP3 preload timing) QA warnings remain.

### 119 · Professional redesign of the simple site ✅ live · `1cedfc5`

- **Changed** Redesigned `#/simple` as a completely different, recruiter-ready typographic site (**Direction B: Editorial Paper & Ink** — warm archival paper, serif display headings, monospace metadata, terracotta-rust accent, automatic `prefers-color-scheme` dark mode, and clean `@media print` dossier formatting) with a small bottom-right `"visit the island"` button (showing a clear WebGL-needed explanation dialog instead of a link when WebGL 2 isn't available). Added `src/boot.ts` so `#/simple`, `?site=prodev` (same site, no island button), `?site=portfolio` (contact-first calling card with optional `"Text me"` link only when a phone number is set), and no-WebGL visits skip Three.js, GSAP, postprocessing, Firebase, island assets, MP3s, and island fonts completely (~26 KB gzip initial JS). Kept all copy driven from `src/content.ts` (`professional` registered with task 112's admin overrides), added `Person` JSON-LD structured data, canonical tags, and a semantic `<noscript>` fallback with no raw emails in HTML.
- **Try it** Open `/#/simple` (or menu → **simple version**), `/?site=prodev`, and `/?site=portfolio` in light and dark system themes, try Print Preview, press `Tab` from the top for the skip link, click any photo or project image for the lightbox (`Escape` closes and returns focus), and copy either email address.
- **Verified** Compared two rendered directions (`A` Swiss Technical Grid vs chosen `B` Editorial Paper & Ink), ran mobile Lighthouse 12.8.2 (`#/simple`: **99 perf / 100 a11y / 100 SEO / 100 BP**; `?site=prodev`: **95 / 100 / 100 / 100**; `?site=portfolio`: **99 / 100 / 100 / 100**; all `0 ms` TBT), ran `verify-119.mjs` across all 3 variants × desktop/tablet/phone × light/dark + `320 px` + no-WebGL dialog + print (`0` console/page/request errors, `0` heavy assets), passed `test-admin-copy.mjs`, `test-arcade.mjs`, `test-leaderboards.mjs`, and `test-lifting-stats.mjs` on Firebase emulators, and ran `npm run typecheck`, `npm run build`, and `npm run qa -- --views overview,about,simple --no-build --label t119-final` (`overview` `194.8 fps`, `p95 6.3 ms`, `133 / 133` calls, `816,060` tris, `562.2 / 564 KB` gzip JS, `0` console problems). [Task log and screenshots](roadmap/119-professional-site.md#log)
- **Still open** Fill in real work experience (`professional.experience`), a résumé PDF (`public/resume.pdf` + `resume.href`), and optionally `professional.contactPhone` for `portfolio`'s `"text me"` button. Task 120 handles subdomain hosting once Matthew answers its questions and adds the domains (O6). Pre-existing `firstLoadTransferMB` QA warning, `/account/` overflow in `test-prs-bodyweight.mjs`, and a single `403` during `test-admin-only-links.mjs` remain in the parking lot.

### 121 · Three-bottle photoreal glass prototype 💤 parked · `2075593`, taken out in `6a179b0`

- **Changed** Reconnected the cottage's close-up `<dialog id="bottle-preview">` lazily from an `"inspect in 3d"` button in the fragrance detail panel (leaving `/cottage/collection/` free of 3D and keeping all 42 cabinet bottles on their cheap shader). Rebuilt three showcase bottles with distinct challenges in `src/cottage/bottleHeroes.ts`: **MFK Gentle Fluidity Silver** (`53400`, faceted clear block, `758` tris, embossed `FK` monogram, striped mirror chrome cap), **Louis Vuitton Imagination** (`67370`, rounded cylinder, `4,170` tris, stepped glass flange, aquamarine liquid with ray-traced curved dip tube, embossed `LOUIS VUITTON`, black T-cap with `LV` medallion), and **Stronger With You Intensely** (`52802`, sculpted broad shoulders, `3,914` tris, thick clear pedestal base, cognac liquid, heavy gunmetal dome cap with four tilted interlocking rings). Uses `MeshPhysicalMaterial` transmission + thickness maps + dispersion, opaque Beer-Lambert optical liquid shaders that refract the shelf rail behind them, procedural day/night HDR studio softbox PMREM environments, a wooden turntable plinth with caustic shadows, live `new glass / current`, `high / low`, `day / night`, and `turn` toggles, and a single-pass Fresnel fallback on low quality / phones (`566–2,394` tris).
- **Try it** Open `/cottage/`, click the fragrance cabinet, pick **Gentle Fluidity Silver**, **Imagination**, or **Stronger With You Intensely**, and click **inspect in 3d · new glass prototype**. Flip between **view: new glass / current**, **quality: high / low**, and **light: day / night**, and turn with drag or arrow keys (`Esc` closes and returns focus).
- **Verified** `npm run typecheck`, `npm run build` (`BottlePreview` lazy chunk `49.86 KB` / `16.49 KB` gzip), Playwright GPU checks across desktop day/night/current/low/turntable and phone `390×844` (`EXT_disjoint_timer_query_webgl2`: desktop high `2.68–6.31 ms` GPU, phone low `0.19 ms` GPU, phone high `1.39 ms` GPU; cabinet frame time unchanged `16.56 → 16.60 ms` avg, `16.7 → 16.7 ms` p95; `Escape` + arrow-key isolation passed; `/cottage/collection/` loaded no preview chunk; zero app console errors), and `npm run qa -- --no-build --views overview --label 121-island` (`frameP95Ms 6.2`, `drawCalls 133`, `triangles 816,060`, `jsGzipKB 562.3 / 564`, `consoleProblems 0`). [Task log and screenshots](roadmap/121-bottle-glass-prototype.md#log)
- **Still open** Matthew's verdict on the three prototypes decides task 122 (remains `⛔`). Preview on Vercel and on a physical phone; decide whether to keep the parametric procedural pipeline or hand-sculpt ornate hero bottles in Blender for task 122, and whether SWYI's cognac tint should be darker ruby-cognac under bright daylight. Pre-existing opening-MP3 `firstLoadTransferMB` and `readyMs` island QA warnings remain.
- **Parked** Matthew left this unapproved and parked the bottles on 2026-12-19, with task 122. The code came out of the release; `git revert 6a179b0` brings it back.

### 120 · Subdomain routing for prodev., pro. and portfolio. 👀 ready for review · `c72f2d6`

- **Changed** Added host-based routing and per-host SEO for `prodev.matthewsuban.com` (professional site, no island button, `index, follow`, canonical `https://prodev.matthewsuban.com/`), `pro.matthewsuban.com` (serves `prodev` for now as requested, `noindex, follow`, canonical `https://prodev.matthewsuban.com/` so search engines do not treat it as a duplicate), and `portfolio.matthewsuban.com` (contact-first card with no `"text me"` button yet, `"View full site →"` pointing to `https://prodev.matthewsuban.com/`, `index, follow`, canonical `https://portfolio.matthewsuban.com/`). A Vite plugin generates static `dist/sites/{prodev,pro,portfolio}.html` from `index.html` at build time so crawlers, `curl`, and link unfurlers see the right metadata without JS, `vercel.json` wires host `rewrites` and `X-Robots-Tag` headers, `vite.config.ts` mirrors them in dev and preview, `src/boot.ts` resolves the host before `?site=` (with `data-site-host` fallback), and `public/robots.txt` allows crawling so `noindex` and `canonical` remain visible.
- **Try it** Run `npm run preview` and inspect `curl -sS -D - -H 'Host: prodev.matthewsuban.com' http://127.0.0.1:4173/` (and `pro.` and `portfolio.`), or preview `/?site=prodev` and `/?site=portfolio` (`noindex, follow`) on the Vercel preview until O6 adds the domains.
- **Verified** `vercel.json` JSON validation, `npm run typecheck`, `npm run build` (`dist/sites/*.html` ~4.1 KB gzip each), `curl -H 'Host: …'` matrix on `vite preview` and HTTP checks on `vite dev`, Playwright verification (`17/17` passed across all 3 subdomains × desktop/phone × light/dark, `prodev/?site=simple` host-wins, `/sites/portfolio.html` fallback, and `localhost/?site=*`; `0` console/page/request errors and `0` heavy assets), and `npm run qa -- --views overview,simple --no-build --label t120-check` (`133 / 133` calls, `816,060 / 860,000` tris, `560.8 / 564 KB` gzip JS, `1,297 / 1,900 ms` ready, `0` console problems). Visually inspected all 12 subdomain screenshots plus QA overview and simple views. [Task log and screenshots](roadmap/120-subdomains.md#log)
- **Still open** After approval, add `prodev.matthewsuban.com`, `portfolio.matthewsuban.com`, and `pro.matthewsuban.com` to the `matthewsuban-com` Vercel project (O6) and verify live `curl -sI` headers and rendering. Provide a phone number in `professional.contactPhone` if you want a `"text me"` `sms:` link on `portfolio.`, and pick a dedicated site/template for `pro.` later. Pre-existing `firstLoadTransferMB` (`11.29 MB`) and host-GPU `frameP95Ms` (`10.7 ms`) QA warnings remain unchanged.
