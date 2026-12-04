# 17 · Pier that actually meets the island

**Size:** S · **Bake:** yes · **Depends on:** 16 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "make the bridge that goes off the island connect in a realistic-er fashion"

## Goal
The pier looks built onto the island: anchored into the rim with a proper landing, supports going down into rock, and the path flowing onto the planks.

## Prompt
1. `pier()` in `blender/lib/props.py` starts at `L.PIER = (10.2, -10.2, -45°)` on the rim and heads outward. The pier→plaza path starts at (11.2, -11.2).
2. Render the junction from the overview, from the side and from slightly below, to see exactly what's wrong: a floating start, a gap at the rim, a step, or no supports.
3. Fix it with real construction:
   - A stone or timber abutment cut into the rim lip.
   - The first planks resting on it.
   - Posts that go down and bite into the cliff, with diagonal braces to the rock face.
   - The path widening into a small landing.
   - A rope or post rail along the pier.

   Keep the lantern at the end (`Lantern_pier`).
4. Keep the pier's triangle cost modest (about +1.5k tris max) and its texel density in the bake atlas sensible.

## Done when
- [ ] Before/after renders from the three angles show a convincing connection with no gaps or floating parts.
- [ ] The path visually continues onto the pier.

## Log
*(filled in while working)*
