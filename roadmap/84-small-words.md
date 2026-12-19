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

- [x] Screenshots of About (island and simple page) show "currently based in".
- [x] Screenshots of the Arcade panel signed out and as admin (the latter with the emulator or dev override) show the difference.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Codex

- Changed the shared About fact to “currently based in” for the island and simple page. The cottage laptop has no About facts in this checkout.
- The Arcade’s visitor panel and simple section show the title and **Coming soon** badge. The simple section restores the description and its play button when Firebase confirms the admin claim.
- **Decisions.** “Play minigames” sounds like an invitation, so the cabinet hover, grove sticker and map say “coming soon” for visitors. The sticker’s screen-reader label follows the same rule. The menu reaches the Arcade through Creative and Island Map. The simple page’s visitor badge is visible immediately, so the visitor button that used to reveal it is gone.
- **About screenshots.** [Island About](img/84-island-about.jpg) · [simple About](img/84-simple-about.jpg)
- **Arcade screenshots.** [Visitor cabinet](img/84-cabinet-guest.jpg) · [admin deck](img/84-cabinet-admin.jpg) · [visitor simple page](img/84-simple-guest.jpg) · [admin simple page](img/84-simple-admin.jpg) · [visitor grove sticker](img/84-grove-guest.jpg) · [admin grove sticker](img/84-grove-admin.jpg) · [cabinet hover](img/84-cabinet-hover.jpg) · [map](img/84-map-guest.jpg) · [menu](img/84-menu.jpg)
- **Verified.** Typecheck and build passed. I inspected the before and after screenshots at desktop and phone sizes in day and night modes, including the island and simple About facts after scrolling. The Firebase Auth and Firestore emulator runs of `scripts/test-arcade.mjs` and `scripts/test-rotary-lock.mjs` passed. The Arcade suite passed on rerun after a Hex Matrix tile-click timeout. Browser checks covered the real cabinet click, keyboard navigation through the menu, grove and map, focus indicators, accessible names, Escape, and the copy returning to the visitor view on sign-out. The browser captures used a local empty response for the demo project’s public photo catalog. The site QA and emulator captures recorded zero browser console errors or warnings.
- **Performance.** `npm run qa -- --no-build --label t84-after --views about,creative,games,map,simple` compared with the last approved task (`t78soon`, task 79) and the same checkout before 84 (`t84-before`). The 0.3 KB gzip change is within budget. Model and image bytes stayed at 5.98 MB and 21.51 MB from before 84.

  | Metric | Task 79 | Before 84 | After 84 | Budget |
  | --- | ---: | ---: | ---: | ---: |
  | Worst frame p95 | 8.7 ms | 5.9 ms | 5.8 ms | 7.5 ms |
  | Draw calls | 125 | 126 | 126 | 130 |
  | Triangles | 748,906 | 753,798 | 753,798 | 860,000 |
  | JS gzip | 419.7 KB | 423.6 KB | 423.9 KB | 535 KB |
  | First-load transfer | 5.27 MB | 11.21 MB | 11.21 MB | 5.8 MB |
  | Ready | 993 ms | 949 ms | 960 ms | 1900 ms |

- **Still open.** Matthew’s preview review. The existing first-load transfer warning reproduced at 11.21 MB before and after and made the full QA command exit with code 1.
- **Review.** The covering checks passed, so I read the diff and skipped a separate review agent.
