/**
 * Everyday starlight rewards (task 105):
 * - Daily gift 10 s into a visible visit to the island or the cottage.
 * - One starlight per full active visible minute in the cottage (up to 60/day, server checks >= 55 s gap).
 * - Shared celebration toast & flying stars into the top-right currency counter.
 * Firebase-free: Auth attaches later through `connectAuth`.
 */
import './starlights.css'
import { currencyWords as words } from '../content'
import { detectQuality } from '../core/quality'
import { prefersReducedMotion } from '../core/settings'
import { PEARL_ICON_SVG, STARLIGHT_ICON_SVG, emitCurrencyEarned } from './currencyCounter'
import { ECONOMY, cottageProgress, lastDailyClaimAt, localDateKey, type Currency } from './economy'
import { act, getSave, getSaveOwner, isSaveHydrated } from './save'

export interface StarlightRewardOptions {
  page: 'island' | 'cottage'
  /** Return false while an intro splash or doorway transition hides the scene. */
  canClaim?: () => boolean
}

interface AuthSnapshot {
  configured: boolean
  loading: boolean
  user: unknown | null
}

type SubscribeAuthFn = (fn: (state: AuthSnapshot) => void) => () => void

export interface StarlightRewardsHandle {
  connectAuth: (subscribeAuth: SubscribeAuthFn) => void
  dispose: () => void
}

interface CelebrationItem {
  currency: Currency
  amount: number
  reason: string
  from?: Element | DOMRect | { x: number; y: number } | null
  flown?: boolean
}

const TICK_MS = 1000
const MAX_STEP_MS = 1500
const AUTH_FALLBACK_MS = 4000
const TOAST_SHOW_MS = 3800
const TOAST_FADE_MS = 320
const MOVE_THROTTLE_MS = 5000

const queue: CelebrationItem[] = []
let toastEl: HTMLElement | null = null
let srEl: HTMLElement | null = null
let amountEl: HTMLElement | null = null
let iconEl: HTMLElement | null = null
let labelEl: HTMLElement | null = null
let showing = false
let hideTimer = 0
let nextTimer = 0
let pageVariant: 'island' | 'cottage' = 'island'

function isGuestView(): boolean {
  const pill = document.querySelector<HTMLElement>('[data-currency-toggle]')
  if (pill) return pill.dataset.state !== 'signed-in'
  return !getSaveOwner()
}

function ensureToast(): HTMLElement {
  if (toastEl && toastEl.isConnected) return toastEl
  const el = document.createElement('div')
  el.className = 'starlight-toast'
  if (pageVariant === 'cottage') el.classList.add('starlight-toast-cottage')
  el.hidden = true
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML = `<span class="starlight-toast-amount"></span>
    <span class="starlight-toast-icon">${STARLIGHT_ICON_SVG}</span>
    <span class="starlight-toast-label"></span>`
  document.body.append(el)

  const sr = document.createElement('p')
  sr.className = 'visually-hidden'
  sr.setAttribute('role', 'status')
  sr.setAttribute('aria-live', 'polite')
  sr.setAttribute('aria-atomic', 'true')
  document.body.append(sr)

  toastEl = el
  srEl = sr
  amountEl = el.querySelector<HTMLElement>('.starlight-toast-amount')
  iconEl = el.querySelector<HTMLElement>('.starlight-toast-icon')
  labelEl = el.querySelector<HTMLElement>('.starlight-toast-label')
  return el
}

