# 97 · The Creative Grove: a better title and icons

**Size:** M · **Bake:** – · **Depends on:** 14, 23, 78 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "better creative tree title and logos for stuff (I'll leave it up to you to improve this)"

## Goal

The Creative Grove gets a title worth looking at and a matching set of icons for its corners (photography, music, the arcade, writing, and the rest), used consistently wherever the grove shows up.

## Where to start

- The grove's words in `src/content.ts` (the creative section and its titles), and its panel in `src/ui/panels.ts`.
- The die-cut stickers (commit `2b95418`: a camera, a play button, a gamepad, a guitar) in `src/ui/stickers.ts`.
- Hover labels for the tree and its charms, map glyphs in `src/ui/mapGlyphs.ts`, and the simple page.
- The entrance font, Princess Sofia, is already self-hosted (`src/assets/fonts/`).

## Prompt

1. **Title.** Mock up three directions as screenshots in the Log, for example: hand-lettered SVG wordmark with small leaves; Princess Sofia with a leaf flourish; a carved-wood sign. Pick one and say why. Build it as a crisp SVG or a font heading, keeping real heading text for screen readers and search.
2. **Icons.** Draw a consistent set of SVG icons for the grove's corners, hand-drawn in the site's style, working by day and night. Use them in the panel's stickers, the hover labels if they help, the map glyphs where it fits, and the simple page.
3. Everything is drawn in code or by hand as SVG. No paid image generation (see AGENTS.md).

## Done when

- [x] Before and after screenshots of the grove panel, the stickers, the map and the simple page, desktop and phone, day and night.
- [x] `npm run typecheck` and `npm run build` pass. The first load grows by less than 15 KB (measured). No console errors.

## Log

**2026-12-19 · Antigravity · ready for review**

### Title directions
Three mockups were rendered live over `#/creative` by day and night before choosing:

![Three title directions for The Creative Grove, day and night](img/97-title-directions.jpg)

- **A · Princess Sofia + sakura flourish (picked):** reuses the self-hosted, already-preloaded `Princess Sofia` font (`0 KB` extra font weight), keeps real semantic `<h2 id="panel-title">The Creative Grove</h2>` text for screen readers and search, sits lightly on the frosted glass panel by day and night, leaves clean clearance for the close button, and stays compact on phones. Day eyebrow (`#a44d35`) and night glow (`#f4bca7` / `#fff2dc`) stay legible, with gentle fairy-light twinkling disabled under reduced motion.
- **B · Botanical arch crest + wordmark:** nice crown motif, but drops `"The"` and relies on SVG `<textPath>`, which wraps poorly on narrow screens.
- **C · Carved-wood hanging plaque:** fits the plaza signpost literally, but feels heavy over the translucent night glass panel and eats more vertical space on phones.

### What changed
- **Where the prompt differed from the code:** `src/ui/mapGlyphs.ts` holds the Chinese calligraphy outlines (`云中浮岛`) for the map inscription rather than place icons; the interactive map landmarks and cartouches live in `src/ui/map.ts` and `src/ui/mapArt.ts`. Kept `mapGlyphs.ts` untouched and wired monochrome/tinted cartouche stamps into `mapArt.ts` instead.
- **New `src/ui/groveIcons.ts`:** shared warm-plum inked SVG family (`#3c313b`) in the island's pastel palette:
  - `groveTitleHeader()` renders Direction A (`Princess Sofia` heading, paired sprig eyebrow, curved branch, green leaves, notched 5-petal sakura blossom, warm fairy-light dots).
  - Compact `24×24` icons for `creative`, `photography`, `games`, `video`, `studio`, `music`, `writing`, `guitar`, `viola`, and `selene`.
  - `MAP_STAMPS` miniature inked emblems for `WISHING TREE` and `THE ARCADE` cartouches on `#/map`.
- **Re-drawn `src/ui/stickers.ts`:** replaced the flat icons (and stark red YouTube rectangle) with four cohesive `120×120` hand-drawn die-cut vinyl stickers modeled directly after the wishing tree's real props:
  - **Photography:** coral-and-cream rangefinder camera with a mini polaroid tucked behind it.
  - **The Arcade:** pastel slate-blue and sakura-pink upright cabinet with a glowing Hex Matrix CRT, joystick, buttons, and brass coin door.
  - **Video:** glowing cream-and-walnut hanging film lantern with a reel, play triangle, and coral tassel.
  - **Music & words:** rosewood open music box with inlaid `♫` lid, brass comb/cylinder, winding key, floating note, and quill.
  - Softened the die-cut paper backing at night via `.sticker-flood` (`#fffaf0` → `#e6dfd1`) and subtle brightness drop.
- **Wired consistently across views:**
  - `src/ui/panels.ts`: Direction A title on `#/creative`, matching icons beside sub-panel headings (`Photography`, `The Arcade`, `Video`, `Music & words`), `music` / `writing` studio tab icons (with `--icon-ink` adapting cleanly on active/inactive tabs across day and night), and matching icons on `#/simple` section headings.
  - `index.html` + `src/main.ts`: compact grove icon rendered inside `#label` when hovering `creative`, `photography` / `photo:*`, `games`, `video`, `studio`, `guitar`, `viola`, `writing`, or `selene`.
  - `src/ui/map.ts` + `src/ui/mapArt.ts`: tiny inked stamps inside the `WISHING TREE` and `THE ARCADE` cartouches, with `fitLabels()` accounting for the stamp offset (`+14` units total width).
  - `src/styles.css`: Day/night title, icon, tab, and label styling, reduced-motion twinkle/transition guards, and tighter phone creative-sheet spacing so all four stickers and their full two-line labels fit above the fold on `390×844` without clipping.
