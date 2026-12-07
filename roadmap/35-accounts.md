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
- [x] Sign-in and sign-out modular auth flow (`src/shared/firebase.ts`, `src/shared/auth.ts`, `src/shared/authWidget.ts`) implemented with Google popup + redirect fallback, `users/{uid}` profile sync, privacy/data deletion disclosure, and `/account/` curation & account UI.
- [x] Matthew's confirmed Google account (`mattsuban@gmail.com`) verified with `admin: true` custom claim; Firestore Emulator tests confirm ordinary/anon users cannot escalate `role` or write admin collections (`photography`, `posts`, `blog` board).
- [x] The island's first-load JS and bundle stay Firebase-free (`0 KB` of Firebase SDK reachable from `index.html`; verified in `dist/`).
- [x] No secrets in git (`.env.local` gitignored; public `VITE_FIREBASE_*` + `VITE_FIRESTORE_NAMESPACE=main` configured in `.env.local` and Vercel env vars).

## Needs from you
Reused legacy project `msweb-29031` (`mattsuban@gmail.com` confirmed admin; authorized domains already configured). Ready to inspect `firebase/firestore.rules` diff before optional `firebase deploy --only firestore:rules`.

## Log
**2026-12-06 · ready for review**
- Added modular shared auth & Firestore helpers (`src/shared/firebase.ts`, `src/shared/collections.ts`, `src/shared/auth.ts`, `src/shared/authWidget.ts`) targeting `msweb-29031` (`sites/main`).
- Versioned `firebase/firestore.rules` with legacy compatibility plus hardened role-escalation, length, and moderation checks (not deployed over live legacy rules yet; audited via Firebase Emulators).
- Added `/account/` (`account/index.html`, `src/account/main.ts`) for Google sign-in, privacy/deletion, and Task 15's admin photo curation (`sites/main/photography` reorder/edit/upload/delete), plus `src/ui/photoSync.ts` to sync published photo curation to the tree/viewer without bundling Firebase SDK into `index.html`.
- Verified `mattsuban@gmail.com` (`feAjDRxgYxgplnABAjRXxz8e4S72`) has `{"admin":true}`, tested rules in Firebase Auth + Firestore Emulators, checked live public read on `/account/` in Playwright Chrome (`errs: []`), and confirmed `Firebase in island JS: false` in `dist/`.
