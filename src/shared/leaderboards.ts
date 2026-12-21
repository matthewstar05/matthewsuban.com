import './leaderboards.css'
import { currencyWords, leaderboardsWords as words } from '../content'
import { initSaveSync, isSaveHydrated, subscribeSave } from './save'
import type { AuthState } from './auth'
import type { Currency } from './economy'

type Row = { rank: number; displayName: string; avatarURL: string | null; earned: number; uid?: string }
type Result = { rows: Row[]; me: Row | null }

const esc = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
const number = new Intl.NumberFormat()

/** Pearls belong to the fishing game, so only the pond asks for their board. */
export function openLeaderboards(trigger: HTMLElement, { pearls = false } = {}): void {
  if (document.querySelector('[data-leaderboard-dialog]')) return
  const boards: Currency[] = pearls ? ['starlights', 'pearls'] : ['starlights']
  const dialog = document.createElement('dialog')
  dialog.className = 'leaderboard-dialog'
  dialog.dataset.leaderboardDialog = ''
  dialog.setAttribute('aria-labelledby', 'leaderboard-title')
  dialog.innerHTML = `<header class="lb-header">
    <div><h2 id="leaderboard-title">${words.title}</h2><p>${words.lifetime}</p></div>
    <button type="button" data-lb-close aria-label="${words.close}">×</button>
  </header>
  <div class="lb-tabs" role="tablist" aria-label="${words.tabs}">${boards.map((board) =>
    `<button type="button" id="lb-tab-${board}" role="tab" aria-controls="lb-panel-${board}" data-lb-tab="${board}">${currencyWords[board]}</button>`).join('')}</div>
  ${boards.map((board) => `<div class="lb-panel" id="lb-panel-${board}" role="tabpanel" aria-labelledby="lb-tab-${board}" hidden>
    <p data-lb-status role="status"></p>
    <section class="lb-scroll" tabindex="0" aria-labelledby="lb-tab-${board}" hidden><ol role="list" data-lb-rows></ol></section>
    <div data-lb-me></div>
  </div>`).join('')}
  <footer class="lb-footer"><small data-lb-updated hidden>${words.updated}</small>
    <button type="button" data-lb-retry hidden>${words.retry}</button>
    <button type="button" data-lb-sign-in hidden>${words.signIn}</button>
  </footer>`
  const tabs = [...dialog.querySelectorAll<HTMLButtonElement>('[data-lb-tab]')]
  const panels = [...dialog.querySelectorAll<HTMLElement>('.lb-panel')]
  const closeButton = dialog.querySelector<HTMLButtonElement>('[data-lb-close]')!
  const signIn = dialog.querySelector<HTMLButtonElement>('[data-lb-sign-in]')!
  const retry = dialog.querySelector<HTMLButtonElement>('[data-lb-retry]')!
  const updated = dialog.querySelector<HTMLElement>('[data-lb-updated]')!
  let selected = 0
  let auth: AuthState | undefined
  let authUnavailable = false
  let authModule: typeof import('./auth') | undefined
  let unsubscribe: (() => void) | undefined
  let pending: AbortController | undefined
  let hydrated = isSaveHydrated()
  let refreshTimer = 0
  let hiding = false

  const activePanel = () => panels[selected]!
  const status = () => activePanel().querySelector<HTMLElement>('[data-lb-status]')!
  const row = (item: Row, board: Currency, self: boolean) => {
    const avatar = item.avatarURL
      ? `<img src="${esc(item.avatarURL)}" alt="" width="32" height="32" loading="lazy" referrerpolicy="no-referrer">`
      : `<span class="lb-initial" aria-hidden="true">${esc([...item.displayName][0]?.toLocaleUpperCase() ?? '')}</span>`
    return `<span class="lb-rank"><span aria-hidden="true">#${item.rank}</span><span class="lb-sr-only">${words.place(item.rank)}</span></span>
      ${avatar}<span class="lb-name">${esc(item.displayName)}${self ? ` <small>${words.self}</small>` : ''}</span>
      <strong>${number.format(item.earned)}<span class="lb-sr-only"> ${currencyWords[board]}</span></strong>
      ${item.uid ? `<button type="button" data-lb-hide="${esc(item.uid)}" aria-label="${esc(words.hideLabel(item.displayName))}">${words.hide}</button>` : ''}`
  }

  async function refresh() {
    pending?.abort()
    const controller = new AbortController()
    pending = controller
    window.clearTimeout(refreshTimer)
    const panel = activePanel()
    const board = boards[selected]!
    const user = auth?.user
    const message = status()
    const scroll = panel.querySelector<HTMLElement>('.lb-scroll')!
    const list = panel.querySelector<HTMLOListElement>('[data-lb-rows]')!
    const me = panel.querySelector<HTMLElement>('[data-lb-me]')!
    if (scroll.contains(document.activeElement)) tabs[selected]?.focus()
    scroll.hidden = true
    list.replaceChildren()
    me.replaceChildren()
    updated.hidden = true
    retry.hidden = true
    signIn.hidden = !auth?.configured || auth.loading || Boolean(user)
    message.textContent = words.loading
    if (auth?.loading || (!auth && !authUnavailable)) return
    try {
      const headers = user ? { Authorization: `Bearer ${await user.getIdToken()}` } : undefined
      const res = await fetch(`/api/leaderboard?board=${board}${user ? '&viewer=1' : ''}`, { headers, signal: controller.signal })
      if (!res.ok) throw new Error()
      const result = await res.json() as Result
      if (controller.signal.aborted) return
      list.innerHTML = result.rows.map((item) => `<li data-lb-rank="${item.rank}"${item.rank === result.me?.rank ? ' data-lb-self' : ''}>${row(item, board, item.rank === result.me?.rank)}</li>`).join('')
      if (result.me && result.me.rank > 50) {
        me.innerHTML = `<div class="lb-pinned" data-lb-self>${row(result.me, board, true)}</div>`
      } else if (user && !result.me) {
        me.textContent = words.unranked
      }
      message.textContent = result.rows.length ? '' : words.empty
      scroll.scrollTop = 0
      scroll.hidden = !result.rows.length
      updated.hidden = false
      refreshTimer = window.setTimeout(() => { updated.hidden = true }, 60_000)
    } catch {
      if (controller.signal.aborted) return
      message.textContent = words.error
      retry.hidden = false
    }
  }

  function select(index: number, focus = false) {
    selected = index
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index))
      tab.tabIndex = i === index ? 0 : -1
      panels[i]!.hidden = i !== index
    })
    if (focus) tabs[index]?.focus()
    void refresh()
  }

  tabs.forEach((tab, i) => tab.addEventListener('click', () => select(i)))
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation()
    if (event.key === 'Escape') {
      event.preventDefault()
      dialog.close()
      return
    }
    if (!tabs.some((tab) => tab === event.target)) return
    const destinations: Record<string, number> = { ArrowRight: (selected + 1) % tabs.length, ArrowLeft: (selected + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }
    const index = destinations[event.key]
    if (index === undefined) return
    event.preventDefault()
    select(index, true)
  })
  closeButton.addEventListener('click', () => dialog.close())
  retry.addEventListener('click', () => { tabs[selected]?.focus(); void refresh() })
  signIn.addEventListener('click', async () => {
    try { await authModule?.signInWithGoogle() }
    catch (err) {
      if (!String(err).includes('popup-closed-by-user')) status().textContent = currencyWords.signInError
    }
  })
  dialog.addEventListener('click', async (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-lb-hide]')
    const user = auth?.user
    if (!button || !user || hiding) return
    hiding = true
    button.disabled = true
    try {
      const token = await user.getIdToken()
      if (auth?.user?.uid !== user.uid || !dialog.open) return
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: button.dataset.lbHide }),
      })
      if (!res.ok) throw new Error()
      if (dialog.open) { tabs[selected]?.focus(); void refresh() }
    } catch {
      status().textContent = words.hideError
    } finally {
      hiding = false
      button.disabled = false
    }
  })
  const unsubscribeSave = subscribeSave(() => {
    const next = isSaveHydrated()
    if (next && !hydrated && auth?.user) void refresh()
    hydrated = next
  })
  dialog.addEventListener('close', () => {
    pending?.abort()
    window.clearTimeout(refreshTimer)
    unsubscribe?.()
    unsubscribeSave()
    dialog.remove()
    if (trigger.isConnected) trigger.focus({ preventScroll: true })
  }, { once: true })

  trigger.focus({ preventScroll: true })
  document.body.append(dialog)
  dialog.showModal()
  select(0, true)
  void import('./auth').then((mod) => {
    if (!dialog.open) return
    authModule = mod
    initSaveSync(mod.subscribeAuth)
    unsubscribe = mod.subscribeAuth((state) => {
      const changed = !auth || auth.user?.uid !== state.user?.uid || auth.loading !== state.loading || auth.isAdmin !== state.isAdmin
      auth = state
      if (changed) {
        for (const panel of panels) {
          panel.querySelector('[data-lb-rows]')?.replaceChildren()
          panel.querySelector('[data-lb-me]')?.replaceChildren()
        }
        void refresh()
      }
    })
  }).catch(() => {
    authUnavailable = true
    if (dialog.open) void refresh()
  })
}
