import './authWidget.css'
import { initSaveSync } from './save'
import {
  deleteMyAccountData, signInWithGoogle, signOutAccount, subscribeAuth, type AuthState,
} from './auth'
import { isSafeAvatarUrl } from './avatarUrl'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export interface AuthWidgetOptions {
  /** Compact strip for tight panels like the cottage laptop card. */
  compact?: boolean
  /** Custom copy above the Google button when signed out. */
  promptText?: string
  /** Open with the privacy disclosure expanded (e.g. /account/#privacy). */
  initialPrivacy?: boolean
  onChange?: (state: AuthState) => void
}

/**
 * Reusable Google sign-in & account strip (task 35), shared by /account/, /cottage/ (task 39)
 * and /forum/ (task 36). Includes avatar, name, admin badge, privacy note, data deletion and sign-out.
 */
export function mountAuthWidget(root: HTMLElement, opts: AuthWidgetOptions = {}): () => void {
  initSaveSync(subscribeAuth)
  root.classList.add('ms-auth-host')
  if (opts.compact) root.classList.add('ms-auth-compact')
  let showPrivacy = Boolean(opts.initialPrivacy)
  let busy = false
  let note = ''
  let latest: AuthState | null = null

  const draw = () => {
    const s = latest
    if (!s) return
    const privacyPanel = showPrivacy
      ? `<div class="ms-auth-privacy" role="region" aria-label="Privacy and data details">
          <p><strong>What is stored:</strong> signing in with Google saves your Firebase user ID, display name, profile photo URL, private chess totals and fish journal records, and any posts, replies or chat messages you submit in Firestore (<code>msweb-29031</code>, namespace <code>sites/main</code>). Your email address is kept in Firebase Auth for sign-in and moderation and is not written to public profile docs.</p>
          <p><strong>How to delete:</strong> you can delete your own posts or comments anywhere on the forum, or remove your profile and private game records here at any time.</p>
          ${s.user ? `<div class="ms-auth-privacy-actions"><button type="button" class="ms-auth-danger" data-auth-delete ${busy ? 'disabled' : ''}>Delete my profile &amp; game records</button></div>` : ''}
        </div>`
      : ''

    if (!s.configured) {
      root.innerHTML = `<div class="ms-auth-bar">
        <span class="ms-auth-msg">Google sign-in is unavailable here (missing Firebase web config).</span>
        <button type="button" class="ms-auth-link" data-auth-privacy aria-expanded="${showPrivacy}">privacy</button>
      </div>${privacyPanel}`
      return
    }
    if (s.loading) {
      root.innerHTML = `<div class="ms-auth-bar"><span class="ms-auth-msg">Checking account…</span></div>`
      return
    }
    if (!s.user || !s.profile) {
      root.innerHTML = `<div class="ms-auth-bar">
        ${opts.promptText ? `<span class="ms-auth-msg">${esc(opts.promptText)}</span>` : ''}
        <button type="button" class="ms-auth-google" data-auth-in ${busy ? 'disabled' : ''}>
          <svg viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.33-1.58-5.04-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.96 10.72A5.41 5.41 0 0 1 3.68 9c0-.6.1-1.17.28-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.05l3-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3 2.33C4.67 5.16 6.66 3.58 9 3.58z"/></svg>
          <span>${busy ? 'Signing in…' : 'Sign in with Google'}</span>
        </button>
        <button type="button" class="ms-auth-link" data-auth-privacy aria-expanded="${showPrivacy}">privacy</button>
      </div>
      ${(s.error || note) ? `<p class="ms-auth-err" role="status">${esc(note || s.error || '')}</p>` : ''}
      ${privacyPanel}`
      return
    }

    const avatar = isSafeAvatarUrl(s.profile.avatarURL)
      ? `<img class="ms-auth-avatar" src="${esc(s.profile.avatarURL)}" alt="" referrerpolicy="no-referrer" />`
      : `<span class="ms-auth-avatar ms-auth-fallback" aria-hidden="true">${esc(s.profile.displayName.slice(0, 1).toUpperCase())}</span>`
    root.innerHTML = `<div class="ms-auth-bar">
      <div class="ms-auth-who">
        ${avatar}
        <span class="ms-auth-name">${esc(s.profile.displayName)}</span>
        ${s.isAdmin ? '<span class="ms-auth-badge">admin</span>' : ''}
      </div>
      <div class="ms-auth-actions">
        <button type="button" class="ms-auth-link" data-auth-privacy aria-expanded="${showPrivacy}">privacy</button>
        <button type="button" class="ms-auth-out" data-auth-out ${busy ? 'disabled' : ''}>sign out</button>
      </div>
    </div>
    ${note ? `<p class="ms-auth-err" role="status">${esc(note)}</p>` : ''}
    ${privacyPanel}`
  }

  const onClick = async (e: Event) => {
    const target = (e.target as HTMLElement).closest('button')
    if (!target || !root.contains(target)) return
    if (target.hasAttribute('data-auth-privacy')) {
      showPrivacy = !showPrivacy
      draw()
      return
    }
    if (target.hasAttribute('data-auth-in')) {
      busy = true; note = ''; draw()
      try { await signInWithGoogle() } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sign-in could not complete.'
        if (!/popup-closed-by-user/i.test(msg)) note = msg
      } finally { busy = false; draw() }
      return
    }
    if (target.hasAttribute('data-auth-out')) {
      busy = true; note = ''; draw()
      try { await signOutAccount() } finally { busy = false; draw() }
      return
    }
    if (target.hasAttribute('data-auth-delete')) {
      if (!confirm('Remove your stored profile, private chess totals and fish journal, and sign out? (Your existing posts stay unless deleted individually.)')) return
      busy = true; note = ''; draw()
      try {
        const res = await deleteMyAccountData()
        showPrivacy = false
        note = res === 'deleted'
          ? 'Your profile record and Firebase account were removed.'
          : 'Your Firestore profile record was deleted and you were signed out.'
      } catch (err) {
        note = err instanceof Error ? err.message : 'Could not delete profile.'
      } finally { busy = false; draw() }
    }
  }

  root.addEventListener('click', onClick)
  const unsub = subscribeAuth((s) => {
    latest = s
    draw()
    opts.onChange?.(s)
  })
  return () => {
    unsub()
    root.removeEventListener('click', onClick)
  }
}
