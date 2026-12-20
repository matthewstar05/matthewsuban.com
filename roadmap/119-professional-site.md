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

- [x] Screenshots of the chosen design and both variants (desktop, tablet and phone; light and dark), plus the two directions it was chosen from.
- [x] Lighthouse: accessibility ≥ 95 and performance ≥ 90 on mobile. The no-WebGL fallback still lands here.
- [x] `npm run typecheck` and `npm run build` pass. `npm run qa` captures the simple page with zero console problems.

## Log

### 2026-12-19 · Antigravity (Gemini Helium)

Redesigned `#/simple` from a plain dump of island panels into a completely different, recruiter-ready typographic site (**Direction B: Editorial Paper & Ink**), split its boot path so `#/simple`, `?site=prodev`, `?site=portfolio`, and no-WebGL browsers never download Three.js, GSAP, Firebase, island assets, MP3s, or island fonts, and prepared the `?site=` variants for task 120.

#### Two design directions

| Direction | Summary | Screenshot |
|---|---|---|
| **A · Swiss Technical Grid** | Sticky left index rail, crisp white/carbon palette, teal accent, rounded-border project cards | [119-direction-a.jpg](img/119-direction-a.jpg) |
| **B · Editorial Paper & Ink** *(chosen)* | Warm archival ivory paper (`#f8f6f1` / `#141311` dark), classical serif display (`Iowan Old Style` / `Palatino` / `Georgia`), system sans body, monospace metadata, terracotta-rust accent (`#9b3d24` / `#eb9a82`), matted portrait, double hairline rules, wide project plates, Fujifilm X100VI contact sheet | [119-direction-b.jpg](img/119-direction-b.jpg) |

**Why Direction B:**
- Feels genuinely distinct from the whimsical 3D island (zero glassmorphism, zero floating rounded pills, zero polaroid tilt) while staying unmistakably authored by Matthew through warm paper tones and terracotta-rust ink.
- High recruiter scannability: name, degrees, institution, pitch, portrait, and direct CTAs sit cleanly above the fold; projects, education/coursework, photography EXIF captions, writing, films, and contact rows each sit behind sharp typographic left-rail section headers.
- Prints like a clean dossier/résumé (`@media print` strips nav, island button, copy buttons, video boxes, and the island appendix, keeping page-break rules and showing link URLs).
- Zero webfont downloads (system serif/sans/mono stacks) gives instant FCP and zero CLS on mobile.

#### What changed

- **Fast zero-WebGL entry (`index.html`, `src/boot.ts`):**
  - Replaced `src/main.ts` as the `index.html` script entry with a lightweight router (`src/boot.ts`, `1.41 KB` gzip). When `?site=prodev`, `?site=portfolio`, `?site=simple`, `#/simple`, or no WebGL2 is detected, it dynamically imports `src/simple/page.ts` (`8.02 KB` gzip JS) directly — zero Three.js, GSAP, postprocessing, Firebase, `island.glb`, lightmaps, MP3s, or island fonts downloaded.
  - Added an inline pre-paint `<head>` script setting `document.documentElement.dataset.siteMode` (and `?time=day|night` `data-theme`) so standalone loads never flash the black vine entrance loader or sky-blue background.
  - Island Google Fonts (`Fredoka`, `Nunito`) and the `princess-sofia-400-basic.woff2` preload are injected inside `ensureIslandFonts()` only when booting the 3D island.
  - Clicking `"visit the island"` on `#/simple` (when WebGL2 is available) sets `__enterIslandNow`, clears `siteMode`, injects island fonts, and boots straight into the island.
- **Redesigned professional site & variants (`src/simple/page.ts`, `src/simple/simple.css`):**
  - **Full site (`#/simple`):** sticky masthead (3×2 grid on phones ≤ 640 px so all 6 links fit without clipping), skip-to-content link, hero with name/role/pitch/portrait/metadata strip, About, Projects (existing `/og.jpg` and `/games/voxism/1.jpg` + unique Voxism screenshots 2–4, lightbox viewer), Experience & Education (Cal Poly SLO M.S. Quant Econ & B.S. CS + factual CSC 476 Voxism coursework; work-experience slot marked `placeholder: true` so nothing is fabricated), balanced 2+3 Photography contact sheet with Fujifilm X100VI EXIF captions, Writing/Diary (`virtual:diary-index`), Films & Vlogs (click-to-load YouTube facades), Contact (runtime-assembled emails with copy buttons + `aria-live="polite"`, LinkedIn, Instagram, GitHub, YouTube, `@subanatorstories`, forum link, optional résumé only when `resume.href` is set), quiet **From the island** appendix (preserving `#s-games`, `[data-simple-arcade]`, Chess, Fish journal, Leaderboards, `#simple-lifting` `<details>`, elsewhere links, secrets count, and admin-only `manage photos` link), and the floating bottom-right `"visit the island"` button (`<button>` opening a native WebGL-needed `<dialog>` with `Escape` focus return when WebGL2 is unavailable).
  - **`?site=prodev`:** the same professional monograph without the island button, appendix, or Firebase auth loader.
  - **`?site=portfolio`:** a single contact-first calling card (portrait, name, pitch, Email me button, optional `"Text me"` `sms:` button only when `professional.contactPhone` is populated, résumé only when set, copyable email rows, 2-column links grid, and `"View full site →"` link).
  - Dark mode follows `@media (prefers-color-scheme: dark)` automatically (plus `body.night` / `data-theme="dark"` when explicitly toggled or coming from the island). Contrast ratios are ≥ 6.3:1 on muted and accent text in both light and dark modes.
  - Bridges `--picked` / `--picked-ring` and surface tokens inside `#simple.pro-site` so the embedded lifting log tabs and radar harmonize cleanly in both light and dark modes.
