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
- [ ] The contact view shows the mailbox unobstructed from every allowed orbit angle (the close-up orbit is ±0.35 rad).
- [ ] No flicker on the cottage when slowly orbiting: overview and about view, at desktop and phone.
- [ ] Night string lights still look connected.

## Log
*(filled in while working)*
