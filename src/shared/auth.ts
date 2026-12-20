import {
  deleteUser,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth'
import { isValidUploadedAvatarPath } from './avatarUrl'
import { deleteAccountSave } from './save'
import { getFirebaseAuth, isFirebaseConfigured } from './firebaseAuth'
import { PROFILE_AVATARS, profileAvatarURL } from './profileAvatars'
import { readNudgeHistory, rememberNudge } from './signInNudgeHistory'

const PRESET_AVATAR_URLS = new Set(PROFILE_AVATARS.map(profileAvatarURL))

export type UserRole = 'admin' | 'user'

export interface UserProfile {
  uid: string
  displayName: string
  avatarURL: string | null
  role: UserRole
  createdAt: number
  /** True when the visitor picked their own name or picture on /account/. */
  custom?: boolean
}

export interface AuthState {
  configured: boolean
  loading: boolean
  user: User | null
  profile: UserProfile | null
  isAdmin: boolean
  error: string | null
}

let state: AuthState = {
  configured: isFirebaseConfigured(),
  loading: isFirebaseConfigured(),
  user: null,
  profile: null,
  isAdmin: false,
  error: null,
}

const listeners = new Set<(s: AuthState) => void>()
let initialized = false
let authGeneration = 0

function notify() {
  for (const fn of listeners) fn({ ...state })
}

function setState(patch: Partial<AuthState>) {
  state = { ...state, ...patch }
  notify()
}

function isInAppOrMobileRedirectPreferred(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  if (/FBAN|FBAV|Instagram|Line\/|MicroMessenger|Twitter|LinkedInApp/i.test(ua)) return true
  if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && innerWidth < 640) {
    return /iPhone|iPad|iPod|Android/i.test(ua) && !/CriOS|Chrome/i.test(ua)
  }
  return false
}

export function initAuth() {
  if (initialized) return
  initialized = true
  if (!isFirebaseConfigured()) {
    setState({ configured: false, loading: false })
    return
  }
  const auth = getFirebaseAuth()
  void getRedirectResult(auth).catch((err) => {
    setState({ error: err instanceof Error ? err.message : String(err) })
  })
  onAuthStateChanged(auth, async (user) => {
    const generation = ++authGeneration
    if (!user) {
      setState({ loading: false, user: null, profile: null, isAdmin: false })
      return
    }
    if (!readNudgeHistory().signedIn) rememberNudge({ signedIn: true })
    // Publish identity before network profile reads, so slow/offline reads cannot leak the previous account.
    setState({ user, profile: null, isAdmin: false, loading: true, error: null })
    let claimAdmin = false
    try {
      const token = await user.getIdTokenResult()
      claimAdmin = token.claims.admin === true
    } catch {
      claimAdmin = false
    }
    if (generation !== authGeneration) return
    let profile: UserProfile = {
      uid: user.uid, displayName: user.displayName || 'Visitor', avatarURL: user.photoURL ?? null,
      role: claimAdmin ? 'admin' : 'user', createdAt: Date.now(),
    }
    try {
      const { syncUserProfile } = await import('./firebaseProfile')
      if (generation !== authGeneration) return
      profile = await syncUserProfile(user, claimAdmin)
    } catch { /* Auth and local play still work if the deferred database chunk cannot load. */ }
    if (generation !== authGeneration) return
    setState({
      configured: true,
      loading: false,
      user,
      profile,
      isAdmin: claimAdmin,
      error: null,
    })
  })
}

export function subscribeAuth(fn: (s: AuthState) => void): () => void {
  initAuth()
  listeners.add(fn)
  fn({ ...state })
  return () => listeners.delete(fn)
}

export function getAuthState(): AuthState {
  initAuth()
  return { ...state }
}

export async function signInWithGoogle(): Promise<void> {
  if (!isFirebaseConfigured()) throw new Error('Firebase is not configured yet.')
  setState({ error: null })
  const auth = getFirebaseAuth()
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })

  if (isInAppOrMobileRedirectPreferred()) {
    await signInWithRedirect(auth, provider)
    return
  }
  try {
    await signInWithPopup(auth, provider)
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : ''
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-browser' ||
      code === 'auth/cancelled-popup-request'
    ) {
      await signInWithRedirect(auth, provider)
      return
    }
    if (code !== 'auth/popup-closed-by-user') {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.'
      setState({ error: message })
    }
    throw err
  }
}

