# 93 · The day/night bubble opens into four times of day

**Size:** S · **Bake:** – · **Depends on:** 8, 9, 66 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "make it so that the day-night toggle bubble in island expands to a 4 time selector (sunrise, daytime, sunset, night, make these slightly colored and in contrast with the UI theme background) for each time of day and then de-expands after a few seconds idle. Add a cool animation for opening/closing this"

## Goal

On the island, the day/night bubble opens into four tinted choices: sunrise, daytime, sunset and night. Pick one and it applies at once. The row folds back into the bubble after a few idle seconds, with a lively open and close animation.

## Where to start

- `index.html:70` (`#toggle-time`) and its handlers in `src/main.ts` (around line 731).
- `src/core/settings.ts:8`: `TimeChoice = 'clock' | 'day' | 'sunrise' | 'sunset' | 'night'`.
- `src/world/DayNight.ts` (the four phases), and the time option in the settings panel `src/ui/settings.ts`.
- The cottage has its own `#time` button (`cottage/index.html:44`). This task is the island's; a matching cottage version goes to the parking lot unless it falls out for free.

## Prompt

1. **Open.** A click or tap on the bubble opens a pill with four chips: sunrise, daytime, sunset and night. Each has a small icon and a soft tint (peach, sky blue, coral-violet, indigo) that stands out against the current theme's background. On phones, open in whichever direction has room.
2. **Choose.** A pick applies straight away, the same way the settings panel's time choice does. The current choice is marked (a radio group, with arrow keys between chips). When the setting is "follow my clock", the phase showing now gets a small "auto" dot. "Follow my clock" itself stays in Settings.
3. **Close.** It folds back after about 3 s with no hover or focus inside, on Esc, on a click outside, or after a pick. Focus returns to the bubble.
4. **Animation.** The chips fan out of the bubble one after another while the pill's background morphs from the circle (transforms only, about 250 ms), and they fold back in on close. Under reduced motion it's a quick fade.
5. **Labels.** Every chip has a label ("sunrise", "daytime"…), and the bubble says what's showing now.

## Done when

- [x] It works by keyboard: Enter opens, the arrows move, Enter picks, Esc closes, and focus comes back to the bubble.
- [x] A test covers the 3-second fold, an outside click and every choice.
- [x] Screenshots of it open in each phase's theme, desktop and phone, and a short screencast or frame strip of the animation are in the Log.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Antigravity

- **What changed:**
  - Replaced the island's binary day/night toggle with an expanding four-phase selector (`src/ui/timePicker.ts`, `src/ui/timePicker.css`, copy in `src/content.ts`, wired in `index.html`, `src/styles.css`, `src/main.ts`).
  - Clicking, tapping, or pressing Enter on `#toggle-time` opens a frosted capsule pill with four tinted radio chips: **sunrise** (peach), **daytime** (sky blue), **sunset** (coral-violet gradient), and **night** (indigo), styled for both the light cream glass theme and `body.night` dark blue glass (`>= 4.5:1` ink contrast checked programmatically in every theme).
  - Each chip and the closed `#toggle-time` bubble show a dedicated phase icon (rising sun, sun, setting sun, moon with star). The bubble's `aria-label` and `title` report the phase showing now (plus `(following clock)` in clock mode), and when `settings.time === 'clock'`, the active chip displays a small mint/emerald "auto" dot.
  - Picking a chip saves and applies the phase immediately through the same path as Settings (`saveSettings({ time: phase })`, `applyTime()`), keeps open `#settings-form` radios in sync both ways, folds back, and returns focus to `#toggle-time`. Updated the helper sentence under Time of day in `src/ui/settings.ts`.
  - Direction picks the first unobstructed fit around the bubble (`right`, `left`, `down`, `up`). On desktop and landscape phones it morphs horizontally rightward over the bubble; on portrait phones (`390×844`, `320×568`) it detaches cleanly beneath the top bar centered under `#toggle-time` so the name, bubble, account, and menu buttons all stay clear, with `>= 44 px` tap targets on coarse pointers.
  - Animations use `transform` and `opacity` only: the capsule scales out from the bubble while the chips telescope out one after another (`260 ms` morph, `32 ms` stagger) and fold back in reverse on close. Under `body.reduce-motion`, movement and stagger are disabled in favor of a quick `140 ms` opacity fade.
  - The pill folds back after `3 s` with no mouse hover or focus inside the pill (touch taps never stick hover), on `Escape`, on an outside click (returning focus to `#toggle-time` for non-interactive canvas clicks without stealing focus from buttons like `#menu-btn`), or after a pick. Opening the picker closes `#menu`, and opening `#menu` or entering the cottage closes the picker.
