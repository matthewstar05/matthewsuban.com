# 6 · Pond glow + night colour flowing into the waterfall

**Size:** S · **Bake:** no · **Depends on:** 1, 4 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "make the glow of the lake slightly brighter / more diffuse and the make the green-blue transition across to the waterfall too (it looks weird seeing green-blue to blue in the night time)"

## Goal
At night the pond glows a little brighter and softer, and the stream and waterfall keep the same teal (green-blue) instead of turning plain blue partway down.

## Prompt
1. `src/world/Water.ts`:
   - The pond shader has a "quiet teal self-illumination".
   - `streamColor()` fades from pond teal to blue using `pondTint = 1 - smoothstep(0.2, 4.8, along)`.
   - Water meshes carry `flow` (0 = pond, 1 = stream, then the waterfall). Check which `flow` value the waterfall uses.
2. **Colour continuity:** at night, keep the teal along the whole stream and down the waterfall. Either drop the fade at night or stretch it, and only lighten toward foam. Daytime colours stay as they are unless they look wrong next to the new night.
3. **Brighter, more diffuse glow:** raise the pond's night emission a little, and spread it. Options, cheapest first:
   - Lift the emissive so a soft bloom catches it.
   - Add a faint additive halo disc just above the water with a smooth radial falloff, drawn at night only.

   Avoid a hard bright edge or blown-out white.
4. Check the reflection of lanterns and fireflies near the pond still reads.

## Done when
- [ ] Night screenshots (overview, plus a close view of the stream and waterfall) show one continuous teal from pond to waterfall foot.
- [ ] The pond reads brighter and softer than before, side by side.
- [ ] Day is unchanged, or improved on purpose and noted.

## Log
*(filled in while working)*
