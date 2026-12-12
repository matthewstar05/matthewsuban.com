/**
 * The bookshelf card (task 77). Everyone sees the saved shelf: title, author, a rating out of 5, a line about the book
 * and a Goodreads link. Until a shelf is saved, the built-in placeholders show (in development only). The admin also
 * gets an inline editor: add, edit, reorder and remove books, each change saved straight to
 * `sites/{ns}/config/books`.
 */
import { BOOK_LIMIT, cleanBook, fetchBooks, goodreadsUrl, readDraft, restoreDraft, saveBooks, watchCottageAdmin, type BookEntry } from '../shared/cottageConfig'
import type { Book } from './content'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** the last shelf read this visit, so reopening the card paints it at once */
let cached: BookEntry[] | null = null

export function mountBookshelf(root: HTMLElement, defaults: Book[], emptyText: string): () => void {
  const lifetime = new AbortController()
  let live: BookEntry[] | null = cached
  let admin = false
  let editing = false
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
  const shown = (): (Book | BookEntry)[] => editing ? live ?? [] : live ?? builtIn()

  const ratingText = (r: number) => `${Number.isInteger(r) ? r : r.toFixed(1)} / 5`
  function bookItem(b: Book | BookEntry, i: number) {
    const link = goodreadsUrl(b.goodreadsUrl)
    const tools = editing ? `<span class="book-tools" role="group" aria-label="${esc(b.title)}">
      <button type="button" data-shelf="up" data-i="${i}" aria-label="Move ${esc(b.title)} up"${i === 0 || saving ? ' disabled' : ''}>↑</button>
      <button type="button" data-shelf="down" data-i="${i}" aria-label="Move ${esc(b.title)} down"${i === shown().length - 1 || saving ? ' disabled' : ''}>↓</button>
      ${confirming === i
        ? `<span class="book-confirm">Remove it?</span>
           <button type="button" data-shelf="remove" data-i="${i}" class="danger"${saving ? ' disabled' : ''}>Yes, remove</button>
           <button type="button" data-shelf="keep" data-i="${i}">Keep</button>`
        : `<button type="button" data-shelf="edit" data-i="${i}"${saving ? ' disabled' : ''}>Edit</button>
           <button type="button" data-shelf="delete" data-i="${i}" class="danger"${saving ? ' disabled' : ''}>Delete</button>`}
    </span>` : ''
    return `<li class="${'placeholder' in b && b.placeholder ? 'placeholder' : ''}">
      <strong>${esc(b.title)}</strong><span>${esc(b.author)}</span>
      ${b.rating !== undefined ? `<span class="book-rating" aria-label="Rated ${b.rating} out of 5"><i aria-hidden="true">★</i> ${ratingText(b.rating)}</span>` : ''}
      ${b.note ? `<em>${esc(b.note)}</em>` : ''}
      ${link ? `<a class="book-link" href="${esc(link)}" target="_blank" rel="noopener">on Goodreads ↗</a>` : ''}
      ${tools}
    </li>`
  }

  function editor() {
    const b: Partial<BookEntry> = typeof form === 'number' ? live![form] : {}
    return `<form class="book-form" data-book-form novalidate>
      <h3>${form === 'new' ? 'Add a book' : `Edit “${esc(b.title ?? '')}”`}</h3>
      <label>Title<input name="title" required maxlength="200" value="${esc(b.title ?? '')}" autocomplete="off"></label>
      <label>Author<input name="author" required maxlength="160" value="${esc(b.author ?? '')}" autocomplete="off"></label>
      <label>Rating (out of 5)<input name="rating" type="number" min="0" max="5" step="0.5" inputmode="decimal" value="${b.rating ?? ''}" placeholder="—"></label>
      <label>Goodreads link<input name="goodreadsUrl" type="url" maxlength="500" value="${esc(b.goodreadsUrl ?? '')}" placeholder="https://www.goodreads.com/book/show/…"></label>
      <label>A line about it<textarea name="note" rows="3" maxlength="600">${esc(b.note ?? '')}</textarea></label>
      ${formError ? `<p class="book-error" role="alert" tabindex="-1">${esc(formError)}</p>` : ''}
      <div class="acts"><button class="act" type="submit"${saving ? ' disabled' : ''}>${saving ? 'Saving…' : 'Save'}</button>
      <button class="act soft" type="button" data-shelf="cancel">Cancel</button></div>
    </form>`
  }

  /** Paints the shelf. `focus` is a selector to focus afterwards; by default whatever had focus keeps it. */
  function draw(focus?: string) {
    const list = shown()
    const had = document.activeElement as HTMLElement | null
    const key = had && root.contains(had) ? had.closest('[data-shelf]') : null
    const fieldName = had && root.contains(had) ? had.getAttribute('name') : null
    const refocus = focus ?? (key ? `[data-shelf="${key.getAttribute('data-shelf')}"]${key.hasAttribute('data-i') ? `[data-i="${key.getAttribute('data-i')}"]` : ''}`
      : fieldName ? `[data-book-form] [name="${fieldName}"]` : undefined)
    const notSaved = editing && !live
    const draft = form !== null && drawnForm === form ? readDraft(root.querySelector('[data-book-form]')) : null
    root.innerHTML = `${list.length ? `<ul class="books${editing ? ' editing' : ''}">${list.map(bookItem).join('')}</ul>`
      : notSaved ? '<p class="muted book-hint">Your shelf isn’t saved yet. Add your first book and the placeholders go away.</p>'
      : `<p class="muted">${esc(emptyText)}</p>`}
      ${editing && form !== null ? editor() : ''}
      ${admin ? `<div class="acts book-admin">${editing
        ? `${form === null ? `<button class="act" type="button" data-shelf="add"${saving || (live?.length ?? 0) >= BOOK_LIMIT ? ' disabled' : ''}>+ Add book</button>` : ''}
           <button class="act soft" type="button" data-shelf="done">Done</button>`
        : '<button class="act soft" type="button" data-shelf="manage">Edit shelf</button>'}</div>` : ''}
      <p class="book-status muted" role="status" aria-live="polite">${esc(status)}</p>`
    drawnForm = editing ? form : null
    restoreDraft(root.querySelector('[data-book-form]'), draft)
    const target = refocus ? root.querySelector<HTMLElement>(refocus) : null
    if (target && !(target as HTMLButtonElement).disabled) target.focus({ preventScroll: true })
    else if (focus && target) root.querySelector<HTMLElement>('[data-shelf="done"]')?.focus({ preventScroll: true })
  }

  /** Saves the whole shelf; `then` is what to focus once it's saved. */
  async function commit(next: BookEntry[], done: string, then: string) {
    saving = true
    status = 'Saving…'
    // focus sits on the shelf's Done while the buttons are disabled, so it isn't dropped
    draw(form === null ? '[data-shelf="done"]' : undefined)
    try {
      live = cached = await saveBooks(next)
      status = done
      form = null
      confirming = null
      formError = ''
      saving = false
      draw(then)
    } catch (err) {
      saving = false
      const message = err instanceof Error ? err.message : 'Could not save.'
      if (form === null) { status = message; draw() }
      else { status = ''; formError = message; draw('.book-error') }
    }
  }

  root.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-shelf]')
    if (!button || button.disabled || !admin) return
    const act = button.dataset.shelf
    const i = Number(button.dataset.i)
    const list = live ?? []
    if (act === 'manage') { editing = true; status = ''; draw() }
    else if (act === 'done') { editing = false; form = null; confirming = null; formError = ''; draw() }
    else if (act === 'add') { form = 'new'; confirming = null; formError = ''; draw('[data-book-form] [name="title"]') }
    else if (act === 'edit') { form = i; confirming = null; formError = ''; draw('[data-book-form] [name="title"]') }
    else if (act === 'cancel') cancel()
    else if (act === 'up' || act === 'down') {
      const j = act === 'up' ? i - 1 : i + 1
      if (j < 0 || j >= list.length) return
      const next = [...list]
      ;[next[i], next[j]] = [next[j], next[i]]
      // focus follows the book; at the end of the shelf, onto its other arrow
      const edge = act === 'up' ? j === 0 : j === list.length - 1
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
    if (!f || !admin || saving) return
    e.preventDefault()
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
    void commit(next, typeof form === 'number' ? `Saved “${book.title}”.` : `Added “${book.title}”.`, `[data-shelf="edit"][data-i="${at}"]`)
  }, { signal: lifetime.signal })

  /** closes the form, putting focus back on what opened it */
  function cancel() {
    const was = form
    form = null
    formError = ''
    draw(typeof was === 'number' ? `[data-shelf="edit"][data-i="${was}"]` : '[data-shelf="add"]')
  }
  root.addEventListener('keydown', (e) => {
    // Escape inside the form cancels the edit (the cottage leaves the form's Escape to it, so the card stays open)
    if (e.key === 'Escape' && form !== null && !saving && (e.target as HTMLElement).closest('[data-book-form]')) {
      e.preventDefault()
      cancel()
    }
  }, { signal: lifetime.signal })

  draw()
  void fetchBooks().then((books) => {
    if (lifetime.signal.aborted || !books) return
    live = cached = books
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
