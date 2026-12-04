# 23 · Music corner: music box, guitar and viola

**Size:** M · **Bake:** yes · **Depends on:** 10 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "improve the music and arts section assets" · "add a guitar, viola to the music section to represent instruments I've both played before (hover over, to say I play these two instruments!)"

## Goal
The stump table under the tree becomes a sweet little music corner: a beautiful open music box, your journal, and an acoustic guitar and a viola. Hovering an instrument says you play it, and touching it plays a note.

## Prompt
1. The studio nook is at `L.STUDIO_NOOK = (-1.6, 2.0)`, a stump table built in `grove()`/`charms()` with `nook_details.studio_details()` (music box, open journal, ink pot). Its hotspot is `studio`.
2. **Music box:** a lid propped open showing the comb and pin cylinder, a crank on the side, inlay on the lid, small brass feet. The cylinder and crank are separate objects with a `spin` extra (they turn slowly while music plays; task 24 wires speed to playback).
3. **Guitar and viola:**
   - An acoustic guitar leaning on the stump and a viola with its bow on a small stand. Recognisable silhouettes at island scale: body shape, sound hole or f-holes, neck, scroll, strings as thin lines.
   - Each gets its own hotspot id (`guitar`, `viola`) with labels in `src/main.ts` `EXTRA_LABELS`: "my guitar · I play this!" and "my viola · I play this too!".
   - Clicking plays a synthesized note through `src/audio/Ambient.ts`: a plucked string (Karplus-Strong) for guitar, a soft bowed tone for viola. Clicking doesn't open a panel.
4. Remove any art props (easel, sketchbook) left from the art section.
5. Re-frame `View_studio` to show the corner. **Budget:** at most about +3k tris.

## Done when
- [x] Hovering and clicking the instruments shows the line and plays a note (respects mute).
- [x] Studio-view renders by day and night. Compare side by side.

## Log
**2026-12-04 · ready for review**

### What you'll see
- **A proper music box** on the stump: rosewood with a brass inlay band, a dark rim and little brass bun feet.
  - The lid is propped open on a brass stay. Inside it, two beamed brass quavers (♫) are inlaid on a cream panel.
  - Inside the box: the steel comb's fifteen teeth reach for a brass pin cylinder held in two brackets, and there's a crank on the side.
  - The comb glows softly at night, as the old one did.
  - **The cylinder and crank turn slowly while the island's music plays.** They ease to a stop when you mute and start again when you unmute.
- **An acoustic guitar** leaning back against the stump: spruce top, rosette and sound hole, bridge, dark fretboard, headstock with tuners, six strings.
- **A viola on a little black stand**, with its bow leaning behind it: f-holes, bridge, tailpiece, chin rest, fingerboard, pegs and scroll, four strings.
- **Hover either instrument** and the label says **"my guitar · I play this!"** or **"my viola · I play this too!"**.
- **Click one** and it plays; no panel opens.
  - The guitar strums the chord the background music is on, low string first.
  - The viola bows one of that chord's notes, a different one each time.
  - Both are silent when the sound is muted.
  - On a phone there's no hover, so tapping an instrument shows its label for a couple of seconds as it plays.
- **The `studio` view is re-framed.** It used to look straight past the lamp post, whose lantern covered the stump. It now comes from round the path side and shows the whole corner: the viola, the stump with the box and journal, and the guitar, with the arcade behind.
- The ink pot and quill moved behind the box, so the guitar's head doesn't hide them.

![before and after](img/23-music-corner-before-after.jpg)

*The `studio` view on the site, before (task 22) and after, by day and night.*

![details](img/23-music-corner-details.jpg)

*The music box by day and night, the guitar, the viola with its bow, and the two hover labels.*

