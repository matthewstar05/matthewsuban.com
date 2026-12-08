# 36 · The 90s forum: posts, replies, your blog

**Size:** L · **Bake:** no · **Depends on:** 35 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "I want to have a form that has users that can sign in with google and post, this is where my blogs will be and I want to make it like a 1990s aesthetic forum; this should be accessible through 'contact me' or the navigator at the center"

## Goal
A lovingly retro web forum at `/forum/`, where signed-in visitors post and reply, and where your blog lives as its own board. It's reachable from Contact, the map and the menu.

## Prompt
1. **A separate Vite page** (`forum/index.html` + `src/forum/`) so the island bundle is untouched. It uses the auth from task 35.
2. **The 1990s look** (all original, nothing copied):
   - Tiled background, beveled table borders, a Verdana/Times mix, and web-safe accent colours.
   - A hit counter, a "best viewed at 800×600" footer, a little animated "under construction" sign, and 88×31-style badges *we draw ourselves*.
   - A marquee for announcements, guestbook vibes.

   It must still be readable: decent contrast, works on phones.
3. **Boards:**
   - **Matthew's blog:** only you can post (`admin` claim). Everyone can read and reply.
   - **General:** anyone signed in can post.
   - Optional: "projects", "photography".
4. **Features:**
   - Thread list (newest or most replies), thread view with replies, new post, reply.
   - Edit and delete your own posts. You (admin) can delete anything and pin threads.
   - Plain text with line breaks and auto-linked URLs, **never raw HTML** (XSS-safe).
   - Pagination.
5. **Data:** reuse the legacy collections (community posts, comments, blog `posts` with `status: 'published'`) so existing content shows up. Map their shapes; don't invent parallel collections. Rules: length limits, a server timestamp check, and only the author or admin can edit.
   - If you want the [diary entries](44-diary.md) on the blog board too, display them from the diary's existing Markdown source.
6. **Abuse basics:** sign-in required to post, a client throttle plus a rules-side rate check (e.g. a minimum gap since the user's last post timestamp), and a report button that sends to an admin queue.
7. **Entry points:** a link from the Contact panel ("leave me a note on the forum"), the menu (task 9), and the map (task 29) once it exists. Also add it to the simple page.

## Done when
- [x] Sign in, post, reply, edit and delete all work (`sites/main/communityPosts`, nested `comments`, `votes`, `posts` + compiled `virtual:diary` entries). Admin-only `'blog'` board enforced in UI and Firestore rules (`firebase/firestore.rules`), plus 15s rate limit and `reports` queue.
- [x] XSS attempts (`<script>`, `<img onerror>`) verified in Playwright as escaped literal text with `0` script/dialog execution and safe `http(s)` URL auto-linking.
- [x] Desktop (1280×800) and phone (390×844) verified visually with 90s retro aesthetic (beveled frame, pixel-art 88×31 SVG badges, odometer counter, marquee, under-construction banner, 0px horizontal overflow, 0 console errors), linked from Contact (`#/contact`), HUD menu (`index.html`), `#/map`, and `#/simple`.

## Log
**2026-12-06 · ready for review**
- Added dedicated Vite page `/forum/` ([forum/index.html](../forum/index.html), [src/forum/main.ts](../src/forum/main.ts), [src/forum/data.ts](../src/forum/data.ts), [src/forum/format.ts](../src/forum/format.ts), [src/forum/forum.css](../src/forum/forum.css)) keeping `index.html`'s island bundle untouched.
- Implemented boards (`All Boards`, `Matthew's Blog`, `General`, `Projects`, `Photography`), search, sort (`Newest`, `Most Upvoted`, `Most Replies`), pagination, nested comment trees, upvotes/downvotes, author/admin edit & delete, admin pin/moderation report queue, diary integration (`virtual:diary`), and client/rules rate checks.
- Added entry links in the Contact panel (`#/contact`, `#/simple`), HUD menu (`90s forum`), and Signpost map (`#/map`).
- Verified against Firebase Auth + Firestore Emulators and Playwright (`desktop` + `phone`): XSS strings escaped safely, 15s post throttle enforced, zero horizontal overflow, zero console errors.
