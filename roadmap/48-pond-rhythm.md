# Task 48 · Pond rhythm and island notifications

## Goal

Replace hold-to-reel with timed presses on a fast repeating meter and a slowly draining catch gauge. Give harder fish faster sweeps and narrower targets. Reveal the upgraded rod after the pond camera settles, detail the lily pads, and theme fishing/journal and music notifications.

## Acceptance

Verify settled-camera gating, tap/keyboard, hits and misses, drain and difficulty, journal behavior, and desktop/mobile theme contrast. Inspect rod and pads near the dock.

## Log

Planned against `0eadd3e`.

### What shipped (2026-12-08, started by Codex, finished and verified by Claude)
- **Rhythm reeling:** after the hook, a marker sweeps up and down a vertical lane quickly; press Space, click or tap **Reel** as it crosses the gold band. A hit adds catch progress, a miss costs a little, and progress drains slowly while you wait, so the fish gets away if you stop. Harder fish sweep faster and get a narrower band (`windowWidth = 0.33 − 0.145 × difficulty`, wider with Settings → Easier reeling). The lane reports hit/miss for screen readers (`aria-valuenow` on the catch meter).
- **Rod after the camera:** the rod and hint now appear only when the flight to the dock has settled (`flyTo` callback, guarded by a visit counter so leaving mid-flight never shows a stale rod).
- **More detail:** `src/fishing/rod.ts` builds a tapered split-cane rod with a cork grip, brass reel and line guides (merged into one mesh per material; 8 sides on the low tier, 14 otherwise). Lily pads (`src/world/Flora.ts`) are now real geometry: a wavy, slightly curled rim and a raised inner ring around the notch (28 segments, 14 on the low tier), and every fifth pad carries a flower.
- **Theme:** the fishing hint, "Reeled in." and other fishing messages, the "!" and the catch/journal close buttons use the dark blue night pill after dusk. The fish journal button is now a light pill by day and the night pill after dusk, matching the back and hint pills around it (it used to be the dark site chip in both, then light at night). The "now playing" music toast and the Polaroid viewer's toolbar and close button (your follow-up screenshot) follow night mode too.

### Checks
- Cast → bite → hook → reel: verified a missed press, slow drain while idle, timed hits and a catch card with a size (desktop). The hint is hidden during the flight and shown once the camera settles.
- Night: hint, journal button and Polaroid toolbar measured dark; day: hint measured light. Screenshots at 1440×900 and 390×844.
- QA performance (1440×900 @2x, high tier): fishing view 5.5 ms p95, 63 draw calls; overview 6.8 ms p95, 125 calls. 0 console errors.
