# 84 · "Currently based in", and the Arcade's description for the admin only

**Size:** XS · **Bake:** – · **Depends on:** 78 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "about me: based in -> "currently based in""
>
> "remove arcade description for non-admins"

## Goal

About says "currently based in". Visitors who aren't the admin no longer see the Arcade's description.

## Where to start

- `src/content.ts:73`: `{ label: 'based in', value: 'San Luis Obispo, CA' }`. Search for every place the label shows: the island's About panel, the simple page, the cottage laptop.
- The Arcade: `src/content.ts:224-227` and `:327` (`games: { title: 'The Arcade', hint: 'play minigames' }`), `creativePanel('games')` in `src/ui/panels.ts`, and the coming-soon gate from `6636b50` (STATUS: "The Arcade: coming soon for everyone but the admin").

## Prompt

1. Change the label to "currently based in" everywhere it shows.
2. For anyone who isn't the signed-in admin, take out the Arcade's description: the panel's paragraph about the minigame deck and the simple page's copy of it. They keep the title and the **Coming soon** badge. The admin sees everything as today.
   - Check the cabinet panel, the grove sticker's hover, the map, the menu and the simple page.
   - If the hover hint "play minigames" also reads as a description for non-admins, make it "coming soon". Record what you decided.

## Done when

- [ ] Screenshots of About (island and simple page) show "currently based in".
- [ ] Screenshots of the Arcade panel signed out and as admin (the latter with the emulator or dev override) show the difference.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
