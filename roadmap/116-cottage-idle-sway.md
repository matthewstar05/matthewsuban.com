# 116 · The cottage sways gently when you're idle

**Size:** S · **Bake:** – · **Depends on:** 46, 51 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "cottage idle -> living room aesthetic rotation back and forth like a fan (kind of like how island rotates after you stay idle for awhile)"

## Goal

Leave the cottage alone for a while and its view turns slowly back and forth, like an oscillating fan, until you touch anything.

## Where to start

- The island's idle rotation: `src/core/Experience.ts:560-575` (auto-rotate after 9 s idle, never at a section).
- The cottage camera and its orbit limits: `src/cottage/main.ts`, `src/core/stage.ts`.

## Prompt

1. After about 15 s with no input on the whole-cottage view (no close-up, no card open, tab visible), sway the camera slowly side to side: a sine wave of about ±8–12° around its current angle, with a period of about 20–30 s, easing in and staying within the orbit limits.
2. Any input stops it at once, smoothly. It starts again after the next idle stretch. It respects the room the chat and right panel take up.
3. It's off under reduced motion. It works the same on phones.

## Done when

- [x] A test with a fake clock covers: it starts after the idle time; stops on input; never runs in a close-up, with a card open, or under reduced motion.
- [x] A frame strip is in the Log.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

### 2026-12-19 · Codex

The whole-cottage camera starts to sway after 15 seconds without input. It eases into a 24-second cycle, turning up to 10° each way from where the visitor left it. Pointer, wheel, keyboard and touch activity hold the current angle and restart the idle timer.

#### Decisions

- Start a fresh idle stretch after returning to the whole view or visible tab. Keep the camera still in individual rooms, close-ups, open cards, overlays and phone sheets, and when reduced motion is active.
- Shorten both sides of the sway near an orbit limit to keep it centered on the visitor's view. A camera parked at the limit holds its angle.
- Use the cottage's existing render loop and rotate only the camera's azimuth. The look target, zoom and projection still come from the room and its docked panels. Low graphics uses the same camera calculation, with zero added render passes or assets.
- The island's idle check is now in the frame loop near line 620 of `Experience.ts`. The cottage's limits and panel framing are in `src/cottage/main.ts`. The shared stage sets up rendering.

#### Frame strips

Each comparison includes the view before this task, the new resting view and both ends of the sway. The cottage starts in the living room on portrait phones. Tap **cottage** to see the whole view.

| Whole cottage | Day | Night |
|---|---|---|
| Desktop, 1440 × 900 | [Day strip](img/116-desktop-day.jpg) | [Night strip](img/116-desktop-night.jpg) |
| Phone, 390 × 844 | [Day strip](img/116-phone-day.jpg) | [Night strip](img/116-phone-night.jpg) |
| Desktop with both sides open | | [Night strip](img/116-desktop-night-docked.jpg) |

#### Verified

- `npm run typecheck`, `npm run build`, and `node scripts/test-cottage-idle-sway.mjs` passed. The fake clock covers the start, ease-in, both peaks, pointer and keyboard interruption, restart, hidden tabs, a close-up without a card, an open card on the whole view, reduced motion, touch, the phone sheet and the swing near an orbit limit. With only the right panel docked, the projection kept its horizontal offset.
- Existing controls still expose their accessible names and pressed states. Keyboard activation opens the close-up and Secrets card. Escape closes the card, restores menu focus and closes the phone sheet. The sway itself adds no control.
- Inspected the desktop and emulated phone comparisons by day and night, plus both docked columns at night. The narrow portrait view still crops the outer tips of the cottage at the viewport edges. The feature test and frame strips used a guest build with the radio paused and Goodreads requests stubbed. The feature test, capture and site QA recorded zero console problems, including on the simple page.

#### Performance

Uncapped Chrome on Apple M4 Pro at 1440 × 900, high graphics. Compared with the build immediately before task 116, the whole cottage measured 4.4 → 4.5 ms p95, with the same 4.5 ms p95 while swaying. Task 106, the last approved task, recorded 5.6 ms p95 with all four presents visible. The paired task 116 samples both drew 107 calls and 152,643 triangles per frame. The cottage scene chunk grew from 34,797 to 35,273 bytes gzip. The built GLB and WebP assets total 22,066,452 bytes in both builds.

| Island overview | Approved task 106 | Before task 116 | Task 116 standalone QA | Budget |
|---|---:|---:|---:|---:|
| Frame p95 | 9.3 ms | 8.3 ms | 11.8 ms | 7.5 ms |
| Draw calls | 130 | 130 | 130 | 130 |
| Triangles | 754,018 | 754,018 | 754,018 | 860,000 |
| Island JavaScript, gzip | 500.8 KiB | 553.1 KiB | 553.1 KiB | 554 KiB |
| Model and image totals | 5.98 / 21.51 MiB | 5.98 / 21.51 MiB | 5.98 / 21.51 MiB | |
| First-load transfer | 8.38 MiB | 8.39 MiB | 11.27 MiB | 5.8 MiB |
| Ready | 1,020 ms | 1,588 ms | 1,270 ms | 1,900 ms |
| Console problems | 0 | 0 | 0 | 0 |

`npm run qa -- --views overview,simple --no-build --label t116-after` reported the existing frame-time and first-load budget warnings. The island entry and its 66 referenced JS/CSS files matched byte for byte across the two builds. In paired runs overview p95 was 9.4 and 9.2 ms before, and 8.5 and 7.6 ms after. First-load transfer was 5.33 MiB in all four samples with the randomly selected opening track counted separately.

**Still open** Preview review on a physical phone.

Codex read the diff after the checks. Separate review was skipped.
