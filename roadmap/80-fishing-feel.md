# 80 · Fishing feel: strike on the press, a 1–10 s wait for a bite, no "cast here" at the pond

**Size:** S · **Bake:** – · **Depends on:** 42, 48, 69, 75 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "currently for fishing it hits the bar when you let go of space, I want it to hit the bar on the down-press since it makes hit timings feel laggy or delayed with the let go system"
>
> "waiting period before fish decide to spawn instead of instant (maybe in range 1-10 seconds?)"
>
> "get rid of pond: cast here, when I'm already focused on thepond."

## Goal

Every strike lands the instant a key or finger goes down, never on release. After a cast, a fish takes a random 1–10 seconds to show up. The pond stops labelling itself "cast here" once you're already at the pond.

## Where to start

- `src/fishing/Fishing.ts:216-238`. The reel track strikes on `pointerdown`, but the **Reel button strikes on `click`, which fires on release**. The window's Space handler is a `keydown`, but it bails out when focus is on a button. So once the Reel button has been clicked or tapped, it keeps focus. Space then goes to the browser's own button activation, which fires `click` on **key-up**. That is very likely the lag you feel. Confirm it before fixing.
- `press()` is at `Fishing.ts:315`. The cast → approach → bite → reel states live in the same class. Task 69 added the fish's approach cues and task 75 the hidden timing window: keep both.
- `src/main.ts:490` sets the pond's hover label, `{ title: 'the pond', hint: 'cast here' }`.

## Prompt

1. **Strike on the press, every time.**
   - Reel button: strike on `pointerdown` (primary button). Swallow the `click` that follows, so it never strikes twice. Keep `click` only for synthetic activation (screen readers, `event.detail === 0`), deduplicated.
   - Space and Enter while the Reel button or the track has focus: strike on `keydown`, and `preventDefault()` so the browser's key-up activation never fires a second strike.
   - The window Space handler still ignores Space in inputs, links and *other* buttons, but no longer gives up when focus is on the Reel button or the track.
   - Touch: `touch-action: manipulation` on the reel controls, so there's no tap delay.
2. **A wait before a bite.**
   - After the bobber lands, wait a random 1–10 s before the fish's approach (task 69's cue) begins. The default is a gentle bias towards 2–6 s; record the distribution you choose.
   - Meanwhile the bobber idles with a small bob and ripples (still under reduced motion: no bob).
   - Pressing during the wait reels the line back in with a short, friendly line ("nothing's biting yet…") and loses nothing.
   - Put the range in one function, `biteDelay({ rod, bait })`, so tasks 102 and 103 can shorten it later.
   - Clear every timer when the view is left or the page is hidden.
3. **No "cast here" at the pond.** While the fishing view is open, the pond shows no hover label or hint. The cursor can still show the water is clickable. From the overview and other views, the label stays as it is.

## Out of scope

- New fish, the shop, rods, and the hidden catch rules (`canLand`, the Perfect quotas).

## Done when

- [x] A Playwright check timestamps the strike: it registers on `keydown`, both with the Reel button focused and without, and on `pointerdown` for mouse and touch. Key-up and pointer-up never strike.
- [x] With a stubbed `Math.random` or timer, bites arrive between 1 and 10 s after the bobber lands. Pressing during the wait reels in without losing anything.
- [x] The pond has no "cast here" label in the fishing view, and still has it from the overview.
- [x] `npm run typecheck` and `npm run build` pass. QA screenshots of the fishing view (desktop and phone, day and night) are in the Log. No console errors.

## Log

