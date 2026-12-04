# 11 · Contact: every email address, LinkedIn, résumé

**Size:** S · **Bake:** no · **Depends on:** O2 (for `me@`) · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "contact me has a link to the form or mailto: links to all of my emails including me@matthewsuban.com"

## Goal
The mailbox panel lists every way to reach you. Each address is one click to email or copy, and the forum link is added once the forum exists (task 36).

## Prompt
1. In `src/content.ts`, replace `contact.email` with `contact.emails: { label: string; address: string }[]` (e.g. "personal", "school", "me@matthewsuban.com"). Fill in `LinkedIn` and `resume.href` if you provide them.
2. `src/ui/panels.ts` (`section('contact')`): render each address as a row. The label and address are a `mailto:` link, and a small copy button shows "copied ✓" and is announced with `aria-live`. Keep the letter styling.
3. **Light scraping protection:** build the `mailto:` hrefs at runtime from parts, so the raw addresses aren't plain text in the HTML. They stay visible to people and screen readers.
4. **Don't publish `me@matthewsuban.com` until O2 forwarding is verified** by sending a test email to it. Until then, leave it out.
5. The simple page gets the same list.

## Done when
- [ ] Every address opens the mail app and copies correctly. LinkedIn and résumé show only if they have real URLs, so there are no dead chips.
- [ ] `me@` appears only after a successful test email (noted in the Log).

## Needs from you
The list of addresses and the label for each, your LinkedIn URL, and optionally a résumé PDF.

## Log
*(filled in while working)*
