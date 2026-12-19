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

- [ ] A Playwright check timestamps the strike: it registers on `keydown`, both with the Reel button focused and without, and on `pointerdown` for mouse and touch. Key-up and pointer-up never strike.
- [ ] With a stubbed `Math.random` or timer, bites arrive between 1 and 10 s after the bobber lands. Pressing during the wait reels in without losing anything.
- [ ] The pond has no "cast here" label in the fishing view, and still has it from the overview.
- [ ] `npm run typecheck` and `npm run build` pass. QA screenshots of the fishing view (desktop and phone, day and night) are in the Log. No console errors.

## Log
