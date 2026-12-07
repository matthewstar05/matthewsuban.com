import {
  addDoc, deleteDoc, doc, getDocs, limitToLast, onSnapshot, orderBy, query, Timestamp,
} from 'firebase/firestore'
import { type AuthState } from '../shared/auth'
import { mountAuthWidget } from '../shared/authWidget'
import { getCollections } from '../shared/collections'
import { getFirebaseDb, isFirebaseConfigured } from '../shared/firebase'

export interface ChatMessage {
  id: string
  text: string
  authorId: string
  authorName: string
  authorAvatarURL: string | null
  createdAt: number
}

const MAX_LEN = 500
const COOLDOWN_MS = 2500

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function toMillis(v: unknown): number {
  if (typeof v === 'number') return v
  if (v && typeof v === 'object' && 'toMillis' in v && typeof (v as { toMillis: () => number }).toMillis === 'function') {
    return (v as { toMillis: () => number }).toMillis()
  }
  return Date.now()
}

function fmtTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/**
 * Live chatroom inside the cottage laptop (task 39), sharing `sites/main/chatMessages`
 * with the legacy site. Unsubscribes cleanly when closed.
 */
export function mountCottageChat(container: HTMLElement, links: { label: string; href: string }[]): () => void {
  container.innerHTML = `<div class="chat-shell" role="region" aria-label="Cottage live chatroom">
    <div class="chat-screen">
      <div class="chat-log" role="log" aria-live="polite" aria-relevant="additions"></div>
      <button type="button" class="chat-jump" hidden>New messages ↓</button>
    </div>
    <p class="chat-status" role="status"></p>
    <form class="chat-form">
      <input class="chat-input" type="text" maxlength="${MAX_LEN}" placeholder="Sign in below to leave a note…" autocomplete="off" disabled aria-label="Chat message" />
      <button class="act chat-send" type="submit" disabled>Send</button>
    </form>
    <div class="chat-auth"></div>
    ${links.length ? `<p class="chat-links">${links.map((l) => `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join(' · ')}</p>` : ''}
  </div>`

  const logEl = container.querySelector<HTMLElement>('.chat-log')!
  const jumpBtn = container.querySelector<HTMLButtonElement>('.chat-jump')!
  const statusEl = container.querySelector<HTMLElement>('.chat-status')!
  const formEl = container.querySelector<HTMLFormElement>('.chat-form')!
  const inputEl = container.querySelector<HTMLInputElement>('.chat-input')!
  const sendBtn = container.querySelector<HTMLButtonElement>('.chat-send')!
  const authEl = container.querySelector<HTMLElement>('.chat-auth')!

  let cancelled = false
  let unsubSnap: (() => void) | null = null
  let messages: ChatMessage[] = []
  let auth: AuthState | null = null
  let autoScroll = true
  let lastSentAt = 0
  let sending = false

  const atBottom = () => logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 28
  const scrollBottom = () => {
    logEl.scrollTop = logEl.scrollHeight
    autoScroll = true
    jumpBtn.hidden = true
  }

  logEl.addEventListener('scroll', () => {
    const near = atBottom()
    autoScroll = near
    if (near) jumpBtn.hidden = true
  })
  jumpBtn.addEventListener('click', scrollBottom)

  const syncForm = () => {
    const signedIn = Boolean(auth?.user && auth?.profile)
    const configured = isFirebaseConfigured()
    inputEl.disabled = !signedIn || !configured || sending
    sendBtn.disabled = !signedIn || !configured || sending
    inputEl.placeholder = !configured
      ? 'Chat unavailable (Firebase config missing).'
      : signedIn
        ? 'Say hello by the fire (max 500 chars)…'
        : 'Sign in with Google to chat…'
  }

  const renderMessages = () => {
    const keepBottom = autoScroll || atBottom()
    if (!messages.length) {
      logEl.innerHTML = `<p class="chat-empty">No messages yet. Pull up a chair and say hello.</p>`
      jumpBtn.hidden = true
      return
    }
    const admin = Boolean(auth?.isAdmin)
    logEl.innerHTML = messages.map((m) => {
      const av = m.authorAvatarURL
        ? `<img class="chat-av" src="${esc(m.authorAvatarURL)}" alt="" referrerpolicy="no-referrer" />`
        : `<span class="chat-av chat-av-fb" aria-hidden="true">${esc(m.authorName.slice(0, 1).toUpperCase())}</span>`
      const del = admin
        ? `<button type="button" class="chat-del" data-del="${esc(m.id)}" aria-label="Delete message from ${esc(m.authorName)}" title="Delete">×</button>`
        : ''
      return `<div class="chat-msg">
        ${av}
        <div class="chat-body">
          <div class="chat-meta"><strong>${esc(m.authorName)}</strong><time>${esc(fmtTime(m.createdAt))}</time>${del}</div>
          <p class="chat-text">${esc(m.text)}</p>
        </div>
      </div>`
    }).join('')
    if (keepBottom) scrollBottom()
    else jumpBtn.hidden = false
  }

  logEl.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-del]')
    const id = btn?.dataset.del
    if (!id || !auth?.isAdmin) return
    try {
      await deleteDoc(doc(getCollections(getFirebaseDb()).chatMessages, id))
    } catch (err) {
      statusEl.textContent = err instanceof Error ? err.message : 'Could not delete message.'
    }
  })

  formEl.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!auth?.user || !auth?.profile || sending) return
    const text = inputEl.value.trim().slice(0, MAX_LEN)
    if (!text) return
    const wait = COOLDOWN_MS - (Date.now() - lastSentAt)
    if (wait > 0) {
      statusEl.textContent = `Hold on ${Math.ceil(wait / 1000)}s before sending another message.`
      return
    }
    sending = true
    statusEl.textContent = ''
    syncForm()
    try {
      await addDoc(getCollections(getFirebaseDb()).chatMessages, {
        text,
        authorId: auth.user.uid,
        authorName: auth.profile.displayName,
        authorAvatarURL: auth.profile.avatarURL ?? null,
        createdAt: Timestamp.now(),
        expiresAt: Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000),
      })
      inputEl.value = ''
      lastSentAt = Date.now()
      autoScroll = true
    } catch (err) {
      statusEl.textContent = err instanceof Error ? err.message : 'Could not send message.'
    } finally {
      sending = false
      syncForm()
      inputEl.focus()
    }
  })

  const unsubAuth = mountAuthWidget(authEl, {
    compact: true,
    onChange: (next) => {
      auth = next
      syncForm()
      renderMessages()
    },
  })

  async function connectChat() {
    if (!isFirebaseConfigured()) {
      statusEl.textContent = 'Chat unavailable until Firebase web keys are configured.'
      renderMessages()
      return
    }
    statusEl.textContent = 'Connecting to laptop guestbook…'
    try {
      const q = query(
        getCollections(getFirebaseDb()).chatMessages,
        orderBy('createdAt', 'asc'),
        limitToLast(100),
      )
      const mapDocs = (docs: { id: string; data: () => Record<string, unknown> }[]) =>
        docs.map((d) => {
          const data = d.data()
          return {
            id: d.id,
            text: String(data.text ?? ''),
            authorId: String(data.authorId ?? ''),
            authorName: String(data.authorName ?? 'Visitor'),
            authorAvatarURL: (data.authorAvatarURL as string | null) ?? null,
            createdAt: toMillis(data.createdAt),
          }
        })
      const snap = await getDocs(q)
      if (cancelled) return
      messages = mapDocs(snap.docs)
      statusEl.textContent = ''
      renderMessages()

      unsubSnap = onSnapshot(q, (live) => {
        if (cancelled) return
        messages = mapDocs(live.docs)
        renderMessages()
      }, (err) => {
        if (!cancelled) statusEl.textContent = err.message
      })
    } catch (err) {
      if (!cancelled) {
        statusEl.textContent = err instanceof Error ? err.message : 'Could not load chatroom.'
        renderMessages()
      }
    }
  }

  syncForm()
  void connectChat()

  return () => {
    cancelled = true
    unsubSnap?.()
    unsubAuth()
  }
}
