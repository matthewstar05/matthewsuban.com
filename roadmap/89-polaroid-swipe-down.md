# 89 · Polaroids: swipe down to put them away on phones

**Size:** S · **Bake:** – · **Depends on:** 15, 68 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Allow me to swipe down polaroids on mobile for the photography and gym section to make them disappear"

## Goal

On a phone, an open polaroid (a photograph, or a lifting-log photo) can be flicked downward to close it, the way photo apps do.

## Where to start

- `src/ui/viewer.ts`: the photography viewer from task 15, which already handles left and right swipes, pinch, pan and double-tap.
- The lifting log's polaroid viewer from task 68 (`src/cottage/liftingCard.ts` and the viewer it opens; check whether it reuses `viewer.ts`).

## Prompt

1. On touch, a downward drag on a polaroid that isn't zoomed follows the finger: it moves down and turns slightly, and the backdrop fades as it goes.
2. On release, it closes if it went far enough (more than about 25% of its height) or fast enough (more than about 0.5 px/ms): it flicks off the screen and the viewer closes exactly as × or Back would, URL included. Otherwise it springs back.
3. No conflicts with other gestures. The axis locks after about 10 px, so left and right swipes still change photos. Pinch still zooms. When zoomed in, a vertical drag pans the photo.
4. Under reduced motion it closes without the flick animation.
5. Both viewers get it: photography and the lifting log. Desktop is unchanged.

## Done when

- [x] A Playwright touch test (CDP `Input.dispatchTouchEvent`) covers both viewers: a long swipe closes, a short one springs back, a horizontal swipe still navigates, and a vertical drag when zoomed pans.
- [x] `npm run typecheck` and `npm run build` pass. Phone screenshots mid-swipe are in the Log. No console errors.

## Log

### 2026-12-19 · Codex

- **Changed.** Drag a fitted polaroid down to move and tilt the paper while the backdrop fades. A long drag or a quick flick sends the card off the bottom. A short drag springs back. Photography returns to its gallery URL, and the lifting photo returns to the open journal.
- **Decisions.** The two features already use the same viewer, including the lifting journal on the simple page. Touch chooses an axis after 10 px. A drag closes past one quarter of the card height or above 0.5 px/ms at release, with at least 20 px of travel for a flick. A second finger cancels the swipe and starts a pinch. The low graphics tier shortens the flick and spring by 25%. Reduced motion keeps the direct drag, drops the tilt, and skips the flick and spring.
- **Screenshots.** I compared the viewer before and after at 1440 × 900 and 390 × 844, by day and at night. The phone sheets also show a drag in progress. The lifting log has sample workout photos for the test.

  | View | Desktop | Phone |
  | --- | --- | --- |
  | Photography | [Before and after](img/89-photography-desktop.jpg) | [Before, after and mid-swipe](img/89-photography-phone.jpg) |
  | Cottage lifting log | [Before and after](img/89-lifting-desktop.jpg) | [Before, after and mid-swipe](img/89-lifting-phone.jpg) |
  | Simple-page lifting log | [Before and after](img/89-simple-desktop.jpg) | [Before, after and mid-swipe](img/89-simple-phone.jpg) |

- **Site performance.** I compared the new build with the pre-task checkout and the approved `b3e690f` build measured for task 88. The island's JavaScript adds about 0.8 KB gzip, mostly in the viewer, which still loads on demand. A separate intro trace found no viewer request and about 5.28 MB of non-music transfer on both builds. The first-load figure varies with the island music that finishes during the intro window. That existing budget warning is recorded in the parking lot.

  | Metric | Approved | Before task 89 | Task 89 | Budget |
  | --- | ---: | ---: | ---: | ---: |
  | Worst frame p95 | 6.0 ms | 5.9 ms | 5.9 ms | 7.5 ms |
  | Draw calls | 126 | 126 | 126 | 130 |
  | Triangles | 753,798 | 753,798 | 753,798 | 860,000 |
  | Site JavaScript, gzip | 418.2 KB | 424.6 KB | 425.4 KB | 535 KB |
  | Models | 5.98 MB | 5.98 MB | 5.98 MB | |
  | Images | 21.51 MB | 21.51 MB | 21.51 MB | |
  | First-load transfer | 12.61 MB | 8.49 MB | 8.67 MB | 5.8 MB |
  | Ready | 990 ms | 1,376 ms | 993 ms | 1,900 ms |
  | Console problems | 0 | 0 | 0 | 0 |

- **Verified.** `npm run typecheck`, `npm run build`, and `scripts/test-polaroid-swipe.mjs` passed. Chrome's touch input covered the distance and speed thresholds, short drag, canceled touch, horizontal navigation, pinch and zoomed pan. Reduced motion skipped the flick. The dialog had an accessible name, Tab stayed inside with visible focus, and Escape closed it. Lifting-log focus returned to its photo and Photography returned to the gallery URL. The viewer and site QA checks logged zero site console problems.
- **Still open.** Preview review. The existing first-load transfer warning remains.
- **Review.** I read the task diff after the covering checks and skipped a separate review.
