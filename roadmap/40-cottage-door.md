# 40 · Cottage door swings open and leads inside

**Size:** M · **Bake:** yes · **Depends on:** 37 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "the door of the house can swing open and that will allow you to enter the house if you click on the door"

## Goal
On the About view, the cottage's front door is clickable. It creaks open with warm light spilling out, and the camera glides through into the cottage interior.

## Prompt
1. **Blender** (`cottage()` / `entry_details`):
   - Make the door a separate object with its origin on the hinge and `hotspot: 'door'`.
   - Bake the doorway's interior as a warm glowing recess (an emissive `glow` back panel), so an open door reveals light, not a hole or the back wall.
2. **Runtime:**
   - Hover label "come on in".
   - Click: the door swings about 100° with a soft ease and a creak sound, light spills (bloom plus a warm additive fan on the path), the camera dollies to the doorway, then a warm fade to white, then navigate to `/cottage/`.
   - Returning from the cottage (`/#/about?from=cottage`) plays it in reverse and the door closes.
3. Reduced motion: a quick crossfade, no dolly. The door must not swing through the frame or the planters (check its arc).

## Done when
- [ ] The full transition works both ways and looks seamless on desktop and phone. No popping or clipping on the door's arc.

## Log
*(filled in while working)*
