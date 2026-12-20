import './islandProfile.css'
import { islandProfileWords as words } from '../content'
import { detectQuality } from '../core/quality'
import { prefersReducedMotion } from '../core/settings'
import { FISH_IDS } from '../fishing/saveCatalogue'
import { getAuthState, signInWithGoogle, signOutAccount, subscribeAuth } from './auth'
import { isSafeAvatarUrl } from './avatarUrl'
import { PEARL_ICON_SVG, STARLIGHT_ICON_SVG, formatCompactCurrency } from './currencyCounter'
import { readDiscoveries } from './discoveries'
import { getSave, initSaveSync, subscribeSave, subscribeSaveStatus, type SaveSyncStatus } from './save'

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const FISH_TOTAL = FISH_IDS.length
const OPEN_FLIP_MS = 360
const OPEN_PANEL_MS = 300
const CLOSE_FLIP_MS = 280
const CLOSE_PANEL_MS = 210
const REDUCED_FADE_MS = 160
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'
const EASE_IN = 'cubic-bezier(0.32, 0, 0.25, 1)'

const PERSON_SVG = `<svg class="ip-person-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5c1.5-3.4 4.2-5 7-5s5.5 1.6 7 5"/></svg>`
const CHEVRON_SVG = `<svg class="ip-chevron-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 9.5 12 15l5.5-5.5"/></svg>`
const FISH_SVG = `<svg class="ip-stat-svg ip-stat-fish" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 12c2.2-3.7 5.7-5.5 9.2-5.5 3.2 0 5.5 1.8 6.9 5.5-1.4 3.7-3.7 5.5-6.9 5.5-3.5 0-7-1.8-9.2-5.5Z"/><path d="M4.8 12 2 8.7v6.6L4.8 12Z"/><circle cx="16.4" cy="11.1" r="1" fill="currentColor" stroke="none"/></svg>`
const CHESS_SVG = `<svg class="ip-stat-svg ip-stat-chess" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 18.5h13M7 15.5l1-6.5 4 3.2 4-3.2 1 6.5H7Z"/><circle cx="8" cy="7.5" r="1.15"/><circle cx="12" cy="5.5" r="1.15"/><circle cx="16" cy="7.5" r="1.15"/></svg>`
const SECRET_SVG = `<svg class="ip-stat-svg ip-stat-secret" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4 14.3 9l6 .4-4.6 3.9 1.4 5.9-5.1-3.2-5.1 3.2 1.4-5.9L3.7 9.4l6-.4L12 3.4Z"/></svg>`
const TROPHY_SVG = `<svg class="ip-sc-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5.5a2 2 0 0 0 0 4H8M16 6h2.5a2 2 0 0 1 0 4H16"/><path d="M12 13v4M8.5 20h7M10 17h4"/></svg>`
const SHACK_SVG = `<svg class="ip-sc-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.5 12 4.5l8.5 7"/><path d="M6 10.5V19h12v-8.5"/><path d="M9.5 15c1.1-1.3 2.5-1.9 3.8-1.9s2.4.6 3.2 1.9c-.8 1.3-1.9 1.9-3.2 1.9s-2.7-.6-3.8-1.9Z"/></svg>`
const SLIDERS_SVG = `<svg class="ip-sc-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 3v2.4M12 18.6V21M21 12h-2.4M5.4 12H3M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7M18.4 18.4l-1.7-1.7M7.3 7.3 5.6 5.6"/></svg>`
const CAMERA_SVG = `<svg class="ip-sc-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A2 2 0 0 1 6 6.5h2l1.4-2h5.2l1.4 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8.5Z"/><circle cx="12" cy="12.7" r="3.2"/></svg>`
const FORUM_SVG = `<svg class="ip-sc-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4.2 3.2c-.5.4-1.3 0-1.3-.6v-12.6Z"/><path d="M8.5 9.5h7M8.5 12.8h4.5"/></svg>`
const SIGNOUT_SVG = `<svg class="ip-sc-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h4"/><path d="M10 12h9.5M16 8.5 19.5 12 16 15.5"/></svg>`
const GOOGLE_G_SVG = `<svg class="ip-google-g" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.46Z"/><path fill="#34A853" d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.56c-.92.62-2.09.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H2.85v2.64A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.26 13.73A6 6 0 0 1 5.95 12c0-.6.11-1.18.31-1.73V7.63H2.85a10 10 0 0 0 0 8.74l3.41-2.64Z"/><path fill="#EA4335" d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.98 14.76 2 12 2a10 10 0 0 0-9.15 5.63l3.41 2.64c.81-2.42 3.07-4.22 5.74-4.22Z"/></svg>`
const CHECK_CLOUD_SVG = `<svg class="ip-perk-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 18h10.8a3.7 3.7 0 0 0 .5-7.3A5.3 5.3 0 0 0 7.7 9.4 4.2 4.2 0 0 0 6.5 18Z"/><path d="m9.5 13.2 1.8 1.8 3.4-3.6"/></svg>`

