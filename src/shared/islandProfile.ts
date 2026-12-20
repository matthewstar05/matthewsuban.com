import './islandProfile.css'
import { getAuthState, signInWithGoogle, signOutAccount, subscribeAuth } from './auth'
import { isSafeAvatarUrl } from './avatarUrl'
import { readDiscoveries } from './discoveries'
import { getSave, initSaveSync, subscribeSave, subscribeSaveStatus, type SaveSyncStatus } from './save'
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export interface IslandProfileOptions {
  /** Open the account overlay in place instead of navigating to /account/. */
  onOpenAccount?: (trigger: HTMLElement | null) => void
}

/** Mount after the scene loads to keep Firebase off the initial rendering path. */
export function mountIslandProfile(root: HTMLElement, opts: IslandProfileOptions = {}): () => void {
  initSaveSync(subscribeAuth)
  root.classList.add('island-profile')
  let open = false, busy = false, note = '', sync: SaveSyncStatus = 'guest', syncNotice = ''
  let rendered = ''
  const accountHref = opts.onOpenAccount ? '#/account' : '/account/'
  const draw = () => {
    const active = root.contains(document.activeElement) ? document.activeElement as HTMLElement : null
    const focusSelector = active?.hasAttribute('data-profile-toggle') ? '[data-profile-toggle]' : active?.hasAttribute('data-profile-auth') ? '[data-profile-auth]' : active?.closest('a')?.getAttribute('href') ? `a[href="${active.closest('a')!.getAttribute('href')}"]` : null
    const auth = getAuthState(), user = auth.user, save = getSave()
    const { count, total } = readDiscoveries(save)
    const name = (user && (auth.profile?.displayName || user.displayName)) || 'Island visitor'
    const photo = user ? (auth.profile ? auth.profile.avatarURL : user.photoURL) : null
    const avatar = isSafeAvatarUrl(photo)
      ? `<img src="${escape(photo)}" alt="" referrerpolicy="no-referrer">`
      : `<span aria-hidden="true">${user ? escape(name.slice(0, 1).toUpperCase()) : 'G'}</span>`
    const label = user ? `Account for ${name}` : 'Sign in with Google'
    const statusText = note || syncNotice || (auth.loading ? 'Checking your Google account…' : !auth.configured ? 'Sign-in is unavailable here. Guest play is saved in this browser when storage is available.' : !user ? 'Guest records stay in this browser until your next sign-in.' : sync === 'saved' ? 'Private game records saved to your account.' : sync === 'offline' ? 'Saved in this browser. Waiting to sync with your account.' : 'Syncing private game records…')
    const markup = `<button type="button" class="island-profile-bubble" data-profile-toggle aria-label="${escape(label)}" aria-expanded="${open}" aria-controls="island-profile-panel" title="${escape(label)}">${avatar}</button>
      <section id="island-profile-panel" class="island-profile-panel" ${open ? '' : 'hidden'} aria-label="Island account">
        <p class="island-profile-kicker">your island account</p><h2>${user ? escape(name) : 'Keep your discoveries'}</h2>
        <p>${user ? 'Your Google account connects the island, cottage and forum.' : 'Sign in to keep your discoveries, chess totals and fish journal across devices.'}</p>
        <dl><div><dt>Secrets found</dt><dd>${count} / ${total}</dd></div><div><dt>Chess</dt><dd>${save.chess.won} won · ${save.chess.lost} lost · ${save.chess.drawn} drawn</dd></div><div><dt>Fish journal</dt><dd>${Object.keys(save.fishing.journal).length} species · ${Object.values(save.fishing.journal).reduce((sum, e) => sum + e.n, 0)} catches</dd></div></dl>
        <p class="island-profile-status" role="status">${escape(statusText)}</p>
        <div class="island-profile-actions"><button type="button" data-profile-auth ${busy || (auth.loading && !user) || !auth.configured ? 'disabled' : ''}>${busy ? 'Please wait…' : user ? 'Sign out' : 'Sign in with Google'}</button><a href="/forum/">Forum</a><a href="${accountHref}" data-profile-account>Privacy &amp; account</a></div>
        <p class="island-profile-fine">Game records are private to your account. Change your name and picture, or delete your profile and records, from your account settings.</p>
      </section>`
    if (markup === rendered) return
    rendered = markup
    root.innerHTML = markup
    if (focusSelector) root.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true })
  }
  const click = async (event: Event) => {
    const mouse = event as MouseEvent
    const accountLink = (event.target as HTMLElement).closest<HTMLAnchorElement>('[data-profile-account]')
    if (accountLink && opts.onOpenAccount && !(mouse.metaKey || mouse.ctrlKey || mouse.shiftKey || mouse.altKey)) {
      event.preventDefault()
      open = false
      draw()
      opts.onOpenAccount(root.querySelector<HTMLElement>('[data-profile-toggle]'))
      return
    }
    const target = (event.target as HTMLElement).closest('button')
    if (target?.hasAttribute('data-profile-toggle')) {
      open = !open
      if (open) window.dispatchEvent(new CustomEvent('hud-popover-open', { detail: root }))
      draw()
      return
    }
    if (!target?.hasAttribute('data-profile-auth')) return
    busy = true; note = ''; draw()
    try { if (getAuthState().user) await signOutAccount(); else await signInWithGoogle() }
    catch (error) { note = error instanceof Error ? error.message : 'Account action could not finish.' }
    finally { busy = false; draw() }
  }
  const outside = (event: PointerEvent) => { if (open && !root.contains(event.target as Node)) { open = false; draw() } }
  const sibling = (event: Event) => { if (open && (event as CustomEvent<HTMLElement>).detail !== root) { open = false; draw() } }
  const key = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open) { event.stopPropagation(); open = false; draw(); root.querySelector<HTMLButtonElement>('button')?.focus() }
  }
  root.addEventListener('click', click)
  root.addEventListener('keydown', key)
  document.addEventListener('pointerdown', outside)
  window.addEventListener('hud-popover-open', sibling)
  const authStop = subscribeAuth(draw), saveStop = subscribeSave(draw), syncStop = subscribeSaveStatus((s, msg) => { sync = s; syncNotice = msg; draw() })
  return () => { authStop(); saveStop(); syncStop(); root.removeEventListener('click', click); root.removeEventListener('keydown', key); document.removeEventListener('pointerdown', outside); window.removeEventListener('hud-popover-open', sibling); root.replaceChildren() }
}
