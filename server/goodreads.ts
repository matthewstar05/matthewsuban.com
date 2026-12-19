/**
 * Reads one book from Goodreads. Goodreads closed its API, so this reads the data its public book page carries for its
 * own scripts (`__NEXT_DATA__`). Every field is optional: if the page changes shape the shelf just shows less.
 */
import { coverUrl, type GoodreadsBook } from '../src/shared/goodreads.ts'

const TIMEOUT_MS = 8000
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; bookshelf/1.0)', 'Accept-Language': 'en' }
const NON_GENRE_SHELVES = new Set(['audiobook', 'audiobooks', 'ebook', 'ebooks', 'kindle', 'owned', 'owned books', 'to read', 'currently reading'])
type Entity = Record<string, unknown>

const entity = (v: unknown): Entity | undefined => v && typeof v === 'object' ? v as Entity : undefined
const number = (v: unknown, max: number) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= max ? v : undefined
const string = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim() : undefined

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
/** Goodreads' description markup as plain paragraphs. The page still escapes it when it's shown. */
export function plainText(html: string): string {
  return html
    .replace(/\s+/g, ' ')
    .replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|([a-z]+));/gi, (all, dec, hex, name) => {
      if (name) return NAMED[name.toLowerCase()] ?? all
      const code = dec ? Number(dec) : parseInt(hex, 16)
      return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    })
    .split('\n').map((line) => line.replace(/\s+/g, ' ').replace(/ ([,;])/g, '$1').trim()).join('\n')
    .replace(/\n{2,}/g, '\n\n').trim().slice(0, 5000)
}

/** The book in a Goodreads page, plus what's needed to look for another edition's cover; `null` when it isn't there. */
export function parseBookPage(html: string, id: string): { book: GoodreadsBook; title?: string; workId?: string } | null {
  const raw = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1]
  if (!raw) return null
  let state: Entity | undefined
  try { state = entity(JSON.parse(raw)?.props?.pageProps?.apolloState) } catch { return null }
  if (!state) return null
  const follow = (v: unknown) => { const ref = entity(v)?.__ref; return typeof ref === 'string' ? entity(state[ref]) : undefined }
  const page = follow(entity(state.ROOT_QUERY)?.[`getBookByLegacyId({"legacyId":"${id}"})`])
    ?? Object.values(state).map(entity).find((e) => e?.__typename === 'Book' && String(e.legacyId) === id && e.title)
  if (!page) return null
  const work = follow(page.work)
  const stats = entity(work?.stats)
  const book: GoodreadsBook = { id }
  const cover = coverUrl(page.imageUrl)
  if (cover) book.cover = cover
  const rating = number(stats?.averageRating, 5)
  if (rating !== undefined) book.rating = rating
  const ratings = number(stats?.ratingsCount, 1e9)
  if (ratings !== undefined) book.ratings = ratings
  const synopsis = plainText(string(page.description) ?? '')
  if (synopsis) book.synopsis = synopsis
  if (Array.isArray(page.bookGenres)) {
    const genres = new Map<string, string>()
    for (const entry of page.bookGenres) {
      const name = string(entity(entity(entry)?.genre)?.name)
      const key = name?.toLowerCase().replace(/-/g, ' ')
      if (!name || !key || NON_GENRE_SHELVES.has(key) || genres.has(key)) continue
      genres.set(key, name)
      if (genres.size === 5) break
    }
    if (genres.size) book.genres = [...genres.values()]
  }
  return { book, title: string(page.title), workId: work?.legacyId ? String(work.legacyId) : undefined }
}

/** The same work's cover from a search: audiobooks and new editions often have none of their own. */
export function coverFromSearch(results: unknown, workId: string): string | undefined {
  if (!Array.isArray(results)) return undefined
  for (const result of results.map(entity)) {
    if (String(result?.workId) !== workId) continue
    // the search gives a thumbnail: without its size suffix it's the full cover
    const cover = coverUrl(string(result?.imageUrl)?.replace(/\._S[XY]\d+_(?=\.\w+$)/, ''))
    if (cover) return cover
  }
  return undefined
}

/** `null` when Goodreads has no such book; throws when it can't be read. */
export async function fetchGoodreadsBook(id: string, get: typeof fetch = fetch): Promise<GoodreadsBook | null> {
  const options = () => ({ headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) })
  const res = await get(`https://www.goodreads.com/book/show/${id}`, options())
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Goodreads answered ${res.status}`)
  const found = parseBookPage(await res.text(), id)
  if (!found) throw new Error('No book data on the Goodreads page')
  if (!found.book.cover && found.title && found.workId) {
    try {
      const search = await get(`https://www.goodreads.com/book/auto_complete?format=json&q=${encodeURIComponent(found.title)}`, options())
      const cover = search.ok ? coverFromSearch(await search.json(), found.workId) : undefined
      if (cover) found.book.cover = cover
    } catch { /* the shelf draws its own cover */ }
  }
  return found.book
}