export interface IslandProfileAccountOptions {
  section?: 'settings' | 'account'
  focusAvatar?: boolean
}

export interface IslandProfileOptions {
  variant?: 'island' | 'cottage'
  /** Open the account/settings overlay in place instead of navigating to /account/. */
  onOpenAccount?: (trigger: HTMLElement | null, opts?: IslandProfileAccountOptions) => void
  /** Jump to the fishing view and open the tackle shack. */
  onOpenTackleShack?: (trigger: HTMLElement | null) => void
}

function isCalm(): boolean {
  return prefersReducedMotion() || document.body.classList.contains('reduce-motion')
}

function isLowTier(): boolean {
  return detectQuality().tier === 'low'
}

function joinedSinceLabel(profileCreatedAt?: number, authCreationTime?: string): string {
  const candidates: number[] = []
  if (typeof profileCreatedAt === 'number' && Number.isFinite(profileCreatedAt) && profileCreatedAt > 0) {
    candidates.push(profileCreatedAt)
  }
  if (authCreationTime) {
    const parsed = Date.parse(authCreationTime)
    if (Number.isFinite(parsed) && parsed > 0) candidates.push(parsed)
  }
  if (!candidates.length) return ''
  const earliest = Math.min(...candidates)
  const monthYear = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date(earliest)).toLowerCase()
  return words.hereSince(monthYear)
}

function avatarMarkup(photo: string | null, signedIn: boolean, initial: string): string {
  if (isSafeAvatarUrl(photo)) {
    return `<img src="${escape(photo)}" alt="" referrerpolicy="no-referrer">`
  }
  if (signedIn) return `<span class="ip-initial" aria-hidden="true">${escape(initial)}</span>`
  return PERSON_SVG
}

function buildGhost(mediaEl: HTMLElement, rect: DOMRect, fallbackInitial: string, signedIn: boolean, isHero: boolean): HTMLElement {
  const ghost = document.createElement('div')
  ghost.className = `ip-flip-ghost${isHero ? ' is-to-hero' : ' is-to-bubble'}`
  if (document.body.classList.contains('night') && mediaEl.closest('.island-profile:not(.island-profile-cottage)')) {
    ghost.classList.add('is-night')
  }
  if (mediaEl.closest('.island-profile-cottage')) ghost.classList.add('is-cottage')
  ghost.setAttribute('aria-hidden', 'true')
  ghost.style.left = `${rect.left}px`
  ghost.style.top = `${rect.top}px`
  ghost.style.width = `${rect.width}px`
  ghost.style.height = `${rect.height}px`
  const img = mediaEl.querySelector('img')
  if (img && img.complete && img.naturalWidth > 0) {
    const clone = img.cloneNode(false) as HTMLImageElement
    clone.alt = ''
    ghost.append(clone)
  } else {
    ghost.innerHTML = signedIn
      ? `<span class="ip-initial">${escape(fallbackInitial)}</span>`
      : PERSON_SVG
  }
  return ghost
}