function pumpQueue() {
  if (showing || !queue.length || typeof document === 'undefined') return
  showing = true
  const item = queue.shift()!
  const el = ensureToast()
  const guest = isGuestView()
  const calm = prefersReducedMotion() || detectQuality().tier === 'low'

  el.classList.toggle('starlight-toast-cottage', pageVariant === 'cottage')
  el.classList.toggle('starlight-toast-pearl', item.currency === 'pearls')
  el.dataset.state = guest ? 'guest' : 'signed-in'
  el.dataset.currency = item.currency
  el.dataset.starlightReason = item.reason
  if (iconEl) iconEl.innerHTML = item.currency === 'pearls' ? PEARL_ICON_SVG : STARLIGHT_ICON_SVG
  if (amountEl) amountEl.textContent = `+${item.amount}`
  if (labelEl) labelEl.textContent = item.reason
  el.hidden = false
  if (srEl) {
    srEl.textContent = ''
    requestAnimationFrame(() => {
      if (srEl) srEl.textContent = words.celebrations.announcement(item.currency, item.amount, item.reason)
    })
  }
  if (calm) {
    el.classList.add('show')
  } else {
    void el.offsetWidth
    el.classList.add('show')
  }

  // Icons fly into the top-right counter for signed-in visitors (currencyCounter skips calm/reduced motion).
  if (!guest && !item.flown) {
    emitCurrencyEarned(item.currency, item.amount, item.from ?? el)
  }

  window.clearTimeout(hideTimer)
  window.clearTimeout(nextTimer)
  hideTimer = window.setTimeout(() => {
    el.classList.remove('show')
    nextTimer = window.setTimeout(() => {
      el.hidden = true
      showing = false
      pumpQueue()
    }, calm ? 0 : TOAST_FADE_MS)
  }, TOAST_SHOW_MS)
}

/** Show the small celebration pill and fly currency icons into the counter when signed in. */
function celebrateCurrency(
  currency: Currency,
  amount: number,
  reason: string,
  from?: Element | DOMRect | { x: number; y: number } | null,
  flown = false,
): void {
  if (typeof window === 'undefined' || !Number.isFinite(amount) || amount <= 0) return
  queue.push({ currency, amount: Math.floor(amount), reason, from, flown })
  if (queue.length > 6) queue.splice(0, queue.length - 6)
  pumpQueue()
}

/** Show the small starlight celebration pill and fly stars into the counter when signed in. */
export function celebrateStarlights(
  amount: number,
  reason: string,
  from?: Element | DOMRect | { x: number; y: number } | null,
): void {
  celebrateCurrency('starlights', amount, reason, from)
}

/** Fly the reward from the scene immediately, even when an earlier toast is still showing. */
export function celebrateCollectible(currency: Currency, amount: number, reason: string, from: { x: number; y: number }): void {
  emitCurrencyEarned(currency, amount, from, { includeGuests: true })
  celebrateCurrency(currency, amount, reason, from, true)
}

