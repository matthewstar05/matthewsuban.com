/**
 * The cottage's editable shelves (task 77): the bookshelf and the fragrance cabinet's personal layer live in two
 * public config docs, `sites/{ns}/config/books` and `sites/{ns}/config/fragrances`. Firestore rules let anyone read
 * them and only the admin write them (`match /config/{docId}`).
 *
 * Reads go over Firestore's REST endpoint with `cache: 'no-store'`, so a visitor's page loads no Firestore SDK at all.
 * Saves import the SDK on demand. Everything read from the server is cleaned before it is used, so a malformed doc
 * can't put an unsafe link or an absurd number on the page.
 */

// ------------------------------------------------------------------ the shapes
export const BOOK_STATUSES = ['reading', 'planned', 'read'] as const
export type BookStatus = typeof BOOK_STATUSES[number]

export interface BookEntry {
  id: string
  title: string
  author: string
  status: BookStatus
  /** out of 5, in halves (as Goodreads rates) */
  rating?: number
  /** an https link on goodreads.com */
  goodreadsUrl?: string
  /** Matthew's tags, when overriding the Goodreads genres */
  genres?: string[]
  /** how far along Matthew is, in free words ("Chapter 7"); shown while it's on the reading shelf */
  progress?: string
  /** Matthew's review */
  note?: string
}

export interface PriceOverride {
  amount?: number
  currency?: string
  size?: string
  sourceUrl?: string
  checked?: string
}

/** Matthew's layer over a bottle's sourced details: only what he set; everything else comes from the JSON. */
export interface FragranceOverride {
  /** out of 10, in halves */
  rating?: number
  rank?: number
  /** his review paragraph */
  notes?: string
  msrp?: PriceOverride
  /** hide the sourced price entirely */
  clearPrice?: boolean
  concentration?: string
  year?: number
}

export type FragranceOverrides = Record<string, FragranceOverride>

export const BOOK_LIMIT = 80
export const BOOK_GENRE_LIMIT = 5
export const BOOK_GENRE_LENGTH = 40
const TEXT = { title: 200, author: 160, progress: 60, review: 2000, size: 40, concentration: 60, url: 500 }

// ------------------------------------------------------------------ cleaning
const text = (v: unknown, max: number) => typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, max) : undefined
const paragraph = (v: unknown, max: number) => typeof v === 'string' && v.trim() ? v.trim().replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').slice(0, max) : undefined
const halves = (v: unknown, max: number) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 2) / 2 : undefined
}
const whole = (v: unknown, min: number, max: number) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : undefined
}

/** Normalizes saved status values, including books saved before shelf tabs existed. */
export function bookStatus(value: unknown): BookStatus {
  return BOOK_STATUSES.includes(value as BookStatus) ? value as BookStatus : 'read'
}

/** An https URL, or nothing. */
export function httpsUrl(v: unknown): string | undefined {
  const raw = text(v, TEXT.url)
  if (!raw) return undefined
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined
  } catch { return undefined }
}

/** An https link on goodreads.com (or a subdomain), or nothing. */
export function goodreadsUrl(v: unknown): string | undefined {
  const url = httpsUrl(v)
  if (!url) return undefined
  const host = new URL(url).hostname
  return host === 'goodreads.com' || host.endsWith('.goodreads.com') ? url : undefined
}

const newId = () => Math.random().toString(36).slice(2, 10)

export function cleanBook(raw: unknown): BookEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const b = raw as Record<string, unknown>
  const title = text(b.title, TEXT.title), author = text(b.author, TEXT.author)
  if (!title || !author) return null
  const id = typeof b.id === 'string' && /^[a-z0-9_-]{1,40}$/i.test(b.id) ? b.id : newId()
  const book: BookEntry = { id, title, author, status: bookStatus(b.status) }
  const rating = halves(b.rating, 5)
  if (rating !== undefined) book.rating = rating
  const link = goodreadsUrl(b.goodreadsUrl)
  if (link) book.goodreadsUrl = link
  if (Array.isArray(b.genres)) {
    const genres = new Map<string, string>()
    for (const value of b.genres) {
      const genre = text(value, BOOK_GENRE_LENGTH)
      if (!genre || genres.has(genre.toLowerCase())) continue
      genres.set(genre.toLowerCase(), genre)
      if (genres.size === BOOK_GENRE_LIMIT) break
    }
    if (genres.size) book.genres = [...genres.values()]
  }
  const progress = text(b.progress, TEXT.progress)
  if (progress) book.progress = progress
  const note = paragraph(b.note, TEXT.review)
  if (note) book.note = note
  return book
}

/** The doc's `items`, cleaned; `null` when the doc has no list at all. Duplicate ids are re-issued. */
export function cleanBooks(raw: unknown): BookEntry[] | null {
  const items = (raw as { items?: unknown } | null)?.items
  if (!Array.isArray(items)) return null
  const seen = new Set<string>()
  const out: BookEntry[] = []
  for (const item of items.slice(0, BOOK_LIMIT)) {
    const book = cleanBook(item)
    if (!book) continue
    if (seen.has(book.id)) book.id = newId()
    seen.add(book.id)
    out.push(book)
  }
  return out
}

