import './currencyCounter.css'
import { currencyWords as words, leaderboardsWords } from '../content'
import { detectQuality } from '../core/quality'
import { prefersReducedMotion } from '../core/settings'
import { ECONOMY, type Currency, type Save } from './economy'
import { SAVE_CHANGED_EVENT, getSave, getSaveOwner } from './save'

export const CURRENCY_EARNED_EVENT = 'island-currency-earned'

export interface CurrencyEarnedDetail {
  currency: Currency
  amount: number
  rect?: { left: number; top: number; width: number; height: number } | null
}

/** Pure SVG icons with no <defs> IDs so repeated instances never collide across the DOM. */
export const PEARL_ICON_SVG = `<svg class="cc-icon cc-icon-pearl" viewBox="0 0 24 24" aria-hidden="true">
  <circle cx="12" cy="12" r="9.4" fill="#efe6f4" stroke="#8f7ca3" stroke-width="1.4"/>
  <path d="M18.6 6.8a8.4 8.4 0 0 1-11.8 11.8 8.6 8.6 0 0 0 11.8-11.8z" fill="#c7b5d8" opacity="0.82"/>
  <circle cx="9.6" cy="9.2" r="4.6" fill="#fffdf8" opacity="0.86"/>
  <ellipse cx="8.9" cy="8.1" rx="2.6" ry="1.5" transform="rotate(-28 8.9 8.1)" fill="#ffffff"/>
  <path d="M14.4 17.8a5.4 5.4 0 0 0 3.2-2.8" fill="none" stroke="#e4f6f4" stroke-width="1.3" stroke-linecap="round" opacity="0.72"/>
</svg>`

export const STARLIGHT_ICON_SVG = `<svg class="cc-icon cc-icon-star" viewBox="0 0 24 24" aria-hidden="true">
  <circle cx="12" cy="12" r="9.6" fill="#ffe599" opacity="0.26"/>
  <path d="M12 2.2c.65 5.35 3.9 8.65 9.6 9.8-5.7 1.15-8.95 4.45-9.6 9.8-.65-5.35-3.9-8.65-9.6-9.8 5.7-1.15 8.95-4.45 9.6-9.8z" fill="#ffd257" stroke="#c88618" stroke-width="1.25" stroke-linejoin="round"/>
  <path d="M12 7.3c.35 2.45 1.85 4 4.4 4.7-2.55.7-4.05 2.25-4.4 4.7-.35-2.45-1.85-4-4.4-4.7 2.55-.7 4.05-2.25 4.4-4.7z" fill="#fff8de"/>
  <circle cx="18.6" cy="5.7" r="1.25" fill="#fff1b8"/>
</svg>`

/** Format currency counts compactly (e.g. 999, 1.2k, 12k, 1.4m). */
export function formatCompactCurrency(value: number): string {
  const n = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
  if (n < 1000) return String(n)
  if (n < 999_500) {
    const k = n / 1000
    const rounded = k < 10 ? Math.round(k * 10) / 10 : Math.round(k)
    if (rounded >= 1000) return '1m'
    return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)}k`
  }
  const m = n / 1_000_000
  const rounded = m < 10 ? Math.round(m * 10) / 10 : Math.round(m)
  return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)}m`
}

function toRect(from?: Element | DOMRect | { x: number; y: number } | null): CurrencyEarnedDetail['rect'] {
  if (!from) return null
  if (from instanceof Element) {
    const r = from.getBoundingClientRect()
    return r.width || r.height ? { left: r.left, top: r.top, width: r.width, height: r.height } : null
  }
  if ('left' in from && 'top' in from) {
    return { left: from.left, top: from.top, width: from.width, height: from.height }
  }
  return { left: from.x, top: from.y, width: 0, height: 0 }
}