### Decisions
- **No easel or sketchbook to remove.** I searched the Blender scripts and the site; nothing from the art section was left.
- **The music box only turns while music plays.** The island's generated score is the music for now; task 24 will wire the speed to its own songs. The windmill click's speed boost doesn't affect it.
- **The notes are in key.**
  - The guitar plucks strings with Karplus-Strong. Each string is tuned by its playback rate, all within half a cent, measured.
  - The bass string never goes below a guitar's low E.
  - The viola is two slightly detuned sawtooths with a slow bow-in, vibrato that blooms after the start, a body resonance and a touch of bow noise.
  - Both play through the effects volume and the reverb, like the other UI sounds.
- **The lamp post stays where it is.** It lights the path to the tree, so I moved the camera rather than the lamp.
- **Reduced motion doesn't stop the music box**, like the windmill: it's slow (one turn in about 18 s), and it only turns while sound is on.
- **The view leaves room above and below the corner.** The island floats ±0.22 m under a parked camera, so a tight frame clipped the viola and the guitar's foot at the low point of the bob. I checked the framing at both ends of the bob before baking.

### What changed
- **New `blender/lib/music_corner.py`:** the music box (`Charm_Studio_Cylinder` and `Charm_Studio_Crank` are separate turning objects), the guitar (`Charm_Guitar`) and the viola with stand and bow (`Charm_Viola`).
- **`blender/lib/props.py`:**
  - the studio stump uses it, and the old box's colour draws are replayed so nothing else on the island changes colour
  - the ink pot moved
  - `View_studio` re-framed
- **`blender/lib/nook_details.py`:** the old box's lid hardware is gone; the journal stays.
- **`src/world/Island.ts`:** meshes with `spin_by: 'music'` turn at `island.musicRate`.
- **`src/main.ts`:**
  - the two labels
  - a click on an instrument plays it (no panel)
  - the label flashes on a tap
  - the music box turns while the sound plays
- **`src/audio/Ambient.ts`:** `instrument()`, a plucked string and a bowed note, plus `playing`.
- **Re-baked:** `island.glb` and both lightmaps.

### Checks
- **Triangles:** the studio's meshes went from 1,134 to 3,382 (+2,248, inside the +3k budget):
  - box and stump 1,426
  - cylinder 320, crank 108
  - comb glow 192
  - guitar 500
  - viola with stand and bow 836
- **Asset QA on the new parts:**
  - no new z-fighting: none of the flagged pairs involve the new parts, and the studio has 58 in all, against 65 before
  - no floating parts
  - the only overlaps are with the ground, and the axles through their bearings
- **Nothing else changed colour.** I compared every mesh's vertex colours, face by face, against a build of task 22. Outside the studio, only a few scattered faces differ, on the same props that differ between two builds of unchanged code (task 19 noted this). A shifted random stream would change nearly every face built after the studio.
- **Sound** (rendered offline through the real `Ambient.ts`):
  - Muted, both instruments are silent (peak 0).
  - The viola's note is C3 (130.8 Hz measured).
  - The guitar strum's energy sits on G2 and C3, with nothing at C2: the bass string stays in a guitar's range.
  - Each plucked string is within half a cent of its note.
- **On the site** (a clean build of this commit):
  - Hovering the guitar and the viola shows their labels.
  - Clicking either keeps the route (`#/creative/studio`), so no panel opens.
  - The music box turns 0.35 rad/s with sound on, stops when muted (0.001), and turns again when unmuted.
  - On a phone, tapping the guitar shows "my guitar" and hides it again after about 2 s.
  - 0 console problems by day and night.
- **Phones and landscape:** the whole corner shows above the bottom sheet, by day and night.
- **`npm run qa` (`task23`):** 57 shots, 0 console problems, all budgets pass.
  - Draw calls 106 → 110: the guitar, viola, cylinder and crank are their own hoverable or turning meshes.
  - First load 7.49 → 7.65 MB (budget 7.7): the lightmaps grew 62 KB and 54 KB, and the model 51 KB.
  - **Only 50 KB of headroom is left.** The next baked task will need a trade, such as a slightly lower lightmap quality or a higher budget.
- **Frame time, alternating the task 22 and task 23 builds:** overview p95 5.4 / 5.6 ms, then 5.6 / 5.7 ms; render 4.3 ms both. That's within run-to-run noise.
