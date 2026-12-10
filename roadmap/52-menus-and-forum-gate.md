# 52 · Menus: ☰ always top right, cottage ↔ island in the menu, secrets in the menu, the forum for admins

**Size:** M · **Bake:** no · **Depends on:** 35, 36, 50 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Add a button in the hamburger menu to enter the cottage when I am outside, and also another button in the
> hamburger menu to return to the island when i'm inside the cottage." · "put the secrets found thing at the top left
> in the cottage ui away, just keep it in the hamburger menu, and put the hamburger menu at the top right always, along
> with account to the left of it." · "Make it so you can only visit the 90s forum if you are on an admin account,
> making it state that it is a WIP otherwise."

## Goal

The two menus (island and cottage) behave the same way. The ☰ button is always the rightmost control in the top-right
corner, with the account avatar directly to its left, at every screen size. Each menu has a way to the other place:
**enter the cottage** on the island, **back to the island** in the cottage. The cottage's "secrets found" pill leaves the
top-left corner and lives in its menu, as it already does on the island. The 90s forum opens only for an admin account.
Everyone else sees a friendly "work in progress" note instead.

## Prompt

1. **Top-right order.**
   - **Island (`index.html`, `src/styles.css`):** `.hud-tools` is already account then ☰. Check that order at 1440,
     1024, 760, 390 and 320 px wide, in landscape on a phone, and at 200% text zoom (the `d4ac941` ellipsis rule). Fix
     anything that wraps ☰ onto a new line or pushes it inward.
   - **Cottage (`cottage/index.html`, `src/cottage/cottage.css`):** today the order is account, ☰, weather, time,
     sound. Make it weather, time, sound, then account, then ☰ at the far right. On a phone the row has to fit in 320 px
     with 44 px tap targets. If it doesn't, let the weather/time/sound group shrink to 40 px with tighter gaps, and
     never shrink the account or ☰. The menu still drops down from ☰, right-aligned to the screen edge.
2. **Enter the cottage (island menu).**
   - Add a menu item with a small house icon and the words "enter the cottage", right after "island map".
   - It closes the menu and runs the real door entry (`enterCottage()` in `src/main.ts`), so the door swings and the
     camera goes in, exactly as when you click the door.
   - From anywhere other than the About view, first glide to the doorstep pose. Today's 1.2 s glide comes from
     whatever view you're at; from the overview or a far corner it should take about 1.8 s, eased, so it doesn't
     whip. Reduced motion jumps straight to the veil. In walk mode, leave walking first (same path as walking to the
     door).
   - The item is hidden on the simple page; the simple page's own "inside the cottage →" link stays.
3. **Back to the island (cottage menu).**
   - Add "back to the island" with a small island or arrow icon as the first item under the separator in
     `#cottage-site-menu`.
   - It calls the cottage's `leave()`, the same dark veil and door return as the ← pill. Wire it through
     `mountCottageSiteMenu({ onLeave })` rather than a plain `href`.
   - Keep the top-left "← back to the island" pill: it's the obvious way out on a phone.
4. **Secrets in the cottage menu.**
   - Remove `#discoveries` from `.hud-left` and the code that renders it (`refreshDiscoveriesBadge`).
   - Add a secrets row at the bottom of the cottage menu, styled like the island's `#menu-secrets`: ✦, "secrets
     found", and `n / total`. It's a real `role="menuitem"` button that opens the existing secrets card
     (`openDiscoveriesCard`).
   - It updates on `island-records-changed` while the menu is open.
   - On the island, the secrets row stays where it is. Give it the same visual weight as the cottage's so the two
     menus match.
5. **The forum for admins only.**
   - **Shared helper (`src/shared/forumAccess.ts`):** `forumAccess(): Promise<'admin' | 'wip'>`, resolving from
     `subscribeAuth`. While auth is still loading, wait for it, up to 2.5 s, then fall back to `'wip'`.
   - **Menus (island ☰, cottage ☰), the simple page's "90s forum & blog →" link and the map's forum sub-link (`mapGlyphs`/`map.ts`):**
     - Admins: the item is the normal link.
     - Everyone else: the item shows a small "WIP" tag. Activating it doesn't navigate; it shows a short note anchored
       to the item: "The 90s forum is still being built. Check back soon!" On the island, reuse the `.toast` style; in
       the cottage, a small popover under the menu. The note is keyboard-reachable and announced (`role="status"`).
   - **`/forum/` itself (`src/forum/main.ts`, `forum/index.html`, `forum.css`):** before loading any threads, show a
     90s-style "UNDER CONSTRUCTION" card, in keeping with the BBS look (the existing construction banner and marquee
     style):
     - the words "This board is a work in progress. Only the sysop can come in for now."
     - the existing auth widget, so an admin can sign in right there
     - a "← back to the island" link
     - Once auth resolves to admin, remove the card and boot the forum exactly as today, with no flash of either
       state: a small "checking your pass…" line shows while auth loads. Signing out sends it back to the card.
     - Non-admins never call `loadThreads`.
6. **Words** go in `src/content.ts` (island) and `src/cottage/content.ts` (cottage): `menu.enterCottage`,
   `menu.backToIsland`, `forum.wipTag`, `forum.wipNote`, `forum.gateTitle`, `forum.gateBody`.

## Polish

- New icons match the existing 24-unit stroke icons (round caps, same stroke width).
- Menu items keep the full menu-button pattern: arrow keys, Home/End, Escape returns focus to ☰, and Tab closes.
- At night the glass menu and its new items use the night palette (`body.night` on the island).
- The WIP note dismisses on Escape, on an outside click, or after 4 s, whichever comes first, and never stacks.
- The door-entry path ignores the menu item while `doorBusy`, so double clicks can't start two flights.

## Out of scope

- Real privacy for forum posts. Firestore rules still let anyone read them. The gate is front-end only. Hiding the
  data needs a rules change and a deploy: parking lot.
- Moving the day/night, weather or sound buttons into the menu.

## Done when

- [ ] Island and cottage: ☰ is rightmost and the account sits directly to its left at 1440, 760, 390 and 320 px, in
  landscape, and at 200% zoom. Screenshots of each.
- [ ] Island: "enter the cottage" plays the door entry from the overview, from a section, and from walk mode, and arrives
  inside the cottage.
- [ ] Cottage: "back to the island" returns through the dark veil to the About view.
- [ ] The cottage's top-left secrets pill is gone. The menu's secrets row shows the count and opens the list.
- [ ] Signed out or non-admin: every forum entry shows WIP and doesn't navigate; `/forum/` shows the
  under-construction card and makes no thread reads (checked in the network panel). Admin, using the Firestore
  emulator's admin claim: the forum works as before.
- [ ] Keyboard and screen reader pass on both menus. No console errors. `npm run typecheck`, `npm run build`, QA budgets.

## Decisions

- **2026-12-10:** the ← pill stays in the cottage alongside the new menu item, because it's the one-tap way out on phones.

## Log