- **Decisions:**
  - Arrow keys (`ArrowRight`/`ArrowDown`, `ArrowLeft`/`ArrowUp`, `Home`, `End`) move focus across the radio group without applying the phase yet, and `Enter`/`Space` picks, matching the task's "the arrows move, Enter picks" contract.
  - Clicking outside on the non-focusable 3D canvas defers refocusing `#toggle-time` by one macrotask (`setTimeout(..., 0)`) so Chromium's `mousedown` blur doesn't drop focus back to `body`.
  - Kept the auto dot strictly keyed to `settings.time === 'clock'`, disappearing as soon as the visitor picks a specific phase.
  - Left the cottage's `#time` button out of scope and noted it in the parking lot in `ROADMAP.md`.
- **Where the prompt differed from the code:** `#toggle-time` handlers sat around `src/main.ts:744` (moved slightly since `b3e690f`), and styles live in `src/styles.css`.
- **How I checked it:**
  - `npm run typecheck` and `npm run build` passed (`0` errors).
  - `node scripts/test-time-picker.mjs --url http://127.0.0.1:4193 --shots qa/t93-shots` passed with `0` console problems: Tab + `:focus-visible`, Enter open, Arrow/Home/End wrapping without picking, Escape close + refocus, Enter pick + `localStorage` persistence + `aria-label` update, Tab-out 3 s fold, mouse-hover pause + pointer-leave 3 s fold, canvas outside click refocus, `#menu-btn` outside click without focus theft, mutual exclusion with `#menu`, all 4 phases on desktop/phone/landscape, two-way `#settings-form` sync, auto dot at clock hours `7`, `12`, `17`, `22`, `390×844` and `320×568` layout with no overlap and `>= 44 px` touch targets, `844×390` landscape, reduced motion opacity-only transition, live day-to-night chrome switch, and WCAG contrast (`>= 4.5:1`) for all chips across all themes.
  - `npm run qa -- --views overview --no-build --label t93-after`: `overview 209.5 fps · p95 6 ms · render 4.1 ms · 126 calls · 753,798 tris`, `jsGzipKB 426.1 KB` (up `+2.5 KB` gzip from task 92's `423.6 KB`, limit `535 KB`), `cssGzipKB 29.7 KB`, `readyMs 1813 ms` (limit `1900 ms`), `consoleProblems 0`. Pre-existing `firstLoadTransferMB` warning measured `8.67 MB` vs `5.8 MB` (opening MP3 finishing inside the intro window, same as tasks 87–91).
  - Extra review subagent skipped because the Playwright test suite, QA checks, screenshots, and direct diff inspection all passed cleanly.
- **Screenshots:**
  - ![Desktop open in all four phase themes](img/93-desktop-phases.jpg)
  - ![Portrait phone open in all four phase themes](img/93-phone-phases.jpg)
  - ![Landscape phone open in daytime and night](img/93-landscape.jpg)
  - ![Open and close animation frame strip](img/93-animation-strip.jpg)
  - ![Closed bubble before and after](img/93-before-after.jpg)
- **Still open:** Preview review. The matching four-time selector for the cottage's `#time` button is noted in the parking lot.

### 2026-12-19 · Claude (follow-up, `e973e68`)

- **Changed.** A fifth chip, "system", follows your own clock; the phase it shows now keeps the small dot.
- **Checked.** `npx tsc --noEmit`, `npm run build`, and `scripts/test-time-picker.mjs` against the built preview, all passing with no console problems; screenshots on desktop and phone, day and night.
