/**
 * The 90s forum is admin-only while it's being built (task 52). Every link to /forum/ on a page that calls
 * `gateForumLinks()` carries a small WIP tag and, for anyone but the admin account, shows a short note instead of
 * navigating. Firebase auth loads lazily (only once something asks), so the gate adds nothing to first paint.
 *
 * This is a front-end gate only: Firestore rules still let anyone read forum posts (see the roadmap's parking lot).
 */
import './forumAccess.css'
import { forumGate } from '../content'

export type ForumAccess = 'admin' | 'wip'

const FORUM_LINK = 'a[href^="/forum"]'
const WAIT_MS = 2500
const NOTE_MS = 4000

let access: ForumAccess = 'wip'
let known = false
let watching: Promise<void> | null = null
const waiters = new Set<(a: ForumAccess) => void>()
const listeners = new Set<(a: ForumAccess) => void>()

/** Dev-only override, so the admin path can be checked locally without an admin claim: `?forumAdmin`. */
export const devAdmin = import.meta.env.DEV && new URLSearchParams(location.search).has('forumAdmin')

function settle(next: ForumAccess) {
  const changed = next !== access || !known
  access = next
  known = true
  document.documentElement.classList.toggle('forum-admin', next === 'admin')
  for (const w of waiters) w(next)
  waiters.clear()
  if (changed) for (const fn of listeners) fn(next)
}

function startWatching(): Promise<void> {
  watching ??= devAdmin
    ? Promise.resolve().then(() => settle('admin'))
    : import('./auth').then(({ subscribeAuth }) => {
      subscribeAuth((s) => {
        if (!s.configured) settle('wip')
        else if (!s.loading) settle(s.isAdmin ? 'admin' : 'wip')
      })
    }).catch(() => settle('wip'))
  return watching
}

/** Whether the visitor can open the forum: waits for auth (up to 2.5 s), then falls back to 'wip'. */
export function forumAccess(): Promise<ForumAccess> {
  void startWatching()
  if (known) return Promise.resolve(access)
  return new Promise((resolve) => {
    const done = (a: ForumAccess) => { clearTimeout(timer); waiters.delete(done); resolve(a) }
    const timer = window.setTimeout(() => done(known ? access : 'wip'), WAIT_MS)
    waiters.add(done)
  })
}

/** Follow the visitor's access as auth resolves or they sign in and out. Returns an unsubscribe. */
export function watchForumAccess(fn: (a: ForumAccess) => void): () => void {
  listeners.add(fn)
  if (known) fn(access)
  void startWatching()
  return () => listeners.delete(fn)
}

// ------------------------------------------------------------------ the note
let note: HTMLElement | null = null
let noteFor: Element | null = null
let noteTimer = 0

function hideNote() {
  if (!note || note.hidden) return
  clearTimeout(noteTimer)
  note.classList.remove('show')
  noteFor = null
  const n = note
  window.setTimeout(() => { if (!n.classList.contains('show')) { n.hidden = true; n.textContent = '' } }, 200)
}

/** Whether the WIP note is showing (Escape closes it before anything else). */
export function wipNoteOpen(): boolean {
  return !!note && !note.hidden
}

/** Show the "still being built" note beside `anchor`. One note at a time; it never stacks. */
export function showWipNote(anchor: HTMLElement) {
  if (!note) {
    note = document.createElement('div')
    note.className = 'wip-note'
    note.setAttribute('role', 'status')
    note.hidden = true
    document.body.append(note)
  }
  clearTimeout(noteTimer)
  noteFor = anchor
  note.hidden = false
  note.textContent = ''
  // a fresh text node each time, so screen readers announce a repeat press too
  requestAnimationFrame(() => {
    if (!note || noteFor !== anchor) return
    note.innerHTML = `<span class="wip-note-sign" aria-hidden="true"></span><span>${forumGate.wipNote}</span>`
    place(note, anchor)
    note.classList.add('show')
  })
  noteTimer = window.setTimeout(hideNote, NOTE_MS)
}

function place(el: HTMLElement, anchor: HTMLElement) {
  const a = anchor.getBoundingClientRect()
  const w = el.offsetWidth, h = el.offsetHeight
  const vw = innerWidth, vh = innerHeight, m = 8
  const menu = anchor.closest('[role="menu"]')?.getBoundingClientRect()
  let x: number, y: number, side: 'left' | 'below' | 'above'
  if (menu && menu.left - w - 12 >= m) {
    // beside an open menu: to its left, level with the item
    side = 'left'
    x = menu.left - w - 12
    y = a.top + a.height / 2 - h / 2
  } else if (a.bottom + 10 + h <= vh - m) {
    side = 'below'
    x = a.left + Math.min(24, a.width / 2) - 22
    y = a.bottom + 10
  } else {
    side = 'above'
    x = a.left + Math.min(24, a.width / 2) - 22
    y = a.top - 10 - h
  }
  x = Math.max(m, Math.min(vw - w - m, x))
  y = Math.max(m, Math.min(vh - h - m, y))
  el.dataset.side = side
  // the little arrow points back at the item
  const arrow = side === 'left' ? a.top + a.height / 2 - y : a.left + Math.min(24, a.width / 2) - x
  el.style.setProperty('--arrow', `${Math.round(arrow)}px`)
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
}

// ------------------------------------------------------------------ the links
function tag(root: ParentNode) {
  for (const a of root.querySelectorAll<HTMLAnchorElement>(`${FORUM_LINK}:not([data-forum-tag])`)) {
    a.dataset.forumTag = ''
    const t = document.createElement('span')
    t.className = 'wip-tag'
    t.textContent = forumGate.wipTag
    a.append(t)
  }
}

let gated = false
/** Tag every forum link on the page (now and as panels render) and hold them shut for everyone but the admin. */
export function gateForumLinks() {
  if (gated) return
  gated = true
  tag(document)
  new MutationObserver(() => tag(document)).observe(document.body, { childList: true, subtree: true })

  const block = (e: MouseEvent) => {
    const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>(FORUM_LINK)
    if (!a || (known && access === 'admin')) return
    e.preventDefault()
    if (e.type === 'auxclick') return
    if (known) { showWipNote(a); return }
    // auth hasn't answered yet: wait for it, then go in (admin) or explain (everyone else)
    void forumAccess().then((r) => { if (r === 'admin') location.assign(a.href); else showWipNote(a) })
  }
  document.addEventListener('click', block, true)
  document.addEventListener('auxclick', block, true)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !note || note.hidden) return
    e.preventDefault()
    e.stopImmediatePropagation()
    hideNote()
  }, true)
  document.addEventListener('pointerdown', (e) => {
    if (note && !note.hidden && !(noteFor && noteFor.contains(e.target as Node))) hideNote()
  }, true)
  addEventListener('resize', hideNote)
}

/** Start checking the account in the background (after first paint), so admins aren't held at the door. */
export function warmForumAccess() {
  void startWatching()
}
