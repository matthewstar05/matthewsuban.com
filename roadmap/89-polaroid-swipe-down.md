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

- [ ] A Playwright touch test (CDP `Input.dispatchTouchEvent`) covers both viewers: a long swipe closes, a short one springs back, a horizontal swipe still navigates, and a vertical drag when zoomed pans.
- [ ] `npm run typecheck` and `npm run build` pass. Phone screenshots mid-swipe are in the Log. No console errors.

## Log