/** Track daily visit starlights (island & cottage) and active cottage minute starlights. */
export function mountStarlightRewards(options: StarlightRewardOptions): StarlightRewardsHandle {
  pageVariant = options.page
  let authAttached = false
  let authSettled = false
  let authUnsub: (() => void) | null = null
  let mountedAt = Date.now()
  let lastTickAt = mountedAt
  let trackedDay = localDateKey(mountedAt)
  let dailyVisibleMs = 0
  let dailyAttemptedKey = ''
  let lastInteractionAt = mountedAt
  let lastMoveAt = 0
  let cottageActiveMs = 0
  let lastOwner = getSaveOwner()

  const canCheckNow = (now: number): boolean => {
    if (options.canClaim && !options.canClaim()) return false
    if (document.querySelector('dialog.save-choice[open]')) return false
    if (!authSettled) {
      if (authAttached) return false
      if (now - mountedAt < AUTH_FALLBACK_MS) return false
    }
    return isSaveHydrated()
  }

  const noteActivity = () => {
    lastInteractionAt = Date.now()
  }

  const noteMove = () => {
    const now = Date.now()
    if (now - lastMoveAt < MOVE_THROTTLE_MS) return
    lastMoveAt = now
    lastInteractionAt = now
  }

  const onVisibility = () => {
    lastTickAt = Date.now()
  }

  const step = () => {
    const now = Date.now()
    const dt = Math.min(MAX_STEP_MS, Math.max(0, now - lastTickAt))
    lastTickAt = now

    const owner = getSaveOwner()
    if (owner !== lastOwner) {
      lastOwner = owner
      dailyAttemptedKey = ''
      // Wait for the newly signed-in account's save to hydrate before checking claims.
      if (owner && !isSaveHydrated()) return
    }

    const today = localDateKey(now)
    if (today !== trackedDay) {
      trackedDay = today
      dailyVisibleMs = 0
      dailyAttemptedKey = ''
    }

    if (document.visibilityState !== 'visible') return
    if (options.canClaim && !options.canClaim()) return

    // 1. Daily visit gift: 10 s of visible time on a new local day (enforcing >= 20 h gap).
    dailyVisibleMs = Math.min(ECONOMY.dailyVisitDelayMs, dailyVisibleMs + dt)
    const dailyKey = `daily:${today}`
    if (dailyVisibleMs >= ECONOMY.dailyVisitDelayMs && dailyAttemptedKey !== `${owner ?? 'guest'}:${dailyKey}` && canCheckNow(now)) {
      const save = getSave()
      if (Object.hasOwn(save.claims, dailyKey)) {
        dailyAttemptedKey = `${owner ?? 'guest'}:${dailyKey}`
      } else {
        const lastDaily = lastDailyClaimAt(save)
        if (lastDaily === 0 || now - lastDaily >= ECONOMY.dailyMinIntervalMs) {
          dailyAttemptedKey = `${owner ?? 'guest'}:${dailyKey}`
          const res = act({ type: 'claim', key: dailyKey })
          if (res.ok && res.delta.starlights) {
            celebrateStarlights(res.delta.starlights, words.celebrations.dailyStarlights)
          }
        }
      }
    }

    // 2. Cottage active minutes: 1 starlight per full active minute (cap 60/day, server checks >= 55 s gap).
    if (options.page === 'cottage') {
      const isActive = now - lastInteractionAt <= ECONOMY.cottageActiveWindowMs
      if (isActive) {
        cottageActiveMs = Math.min(60_000, cottageActiveMs + dt)
      }
      if (cottageActiveMs >= 60_000 && canCheckNow(now)) {
        const save = getSave()
        const progress = cottageProgress(save, today)
        if (progress.count >= ECONOMY.cottageDailyCap) {
          cottageActiveMs = 0
        } else if (progress.lastAt === 0 || now - progress.lastAt >= ECONOMY.cottageMinIntervalMs) {
          cottageActiveMs = 0
          const res = act({ type: 'claim', key: `cottage:${today}` })
          if (res.ok && res.delta.starlights) {
            celebrateStarlights(res.delta.starlights, words.celebrations.cottageMinute)
          }
        }
      }
    }
  }

  const timer = window.setInterval(step, TICK_MS)
  document.addEventListener('visibilitychange', onVisibility)

  const passiveOpts: AddEventListenerOptions = { passive: true }
  if (options.page === 'cottage') {
    window.addEventListener('pointerdown', noteActivity, passiveOpts)
    window.addEventListener('pointermove', noteMove, passiveOpts)
    window.addEventListener('keydown', noteActivity, passiveOpts)
    window.addEventListener('wheel', noteActivity, passiveOpts)
    window.addEventListener('touchstart', noteActivity, passiveOpts)
    window.addEventListener('scroll', noteActivity, passiveOpts)
  }

  const connectAuth = (subscribeAuth: SubscribeAuthFn) => {
    if (authAttached) return
    authAttached = true
    authUnsub = subscribeAuth((state) => {
      authSettled = !state.loading
    })
  }

  return {
    connectAuth,
    dispose: () => {
      window.clearInterval(timer)
      authUnsub?.()
      document.removeEventListener('visibilitychange', onVisibility)
      if (options.page === 'cottage') {
        window.removeEventListener('pointerdown', noteActivity)
        window.removeEventListener('pointermove', noteMove)
        window.removeEventListener('keydown', noteActivity)
        window.removeEventListener('wheel', noteActivity)
        window.removeEventListener('touchstart', noteActivity)
        window.removeEventListener('scroll', noteActivity)
      }
    },
  }
}
