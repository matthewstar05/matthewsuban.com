# 99 · Signing in keeps your progress: pick a save only when there's a real choice

**Size:** M · **Bake:** – · **Depends on:** 98 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Maybe implement some BTD6-esque system where users select between cloud saves or local or something (make it easy on the user though, lots of non-gamer/tech people might be visiting and if someone loads a new account from a basically blank one I don't even want them to see this selection screen.) add cool animations to this."

## Goal

Signing in never loses progress. Most people never see a choice: when one side is basically empty, the other is used without a word. Only when both this browser and the account have real progress do they get a friendly, animated choice between two saves, and the one not chosen is kept as a backup.

## Prompt

1. **Decide on its own whenever possible.** Define "basically blank" in `economy.ts`: no catches, no pearls, at most about a day's starlights, no purchases. On sign-in:
   - **this browser is blank:** load the account's save, with no screen;
   - **the account is blank:** import this browser's save (task 98's import), with a small toast: "your progress is saved to your account ✨";
   - **both have progress:** show the choice;
   - **already the same save:** nothing.
2. **The choice.**
   - A centred card dialog over the dimmed island, not a full-screen takeover.
   - Two cards, "this browser" and "your account". Each shows when it was last played (relative), pearls, starlights, fish caught, journal species, and the best fish (with its sprite once task 101 has shipped). Big numbers, plain words.
   - Each card has a "keep this one" button, and a line saying what happens: "your account will use this browser's progress".
3. **Low stakes.** The save not chosen is stored for 30 days in the account (written by the server, for example under `private/backups/<time>`). The account overlay (task 109, or `/account/` until then) offers "switch back to the other save".
4. **Animation.** The cards float in on a soft spring and their numbers roll up. The chosen card glows and flies into the account bubble, or the currency counter once task 104 exists, while the other fades away. Under reduced motion, a simple fade.
5. **Accessibility.** A proper dialog: focus trapped inside, labelled. Esc means "decide later": the account's save is used for now, this browser's save is kept, and it asks again at the next sign-in.
6. It works the same in the cottage, where people can also sign in.

## Out of scope

- Merging the two saves (it would invite confusion and abuse). The journal stays per save.

## Done when

- [ ] `scripts/test-save-choice.mjs` (emulators) covers the four cases, the backup and switching back, Esc, and the cottage.
- [ ] A frame strip of the animation and screenshots of the dialog, desktop and phone, day and night.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
