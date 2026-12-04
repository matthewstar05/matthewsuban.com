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
- [x] Before/after renders from the three angles show a convincing connection with no gaps or floating parts.
- [x] The path visually continues onto the pier.

## Log
**2026-12-03 · ready for review**

### What you'll see
- **The pier is built into the rim now.** Its first planks rest on a **stone abutment**, three-and-a-bit courses of blocks set into the bank and stepping back down the cliff face.
- **Past the rim, two pairs of raking struts** carry the outer posts back to stone footings in the rock, with a tie across each pair.
- **The rail posts are short** and stand on the abutment and the cap beams. Before, three pairs of 2.6 m stilts hung into the sky and touched nothing.
- **Thicker capped posts mark the pier head,** and the rope rail starts there.
- **The path widens into a landing** about 2.5 m across where it meets the planks, reaching the end of the dry-stone wall.
- The lantern is still on the end post.

![before and after, day and night](img/17-pier-before-after.jpg)

### What was wrong (the three renders)
- From above and the side, the deck lay flat on the rounded rim while the grass fell away beneath it, and the path just ran under the first planks.
- From below, the posts hung 1.9 m into the air.
- The rim turned out to be an overhang: the grass lip reaches about 1.7 m out along the pier, but 2 m down the rock is only 0.95 m out, and 5 m down 0.6 m. So **no vertical post past the rim could ever reach rock**, which is why I used raking struts instead of the "posts down into the cliff" the prompt suggested.

### Decisions
- **The struts find the rock themselves:** each one is cast from its post toward a point on the cliff, and its foot (with a stone pad) goes where it actually hits. A future cliff change (task 18) won't leave them hanging.
- **Nothing else on the island moved.** The props share two random-number streams. The new pier uses its own and then leaves the shared ones exactly where the old pier did (28 and 550 draws), so every prop built after it is identical.
- **No hidden-face cleanup.** The QA check lists 45 back-to-back face pairs: planks resting on stringers, and stringers on the abutment, as before. They're hidden, and taking them out of jittered boxes isn't worth the complexity.

### What changed
- **`blender/lib/props.py`:**
  - `pier()` rebuilt: abutment, stringers, cap beams, struts with footings and ties, newel and rail posts, a rope in three sagging spans, and the lantern.
  - New `terrain_bvh()`, the ground and cliff as a ray-cast tree for props that must meet the rock.
- **`blender/lib/terrain.py` and `layout.py`:** `path_mask()` adds the landing (`PIER_LANDING`), which also clears the real-time grass there.
- **Re-baked** both 4096 px lightmaps at 160 samples (6 min 15 s), then ran `npm run optimize`.

### Checks
- **Blender asset QA on the pier:**
  - 0 z-fighting, 0 floating parts, 0 non-manifold edges and 0 flipped normals.
  - Two near misses I'd built in were fixed before the bake: post bottoms flush with a cap beam's underside, and the lantern stem 2 cm above its post.
- **Triangles:** the pier is 2,064 (was 1,104, so +960, within the +1.5k budget). The island is 118,164 (+960).
- **`npm run qa` (`task17`):** 57 shots, 0 console problems, every budget passes (overview p95 7.5 ms, 103 draw calls, 815k triangles, first load 7.04 MB).
- **Checked by eye:**
  - the three angles in the browser, by day and night, against a build of the previous bake
  - the contact close-up on desktop and phone (the pier sits behind the mailbox with its rail)
  - the night overview
- I read the diff myself; no review agents.
