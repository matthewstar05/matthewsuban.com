# 100 · First visit: a small "save your progress" nudge

**Size:** S · **Bake:** – · **Depends on:** 48, 98, 99 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "For a user's first website visit -> recommend a sign in? (browser cache this, and just a little notif, not a popup covering the whole screen) I guess we need to browser cache for this but basically I want someone to be able to save their browser progress into a google account if they (let's say, already caught some fish)."

## Goal

New visitors get one small, polite note suggesting they sign in to keep their progress, and one more the first time they actually have progress worth keeping. That's all.

## Prompt

1. **The first-visit note.**
   - A small toast in the island's own notification style (task 48's), never a modal.
   - It appears about 20–30 s after the intro has finished and the visitor has started looking around. Never during the intro or a camera flight, and never over an open panel on a phone.
   - Text along the lines of "sign in with Google to keep your progress on every device", with **sign in** and **not now** (×).
2. **The progress note.** Once, the first time a guest has real progress (their first fish, or their first starlights), for example "you caught your first fish! sign in to keep it". It uses the same component.
3. **Remember.** Use `localStorage` (`island-nudge-v1`). After "not now" twice, or after signing in, never again. Signed-in browsers never see it. The simple page doesn't show it.
4. **Both pages.** The cottage page shares the component, since a first visit can start there.
5. **Accessibility.** `role="status"`, no focus stealing, reachable by keyboard. Signing in from it goes through task 99's flow.

## Done when

- [ ] A test with a fresh browser and a fake clock covers: shown once after the intro; never during the intro; "not now" honoured; the progress note after the first catch; nothing for signed-in visitors.
- [ ] Screenshots, desktop and phone, day and night.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