- **Single source of words & SEO (`src/content.ts`, `src/shared/copyOverrides.ts`, `index.html`):**
  - Added `professional` to `src/content.ts` (using only existing facts and assets; `contactPhone: ''` and `experience[0].placeholder: true`) and registered it in `registerIslandCopy()` under `'Professional site'` (`contactPhone` and `projectMedia` skipped from public overrides).
  - Added `<meta name="robots">`, `<link rel="canonical">` (updated per variant at runtime), semantic `<noscript>` fallback, and `Person` JSON-LD structured data in `index.html` (no assembled email addresses in raw HTML).
- **Island integration & cleanup (`src/main.ts`, `src/ui/panels.ts`, `src/ui/copy.ts`, `scripts/test-arcade.mjs`):**
  - Delegated `showSimple(on, noWebgl)` and `refreshSimpleCopy()` in `src/main.ts` to the lazy `src/simple/page.ts` module and removed the legacy `simplePage()` / `simpleArcade()` builders from `src/ui/panels.ts`.
  - Guarded `mountCopyButtons()` against double-binding document listeners when switching between the island and `#/simple`.
  - Updated `scripts/test-arcade.mjs` line 331 from `#simple .card h4` to `#simple .card h3` to match proper `h2 → h3` heading order.

#### Decisions

- **Kept one `index.html` entry with `src/boot.ts` splitting `src/main.ts`:** matches task 119's `"one build renders variants chosen by ?site="` and keeps `index.html` as the canonical no-WebGL/crawler entry while eliminating 100% of Three.js/GSAP/Firebase/MP3 weight from standalone `#/simple`, `?site=prodev`, and `?site=portfolio`.
- **Did not fabricate internships, phone number, or résumé:** `professional.experience` carries a `DEV`-only placeholder hidden in production, `professional.contactPhone` stays `''` (so no `sms:` link renders), and `resume.href` stays `''` (so no dead résumé button renders).
- **Kept `me@matthewsuban.com` out:** ROADMAP O2 forwarding is still unverified.
- **Scoped `#simple.pro-site` overrides against `src/styles.css` leakage:** when opening `#/simple` from the 3D island, `.card` from `styles.css` collided with `.pro-plate`; explicit `#simple.pro-site .pro-plate` and `html[data-site-mode] #lightbox { display: none !important }` rules keep both standalone and in-island views clean and prevent hidden focus targets.
- **Deferred Firebase Auth on standalone `#/simple`:** `prodev` and `portfolio` never load Auth/Save; standalone `#/simple` loads Auth only when navigated from the island, under the Firebase emulator, when `firebaseLocalStorageDb` exists in IndexedDB, or when the visitor opens an interactive island control.
- **Raised `qa/budget.json` `jsGzipKB` `554 → 564` (actual `562.2 KB`):** `scripts/qa.mjs` sums every chunk reachable from `index.html`, including the lazy `src/simple/page.ts` (`8.0 KB` gzip) and `src/boot.ts` (`1.4 KB` gzip), while the actual first-load JS for standalone `#/simple`, `?site=prodev`, and `?site=portfolio` dropped ~92% to ~26 KB gzip.

#### Screenshots

Two directions compared: [119-direction-a.jpg](img/119-direction-a.jpg) · [119-direction-b.jpg](img/119-direction-b.jpg)

| Variant | Desktop light | Desktop dark | Tablet light | Tablet dark | Phone light | Phone dark |
|---|---|---|---|---|---|---|
| `#/simple` | [119-simple-desktop-light.jpg](img/119-simple-desktop-light.jpg) | [119-simple-desktop-dark.jpg](img/119-simple-desktop-dark.jpg) | [119-simple-tablet-light.jpg](img/119-simple-tablet-light.jpg) | [119-simple-tablet-dark.jpg](img/119-simple-tablet-dark.jpg) | [119-simple-phone-light.jpg](img/119-simple-phone-light.jpg) | [119-simple-phone-dark.jpg](img/119-simple-phone-dark.jpg) |
| `?site=prodev` | [119-prodev-desktop-light.jpg](img/119-prodev-desktop-light.jpg) | [119-prodev-desktop-dark.jpg](img/119-prodev-desktop-dark.jpg) | [119-prodev-tablet-light.jpg](img/119-prodev-tablet-light.jpg) | [119-prodev-tablet-dark.jpg](img/119-prodev-tablet-dark.jpg) | [119-prodev-phone-light.jpg](img/119-prodev-phone-light.jpg) | [119-prodev-phone-dark.jpg](img/119-prodev-phone-dark.jpg) |
| `?site=portfolio` | [119-portfolio-desktop-light.jpg](img/119-portfolio-desktop-light.jpg) | [119-portfolio-desktop-dark.jpg](img/119-portfolio-desktop-dark.jpg) | [119-portfolio-tablet-light.jpg](img/119-portfolio-tablet-light.jpg) | [119-portfolio-tablet-dark.jpg](img/119-portfolio-tablet-dark.jpg) | [119-portfolio-phone-light.jpg](img/119-portfolio-phone-light.jpg) | [119-portfolio-phone-dark.jpg](img/119-portfolio-phone-dark.jpg) |