/** Mount after the scene loads to keep Firebase off the initial rendering path. */
export function mountIslandProfile(root: HTMLElement, opts: IslandProfileOptions = {}): () => void {
  initSaveSync(subscribeAuth)
  root.classList.add('island-profile')
  if (opts.variant === 'cottage') root.classList.add('island-profile-cottage')

  let open = false
  let busy = false
  let note = ''
  let sync: SaveSyncStatus = 'guest'
  let syncNotice = ''
  let brokenUrl: string | null = null
  let bubbleKey = ''
  let panelKey = ''
  let phase = 0
  let disposed = false
  let activeGhost: HTMLElement | null = null
  let activeAnims: Animation[] = []
  let activeGhostTimer = 0

  const accountHref = opts.onOpenAccount ? '#/account' : '/account/'
  const shackHref = opts.onOpenTackleShack ? '#/fishing?shack=1' : '/#/fishing?shack=1'

  root.innerHTML = `<button type="button" class="island-profile-bubble" data-profile-toggle aria-expanded="false" aria-controls="island-profile-panel">
    <span class="ip-bubble-avatar" data-bubble-avatar></span>
    <span class="ip-bubble-chevron" aria-hidden="true">${CHEVRON_SVG}</span>
  </button>
  <section id="island-profile-panel" class="island-profile-panel" hidden aria-label="${escape(words.panelLabel)}" data-mode="guest">
    <div class="ip-panel-body" data-profile-body></div>
  </section>`

  const toggleBtn = root.querySelector<HTMLButtonElement>('[data-profile-toggle]')!
  const bubbleAvatar = root.querySelector<HTMLElement>('[data-bubble-avatar]')!
  const panel = root.querySelector<HTMLElement>('#island-profile-panel')!
  const panelBody = root.querySelector<HTMLElement>('[data-profile-body]')!

  const clearMotion = () => {
    phase++
    window.clearTimeout(activeGhostTimer)
    activeGhostTimer = 0
    for (const anim of activeAnims) {
      try { anim.cancel() } catch { /* noop */ }
    }
    activeAnims = []
    activeGhost?.remove()
    activeGhost = null
    panel.classList.remove('is-flip-active')
    panel.style.opacity = ''
    panel.style.transform = ''
    root.classList.remove('is-returning')
  }

  const syncCalmClass = () => {
    root.classList.toggle('ip-calm', isCalm() || isLowTier())
  }

  const renderState = () => {
    if (disposed) return
    syncCalmClass()
    const auth = getAuthState()
    const user = auth.user
    const save = getSave()
    const signedIn = Boolean(user)
    const name = (user && (auth.profile?.displayName || user.displayName)) || words.defaultName
    const initial = name.trim().slice(0, 1).toUpperCase() || 'I'
    const rawPhoto = user ? (auth.profile ? auth.profile.avatarURL : user.photoURL) : null
    const photo = rawPhoto && rawPhoto !== brokenUrl ? rawPhoto : null
    const avatarHtml = avatarMarkup(photo, signedIn, initial)

    const { count: secretsCount, total: secretsTotal } = readDiscoveries(save)
    const fishSpecies = Object.keys(save.fishing.journal).length
    const starlights = save.wallet.starlights
    const pearls = save.wallet.pearls
    const chessWins = save.chess.won

    const label = user ? words.bubbleLabel(name) : words.bubbleGuestLabel
    toggleBtn.setAttribute('aria-label', label)
    toggleBtn.title = open ? words.bubbleCloseLabel : label
    toggleBtn.setAttribute('aria-expanded', String(open))
    toggleBtn.classList.toggle('is-open', open)
    root.classList.toggle('is-open', open)
    panel.dataset.mode = signedIn ? 'signed-in' : 'guest'

    if (avatarHtml !== bubbleKey) {
      bubbleKey = avatarHtml
      bubbleAvatar.innerHTML = avatarHtml
    }

    const active = panelBody.contains(document.activeElement) ? document.activeElement as HTMLElement : null
    const focusSel = active?.getAttribute('data-profile-shortcut')
      ? `[data-profile-shortcut="${active.getAttribute('data-profile-shortcut')}"]`
      : active?.hasAttribute('data-profile-account')
        ? '[data-profile-account]'
        : active?.hasAttribute('data-profile-auth')
          ? '[data-profile-auth]'
          : null

    let bodyMarkup: string
    if (signedIn && user) {
      const since = joinedSinceLabel(auth.profile?.createdAt, user.metadata?.creationTime)
      const syncTone = note ? 'error' : sync === 'offline' ? 'offline' : sync === 'saved' ? 'saved' : 'syncing'
      const syncLabel = note || syncNotice || (
        sync === 'saved' ? words.status.saved
          : sync === 'offline' ? words.status.offline
            : words.status.syncing
      )
      const showBanner = Boolean(note || sync === 'offline')
      const pExact = pearls.toLocaleString('en-US')
      const sExact = starlights.toLocaleString('en-US')
      const authDisabled = busy ? 'disabled' : ''
      const metaLine = since
        ? `<p class="ip-since"><span>${escape(since)}</span><span class="ip-dot-sep" aria-hidden="true">·</span><span class="ip-sync-chip" data-tone="${syncTone}" aria-hidden="true"><span class="ip-sync-dot"></span>${escape(sync === 'saved' ? words.status.saved : sync === 'offline' ? 'offline' : words.status.syncing)}</span></p>`
        : `<p class="ip-since"><span class="ip-sync-chip" data-tone="${syncTone}" aria-hidden="true"><span class="ip-sync-dot"></span>${escape(sync === 'saved' ? words.status.saved : sync === 'offline' ? 'offline' : words.status.syncing)}</span></p>`

      bodyMarkup = `
        <div class="ip-hero">
          <div class="ip-hero-aura" aria-hidden="true"></div>
          <span class="ip-sparkle ip-sp-1" aria-hidden="true">✦</span>
          <span class="ip-sparkle ip-sp-2" aria-hidden="true">✧</span>
          <span class="ip-sparkle ip-sp-3" aria-hidden="true">✦</span>
          <div class="ip-hero-ring">
            <div class="ip-hero-media" data-hero-media>${avatarHtml}</div>
          </div>
          <div class="ip-hero-meta" data-stagger>
            <h2 class="ip-name">${escape(name)}</h2>
            ${metaLine}
          </div>
        </div>
        ${showBanner ? `<p class="ip-status-banner" role="status" data-tone="${syncTone}">${escape(syncLabel)}</p>` : `<p class="ip-sr-only" role="status">${escape(syncLabel)}</p>`}
        <dl class="ip-stats" data-stagger aria-label="Island totals">
          <div class="ip-stat" title="${escape(words.stats.starlightsLabel(sExact))}" aria-label="${escape(words.stats.starlightsLabel(sExact))}">
            <dt>${STARLIGHT_ICON_SVG}<span>${escape(words.stats.starlights)}</span></dt>
            <dd>${formatCompactCurrency(starlights)}</dd>
          </div>
          <div class="ip-stat" title="${escape(words.stats.pearlsLabel(pExact))}" aria-label="${escape(words.stats.pearlsLabel(pExact))}">
            <dt>${PEARL_ICON_SVG}<span>${escape(words.stats.pearls)}</span></dt>
            <dd>${formatCompactCurrency(pearls)}</dd>
          </div>
          <div class="ip-stat" title="${escape(words.stats.speciesLabel(fishSpecies, FISH_TOTAL))}" aria-label="${escape(words.stats.speciesLabel(fishSpecies, FISH_TOTAL))}">
            <dt>${FISH_SVG}<span>${escape(words.stats.species)}</span></dt>
            <dd>${fishSpecies}<small>/${FISH_TOTAL}</small></dd>
          </div>
          <div class="ip-stat" title="${escape(words.stats.chessLabel(chessWins, save.chess.lost, save.chess.drawn))}" aria-label="${escape(words.stats.chessLabel(chessWins, save.chess.lost, save.chess.drawn))}">
            <dt>${CHESS_SVG}<span>${escape(words.stats.wins)}</span></dt>
            <dd>${chessWins}</dd>
          </div>
          <div class="ip-stat" title="${escape(words.stats.secretsLabel(secretsCount, secretsTotal))}" aria-label="${escape(words.stats.secretsLabel(secretsCount, secretsTotal))}">
            <dt>${SECRET_SVG}<span>${escape(words.stats.secrets)}</span></dt>
            <dd>${secretsCount}<small>/${secretsTotal}</small></dd>
          </div>
        </dl>
        <nav class="ip-shortcuts" data-stagger aria-label="Account shortcuts">
          <button type="button" class="ip-shortcut" data-profile-shortcut="leaderboards" aria-haspopup="dialog">
            ${TROPHY_SVG}<span>${escape(words.shortcuts.leaderboards)}</span>
          </button>
          <a class="ip-shortcut" href="${shackHref}" data-profile-shortcut="tackle-shack">
            ${SHACK_SVG}<span>${escape(words.shortcuts.tackleShack)}</span>
          </a>
          <a class="ip-shortcut" href="${accountHref}" data-profile-account>
            ${SLIDERS_SVG}<span>${escape(words.shortcuts.settingsAccount)}</span>
          </a>
          <button type="button" class="ip-shortcut" data-profile-shortcut="change-picture">
            ${CAMERA_SVG}<span>${escape(words.shortcuts.changePicture)}</span>
          </button>
          <a class="ip-shortcut" href="/forum/" data-profile-shortcut="forum">
            ${FORUM_SVG}<span>${escape(words.shortcuts.forum)}</span>
          </a>
          <button type="button" class="ip-shortcut ip-shortcut-signout" data-profile-auth ${authDisabled}>
            ${SIGNOUT_SVG}<span>${escape(busy ? words.shortcuts.working : words.shortcuts.signOut)}</span>
          </button>
        </nav>`
    } else {
      const statusText = note || syncNotice || (
        auth.loading ? words.status.checking
          : !auth.configured ? words.status.unavailable
            : words.status.guest
      )
      const hasLocalProgress = starlights > 0 || pearls > 0 || fishSpecies > 0 || chessWins > 0 || secretsCount > 0
      const authDisabled = busy || auth.loading || !auth.configured ? 'disabled' : ''
      const guestStats = hasLocalProgress
        ? `<div class="ip-guest-local" data-stagger>
            <p class="ip-guest-local-label">${escape(words.guestPreview)}</p>
            <div class="ip-guest-chips">
              <span>${STARLIGHT_ICON_SVG}<b>${formatCompactCurrency(starlights)}</b></span>
              <span>${PEARL_ICON_SVG}<b>${formatCompactCurrency(pearls)}</b></span>
              <span>${FISH_SVG}<b>${fishSpecies}/${FISH_TOTAL}</b></span>
              <span>${CHESS_SVG}<b>${chessWins}</b></span>
              <span>${SECRET_SVG}<b>${secretsCount}/${secretsTotal}</b></span>
            </div>
          </div>`
        : ''
      bodyMarkup = `
        <div class="ip-hero ip-hero-guest">
          <div class="ip-hero-aura" aria-hidden="true"></div>
          <div class="ip-hero-ring ip-hero-ring-guest">
            <div class="ip-hero-media" data-hero-media>${PERSON_SVG}</div>
          </div>
          <div class="ip-hero-meta" data-stagger>
            <p class="ip-kicker">${escape(words.guestKicker)}</p>
            <h2 class="ip-name">${escape(words.guestHeading)}</h2>
            <p class="ip-guest-lede">${escape(words.guestLede)}</p>
          </div>
        </div>
        <ul class="ip-perks" data-stagger>
          <li><span class="ip-perk-icon">${CHECK_CLOUD_SVG}</span><span><strong>${escape(words.guestPerks[0].title)}</strong><small>${escape(words.guestPerks[0].desc)}</small></span></li>
          <li><span class="ip-perk-icon">${TROPHY_SVG}</span><span><strong>${escape(words.guestPerks[1].title)}</strong><small>${escape(words.guestPerks[1].desc)}</small></span></li>
          <li><span class="ip-perk-icon">${FORUM_SVG}</span><span><strong>${escape(words.guestPerks[2].title)}</strong><small>${escape(words.guestPerks[2].desc)}</small></span></li>
        </ul>
        ${guestStats}
        <div class="ip-guest-cta" data-stagger>
          <button type="button" class="ip-signin-btn" data-profile-auth ${authDisabled}>
            ${GOOGLE_G_SVG}<span>${escape(busy ? words.shortcuts.working : words.shortcuts.signIn)}</span>
          </button>
          <p class="ip-guest-status" role="status">${escape(statusText)}</p>
        </div>
        <nav class="ip-guest-links" data-stagger aria-label="More options">
          <button type="button" class="ip-link-btn" data-profile-shortcut="leaderboards" aria-haspopup="dialog">${escape(words.shortcuts.leaderboards)}</button>
          <a class="ip-link-btn" href="${accountHref}" data-profile-account>${escape(words.shortcuts.settingsAccount)}</a>
          <a class="ip-link-btn" href="/forum/" data-profile-shortcut="forum">${escape(words.shortcuts.forum)}</a>
        </nav>`
    }

    if (bodyMarkup !== panelKey) {
      panelKey = bodyMarkup
      panelBody.innerHTML = bodyMarkup
      if (focusSel) panelBody.querySelector<HTMLElement>(focusSel)?.focus({ preventScroll: true })
    }
  }

  const setOpen = (next: boolean, optsClose: { immediate?: boolean; restoreFocus?: boolean } = {}) => {
    if (next === open && !optsClose.immediate) return
    const wasOpen = open
    open = next
    clearMotion()
    const myPhase = phase

    if (open) {
      window.dispatchEvent(new CustomEvent('hud-popover-open', { detail: root }))
      const fromRect = bubbleAvatar.getBoundingClientRect()
      renderState()
      panel.hidden = false

      const heroMedia = panelBody.querySelector<HTMLElement>('[data-hero-media]')
      if (isCalm() || optsClose.immediate || !heroMedia || !fromRect.width) {
        if (!optsClose.immediate && isCalm()) {
          const fade = panel.animate(
            [{ opacity: 0 }, { opacity: 1 }],
            { duration: REDUCED_FADE_MS, easing: 'ease-out' },
          )
          activeAnims.push(fade)
        }
        return
      }

      const toRect = heroMedia.getBoundingClientRect()
      if (!toRect.width || !toRect.height) return

      const auth = getAuthState()
      const name = (auth.user && (auth.profile?.displayName || auth.user.displayName)) || words.defaultName
      const initial = name.trim().slice(0, 1).toUpperCase() || 'I'

      panel.classList.add('is-flip-active')
      const ghost = buildGhost(heroMedia, toRect, initial, Boolean(auth.user), true)
      document.body.append(ghost)
      activeGhost = ghost

      const dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2)
      const dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2)
      const scale = fromRect.width / toRect.width

      const ghostAnim = ghost.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, boxShadow: '0 2px 8px rgba(0, 0, 0, 0.14)', offset: 0 },
        { transform: 'translate(0, 0) scale(1.04)', boxShadow: '0 14px 32px -10px rgba(48, 34, 62, 0.36)', offset: 0.72 },
        { transform: 'translate(0, 0) scale(1)', boxShadow: '0 8px 20px -10px rgba(48, 34, 62, 0.24)', offset: 1 },
      ], { duration: OPEN_FLIP_MS, easing: EASE_OUT, fill: 'forwards' })

      const panelAnim = panel.animate([
        { opacity: 0, transform: 'translateY(-10px) scale(0.92)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ], { duration: OPEN_PANEL_MS, easing: EASE_OUT, fill: 'both' })

      activeAnims.push(ghostAnim, panelAnim)

      const staggers = panelBody.querySelectorAll<HTMLElement>('[data-stagger]')
      staggers.forEach((el, idx) => {
        const a = el.animate([
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ], { duration: 240, delay: 75 + idx * 38, easing: EASE_OUT, fill: 'backwards' })
        activeAnims.push(a)
      })

      const finish = () => {
        if (phase !== myPhase || disposed) return
        activeGhost?.remove()
        activeGhost = null
        panel.classList.remove('is-flip-active')
        panel.style.opacity = ''
        panel.style.transform = ''
        // keep the animations listed: the next open or close cancels them in clearMotion before it measures, so a
        // filled panel animation can't leave the panel scaled and send the next flight to the wrong spot
      }
      activeGhostTimer = window.setTimeout(finish, OPEN_FLIP_MS + 60)
      void ghostAnim.finished.then(finish).catch(() => {})
      return
    }

    // Closing
    if (!wasOpen && optsClose.immediate) {
      renderState()
      panel.hidden = true
      return
    }

    const heroMedia = panelBody.querySelector<HTMLElement>('[data-hero-media]')
    const fromRect = !panel.hidden && heroMedia ? heroMedia.getBoundingClientRect() : null
    renderState()
    if (optsClose.restoreFocus) toggleBtn.focus({ preventScroll: true })

    if (panel.hidden || isCalm() || optsClose.immediate || !fromRect || !fromRect.width) {
      if (!panel.hidden && !optsClose.immediate && isCalm()) {
        const fade = panel.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { duration: REDUCED_FADE_MS, easing: 'ease-in', fill: 'forwards' },
        )
        activeAnims.push(fade)
        const finishFade = () => {
          if (phase !== myPhase || disposed) return
          panel.hidden = true
          panel.style.opacity = ''
          activeAnims = []
        }
        activeGhostTimer = window.setTimeout(finishFade, REDUCED_FADE_MS + 40)
        void fade.finished.then(finishFade).catch(() => {})
      } else {
        panel.hidden = true
      }
      return
    }

    // is-returning first: it drops the avatar's transition, so it's measured at its resting size rather than halfway
    // back from the open bubble's scale(0.5), and the ghost lands filling the circle
    root.classList.add('is-returning')
    const toRect = bubbleAvatar.getBoundingClientRect()
    if (!toRect.width || !toRect.height) {
      root.classList.remove('is-returning')
      panel.hidden = true
      return
    }

    const auth = getAuthState()
    const name = (auth.user && (auth.profile?.displayName || auth.user.displayName)) || words.defaultName
    const initial = name.trim().slice(0, 1).toUpperCase() || 'I'

    panel.classList.add('is-flip-active')
    const ghost = buildGhost(heroMedia!, toRect, initial, Boolean(auth.user), false)
    document.body.append(ghost)
    activeGhost = ghost

    const dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2)
    const dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2)
    const scale = fromRect.width / toRect.width

    const ghostAnim = ghost.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, boxShadow: '0 8px 20px -10px rgba(48, 34, 62, 0.24)' },
      { transform: 'translate(0, 0) scale(1)', boxShadow: '0 2px 8px rgba(0, 0, 0, 0.14)' },
    ], { duration: CLOSE_FLIP_MS, easing: EASE_IN, fill: 'forwards' })

    const panelAnim = panel.animate([
      { opacity: 1, transform: 'translateY(0) scale(1)' },
      { opacity: 0, transform: 'translateY(-8px) scale(0.92)' },
    ], { duration: CLOSE_PANEL_MS, easing: EASE_IN, fill: 'forwards' })

    activeAnims.push(ghostAnim, panelAnim)

    const finish = () => {
      if (phase !== myPhase || disposed) return
      activeGhost?.remove()
      activeGhost = null
      panel.hidden = true
      panel.classList.remove('is-flip-active')
      panel.style.opacity = ''
      panel.style.transform = ''
      for (const anim of activeAnims) {
        try { anim.cancel() } catch { /* noop */ }
      }
      activeAnims = []
      // the ghost sits exactly over the avatar now: show the avatar at once (no fade) so the swap is invisible
      bubbleAvatar.style.transition = 'none'
      root.classList.remove('is-returning')
      void bubbleAvatar.offsetWidth
      bubbleAvatar.style.transition = ''
    }
    activeGhostTimer = window.setTimeout(finish, CLOSE_FLIP_MS + 60)
    void ghostAnim.finished.then(finish).catch(() => {})
  }

  const onImgError = (event: Event) => {
    const target = event.target as HTMLElement | null
    if (!(target instanceof HTMLImageElement)) return
    const auth = getAuthState()
    const rawPhoto = auth.user ? (auth.profile ? auth.profile.avatarURL : auth.user.photoURL) : null
    if (rawPhoto && brokenUrl !== rawPhoto) {
      brokenUrl = rawPhoto
      renderState()
    }
  }

  const onClick = async (event: Event) => {
    const mouse = event as MouseEvent
    const modified = mouse.metaKey || mouse.ctrlKey || mouse.shiftKey || mouse.altKey
    const el = event.target as HTMLElement

    if (el.closest('[data-profile-toggle]')) {
      setOpen(!open)
      return
    }

    const accountLink = el.closest<HTMLAnchorElement>('[data-profile-account]')
    if (accountLink && opts.onOpenAccount && !modified) {
      event.preventDefault()
      setOpen(false, { immediate: true })
      opts.onOpenAccount(toggleBtn, { section: 'account' })
      return
    }

    const shortcutEl = el.closest<HTMLElement>('[data-profile-shortcut]')
    const shortcut = shortcutEl?.getAttribute('data-profile-shortcut')
    if (shortcut === 'leaderboards') {
      setOpen(false, { immediate: true })
      void import('./leaderboards').then(({ openLeaderboards }) => {
        openLeaderboards(toggleBtn)
      }).catch(() => {
        note = 'The leaderboards could not open.'
        setOpen(true, { immediate: true })
      })
      return
    }
    if (shortcut === 'change-picture' && opts.onOpenAccount) {
      event.preventDefault()
      setOpen(false, { immediate: true })
      opts.onOpenAccount(toggleBtn, { section: 'account', focusAvatar: true })
      return
    }
    if (shortcut === 'change-picture') {
      setOpen(false, { immediate: true })
      location.assign('/account/#account')
      return
    }
    if (shortcut === 'tackle-shack' && opts.onOpenTackleShack && !modified) {
      event.preventDefault()
      setOpen(false, { immediate: true })
      opts.onOpenTackleShack(toggleBtn)
      return
    }

    const authBtn = el.closest<HTMLButtonElement>('[data-profile-auth]')
    if (!authBtn) return
    busy = true
    note = ''
    renderState()
    try {
      if (getAuthState().user) {
        await signOutAccount()
      } else {
        await signInWithGoogle()
      }
    } catch (error) {
      note = error instanceof Error ? error.message : words.errorFallback
    } finally {
      busy = false
      renderState()
    }
  }

  const onOutside = (event: PointerEvent) => {
    if (open && !root.contains(event.target as Node)) setOpen(false)
  }

  const onSibling = (event: Event) => {
    if (open && (event as CustomEvent<HTMLElement>).detail !== root) setOpen(false, { immediate: true })
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open && !document.querySelector('dialog[open]')) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false, { restoreFocus: true })
    }
  }

  const authStop = subscribeAuth(() => {
    const auth = getAuthState()
    const rawPhoto = auth.user ? (auth.profile ? auth.profile.avatarURL : auth.user.photoURL) : null
    if (rawPhoto !== brokenUrl) brokenUrl = null
    renderState()
  })
  const saveStop = subscribeSave(renderState)
  const syncStop = subscribeSaveStatus((s, msg) => {
    sync = s
    syncNotice = msg
    renderState()
  })

  root.addEventListener('click', onClick)
  root.addEventListener('error', onImgError, true)
  root.addEventListener('keydown', onKeyDown)
  document.addEventListener('keydown', onKeyDown)
  document.addEventListener('pointerdown', onOutside)
  window.addEventListener('hud-popover-open', onSibling)

  renderState()

  return () => {
    disposed = true
    clearMotion()
    authStop()
    saveStop()
    syncStop()
    root.removeEventListener('click', onClick)
    root.removeEventListener('error', onImgError, true)
    root.removeEventListener('keydown', onKeyDown)
    document.removeEventListener('keydown', onKeyDown)
    document.removeEventListener('pointerdown', onOutside)
    window.removeEventListener('hud-popover-open', onSibling)
    root.replaceChildren()
  }
}
