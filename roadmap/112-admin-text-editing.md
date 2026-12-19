# 112 · Edit any of the site's words in place, as the admin

**Size:** L · **Bake:** – · **Depends on:** 77, 109 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add an interface so I can edit descriptions on the website with my admin account? basically anywhere where there's static text (like About Me), I want to be able to edit it without having to prompt an agent"

## Goal

Signed in as the admin, Matthew can switch on "edit words" and change any of the site's static text right where it appears: About, panel descriptions, hover hints, cottage cards, the simple page. Everyone then sees the new words, without a deploy.

## Where to start

- All words: `src/content.ts`, `src/cottage/content.ts`, `src/ui/copy.ts`. Where they're rendered: `src/ui/panels.ts` (panels and the simple page), `src/main.ts` (hover labels), and the cottage cards in `src/cottage/main.ts`.
- Task 77's pattern in `src/shared/cottageConfig.ts`:
  - read `sites/{ns}/config/*` over REST with no SDK;
  - load `firebase/firestore` only on Save;
  - re-read before writing so edits from another tab aren't lost.
- Rules: `config/{docId}` is public read, admin write. A `config/copy` doc needs no deploy.

## Prompt

1. **An overrides layer.**
   - `config/copy` maps stable keys to text. The text is plain, with minimal inline formatting (links, bold, italics), sanitized.
   - Keys come from the content's paths (`about.facts.0.value`, `cottage.words.records`…). A small registry builds the list straight from the content objects, so every static string is editable without tagging each one by hand.
2. **Reading.**
   - Fetch the overrides over REST without blocking first paint, and re-render what they change.
   - Cache them in `localStorage` with a version, so a revisit shows the edited words at once.
   - The island's first load stays free of Firebase.
   - The simple page applies them too. Optionally add `npm run copy:pull` to bake the current overrides into content for search engines; record whether you did.
3. **Editing.**
   - An "✎ edit words" switch in the menu, for the admin only.
   - In edit mode, editable text gets a dashed outline. A click opens an inline editor: in place for short text, a popover with a preview for long text. It has Save, Cancel and "back to original", and edited text gets a small "edited" mark.
   - The account overlay (task 109) gets a "Words" section: search every key, see the original next to the current text, and revert.
4. **What's covered.** About (facts and bio), Projects, Contact, the Creative Grove's panels, hover labels and hints, cottage cards, map labels, panel titles and the simple page. Game data such as fish names, and the collections that already have editors (books, fragrances), are left out.
5. **Safety.**
   - Length limits on every key.
   - Re-read before every write.
   - The last 20 changes per key kept for undo.
   - All text is escaped or sanitized when rendered.

## Done when

- [ ] `scripts/test-admin-copy.mjs` (emulators) covers: the admin edits, saves and reverts; a non-admin is refused; a signed-out visitor sees the edits; script and HTML injection attempts render as harmless text.
- [ ] Screenshots of edit mode, desktop and phone.
- [ ] The island's first load is unchanged and still has zero Firebase modules (measured).
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
