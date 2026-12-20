/**
 * Words for the cottage's room (task 37): what each thing you can click is called and what it says.
 * Entries marked `placeholder` are stand-ins: they show while developing (`npm run dev`), never on the live site.
 */
import { contact, fragranceProfileUrl } from '../content'
import type { BookStatus } from '../shared/cottageConfig'

export type ThingId =
  | 'fire' | 'books' | 'chair' | 'window' | 'records' | 'fragrances' | 'lifting' | 'desk' | 'cat' | 'door' | 'kitchen'

/**
 * Things that are switched off for now (task 55): they stay in the room (the fire still burns, the cat still sleeps)
 * but don't light up, don't open anything, get no "not tried yet" marker and aren't in the keyboard list. A click on
 * one counts as a click on its room. To bring one back, take it out of this list; its words, close-up and card are all
 * still here. (The front door came back after review: it walks you outside again. Task 115 brought the fire, window
 * and cat back too, and Matthew switched them off again: they stay off.)
 */
export const DISABLED_THINGS: readonly ThingId[] = ['fire', 'chair', 'window', 'cat', 'kitchen']
export const seenMarkerDescription = 'not tried yet'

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

/** a book on the shelf; the saved shelf (task 77) adds an id, a rating out of 5 and a Goodreads link */
export interface Book { id?: string; title: string; author: string; status?: BookStatus; rating?: number; goodreadsUrl?: string; genres?: string[]; progress?: string; note?: string; placeholder?: boolean }
export interface Fragrance { name: string; note?: string; source?: string }

export const bookPage = {
  goodreads: 'Goodreads',
  rating: 'Matthew’s rating',
  unrated: 'not rated yet',
  review: 'Matthew’s review',
  synopsis: 'Synopsis',
  genres: 'Genres',
  genresHelp: 'Up to five, separated by commas. Leave blank to use Goodreads.',
}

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

/** The fireside chat (task 60), all lowercase like the rest of the cottage's little labels. */
export const fireside = {
  title: 'fireside chat',
  subtitle: 'pull up a chair and say hello',
  placeholder: 'say something warm…',
  label: 'your message',
  send: 'send',
  join: 'sign in to join the conversation by the fire',
  signIn: 'sign in with google',
  signInFailed: "that didn't work. try signing in again?",
  resting: 'the chat is resting for now. come back soon.',
  empty: "it's quiet by the fire. be the first to say hello ✦",
  gathering: 'gathering older stories…',
  beginning: '✦ the very first words by this fire ✦',
  olderFailed: "couldn't reach the older messages just now.",
  newMessages: 'new messages',
  today: 'today',
  yesterday: 'yesterday',
  justNow: 'just now',
  hide: 'tuck the chat away',
  show: 'open the fireside chat',
  open: 'open the fireside chat',
  close: 'close the chat',
  bell: 'a soft tick when someone writes',
  unread: (count: string) => count === '99+' ? 'more than 99 unread messages' : `${count} unread message${count === '1' ? '' : 's'}`,
  remove: 'remove this message',
  removeFailed: "couldn't remove that message.",
  slowDown: 'give it a moment before the next one.',
  sendFailed: "that didn't send. try again when you're connected.",
  connected: 'connected to the chat',
  reconnecting: 'reconnecting to the chat',
  attach: 'attach a picture',
  removeAttachment: 'remove attached picture',
  dropHere: 'drop your picture to share it',
  preparing: 'preparing picture…',
  sendingPic: 'sending picture…',
  onePicOnly: 'one picture per message — using the first one.',
  gifTooBig: 'gif is over 1 mb — using its first frame.',
  badType: 'only jpg, png, webp or gif pictures are supported.',
  tooLarge: 'pictures must be 5 mb or smaller.',
  badDecode: "couldn't open that image. try another jpg, png, webp or gif.",
  picUnavailable: 'picture unavailable',
  openPic: (name: string) => `open picture from ${name}`,
  sharedPic: (name: string) => `picture shared by ${name}`,
  reportTarget: (name: string) => `fireside chat picture by ${name}`,
  report: 'report',
  reportPictureTitle: 'report this picture',
  reportReasonLabel: 'why are you reporting this?',
  reportPlaceholder: 'a quick note for matthew…',
  reportSubmit: 'send report',
  reportCancel: 'cancel',
  reportSent: 'report sent — thank you.',
  reportFailed: "couldn't send that report right now.",
}