/** Notify the top-right currency counter that currency was earned at a screen spot. */
export function emitCurrencyEarned(
  currency: Currency,
  amount: number,
  from?: Element | DOMRect | { x: number; y: number } | null,
): void {
  if (typeof window === 'undefined' || !Number.isFinite(amount) || amount <= 0) return
  window.dispatchEvent(new CustomEvent<CurrencyEarnedDetail>(CURRENCY_EARNED_EVENT, {
    detail: { currency, amount, rect: toRect(from) },
  }))
}

interface AuthSnapshot {
  configured: boolean
  loading: boolean
  user: unknown | null
}

type SubscribeAuthFn = (fn: (state: AuthSnapshot) => void) => () => void
type SignInFn = () => Promise<void>

export interface CurrencyCounterOptions {
  variant?: 'island' | 'cottage'
  onOpen?: () => void
}

export interface CurrencyCounterHandle {
  readonly isOpen: boolean
  close: (refocus?: boolean) => void
  /** Pearls belong to the fishing game, so the counter only shows them at the pond. */
  showPearls: (on: boolean) => void
  connectAuth: (subscribeAuth: SubscribeAuthFn, signIn: SignInFn) => void
  dispose: () => void
}

const POP_DURATION_MS = 460
const COUNT_DURATION_MS = 520
const MAX_FLYING = 5
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function flyingCountFor(amount: number): number {
  if (amount >= 100) return MAX_FLYING
  if (amount >= 25) return 4
  if (amount >= 8) return 3
  if (amount >= 2) return 2
  return 1
}

function isCalm(): boolean {
  return prefersReducedMotion() || detectQuality().tier === 'low'
}

/**
 * Top-right starlights counter for the island and the cottage (task 104), joined by pearls at the pond.
 * Signed out it's greyed, and opens a prompt to save your progress by signing in.
 * Mounts immediately from the local save with zero Firebase imports; deferred Auth
 * attaches later through `connectAuth`, or lazily on click if tapped first.
 */
