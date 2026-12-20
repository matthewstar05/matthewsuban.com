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

- [x] Each host shows its variant, with the right canonical tag (screenshots).
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Antigravity (Gemini Helium)

Added host-based routing and per-host SEO metadata for `prodev.matthewsuban.com`, `pro.matthewsuban.com` (serving the `prodev` variant for now, per Matthew's answer), and `portfolio.matthewsuban.com` (contact-first card with no `"text me"` link, since no phone number was given), using both Vercel rewrites/headers and static per-host HTML generated at build time so crawlers, `curl`, and link-preview unfurlers receive the right tags with zero JavaScript. Did not touch Vercel domain settings (O6 stays for after approval).

#### What changed

- **Shared subdomain registry (`src/shared/subdomains.ts`):** single source of truth defining host, variant, canonical URL, `robots` directive, static HTML path, and SEO key:
  - `prodev.matthewsuban.com` → `prodev`, canonical `https://prodev.matthewsuban.com/`, `robots: index, follow`
  - `pro.matthewsuban.com` → `prodev` (temporary alias), canonical `https://prodev.matthewsuban.com/`, `robots: noindex, follow`
  - `portfolio.matthewsuban.com` → `portfolio`, canonical `https://portfolio.matthewsuban.com/`, `robots: index, follow`
- **Build-time per-host HTML & dev/preview routing (`vite.config.ts`):**
  - `subdomainRouting` Vite plugin (`generateBundle`, `order: 'post'`) emits `dist/sites/prodev.html`, `dist/sites/pro.html`, and `dist/sites/portfolio.html` from the built `dist/index.html`, rewriting `<html data-site-mode data-site-host>`, `<title>`, `description`, `robots`, `canonical`, `theme-color` (light `#f8f6f1` / dark `#141311`), `og:title`, `og:description`, `og:url`, `twitter:title`, and `twitter:description`. Fails the build if any expected tag is missing.
  - Added `configureServer` and `configurePreviewServer` middleware so `vite dev` and `vite preview` route `/` and `/index.html` by the incoming `Host` header, set `X-Robots-Tag` (including `noindex, follow` on all paths for `pro.matthewsuban.com` and `/sites/*` on non-subdomain hosts), and added `matthewsuban.com` plus the three subdomains to `allowedHosts`.
- **Vercel routing & headers (`vercel.json`):**
  - Added `rewrites` with `has: [{ type: 'host', value: … }]` mapping `/` and `/index.html` on each subdomain to `/sites/{prodev,pro,portfolio}.html`.
  - Added `headers` setting `X-Robots-Tag: noindex, follow` on `pro.matthewsuban.com` (`/(.*)`, before `/play/voxism/v1/(.*)` so Voxism keeps `noindex`), `X-Robots-Tag: index, follow` on `prodev.` and `portfolio.` (`/` and `/index.html`), and `X-Robots-Tag: noindex, follow` on `matthewsuban.com` `/sites/(.*)`.
- **Runtime host resolution & SEO sync (`index.html`, `src/boot.ts`, `src/simple/page.ts`):**
  - `index.html`'s pre-paint script now recognizes the three subdomains and preserves pre-set `data-site-mode` attributes so there is zero entrance-loader flash.
  - `src/boot.ts` resolves the subdomain from `location.hostname` first, then `document.documentElement.dataset.siteHost` (for `Host`-header rewrites/proxies), before falling back to `?site=` and `#/simple`. On the three subdomains, the host wins over `?site=` so `prodev.` and `pro.` never show the island button.
  - `updateSeoMeta()` in `src/simple/page.ts` now updates `meta[name="robots"]` and `meta[property="og:url"]` alongside canonical URLs (`https://prodev.matthewsuban.com/`, `https://portfolio.matthewsuban.com/`, or `https://matthewsuban.com/`). Query-param previews on the main host (`/?site=prodev`, `/?site=portfolio`, `/?site=simple`) get `noindex, follow` so they do not compete with the canonical hosts.
  - On `portfolio.matthewsuban.com`, `"View full site →"` links to `https://prodev.matthewsuban.com/` instead of `/?site=prodev`.
- **Crawler policy (`public/robots.txt`):** added `User-agent: * / Allow: /` so `pro.matthewsuban.com` stays crawlable and search engines can read its `noindex, follow` and `rel="canonical"` pointing to `https://prodev.matthewsuban.com/` (blocking in `robots.txt` would hide those signals).

#### Decisions

- **Static per-host HTML via Vite plugin + Vercel `rewrites`:** avoids cold starts, avoids duplicating JS bundles (all three HTML files reference the same lightweight `src/boot.ts` chunk), and gives `curl`, crawlers, and social unfurlers exact metadata without running JavaScript.
- **Canonical + `noindex, follow` for `pro.matthewsuban.com`:** because `pro.` temporarily serves the exact same `prodev` content, keeping it `noindex, follow` (both `<meta>` and `X-Robots-Tag`) and canonicalized to `https://prodev.matthewsuban.com/` prevents duplicate indexing while remaining ready to switch to `index, follow` with its own canonical once Matthew chooses a dedicated template.
- **Host overrides `?site=` on dedicated subdomains:** ensures `prodev.matthewsuban.com/?site=simple` cannot expose the island button, while `matthewsuban.com/?site=...` and `*.vercel.app` previews continue to work with `noindex, follow`.
- **Left `portfolio` `"text me"` link out:** no phone number was provided yet (`professional.contactPhone` stays `''`).
- **Did not touch Vercel domains:** per Matthew's answer, O6 is left for after approval.

#### Screenshots

| Host | Desktop light | Desktop dark | Phone light | Phone dark |
|---|---|---|---|---|
| `prodev.matthewsuban.com` | [120-prodev-desktop-light.jpg](img/120-prodev-desktop-light.jpg) | [120-prodev-desktop-dark.jpg](img/120-prodev-desktop-dark.jpg) | [120-prodev-phone-light.jpg](img/120-prodev-phone-light.jpg) | [120-prodev-phone-dark.jpg](img/120-prodev-phone-dark.jpg) |
| `pro.matthewsuban.com` | [120-pro-desktop-light.jpg](img/120-pro-desktop-light.jpg) | [120-pro-desktop-dark.jpg](img/120-pro-desktop-dark.jpg) | [120-pro-phone-light.jpg](img/120-pro-phone-light.jpg) | [120-pro-phone-dark.jpg](img/120-pro-phone-dark.jpg) |
| `portfolio.matthewsuban.com` | [120-portfolio-desktop-light.jpg](img/120-portfolio-desktop-light.jpg) | [120-portfolio-desktop-dark.jpg](img/120-portfolio-desktop-dark.jpg) | [120-portfolio-phone-light.jpg](img/120-portfolio-phone-light.jpg) | [120-portfolio-phone-dark.jpg](img/120-portfolio-phone-dark.jpg) |

#### Verification

- **`vercel.json` syntax, `npm run typecheck`, and `npm run build`:** passed (`dist/sites/prodev.html` `4.14 KB` gzip, `dist/sites/pro.html` `4.14 KB` gzip, `dist/sites/portfolio.html` `4.13 KB` gzip; `dist/assets/island-*.js` `1.63 KB` gzip).
- **`Host`-header matrix (`curl -sS -D - -H 'Host: …'` on `vite preview`, plus Node HTTP checks on both `vite preview` and `vite dev`):**
  - `matthewsuban.com/` → `200`, `canonical=https://matthewsuban.com/`, `meta-robots=index, follow`, no `X-Robots-Tag`.
  - `matthewsuban.com/sites/prodev.html` → `200`, `X-Robots-Tag: noindex, follow`.
  - `prodev.matthewsuban.com/` and `/index.html` → `200`, `X-Robots-Tag: index, follow`, `meta-robots=index, follow`, `canonical=https://prodev.matthewsuban.com/`, `og:url=https://prodev.matthewsuban.com/`.
  - `pro.matthewsuban.com/` and `/index.html` → `200`, `X-Robots-Tag: noindex, follow`, `meta-robots=noindex, follow`, `canonical=https://prodev.matthewsuban.com/`, `og:url=https://prodev.matthewsuban.com/`.
  - `pro.matthewsuban.com/diary/` → `200`, `X-Robots-Tag: noindex, follow`.
  - `portfolio.matthewsuban.com/` and `/index.html` → `200`, `X-Robots-Tag: index, follow`, `meta-robots=index, follow`, `canonical=https://portfolio.matthewsuban.com/`, `og:url=https://portfolio.matthewsuban.com/`.
  - `/robots.txt` on all 4 hosts → `200` (`User-agent: * / Allow: /`).
- **Playwright verification (`verify-120.mjs`, 17/17 passed, 0 console/page/request errors):** proxied `https://{prodev,pro,portfolio}.matthewsuban.com/*` to `vite preview` with real `Host` headers across desktop (`1440×900`) and phone (`390×844`) in light and dark modes, plus `prodev/?site=simple` (host wins, no island button), `/sites/portfolio.html` (`data-site-host` fallback), and `localhost/?site={prodev,portfolio,simple}` (`noindex, follow`). Confirmed zero heavy requests (`island.glb`, `lightmap`, `.mp3`, Google Fonts, `princess-sofia`, `firebaseAuth`, `three`), no `"text me"` link on `portfolio`, `portfolio` `"View full site →"` pointing to `https://prodev.matthewsuban.com/`, `.pro-skip` first `Tab` focus target, and copy button `aria-live` status (`copied`).
- **Note on local preview lock:** `vite preview` reported another existing preview process on port `4189` (PID `33693`); left it untouched and ran our checks with `--bypass-lock` on port `4173`.
- **QA (`npm run qa -- --views overview,simple --no-build --label t120-check`):** `drawCalls 133 / 133`, `triangles 816,060 / 860,000`, `jsGzipKB 560.8 / 564`, `readyMs 1,297 / 1,900`, `consoleProblems 0`. Visually inspected `qa/t120-check/desktop-day-simple.jpg` and `desktop-day-overview.jpg` plus all 12 subdomain screenshots (caught and fixed the desktop light screenshot capture ordering so it shows the hero cleanly instead of scrolling to Contact on the copy-button test). Pre-existing `firstLoadTransferMB` (`11.29` vs `5.8 MB` limit from opening MP3 timing) and host-GPU `frameP95Ms` (`10.7` vs `7.5 ms` limit; no WebGL/scene code was touched) remain unchanged.
- **Lean review:** read the full `git diff` once; no separate review agent spawned because typecheck, build, `curl` Host-header checks, Playwright verification, and QA covered the change.

**Still open:**
- **O6 (after approval):** add `prodev.matthewsuban.com`, `portfolio.matthewsuban.com`, and `pro.matthewsuban.com` to the `matthewsuban-com` Vercel project, then verify `curl -sI` headers and live rendering on all three subdomains (including Vercel preview/edge rewrite behavior).
- **Portfolio `"text me"` link:** still omitted — give a phone number for `professional.contactPhone` in `src/content.ts` whenever you want an `sms:` button on `portfolio.matthewsuban.com`.
- **Dedicated `pro.matthewsuban.com` site:** currently aliases `prodev.` (`noindex, follow`, canonical `https://prodev.matthewsuban.com/`). Switch it to `index, follow` with its own canonical and HTML once Matthew chooses its template or content.
- **Subpage links on `prodev.`:** `/diary/`, `/forum/`, `/account/`, and `/play/voxism/v1/index.html` remain relative (they work on the same deployment). If you ever want search engines to consolidate them strictly on `matthewsuban.com`, add canonical tags on those subpages or point those links to `https://matthewsuban.com/…`.
