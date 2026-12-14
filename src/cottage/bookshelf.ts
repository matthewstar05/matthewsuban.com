/**
 * The cottage's reading shelves. Anyone can browse, and the admin can add, move, edit,
 * reorder or remove books from the published shelf. Picking a book opens its page: beside the card where there's
 * room, over it on a phone (with a way back to the shelf), so the card itself never changes size.
 */
import { BOOK_LIMIT, BOOK_STATUSES, bookStatus, cleanBook, fetchBooks, goodreadsUrl, readDraft, restoreDraft, saveBooks, watchCottageAdmin, type BookEntry, type BookStatus } from '../shared/cottageConfig'
import { coverUrl, goodreadsId, type GoodreadsBook } from '../shared/goodreads'
import type { Book } from './content'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const shelves = {
  reading: { label: 'Reading', empty: 'Nothing on the reading shelf yet.' },
  planned: { label: 'Planned', empty: 'No books lined up yet.' },
  read: { label: 'Read', empty: 'No finished books on this shelf yet.' },
} satisfies Record<BookStatus, { label: string; empty: string }>
const standing: Record<BookStatus, string> = { reading: 'Currently reading', planned: 'Planned', read: 'Finished' }
/** below this the book's page covers the card instead of sitting beside it (bookshelf styles in cottage.css) */
const narrow = matchMedia('(max-width: 820px)')
const tab = (shelf: BookStatus) => `#book-tab-${shelf}`

/** the last shelf read this visit, so reopening the card paints it at once */
let cached: BookEntry[] | null = null

/** Goodreads' side of each book, by its number there; `null` once it couldn't be read (the next visit tries again) */
const details = new Map<string, GoodreadsBook | null>()
const asking = new Map<string, Promise<void>>()
function askGoodreads(id: string): Promise<void> {
  const pending = asking.get(id) ?? (async () => {
    let found: GoodreadsBook | null = null
    try {
      const res = await fetch(`/api/goodreads?id=${id}`)
      if (res.ok) found = await res.json() as GoodreadsBook
    } catch { /* the shelf shows what it has */ }
    details.set(id, found)
    asking.delete(id)
  })()
  asking.set(id, pending)
  return pending
}

/** five stars filled to the rating; the number beside them says it in words */
const stars = (r: number) => `<i class="stars" aria-hidden="true" style="--fill:${Math.round(r * 20)}%"></i>`
const ratingText = (r: number) => `${Number.isInteger(r) ? r : r.toFixed(1)} / 5`
/** a cloth cover in one of a few colours, for a book without a picture */
const cloth = (title: string) => [...title].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 5

export interface Bookshelf {
  destroy: () => void
  /** closes the open book's page; false when none is open */
  closeBook: () => boolean
}