- **2026-12-19 · Antigravity.** Done on the `island` branch (`#/fishing`).
  ![Fishing view, desktop day](img/80-fishing-desktop-day.jpg)
  ![Fishing view, desktop night](img/80-fishing-desktop-night.jpg)
  ![Fishing view, phone day](img/80-fishing-phone-day.jpg)
  ![Fishing view, phone night](img/80-fishing-phone-night.jpg)
  - **Root cause confirmed.** Right after hooking, `hook()` focused `.reel-strike`. The window `keydown` handler bailed out whenever focus was inside any `button`, so Space fell through to browser button activation and fired `click` on **key-up**. Clicking or tapping `.reel-strike` also struck on `click` (release) instead of `pointerdown`.
  - **Strike on the press (`src/fishing/Fishing.ts`, `src/fishing/fishing.css`).**
    - `.reel-strike` now strikes on primary `pointerdown` (with `e.preventDefault()` so focus isn't yanked away if the cast ends on that strike). `pointerup` clears `strikeDownActive` on a macrotask; `click` ignores anything with `detail !== 0` or while `strikeDownActive`/`strikeKeyActive` is set, keeping deduplicated synthetic activation for screen readers. `.reel-track` also prevents default on primary `pointerdown`.
    - The window `keydown` handler still ignores `Space` in inputs, links, and *other* buttons, but now handles `Space` and `Enter` on `.reel-strike` and `.reel-track` on `keydown` with `preventDefault()`, ignoring `e.repeat`. `keyup` clears `strikeKeyActive` on a macrotask; `blur` clears both flags.
    - Added `touch-action: manipulation` on `.reel` (matching `.reel-strike`; `.reel-track` keeps `touch-action: none` so rapid taps never scroll or delay).
  - **1–10 s wait before a fish approaches (`src/fishing/Fishing.ts`).**
    - Exported `biteDelay({ rod, bait })` returning `[1000, 10000]` ms from a **Triangular(1 s, mode 4 s, 10 s)** distribution (single `Math.random()` draw, mean 5.0 s, median 4.8 s, ~67% in 2–6 s). Tasks 102 and 103 can pass `{ rod, bait }` straight in.
    - After the bobber lands, it idles with gentle bobbing (disabled when `reducedMotion` is on) and periodic ripples every ~1.5–2.6 s until `biteDelay()` elapses. Then `startApproach()` spawns the task 69 fish silhouette and runs the 3.0–5.0 s approach + 1–3 nibbles into the `!` bite (task 75's fixed hidden window is untouched). Pressing during the wait cancels the timer and reels back in with `"Nothing's biting yet…"` without losing anything.
    - All timers (`approachTimer`, `reelHideTimer`, `strikeDownTimer`, `strikeKeyTimer`, `raf`) are centralized in `clearTimers()` and cleared in `reset()`, `leave()`, and on `visibilitychange` when the page becomes hidden (resetting an active cast cleanly to idle so nothing fires in a background tab).
  - **No "cast here" at the pond (`src/main.ts`).** While `current.kind === 'fishing'`, hovering `'fishing'` keeps `body.pointer` on (clickable cursor) but suppresses `#label`, clears its title/hint text, and skips the hover chime. From the overview and other views, `"the pond"` / `"go fishing"` stays unchanged and returns cleanly after leaving `#/fishing`.
  - **Decisions.**
    - Chose Triangular(1 s, mode 4 s, 10 s) so 1–10 s is strictly bounded with a gentle 2–6 s bias (~67% across 20,000 samples) and a single monotonic `Math.random()` call.
    - Kept `biteDelay()` strictly as the pre-approach wait (1–10 s before the fish spawns, matching the prompt and Matthew's quote), followed by task 69's 3–5 s approach/nibble cue before `!` (so total wait from landing to bite is 4–15 s across `u ∈ [0, 1]`).
    - Kept `touch-action: none` on `.reel-track` (zero tap delay and prevents accidental scroll/pan during rapid taps) while adding `touch-action: manipulation` to `.reel` alongside `.reel-strike`.
    - Did not add a redundant Tab stop on the `aria-hidden="true"` `.reel-track`, while still handling `Space`/`Enter` on `.reel-track` if focused programmatically.
    - Left two pre-existing issues untouched (out of scope): the music dock slightly overlaps the bottom hint pill on desktop overview, and `qa` measured `firstLoadTransferMB` at `8.66 MB` (`8.43 MB` rerun) because the pre-existing 3.4 MB opening MP3 in `public/music/island/` finished downloading inside the intro window (`5.27 MB` core island + ~`3.4 MB` audio).
  - **Checks.**
    - `npm run typecheck` and `npm run build` passed (`Fishing-*.js` `8.93 KB` gzip; total `jsGzipKB` `418.9 KB`, budget `535 KB`).
    - Playwright suite (19 assertions, zero console errors/warnings): `biteDelay` unit check (`min=1031 ms`, `max=9963 ms`, `mean=5002 ms`, `66.3%` in 2–6 s over 20k draws); overview label `"the pond" / "go fishing"`, fishing view hidden label + no `"cast here"` + `body.pointer = true`, restored overview label after leaving; early reel-in during wait shows `"Nothing's biting yet…"` and cancels timers with journal untouched; `u=0` (`approach=1351 ms`, `bite=4018 ms`) and `u=0.5` (`approach=5333 ms`, `bite=8816 ms`); `visibilitychange` clears timers and resets cleanly; `Space` on `.fishing-journal-btn` still opens the journal; strikes register on `keydown` for `Space` (focused and blurred), `Enter` (focused on `.reel-strike` and dispatched on `.reel-track`), `repeat: true` ignored, `keyup` never strikes; mouse `pointerdown` on `.reel-strike` and `.reel-track` and CDP touch `touchStart`/`pointerdown` on phone (`390×844`) strike once and swallow `pointerup`/`click`; synthetic `detail === 0` `click` strikes once; `touch-action` verified (`reel=manipulation`, `strike=manipulation`, `track=none`); reduced-motion wait clean.
    - `npm run qa -- --views overview,fishing,simple --no-build --label t80`: 15 screenshots, 0 console problems, `overview` `5.8 ms` p95 / `126` calls / `754k` tris, `fishing` `5.1 ms` p95 / `63` calls / `532k` tris, `readyMs` `974 ms`, `jsGzipKB` `418.9 KB`. (`firstLoadTransferMB` `8.66 MB` due to the pre-existing opening MP3 finishing inside the intro window, rerun `t80b` confirmed `8.43 MB` / `readyMs` `4971 ms` with identical frame/draw/triangle stats.)
    - Inspected desktop/phone/landscape day & night fishing screenshots plus overview shots.
  - **Still open:** Pre-existing `firstLoadTransferMB` includes the opening MP3 (`public/music/island/the-wind-still-carries-your-scent-f4e17261.mp3`, 3.4 MB); worth checking in QA if the budget should wait on a fixed non-audio event or if opening audio should load after the intro. Pre-existing minor overlap between the music dock and bottom hint pill on `1440px` desktop overview.
