# 24 · Music box plays songs; Spotify link

**Size:** S · **Bake:** no · **Depends on:** 23, 9 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "have clicking on the music box change the current song, and also an option to go to my spotify account"

## Goal
Clicking the music box switches what the island is playing, with a little "now playing" note, and the music corner links to your Spotify.

## Prompt
1. **Initial song rotation.** Extend the existing live generator (`src/audio/Ambient.ts`) to play 3–5 named pieces with distinct chord progressions, tempos and instrument colours. Add tracks Matthew owns or has licensed to `public/music/` if he supplies them, and stream them on demand with the same crossfade.
2. Clicking the music box goes to the next song: a crossfade of about 2 s, the cylinder spins (task 23), and a small toast shows "♪ now playing: <title>". If the title has a Spotify URL, the toast offers "listen on Spotify".
3. The studio panel's music tab lists the songs. Clicking one plays it. The tab also has a "my Spotify ↗" chip pointing to [Matthew's Spotify profile](https://open.spotify.com/user/4ho7qw36fpg2aljhuogt1j1a0) (`creative.studio.spotify` in `src/content.ts`).
4. Keep mute, volume (task 9) and the browser's autoplay rules: sound only after a user gesture, which the enter button already provides.

## Done when
- [ ] Clicking the music box cycles songs with a smooth crossfade and a toast. The panel list matches.
- [ ] The Spotify link is correct. Mute and volume work.

## Needs from you
Audio files are optional additions to the generated rotation.

## Log
**2026-12-05 · ready for review**

### What you'll see
- **Four songs, all generated live** in the existing score engine (no recordings), each with its own chords, pace and instrument:
  - **Grove Lullaby:** the island's tune as before (Fmaj9 · Em7 · Dm9 · Cmaj7, 9 s a chord, warm pads). It still plays first, so a visit sounds as it did.
  - **Tide Pools:** slower and lower (Am9 · Fmaj7 · Cmaj7 · G6, 11 s), soft sine pads with a music-box bell melody.
  - **Golden Hour:** brighter and quicker (Dmaj9 · Bm7 · Gmaj7 · A7sus4, 7 s), a plucked guitar picking out the chord.
  - **Lantern Light:** dusky and slow (Ebmaj7 · Cm9 · Abmaj7 · Bbsus2, 10 s), the viola holding long bowed notes.
- **At the music corner, a click on the music box plays the next song.** Its label reads "the music box · play the next song". The old song fades out over 2 s while the new one starts on its first chord, and the cylinder and crank spin faster for a moment.
- **A small note** at the bottom of the screen says "♪ now playing: Tide Pools" for about 3 s (", sound is off" when muted). If a track has a Spotify link, the note offers "listen on Spotify". The generated songs have none.
- **The panel's music tab** lists the four songs. Clicking a title plays it, and the one playing is marked ♪. Under the list: "my Spotify ↗" (your profile). The guitar and viola still play in the key of whatever chord is sounding.
- **The simple page** lists the songs and the Spotify link, without play buttons (it has no score).

![The music corner after a click on the music box: the note at the bottom, Tide Pools marked in the panel](img/24-music-box.jpg)

### Decisions
- **The songs' names and notes are in `content.ts`** (`creative.studio.music`, each with a `song` id). Their recipes (chords, chord length, pad colour, melody voice) are in `SONGS` in `src/audio/Ambient.ts`. Each song plays through its own fader, which is how two can overlap for the crossfade. Melodies are chord tones an octave or two up, spread across each chord with a little swing, never repeating a note twice running.
- **The music box is the whole stump table** (`Charm_Studio`): the box, the journal and the ink pot. From further off a click on it still opens the panel. Only at its own view does it change the song.
- **Songs play in the ambience channel**, so mute, master volume and the ambience slider (task 9) apply. Sound still starts only after the enter button.
- **Your own recordings** can be added as tracks with `src` (a file in `public/music/`). They play from the panel's audio player, not from the music box's rotation. I'll fold them into the crossfade if you supply some.
- `window.audio` is exposed for QA scripts and the console, as `window.exp` is.

### Checked
- `npm run typecheck` and `npm run build` pass.
- **In the browser** (Chrome with the autoplay rule relaxed, so the score runs headless):
  - At the studio view, hovering the music box gives "the music box / play the next song". A click switches to Tide Pools (11 s chords), shows the note, marks it in the list, and the cylinder's rate rises above 1.
  - The output never drops out during the crossfade. Sampled every 0.25 s over 3 s, the level stayed between 0.020 and 0.056.
  - "Lantern Light" in the list plays it. Four more clicks cycle 0, 1, 2, 3.
  - Muted, the master gain is 0 and the note adds "sound is off".
  - The songs sound different: the output's spectral centre is 511 Hz in Grove Lullaby and 703 Hz in Golden Hour.
  - The Spotify chip points at `open.spotify.com/user/4ho7qw36fpg2aljhuogt1j1a0` on the panel and the simple page.
  - 0 console errors or warnings.
- **QA** (`npm run qa` for the studio, grove, overview and simple views): 0 console problems, 120 draw calls, first load 5.42 MB, JS 277.5 KB gzip (+1.5). Frame p95 was 8.5 ms against the 7.5 budget. The machine is busier today, and this task changes no rendering. Alternating runs of the task 15 build and this one on the same GPU match: overview p95 8.5 vs 8.3 ms, then 11.0 vs 10.4 ms.
