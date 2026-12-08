# 26 · Cottage easter eggs: fragrance cabinet and weightlifting setup

**Size:** L · **Bake:** yes (cottage) · **Depends on:** 37, 40 · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** “collections and easter eggs for the following: fragrances (fragrantica account link), gym/lifting log (hevy account link)”

## Goal
Visitors can open the fragrance cabinet inside the cottage closet, inspect individual bottles, and visit the weightlifting setup elsewhere in the room to see Matthew’s personal records and recent Hevy workouts.

## Prompt
1. **Fragrance cabinet.** Put a hinged cabinet inside the cottage closet. Check in renders that the doors have room to open. Give each fragrance in Matthew’s collection a distinct 3D bottle model based on its actual shape, colours and label. Visitors can open the cabinet, select a bottle and rotate it in a close-up view with its name and any supplied details.
   - Use the public **Perfumes I Have** shelf on [Matthew’s Fragrantica profile](https://www.fragrantica.com/@starlyfe) as the first source for a one-time collection import. Record the brand, fragrance, source link and any explicit concentration or bottle variant. Leave unclear variants for confirmation. Limit the import to the owned shelf.
   - The signed-out check returned an access challenge. If the collection cannot be read through ordinary site access, use Matthew’s copied shelf list or screenshots as the source.
2. **Weightlifting setup.** Set a compact bench, barbell and plates elsewhere in the cottage where they leave the walkways clear. Interacting with the setup opens a panel with PRs by lift and recent workouts. Show the PR weight and unit, plus the rep count and date when available. Use public Hevy records or PRs Matthew confirms.
3. **Recent Hevy posts.** Use [Matthew’s public Hevy profile](https://hevy.com/user/matthesu) and verify which workout fields and media it exposes to signed-out visitors. Load the latest public workouts newest first, with dates, workout descriptions, photos and links to the original posts where available. Fetch them on demand so they add no wait to the cottage load. Keep the profile link available in loading, empty and unavailable states, and give visitors a way to retry a failed request.
   - The profile and a linked workout opened signed out during planning. Check photo and PR coverage on the public pages before choosing how to display them.
4. **Discovery and access.** Save discoveries in the planned `localStorage` counter, with room for future game entries from tasks 41 and 42. Expose the collection and lifting records through the simple HTML view as well. Support touch, labeled keyboard controls, visible focus, Escape to close detail views, and reduced motion.

## Done when
- [ ] The closet cabinet opens and every supplied fragrance has a distinct 3D model that visitors can inspect.
- [ ] The lifting setup opens a panel with verified PRs and the latest public Hevy posts. Descriptions, dates, photos and source links match what the profile makes available.
- [ ] Loading, empty and unavailable states leave the cottage usable. The workout panel can recover after a failed fetch.
- [ ] Discoveries persist. Both interactables work with touch, keyboard and reduced motion, and their content is reachable through the simple view.

## Collection reference
Start with the Fragrantica profile linked from the roadmap. A copied list or screenshots can help if the shelf is inaccessible. Confirm exact bottle variants where the shelf leaves them unclear. Bottle reference photos and separately listed PRs are optional. The cabinet layout and lifting setup can proceed while the inventory is pending.

## Log
*(filled in while working)*
