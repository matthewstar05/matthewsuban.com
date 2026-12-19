# 119 · The simple version becomes a professional site

**Size:** L · **Bake:** – · **Depends on:** 11, 112 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "complete redesign of the simple version (completely different type of website) for professionality, with an island icon at the bottom right to visit the island (another link for simple, pro.matthewsuban.com has some other (template for now website) and prodev.matthewsuban.com. (no island icon, simple only), portfolio.matthewsuban.com (portfolio -> email, text, contact me!))"

## Goal

The simple version (`#/simple`) is redesigned as a completely different kind of site: a clean, professional personal site a recruiter would be happy to land on, with a small island button at the bottom right for visiting the island. It's built so the subdomains in task 120 can show variants of it.

## Where to start

- The simple page is built from the panels in `src/ui/panels.ts`, routed in `src/main.ts`, and is also the no-WebGL fallback and what search engines read. `index.html` holds its meta tags.
- All words and links: `src/content.ts`, plus the admin's word overrides (task 112).
- Contact: task 11's email assembly and copy buttons.

## Prompt

1. **The design.** Mock up two directions as screenshots in the Log and pick one, with reasons. It's a professional, typographic site:
   - a hero with name, role and a one-line pitch;
   - About; Projects (images and links); Experience;
   - photography highlights; writing and the diary;
   - Contact: emails with copy buttons, LinkedIn, GitHub, résumé.

   It's fast (no WebGL, very little JavaScript), responsive, WCAG AA, printable, with dark mode from `prefers-color-scheme`. Use existing photos only, no generated images.
2. **One source of words.** Everything still comes from `src/content.ts` and the admin's overrides, so editing words updates both sites.
3. **The island button.** A small floating island icon at the bottom right, "visit the island". Where WebGL isn't available (the fallback case), it explains that the island needs WebGL instead of linking to it.
4. **Search engines.** Semantic HTML, meta tags, `Person` structured data. It's still the no-WebGL fallback.
5. **Variants for task 120.** One build renders variants chosen by `?site=`, so the host mapping can come later:
   - `prodev`: the same professional site, without the island button;
   - `portfolio`: a single contact-first page (email, a "text me" link only if a number is given in content, links).

## Out of scope

- Hosting the subdomains (task 120, which needs Matthew's answers) and what `pro.` shows.

## Done when

- [ ] Screenshots of the chosen design and both variants (desktop, tablet and phone; light and dark), plus the two directions it was chosen from.
- [ ] Lighthouse: accessibility ≥ 95 and performance ≥ 90 on mobile. The no-WebGL fallback still lands here.
- [ ] `npm run typecheck` and `npm run build` pass. `npm run qa` captures the simple page with zero console problems.

## Log
