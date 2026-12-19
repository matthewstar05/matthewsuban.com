# 95 · Personal records as multiples of bodyweight

**Size:** S · **Bake:** – · **Depends on:** 47, 77 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add bw mult on PRs (eg. bench is like 1.65x bodyweight or something around that) (allow me to edit bw as admin where I self report prs)"

## Goal

Each big-three record shows its multiple of your bodyweight (such as "1.65× bw"). You set your bodyweight as the admin, in the same place you report your PRs.

## Where to start

- `src/shared/hevyPrs.ts` reads the self-reported PRs from `sites/{ns}/config/hevyPrs` over REST.
- `src/shared/hevyData.ts` (`BIG_THREE_LIFTS`, `cleanSelfReportedPrs`).
- Find the admin form where PRs are reported (probably `src/account/main.ts`, or the lifting card's admin editor), and the "Personal records" tab in `src/cottage/liftingCard.ts`.
- Rules: `config/{docId}` is public read and admin write, so nothing needs deploying.

## Prompt

1. Add `bodyweight` (lb) and `bodyweightDate` to the same doc and to the admin form, with validation (80–400 lb) and cleaning in `cleanSelfReportedPrs`.
2. In the Personal records tab, show each lift's multiple next to it ("1.65× bw", two decimals), plus the total, with "bw 165 lb · as of <date>". With no bodyweight set, the multiples are hidden.

## Needs from you

- Enter your bodyweight once on the site after this ships. Until then the multiples stay hidden.

## Done when

- [ ] An emulator test: the admin saves a bodyweight and the multiples appear; a non-admin's write is refused; a signed-out visitor sees them.
- [ ] `npm run typecheck` and `npm run build` pass. Screenshots are in the Log. No console errors.

## Log
