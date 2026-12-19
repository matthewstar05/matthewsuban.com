# 108 · Pearls to starlights, once the shop is bought out

**Size:** S · **Bake:** – · **Depends on:** 102, 103, 105 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "pearls -> starlights conversion in the fishing menu too, where you can convert excess pearls (after you unlock everything in the shop and purchased all limited items (eg. not unlimited baits, just like all the rod tiers or soemthing)( into starlights"

## Goal

Once someone owns every one-time item in the shop (all the rods and anything else marked `limited`), the tackle shack lets them turn spare pearls into starlights.

## Prompt

1. **Locked.** An "exchange" section in the Shop tab, locked with progress ("3 / 5 rods owned") until every `limited: true` item is owned.
2. **Unlocked.** Convert pearls to starlights at a fixed rate (start at 250 pearls for 1 ✦, and tune it so it's a sink for leftovers, not a way to farm). A stepper or slider, a preview, and a confirmation.
3. **The server.** A save action the server enforces (task 98): unlocked only when everything is owned, and checked against the balance. Record whether converted starlights count towards lifetime earned (and so the leaderboard).

## Done when

- [ ] A test (emulators) covers: locked until everything is owned; exchanging at the rate; refused without the balance or while locked.
- [ ] Screenshots, locked and unlocked (desktop and phone).
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
