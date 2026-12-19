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

- [ ] Dragging, clicking and the keyboard all seek on the island. A screen reader announces the position.
- [ ] The cottage shows LIVE for every live station.
- [ ] A test steps through every cottage station and every island song and asserts the player's bounding box never changes (desktop and phone).
- [ ] `npm run typecheck` and `npm run build` pass. Screenshots of both players (day and night, desktop and phone) are in the Log. No console errors.

## Log
