import { coverUrl, type GoodreadsBook } from '../shared/goodreads'

const DAY_MS = 24 * 60 * 60 * 1000
const STORE = 'cottage-goodreads-v1:'
const BATCH_SIZE = 2
// Both views use one image. Size it for the 104 px book page (the shelf card uses 50 px).
const COVER_WIDTH = Math.ceil(104 * Math.min(window.devicePixelRatio || 1, 2))
const details = new Map<string, GoodreadsBook | null>()
const covers = new Map<string, Promise<void>>()
const decoded = new Map<string, HTMLImageElement>()

type Job = { id: string; priority: boolean; done: () => void; promise: Promise<void> }
const jobs = new Map<string, Job>()
const queued: Job[] = []
let active = 0

export function bookDetails(id: string): GoodreadsBook | null | undefined {
  if (!details.has(id)) {
    try {
      const stored = JSON.parse(localStorage.getItem(STORE + id) ?? 'null')
      if (stored?.book?.id === id && stored.expires > Date.now()) details.set(id, stored.book)
      else if (stored) localStorage.removeItem(STORE + id)
    } catch { /* storage off or unreadable */ }
  }
  return details.get(id)
}

export function bookCover(id: string): string | undefined {
  const url = coverUrl(bookDetails(id)?.cover)
  return url ? decoded.get(url)?.src : undefined
}

export function retryMissingBooks() {
  for (const [id, book] of details) if (!book) details.delete(id)
}

function warmCover(url: string): Promise<void> {
  const pending = covers.get(url)
  if (pending) return pending
  const work = (async () => {
    const sized = new URL(url)
    sized.pathname = sized.pathname.replace(/(?:\._[^./]+_)?(\.(?:jpe?g|png|webp))$/i, `._SX${COVER_WIDTH}_$1`)
    const image = new Image()
    image.referrerPolicy = 'no-referrer'
    image.decoding = 'async'
    const timeout = window.setTimeout(() => image.removeAttribute('src'), 8000)
    try {
      image.src = sized.href
      await image.decode()
      decoded.set(url, image)
    } catch { /* the cloth cover stays visible */ } finally { window.clearTimeout(timeout) }
  })()
  covers.set(url, work)
  return work
}

async function readBook(id: string) {
  let book = bookDetails(id)
  if (book === undefined) {
    book = null
    try {
      const res = await fetch(`/api/goodreads?id=${id}`, { signal: AbortSignal.timeout(20000) })
      if (res.ok) {
        const found = await res.json() as GoodreadsBook
        if (found?.id === id) {
          book = found
          try { localStorage.setItem(STORE + id, JSON.stringify({ book, expires: Date.now() + DAY_MS })) } catch { /* this visit only */ }
        }
      }
    } catch { /* the shelf shows what it has */ }
    details.set(id, book)
  }
  const url = coverUrl(book?.cover)
  if (url) await warmCover(url)
}

function run(job: Job) {
  active += 1
  void readBook(job.id).finally(() => {
    active -= 1
    jobs.delete(job.id)
    job.done()
    drain()
  })
}

function drain() {
  while (queued.length && active < BATCH_SIZE + Number(queued[0].priority)) run(queued.shift()!)
}

/** One shared queue, with an extra slot for a book someone opens while both workers are busy. */
export function loadBook(id: string, priority = false): Promise<void> {
  const pending = jobs.get(id)
  if (pending) {
    const at = priority ? queued.indexOf(pending) : -1
    if (at !== -1) {
      queued.splice(at, 1)
      pending.priority = true
      queued.unshift(pending)
      drain()
    }
    return pending.promise
  }
  const book = bookDetails(id)
  const url = coverUrl(book?.cover)
  if (book !== undefined && !url) return Promise.resolve()
  const warming = url ? covers.get(url) : undefined
  if (warming) return warming
  let done!: () => void
  const promise = new Promise<void>((resolve) => { done = resolve })
  const job = { id, priority, done, promise }
  jobs.set(id, job)
  if (priority) queued.unshift(job)
  else queued.push(job)
  drain()
  return promise
}
