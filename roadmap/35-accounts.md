# 35 · Accounts: Firebase + Google sign-in for the island

**Size:** M · **Bake:** no · **Depends on:** 9 · **Status:** see the [board](../ROADMAP.md#board)

> *(Foundation for your forum and chatroom ideas: "users that can sign in with google and post", "Chatroom inside of the house too pulled from the logic of my legacy website")*

## Goal
Visitors can sign in with Google anywhere on the site, with one shared, secure setup that the forum (task 36) and the cottage chat (task 39) build on, and without slowing the island down.

## Prompt
1. **Reuse what exists.** The legacy site (`../legacy stuff/port/legacy-website/`) already runs on Firebase project `msweb-29031`:
   - Google auth.
   - Firestore under `sites/{namespace}/…` with users, community posts, comments, votes, chat messages and blog posts.
   - An `admin` custom claim.
   - `firestore.rules`, already written.

   Recommend reusing that project (your existing users, posts and chat come along) unless you want a clean start.
2. **Shared module** `src/shared/firebase.ts` and `src/shared/auth.ts`:
   - Modular SDK imports only (`firebase/app`, `firebase/auth`, `firebase/firestore`), loaded **only on pages or features that need them**, never in the island's first load.
   - `signInWithPopup(GoogleAuthProvider)` with a redirect fallback for phones and in-app browsers.
   - `onAuthStateChanged`, and a profile doc created on first sign-in (matching the legacy `users` shape).
3. **Config:** `VITE_FIREBASE_*` env vars (copy the *public* web config, not the admin key) in `.env.local` locally and in Vercel project settings. Never commit `FIREBASE_PRIVATE_KEY` or other admin secrets. They aren't needed at all for a client-only site.
4. **Firebase console (you do these, I'll walk you through):**
   - Add `matthewsuban-com.vercel.app`, `matthewsuban.com` and `localhost` to Auth → Authorized domains.
   - Confirm the Google provider is on.
5. **Rules:** copy `firestore.rules` into `ms-web/firebase/`, so it's versioned with the site that uses it. Any change must stay compatible with the legacy site while it's still live. Deploy with `firebase deploy --only firestore:rules` only after you OK the diff.
6. **A small sign-in widget** (avatar, name, sign out), reused by tasks 36 and 39.
7. **Privacy:** add a short privacy note (what's stored, how to delete), linked from the widget.

## Done when
- [ ] Sign-in and sign-out work on the preview URL in Chrome and Safari, and on a phone. A profile doc is created.
- [ ] The island's first-load JS is unchanged: Firebase isn't in the main bundle (check with the build report).
- [ ] No secrets in git (grep the diff).

## Needs from you
Firebase console access for the two console steps. A choice between reusing the legacy project and starting fresh.

## Log
*(filled in while working)*
