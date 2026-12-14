/**
 * The cottage's reading shelves. Anyone can browse, and the admin can add, move, edit,
 * reorder or remove books from the published shelf.
 */
import { BOOK_LIMIT, BOOK_STATUSES, bookStatus, cleanBook, fetchBooks, goodreadsUrl, readDraft, restoreDraft, saveBooks, watchCottageAdmin, type BookEntry, type BookStatus } from '../shared/cottageConfig'
import type { Book } from './content'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const shelves = {
  reading: { label: 'Reading', empty: 'Nothing on the reading shelf yet.' },
  planned: { label: 'Planned', empty: 'No books lined up yet.' },
  read: { label: 'Read', empty: 'No finished books on this shelf yet.' },
} satisfies Record<BookStatus, { label: string; empty: string }>
const tab = (shelf: BookStatus) => `#book-tab-${shelf}`

/** the last shelf read this visit, so reopening the card paints it at once */
let cached: BookEntry[] | null = null

export function mountBookshelf(root: HTMLElement, defaults: Book[], emptyText: string): () => void {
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

  const builtIn = (): Book[] => defaults.filter((b) => import.meta.env.DEV || !b.placeholder)
  // while editing, only the saved shelf (the placeholders are never saved)
  const shown = (): Book[] => live ?? (editing ? [] : builtIn())
  const activeShelf = (books: readonly Book[] = shown()): BookStatus => selected
    ?? BOOK_STATUSES.find((shelf) => books.some((book) => bookStatus(book.status) === shelf)) ?? 'reading'
  const indicesOn = (books: readonly Book[], shelf: BookStatus) =>
    books.flatMap((book, i) => bookStatus(book.status) === shelf ? [i] : [])

  const ratingText = (r: number) => `${Number.isInteger(r) ? r : r.toFixed(1)} / 5`
  function bookItem(b: Book, i: number, position: number, count: number) {
    const link = goodreadsUrl(b.goodreadsUrl)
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
    return `<li class="${'placeholder' in b && b.placeholder ? 'placeholder' : ''}">
      <strong>${esc(b.title)}</strong><span>${esc(b.author)}</span>
      ${b.rating !== undefined ? `<span class="book-rating" aria-label="Rated ${b.rating} out of 5"><i aria-hidden="true">★</i> ${ratingText(b.rating)}</span>` : ''}
      ${b.note ? `<p class="book-review">${esc(b.note)}</p>` : ''}
      ${link ? `<a class="book-link" href="${esc(link)}" target="_blank" rel="noopener">on Goodreads ↗</a>` : ''}
      ${tools}
    </li>`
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
      <label>Review<textarea name="note" rows="3" maxlength="600">${esc(b.note ?? '')}</textarea></label>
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
      ${editing && form !== null ? editor(current) : ''}
      ${BOOK_STATUSES.map((shelf) => `<div class="book-panel" id="book-panel-${shelf}" data-book-panel="${shelf}" role="tabpanel"
        aria-labelledby="book-tab-${shelf}" tabindex="0"${shelf === current ? '' : ' hidden'}>${shelf === current ? content : ''}</div>`).join('')}
      ${admin && loaded ? `<div class="acts book-admin">${editing
        ? `${form === null ? `<button class="act" type="button" data-shelf="add"${saving || (live?.length ?? 0) >= BOOK_LIMIT ? ' disabled' : ''}>+ Add book</button>` : ''}
           <button class="act soft" type="button" data-shelf="done"${saving ? ' aria-disabled="true"' : ''}>Done</button>`
        : '<button class="act soft" type="button" data-shelf="manage">Edit shelf</button>'}</div>` : ''}
      <p class="book-status muted" role="status" aria-live="polite">${esc(status)}</p>`
    drawnForm = editing ? form : null
    restoreDraft(root.querySelector('[data-book-form]'), draft)
    const target = refocus ? root.querySelector<HTMLElement>(refocus) : null
    if (target && !(target as HTMLButtonElement).disabled) target.focus({ preventScroll: !focus })
    else if (focus) root.querySelector<HTMLElement>('[data-shelf="done"]')?.focus({ preventScroll: true })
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
    if (!button || button.disabled || !admin || saving) return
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
  return () => { lifetime.abort(); stopAdmin() }
}
