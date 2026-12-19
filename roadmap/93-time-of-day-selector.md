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

- [ ] It works by keyboard: Enter opens, the arrows move, Enter picks, Esc closes, and focus comes back to the bubble.
- [ ] A test covers the 3-second fold, an outside click and every choice.
- [ ] Screenshots of it open in each phase's theme, desktop and phone, and a short screencast or frame strip of the animation are in the Log.
- [ ] `npm run typecheck` and `npm run build` pass. No console errors.

## Log
