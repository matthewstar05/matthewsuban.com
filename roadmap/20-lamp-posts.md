# 20 · Lamp post upgrade

**Size:** M · **Bake:** yes · **Depends on:** 16 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "upgrade the lamp post assets"

## Goal
The path lanterns become charming, crafted pieces that look like they belong to the cottage and workshop, and glow beautifully at night.

## Prompt
1. `lanterns()` builds a post plus glow parts at each `L.LANTERNS` position. `lantern_cage()` in `blender/lib/cottage_details.py` is shared with the cottage and workshop lanterns. `Lantern_*` empties drive the night glow sprites and fireflies. String lights hang at about 1.62 m.
2. **Design:** show two or three options as preview renders before committing. Elements to consider:
   - a tapered timber or wrought-iron post on a stone footing
   - a curled bracket arm with a hanging four-pane lantern (glass panes as `glow` parts with a candle core)
   - a small peaked cap, a ring for the string lights
   - slight per-lamp variation (height, lean, a vine on one)
3. Keep the glow parts emissive (`glow` extra) so the night bake and bloom work. Keep the `Lantern_*` empty at the light's centre.
4. Make the cottage and workshop lanterns use the same family (they share `lantern_cage`), for consistency.
5. **Budget:** at most about 400 tris per lamp.

## Done when
- [ ] You picked a design from the options.
- [ ] Night overview and close-ups show warm, consistent lamps. String lights still attach cleanly.

## Log
*(filled in while working)*
