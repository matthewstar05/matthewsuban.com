# 38 · Cottage interior: lofi music, rain and snow

**Size:** M · **Bake:** no · **Depends on:** 37 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "lofi music … snow/rain outside toggles for ambient noises"

## Goal
Inside the cottage, a record player spins lofi music, and you can make it rain or snow outside the window, with matching sounds.

## Prompt
1. **Music:**
   - Start with generated lofi extending `src/audio/Ambient.ts` (soft keys, a dusty drum loop, vinyl crackle, tape wobble). Stream Matthew's own or licensed lofi tracks from `public/cottage/music/` if he supplies them.
   - The record player toggles play and pause and skips tracks. The record spins while playing.
2. **Weather toggles** (clear / rain / snow):
   - Particles outside the window, and droplets running down the glass for rain.
   - Matching soundscapes: rain on the roof and window, muffled snowy wind. The fire crackle is always there.
   - The choice persists. Interact through the window hotspot or a small on-screen control.
3. Respect mute, volume and reduced motion from task 9's settings.

## Done when
- [ ] Each weather state looks and sounds right. Music plays, skips and persists between visits. No audio clicks between loops.

## Needs from you
Your own or licensed lofi tracks are optional additions.

## Log
**2026-12-05 · ready for review**

### What you'll see
- **The record player plays generated lofi.** Three records, each looping its own four chords:
  - **Fireside:** 76 bpm, Dm9 · G13 · Cmaj9 · Am9.
  - **Window Seat:** 70 bpm, falling Fmaj9 · Em7 · Dm9 · Cmaj7.
  - **Snow Day:** 82 bpm, Ebmaj9 · Cm9 · Fm9 · Bb13sus.
  - Each has soft electric-piano chords with a little melody, a round bass, and a dusty, swung kick, snare and hats (the kick sits out every eighth bar). Under it all, vinyl hiss and pops, and tape wobble on every note.
- **The record player's card** says what's on ("♪ playing: Window Seat"), with "Drop / Lift the needle" and "Next record". The record spins while it plays, and clicking the player again while you're looking at it toggles it.
- **Weather:**
  - **Clear / Rain / Snow** buttons in the window's card, and a new cloud button in the top-right (with rain or snow under the cloud) that steps through them.
  - **Rain:** the sky greys, rain streaks fall past the windows and around the cottage, beads sit on the glass and now and then one runs down it with a trail. The daylight in the room dims a little, but the lamps and fire don't. You hear rain on the roof (a wash over the low drum of the boards, swelling slowly) and drops ticking on the glass.
  - **Snow:** a paler grey sky, and flakes in three depths drifting down and swaying, through the windows and around the cottage. The wind outside is muffled, rising and falling. The daylight dims slightly.
  - The fire crackles through all three. Each change fades over about two seconds, sound and picture.
- **Remembered between visits:** the weather, and the record that was playing. A record left playing picks up again with your first click or tap, since browsers keep sound off until then.
- **The window's words** follow the weather ("Rain on the roof and running down the glass. A good day to stay in by the fire.").

![Rain and snow at night, rain by day at the window, and the record player](img/38-weather.jpg)

![Rain on the glass, by day and by night](img/38-rain-glass.jpg)

### Decisions
- **The lofi is its own module, `src/audio/Lofi.ts`, not part of `Ambient.ts`.** The island's sound engine is in the island's bundle, so lofi there would make every visitor download it for a page most never open. It's written the same way: generated, nothing recorded. The island's JS is unchanged (277.5 KB gzip). The cottage page's own JS grows from 11.0 to 14.8 KB gzip.
- **A look-ahead scheduler on a 25 ms timer**, not the frame loop, places every 16th note, so the beat stays steady when frames stall. After a stall (a hidden tab) it picks the beat up again instead of firing all the missed notes at once. The vinyl bed is a 4-second loop whose ends are crossfaded. Starting, stopping and skipping all fade. Nothing starts or stops at full volume, so there are no clicks.
- **The weather is drawn in the shaders,** with no particle systems: the window glass (rain streaks and snowflakes in three layers by view direction, beads and running drops on the glass itself), and the same rain and snow on the sky backdrop around the cottage. On the low tier, one layer and no beads.
- **Reduced motion:** rain, snow and drops fall at about a third of the speed, and weather changes are instant.
- **Sound** goes through the room's ambience channel (weather) and the record channel, so mute, master volume and the ambience slider from task 9 apply.
- **Your own tracks:** none supplied. `public/cottage/music/` streaming can be added when there are some.

### Checked
- `npm run typecheck` and `npm run build` pass.
- **In the browser** (Chrome with the autoplay rule relaxed so the audio runs headless):
  - **Weather:** the cloud button goes clear → rain, saves `{"weather":"rain"}` and updates its label ("Weather: rain. Change it"). The window card's buttons show which is on, and "Snow" switches to snow, keeping the focus on the button. The output level: clear 0.026 (the fire alone), snow 0.033, rain 0.055.
  - **The record:** "Drop the needle" plays Fireside (level 0.058), the record turns, and `{"record":{"on":true}}` is saved. "Next record" moves to Window Seat.
  - **Gaps:** 400 windows of 10 ms over 4 s of music never went below 0.025. No gaps.
  - **After a reload:** the weather and record come back. The record waits for the first click, then plays Window Seat.
  - **At night,** rain and snow show at the window and around the cottage.
  - Reduced motion loads cleanly. 0 console errors or warnings in all of it.
- **Frame time** at night with rain, close up on the window (uncapped): high tier median 3.1 ms, p95 5.2 ms. Low tier median 2.2 ms, p95 3.8 ms. Task 37 measured 2.7 / 4.4 ms on high for the whole room.
- **The island:** `npm run qa` (simple, about), JS 277.5 KB gzip, the same as before, and 0 console problems.
