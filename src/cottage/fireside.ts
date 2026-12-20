import './fireside.css'
import {
  addDoc, deleteDoc, doc, type DocumentData, endBefore, getDocs, limit, limitToLast, onSnapshot, orderBy, query,
  type QueryDocumentSnapshot, serverTimestamp, startAfter, Timestamp,
} from 'firebase/firestore'
import { type AuthState, signInWithGoogle, subscribeAuth } from '../shared/auth'
import { isSafeAvatarUrl } from '../shared/avatarUrl'
import { getCollections } from '../shared/collections'
import { getFirebaseDb, isFirebaseConfigured } from '../shared/firebase'
import { fireside as words } from './content'
import { attachSheetSwipe, setMobileSheetScrim } from './sheetSwipe'

const LIVE = 50          // the newest messages, kept live
const PAGE = 40          // older ones, a page at a time as you scroll up
const MAX = 280
const GROUP_MS = 5 * 60 * 1000
const MOBILE = '(max-width: 899px)'
const COLLAPSE_KEY = 'cottage-chat-collapsed'
const READ_KEY = 'cottage-chat-last-read'
const UNREAD_OVERFLOW = 100
/** initials' circles, from the cottage's palette */
const TINTS = ['#e88a6a', '#79b8b0', '#d9a441', '#a98bc2', '#8fb573', '#d97a8a', '#7fa3cf']

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) }
const safeAvatar = (url: unknown) => isSafeAvatarUrl(url) ? url : null

function readMarker(): Timestamp | null {
  try {
    const value = localStorage.getItem(READ_KEY)
    if (!value) return null
    const [seconds, nanoseconds] = JSON.parse(value)
    if (Number.isInteger(seconds) && Number.isInteger(nanoseconds)) return new Timestamp(seconds, nanoseconds)
  } catch { /* missing storage or an invalid marker */ }
  return null
}

const ICON = {
  flame: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fs-flame-out" d="M12 2.8c.6 3.1 4.9 5.3 4.9 10.1A4.9 4.9 0 0 1 12 18a4.9 4.9 0 0 1-4.9-5.1c0-2.4 1.3-3.6 2.2-4.7.2 1.6.9 2.7 1.9 3.1-.3-2.9.2-5.7.8-8.5z"/><path class="fs-flame-in" d="M12 10.6c.3 1.7 2.5 2.6 2.5 4.6A2.5 2.5 0 0 1 12 17.8a2.5 2.5 0 0 1-2.5-2.6c0-1.4 1-2 1.5-2.7.2.8.6 1.2 1 1.3-.2-1.3-.2-2.5 0-3.2z"/><path class="fs-wood" d="M5 20.2l14-2.4M5.5 17.8l13 2.6"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6.5L9 12l5.5 5.5"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6.5L15 12l-5.5 5.5"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 9.5L12 15l5.5-5.5"/></svg>',
  send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 18.5V6M6.8 11 12 5.8l5.2 5.2"/></svg>',
  bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 16.5V11a5 5 0 0 1 10 0v5.5l1.3 1.5H5.7z"/><path d="M10.4 20a1.7 1.7 0 0 0 3.2 0"/><path class="fs-bell-off" d="M5 5l14 14"/></svg>',
  bubble: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6.8C5 5.8 5.8 5 6.8 5h10.4c1 0 1.8.8 1.8 1.8v7.4c0 1-.8 1.8-1.8 1.8H11l-3.6 3v-3h-.6c-1 0-1.8-.8-1.8-1.8z"/></svg>',
}

interface Message {
  id: string
  text: string
  authorId: string
  authorName: string
  avatar: string | null
  at: number
  pending: boolean
}

