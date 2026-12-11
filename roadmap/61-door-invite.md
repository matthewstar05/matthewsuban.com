# 61 · About: the cottage door invites you in

**Size:** S · **Bake:** no · **Depends on:** 45 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "Make it so when I'm in the about me menu and the cottage is focused, there is a polished, cute visual
> indicator that shows that you can enter the cottage through the door. My first though is just like a little soft
> blink every few seconds to highlight the door, so show that you can click on it."

## Goal

While the About panel is open and the camera is on the cottage, the front door gives a soft, warm "come in" glow every
few seconds. It's the same warm light as the hover, breathing up and fading, with a tiny sparkle by the handle, so you
can see the door is the way in. It stops the moment you hover the door (the hover takes over) and starts again after.
It's gentle on a phone too, and steady with reduced motion.

## Prompt

1. **The pulse (`src/world/Island.ts`, `src/main.ts`).**
   - Add `island.invite(id | null)`. While `'door'` is set, the door's hotspot materials get a warm glow from the same
     path as the hover lift (`setHover`), on a curve:
     - a 1.4 s ease-in-out breathe up to about 70% of hover strength
     - then rest for 3.2 s
     - a cycle of about 4.6 s
   - The doorway's light spill (task 45's `setDoor(0, spill)`) rises a little with it, at about 0.25 at the peak, as if
     the light inside brightened behind the door. The door itself stays closed.
2. **The sparkle.**
   - At each peak, two or three tiny four-point star glints by the door handle. A small `Points` system in the island
     group, about 6 particles: rise 10 cm, twinkle, fade over 0.9 s.
   - Warm gold by day, softer cream at night, picked up by the bloom.
   - **Off** with reduced motion and on the low tier.
3. **When it runs.**
   - On at the About view (`current` is the about section and the camera has landed). Off during the flight in, in
     other views, while the door is opening (`doorBusy`) and in walk mode.
   - Hovering the door shows the normal hover, with no pulse on top. When the pointer leaves, the pulse picks up
     again after a 1.2 s pause.
   - **Phones:** the same pulse. The "step inside" chip in the About panel (`data-enter-cottage`) gets a matching small
     glow on the same rhythm, tying the two together.
4. **Reduced motion.** No breathing: a steady soft glow at about 35% while At About, no sparkle.

## Polish

- **Night:** the pulse reads clearly against the lantern-lit night without blowing out in the bloom. Cap the door's
  peak at the bloom threshold (0.82 in the island's finishing pass).
- **Accessibility:** the panel's existing "step inside" chip stays the accessible path. The pulse is decoration
  (`aria-hidden`).

## Done when

- [ ] A short GIF at the About view, by day and at night, on a desktop and a phone: the soft pulse every few seconds and
  the handle sparkle. It pauses on hover, and is steady with reduced motion.
- [x] Off in every other view. No frame-time cost to speak of (a uniform and six points). No console errors.
  Typecheck and build.

## Log

### What shipped (2026-12-10 and 11: a draft in the working tree, finished by Codex, checked by Claude)

- **The door says "come in"** (`src/world/Island.ts` `inviteDoor`, driven from `src/main.ts`): while the About panel is
  open and nothing else is going on, the cottage door breathes with its own hover light every 4.6 s (1.4 s up and down,
  at most a third of the hover's strength), 1.2 s after you arrive. Three tiny glints rise by the handle at the top of
  each pulse. Hovering the door hands over to the hover, and the pulse starts again after.
- The "step inside the cottage" chip in the panel glows in step with it (`--door-invite`), so phones, where you tap the
  chip, see the invitation too.
- Reduced motion: a steady glow at 35%, no glints. Low quality tier: no glints (it now follows the tier the island
  actually chose, `exp.q.tier`, not a fresh guess).

### Checked (Claude, Chrome)

- At the About view, at night: the chip's glow rose to 0.68 and fell, every ~4.3 s in a 6 s sample; a 5 s recording of
  the door (`qa/61/door-night.gif`, from `door-night.mp4`) shows the pulse and the handle's glints. The door stays warm
  at its peak (mean colour of the door 180/111/70 dim, 195/129/87 bright).
- With reduced motion: steady at 0.35. In the Projects view: 0.
- **Not recorded:** the day and phone GIFs; Codex's clock-driven checks below cover the timing, the hover pause and the
  low tier.

### Codex's checkpoint

- **2026-12-11, localhost:** The About door and the mobile entry control share a gentle light pulse. The low tier skips the handle sparkle and reduced motion uses a steady glow at 35%.
- Clock-driven browser checks covered the entry delay, pulse peak, sparkle, hover pause, inactive views, and low-quality fallback. The About chip showed the steady glow with reduced motion enabled.
