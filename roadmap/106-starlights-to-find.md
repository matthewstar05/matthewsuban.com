# 106 · Starlights to find: stars on the island, starbits in the sky, presents under the tree

**Size:** L · **Bake:** – · **Depends on:** 56, 98, 104, 105 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "starlights on the island that you can click to obtain (3d objects that disappear and give starlights on click (Make sure you cant abuse this by leaving and re-entering the cottage), and that they are on a timer or reset at midnight or something), in the sky daily (click to claim, think mario starbits)), and presents at the christmas tree are also interactable for currency."

## Goal

Things to find, each worth a few starlights:
- little glowing **stars** hidden around the island, a fresh set each day;
- a daily cluster of **starbits** drifting through the sky;
- **presents** under the cottage's Christmas tree.

Each can be collected once per period. Reloading, leaving and re-entering the cottage, or a second tab can't collect it again.

## Prompt

1. **Island stars.**
   - About five small glowing 3D stars at hand-picked spots around the island, with positions kept as data. Each local day uses a different subset, resetting at midnight.
   - They bob and twinkle gently as a `System`. On low quality they become a static sprite.
   - The cursor changes over them. A click (or, in walk mode, touching one) makes it pop with a sparkle burst and fly into the counter, and it's gone until tomorrow.
   - Claim keys `star:<slot>:<date>`, checked by the server (task 98).
   - Not clickable during the intro or camera flights, and they never block a building's hotspot.
2. **Sky starbits.** Once a day, a little cluster of starbits drifts across the island's sky, by day and by night. A click bursts them into the counter with a chime and scatter, Mario Galaxy style. If missed, it comes back later that day, up to three times, until claimed. Under reduced motion it stays put and shows no burst.
3. **Presents.**
   - Three to five wrapped presents under the cottage's Christmas tree (task 56): code-built meshes lit to match the room.
   - A click pops the lid and ribbon, sends up a little confetti, and gives starlights or pearls, once a day each (or one present a day; choose and record).
   - The tree shows all year today. Decide whether presents appear only in December and early January, and record it.
4. **Saves.** Everything goes through the save's claims. Guests keep theirs locally.

## Done when

- [x] `scripts/test-collectibles.mjs` (emulators, fake clock) covers: each collectible claimed once; still claimed after a reload, after leaving and re-entering the cottage, and from a second tab; refreshed after midnight; a time-zone change not repeating a claim.
- [x] Screenshots and a frame strip of each (desktop and phone, day and night). Frame time is recorded with the stars on screen.
- [x] `npm run typecheck` and `npm run build` pass. No console errors.

## Log

**2026-12-19 · Codex, continuing Antigravity's implementation**

The handoff worktree had the three collectible systems, reward toasts and a draft save test. I kept those changes. The claim checks needed to handle a timezone change even if only one collectible had been taken, and to refresh at midnight without imposing a second cooldown.

### Decisions

- A save keeps the time zone of its first collectible claim. It resets at midnight in that zone, including when the visitor travels or opens a tab in another time zone. The server uses its own clock for signed-in claims. The guest save uses the same rules with the device clock.
- Five of ten hand-placed island spots are selected each day. Each star is worth 2 starlights. The sky cluster is worth 5, first appears after arrival, and makes up to three passes with a 90-second wait between missed passes. The path uses open sky in the current camera view so the tree and the buildings do not hide the target.
- All four presents stay under the tree year-round. Each opens once per day. The daily mix is two 3-starlight gifts, one 35-pearl gift and one 55-pearl gift, with the boxes assigned by date. The original baked gifts and skirt remain room decoration.
- The overview stars and starbits use instanced geometry and batched effects. Low quality uses sprites and skips particle bursts. Reduced motion parks the sky cluster and opens a gift directly to its resting pose. Keyboard and screen-reader visitors get native buttons and a spoken reward.

### Verified

- `npm run typecheck` and `npm run build` passed. The island's static entry still has zero Firebase SDK chunks.
- `scripts/test-collectibles.mjs` passed on the Auth and Firestore emulators. It covers each reward, the five eligible star slots, duplicate refusals, reloads, two tabs, cottage re-entry, zone changes after a partial collection, midnight rollover, and three missed sky passes. The server checks also cover guest import and backup restoration. The final restore and time-zone assertions passed in a separate `--server-only` run. `test-save.mjs` and `test-starlights.mjs` passed on the emulators.
- Tested pointer and touch collection on desktop and phone by day and night, plus collecting a star by touching it in walk mode. Confirmed the reward toast clears the sign-in prompt on phones. Checked Tab order, labelled buttons, visible keyboard focus, Enter and Space, reward announcements, focus after claiming, and Escape returning to the whole cottage. Confirmed the reduced-motion cluster remains parked and skips its burst. The simple route and the local captures had zero app console errors. Cottage captures used the radio paused. The live YouTube embed can log a pre-existing Picture-in-Picture policy warning.
- Inspected the frame strips for all three collectibles. The first frame in each row is the same view before task 106.

| Desktop | Phone |
|---|---|
| [Day frame strips](img/106-desktop-day-strips.jpg) | [Day frame strips](img/106-phone-day-strips.jpg) |
| [Night frame strips](img/106-desktop-night-strips.jpg) | [Night frame strips](img/106-phone-night-strips.jpg) |

#### Performance

Chrome on Apple M4 Pro, high graphics at 1440 × 900.

| Overview | Approved baseline `b3e690f` | Task 106 | Budget |
|---|---:|---:|---:|
| Frame p95 | 14.2 ms | 9.3 ms | 7.5 ms |
| Draw calls | 126 | 130 | 130 |
| Triangles | 753,798 | 754,018 | 860,000 |
| Island JavaScript, gzip | 416.9 KB | 500.8 KB | 535 KB |
| First-load transfer | 11.21 MB | 8.38 MB | 5.8 MB |
| Ready | 994 ms | 1,020 ms | 1,900 ms |
| Console problems | 0 | 0 | 0 |

- The paired overview sample was 9.3 ms p95 immediately before task 106 and 9.1 ms with all five stars and the cluster visible. Earlier task 105 QA measured 6.0 ms. Both same-run baselines exceeded the 7.5 ms target. The opening-audio transfer warning also carries over. The budgets are unchanged.
- Task 106 adds 12.2 KB gzip to the task 105 JavaScript graph. Model and image totals stayed at 5.98 MB and 21.51 MB. The paired cottage view went from 77 to 97 draw calls and from 5.2 to 5.6 ms p95 with the four gifts visible.
- Read the task diff after checks. No separate review agent.

**Still open:** Review the branch preview and real Google sign-in after Vercel finishes.

### Follow-up · 2026-12-20 · Claude

- Signed out, the stars, starbits and presents are scenery: they can be seen but not hovered, clicked, tapped, walked into or reached with Tab. They come to life as soon as you sign in. The four presents now pay 3 starlights each instead of a mix of starlights and pearls, because pearls belong to the pond. Details and checks are in [task 104's follow-up](104-currency-counter.md#follow-up--2026-12-20--claude).
