# 95 · Personal records as multiples of bodyweight

**Size:** S · **Bake:** – · **Depends on:** 47, 77 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add bw mult on PRs (eg. bench is like 1.65x bodyweight or something around that) (allow me to edit bw as admin where I self report prs)"

## Goal

Each big-three record shows its multiple of your bodyweight (such as "1.65× bw"). You set your bodyweight as the admin, in the same place you report your PRs.

## Where to start

- `src/shared/hevyPrs.ts` reads the self-reported PRs from `sites/{ns}/config/hevyPrs` over REST.
- `src/shared/hevyData.ts` (`BIG_THREE_LIFTS`, `cleanSelfReportedPrs`).
- Find the admin form where PRs are reported (probably `src/account/main.ts`, or the lifting card's admin editor), and the "Personal records" tab in `src/cottage/liftingCard.ts`.
- Rules: `config/{docId}` is public read and admin write, so nothing needs deploying.

## Prompt

1. Add `bodyweight` (lb) and `bodyweightDate` to the same doc and to the admin form, with validation (80–400 lb) and cleaning in `cleanSelfReportedPrs`.
2. In the Personal records tab, show each lift's multiple next to it ("1.65× bw", two decimals), plus the total, with "bw 165 lb · as of <date>". With no bodyweight set, the multiples are hidden.

## Needs from you

- Enter your bodyweight once on the site after this ships. Until then the multiples stay hidden.

## Done when

- [x] An emulator test: the admin saves a bodyweight and the multiples appear; a non-admin's write is refused; a signed-out visitor sees them.
- [x] `npm run typecheck` and `npm run build` pass. Screenshots are in the Log. No console errors.

## Log

### 2026-12-19 · Antigravity

- **What changed and why:**
  - Extended `SelfReportedPrs` in `src/shared/hevyData.ts` with optional `bodyweight` (lb) and `bodyweightDate` (`YYYY-MM-DD`) on the existing `sites/{ns}/config/hevyPrs` document (no Firestore rules change needed: `config/{docId}` is already public read, admin write). Added `BODYWEIGHT_MIN_LB` (`80`), `BODYWEIGHT_MAX_LB` (`400`), `cleanIsoDate()`, `todayIsoDate()`, `formatBodyweightDate()` (local calendar formatting without timezone drift), and `formatBodyweightMultiple()` (two decimals, e.g. `1.65× bw`). Updated `cleanSelfReportedPrs()` to validate and round `bodyweight` (80–400 lb, 1 decimal) and drop invalid or orphaned `bodyweightDate` values while staying backward-compatible with docs that have no bodyweight.
  - Updated `src/shared/hevyPrs.ts` so `fetchSelfReportedPrs()` reads `bodyweight` and `bodyweightDate` (`stringValue`) over REST, `renderSelfReportedPrRows()` includes the **Bodyweight** row (`lb`, `date`, and `Clear` button), and `parseSelfReportedPrForm()` validates `80–400 lb` and real calendar dates (auto-stamping today when saving a bodyweight with no date, or keeping the existing date when bodyweight is unchanged).
  - Wired the new bodyweight inputs and `Clear` button into both admin forms: `/account/` (`account/index.html`, `src/account/main.ts`, `src/account/account.css`) and the inline editor inside the cottage/simple lifting card (`src/cottage/liftingCard.ts`, `src/cottage/liftingCard.css`). Gave the bodyweight row a responsive `.is-bw` grid so date inputs stay readable on phones without horizontal overflow.
  - Updated the **Personal records** tab (`src/cottage/liftingCard.ts`, `src/cottage/liftingCard.css`) to show each logged big-three lift's bodyweight multiple (`1.65× bw`) beside its weight (wrapping neatly under it on phones), plus a summary bar below with the combined `Total` (labeled `Total (N of 3)` if fewer than three lifts have records), its total multiple, and `bw 165 lb · as of <date>`. When no bodyweight is set, multiples and the summary bar are completely hidden. Added matching dark moonlit-blue styling under `body.night .simple` for `.lift-big3` and `.lift-big3-summary` so the new multiples stay crisp on `#/simple` at night.
- **Decisions:**
  - Computed multiples directly from the displayed PR weight (`lbs / bodyweight`, two decimals) rather than an estimated 1RM formula, matching Matthew's example and keeping the math transparent.
  - Left `bodyweightDate` blank in the form when no bodyweight is saved so saving PRs without entering a bodyweight never triggers a date-without-bodyweight validation error; entering a bodyweight with a blank date defaults to today's local `YYYY-MM-DD`.
  - Hid the whole summary bar (including `Total`) when no bodyweight is set so the Personal records tab stays unchanged until Matthew enters his bodyweight.
  - Kept the pre-existing `--picked` gap on `#/simple` active tab pills out of scope (already tracked from task 94).
- **How I checked it:**
  - `npm run typecheck` and `npm run build` passed (`dist/index.html` does not preload `liftingCard`, `hevyPrs`, or Firebase).
  - `firebase emulators:exec --config firebase/firebase.json --project demo-prs-bw --only auth,firestore "node scripts/test-prs-bodyweight.mjs"`: passed unit checks (`cleanSelfReportedPrs`, `cleanIsoDate`, leap year vs `2026-02-31`, `80`/`400` bounds, `79.9`/`400.1` rejection, `formatBodyweightMultiple`), Firestore rules (anonymous and non-admin writes refused with `403`), hidden state before bodyweight is set, `/account/` non-admin hiding + admin validation/save/reload (desktop & 390px phone), signed-out visitor display (`1.65× bw`, `1.91× bw`, `2.45× bw`, `Total 992 lb 6.01× bw`, `bw 165 lb · as of Dec 19, 2026`) on desktop (`1440×900`) and phone (`390×844`, `360×640`) day & night and `#/simple` day & night, and cottage inline admin update/clear (auto-stamping today on blank date and hiding multiples when cleared). Zero unexpected console errors (pre-seed `config/hevyPrs` 404 before doc creation explicitly scoped and verified).
  - Existing emulator tests `scripts/test-hevy-archive.mjs` (`demo-msweb-29031`) and `scripts/test-account-profile.mjs` (`demo-island-profile`) both passed cleanly. Removed the untracked `account-profile.png` emitted by `test-account-profile.mjs`.
  - `npm run qa -- --label task95 --no-build --views overview`: `overview 210.3 fps · p95 5.9 ms · render 4.2 ms · 126 calls · 753,798 tris · jsGzipKB 430.5 KB` (`+0.9 KB` vs task 94's `429.6 KB`, max `535 KB`) · `readyMs 986 ms` · `consoleProblems 0`. Pre-existing `firstLoadTransferMB` warning measured `11.21 MB` vs `5.8 MB` (opening MP3 inside the intro window, same as tasks 87–94).
  - Extra review subagent skipped because unit, emulator, browser, QA, and direct diff inspection all passed cleanly.
- **Screenshots:**
  - ![Desktop day Personal records with bodyweight multiples](img/95-desktop-day.jpg)
  - ![Desktop night Personal records with bodyweight multiples](img/95-desktop-night.jpg)
  - ![Phone day Personal records with bodyweight multiples](img/95-phone-day.jpg)
  - ![Phone night Personal records with bodyweight multiples](img/95-phone-night.jpg)
  - ![Desktop day with no bodyweight set (multiples hidden)](img/95-hidden-no-bw.jpg)
  - ![Account page admin PR and bodyweight form](img/95-account-admin.jpg)
  - ![Account page phone admin form](img/95-account-admin-phone.jpg)
  - ![Cottage inline admin PR and bodyweight editor](img/95-cottage-admin-form.jpg)
  - ![Simple page night Personal records](img/95-simple-night.jpg)
- **Still open:** Enter your bodyweight once on `/account/` (or inside the lifting card's `Self-report SBD PRs` editor) after this ships; until then the multiples stay hidden. Preview review by Matthew.