/** The cottage's right column (task 113): to-do list, pomodoro timer, and ambience controls. */
export const rightPanel = {
  title: 'study desk',
  hide: 'tuck the study panel away',
  show: 'open to-do, focus and ambience',
  open: 'open to-do, focus and ambience',
  close: 'close the panel',
  tabs: {
    todo: 'to-do',
    focus: 'focus',
    ambience: 'ambience',
  },
  tabsLabel: 'study panel sections',
  todo: {
    placeholder: 'add a little task…',
    inputLabel: 'new task',
    add: 'add',
    empty: 'nothing on your list yet — write down one little thing ✦',
    guestNote: 'sign in to keep your list on every device',
    signIn: 'sign in with google',
    signInFailed: "that didn't work. try signing in again?",
    syncing: 'syncing your list…',
    offline: 'saved on this device · waiting to sync',
    synced: 'saved to your account',
    merged: (n: number) => `added ${n} task${n === 1 ? '' : 's'} from this device`,
    clearDone: 'clear done',
    remaining: (n: number) => (n === 0 ? 'all caught up' : `${n} left`),
    doneCount: (n: number) => `${n} done`,
    full: 'your list is full (100 items) — remove or clear a few first',
    edit: 'edit task',
    save: 'save',
    cancel: 'cancel',
    remove: 'delete task',
    drag: 'drag to reorder',
    moveUp: 'move up',
    moveDown: 'move down',
    tick: (text: string, done: boolean) => (done ? `mark "${text}" not done` : `mark "${text}" done`),
    moved: (text: string, pos: number, total: number) => `moved "${text}" to ${pos} of ${total}`,
    cleared: (n: number) => `cleared ${n} completed task${n === 1 ? '' : 's'}`,
    limitNote: (len: number, max: number) => `${len}/${max}`,
  },
  focus: {
    phases: {
      focus: 'focus',
      short: 'short break',
      long: 'long break',
    },
    start: 'start',
    pause: 'pause',
    resume: 'resume',
    reset: 'reset',
    skip: 'skip',
    roundsLabel: (round: number, every: number) => `round ${round} of ${every}`,
    today: (n: number) => `${n} session${n === 1 ? '' : 's'} today`,
    pauseRadio: 'pause the radio during breaks',
    lengths: 'timer lengths',
    focusMin: 'focus (min)',
    shortMin: 'short break (min)',
    longMin: 'long break (min)',
    longEvery: 'long break every',
    focusDone: 'focus session finished — time for a break',
    breakDone: 'break is over — ready when you are',
    tabSuffix: 'the cottage',
  },
  ambience: {
    toggles: 'sound switches',
    fireWeather: 'fire & weather sounds',
    chatSound: 'chat notification sound',
    weatherLabel: 'weather outside',
    levelsLabel: 'sound levels',
    mutedHint: 'turn on fire & weather sounds to hear these',
    channels: {
      fire: 'fire',
      rain: 'rain',
      snow: 'snow wind',
      room: 'room tone',
    },
  },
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
  /** the lofi records, in the order the player plays them (generated: src/audio/Lofi.ts PIECES); the radio's fallback */
  recordNames: ['Fireside', 'Window Seat', 'Snow Day'],
  /**
   * The cottage radio (task 59): Lofi Girl's 24/7 streams, played by an unseen YouTube player. Live-stream ids change
   * when a stream restarts, and some streams refuse embedding (the older study and sleep streams, jfKfPfyJRdk and
   * rUxyKA_-grg, now answer error 150): every id here was checked live and playing in an embed on 2026-12-10. A
   * station that refuses is skipped. The Christmas one joins in December.
   */
  radio: {
    artist: 'lofi girl',
    offline: 'cottage records',
    /** the music dock's words in the cottage (shown lowercase) */
    dock: {
      label: 'cottage radio',
      controls: 'radio controls',
      previous: 'previous station',
      play: 'play',
      pause: 'pause',
      next: 'next station',
      volume: 'radio volume',
      empty: 'the radio',
      waiting: 'tap anywhere to start',
      muted: 'sound is off',
      live: 'LIVE',
    },
    stations: [
      { id: 'rFZHOHl-L8A', title: 'lofi hip hop radio', live: true },
      { id: '4t4AQ15yj1M', title: 'christmas lofi radio', december: true, live: true },
      { id: 'E2vONfzoyRI', title: 'jazz lofi radio', live: true },
      { id: 'JD-kMIpDfnY', title: 'sleepy lofi radio', live: true },
      { id: '4xDzrJKXOOY', title: 'synthwave radio', live: true },
    ] as { id: string; title: string; december?: boolean; live: boolean }[],
  },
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

/** Registers the cottage's static copy roots with `copyOverrides` (called lazily from the Words tab too). */
export function registerCottageCopy(
  register: (prefix: string, root: unknown, opts: { group: string; skipKeys?: readonly string[]; onlyKeys?: readonly string[] }) => void,
) {
  register('cottage.menu', menu, { group: 'Cottage' })
  register('cottage.rooms', rooms, { group: 'Cottage' })
  register('cottage.whole', whole, { group: 'Cottage' })
  register('cottage.things', things, { group: 'Cottage' })
  register('cottage.words', room, {
    group: 'Cottage',
    skipKeys: ['books', 'recordNames', 'radio', 'collection', 'fragranticaUrl', 'profileUrl', 'links'],
  })
  register('cottage.fireside', fireside, {
    group: 'Cottage chat',
    onlyKeys: ['title', 'subtitle', 'placeholder', 'empty'],
  })
}