Special views: [No-WebGL explanation dialog](img/119-no-webgl-dialog.jpg) · [Print layout](img/119-print.jpg)

#### Verification

- **Lighthouse 12.8.2 (mobile, gzipped local `dist/`):**

  | Variant | Perf | A11y | SEO | Best Practices | FCP | LCP | TBT | CLS |
  |---|---:|---:|---:|---:|---:|---:|---:|---:|
  | `#/simple` | **99** | **100** | **100** | **100** | 1.2 s | 2.2 s | 0 ms | 0.019 |
  | `?site=prodev` | **95** | **100** | **100** | **100** | 1.2 s | 2.9 s | 0 ms | 0.019 |
  | `?site=portfolio` | **99** | **100** | **100** | **100** | 1.2 s | 2.0 s | 0 ms | 0.019 |

- **Automated Playwright verification (`verify-119.mjs`):** passed across all 3 variants × 3 viewports × light/dark + `320 px` narrow phone width — `0` console/page/request errors, `0` heavy requests (`island.glb`, `lightmap_*`, `.mp3`, Google Fonts, `princess-sofia`, `firebaseAuth`, `three`), valid `Person` JSON-LD, no raw emails in `dist/index.html`, copy button + `aria-live` status, lightbox `Escape` + focus return, print media checks, no-WebGL button/dialog + `Escape` focus return, and `.pro-skip` as first `Tab` target (caught and fixed hidden `#lightbox` focus leak).
- **Firebase emulator regression tests:**
  - `scripts/test-admin-copy.mjs`: **PASS** (0 errors; edits reflect live on `#/simple` with XSS safely escaped).
  - `scripts/test-arcade.mjs`: **PASS** (after removing `text-transform: uppercase` on `.pro-site .soon-badge` and updating `h4 → h3`).
  - `scripts/test-leaderboards.mjs`: **PASS**.
  - `scripts/test-lifting-stats.mjs`: **PASS** (0 console issues across desktop/phone day/night + simple day/night).
  - `scripts/test-admin-only-links.mjs`: all 3 assertions **PASS** (`manage photos` hidden for guests/visitors and shown for admin on island and `#/simple`); reported one `403` console message that did not reproduce on `#/simple` alone (noted in parking lot).
  - `scripts/test-prs-bodyweight.mjs`: unit + Firestore rules checks passed; stopped at pre-existing `account-admin: horizontal doc overflow` on `/account/` before reaching `#/simple` (noted in parking lot).
- **`npm run typecheck`, `npm run build`, and `npm run qa -- --views overview,about,simple --no-build --label t119-final`:**
  - `overview`: `194.8 fps`, `p95 6.3 ms` (within `7.5 ms`), `133 / 133` draw calls, `816,060 / 860,000` triangles, `jsGzipKB 562.2` (budget updated `554 → 564`), `0` console problems.
  - Pre-existing `firstLoadTransferMB` (`14.81` during concurrent emulator load; `11.29` clean in `t119-check`) and `readyMs` variance (`1,115 ms` clean in `t119-check`, `4,534 ms` while emulator Java was running) remain unchanged from task 118.
- **Visual inspection:** inspected Direction A & B mockups, all desktop/tablet/phone light & dark variants, no-WebGL dialog, print view, and `qa/t119-final/desktop-day-overview.jpg` + `desktop-day-simple.jpg`. Fixed `.card` style leakage, hidden `#lightbox` tab stop, `portfolio` 2-column link spacing, `.pro-quiet-link` baseline underline positioning, and `390 px` phone nav wrapping (3×2 grid).
- **Lean review:** read own diff once; no separate review agent spawned because typecheck, build, Lighthouse, browser verification, and emulator regression tests covered the change.

**Still open:**
- Add real work experience entries (`professional.experience` in `src/content.ts`), a résumé PDF (`public/resume.pdf` + `resume.href`), and optionally a phone number (`professional.contactPhone`) for `portfolio`'s `"text me"` button.
- Task 120 (subdomain routing for `prodev.`, `portfolio.`, and `pro.`) once Matthew answers its questions and adds the domains (O6).
- Preview review on Vercel (and checking live `prefers-color-scheme`, print-to-PDF, and `"visit the island"` transition on a real phone).
- Pre-existing `firstLoadTransferMB` QA warning, plus pre-existing `/account/` horizontal overflow in `test-prs-bodyweight.mjs` and single `403` during `test-admin-only-links.mjs` (both added to the parking lot).
