# Task 45 · Island and cottage thresholds

## Goal

Build a minimalist black Three.js entrance with vines tied to island loading progress and a distinct fantasy typeface. Automatically enter a ready island during all in-site returns. Repair the door activation and cottage return sequence. Correct the exterior door back and lower surfaces. Give the cottage a legible ember loading animation.

## Acceptance

Fresh visit, route returns, history, pointer/keyboard door entry, day/night and reduced motion. No blank frame on transitions. Inspect both sides of the opening door.

## Log

Planned against `0eadd3e`.

### What shipped (2026-12-08, started by Codex, finished and verified by Claude after Codex hit its usage limit)
- **Entrance page:** black loader with "Matthew's Island" and "Enter the island" in Cinzel (self-hosted `src/assets/fonts/cinzel-500-latin.woff2`, OFL), a different typeface from the rest of the site. `src/ui/entranceVines.ts` draws two Three.js tube vines with leaves that grow around the real HTML button as the island's assets load (`setProgress`), on its own small WebGL canvas that is disposed once you enter. Reduced motion and the low tier draw them without the growing animation and at pixel ratio 1.
- **No confirmation on in-site returns:** coming back from the cottage, Voxism, the forum or the diary (their back links now add `?from=…`), browser Back/Forward, or any same-site referrer skips the button and starts the island as soon as it has loaded (`startIsland(false)`); the `from` parameter is removed from the address afterwards. A first visit still shows the entrance. Sound still waits for a real click or key, as browsers require.
- **Door click freeze, fixed:** the doorway's light spill shader computed `pow(1.0 - vUv.y, 1.15)`; interpolated UVs overshoot 1.0 by a hair, the negative base gave NaN, and the bloom pass spread it over the whole frame, so the scene went white the instant the door began to move (the "UI disappears and the screen freezes"). The base is clamped now, and the reversed `smoothstep` is written the defined way. The flight also slides the About panel away (silently) so the doorway stays in view, a wall-clock timer drives the navigation even if frames stop, and an 8 s recovery restores the island if navigation is interrupted. Hover/keyboard/menu entries all go through the same path, and other controls ignore input while the door is busy.
- **Door back:** the leaf keeps its vertex albedo in the export (`blender/lib/export.py`) and a `DOOR_LEAF` shader path lights the open leaf's inner face from the room (`uDoorFill`), since the light map was baked with the door shut. The rear knob is seated against the wood (`blender/lib/props.py`). Island re-baked.
- **Cottage loading:** dark warm veil with a CSS ember/flame mark, rising sparks and a cream title, so "the cottage" is always readable. The door fade on the island uses the same dark palette.
- **Leaving the cottage:** both pages now hand over with the same dark veil (the old white door fade against the dark island was the "tear"). The island keeps the veil up for the first composited frame after it moves the camera to the open doorway, then reveals and pulls back to About while the door swings shut. Pages restored from the back-forward cache reset cleanly.

### Checks
- `npm run typecheck`, `npm run build`: pass.
- Door entry → cottage → back → browser Back: passed by day (mouse on the 3D door), by night (keyboard on the panel chip) and on a phone with reduced motion. Frame-by-frame capture of the door flight: brightness 116 → 201 (doorway glow) → dark veil; before the fix it jumped from 97 to 251 (white) on the first frame the door moved.
- Production build, leaving the cottage by day and by night: dark 24 → 23 → island fades in, no light frame. (The Vite dev server shows one unstyled frame because it injects CSS from JavaScript; the production page links its CSS in the head.)
- Return to the island from the cottage: ready in ~2.9 s by day and by night, 61 fps, no Enter click.
- Returns from Voxism (`#/creative/games`) and the forum (`#/contact`): panel open, loader gone, no Enter click.
- QA performance (1440×900 @2x, high tier): overview 6.8 ms p95, 125 draw calls, 753k triangles; first load 5.61 MB, ready in 1045 ms (limits 7.5 ms, 130, 860k, 5.8 MB, 1900 ms). The first-load JS grew ~8.5 KB gzipped: three.js's curve, tube and shape geometry (the vines, the new rod and lily pads) now sit in the shared chunk. 0 console errors.
