# 27 · Swing on the right branch, thicker, vines and string lights

**Size:** M · **Bake:** yes · **Depends on:** 19 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "move the swing to the right side of this tree branch, and actually make it a nesting place to have my cat selene … sleeping on the swing. Make the swing a little thicker, and have vines going with string lights going down it that will light up my cat."

## Goal
The swing hangs from the right side of its branch, sturdier, with a cushioned nest on the seat ready for Selene (task 28), and ropes wrapped in vines and string lights that glow over it at night.

## Prompt
1. `swing()` in `blender/lib/props.py` hangs from branch 0 between `_branch_point(0, 0.55)` and `(0, 0.69)`, with a 3.6 m drop. Ropes are 0.018 m tubes, the seat is 0.8 × 0.32 × 0.06, and the sway pivot is `Swing_Pivot` (`sway: 0.05`).
2. **Move it** to the right side of the branch as seen from the overview. Your screenshot didn't reach me, so I'll render two or three candidate positions and you'll pick. It must not collide with charms or polaroids, and must read well from the overview and the creative view.
3. **Thicker:** ropes about 0.035 m with a twisted look (two intertwined strands) and a deeper seat with chunkier edges.
4. **Nest:** a round knitted cushion or woven basket on the seat, sized for a curled cat about 0.45 m across. Add a `Slot_selene` empty at the cushion centre for task 28.
5. **Vines and string lights:** leafy vines spiralling down both ropes (baked stems, plus leaf cards from the existing foliage system if cheap), and a string of warm bulbs following them. The bulbs are `glow` parts, plus a `Lantern_swing` empty so night bloom and the bake light the cushion warmly.
6. The swing keeps swaying with everything attached (parented under `Swing_Pivot`).

## Done when
- [ ] You picked a position. Day and night renders show the warm glow on the empty nest. The sway works in the browser.

## Log
*(filled in while working)*
