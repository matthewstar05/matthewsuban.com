# 11 · Contact: email addresses, LinkedIn, socials and résumé

**Size:** S · **Bake:** no · **Depends on:** O2 for the `me@` alias only · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "contact me has a link to the form or mailto: links to all of my emails including me@matthewsuban.com"

## Goal
The mailbox panel lists every way to reach you. Each address is one click to email or copy, and the forum link is added once the forum exists (task 36).

## Prompt
1. In `src/content.ts`, replace `contact.email` with `contact.emails: { label: string; address: string }[]`. Use these contact details:
   - Personal email `mattsuban@gmail.com`
   - Cal Poly email `msuban@calpoly.edu`
   - [LinkedIn](https://www.linkedin.com/in/msuban05)
   - [Main Instagram](https://www.instagram.com/matthewsuban/)

   Keep [@subanatorstories](https://www.instagram.com/subanatorstories/) as an optional secondary social link. The [photography Instagram](https://www.instagram.com/mattypops_fuji/) belongs with the photography links in task 14. Fill in `resume.href` when a résumé is supplied.
2. `src/ui/panels.ts` (`section('contact')`): render each address as a row. The label and address are a `mailto:` link, and a small copy button shows "copied ✓" and is announced with `aria-live`. Keep the letter styling.
3. **Light scraping protection:** build the `mailto:` hrefs at runtime from parts, so the raw addresses aren't plain text in the HTML. They stay visible to people and screen readers.
4. **Don't publish `me@matthewsuban.com` until O2 forwarding is verified** by sending a test email to it. Until then, leave it out.
5. The simple page gets the same list.

## Done when
- [ ] Every address opens the mail app and copies correctly. LinkedIn and résumé show only if they have real URLs, so there are no dead chips.
- [ ] `me@` appears only after a successful test email (noted in the Log).

## Needs from you
A résumé PDF is optional. Forwarding verification is required only for adding `me@matthewsuban.com`.

## Log
**2026-12-05 · ready for review**

### What you'll see
- **The mailbox letter lists your two addresses**, one per ruled line: "personal mattsuban@gmail.com" and "Cal Poly msuban@calpoly.edu". Each is a `mailto:` link, and a small "copy" button beside it copies the address and reads "copied ✓" for a couple of seconds.
- **Links under the letter:** LinkedIn (`/in/msuban05`), Instagram (@matthewsuban), GitHub, YouTube, and @subanatorstories as a secondary link after them. The About panel and the cottage's laptop show the four main ones; @subanatorstories is only in Contact.
- **The simple page's Contact section** has the same rows, copy buttons and links.
- **Phones:** under 480 px the label sits over its address, so both rows look the same. The copy buttons get a 44 px hit area.

![Contact on a phone by day and by night, the simple page, and the desktop panel at night](img/11-contact.jpg)

### Decisions
- **`contact.emails` holds `{ label, address }`**, and each address is put together from its parts when the page runs (`address('mattsuban', 'gmail.com')`). The joined address never appears as text in `index.html` or the built JS. People and screen readers still see it once the panel opens.
- **Copying** uses the clipboard API, with the old select-and-copy fallback. The result goes to a polite live region ("Copied mattsuban@gmail.com"), so screen readers hear it. Each button's label says which address it copies. If copying fails, the region reads out the address instead.
- **`me@matthewsuban.com` is not listed.** Its forwarding (ROADMAP O2) isn't set up, so no test email has been sent. Add it to `contact.emails` once one arrives.
- **No résumé** was supplied, so `resume.href` stays empty and no résumé chip shows. Empty links never render as dead chips on the live site.
- The photography Instagram (@mattypops_fuji) is left for task 14.

### Checked
- `npm run typecheck` and `npm run build` pass. The built JS and HTML contain no joined address (searched for `mattsuban@` and `msuban@`).
- **In the browser** (desktop, on the panel and on the simple page): both `mailto:` hrefs are right. Each copy button put the right address on the clipboard, showed "copied ✓", wrote "Copied …" to the live region, and went back to "copy". Tab from an address lands on its copy button with the 3 px focus ring. Every link points where it should.
- **QA** (`npm run qa -- --views contact,about,simple`): desktop, phone and landscape, day and night. 0 console problems. JS 279.9 KB gzip of the 285 KB budget (+0.5 KB, which includes the cottage page, see the parking lot).