export function mountCurrencyCounter(root: HTMLElement, options: CurrencyCounterOptions = {}): CurrencyCounterHandle {
  root.classList.add('currency-host')
  if (options.variant === 'cottage') root.classList.add('currency-host-cottage')

  const initialSave = getSave()
  let authAttached = false
  let authConfigured = true
  let authLoading = false
  let signedIn = false
  let busy = false
  let open = false
  let pearlsShown = false
  let note = ''
  let noteTimer = 0
  let authUnsub: (() => void) | null = null
  let signInFn: SignInFn | null = null
  let lastOwner = getSaveOwner()

  const target: Record<Currency, number> = {
    pearls: initialSave.wallet.pearls,
    starlights: initialSave.wallet.starlights,
  }
  const displayed: Record<Currency, number> = { ...target }
  const countTimers: Record<Currency, number> = { pearls: 0, starlights: 0 }

  root.innerHTML = `<button type="button" class="currency-pill" data-currency-toggle data-state="guest" aria-label="">
    <span class="cc-entry" data-currency-entry="pearls" data-pond-only hidden>
      <span class="cc-icon-wrap" data-currency-icon="pearls">${PEARL_ICON_SVG}</span>
      <span class="cc-amount" data-currency-amount="pearls" aria-hidden="true">${formatCompactCurrency(target.pearls)}</span>
    </span>
    <span class="cc-entry" data-currency-entry="starlights">
      <span class="cc-icon-wrap" data-currency-icon="starlights">${STARLIGHT_ICON_SVG}</span>
      <span class="cc-amount" data-currency-amount="starlights" aria-hidden="true">${formatCompactCurrency(target.starlights)}</span>
    </span>
  </button>
  <p class="currency-note" role="status" aria-live="polite" hidden></p>
  <section id="currency-panel" class="currency-panel" role="region" tabindex="-1" hidden>
    <div data-currency-guest>
      <h2 class="currency-title">${escape(words.guestPrompt.title)}</h2>
      <p class="currency-prompt" data-currency-prompt></p>
      <button type="button" class="currency-leaderboard-btn currency-sign-in" data-currency-sign-in>${escape(words.guestPrompt.signIn)}</button>
      <button type="button" class="currency-leaderboard-btn currency-not-now" data-currency-not-now>${escape(words.guestPrompt.notNow)}</button>
    </div>
    <div data-currency-wallet hidden>
      <p class="currency-kicker">${escape(words.panelKicker)}</p>
      <h2 class="currency-title" data-currency-title></h2>
      <dl class="currency-balances">
        <div class="currency-row" data-pond-only hidden>
          <dt>${PEARL_ICON_SVG}<span>${escape(words.pearls)}</span></dt>
          <dd data-currency-exact="pearls">${target.pearls.toLocaleString('en-US')}</dd>
        </div>
        <div class="currency-row">
          <dt>${STARLIGHT_ICON_SVG}<span>${escape(words.starlights)}</span></dt>
          <dd data-currency-exact="starlights">${target.starlights.toLocaleString('en-US')}</dd>
        </div>
      </dl>
      <div class="currency-sources" data-currency-sources>
        <h3 data-pond-only hidden>${escape(words.sourcesHeading)}</h3>
        <p data-pond-only hidden>${escape(words.pearlsSource)}</p>
        <h4 class="currency-subhead">${escape(words.starlightsHeading)}</h4>
        <ul class="currency-source-list">
          <li>${escape(words.starlightSources.daily(ECONOMY.dailyStarlights, Math.round(ECONOMY.dailyVisitDelayMs / 1000)))}</li>
          <li>${escape(words.starlightSources.stars(ECONOMY.starStarlights, ECONOMY.starMaxPerDay))}</li>
          <li>${escape(words.starlightSources.starbits(ECONOMY.starbitsStarlights))}</li>
          <li>${escape(words.starlightSources.presents(ECONOMY.presentStarlights, ECONOMY.presentMaxPerDay))}</li>
          <li>${escape(words.starlightSources.cottage(ECONOMY.cottageStarlights, ECONOMY.cottageDailyCap))}</li>
          <li>${escape(words.starlightSources.chess(ECONOMY.chessStarlights.won, ECONOMY.chessStarlights.drawn, ECONOMY.chessStarlights.lost))}</li>
          <li>${escape(words.starlightSources.fishing(ECONOMY.fishingFirstCatchStarlights[2], ECONOMY.fishingFirstCatchStarlights[6], ECONOMY.fishingDailyFirstCatchStarlights))}</li>
          <li data-pond-only hidden>${escape(words.starlightSources.exchange(ECONOMY.pearlExchangeRate))}</li>
        </ul>
      </div>
      <button type="button" class="currency-leaderboard-btn" data-currency-leaderboards aria-haspopup="dialog">${escape(words.leaderboards)}</button>
      <p class="currency-fine">${escape(words.noTopUp)}</p>
    </div>
  </section>`

  const pill = root.querySelector<HTMLButtonElement>('[data-currency-toggle]')!
  const panel = root.querySelector<HTMLElement>('#currency-panel')!
  const noteEl = root.querySelector<HTMLElement>('.currency-note')!
  const guestPrompt = root.querySelector<HTMLElement>('[data-currency-guest]')!
  const promptText = root.querySelector<HTMLElement>('[data-currency-prompt]')!
  const guestSignIn = root.querySelector<HTMLButtonElement>('[data-currency-sign-in]')!
  const wallet = root.querySelector<HTMLElement>('[data-currency-wallet]')!
  const walletTitle = root.querySelector<HTMLElement>('[data-currency-title]')!
  const pondOnly = root.querySelectorAll<HTMLElement>('[data-pond-only]')
  const entryEls: Record<Currency, HTMLElement> = {
    pearls: root.querySelector<HTMLElement>('[data-currency-entry="pearls"]')!,
    starlights: root.querySelector<HTMLElement>('[data-currency-entry="starlights"]')!,
  }
  const iconEls: Record<Currency, HTMLElement> = {
    pearls: root.querySelector<HTMLElement>('[data-currency-icon="pearls"]')!,
    starlights: root.querySelector<HTMLElement>('[data-currency-icon="starlights"]')!,
  }
  const amountEls: Record<Currency, HTMLElement> = {
    pearls: root.querySelector<HTMLElement>('[data-currency-amount="pearls"]')!,
    starlights: root.querySelector<HTMLElement>('[data-currency-amount="starlights"]')!,
  }
  const exactEls: Record<Currency, HTMLElement> = {
    pearls: root.querySelector<HTMLElement>('[data-currency-exact="pearls"]')!,
    starlights: root.querySelector<HTMLElement>('[data-currency-exact="starlights"]')!,
  }

  const syncAriaAndState = () => {
    const pExact = target.pearls.toLocaleString('en-US')
    const sExact = target.starlights.toLocaleString('en-US')
    const title = pearlsShown ? words.pondTitle : words.panelTitle
    pill.dataset.state = signedIn ? 'signed-in' : 'guest'
    pill.title = signedIn ? words.signedInTitle(title) : words.guestPrompt.title
    pill.setAttribute('aria-label', words.walletLabel(sExact, pearlsShown ? pExact : null, signedIn))
    pill.setAttribute('aria-haspopup', 'true')
    pill.setAttribute('aria-expanded', String(open))
    pill.setAttribute('aria-controls', panel.id)
    panel.setAttribute('aria-label', signedIn ? title : words.guestPrompt.title)
    walletTitle.textContent = title
    wallet.hidden = !signedIn
    guestPrompt.hidden = signedIn
    guestSignIn.hidden = !authConfigured
    promptText.textContent = authConfigured ? words.guestPrompt.body : words.signInUnavailable
    if (busy) pill.setAttribute('aria-busy', 'true')
    else pill.removeAttribute('aria-busy')
    exactEls.pearls.textContent = pExact
    exactEls.starlights.textContent = sExact
  }

  const setNote = (message: string, autoClearMs = 4500) => {
    window.clearTimeout(noteTimer)
    note = message
    if (!note) {
      noteEl.hidden = true
      noteEl.textContent = ''
      return
    }
    noteEl.hidden = false
    noteEl.textContent = ''
    requestAnimationFrame(() => {
      if (note === message) noteEl.textContent = message
    })
    if (autoClearMs > 0) {
      noteTimer = window.setTimeout(() => {
        if (note === message) setNote('', 0)
      }, autoClearMs)
    }
  }

  const pulseEntry = (currency: Currency) => {
    if (!signedIn || isCalm()) return
    const el = entryEls[currency]
    el.classList.remove('cc-pop')
    void el.offsetWidth
    el.classList.add('cc-pop')
    window.setTimeout(() => el.classList.remove('cc-pop'), POP_DURATION_MS)
  }

  const cancelCount = (currency: Currency) => {
    if (countTimers[currency]) {
      window.cancelAnimationFrame(countTimers[currency])
      countTimers[currency] = 0
    }
  }

  const animateAmount = (currency: Currency, from: number, to: number) => {
    cancelCount(currency)
    if (!signedIn || isCalm() || from === to) {
      displayed[currency] = to
      amountEls[currency].textContent = formatCompactCurrency(to)
      return
    }
    if (to > from) pulseEntry(currency)
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / COUNT_DURATION_MS)
      const eased = 1 - (1 - t) ** 3
      const value = Math.round(from + (to - from) * eased)
      displayed[currency] = value
      amountEls[currency].textContent = formatCompactCurrency(value)
      if (t < 1) countTimers[currency] = window.requestAnimationFrame(step)
      else countTimers[currency] = 0
    }
    countTimers[currency] = window.requestAnimationFrame(step)
  }

  const applySave = (save: Save, snap: boolean) => {
    const owner = getSaveOwner()
    const ownerChanged = owner !== lastOwner
    lastOwner = owner
    const shouldSnap = snap || ownerChanged || !signedIn
    for (const key of ['pearls', 'starlights'] as const) {
      const next = save.wallet[key]
      const prev = target[key]
      target[key] = next
      if (shouldSnap) {
        cancelCount(key)
        displayed[key] = next
        amountEls[key].textContent = formatCompactCurrency(next)
      } else if (next !== prev) {
        animateAmount(key, displayed[key], next)
      }
    }
    syncAriaAndState()
  }

  const setOpen = (next: boolean, refocus = false, focusPanel = false) => {
    if (open === next) return
    open = next
    panel.hidden = !open
    if (open) {
      setNote('', 0)
      options.onOpen?.()
      window.dispatchEvent(new CustomEvent('hud-popover-open', { detail: root }))
      if (focusPanel) panel.focus({ preventScroll: true })
    } else if (refocus) {
      pill.focus({ preventScroll: true })
    }
    syncAriaAndState()
  }

  const showPearls = (on: boolean) => {
    if (on === pearlsShown) return
    pearlsShown = on
    for (const el of pondOnly) el.hidden = !on
    syncAriaAndState()
  }

  const flyCurrency = (detail: CurrencyEarnedDetail) => {
    if (!detail || detail.amount <= 0 || isCalm() || !signedIn) return
    const targetRect = iconEls[detail.currency].getBoundingClientRect()
    if (!targetRect.width || !targetRect.height) return
    const endX = targetRect.left + targetRect.width / 2
    const endY = targetRect.top + targetRect.height / 2
    const startRect = detail.rect
    const startX = startRect ? startRect.left + startRect.width / 2 : window.innerWidth / 2
    const startY = startRect ? startRect.top + startRect.height / 2 : window.innerHeight * 0.56
    const count = flyingCountFor(detail.amount)
    const iconSvg = detail.currency === 'pearls' ? PEARL_ICON_SVG : STARLIGHT_ICON_SVG

    for (let i = 0; i < count; i++) {
      const sprite = document.createElement('span')
      sprite.className = `cc-flying cc-flying-${detail.currency}`
      sprite.setAttribute('aria-hidden', 'true')
      sprite.innerHTML = iconSvg
      const spreadX = (i - (count - 1) / 2) * 18
      const spreadY = ((i % 2) * 2 - 1) * 10
      const ox = startX + spreadX
      const oy = startY + spreadY
      const midX = (ox + endX) / 2 - 26 + spreadX * 0.5
      const midY = Math.min(oy, endY) - 48 - i * 8
      sprite.style.left = `${ox}px`
      sprite.style.top = `${oy}px`
      document.body.append(sprite)
      const dx = endX - ox
      const dy = endY - oy
      const mx = midX - ox
      const my = midY - oy
      const anim = sprite.animate([
        { transform: 'translate(-50%, -50%) scale(0.55)', opacity: 0, offset: 0 },
        { transform: 'translate(-50%, -50%) scale(1.12)', opacity: 1, offset: 0.14 },
        { transform: `translate(calc(-50% + ${mx}px), calc(-50% + ${my}px)) scale(1.05)`, opacity: 1, offset: 0.56 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.62)`, opacity: 0.25, offset: 1 },
      ], {
        duration: 560,
        delay: i * 55,
        easing: 'cubic-bezier(0.22, 0.72, 0.26, 1)',
        fill: 'both',
      })
      void anim.finished.then(() => {
        sprite.remove()
        if (i === count - 1) pulseEntry(detail.currency)
      }).catch(() => sprite.remove())
    }
  }

  const triggerSignIn = async () => {
    if (busy) return
    if (authAttached && !authConfigured) {
      setNote(words.signInUnavailable)
      return
    }
    busy = true
    setNote('', 0)
    syncAriaAndState()
    try {
      if (!signInFn) {
        const authMod = await import('./auth')
        if (!authAttached) connectAuth(authMod.subscribeAuth, authMod.signInWithGoogle)
        const { initSaveSync } = await import('./save')
        initSaveSync(authMod.subscribeAuth)
        signInFn = authMod.signInWithGoogle
      }
      await signInFn()
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String((error as { code: string }).code) : ''
      if (!/popup-closed-by-user/i.test(code)) {
        setNote(authAttached && !authConfigured ? words.signInUnavailable : words.signInError)
      }
    } finally {
      busy = false
      syncAriaAndState()
    }
  }

  const connectAuth = (subscribeAuth: SubscribeAuthFn, signIn: SignInFn) => {
    if (authAttached) return
    authAttached = true
    signInFn = signIn
    authUnsub = subscribeAuth((state) => {
      authConfigured = state.configured
      authLoading = state.loading
      const nextSignedIn = !state.loading && Boolean(state.user)
      if (nextSignedIn !== signedIn) {
        signedIn = nextSignedIn
        if (signedIn && note) setNote('', 0)
        // Re-sync cleanly once Auth settles without falsely celebrating a sign-in swap as earned currency.
        applySave(getSave(), true)
      } else if (!authLoading) {
        syncAriaAndState()
      }
    })
  }

  const onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement
    if (target.closest('[data-currency-toggle]')) {
      setOpen(!open, false, open === false && event.detail === 0)
    } else if (target.closest('[data-currency-sign-in]')) {
      setOpen(false, true)
      void triggerSignIn()
    } else if (target.closest('[data-currency-not-now]')) {
      setOpen(false, true)
    } else {
      const button = target.closest<HTMLElement>('[data-currency-leaderboards]')
      if (!button) return
      void import('./leaderboards').then(({ openLeaderboards }) => {
        if (!open || !button.isConnected) return
        setOpen(false)
        openLeaderboards(pill, { pearls: pearlsShown })
      }).catch(() => { setOpen(false, true); setNote(leaderboardsWords.error) })
    }
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false, true)
      return
    }
    if (event.key === 'ArrowDown' && event.target === pill) {
      event.preventDefault()
      setOpen(true, false, true)
    }
  }

  const onFocusOut = (event: FocusEvent) => {
    if (!open) return
    const next = event.relatedTarget as Node | null
    if (next && root.contains(next)) return
    // Delay slightly so clicks on inner elements don't race before focus settles.
    window.setTimeout(() => {
      if (open && !root.contains(document.activeElement)) setOpen(false, false)
    }, 0)
  }

  const onPointerDown = (event: PointerEvent) => {
    if (open && !root.contains(event.target as Node)) setOpen(false, false)
  }

  const onSiblingOpen = (event: Event) => {
    if (open && (event as CustomEvent<HTMLElement>).detail !== root) setOpen(false, false)
  }

  const onEarned = (event: Event) => {
    flyCurrency((event as CustomEvent<CurrencyEarnedDetail>).detail)
  }

  const onSave = () => applySave(getSave(), false)

  root.addEventListener('click', onClick)
  root.addEventListener('keydown', onKeyDown)
  root.addEventListener('focusout', onFocusOut)
  document.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('hud-popover-open', onSiblingOpen)
  window.addEventListener(CURRENCY_EARNED_EVENT, onEarned)
  window.addEventListener(SAVE_CHANGED_EVENT, onSave)

  syncAriaAndState()

  return {
    get isOpen() { return open },
    close: (refocus = true) => setOpen(false, refocus),
    showPearls,
    connectAuth,
    dispose: () => {
      cancelCount('pearls')
      cancelCount('starlights')
      window.clearTimeout(noteTimer)
      authUnsub?.()
      root.removeEventListener('click', onClick)
      root.removeEventListener('keydown', onKeyDown)
      root.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('hud-popover-open', onSiblingOpen)
      window.removeEventListener(CURRENCY_EARNED_EVENT, onEarned)
      window.removeEventListener(SAVE_CHANGED_EVENT, onSave)
      root.replaceChildren()
    },
  }
}