/** `card` holds the shelf (`root`) and its open book; `onLayout` is told when a book's page opens or closes. */
export function mountBookshelf(card: HTMLElement, root: HTMLElement, defaults: Book[], emptyText: string, onLayout: () => void): Bookshelf {
  const lifetime = new AbortController()
  let live: BookEntry[] | null = cached
  let admin = false
  let editing = false
  let loaded = false
  let selected: BookStatus | null = null
  /** the book being edited: an index, 'new', or none */
  let form: number | 'new' | null = null
  let saving = false
  /** the book whose Delete was pressed, waiting for a yes */
  let confirming: number | null = null
  let status = ''
  let formError = ''
  /** which form is on screen, so a re-render of the same one keeps what was typed */
  let drawnForm: number | 'new' | null = null
  /** the shelf on screen, so a re-render of the same one keeps its scroll */
  let drawnShelf: BookStatus | null = null
  /** the open book's key, and its page */
  let open: string | null = null
  let synopsisOpen = false
  const page = document.createElement('section')
  page.className = 'book-page'
  page.id = 'book-page'
  page.tabIndex = -1
  page.hidden = true
  page.setAttribute('aria-labelledby', 'book-page-title')
  card.append(page)

  const keyOf = (b: Book) => b.id ?? b.title
  const goodreadsOf = (b: Book) => { const id = goodreadsId(goodreadsUrl(b.goodreadsUrl)); return id ? details.get(id) : undefined }
  const cover = (b: Book) => {
    const src = coverUrl(goodreadsOf(b)?.cover)
    return `<span class="book-cover cloth-${cloth(b.title)}" data-cover="${esc(keyOf(b))}" aria-hidden="true"><b>${esc(b.title)}</b>${
      src ? `<img src="${esc(src)}" alt="" decoding="async" referrerpolicy="no-referrer">` : ''}</span>`
  }
  const opener = (key: string | null) => [...root.querySelectorAll<HTMLElement>('[data-book-open]')].find((el) => el.dataset.bookOpen === key)

  const builtIn = (): Book[] => defaults.filter((b) => import.meta.env.DEV || !b.placeholder)
  // while editing, only the saved shelf (the placeholders are never saved)
  const shown = (): Book[] => live ?? (editing ? [] : builtIn())
  const activeShelf = (books: readonly Book[] = shown()): BookStatus => selected
    ?? BOOK_STATUSES.find((shelf) => books.some((book) => bookStatus(book.status) === shelf)) ?? 'reading'
  const indicesOn = (books: readonly Book[], shelf: BookStatus) =>
    books.flatMap((book, i) => bookStatus(book.status) === shelf ? [i] : [])

  function bookItem(b: Book, i: number, position: number, count: number) {
    const key = keyOf(b)
    const where = bookStatus(b.status) === 'reading' ? b.progress : undefined
    const busy = saving || form !== null
    const tools = editing ? `<span class="book-tools" role="group" aria-label="${esc(b.title)}">
      <button type="button" data-shelf="up" data-i="${i}" aria-label="Move ${esc(b.title)} up"${position === 0 || busy ? ' disabled' : ''}>↑</button>
      <button type="button" data-shelf="down" data-i="${i}" aria-label="Move ${esc(b.title)} down"${position === count - 1 || busy ? ' disabled' : ''}>↓</button>
      ${confirming === i
        ? `<span class="book-confirm">Remove it?</span>
           <button type="button" data-shelf="remove" data-i="${i}" class="danger"${saving ? ' disabled' : ''}>Yes, remove</button>
           <button type="button" data-shelf="keep" data-i="${i}">Keep</button>`
        : `<button type="button" data-shelf="edit" data-i="${i}"${busy ? ' disabled' : ''}>Edit</button>
           <button type="button" data-shelf="delete" data-i="${i}" class="danger"${busy ? ' disabled' : ''}>Delete</button>`}
    </span>` : ''
    return `<li class="${[b.placeholder ? 'placeholder' : '', open === key ? 'is-open' : ''].join(' ').trim()}">
      ${cover(b)}
      <div class="book-words">
        <button type="button" class="book-open" data-book-open="${esc(key)}" aria-expanded="${open === key}" aria-controls="book-page">${esc(b.title)}</button>
        <span>${esc(b.author)}</span>
        ${where ? `<span class="book-progress">${esc(where)}</span>` : ''}
        ${b.rating !== undefined ? `<span class="book-rating" role="img" aria-label="Matthew rated it ${b.rating} out of 5"><i aria-hidden="true">★</i> ${ratingText(b.rating)}</span>` : ''}
      </div>
      ${tools}
    </li>`
  }

  // ------------------------------------------------------------------ the open book's page
  const openBook = () => (open === null ? undefined : shown().find((b) => keyOf(b) === open))

  function drawPage() {
    const b = openBook()
    if (!b) return
    const link = goodreadsUrl(b.goodreadsUrl)
    const id = goodreadsId(link)
    const found = goodreadsOf(b)
    const waiting = !!id && found === undefined
    const status = bookStatus(b.status)
    const where = status === 'reading' ? b.progress : undefined
    const scrolled = page.querySelector('.book-page-scroll')?.scrollTop ?? 0
    const focused = page.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.page : undefined
    page.dataset.shelf = status
    page.innerHTML = `<button type="button" class="book-page-close" data-page="close" aria-label="Back to the shelf"><svg class="to-shelf" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5"/></svg><span aria-hidden="true">the shelf</span><svg class="cross" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>
      <div class="book-page-scroll" data-page="scroll" tabindex="0" role="group" aria-labelledby="book-page-title">
        <header>${cover(b)}
          <div><h3 id="book-page-title">${esc(b.title)}</h3><p>${esc(b.author)}</p>
          <p class="book-standing">${standing[status]}${where ? `<span>${esc(where)}</span>` : ''}</p></div>
        </header>
        ${id || b.rating !== undefined ? `<dl class="book-scores">
          ${id ? `<div><dt>Goodreads</dt><dd>${found?.rating ? `${stars(found.rating)} <strong>${found.rating.toFixed(2).replace(/0$/, '')}</strong>${found.ratings ? `<small>${found.ratings.toLocaleString('en-US')} ratings</small>` : ''}`
            : `<small>${waiting ? 'Looking it up…' : 'No rating to show'}</small>`}</dd></div>` : ''}
          ${b.rating !== undefined ? `<div><dt>Matthew’s rating</dt><dd>${stars(b.rating)} <strong>${ratingText(b.rating)}</strong></dd></div>` : ''}
        </dl>` : ''}
        <h4>Synopsis</h4>
        ${found?.synopsis ? `<div class="book-synopsis${synopsisOpen ? ' open' : ''}" id="book-synopsis">${found.synopsis.split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join('')}</div>
          <button type="button" class="book-more" data-page="more" aria-expanded="${synopsisOpen}" aria-controls="book-synopsis">${synopsisOpen ? 'Show less' : 'Read more'}</button>`
          : `<p class="muted">${waiting ? 'Fetching it from Goodreads…' : id ? 'No synopsis to show right now.' : 'This one isn’t linked to Goodreads yet.'}</p>`}
        ${b.note ? `<h4>Matthew’s review</h4><div class="book-paper"><p>${esc(b.note)}</p></div>` : ''}
        ${link ? `<a class="book-link" data-page="link" href="${esc(link)}" target="_blank" rel="noopener">See it on Goodreads <span aria-hidden="true">↗</span></a>` : ''}
      </div>`
    page.querySelector('.book-page-scroll')!.scrollTop = scrolled
    // a synopsis that already fits has nothing more to read
    const synopsis = page.querySelector<HTMLElement>('.book-synopsis:not(.open)')
    if (synopsis && synopsis.scrollHeight <= synopsis.clientHeight + 2) page.querySelector<HTMLElement>('.book-more')!.hidden = true
    if (focused) page.querySelector<HTMLElement>(`[data-page="${focused}"]`)?.focus({ preventScroll: true })
  }

  /** where the page covers the card, nothing under it can be reached */
  function coverCard() {
    const under = open !== null && narrow.matches
    for (const el of Array.from(card.children) as HTMLElement[]) if (el !== page) el.inert = under
  }

  function markOpen() {
    for (const el of root.querySelectorAll<HTMLElement>('[data-book-open]')) {
      const on = el.dataset.bookOpen === open
      el.setAttribute('aria-expanded', String(on))
      el.closest('li')!.classList.toggle('is-open', on)
    }
  }

  function showBook(key: string) {
    const opening = open === null
    open = key
    synopsisOpen = false
    page.innerHTML = ''
    page.hidden = false
    card.classList.add('has-page')
    drawPage()
    markOpen()
    coverCard()
    page.focus({ preventScroll: true })
    if (opening) onLayout()
  }

  function closeBook(refocus = true): boolean {
    if (open === null) return false
    const was = open
    open = null
    page.hidden = true
    page.innerHTML = ''
    card.classList.remove('has-page')
    coverCard()
    markOpen()
    if (refocus) (opener(was) ?? root.querySelector<HTMLElement>('[aria-selected="true"]'))?.focus({ preventScroll: true })
    onLayout()
    return true
  }

  /** Looks up the shelf on screen, and the open book, filling covers in as they arrive. */
  function lookUp(books: readonly Book[]) {
    for (const b of books) {
      const id = goodreadsId(goodreadsUrl(b.goodreadsUrl))
      if (!id || details.has(id)) continue
      void askGoodreads(id).then(() => {
        if (lifetime.signal.aborted) return
        const key = keyOf(b)
        for (const el of root.querySelectorAll<HTMLElement>('[data-cover]')) if (el.dataset.cover === key) el.outerHTML = cover(b)
        if (open === key) drawPage()
      })
    }
  }

  function editor(shelf: BookStatus) {
    const b: Partial<BookEntry> = typeof form === 'number' ? live![form] : {}
    return `<form class="book-form" data-book-form novalidate>
      <h3>${form === 'new' ? 'Add a book' : `Edit “${esc(b.title ?? '')}”`}</h3>
      <label>Title<input name="title" required maxlength="200" value="${esc(b.title ?? '')}" autocomplete="off"></label>
      <label>Author<input name="author" required maxlength="160" value="${esc(b.author ?? '')}" autocomplete="off"></label>
      <div class="book-form-details">
        <label>Shelf<select name="status">${BOOK_STATUSES.map((value) => `<option value="${value}"${value === (b.status ?? shelf) ? ' selected' : ''}>${shelves[value].label}</option>`).join('')}</select></label>
        <label>Rating (out of 5)<input name="rating" type="number" min="0" max="5" step="0.5" inputmode="decimal" value="${b.rating ?? ''}"></label>
      </div>
      <label>Goodreads link<input name="goodreadsUrl" type="url" maxlength="500" value="${esc(b.goodreadsUrl ?? '')}" placeholder="https://www.goodreads.com/book/show/…"></label>
      <label>Where I’m at<input name="progress" maxlength="60" value="${esc(b.progress ?? '')}" placeholder="Chapter 7 (shown while reading)" autocomplete="off"></label>
      <label>Review<textarea name="note" rows="4" maxlength="2000">${esc(b.note ?? '')}</textarea></label>
      ${formError ? `<p class="book-error" role="alert" tabindex="-1">${esc(formError)}</p>` : ''}
      <div class="acts"><button class="act" type="submit"${saving ? ' disabled' : ''}>${saving ? 'Saving…' : 'Save'}</button>
      <button class="act soft" type="button" data-shelf="cancel"${saving ? ' disabled' : ''}>Cancel</button></div>
    </form>`
  }

  /** Paints the shelf. `focus` is a selector to focus afterwards; by default whatever had focus keeps it. */
  function draw(focus?: string) {
    const list = shown()
    const current = activeShelf(list)
    const counts = Object.fromEntries(BOOK_STATUSES.map((shelf) => [shelf, indicesOn(list, shelf).length]))
    const indices = indicesOn(list, current)
    const had = document.activeElement as HTMLElement | null
    const key = had && root.contains(had) ? had.closest('[data-shelf]') : null
    const fieldName = had && root.contains(had) ? had.getAttribute('name') : null
    const focusedTab = had && root.contains(had) ? had.dataset.bookTab : null
    const refocus = focus ?? (key ? `[data-shelf="${key.getAttribute('data-shelf')}"]${key.hasAttribute('data-i') ? `[data-i="${key.getAttribute('data-i')}"]` : ''}`
      : fieldName ? `[data-book-form] [name="${fieldName}"]` : focusedTab ? tab(current) : undefined)
    const draft = form !== null && drawnForm === form ? readDraft(root.querySelector('[data-book-form]')) : null
    const empty = editing && !live ? 'Your shelf isn’t saved yet. Add your first book to publish it.'
      : live === null && list.length === 0 && current === 'read' ? emptyText : shelves[current].empty
    const content = indices.length ? `<ul class="books">${indices.map((i, position) => bookItem(list[i], i, position, indices.length)).join('')}</ul>`
      : `<p class="book-empty">${esc(empty)}</p>`
    const scrolled = drawnShelf === current ? root.querySelector('.book-scroll')?.scrollTop ?? 0 : 0
    root.innerHTML = `<nav class="book-profiles" aria-label="Matthew’s reading profiles">
      <span>find me on</span>
      <a href="https://www.goodreads.com/user/show/207213751-matthew-suban" target="_blank" rel="noopener noreferrer">Goodreads <span aria-hidden="true">↗</span></a>
      <a href="https://anilist.co/user/StarLyfe/" target="_blank" rel="noopener noreferrer">AniList <span aria-hidden="true">↗</span></a>
      </nav>
      <div class="book-tabs" role="tablist" aria-label="Bookshelves">
      ${BOOK_STATUSES.map((shelf) => `<button type="button" role="tab" data-book-tab="${shelf}" id="book-tab-${shelf}"
        aria-selected="${shelf === current}" aria-controls="book-panel-${shelf}" tabindex="${shelf === current ? 0 : -1}">
        ${shelves[shelf].label}<span aria-hidden="true">${counts[shelf]}</span></button>`).join('')}
      </div>
      <div class="book-scroll">
      ${editing && form !== null ? editor(current) : ''}
      ${BOOK_STATUSES.map((shelf) => `<div class="book-panel" id="book-panel-${shelf}" data-book-panel="${shelf}" role="tabpanel"
        aria-labelledby="book-tab-${shelf}" tabindex="0"${shelf === current ? '' : ' hidden'}>${shelf === current ? content : ''}</div>`).join('')}
      </div>
      ${admin && loaded ? `<div class="acts book-admin">${editing
        ? `${form === null ? `<button class="act" type="button" data-shelf="add"${saving || (live?.length ?? 0) >= BOOK_LIMIT ? ' disabled' : ''}>+ Add book</button>` : ''}
           <button class="act soft" type="button" data-shelf="done"${saving ? ' aria-disabled="true"' : ''}>Done</button>`
        : '<button class="act soft" type="button" data-shelf="manage">Edit shelf</button>'}</div>` : ''}
      <p class="book-status muted" role="status" aria-live="polite">${esc(status)}</p>`
    drawnForm = editing ? form : null
    drawnShelf = current
    root.querySelector('.book-scroll')!.scrollTop = scrolled
    restoreDraft(root.querySelector('[data-book-form]'), draft)
    const target = refocus ? root.querySelector<HTMLElement>(refocus) : null
    if (target && !(target as HTMLButtonElement).disabled) target.focus({ preventScroll: !focus })
    else if (focus) root.querySelector<HTMLElement>('[data-shelf="done"]')?.focus({ preventScroll: true })
    lookUp(indices.map((i) => list[i]))
    // the open book's page follows an edit, and goes when the book does
    if (open !== null) { if (openBook()) drawPage(); else closeBook(false) }
  }

  /** Saves the whole shelf; `then` is what to focus once it's saved. */
  async function commit(next: BookEntry[], done: string, then: string, destination?: BookStatus) {
    saving = true
    status = 'Saving…'
    // focus sits on the shelf's Done while the buttons are disabled, so it isn't dropped
    draw(form === null ? '[data-shelf="done"]' : undefined)
    try {
      live = cached = await saveBooks(next)
      if (lifetime.signal.aborted) return
      if (destination) selected = destination
      status = done
      form = null
      confirming = null
      formError = ''
      saving = false
      draw(then)
    } catch (err) {
      if (lifetime.signal.aborted) return
      saving = false
      const message = err instanceof Error ? err.message : 'Could not save.'
      if (form === null) { status = message; draw() }
      else { status = ''; formError = message; draw('.book-error') }
    }
  }

  root.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    const tabButton = target.closest<HTMLButtonElement>('[data-book-tab]')
    if (tabButton) {
      selectShelf(bookStatus(tabButton.dataset.bookTab))
      return
    }
    const button = target.closest<HTMLButtonElement>('[data-shelf]')
    if (!button) {
      // anywhere on a book's card picks it; a second press puts it back
      const key = target.closest('.books li')?.querySelector<HTMLElement>('[data-book-open]')?.dataset.bookOpen
      if (key === undefined || target.closest('.book-tools')) return
      if (open === key) closeBook()
      else showBook(key)
      return
    }
    if ( button.disabled || !admin || saving) return
    const act = button.dataset.shelf
    const i = Number(button.dataset.i)
    const list = live ?? []
    if (act === 'manage') { selected = activeShelf(); editing = true; status = ''; draw('[data-shelf="add"]') }
    else if (act === 'done') { editing = false; form = null; confirming = null; formError = ''; draw('[data-shelf="manage"]') }
    else if (act === 'add') { form = 'new'; confirming = null; formError = ''; draw('[data-book-form] [name="title"]') }
    else if (act === 'edit') { form = i; confirming = null; formError = ''; draw('[data-book-form] [name="title"]') }
    else if (act === 'cancel') cancel()
    else if (act === 'up' || act === 'down') {
      const indices = indicesOn(list, activeShelf())
      const position = indices.indexOf(i) + (act === 'up' ? -1 : 1)
      const j = indices[position]
      if (j === undefined) return
      const next = [...list]
      next[i] = list[j]
      next[j] = list[i]
      // focus follows the book; at the end of the shelf, onto its other arrow
      const edge = act === 'up' ? position === 0 : position === indices.length - 1
      void commit(next, `Moved “${list[i].title}” ${act}.`, `[data-shelf="${edge ? (act === 'up' ? 'down' : 'up') : act}"][data-i="${j}"]`)
    } else if (act === 'delete') { confirming = i; draw(`[data-shelf="keep"][data-i="${i}"]`) }
    else if (act === 'keep') { confirming = null; draw(`[data-shelf="delete"][data-i="${i}"]`) }
    else if (act === 'remove') {
      const book = list[i]
      if (book) void commit(list.filter((_, k) => k !== i), `Removed “${book.title}”.`, '[data-shelf="add"]')
    }
  }, { signal: lifetime.signal })

  page.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-page]')?.dataset.page
    if (act === 'close') closeBook()
    else if (act === 'more') { synopsisOpen = !synopsisOpen; drawPage() }
  }, { signal: lifetime.signal })
  // a cover that won't load leaves the cloth one underneath (image errors don't bubble, so this listens on the way down)
  card.addEventListener('error', (e) => {
    if (e.target instanceof HTMLImageElement && e.target.closest('.book-cover')) e.target.remove()
  }, { capture: true, signal: lifetime.signal })
  narrow.addEventListener('change', () => { coverCard(); onLayout() }, { signal: lifetime.signal })

  root.addEventListener('submit', (e) => {
    const f = (e.target as HTMLElement).closest<HTMLFormElement>('[data-book-form]')
    if (!f) return
    e.preventDefault()
    if (!admin || saving) return
    const data = new FormData(f)
    const raw = Object.fromEntries([...data.entries()].map(([k, v]) => [k, String(v)]))
    const fail = (message: string) => { formError = message; draw('.book-error') }
    if (!raw.title.trim() || !raw.author.trim()) { fail('A book needs a title and an author.'); return }
    if (raw.rating.trim() !== '') {
      const r = Number(raw.rating)
      if (!Number.isFinite(r) || r < 0 || r > 5 || Math.round(r * 2) !== r * 2) { fail('Rate it from 0 to 5, in halves.'); return }
    }
    if (raw.goodreadsUrl.trim() && !goodreadsUrl(raw.goodreadsUrl)) { fail('The Goodreads link has to be an https link on goodreads.com.'); return }
    const list = live ?? []
    const at = typeof form === 'number' ? form : list.length
    const book = cleanBook({ ...raw, id: typeof form === 'number' ? list[form].id : undefined })
    if (!book) { fail('A book needs a title and an author.'); return }
    const next = typeof form === 'number' ? list.map((b, k) => k === form ? book : b) : [...list, book]
    const done = typeof form === 'number' ? `Saved “${book.title}”.` : `Added “${book.title}”.`
    void commit(next, done, `[data-shelf="edit"][data-i="${at}"]`, book.status)
  }, { signal: lifetime.signal })

  /** closes the form, putting focus back on what opened it */
  function cancel() {
    const was = form
    form = null
    formError = ''
    if (typeof was === 'number' && live) selected = live[was].status
    draw(typeof was === 'number' ? `[data-shelf="edit"][data-i="${was}"]` : '[data-shelf="add"]')
  }

  function selectShelf(shelf: BookStatus) {
    if (shelf === activeShelf()) return
    selected = shelf
    confirming = null
    draw(tab(shelf))
  }

  root.addEventListener('keydown', (e) => {
    const tabButton = (e.target as HTMLElement).closest<HTMLElement>('[data-book-tab]')
    if (tabButton) {
      const count = BOOK_STATUSES.length
      const from = BOOK_STATUSES.indexOf(bookStatus(tabButton.dataset.bookTab))
      const to = e.key === 'ArrowRight' ? (from + 1) % count : e.key === 'ArrowLeft' ? (from + count - 1) % count
        : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : undefined
      if (to !== undefined) { e.preventDefault(); selectShelf(BOOK_STATUSES[to]) }
    }
    // Escape inside the form cancels the edit (the cottage leaves the form's Escape to it, so the card stays open)
    if (e.key === 'Escape' && form !== null && !saving && (e.target as HTMLElement).closest('[data-book-form]')) {
      e.preventDefault()
      cancel()
    }
  }, { signal: lifetime.signal })

  draw()
  void fetchBooks().then((books) => {
    if (lifetime.signal.aborted) return
    loaded = true
    if (books) live = cached = books
    draw()
  })
  const stopAdmin = watchCottageAdmin((isAdmin) => {
    if (lifetime.signal.aborted) return
    admin = isAdmin
    if (!admin) { editing = false; form = null }
    draw()
  }, true)
  return {
    closeBook,
    destroy() {
      open = null
      coverCard()
      card.classList.remove('has-page')
      page.remove()
      // what Goodreads couldn't answer this time is asked again when the shelf next opens
      for (const [id, found] of details) if (!found) details.delete(id)
      lifetime.abort()
      stopAdmin()
    },
  }
}