export const PROFILE_NAME_MAX = 40

function isAllowedProfileAvatarEdit(
  nextURL: string | null,
  user: User,
  currentURL: string | null,
  useGoogle: boolean,
): boolean {
  if (nextURL === null) return true
  if (nextURL.length === 0 || nextURL.length > 1000) return false
  if (useGoogle) return Boolean(user.photoURL && nextURL === user.photoURL && /^https:\/\//i.test(nextURL))
  if (isValidUploadedAvatarPath(nextURL, user.uid)) return true
  if (PRESET_AVATAR_URLS.has(nextURL)) return true
  if (user.photoURL && nextURL === user.photoURL && /^https:\/\//i.test(nextURL)) return true
  // Keep an already-saved legacy link intact when only changing the display name.
  if (currentURL && nextURL === currentURL) return true
  return false
}

/** Uploads a cropped 512×512 WebP avatar through `/api/avatar` and updates in-memory profile state. */
export async function uploadMyAvatar(blob: Blob): Promise<string> {
  const user = state.user
  if (!user || !state.profile) throw new Error('Sign in first to change your picture.')
  const token = await user.getIdToken()
  const response = await fetch('/api/avatar', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'image/webp',
    },
    body: blob,
  })
  let payload: { avatarURL?: unknown; message?: unknown; error?: unknown } = {}
  try {
    payload = await response.json() as typeof payload
  } catch { /* handled below */ }
  if (!response.ok || typeof payload.avatarURL !== 'string' || !isValidUploadedAvatarPath(payload.avatarURL, user.uid)) {
    const message = typeof payload.message === 'string' ? payload.message : 'Could not save your picture.'
    throw new Error(message)
  }
  if (state.user?.uid === user.uid && state.profile) {
    setState({ profile: { ...state.profile, avatarURL: payload.avatarURL, custom: true } })
  }
  return payload.avatarURL
}

/** Change the signed-in visitor's public name and picture. `useGoogle` restores Google's. */
export async function updateMyProfile(edit: { displayName: string; avatarURL: string | null } | { useGoogle: true }): Promise<void> {
  const user = state.user
  if (!user || !state.profile) throw new Error('Sign in first to edit your profile.')
  const useGoogle = 'useGoogle' in edit
  const prevAvatar = state.profile.avatarURL
  const next = useGoogle
    ? { displayName: user.displayName || 'Visitor', avatarURL: user.photoURL ?? null, custom: false }
    : { displayName: edit.displayName.trim().replace(/\s+/g, ' '), avatarURL: edit.avatarURL, custom: true }
  if (!next.displayName || next.displayName.length > PROFILE_NAME_MAX) throw new Error(`Names must be 1 to ${PROFILE_NAME_MAX} characters.`)
  if (!isAllowedProfileAvatarEdit(next.avatarURL, user, prevAvatar, useGoogle)) {
    throw new Error('Upload a picture instead of using an image link.')
  }
  const { saveCustomProfile } = await import('./firebaseProfile')
  await saveCustomProfile(user, next)
  if (prevAvatar && isValidUploadedAvatarPath(prevAvatar, user.uid) && prevAvatar !== next.avatarURL) {
    void user.getIdToken().then((token) => fetch('/api/avatar', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })).catch(() => {})
  }
  if (state.user?.uid !== user.uid) return
  setState({ profile: { ...state.profile!, displayName: next.displayName, avatarURL: next.avatarURL, custom: next.custom } })
}

export async function signOutAccount(): Promise<void> {
  if (!isFirebaseConfigured()) return
  await signOut(getFirebaseAuth())
  authGeneration++
  setState({ loading: false, user: null, profile: null, isAdmin: false, error: null })
}

export async function deleteMyAccountData(): Promise<'deleted' | 'profile-only-needs-reauth'> {
  const user = state.user
  if (!user) throw new Error('Sign in first to delete your account.')
  await deleteAccountSave(user.uid, user)
  const { deletePublicProfile } = await import('./firebaseProfile')
  await deletePublicProfile(user.uid)
  try {
    await deleteUser(user)
    setState({ loading: false, user: null, profile: null, isAdmin: false, error: null })
    return 'deleted'
  } catch {
    await signOut(getFirebaseAuth())
    setState({ loading: false, user: null, profile: null, isAdmin: false, error: null })
    return 'profile-only-needs-reauth'
  }
}
