/** What the cottage's bookshelf shows from a book's Goodreads page (read by /api/goodreads, see server/goodreads.ts). */
export interface GoodreadsBook {
  id: string
  /** the cover, full size; absent when no edition has one */
  cover?: string
  /** the community's average, out of 5 */
  rating?: number
  ratings?: number
  /** plain text, paragraphs separated by a blank line */
  synopsis?: string
  /** Goodreads' ranked genres, when available. */
  genres?: string[]
}

/** The book's number in a goodreads.com link (`/book/show/5907.The_Hobbit` → `5907`). */
export function goodreadsId(link: string | undefined): string | undefined {
  if (!link) return undefined
  try { return /\/book\/show\/(\d{1,12})(?!\d)/.exec(new URL(link).pathname)?.[1] } catch { return undefined }
}

const COVER_HOSTS = ['gr-assets.com', 'media-amazon.com', 'ssl-images-amazon.com']
/** An https image on one of Goodreads' own picture hosts, or nothing. */
export function coverUrl(v: unknown): string | undefined {
  if (typeof v !== 'string' || !v) return undefined
  try {
    const url = new URL(v)
    const ok = url.protocol === 'https:' && COVER_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
    return ok && !/nophoto/i.test(url.pathname) ? url.href : undefined
  } catch { return undefined }
}
