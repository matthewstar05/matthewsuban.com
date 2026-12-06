# 44 · Diary pages for the journal

**Size:** M · **Bake:** no · **Depends on:** none · **Status:** see the [board](../ROADMAP.md#board) · *low priority*

> **Your words:** "have clicking on the writing go to a diary entries subpage (low priority)"

## Goal
Clicking the open journal on the music corner's table opens your diary: entries on paper pages with a handwritten feel.

## Prompt
1. **Source of entries.** Compile Markdown files from `content/diary/*.md` at build time, using date and title front matter. The [forum's blog board](36-forum.md) can display the same entries later if you want them in both places.
2. **Page** `/diary/` (Vite page) or a full-screen overlay: cream paper, ruled lines, hand-lettered titles, date stamps, a gentle page-turn between entries, and an index of entries. Readable typography for long text.
3. A journal hotspot (`writing`) on the island opens it. The studio panel's writing tab links to the entries too, and so does the simple page.

## Done when
- [x] Entries render beautifully on desktop and phone. The journal click and the links work. Adding an entry is documented in the README.

## Log

### What shipped (2026-12-05)
- **Entries** are Markdown files in `content/diary/`, compiled when the site builds by a small Vite plugin (`src/diary/compile.ts`), so there's no server. Front matter gives `title` and `date` (YYYY-MM-DD; a missing date stops the build with the file's name); `draft: true` shows an entry in `npm run dev` only. The Markdown is a safe subset (paragraphs, `##`/`###` headings, bold, italic, code, links, pictures, lists, quotes, code blocks, rules). Raw HTML is shown as text, and only web, site-relative and in-page links survive. Two virtual modules: `virtual:diary` (the page, with each entry's HTML) and `virtual:diary-index` (title, date and slug only, for the island's panel and the simple page). `content/diary/example.md` is a draft that shows the formatting. The README has a "Writing in the diary" section.
- **The page** is its own Vite page, `/diary/` (`diary/index.html`, `src/diary/`): one entry at a time on cream ruled paper with a red margin line, the title hand-lettered in Caveat (the photo viewer's font), a rubber-stamp date in the corner and the full date under the title. Every line of text sits on a rule. Measured on the example and a long stand-in entry: baselines are 1.5–1.8 px above a rule on desktop and phone, including after code blocks and pictures (inline code can't make its line taller, a code block is whole lines, a picture's block is padded to whole lines). Newest first, with the index in the margin (behind a "contents" button on phones). ← → keys or the older/newer buttons turn the page: the old page lifts away and the new one settles in (540 ms, skipped with reduced motion, from the site's setting or the system's). Each entry has its own link (`/diary/#<file name>`). "← back to the island" returns to the music corner.
- **The journal** on the music corner's stump is now its own object (`Charm_Journal`, hotspot `writing`). A new custom property in the naming contract, `group`, makes it part of the music corner: it lights up with it, and it is its own thing only at the music corner's own view, the way one polaroid is part of the photography charm (the pick code now handles both the same way, and parts don't get the idle lift cue). At the music corner, hovering it says "my journal · read the diary" and a click opens `/diary/`. From the grove or the overview it's still the music corner. Re-baked: 472 s, then `npm run optimize`.
- **The writing tab** in the music corner's panel, and the simple page, list the entries (title and date, each linking to its page) with "open the diary →". With no entries they say the first page is still blank.

### Checks
- `npm run typecheck` and `npm run build` pass.
- Production build (`vite preview`) and the dev server (drafts on, plus a temporary second entry that I deleted after): the index lists both entries; ← and → and the buttons turn pages and update the hash, the index marker and "2 of 2"; a deep link opens its entry; at the studio view the journal's hotspot is `writing` (group `studio`) and a click lands on `/diary/`; picking the same spot as the grove or the overview returns `studio`; the writing tab and simple page link `/diary/`. 0 console errors or warnings on the diary (desktop, phone), the island and the simple page.
- Phone (390 × 844): no sideways scroll; "contents" opens the index and focuses its first entry, Escape closes it. Keyboard on a computer: Tab goes back link → entries → older/newer, each with a visible focus ring.
- QA (`npm run qa -- --views overview,creative,studio,simple`), this task (`qa/t44`) against the commit before it (`qa/t44-base`, 72ab850), run one after the other on the same machine:

| | before | after |
|---|---|---|
| overview frame p95 / render median | 10.5 / 7.5 ms | 10.6 / 7.1 ms |
| photography frame p95 | 8.7 ms | 8.9 ms |
| draw calls (overview / photography) | 120 / 71 | 121 / 71 |
| triangles | 744,490 | 744,490 |
| island JS (gzip) | 277.5 KB | 277.8 KB |
| first load | 5.42 MB, 15 files | 5.43 MB, 16 files |
| ready | 1169 ms | 1234 ms |

  The frame-time p95 is over its 7.5 ms budget for both builds alike: the GPU was shared with other apps, as in tasks 32–34. The journal is a mesh of its own, so +1 draw call. The 16th file is `src/core/settings.ts` (0.8 KB gzipped), now a chunk of its own because the diary uses it too. The diary page loads 1.6 KB of JS and 2.0 KB of CSS (gzipped), plus the 20 KB Caveat font.

### Still open
- No real entries yet. The live diary says the first page is still blank until a non-draft file is in `content/diary/`.
- Codex's uncommitted island rebuild was baked from a `props.py` without the journal. When that rebuild is committed, re-bake it with this task's `props.py` so the journal stays clickable.
