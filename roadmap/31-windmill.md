# 31 · Windmill whirl on click with a fog trail

**Size:** M · **Bake:** no · **Depends on:** 1 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "windmill animation faster are more aesthetic with a trail upon clicking. I want the windmill mills to move very fast upon click, and with a cool vfx trail along the diameter of the rotation in like a gray fog that appears when you spin it fast"

## Goal
Clicking the windmill makes the sails whip around fast, then slowly wind down. While fast, a soft grey misty ring trails behind the sail tips, fading as they slow.

## Prompt
1. **Today:** a click sets `exp.island.spinBoost = 7` (`src/main.ts`), which decays with `pow(0.35, dt)` in `Island.update()`. The sails rotate around their local X axis (the `spin` extra).
2. **Spin feel:**
   - Model angular velocity with a quick spin-up (about 0.3 s ease-in) to roughly 6–8× normal speed and a long, satisfying spin-down (about 4–6 s).
   - Repeated clicks add speed up to a cap.
   - The windmill's click sound becomes a rising whoosh, and the sail creak follows speed.
3. **Fog trail:**
   - One disc mesh in the rotor plane, centred on the hub, with a polar-coordinates shader.
   - A soft, noisy grey band at the sail-tip radius, with angular trails behind each of the four sails whose length and opacity scale with angular speed.
   - Animated noise so it billows. Depth-tested, no depth write, additive or premultiplied blending tuned for day and night.
   - A few puffs shed from the tips at peak speed using the existing particle style (`src/world/Particles.ts`).
   - Invisible at normal speed.
4. **Quality:** `low` tier uses a simpler shader. Reduced motion means no boost and no trail; the click just plays the sound.

## Done when
- [x] A clip or frame sequence shows spin-up, the misty ring at speed, and a graceful fade. Day and night both look good.
- [x] No frame-time regression beyond budget while spinning.

## Log
**2026-12-04 · ready for review**

### What you'll see
- **Click the windmill and the sails whip round.**
  - They reach about 7× their normal pace in about 0.3 s, with an eased start rather than a jump.
  - Then they wind down over about 4–5 s back to their usual lazy turn.
  - Click again while they're going and they speed up more, up to about 15× normal. That's a little under a turn a second, so they never blur into a wagon-wheel strobe.
- **While they're fast, a soft grey mist swirls in the circle the sails sweep.**
  - It trails behind each of the four sails, and the trails lengthen with speed until they close into a full misty ring.
  - The ring is densest at the tips.
  - It billows and streaks round with the sails, a little slower than them.
  - It thins and fades as the sails slow, and is gone well before they're back to normal.
- **At full tilt, a few puffs fly off the tips.** They fall behind the sails, drift outward and fade.
- **Day and night:**
  - By day the mist is a light grey that reads against the bright sky.
  - At night it's a faint moonlit blue-grey haze, so the lit window still shows through.
  - It takes the scene's distance fog like everything else.
- **At their normal pace there's nothing.** The mist and puffs aren't even drawn.
- **Sound** (replaces the old click):
  - A rising whoosh on each click.
  - While the sails whirl: a breathy rush that pulses as each sail sweeps past, and the odd dry wooden creak. Both get louder, brighter and more frequent the faster the sails turn.
  - All of it is silent at the normal pace.
- **Low quality:** a simpler, lighter mist (one ring instead of three, one layer of noise) and 8 puffs instead of 20.
- **Reduced motion:** a click only plays the whoosh. No speed-up and no mist.

![Day: the click at 0 s, spin-up, the ring at speed (0.3–0.6 s), the fade (1.2–2 s), winding down (3–4.2 s)](img/31-whirl-day.jpg)

![Night: the same moments](img/31-whirl-night.jpg)

![Low quality, by day](img/31-whirl-low.jpg)

### Decisions
- **Three thin rings, not one disc** (one ring on low).
  - A disc in the sails' own plane would slice through the canvases with a hard line.
  - Instead, the rings sit just behind the sails (between them and the roof) and just in front of them, so the mist wraps round the sails with depth.
  - All of them use the same polar shader: depth-tested, no depth write.
- **Normal blending, not additive.** Additive mist turns white, and vanishes against the bright day sky. Normal blending lets a real grey show by day, and a thinner, darker blend works at night.
- **The mist is a sibling of the sails, not their child.** It sits at their hub in their resting orientation, so it doesn't spin rigidly with them.
  - The shader gets the sails' angle (one tip's direction, found from the mesh, plus how far they've turned), so the trails stay locked behind each sail.
  - The billowing noise turns at 0.8× the sails' speed, unwrapped so it never jumps.
- **Speed model** (`Island.ts`):
  - Each click adds to a target "whirl" (+7.5, capped at 15), which decays with a 1.9 s time constant.
  - The actual whirl follows it through two smoothing stages. That gives the eased 0.3 s spin-up and the long wind-down from one number.
  - The sails turn at their usual wind-driven speed × (1 + whirl).
- **The mist and sound follow the same number:**
  - The mist starts at about 2× speed and is full from about 6×.
  - The puffs come in from about 5.5× speed.
  - The sail sound scales from 0 at normal speed to full at about 8×.

### Checked
- **Frame time.** Measured in an uncapped Chrome as `npm run qa` measures it, with the camera close on the windmill (the mist filling much of the screen) and the sails held at the 15× cap:
  - High tier: median 3.0 → 3.2 ms; p95 4.1 → 4.1 ms. Draw calls 65 → 67, only while the mist shows.
  - Low tier: no measurable change (2.1 → 2.1 ms, p95 3.7 → 3.7 ms).
  - At rest, alternating runs against the build without this task match: overview p95 5.5–5.6 ms on both.
- **Site QA** (`qa/task31`): every budget passes. p95 5.6 ms of 7.5, 117 draw calls, 249.9 KB gzip JS (+2.6 KB), 7.12 MB first load, 0 console problems.
  - The resting site is unchanged: pixel diffs against the baseline differ only in drifting clouds, fireflies and sparkles, as they do from run to run.
- **Clicks:**
  - A real click on the hotspot, plus eight quick clicks: the speed peaks at about 15× (the cap), then settles back in about 6 s, and the mist hides again.
  - With reduced motion: the whoosh plays, the speed stays at 0 and the mist never shows.
- **Sound:**
  - Checked by tapping the audio output: the level rises while the sails whirl and falls back as they settle.
  - About 3 creaks in the first 6 s.
  - No new audio errors.

### Also in this round
- **Fix, in its own commit:** the chess pin on the map (task 29) had lost its name. Commit `d1cf155` emptied chess's hint, and the map names places by their hint.
  - Places with no hint now use their title, lower-cased ("chess board").
  - Their accessible name no longer starts with a stray comma.
