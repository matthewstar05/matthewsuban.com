import { readDiscoveries } from '../shared/discoveries'
import { gateForumLinks, warmForumAccess } from '../shared/forumAccess'
import type { CurrencyCounterHandle } from '../shared/currencyCounter'
import type { StarlightRewardsHandle } from '../shared/starlights'
import { menu as words } from './content'
import { markCopyEl, stripCopyMarkdown, subscribeCopy } from '../shared/copyOverrides'

export interface CottageMenuHooks {
  /** "back to the island": the same dark veil and door return as the ← pill */
  onLeave: () => void
  /** the secrets row: opens the list of secrets as a card */
  onSecrets: () => void
  /** open the shared settings/account/admin overlay without leaving the cottage */
  onOpenOverlay?: (section: 'settings' | 'account' | 'admin' | 'words', trigger?: HTMLElement | null, focus?: 'avatar') => void
  /** toggle inline admin word editing mode */
  onToggleCopyEdit?: () => void
  /** leave for the island fishing pond with the tackle shack open */
  onOpenTackleShack?: (trigger?: HTMLElement | null) => void
  /** mounted at page boot so the currency pill shows local balances right away */
  currency?: CurrencyCounterHandle
  /** daily visit and active cottage minute starlights */
  starlights?: StarlightRewardsHandle
}

let mounted = false
/** The ☰ menu (menu-button pattern) and the island account widget, set up after the cottage scene has started. */
export function mountCottageSiteMenu(hooks: CottageMenuHooks): void {
  const trigger = document.querySelector<HTMLButtonElement>('#cottage-menu-btn')
  const menu = document.querySelector<HTMLElement>('#cottage-site-menu')
  const account = document.querySelector<HTMLElement>('#cottage-account-root')
  const leaveItem = document.querySelector<HTMLButtonElement>('#cottage-menu-leave')
  const secrets = document.querySelector<HTMLButtonElement>('#cottage-menu-secrets')
  const copyEditBtn = document.querySelector<HTMLButtonElement>('#cottage-toggle-copy-edit')
  if (!trigger || !menu || !account || !leaveItem || !secrets || mounted) return
  mounted = true

  const syncMenuWords = () => {
    const leaveSpan = leaveItem.querySelector('span')!
    leaveSpan.textContent = stripCopyMarkdown(words.backToIsland)
    markCopyEl(leaveSpan, 'cottage.menu.backToIsland')
    syncSecrets()
  }
  const syncSecrets = () => {
    const { count, total, items } = readDiscoveries()
    const found = items.filter((i) => i.found).map((i) => i.label).join(', ')
    secrets.title = found ? `Found: ${found}` : 'Explore the island & cottage to find secrets'
    const label = stripCopyMarkdown(words.secrets)
    secrets.setAttribute('aria-label', `${label}: ${count} of ${total}. Show the list`)
    secrets.innerHTML = `<span aria-hidden="true">✦</span><span></span><strong>${count} / ${total}</strong>`
    const labelSpan = secrets.querySelector<HTMLElement>('span:nth-child(2)')!
    labelSpan.textContent = label
    markCopyEl(labelSpan, 'cottage.menu.secrets')
  }
  syncMenuWords()
  addEventListener('island-save-changed', syncSecrets)
  subscribeCopy(syncMenuWords)

  let open = false
  const items = () => [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')].filter((el) => !el.hidden)
  const setOpen = (next: boolean, focus?: 'first' | 'last') => {
    open = next
    if (open) { hooks.currency?.close(false); syncSecrets() }
    menu.hidden = !open
    trigger.setAttribute('aria-expanded', String(open))
    trigger.setAttribute('aria-label', open ? 'Close site menu' : 'Open site menu')
    if (open && focus) items().at(focus === 'first' ? 0 : -1)?.focus()
  }
  const click = (event: MouseEvent) => {
    if (event.target === trigger || trigger.contains(event.target as Node)) {
      setOpen(!open, 'first')
      return
    }
    if (open && !menu.contains(event.target as Node)) setOpen(false)
  }
  const keydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      trigger.focus()
      return
    }
    if (!open) {
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && event.target === trigger) {
        event.preventDefault()
        setOpen(true, event.key === 'ArrowDown' ? 'first' : 'last')
      }
      return
    }
    const list = items(), index = list.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      list[(index + (event.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault(); list[event.key === 'Home' ? 0 : list.length - 1]?.focus()
    } else if (event.key === ' ' && document.activeElement instanceof HTMLAnchorElement && menu.contains(document.activeElement)) {
      event.preventDefault()
      document.activeElement.click()
    } else if (event.key === 'Tab') setOpen(false)
  }
  leaveItem.addEventListener('click', () => { setOpen(false); hooks.onLeave() })
  secrets.addEventListener('click', () => { setOpen(false); hooks.onSecrets() })
  copyEditBtn?.addEventListener('click', () => { setOpen(false); hooks.onToggleCopyEdit?.() })
  menu.addEventListener('click', (event) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href="#/settings"], a[href="#/account"]')
    if (!link || !hooks.onOpenOverlay || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const section = link.getAttribute('href') === '#/settings' ? 'settings' : 'account'
    setOpen(false)
    hooks.onOpenOverlay(section, trigger)
  })

  document.addEventListener('click', click)
  document.addEventListener('keydown', keydown)
  // The forum is admin-only while it's built: tag it now, check the account in the background.
  gateForumLinks()
  warmForumAccess()
  // Keep Google/Firebase and its supporting chunks off the cottage's first render.
  void import('../shared/islandProfile').then(({ mountIslandProfile }) => mountIslandProfile(account, {
    variant: 'cottage',
    onOpenAccount: hooks.onOpenOverlay
      ? (bubble, opts) => hooks.onOpenOverlay!(opts?.section ?? 'account', bubble, opts?.focusAvatar ? 'avatar' : undefined)
      : undefined,
    onOpenTackleShack: hooks.onOpenTackleShack ? (bubble) => hooks.onOpenTackleShack!(bubble) : undefined,
  })).catch(() => { /* fallback account link remains usable */ })
  if (hooks.currency || hooks.starlights || copyEditBtn) {
    const currency = hooks.currency
    const starlights = hooks.starlights
    void import('../shared/auth').then(({ subscribeAuth, signInWithGoogle }) => {
      currency?.connectAuth(subscribeAuth, signInWithGoogle)
      starlights?.connectAuth(subscribeAuth)
      if (copyEditBtn) {
        subscribeAuth((s) => {
          const admin = !s.loading && s.isAdmin
          copyEditBtn.hidden = !admin
        })
      }
    }).catch(() => { /* lazy click import still handles sign-in */ })
  }
}

/** Whether the ☰ menu is open (Escape closes it before anything else). */
export function cottageMenuOpen(): boolean {
  return document.querySelector<HTMLElement>('#cottage-site-menu')?.hidden === false
}
