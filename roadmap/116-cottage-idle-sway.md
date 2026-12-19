# 116 · The cottage sways gently when you're idle

**Size:** S · **Bake:** – · **Depends on:** 46, 51 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "cottage idle -> living room aesthetic rotation back and forth like a fan (kind of like how island rotates after you stay idle for awhile)"

## Goal

Leave the cottage alone for a while and its view turns slowly back and forth, like an oscillating fan, until you touch anything.

## Where to start

- The island's idle rotation: `src/core/Experience.ts:560-575` (auto-rotate after 9 s idle, never at a section).
- The cottage camera and its orbit limits: `src/cottage/main.ts`, `src/core/stage.ts`.

## Prompt

1. After about 15 s with no input on the whole-cottage view (no close-up, no card open, tab visible), sway the camera slowly side to side: a sine wave of about ±8–12° around its current angle, with a period of about 20–30 s, easing in and staying within the orbit limits.
2. Any input stops it at once, smoothly. It starts again after the next idle stretch. It respects the room the chat and right panel take up.
3. It's off under reduced motion. It works the same on phones.

## Done when

- [ ] A test with a fake clock covers: it starts after the idle time; stops on input; never runs in a close-up, with a card open, or under reduced motion.
- [ ] A frame strip is in the Log.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
