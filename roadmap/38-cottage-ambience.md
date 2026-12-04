# 38 · Cottage interior: lofi music, rain and snow

**Size:** M · **Bake:** no · **Depends on:** 37 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "lofi music … snow/rain outside toggles for ambient noises"

## Goal
Inside the cottage, a record player spins lofi music, and you can make it rain or snow outside the window, with matching sounds.

## Prompt
1. **Music:**
   - Either your own or licensed lofi tracks streamed from `public/cottage/music/`, or a generated lofi engine extending `src/audio/Ambient.ts` (soft keys, a dusty drum loop, vinyl crackle, tape wobble).
   - The record player toggles play and pause and skips tracks. The record spins while playing.
2. **Weather toggles** (clear / rain / snow):
   - Particles outside the window, and droplets running down the glass for rain.
   - Matching soundscapes: rain on the roof and window, muffled snowy wind. The fire crackle is always there.
   - The choice persists. Interact through the window hotspot or a small on-screen control.
3. Respect mute, volume and reduced motion from task 9's settings.

## Done when
- [ ] Each weather state looks and sounds right. Music plays, skips and persists between visits. No audio clicks between loops.

## Needs from you
Lofi tracks you own or have licensed, or a go-ahead for the generated version.

## Log
*(filled in while working)*
