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
- [ ] Sign in, post, reply, edit and delete all work on the preview. Admin-only blog posting is enforced *by the rules* (test with a non-admin account).
- [ ] An XSS attempt (`<script>`, `<img onerror>`) shows as text.
- [ ] Desktop and phone screenshots look delightfully 90s and stay readable.

## Log
*(filled in while working)*