function cleanPrice(raw: unknown): PriceOverride | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const p = raw as Record<string, unknown>
  const price: PriceOverride = {}
  const amount = typeof p.amount === 'string' && p.amount.trim() !== '' ? Number(p.amount) : p.amount
  if (typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 && amount <= 100000) price.amount = Math.round(amount * 100) / 100
  if (typeof p.currency === 'string' && /^[A-Z]{3}$/.test(p.currency.trim().toUpperCase())) price.currency = p.currency.trim().toUpperCase()
  const size = text(p.size, TEXT.size)
  if (size) price.size = size
  const source = httpsUrl(p.sourceUrl)
  if (source) price.sourceUrl = source
  if (typeof p.checked === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.checked.trim())) price.checked = p.checked.trim()
  return Object.keys(price).length ? price : undefined
}

/** One bottle's override, cleaned; `null` when nothing is left. */
export function cleanFragranceOverride(raw: unknown): FragranceOverride | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const out: FragranceOverride = {}
  const rating = halves(o.rating, 10)
  if (rating !== undefined) out.rating = rating
  const rank = whole(o.rank, 1, 999)
  if (rank !== undefined) out.rank = rank
  const notes = paragraph(o.notes, TEXT.review)
  if (notes) out.notes = notes
  if (o.clearPrice === true) out.clearPrice = true
  else {
    const msrp = cleanPrice(o.msrp)
    if (msrp) out.msrp = msrp
  }
  const concentration = text(o.concentration, TEXT.concentration)
  if (concentration) out.concentration = concentration
  const year = whole(o.year, 1700, 2100)
  if (year !== undefined) out.year = year
  return Object.keys(out).length ? out : null
}

export function cleanFragranceOverrides(raw: unknown): FragranceOverrides {
  const bottles = (raw as { bottles?: unknown } | null)?.bottles
  const out: FragranceOverrides = {}
  if (!bottles || typeof bottles !== 'object') return out
  for (const [id, value] of Object.entries(bottles as Record<string, unknown>)) {
    if (!/^\d{1,9}$/.test(id)) continue
    const clean = cleanFragranceOverride(value)
    if (clean) out[id] = clean
  }
  return out
}

// ------------------------------------------------------------------ editing forms
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
/** What's typed in a form, so a re-render (an error, a save in progress) can put it back. */
export function readDraft(form: HTMLFormElement | null): Map<string, string | boolean> | null {
  if (!form) return null
  const draft = new Map<string, string | boolean>()
  for (const el of Array.from(form.elements) as Field[]) {
    if (!el.name) continue
    draft.set(el.name, el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value)
  }
  return draft
}
export function restoreDraft(form: HTMLFormElement | null, draft: Map<string, string | boolean> | null) {
  if (!form || !draft) return
  for (const el of Array.from(form.elements) as Field[]) {
    const value = draft.get(el.name)
    if (value === undefined) continue
    if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = value === true
    else el.value = String(value)
  }
}

// ------------------------------------------------------------------ reading over REST
type RestValue = {
  stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean; nullValue?: null
  timestampValue?: string; mapValue?: { fields?: Record<string, RestValue> }; arrayValue?: { values?: RestValue[] }
}

function decode(v: RestValue | undefined): unknown {
  if (!v) return undefined
  if (v.stringValue !== undefined) return v.stringValue
  if (v.integerValue !== undefined) return Number(v.integerValue)
  if (v.doubleValue !== undefined) return v.doubleValue
  if (v.booleanValue !== undefined) return v.booleanValue
  if (v.timestampValue !== undefined) return v.timestampValue
  if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, f]) => [k, decode(f)]))
  if (v.arrayValue) return (v.arrayValue.values ?? []).map(decode)
  return null
}

function namespace(): string {
  const ns = import.meta.env.VITE_FIRESTORE_NAMESPACE?.trim()
  return ns === '' ? '' : ns ?? 'main'
}

function emulator(): string | null {
  const override = (globalThis as { __FIREBASE_EMULATOR_HOST__?: string }).__FIREBASE_EMULATOR_HOST__
  if (override) return override
  const flag = import.meta.env.VITE_USE_FIREBASE_EMULATOR
  return flag === '1' || flag === 'true' ? '127.0.0.1' : null
}

/**
 * Both shelves' fields, keyed by doc id (`books`, `fragrances`); a doc that doesn't exist yet is simply absent. `null`
 * when Firestore isn't configured or can't be reached (callers fall back to the built-in content).
 *
 * One GET lists the config collection, masked to the two fields the shelves use: it answers 200 whether or not the
 * docs exist yet (a missing doc read directly is a 404, which browsers log as an error for every visitor).
 */
