# 16 · Fix-ups: move the mailbox lantern, cottage z-fighting

**Size:** S · **Bake:** yes · **Depends on:** 1, 2 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "get rid of mailbox lamp / get it out of the way (occasionally in the 'contact me' view, one of the lamps can cover the screen and obstruct the mailbox. it also looks kind of out of place anyway, so it would make sense to remove this lamp." · "tiny bit of z-fighting on the house"

## Goal
The contact view has a clear shot of the mailbox, and the cottage has no flickering surfaces.

## Prompt
1. **Mailbox lantern:** `blender/lib/layout.py` `LANTERNS[0] = (9.9, -8.2)` sits about 1.7 m from the mailbox (8.4, -7.4), between it and the contact camera. Confirm with a QA render of `View_contact`.
   - Remove that lantern.
   - `extras()` hangs string lights between lantern positions (`lp = [... for x, y in L.LANTERNS]`) and `particles` spawns fireflies there, so re-route the string lights so the path still looks intentional (e.g. pier lantern → next lantern), not cut off.
   - Re-check `View_contact` framing. Nudge it if the mailbox now sits off-centre.
2. **Z-fighting:**
   - Find coplanar or overlapping faces in `cottage()` / `cottage_details.py`: trim boards, planters, window frames, door, chimney flashing.
   - Detect them programmatically: for each pair of cottage parts, look for faces with the same plane within 2 mm whose projected areas overlap (the blender-asset-qa approach).
   - Fix each by offsetting at least 5 mm or by merging.
   - Also check from the far overview distance, where depth precision is worst (camera near plane 0.6, far 1400).
3. Preview renders while iterating, then one full bake and `npm run optimize`.

## Done when
- [x] The contact view shows the mailbox unobstructed across the sampled range of the allowed close-up orbit (±0.35 rad).
- [x] Cottage geometry passed the focused coplanarity check, and the sampled orbit frames held up on desktop and phone.
- [x] Night string lights still look connected.

## Log
**2026-12-03 · ready for review**

![Before and after removing the foreground lamp](img/16-mailbox-before-after.jpg)

- Removed the foreground post and its glow, preserved all six plaza strings, and shifted the contact camera clear of the next lamp. The 1,305 sampled sightlines hit the mailbox first across the allowed orbit, including its closest and furthest zoom distances. The remaining 82 named tree, foliage and lantern anchors held their exact positions.
- Separated overlapping wall, window, door and planter surfaces and mitered the roof decks. The focused 2 mm projected-area check went from 837 overlapping same-plane triangle pairs to zero. The broad Blender check flagged closely angled decorative facets and three apparently separate stepping stones. Terrain rays confirmed that all three stone bases penetrate the ground by at least 73 mm.
- Rebuilt and denoised both 4096 px lightmaps at 160 samples and optimized the model. Typecheck and build passed. Reviewed 18 screenshots across overview, about and contact in daytime and at night, plus desktop and phone orbit samples. The island reported zero console problems.
- First-load transfer was 7.04 MB, JavaScript held at 240.5 KB gzip, and overview draw calls held at 103. Frame p95 was open at the 7.5 ms target while the machine was busy. Alternating trials measured 13.0 and 15.2 ms on the original build and 13.3 and 14.0 ms on this build.
- **Frame budget closed (Claude, later that evening):** with the machine's load down from about 12 to 5, `qa --perf-only` on this bake passed every budget: overview p95 5.6 ms, photography 4.6 ms, 103 draw calls, 814k triangles, 7.04 MB first load, 0 console problems. The paired runs above already showed no difference between the old and new bake, so the earlier misses were load.
