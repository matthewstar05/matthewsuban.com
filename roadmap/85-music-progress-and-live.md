# 85 · Music: a scrubbable progress bar on the island; LIVE and a steady size on the cottage radio

**Size:** S · **Bake:** – · **Depends on:** 58, 59, 65 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add a progress bar with scrubbing onto the main page and a live indicator on the cottage lofi stream music controller"
>
> "make it so taht lofi cottage radio not change size on radio swap"

## Goal

The island's music player shows how far into the song you are, and you can drag to any point. The cottage's lofi player says **LIVE** instead, because a stream can't be scrubbed. Neither player changes size when the song or station changes.

## Where to start

- The island dock: `src/ui/musicDock.ts` and `musicDock.css` (tasks 58 and 65). The audio is `src/audio/Playlist.ts`: MP3s in an audio element, so `currentTime` and `duration` are available.
- The cottage radio: `src/cottage/LofiRadio.ts` (YouTube live streams from `words.radio.stations`) and `src/cottage/radio.css`. Task 59 made it "the same little player": check how much of the dock it shares.

## Prompt

1. **Island progress bar.**
   - A slim bar in the dock showing elapsed and total time. Click or drag to seek. Arrow keys move ±5 s; Home and End jump to the ends.
   - It's a `role="slider"`, with `aria-valuetext` like "1:23 of 3:45".
   - Times show on hover and focus.
   - The hit area is at least 24 px tall even though the bar is thin.
   - It updates at most once per frame, and only while visible.
   - It matches day, sunrise, sunset and night. It fits phones without making the dock taller than it is now.
2. **Cottage LIVE badge.** In the same place, live stations show a small red dot and "LIVE", with no seeking. The dot pulses gently (it holds still under reduced motion). Mark stations in content with `live: true`, so a recorded mix could later get a progress bar.
3. **Steady sizes.** The cottage player keeps one width and height across every station, on desktop and phone. Long titles are clipped with an ellipsis or a slow marquee inside a fixed width. Numbers use `tabular-nums`. Do the same for the island dock across songs.

## Done when

- [x] Dragging, clicking and the keyboard all seek on the island. A screen reader announces the position.
- [x] The cottage shows LIVE for every live station.
- [x] A test steps through every cottage station and every island song and asserts the player's bounding box never changes (desktop and phone).
- [x] `npm run typecheck` and `npm run build` pass. Screenshots of both players (day and night, desktop and phone) are in the Log. No console errors.

## Log

### 2026-12-19 · Codex

- The island dock shows progress for the current MP3. Click, tap or drag on the bar, or Tab to it and use the arrows to move five seconds at a time. Home and End go to the beginning and end. Hover or focus shows the elapsed and total time. The dock samples playback in the island's existing frame loop while it is visible.
- The cottage marks all five stream stations **LIVE**, including the December station. Each player reserves its title column and keeps the same outer dimensions as tracks or stations change.
- **Decisions.** The players share `src/ui/musicDock.ts` and `src/ui/musicDock.css`. Cottage placement lives in `cottage.css`, and `radio.css` styles the YouTube frame. The shared row shows the seek bar on the island or the LIVE badge in the cottage. The island displays time in the artist row during hover or focus to keep the 60 px desktop and 54 px phone heights. The slider becomes available when the current MP3 has loaded its duration. Cottage fallback records leave the badge hidden. The dot is static on low quality and with reduced motion.
- **Island screenshots.** [Desktop day](img/85-island-desktop-day.jpg) · [desktop night](img/85-island-desktop-night.jpg) · [phone day](img/85-island-phone-day.jpg) · [phone night](img/85-island-phone-night.jpg) · [before and after](img/85-island-compare.jpg) · [sunrise and sunset](img/85-island-sunrise-sunset.jpg)
- **Cottage screenshots.** [Desktop day](img/85-cottage-desktop-day.jpg) · [desktop night](img/85-cottage-desktop-night.jpg) · [phone day](img/85-cottage-phone-day.jpg) · [phone night](img/85-cottage-phone-night.jpg) · [before and after](img/85-cottage-compare.jpg)
- **Verified.** Typecheck and build passed. `scripts/test-music-dock.mjs` used the six local MP3s and a YouTube player fixture to exercise all five stations. It checked each dock's bounding box at 1440, 390 and 320 px, mouse and touch seeking, the four arrow keys, Home and End, Tab focus, the phone volume popup's Escape behavior, and the LIVE dot with reduced motion. Chrome's macOS accessibility tree exposed the named slider and its value description as “0:05 of 3:08.” I inspected the before and after day, night and compact layouts. The browser suite and site QA recorded zero console errors or warnings, including on the simple page.
- **Performance.** Measured with `npm run qa` on the last approved island build (`b3e690f`), the checkout before this task (`683f7a3`), and the music change. The dock adds 2.1 KB of gzipped island JS. Models stayed at 5.98 MB and images at 21.51 MB.

  | Metric | Approved build | Before 85 | After 85 | Budget |
  | --- | ---: | ---: | ---: | ---: |
  | Worst frame p95 | 6.0 ms | 5.8 ms | 6.0 ms | 7.5 ms |
  | Draw calls | 126 | 126 | 126 | 130 |
  | Triangles | 753,798 | 753,798 | 753,798 | 860,000 |
  | JS gzip | 418.8 KB | 422.5 KB | 424.6 KB | 535 KB |
  | First-load transfer | 11.21 MB | 12.62 MB | 9.84 MB | 5.8 MB |
  | Ready | 1245 ms | 1054 ms | 1056 ms | 1900 ms |

- **Still open.** Preview review. The existing first-load transfer warning makes the QA command exit with code 1. The harness counts the full size of any media file whose request finishes before the intro ends, including the randomly selected first MP3. The cottage station checks used the fixture for stream playback.
- **Review.** I read the diff after the covering checks and skipped a separate review agent.

### 2026-12-19 · Claude (follow-up, `8d8f014`)

- **Changed.** A roomier player: a second row with elapsed time, a full-width bar and the length; dragging moves the song only when you let go; the cottage radio fits on phones; the chat column and its box sit above the taller player, and the chat box grows as you type.
- **Checked.** `npx tsc --noEmit`, `npm run build`, and `scripts/test-music-dock.mjs` against the built preview, all passing with no console problems; screenshots on desktop and phone, day and night.
