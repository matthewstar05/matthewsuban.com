# 59 · Cottage music: the Lofi Girl stream, the island's player with a volume slider, quiet ambience

**Size:** M · **Bake:** no · **Depends on:** 58 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "change music box to actual lofi music (in cottage, pull up the lofi girl stream in the background
> and have that autoplay as the background music of the cottage, with a play button somewhere in the UI on desktop to
> turn on/off the lofi music.) Disable ambient noise by default, since the lofi music has a lot of that." · "Make sure
> that this polished on both mobile and desktop, but put music controls of the lofi girl stream inside of the cottage
> as the same music control design as on the main island. (add a volume slider too)"

## Goal

Inside the cottage, the Lofi Girl live radio plays as the background music, starting by itself when you come in
whenever the browser allows it. If the browser doesn't, it starts with your first click. It's controlled by the same
little player as the island (task 58) in the bottom-left corner:

- play/pause
- previous and next, which switch between Lofi Girl's stations
- the station's name
- the playing and sleeping animations
- a volume slider

The fire's crackle and the weather sounds are off by default, with one switch to bring them back. The gramophone in the
apothecary drives the same stream.

## Prompt

1. **The stream (`src/cottage/LofiRadio.ts`, new).**
   - Embed the YouTube IFrame Player API (`youtube-nocookie.com`, `enablejsapi=1`, `playsinline=1`, `controls=0`,
     `autoplay=1`) in an iframe with `allow="autoplay; encrypted-media"`.
   - Load the API script only after the room has loaded, so it's off the cottage's critical path.
   - **Stations:** a list in `src/cottage/content.ts` of Lofi Girl's 24/7 radios:
     - "lofi hip hop radio · beats to relax/study to" first (the default)
     - then the sleep, synthwave and jazz radios, and the Christmas radio while it runs in December
     - **Verify every video id before shipping**: live stream ids change when a stream restarts. Record the date checked
       in the log.
     - Previous and next cycle through them, with a 0.8 s crossfade done as a volume fade on the iframe player.
   - **Autoplay:**
     - Try to play as soon as the player is ready.
     - Arriving through the island's door is a same-site navigation right after a click, so Chrome usually allows sound.
       Safari and Firefox may not.
     - If the state isn't `PLAYING` within 2 s, or YouTube muted it, the dock shows a gentle "tap to play" pulse and
       starts the radio on the first pointer or key event anywhere in the cottage.
   - **Volume and mute:** the dock's slider sets `player.setVolume` × the master volume. The cottage's ♪ mute button
     and the island-wide mute setting mute the stream (`player.mute()`) too.
   - **Remember:**
     - station, on/off and volume in `cottage-v1`
     - off stays off on the next visit
     - on is the default for a first visit
   - **When YouTube can't load** (a blocker, offline, an embed error such as 101/150): fall back to the existing
     generated lofi records (`src/audio/Lofi.ts`), shown in the dock as "offline radio · Fireside" and so on. Nothing
     ever sits in a broken state.
   - **The iframe:** off-screen, 1 px, `aria-hidden`, `tabindex="-1"`. The dock's expanded view has a "watch on YouTube
     ↗" link to the stream, credited to Lofi Girl.
2. **The dock in the cottage.**
   - Reuse task 58's `musicDock`, configured for a live stream:
     - the stations as the "playlist"
     - no song timing
     - the analyser replaced by a smooth pseudo-level (a cross-origin iframe can't be analysed), so the bars dance
       believably
   - **Desktop:** bottom left, the same glass style in the cottage's palette.
   - **Phone:** bottom left above the room buttons, compact (⏯ plus the animation; a tap expands it to previous/next,
     the station and volume). Check it against the room buttons, the hint and the bottom sheet.
   - It hides under the bottom sheet when a card is open on a phone, and stays visible beside a side card on desktop.
3. **Ambience off by default (`src/cottage/Sound.ts`).**
   - New `ambience` flag in `cottage-v1`, default off. With it off, these are silent:
     - the fire's rumble and crackle (`update`)
     - the rain and snow beds and the drops
   - Effects stay on: clicks, the poke, purr, kettle and cabinet. Effects that are switched off by task 55 just won't
     trigger.
   - A "fire & weather sounds" switch in the dock's expanded view turns the ambience on, saved and faded.
4. **The gramophone (apothecary, `records`).** Its card says the radio is playing, with "Lift the needle" / "Drop the
   needle" (pause/play) and "Next record" (next station). The record spins while the radio plays. The old generated
   tracks are used only for the offline fallback.
5. **Old controls.** The HUD ♪ button stays as the master mute. The record-player state in `cottage-v1` migrates to the
   new radio state.

## Polish

- **Hidden tab:** the radio keeps playing when the tab is hidden; the fire and weather beds, if on, pause.
- **Leaving:** the radio fades over 400 ms under the exit veil.
- **No pops:** volume changes ramp, and station changes fade out and in.
- **Load cost:** record what the YouTube embed costs on first use (requests, bytes, main-thread time) and confirm it
  doesn't touch first paint.

## Out of scope

- Showing the stream's video in the cottage (on the desk laptop, say). It's possible later with a CSS3D overlay.
  Parking lot.

## Done when

- [ ] Entering through the door: the radio plays by itself in Chrome. Where the browser blocks it, the first click starts
  it. Tested in Chrome, Safari and Firefox on a desktop, and in iPhone Safari and Android Chrome. Results logged.
- [ ] The dock: play/pause, station previous/next, volume, playing and sleeping states, desktop and phone, day and night.
  Fire and weather sounds are off by default and come back with the switch. The gramophone drives the same radio.
- [ ] With YouTube blocked (request blocking in DevTools): the offline radio plays instead. No console errors from our
  code. Typecheck and build.

## Decisions

- **YouTube's terms:** YouTube's embed rules expect a visible player (at least 200×200 px), and an audio-only hidden
  player goes against them. You asked for the stream in the background, so this hides the iframe. The risks: YouTube
  can refuse or mute a hidden embed, and the fallback covers that. If you'd rather follow the rules to the letter, the
  dock can open a small stream window instead.

## Log
