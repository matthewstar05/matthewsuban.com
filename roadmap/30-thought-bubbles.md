# 30 · Thought bubbles of your interests around the cottage

**Size:** M · **Bake:** no · **Depends on:** 3 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "about me thought bubbles for interests around the house" (the door part is task 40)

## Goal
When you visit the cottage (About), little thought bubbles float up around it, each showing one of your interests with a tiny icon, so the house feels like *you* before anyone reads a word.

## Prompt
1. **Data:** `about.interests: { label, icon, note?, href? }[]` in `src/content.ts` (e.g. photography, game dev, fragrances, lifting, music: guitar & viola, Selene).
2. **Rendering:** HTML bubbles anchored to 3D points around the cottage, positioned each frame like the hover label in `src/main.ts`. HTML keeps them crisp, accessible and translatable. Use 3D sprites only if HTML can't follow the camera smoothly.
   - Anchor points: an arc around the roof and chimney. Put them on a `Bubbles_about` empty set in Blender. If you'd rather avoid a re-export, use fixed points relative to `View_about` in code.
3. **Behaviour:**
   - Bubbles pop in one by one when the about view opens, drift and bob gently, and fade when you leave.
   - Hovering grows one slightly and shows its note.
   - Clicking jumps to the related section (photography → the polaroids, music → the music box) when there is one.
   - They must not overlap the panel. On desktop keep them left of it; on phones show a few above the bottom sheet.
   - Reduced motion: no drifting. Screen readers: the same list is in the about panel as text.
4. They don't appear in the overview, to avoid clutter. Decide with you whether a small, subtle version should show there.

## Done when
- [ ] The about view shows the bubbles cleanly on desktop and phone, by day and night. They don't overlap the panel, and every link works.

## Needs from you
Your interests list (six to eight), each with a short note and where it should link, if anywhere.

## Log
*(filled in while working)*
