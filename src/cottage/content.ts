/**
 * Words for the cottage's room (task 37): what each thing you can click is called and what it says.
 * Entries marked `placeholder` are stand-ins: they show while developing (`npm run dev`), never on the live site.
 */
import { contact } from '../content'

export type ThingId =
  | 'fire' | 'books' | 'chair' | 'window' | 'records' | 'fragrances' | 'lifting' | 'laptop' | 'cat' | 'door'

export interface Book { title: string; author: string; note?: string; placeholder?: boolean }
export interface Bottle { name: string; color: string; shelf: string; note: string; placeholder?: boolean }

/** The hover label, and the card's title when the thing opens one. */
export const things: Record<ThingId, { label: string; title: string }> = {
  fire: { label: 'poke the fire', title: 'The hearth' },
  books: { label: 'the bookshelf', title: 'On the shelf' },
  chair: { label: 'sit by the fire', title: 'The reading chair' },
  window: { label: 'look outside', title: 'Out the window' },
  records: { label: 'the record player', title: 'The record player' },
  fragrances: { label: 'a little fragrance collection', title: 'The fragrance cabinet' },
  lifting: { label: 'the lifting log', title: 'The lifting corner' },
  laptop: { label: 'the laptop', title: "Matthew's laptop" },
  cat: { label: 'pet the cat', title: 'The cat' },
  door: { label: 'back outside', title: 'The door' },
}

export const room = {
  fire: 'Pine logs and an old poker. Every poke sends up a shower of sparks.',
  chair: 'The best seat in the house: close enough to the fire to feel it, far enough to keep your socks.',
  shelfEmpty: "The shelf's still being sorted. Matthew's favourites go here soon.",
  // TODO(Matthew): your favourite books (title, author, a line about each). Drop `placeholder` from the real ones.
  books: [
    { title: 'A Wizard of Earthsea', author: 'Ursula K. Le Guin', note: 'islands, names and a long sea voyage', placeholder: true },
    { title: "Howl's Moving Castle", author: 'Diana Wynne Jones', note: 'a house that walks', placeholder: true },
    { title: 'The Hobbit', author: 'J. R. R. Tolkien', note: 'second breakfast', placeholder: true },
    { title: 'The Little Prince', author: 'Antoine de Saint-Exupéry', note: 'a very small planet', placeholder: true },
  ] as Book[],
  records: 'A little turntable and a crate of records. Drop the needle for something soft to listen to.',
  /** the lofi records, in the order the player plays them (generated: src/audio/Lofi.ts PIECES) */
  recordNames: ['Fireside', 'Window Seat', 'Snow Day'],
  fragrances: {
    note: 'A glazed apothecary cabinet by the round window for small bottles saved across the seasons.',
    // TODO(Matthew): add your Fragrantica profile URL and favorite bottles (`fragranticaUrl` + replace placeholders below).
    fragranticaUrl: '',
    pendingNotice: "Personal Fragrantica link & exact bottle list haven't been added yet.",
    bottles: [
      { name: 'Bergamot & Cedar Glass', color: '#6fa9a6', shelf: 'Top shelf', note: 'clean citrus studio decanter', placeholder: true },
      { name: 'Warm Amber Apothecary', color: '#e8ae68', shelf: 'Top shelf', note: 'late-autumn resin placeholder', placeholder: true },
      { name: 'Cobalt Rain Flacon', color: '#829ad6', shelf: 'Middle shelf', note: 'cool coast air placeholder', placeholder: true },
      { name: 'Sage & Cream Atomizer', color: '#9db896', shelf: 'Lower shelf', note: 'everyday linen placeholder', placeholder: true },
    ] as Bottle[],
  },
  lifting: {
    note: 'A compact bench, barbell and kettlebell tucked right by the door.',
    profileUrl: 'https://hevy.com/user/matthesu',
  },
  laptop: {
    lines: ['hi! you found my laptop.', 'a guestbook chat is moving onto this screen soon.', 'until then, say hello here:'],
    links: contact.links.filter((l) => l.href),
  },
  window: {
    day: 'A clear sky over the island. The clouds drift past the gable window all afternoon.',
    night: 'Stars over the island, and the string lights doubled in the glass.',
    rain: 'Rain on the roof and running down the glass. A good day to stay in by the fire.',
    snow: 'Snow drifting past the window, and the wind gone quiet with it. Nobody is going anywhere.',
  },
  weather: { clear: 'Clear', rain: 'Rain', snow: 'Snow' },
}
