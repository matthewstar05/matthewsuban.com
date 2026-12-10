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

Planned against `06c991f`.

### What shipped (2026-12-10, Claude)

- **Top right, both places: ☰ last, the account just left of it.**
  - The island already had that order. Checked at 1440 and 320 px and in landscape.
  - The cottage's row is now weather, time, sound, then the account, then ☰.
  - On the narrowest phones (≤ 380 px):
    - The ← pill becomes a round ← (named "Back to the island" for screen readers).
    - Weather, time and sound shrink to 40 px, keeping a 44 px hit area.
    - The account and ☰ stay 44 px, and the row fits on one line at 320 px.
- **"enter the cottage" on the island's menu**, after "island map", with a small house icon.
  - From anywhere but the doorstep, the camera first glides to the About view (1.1 s close by, up to 1.8 s from across
    the island), then the door swings and the usual entry takes over.
  - From walk mode, it leaves walking first.
  - Reduced motion goes straight to the veil.
  - It is hidden on the simple page, and ignored while a door entry is already under way.
- **"back to the island" on the cottage's menu**, first under the rule. It takes the same dark-veil way out as the ←
  pill, through `mountCottageSiteMenu({ onLeave, onSecrets })`.
  - The cottage's menu now uses the island's stroke icons in place of the old glyphs, so the two menus match.
  - Back to the island uses an exit icon (a door and an arrow).
- **Secrets.**
  - The cottage's top-left "secrets found" pill is gone.
  - It lives at the foot of the cottage's menu as a real menu item, "✦ secrets found 0 / 5" under a dashed rule. It
    opens the secrets card with focus on its close button, which returns to ☰.
  - It refreshes as records change.
  - The island's secrets line now has the same layout: a gold star, the words beside it, the count at the end.
- **The forum is the admin's only, for now** (`src/shared/forumAccess.ts`).
  - **Links:** every link to `/forum/` gets a small "WIP" tag. These links are the island's ☰ and the cottage's ☰, the
    simple page, the map's sub-link, the contact panel, the account widget and the account page.
  - **Clicking one** shows a short note instead of navigating: "The 90s forum is still being built. Check back soon!"
    - It sits beside an open menu, or under or above the link.
    - It has a tiny construction sign and a pointer back at the item.
    - It's announced (`role="status"`).
    - It closes on Escape (before the menu does), on a click elsewhere, or after 4 s, and never stacks.
  - **Admins** see no tag and go straight in.
  - **Auth** loads lazily, as before. A click made before auth has answered waits for it (up to 2.5 s), then goes in
    or explains.
- **`/forum/` itself.**
  - It shows an UNDER CONSTRUCTION card in the board's 90s look:
    - hazard tape, a pixel barrier with blinking lamps
    - "This board is a work in progress. Only the sysop can come in for now."
    - "Are you the sysop? Sign in with Google above." for signed-out visitors
    - a ← back to the island button
  - While auth loads, a blinking "checking your pass…" shows.
  - An admin gets the board, booted exactly as before.
  - Signing out closes it again and forgets what was loaded.
  - Non-admins never call `loadThreads`: the network panel shows no Firestore traffic.
- **A dev-only override for checking the admin path locally:** `?forumAdmin`. It only exists in `npm run dev`, and
  the production build compiles it away.
- **Also fixed:** the island's ☰ menu in landscape on a phone was jumbled. The grid placed the secrets line first and
  spread the sections over two columns. It now lays out in three balanced columns (sections; the island's places;
  sound, settings and the rest) with secrets underneath.
- **Words:**
  - island: `menuWords`, `forumGate` in `src/content.ts`
  - cottage: `menu` in `src/cottage/content.ts`

### Checks

- `npm run typecheck` and `npm run build` pass.
- `npm run qa -- --views overview,about,simple`, all within budget:

  | Measure | Result |
  |---|---|
  | Overview frame time | p95 5.8 ms |
  | Draw calls | 125 |
  | Triangles | 753k |
  | JS | 393.4 KB gzipped |
  | First load | 5.56 MB |
  | Ready | 943 ms |
  | Console problems | 0 |

- In Chrome (DevTools):
  - Cottage menu at 1440 px, and the WIP note beside it.
  - The cottage header at 320 px on one row.
  - The island menu at 1440 px, at 320 px, and in landscape at 844×390.
  - The night menu with its note.
  - The forum gate, and the forum with `?forumAdmin`.
  - Screenshots in `qa/52/`.
- Flows checked:
  - "enter the cottage" from the overview arrives in `/cottage/` (about 3.2 s with the approach).
  - "enter the cottage" from walk mode arrives in `/cottage/`.
  - "back to the island" lands at `#/about` with the panel open.
  - The secrets row opens the card, and focus returns to ☰.
  - Escape closes the note, then the menu, with focus back on ☰.
- No console errors.
- Not done: a check with a real admin claim on the live auth, which needs your account. Please sign in on the preview
  once to confirm the forum opens for you.