- **Decisions:** Left `src/content.ts` unchanged since the existing grove words (`The Creative Grove`, `Photography`, `The Arcade`, `Video`, `Music & words`) already read cleanly; no paid image generation was used; `src/ui/mapGlyphs.ts` stayed untouched (calligraphy inscription).

### Screenshots
![The Creative Grove before and after, desktop and phone, day and night](img/97-grove-before-after.jpg)

![All nine hover labels and four die-cut stickers, day and night](img/97-icons-and-labels.jpg)

![Map cartouche stamps (desktop and phone), active music tab (day and night), and simple page](img/97-map-and-simple.jpg)

### Checks
- `npm run typecheck` and `npm run build` pass (`0` errors).
- **Playwright verification (desktop day/night, phone day/night):**
  - `<h2>` exposes exact text `"The Creative Grove"` in `"Princess Sofia", Georgia, serif` with `aria-labelledby="panel-title"`.
  - All 4 sticker `aria-label`s match; keyboard `Tab` shows the focus ring (`solid 2px`) and reveals the label pill (`opacity: 1`).
  - `Escape` steps back `#/creative/studio` → `#/creative` → `#/`.
  - All 9 hover labels (`creative`, `photography`, `games`, `video`, `studio`, `guitar`, `viola`, `writing`, `selene`) display their matching inline SVG icon cleanly.
  - All 4 `#/simple` grove headings (`Photography`, `The Arcade`, `Video`, `Music & words`) show matching icons with zero duplicate headings.
  - Visually inspected desktop and phone day/night captures (`creative`, `photography`, `games`, `video`, `studio` music + writing tabs, `map`, `simple`, `landscape`). Zero console errors or warnings.
- **QA (`npm run qa -- --views creative,studio,map,simple --no-build --label t97-final`, 21 shots):**
  - `overview`: `211.5 fps`, p95 `5.8 ms` (max `7.5`), render `4.2 ms`, `126` draw calls (max `130`), `753,798` triangles (max `860,000`), `readyMs` `938 ms` (max `1900`), `consoleProblems` `0`.
  - `photography`: `309.2 fps`, p95 `4.8 ms`, `75` calls; `fishing`: `275.2 fps`, p95 `5.0 ms`, `63` calls.
  - **First-load growth (measured, deterministic):**
    - `island-*.js`: `74.45 KB` → `78.27 KB` gzip (**`+3.82 KB`** gz; total JS `437.9` → `441.9 KB` gz, `+4.0 KB`).
    - `island-*.css`: `11.02 KB` → `11.88 KB` gzip (**`+0.86 KB`** gz; total CSS `33.6` → `34.5 KB` gz, `+0.9 KB`).
    - `mapArt-*.js` (lazy-loaded): `15.23 KB` → `15.39 KB` gzip (`+0.16 KB` gz).
    - **Total first-load growth: `+4.9 KB` gzipped** (well under the `15 KB` limit; `0` extra HTTP requests, fonts, or images).
  - Note: QA's `firstLoadTransferMB` reported `8.49 MB` (baseline `4b1e892-dirty` was `12.62 MB`) due to the pre-existing 3.4 MB opening MP3 finishing inside the intro window (already in the parking lot from task 80).
- **Still open:** Preview review. Noticed pre-existing pale caption text inside `#/simple` masonry polaroids in night mode (`.simple .masonry figure` keeps a white card while text switches to light ink); added to the parking lot in `ROADMAP.md`.

### Follow-up · 2026-12-19 · Claude

- **What changed:** Matthew saw a blurred, empty box over the wishing tree on the live site. Each time the pointer left a thing (or the overview's slow spin carried a thing out from under a still pointer), the hover label wiped its words at once but took 0.2 s to fade, so for 4–10 frames it showed as an empty pill. At night that pill also blurs the scene behind it. The label now keeps its last words while it fades. New words still appear the moment the next thing is hovered.
- **How I checked it:** A frame-by-frame probe held the pointer still on 99 points over the grove for 90 frames each, at night. On the live build, 27 points showed a visible empty label (4–10 frames each). With the fix, none did; 13 points still change hover as the island turns, which is expected. A mid-fade capture shows "Video / the film lantern" fading out with its words ([before and mid-fade](img/97-followup-label-fade.jpg)). Typecheck and build pass; the 8-page smoke test is clean.
- **Second follow-up (2026-12-20):** Matthew still saw a clear, blurred box (no tint, no words) on matthewsuban.com after the first fix. The box was the size of a label, so it was the label itself: its words and tint had faded to nothing, but its night-time backdrop blur was still drawn. Chrome draws nothing for an element faded to zero, which is why my Chrome probes never showed it. Safari is known to keep drawing an element's backdrop blur through an opacity fade, and to mishandle the fade itself. The label no longer has a backdrop blur (at night its background goes from 0.82 to 0.94 opaque, so it reads the same), and it is fully hidden (`visibility: hidden`) once its 0.25 s fade ends. The hint and notice already hid that way; the label was the only blurred piece that hid by fading alone. Checked in Chrome at night: shown, mid-fade and after ([strip](img/97-followup-no-blur.jpg)); after the fade, the label's opacity is 0 and its visibility is hidden. The empty-label probe still finds 0 points; the 8-page smoke test is clean. Not checked in Safari itself: there is no WebKit build on this Mac, and Safari can't be automated without changing its settings.
