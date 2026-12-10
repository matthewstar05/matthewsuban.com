/**
 * Words for the cottage's room (task 37): what each thing you can click is called and what it says.
 * Entries marked `placeholder` are stand-ins: they show while developing (`npm run dev`), never on the live site.
 */
import { contact, fragranceProfileUrl } from '../content'

export type ThingId =
  | 'fire' | 'books' | 'chair' | 'window' | 'records' | 'fragrances' | 'lifting' | 'desk' | 'cat' | 'door' | 'kitchen'

/**
 * Things that are switched off for now (task 55): they stay in the room (the fire still burns, the cat still sleeps)
 * but don't light up, don't open anything and aren't in the keyboard list. A click on one counts as a click on its room.
 * To bring one back, take it out of this list; its words, close-up and card are all still here. (The front door came
 * back after review: it walks you outside again.)
 */
export const DISABLED_THINGS: readonly ThingId[] = ['fire', 'chair', 'window', 'cat', 'kitchen']

/**
 * The cottage's three rooms, left to right as the house is seen (task 46): an L with the studio down its left arm, the
 * living room in the corner and the apothecary down its right arm, open to each other between timber posts.
 */
/** The cottage's ☰ menu (task 52). */
export const menu = {
  backToIsland: 'back to the island',
  secrets: 'secrets found',
}

export const ROOM_IDS = ['studio', 'living', 'apothecary'] as const
export type RoomId = typeof ROOM_IDS[number]

/** Each room's name on the room buttons, and the hover label on a doorway or wall that leads into it. */
export const rooms: Record<RoomId, { name: string; enter: string }> = {
  studio: { name: 'studio', enter: 'into the studio' },
  living: { name: 'living room', enter: 'into the living room' },
  apothecary: { name: 'apothecary', enter: 'into the apothecary' },
}

/** The whole house, as the room buttons and Escape's announcement call it (task 53). */
export const whole = { name: 'whole cottage', closeHint: 'esc' }

export interface Book { title: string; author: string; note?: string; placeholder?: boolean }
export interface Fragrance { name: string; note?: string; source?: string }

/** The hover label, and the card's title when the thing opens one. */
export const things: Record<ThingId, { label: string; title: string }> = {
  fire: { label: 'poke the fire', title: 'The fireplace' },
  books: { label: 'the bookshelf', title: 'On the shelf' },
  chair: { label: 'sit by the fire', title: 'The reading chair' },
  window: { label: 'look outside', title: 'Out the window' },
  records: { label: 'the gramophone', title: 'The gramophone' },
  fragrances: { label: 'a little fragrance collection', title: 'The fragrance cabinet' },
  lifting: { label: 'the lifting log', title: 'The lifting corner' },
  desk: { label: 'the study desk', title: 'The study desk' },
  cat: { label: 'pet the cat', title: 'The cat' },
  door: { label: 'back outside', title: 'The door' },
  kitchen: { label: 'put the kettle on', title: 'The kitchen' },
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
  records: 'A wind-up gramophone on a teal cabinet, with a crate of records beside it. Drop the needle for something soft.',
  /** the lofi records, in the order the player plays them (generated: src/audio/Lofi.ts PIECES) */
  recordNames: ['Fireside', 'Window Seat', 'Snow Day'],
  fragrances: {
    note: 'A glazed cabinet in the apothecary, lit along every shelf, for small bottles saved across the seasons.',
    fragranticaUrl: fragranceProfileUrl,
    guide: 'Select a bottle in the cabinet or choose one below.',
    pendingNotice: 'The cabinet holds sample shapes while the owned collection is being catalogued.',
    // Add verified collection entries by their exported bottleSlot once the matching models are in the cabinet.
    collection: {} as Partial<Record<string, Fragrance>>,
  },
  lifting: {
    // the card opens straight onto the training journal (task 54); its words live in src/content.ts (liftingJournal)
    profileUrl: 'https://hevy.com/user/matthesu',
  },
  kitchen: {
    note: 'A cream cookstove, a deep sink under the window, and open shelves of plates, jars and mugs. Something is always brewing.',
    kettle: 'Put the kettle on',
    boiling: 'The kettle sings',
  },
  desk: {
    // a placeholder (task 55): what the desk does next is still to be decided
    note: 'A desk under the window: the laptop, a lamp, a globe and a pinboard full of notes. Something new is moving onto this desk soon.',
    linksLead: 'Until then, say hello here:',
    links: contact.links.filter((l) => l.href),
  },
  window: {
    day: 'A clear sky over the island. The clouds drift past the window all afternoon.',
    night: 'Stars over the island, and the string lights doubled in the glass.',
    rain: 'Rain on the roof and running down the glass. A good day to stay in by the fire.',
    snow: 'Snow drifting past the window, and the wind gone quiet with it. Nobody is going anywhere.',
  },
  weather: { clear: 'Clear', rain: 'Rain', snow: 'Snow' },
}
