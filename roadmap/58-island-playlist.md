# 58 · Island music: your MP3s, an opening track, a shuffled playlist and a little player

**Size:** L · **Bake:** no · **Depends on:** 9, 24, 45 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "outside of the cottage, allow me to upload an mp3 that will autoplay once you hit "enter the
> island". I want there to be a playlist that is shuffled by default (except for the opening track), and I want you to
> be able to cycle between songs using the music box, or in the UI at the bottom left (if nothing is in focus), a music
> menu where I can play, pause, skip, go back, etc like the spotify music controls except I can't scrub, and there's no
> icon, but rather just a playing vfx and not playing vfx to indicate whether music is playing or not."

## Goal

You drop MP3s into the site with one command. Clicking **Enter the island** starts your opening track straight away,
and after it the rest play in a shuffled order. The music box on the island skips to the next song. A small player
sits at the bottom left while nothing is in focus, with:

- previous, play/pause and next
- the song's title
- a soft "playing" animation, which settles into a sleeping state when the music stops
- no progress bar and no artwork

Until you add your own files, the island's generated songs fill the same player.

## Prompt

1. **Adding songs (`scripts/add-song.mjs`, `npm run add-song -- <file.mp3> [--title …] [--artist …] [--opening]`).**
   - Copy the file to `public/music/island/<slug>-<hash8>.mp3`. The content hash in the name means a replaced song
     never comes from an old cache.
   - Read the ID3v2 title and artist frames (TIT2/TPE1) when there are no flags, and the duration from the MPEG frame
     headers.
   - Append to `src/music/playlist.json` (`{ opening?: id, tracks: [{ id, title, artist, file, seconds }] }`).
   - `--opening` marks the opening track. `npm run add-song -- --remove <id>` takes a song out and deletes its file.
   - Refuse files over 15 MB, and anything that isn't an MP3 (check the frame sync, not just the extension).
   - Print a summary.
   - `vercel.json`: `Cache-Control: public, max-age=31536000, immutable` for `/music/island/*`.
2. **The player (`src/audio/Playlist.ts`, new).**
   - **Playback:** one `HTMLAudioElement` (`preload="none"`, `crossOrigin` same-origin) routed into the island's
     `AudioContext` through a `MediaElementAudioSourceNode` and a new **music** bus. Mute, master volume and a new music
     volume (settings) apply to it.
   - **Order:** the opening track first, then the others in a Fisher–Yates shuffle. When the list ends, reshuffle, with
     no repeat across the boundary. "Previous" goes back through the actual history: within the first 3 s of a song it
     goes to the previous song; after that it restarts the current one, as Spotify does.
   - **Crossfades:** 1.2 s when you skip, a 2 s fade-in at the start and a 0.4 s fade on pause. Gapless enough between
     songs: preload the next track 20 s before the current one ends.
   - **Autoplay:**
     - `startIsland(true)`, the click on Enter, starts the opening track inside that click. Preload the opening
       track's first seconds (`preload="auto"`) as soon as the loader reaches 100%, so it starts the instant you click.
     - On returning visits, where the entrance is skipped, music starts on the first click or key, as the soundscape
       does today.
   - **Picking up where you left off:** keep `{ order, index, time, playing }` in `sessionStorage`. Coming back from
     the cottage, the forum or the diary resumes the same song at the same moment, with a fade-in, once the first
     gesture allows sound.
   - **Media Session:** set the title and artist, and handle play, pause, next and previous, so a keyboard's media keys,
     headphones and a phone's lock screen work. There's no artwork; leave `artwork` empty on purpose.
   - **The generated pads:** when the playlist has at least one MP3, the generated pad songs are switched off. Wind,
     birds, crickets and chimes stay; they're the ambience. With no MP3s, the player drives the generated songs as its
     playlist (play/pause fades the pad bus; next and previous change the song), so the feature works today.
3. **The music box.** At its own view (Music & words), a click is "next song", as now. The "Music & words" panel lists
   the playlist with the playing song marked and its play buttons. The "now playing" toast stays, and its Spotify link
   stays for songs that have one (`spotify` in the playlist entry).
4. **The little player (`src/ui/musicDock.ts` + `src/ui/musicDock.css`, built to be reused by the cottage in task 59).**
   - **Where and when:** bottom left, inside the safe area, in the same glass-pill style as the HUD, with a night
     variant.
     - Visible at the overview with no panel open.
     - Slides down and fades away when a panel opens, the map unrolls, chess or fishing starts, the photo viewer opens,
       or on a phone in walk mode (where the joystick is).
     - Comes back when you're back at the overview.
   - **Controls:**
     - ⏮ ⏯ ⏭ as stroke icons matching the HUD
     - the song's title and artist on one line, scrolling gently only when it overflows
     - no progress bar and no artwork
   - **The playing animation (no icon):**
     - **Playing:** a little "music in the air" motif: five soft rounded bars that rise and fall with the music's real
       loudness (an `AnalyserNode` on the music bus, smoothed), with a few tiny notes drifting up and fading. At night
       it gets a faint glow.
     - **Paused:** the bars settle into a gentle sleeping line that breathes slowly, and a small "z" floats now and
       then.
     - **Reduced motion:** static bars at the current level, with no drifting notes.
   - **Volume:** a compact music slider that opens from the dock (hover or focus on desktop, a tap on the title on a
     phone). It's the same setting as the music slider in the settings panel.
   - **Keyboard:** the dock is a toolbar, so arrow keys move between its buttons. Each button has a label ("Previous
     song", "Pause", "Next song"). A song change is announced politely.
   - **Mute:** with sound muted in the menu, the dock shows the paused state with a small "sound is off" note. Pressing
     play there turns sound back on.
5. **Settings (`src/ui/settings.ts`, `src/core/settings.ts`).** Add a **music** volume (default 0.8) beside master,
   ambience and effects, applied live.
6. **Words** in `src/content.ts`: the dock's labels, the empty state ("No songs yet: the island's own tunes are
   playing.") and the panel's note.

## Polish

- **Loading and errors:** a song that fails to load is skipped with a quiet console warning, and the dock never
  freezes on a broken file.
- **Big files:** first load isn't affected. Only the opening track starts preloading, and only after the island has
  loaded.
- **The first song:** the dock's first appearance after Enter eases in 1.5 s after the intro lands, so it doesn't
  compete with the intro.
- **Hidden tab:** the music keeps playing when the tab is hidden (unlike the generated pads, which suspend), because
  that's what music players do. The soundscape still suspends.

## Out of scope

- Uploading from the browser (an admin upload on /account/ would need file storage such as Firebase Storage or Vercel
  Blob). Parking lot.
- Scrubbing and artwork, by request.

## Done when

- [ ] `npm run add-song` adds, marks the opening track, removes, and rejects a non-MP3. The playlist JSON and the files
  are right.
- [ ] Enter → the opening track starts at once. Then a shuffled order with no repeats, and previous/next behave as above.
  The music box skips. Returning from the cottage resumes the same song.
- [ ] The dock at the overview: playing and paused animations, volume, keyboard and screen reader, desktop and phone, day
  and night. It hides in close-ups, the map, chess, fishing, the viewer and walk mode on a phone.
- [ ] With no MP3s, the generated songs play through the same dock.
- [ ] QA budgets: first-load bytes unchanged (MP3s excluded and lazy), JS within budget. Typecheck, build, and no console
  errors.

## Needs from you

- The MP3s: which one opens, and titles/artists if the files' tags are missing.
- Only add songs you have the right to host publicly. Every visitor's browser downloads these files.

## Log