let listing: Promise<Map<string, Record<string, unknown>> | null> | null = null
function readShelves(force = false): Promise<Map<string, Record<string, unknown>> | null> {
  if (listing && !force) return listing
  listing = (async () => {
    const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim()
    if (!projectId) return null
    const ns = namespace()
    const path = ns ? `sites/${encodeURIComponent(ns)}/config` : 'config'
    const host = emulator()
    const base = host ? `http://${host}:8080/v1` : 'https://firestore.googleapis.com/v1'
    try {
      const res = await fetch(`${base}/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}?pageSize=50&mask.fieldPaths=items&mask.fieldPaths=bottles`, { cache: 'no-store' })
      if (!res.ok) return null
      const body = await res.json() as { documents?: { name: string; fields?: Record<string, RestValue> }[] }
      const out = new Map<string, Record<string, unknown>>()
      for (const doc of body.documents ?? []) {
        out.set(doc.name.split('/').pop()!, decode({ mapValue: { fields: doc.fields ?? {} } }) as Record<string, unknown>)
      }
      return out
    } catch {
      return null
    }
  })()
  const mine = listing
  // a failed read isn't kept, so the next caller tries again
  void mine.then((result) => { if (!result && listing === mine) listing = null })
  return mine
}

/** The saved bookshelf; `null` when there is none yet (or it can't be read), so the built-in shelf shows. */
export async function fetchBooks(): Promise<BookEntry[] | null> {
  const docs = await readShelves()
  return docs ? cleanBooks(docs.get('books') ?? {}) : null
}

/** The saved fragrance layer; `null` when it can't be read. `force` reads it afresh (before a save). */
export async function fetchFragranceOverrides(force = false): Promise<FragranceOverrides | null> {
  const docs = await readShelves(force)
  return docs ? cleanFragranceOverrides(docs.get('fragrances') ?? {}) : null
}

// ------------------------------------------------------------------ who may edit
/**
 * Whether anyone has signed in on this site in this browser, without loading Firebase: its auth keeps the session in
 * an IndexedDB database of a known name. A visitor who never signed in loads no auth SDK on account of the editors.
 */
async function mightBeSignedIn(): Promise<boolean> {
  try {
    if (!indexedDB.databases) return true
    return (await indexedDB.databases()).some((d) => d.name === 'firebaseLocalStorageDb')
  } catch { return true }
}

/**
 * Calls `fn(true)` while the admin is signed in (the `admin` custom claim), `fn(false)` otherwise. `eager` loads auth
 * straight away (the cottage, whose menu already loads it); otherwise only when a session might exist.
 */
export function watchCottageAdmin(fn: (admin: boolean) => void, eager = false): () => void {
  let stop: (() => void) | null = null
  let cancelled = false
  let last: boolean | null = null
  void (eager ? Promise.resolve(true) : mightBeSignedIn()).then(async (maybe) => {
    if (!maybe || cancelled) return
    const { subscribeAuth } = await import('./auth')
    if (cancelled) return
    stop = subscribeAuth((s) => {
      const admin = !s.loading && s.isAdmin
      if (admin !== last) { last = admin; fn(admin) }
    })
  }).catch(() => { /* editing is optional: the shelves still read */ })
  return () => { cancelled = true; stop?.() }
}

// ------------------------------------------------------------------ saving (admin only, by the rules)
async function configRef(docId: 'books' | 'fragrances') {
  const [{ doc, setDoc, serverTimestamp }, { getFirebaseDb }, { getCollections }] = await Promise.all([
    import('firebase/firestore'),
    import('./firebase'),
    import('./collections'),
  ])
  return { ref: doc(getCollections(getFirebaseDb()).config, docId), setDoc, serverTimestamp }
}

const friendly = (err: unknown) => {
  const code = (err as { code?: string })?.code ?? ''
  if (code.includes('permission-denied')) return new Error('Only the admin account can save this.')
  if (code.includes('unavailable')) return new Error("Couldn't reach the database. Try again in a moment.")
  return err instanceof Error ? err : new Error('Could not save.')
}

/** Saves the whole shelf, in order. Returns what was stored. */
export async function saveBooks(items: BookEntry[]): Promise<BookEntry[]> {
  const clean = cleanBooks({ items }) ?? []
  try {
    const { ref, setDoc, serverTimestamp } = await configRef('books')
    await setDoc(ref, { items: clean, updatedAt: serverTimestamp() })
  } catch (err) { throw friendly(err) }
  void readShelves().then((docs) => docs?.set('books', { items: clean }))
  return clean
}

/**
 * Sets (or with `null`, removes) one bottle's override. It re-reads the saved layer first, so an edit made elsewhere
 * since this page loaded isn't overwritten; if that read fails it doesn't save at all.
 */
export async function saveFragranceOverride(id: number, override: FragranceOverride | null): Promise<FragranceOverrides> {
  const current = await fetchFragranceOverrides(true)
  if (!current) throw new Error("Couldn't read the saved collection, so nothing was changed. Try again in a moment.")
  const next = { ...current }
  const clean = override && cleanFragranceOverride(override)
  if (clean) next[String(id)] = clean
  else delete next[String(id)]
  try {
    const { ref, setDoc, serverTimestamp } = await configRef('fragrances')
    await setDoc(ref, { bottles: next, updatedAt: serverTimestamp() })
  } catch (err) { throw friendly(err) }
  void readShelves().then((docs) => docs?.set('fragrances', { bottles: next }))
  return next
}
