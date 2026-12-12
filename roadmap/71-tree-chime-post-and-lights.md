# 71 · Tree wind chime: mount on a tree-fixed post with hanging lights

**Size:** M · **Bake:** ✔ (unified with 70–72) · **Depends on:** 19, 23 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Fix the chime on the tree (the one that links to the music and diary), to not be clipping straight into the tree. Maybe do like a post that is fixed into the tree that has the chime and some lights on the chime hanging off of it?"

## Goal

Move the wishing-tree wind chime (`Charm_Studio`) cleanly out of the trunk mesh (`blender/lib/props.py`), mount it onto a sculpted wooden bracket post anchored into the trunk with an angled brace, and hang warm accent lights from the bracket/chime so the hotspot stands out clearly without clipping.

## Prompt

1. **Sculpted tree bracket post (`blender/lib/props.py`).**
   - Anchor a horizontal arm and diagonal timber brace firmly into the wishing-tree trunk/branch bark (zero floating gap at the trunk joint, clean collision margins with nearby polaroids and canopy limbs).
   - Suspend the wind chime (`Charm_Studio`, still tagged `extras={'hotspot': 'studio'}`) from a hook near the outer end of the post so its disc, ropes, and all 5 brass chime cylinders hang completely in open air without intersecting the trunk.
2. **Hanging lights & bake glow (`blender/lib/props.py`, `blender/lib/bake.py`).**
   - Hang warm fairy-light/mini-lantern bulbs off the post and chime (`Charm_Studio_Glow`, `extras={'hotspot': 'studio', 'glow': 1}`) and add a bake point light so the chime assembly casts a cozy warm glow onto the bark and tubes at night/sunset/sunrise.
3. **Preview & picking check.**
   - Inspect close-up renders from overview, photography, and studio views; verify clicking the chime opens Music & words / diary cleanly.

## Done when

- [x] No part of the wind chime clips into the wishing tree trunk; the mounting post attaches cleanly and supports the hanging chime and warm lights.
- [x] Verified in Blender preview renders (`t71-blender-chime-v2.png`, `t71-blender-chime-side.png`, `0.335 m` minimum tree clearance), full 4K island bake + `npm run optimize`, and QA screenshots (`qa/t72/`).

## Log

- **Done:** Replaced the trunk-clipping wind chime anchor in `blender/lib/props.py` (`charms()`) with a sculpted timber bracket post (`x = -0.34 .. 0.84` beyond trunk `ray_cast` surface at `32°`), flush bark collar flange, diagonal knee brace, brass bolts, finial cap, brass-trimmed wind chime (`0.335 m` clear of trunk bark), hanging post-tip bulb, central under-disc glow bulb, and 3 staggered mini drop lights (`Charm_Studio_Glow`).
- **Bake lighting:** Updated `blender/lib/bake.py` to split `Charm_Studio_Glow` night bake point lights by height so the studio stump music box (`4.5 W`) and the upper tree wind chime (`6.5 W`) each cast dedicated warm pools.
- **Verified:** Blender `--stage preview` + BVH distance checks (`0.335 m` minimum chime clearance, `0.337 m` minimum light clearance to `Tree` bark) and close-up front & side Workbench renders confirming flush trunk attachment, clean spacing around the chime rim, and zero bark/branch clipping.