function toMessage(item: QueryDocumentSnapshot<DocumentData>): Message {
  const v = item.data({ serverTimestamps: 'estimate' })
  return {
    id: item.id,
    text: String(v.text ?? '').slice(0, 500),
    authorId: String(v.authorId ?? ''),
    authorName: String(v.authorName ?? 'a visitor').slice(0, 40) || 'a visitor',
    avatar: safeAvatar(v.authorAvatarURL),
    at: v.createdAt instanceof Timestamp ? v.createdAt.toMillis() : Date.now(),
    pending: item.metadata.hasPendingWrites,
  }
}

const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` }
function dayLabel(t: number) {
  const d = new Date(t), now = new Date()
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5)
  if (days === 0) return words.today
  if (days === 1) return words.yesterday
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }).toLowerCase()
}
function timeLabel(t: number) {
  const ago = Date.now() - t
  if (ago < 60_000) return words.justNow
  if (ago < 60 * 60_000) return `${Math.floor(ago / 60_000)} min ago`
  return new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).toLowerCase()
}

/**
 * The fireside chat (task 60): a cream column down the left of the cottage, under "back to the island" and over the
 * music dock, its edges in line with both. Messages stay: the newest are live at the bottom, and scrolling up brings
 * older ones in a page at a time. Each visitor's picture (or a warm initial) sits in a little round bubble beside what
 * they said; your own words lean to the right. On a desktop a tab on its right edge tucks it away to the left, and a
 * tab at the screen's left edge brings it back; on a phone a round button above the music opens it as a sheet.
 */
export function mountFireside(
  root: HTMLElement, onLayout: () => void, onIncoming: () => void,
  /** the soft tick on new messages: saved by the cottage, also switchable from ambience */
  tickSound: { get: () => boolean, set: (on: boolean) => void },
  animateUnread: boolean,
  hooks?: { onOpenMobile?: () => void; onSoundChange?: () => void },
) {
  root.className = 'fireside-root'
  root.innerHTML = `
    <section class="fs-panel" id="fireside-panel" aria-labelledby="fs-title">
      <header class="fs-head">
        <span class="fs-flame">${ICON.flame}</span>
        <div class="fs-titles"><h2 id="fs-title">${esc(words.title)}</h2><p>${esc(words.subtitle)}</p></div>
        <button type="button" class="fs-bell" aria-label="${esc(words.bell)}" aria-pressed="false">${ICON.bell}</button>
        <span class="fs-ember" aria-hidden="true"></span><span class="sr-only" role="status" data-conn></span>
        <button type="button" class="fs-sheet-close" aria-label="${esc(words.close)}">${ICON.down}</button>
      </header>
      <div class="fs-scroll">
        <p class="fs-top" data-top></p>
        <div class="fs-log" role="log" aria-live="polite" aria-relevant="additions" aria-label="${esc(words.title)}"></div>
        <p class="fs-empty" hidden>${esc(words.empty)}</p>
      </div>
      <button type="button" class="fs-jump" hidden>${esc(words.newMessages)} ${ICON.down}</button>
      <footer class="fs-foot">
        <p class="fs-error" role="status" hidden></p>
        <form class="fs-compose" hidden>
          <span class="fs-avatar fs-me" aria-hidden="true"></span>
          <label class="sr-only" for="fs-input">${esc(words.label)}</label>
          <textarea id="fs-input" rows="1" maxlength="${MAX}" placeholder="${esc(words.placeholder)}" enterkeyhint="send"></textarea>
          <button type="submit" class="fs-send" aria-label="${esc(words.send)}" disabled>${ICON.send}</button>
        </form>
        <span class="fs-count" aria-hidden="true"></span>
        <div class="fs-join" hidden>
          <p>${esc(words.join)}</p>
          <button type="button" class="fs-google"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 5.9 12 5.9z"/></svg>${esc(words.signIn)}</button>
        </div>
        <p class="fs-quiet" hidden>${esc(words.resting)}</p>
      </footer>
      <button type="button" class="fs-notch" aria-label="${esc(words.hide)}" aria-expanded="true" aria-controls="fireside-panel">${ICON.left}</button>
    </section>
    <button type="button" class="fs-reopen" aria-label="${esc(words.show)}" aria-expanded="false" aria-controls="fireside-panel" hidden>${ICON.right}<span class="fs-badge" data-unread aria-hidden="true"></span></button>
    <button type="button" class="fs-mobile-open" aria-label="${esc(words.open)}" aria-expanded="false" aria-controls="fireside-panel">${ICON.bubble}<span class="fs-badge" data-unread aria-hidden="true"></span></button>`

  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!
  const panel = $('.fs-panel'), scroller = $('.fs-scroll'), log = $('.fs-log'), top = $('[data-top]')
  const empty = $('.fs-empty'), jump = $<HTMLButtonElement>('.fs-jump'), errorLine = $('.fs-error')
  const form = $<HTMLFormElement>('.fs-compose'), input = $<HTMLTextAreaElement>('textarea'), send = $<HTMLButtonElement>('.fs-send')
  const count = $('.fs-count'), join = $('.fs-join'), quiet = $('.fs-quiet'), me = $('.fs-me')
  const notch = $<HTMLButtonElement>('.fs-notch'), reopen = $<HTMLButtonElement>('.fs-reopen')
  const mobileOpen = $<HTMLButtonElement>('.fs-mobile-open'), sheetClose = $<HTMLButtonElement>('.fs-sheet-close')
  const conn = $('[data-conn]'), bell = $<HTMLButtonElement>('.fs-bell')
  const mobile = matchMedia(MOBILE)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const chat = isFirebaseConfigured() ? getCollections(getFirebaseDb()).chatMessages : null
  const badges = root.querySelectorAll<HTMLElement>('[data-unread]')

  let auth: AuthState | null = null
  const all = new Map<string, Message>()
  let cursor: QueryDocumentSnapshot<DocumentData> | undefined   // the oldest message we have, for the next page back
  let more = true, loadingOlder = false, first = true, sending = false, unread = 0, lastSend = 0
  let collapsed = true
  let sheetOpen = false
  let readThrough = readMarker()
  let latestCommitted: Timestamp | undefined
  let stopUnread: (() => void) | undefined
  try { collapsed = localStorage.getItem(COLLAPSE_KEY) !== 'false' } catch { /* this visit only */ }

  const nearBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 40
  const showError = (text = '') => { errorLine.hidden = !text; errorLine.textContent = text }
  const chatOpen = () => mobile.matches ? sheetOpen : !collapsed
  const visibleNow = () => chatOpen() && !document.hidden

  function showUnread(next: number) {
    if (unread === next) return
    const pop = next > unread && animateUnread && !motion.matches
    unread = next
    const text = next === UNREAD_OVERFLOW ? '99+' : next ? String(next) : ''
    for (const badge of badges) {
      badge.textContent = text
      for (const animation of badge.getAnimations()) animation.cancel()
      if (pop && badge.getClientRects().length) {
        badge.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.45 }, { transform: 'scale(1)' }],
          { duration: 220, easing: 'ease-out' })
      }
    }
    const suffix = next ? ` (${words.unread(text)})` : ''
    reopen.setAttribute('aria-label', words.show + suffix)
    mobileOpen.setAttribute('aria-label', words.open + suffix)
  }

  // The history view still streams 50 messages. Count separately once there's a read marker, so older
  // unread messages still count after a reload and paging back in the chat can't affect the badge.
  function watchUnread(max = UNREAD_OVERFLOW) {
    stopUnread?.()
    stopUnread = undefined
    if (chatOpen()) { showUnread(0); return }
    if (!chat || !readThrough || !auth || (auth.loading && !auth.user)) return
    const uid = auth.user?.uid
    stopUnread = onSnapshot(query(chat, orderBy('createdAt'), startAfter(readThrough), limit(max)),
      { includeMetadataChanges: true }, (snap) => {
        if (snap.metadata.fromCache) return
        const next = snap.docs.filter((d) => !d.metadata.hasPendingWrites && (!uid || d.get('authorId') !== uid)).length
        // If our own messages took up part of the window, look farther before settling on a count.
        if (next < UNREAD_OVERFLOW && snap.size === max) watchUnread(max * 2)
        else showUnread(Math.min(next, UNREAD_OVERFLOW))
      }, () => { /* keep the last count if the unread query is unavailable */ })
  }

  function rememberRead(at: Timestamp) {
    const saved = readMarker()
    const latest = saved && saved > at ? saved : at
    if (readThrough && readThrough >= latest) return
    readThrough = latest
    if (!saved || saved < latest) {
      try { localStorage.setItem(READ_KEY, JSON.stringify([latest.seconds, latest.nanoseconds])) } catch { /* this visit only */ }
    }
    watchUnread()
  }

  function readAtBottom() {
    if (visibleNow() && latestCommitted && nearBottom()) rememberRead(latestCommitted)
  }
  const syncReadMarker = (event: StorageEvent) => {
    const saved = event.key === READ_KEY ? readMarker() : null
    if (saved) rememberRead(saved)
  }

  function avatarHTML(m: { authorId: string; authorName: string; avatar: string | null }) {
    const initial = esc((m.authorName.trim()[0] ?? '?').toUpperCase())
    const tint = TINTS[hash(m.authorId) % TINTS.length]
    return m.avatar
      ? `<img src="${esc(m.avatar)}" alt="" referrerpolicy="no-referrer" loading="lazy" data-initial="${initial}" style="--tint:${tint}">`
      : `<span class="fs-initial" style="--tint:${tint}">${initial}</span>`
  }
  // a picture that won't load becomes the initial
  root.addEventListener('error', (e) => {
    const img = e.target as HTMLImageElement
    if (img.tagName !== 'IMG' || !img.dataset.initial) return
    const span = document.createElement('span')
    span.className = 'fs-initial'
    span.style.cssText = img.style.cssText
    span.textContent = img.dataset.initial
    img.replaceWith(span)
  }, true)

  // ------------------------------------------------------------------ drawing (keyed: only new rows are made)
  const rows = new Map<string, HTMLElement>()
  function messageRow(m: Message) {
    const el = document.createElement('article')
    el.className = 'fs-msg'
    el.dataset.id = m.id
    el.innerHTML = `<span class="fs-avatar">${avatarHTML(m)}</span>
      <div class="fs-body"><div class="fs-meta"><b class="fs-name"></b><time></time></div><p class="fs-bubble"></p></div>`
    el.querySelector('.fs-name')!.textContent = m.authorName
    el.querySelector('.fs-bubble')!.textContent = m.text
    return el
  }
  function render(stick = nearBottom()) {
    const list = [...all.values()].sort((a, b) => a.at - b.at)
    empty.hidden = list.length > 0 || first
    const keep = new Set<string>()
    let before: Message | undefined
    let at: ChildNode | null = log.firstChild
    const place = (el: HTMLElement) => {
      if (el === at) at = at.nextSibling
      else log.insertBefore(el, at)
    }
    for (let i = 0; i < list.length; i++) {
      const m = list[i], next = list[i + 1]
      if (!before || dayKey(before.at) !== dayKey(m.at)) {
        const key = `d:${dayKey(m.at)}`
        let d = rows.get(key)
        if (!d) { d = document.createElement('p'); d.className = 'fs-day'; rows.set(key, d) }
        d.innerHTML = `<span>${esc(dayLabel(m.at))}</span>`
        keep.add(key); place(d)
      }
      const key = `m:${m.id}`
      let el = rows.get(key)
      if (!el) { el = messageRow(m); rows.set(key, el) }
      const own = m.authorId === auth?.user?.uid
      const joined = (a?: Message, b?: Message) => !!a && !!b && a.authorId === b.authorId && b.at - a.at < GROUP_MS && dayKey(a.at) === dayKey(b.at)
      el.classList.toggle('own', own)
      el.classList.toggle('first', !joined(before, m))
      el.classList.toggle('last', !joined(m, next))
      el.classList.toggle('pending', m.pending)
      el.querySelector('time')!.textContent = timeLabel(m.at)
      el.querySelector('time')!.setAttribute('datetime', new Date(m.at).toISOString())
      el.querySelector('time')!.setAttribute('title', new Date(m.at).toLocaleString())
      const del = el.querySelector('.fs-del')
      if (auth?.isAdmin && !del) el.insertAdjacentHTML('beforeend', `<button type="button" class="fs-del" data-delete="${esc(m.id)}" aria-label="${esc(words.remove)}">×</button>`)
      else if (!auth?.isAdmin && del) del.remove()
      keep.add(key); place(el)
      before = m
    }
    for (const [k, el] of rows) if (!keep.has(k)) { el.remove(); rows.delete(k) }
    top.textContent = loadingOlder ? words.gathering : !more && list.length ? words.beginning : ''
    if (stick) scroller.scrollTop = scroller.scrollHeight
    jump.hidden = stick || nearBottom()
  }

  // ------------------------------------------------------------------ who's here
  function syncAuth() {
    const signedIn = !!auth?.user && !!auth.profile
    form.hidden = !chat || !signedIn
    join.hidden = !chat || signedIn || !!auth?.loading
    quiet.hidden = !!chat
    if (signedIn) me.innerHTML = avatarHTML({ authorId: auth!.user!.uid, authorName: auth!.profile!.displayName, avatar: safeAvatar(auth!.profile!.avatarURL) })
    send.disabled = sending || !input.value.trim()
  }
  const unsubAuth = subscribeAuth((s) => {
    const identityChanged = s.user?.uid !== auth?.user?.uid || (auth?.loading && !s.loading && !s.user)
    auth = s
    syncAuth()
    render(false)
    if (identityChanged) watchUnread()
  })
  $<HTMLButtonElement>('.fs-google').onclick = () => {
    showError()
    void signInWithGoogle().catch(() => showError(words.signInFailed))
  }

  // ------------------------------------------------------------------ the live window, and older pages
  const setConnected = (on: boolean) => {
    panel.classList.toggle('connected', on)
    conn.textContent = on ? words.connected : words.reconnecting
  }
  const unsubscribe = chat ? onSnapshot(query(chat, orderBy('createdAt'), limitToLast(LIVE)), { includeMetadataChanges: true }, (snap) => {
    setConnected(!snap.metadata.fromCache)
    const stick = nearBottom()
    let incoming = 0
    const docs = snap.docs
    latestCommitted = undefined
    for (let i = docs.length - 1; i >= 0; i--) {
      const createdAt = docs[i].get('createdAt')
      if (!docs[i].metadata.hasPendingWrites && createdAt instanceof Timestamp) {
        latestCommitted = createdAt
        break
      }
    }
    const oldestNow = docs.length ? toMessage(docs[0]).at : Infinity
    for (const change of snap.docChanges({ includeMetadataChanges: true })) {
      const m = toMessage(change.doc)
      if (change.type === 'removed') {
        // a message that slid out of the window as newer ones came is kept; one deleted from inside it goes
        if (m.at >= oldestNow) all.delete(m.id)
        continue
      }
      if (change.type === 'added' && !all.has(m.id) && !first && m.authorId !== auth?.user?.uid) incoming++
      all.set(m.id, m)
    }
    if (!cursor && snap.docs.length) cursor = snap.docs[0]
    if (first && !snap.metadata.fromCache) {
      first = false
      more = snap.docs.length >= LIVE
      if (!readThrough) rememberRead(latestCommitted ?? new Timestamp(0, 0))
    }
    if (incoming) onIncoming()
    render(stick || first)
    readAtBottom()
  }, () => setConnected(false)) : null
  if (!chat) { first = false; setConnected(false); conn.textContent = words.resting }

  async function loadOlder() {
    if (!chat || !cursor || !more || loadingOlder) return
    loadingOlder = true
    render(false)
    try {
      const page = await getDocs(query(chat, orderBy('createdAt'), endBefore(cursor), limitToLast(PAGE)))
      const anchor = [...log.querySelectorAll<HTMLElement>('.fs-msg')]
        .find((row) => row.getBoundingClientRect().bottom > scroller.getBoundingClientRect().top)
      const anchorTop = anchor?.getBoundingClientRect().top
      for (const d of page.docs) all.set(d.id, toMessage(d))
      if (page.docs.length) cursor = page.docs[0]
      more = page.docs.length >= PAGE
      loadingOlder = false
      render(false)
      // Anchor to a visible bubble. This avoids jumps from browser scroll anchoring and status-line height changes.
      if (anchor && anchorTop !== undefined) {
        scroller.scrollTop += anchor.getBoundingClientRect().top - anchorTop
      }
    } catch {
      loadingOlder = false
      render(false)
      showError(words.olderFailed)
    }
  }

  // ------------------------------------------------------------------ desktop: tuck away and bring back
  const applyCollapsed = (animate: boolean) => {
    root.classList.toggle('collapsed', collapsed)
    root.classList.toggle('animate', animate)
    notch.setAttribute('aria-expanded', String(!collapsed))
    panel.inert = !chatOpen()
    reopen.hidden = !collapsed
  }
  const setCollapsed = (on: boolean) => {
    collapsed = on
    try { localStorage.setItem(COLLAPSE_KEY, String(on)) } catch { /* this visit only */ }
    applyCollapsed(true)
    onLayout()
    ;(on ? reopen : notch).focus({ preventScroll: true })
    if (!on) { render(true); readAtBottom() }
    watchUnread()
  }
  const showBell = () => bell.setAttribute('aria-pressed', String(tickSound.get()))
  bell.onclick = () => { tickSound.set(!tickSound.get()); showBell(); hooks?.onSoundChange?.() }
  showBell()
  notch.onclick = () => setCollapsed(true)
  reopen.onclick = () => setCollapsed(false)

  // ------------------------------------------------------------------ phones: a sheet
  const closeSheet = () => setSheet(false)
  const setSheet = (open: boolean) => {
    if (sheetOpen === open) return false
    const restoreFocus = !open && root.contains(document.activeElement)
    sheetOpen = open
    if (open) hooks?.onOpenMobile?.()
    root.classList.toggle('sheet-open', open)
    mobileOpen.setAttribute('aria-expanded', String(open))
    mobileOpen.tabIndex = open ? -1 : 0
    panel.inert = !chatOpen()
    setMobileSheetScrim(open, closeSheet, 1)
    if (open) {
      render(true)
      readAtBottom()
      sheetClose.focus({ preventScroll: true })
    } else if (restoreFocus) {
      mobileOpen.focus({ preventScroll: true })
    }
    watchUnread()
    return true
  }
  mobileOpen.onclick = () => setSheet(true)
  sheetClose.onclick = () => setSheet(false)
  const detachSwipe = attachSheetSwipe({
    panel,
    isMobile: () => mobile.matches,
    isOpen: () => sheetOpen,
    onClose: closeSheet,
    getHandles: () => [$('.fs-head')],
    getScrollers: () => [scroller],
    onProgress: (p) => { if (sheetOpen) setMobileSheetScrim(true, closeSheet, p) },
  })
  const onMedia = () => {
    if (!mobile.matches) setSheet(false)
    applyCollapsed(false)
    readAtBottom()
    watchUnread()
    onLayout()
  }
  mobile.addEventListener('change', onMedia)

  // ------------------------------------------------------------------ reading and writing
  jump.onclick = () => {
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' })
    jump.hidden = true
  }
  scroller.onscroll = () => {
    if (nearBottom()) { jump.hidden = true; readAtBottom() }
    if (scroller.scrollTop < 80) void loadOlder()
  }
  log.onclick = async (event) => {
    const id = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-delete]')?.dataset.delete
    if (!id || !auth?.isAdmin || !chat) return
    try { await deleteDoc(doc(chat, id)); all.delete(id); render(false) } catch { showError(words.removeFailed) }
  }
  // the box grows with what's typed (up to five lines, then it scrolls); empty, it's one line whatever the placeholder
  const COMPOSE_MAX = 120
  const fit = () => {
    if (!input.value) { input.style.height = ''; input.classList.remove('fs-scroll'); return }
    input.style.height = 'auto'
    const borders = input.offsetHeight - input.clientHeight
    const full = input.scrollHeight + borders
    input.style.height = `${Math.min(full, COMPOSE_MAX)}px`
    input.classList.toggle('fs-scroll', full > COMPOSE_MAX)
  }
  input.oninput = () => {
    fit()
    const n = input.value.length
    count.textContent = n >= MAX - 40 ? `${n}/${MAX}` : ''
    syncAuth()
  }
  input.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); form.requestSubmit() }
  }
  form.onsubmit = async (event) => {
    event.preventDefault()
    const user = auth?.user, profile = auth?.profile, text = input.value.trim()
    if (!chat || !user || !profile || sending || !text) return
    if (Date.now() - lastSend < 2500) { showError(words.slowDown); return }
    sending = true
    showError()
    syncAuth()
    try {
      await addDoc(chat, {
        text: text.slice(0, MAX), authorId: user.uid, authorName: profile.displayName,
        authorAvatarURL: profile.avatarURL ?? null, createdAt: serverTimestamp(),
      })
      if (input.value.trim() === text) { input.value = ''; fit(); count.textContent = '' }
      lastSend = Date.now()
      render(true)
    } catch { showError(words.sendFailed) } finally { sending = false; syncAuth() }
  }

  // the keyboard on a phone: the sheet rides above it
  const keyboard = () => {
    const v = window.visualViewport
    root.style.setProperty('--fs-keyboard', `${v && mobile.matches ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0}px`)
  }
  window.visualViewport?.addEventListener('resize', keyboard)
  window.addEventListener('storage', syncReadMarker)
  document.addEventListener('visibilitychange', readAtBottom)
  const tick = window.setInterval(() => render(false), 60_000)   // "5 min ago" moves on
  applyCollapsed(false)
  syncAuth()
  render(true)
  watchUnread()

  return {
    destroy() {
      detachSwipe()
      setMobileSheetScrim(false, closeSheet)
      window.visualViewport?.removeEventListener('resize', keyboard)
      window.removeEventListener('storage', syncReadMarker)
      document.removeEventListener('visibilitychange', readAtBottom)
      mobile.removeEventListener('change', onMedia)
      unsubscribe?.()
      stopUnread?.()
      unsubAuth()
      clearInterval(tick)
      root.replaceChildren()
    },
    /** the tick was switched elsewhere (the ambience tab) */
    syncSound: showBell,
    /** opens the phone sheet */
    openMobile: () => setSheet(true),
    /** closes the phone sheet if it's open (Escape, a card or right panel opening); true if it was */
    closeMobile: closeSheet,
    isSheetOpen: () => sheetOpen,
    isCollapsed: () => collapsed,
    closeFocusedDesktop() {
      if (mobile.matches || collapsed || !panel.contains(document.activeElement)) return false
      setCollapsed(true)
      return true
    },
    /** how much of the screen's left the column takes on a desktop (target width, immune to CSS transition timing) */
    desktopWidth: () => {
      if (mobile.matches || collapsed) return 0
      const leftEdge = parseFloat(getComputedStyle(panel).left) || 0
      return panel.offsetWidth + leftEdge
    },
  }
}
