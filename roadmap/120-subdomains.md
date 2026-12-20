# 120 · The prodev., portfolio. and pro. subdomains

**Size:** M · **Bake:** – · **Depends on:** 119, O6 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "complete redesign of the simple version (completely different type of website) for professionality, with an island icon at the bottom right to visit the island (another link for simple, pro.matthewsuban.com has some other (template for now website) and prodev.matthewsuban.com. (no island icon, simple only), portfolio.matthewsuban.com (portfolio -> email, text, contact me!))"

## Goal

Each subdomain shows the right variant of the professional site (task 119):
- `prodev.matthewsuban.com`: the professional site, with no island button;
- `portfolio.matthewsuban.com`: the contact-first portfolio page;
- `pro.matthewsuban.com`: whatever Matthew decides.

## Needs from you

1. **pro.matthewsuban.com.** It "has some other (template for now) website". Which template, or should it be a simple "coming soon" placeholder for now?
2. **Domains.** OK to add the three subdomains to the `matthewsuban-com` Vercel project (O6)? You do it, or you tell an agent it may.
3. **portfolio's "text".** Should "text me" be an `sms:` link? If so, which number, or leave it out?

### Answers (Matthew, 2026-12-19)

1. **pro.** shows the **prodev** variant for now.
2. **Domains:** Claude adds the three subdomains to the `matthewsuban-com` Vercel project **after Matthew approves this task**. The agent building it doesn't touch Vercel settings; it builds the host routing and lists the domain step under *Still open*.
3. **portfolio's "text":** no answer yet, so leave the "text me" link out. Write it under *Still open* so Matthew can give a number later.

## Prompt (once the answers are in)

1. Route by host with Vercel rewrites (`has: [{ type: 'host', value: … }]`) or a check at runtime, mapping each subdomain to its variant. Set canonical URLs and robots per host so search engines don't see duplicates.
2. Test locally with Host headers (`vite preview`, with `curl -H 'Host: …'` and Playwright), and on the Vercel preview after O6.

## Done when

- [ ] Each host shows its variant, with the right canonical tag (screenshots).
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
