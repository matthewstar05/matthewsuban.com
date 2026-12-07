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
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { getCollections } from './collections'
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from './firebase'

export type UserRole = 'admin' | 'user'

export interface UserProfile {
  uid: string
  displayName: string
  avatarURL: string | null
  role: UserRole
  createdAt: number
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

async function syncUserProfile(user: User, claimAdmin: boolean): Promise<UserProfile> {
  const fallback: UserProfile = {
    uid: user.uid,
    displayName: user.displayName || 'Visitor',
    avatarURL: user.photoURL ?? null,
    role: claimAdmin ? 'admin' : 'user',
    createdAt: Date.now(),
  }
  try {
    const db = getFirebaseDb()
    const ref = doc(getCollections(db).users, user.uid)
    const snap = await getDoc(ref)
    if (snap.exists()) {
      const data = snap.data()
      const displayName = (data.displayName as string) || fallback.displayName
      const avatarURL = (data.avatarURL as string | null) ?? fallback.avatarURL
      const createdAt = typeof data.createdAt === 'number'
        ? data.createdAt
        : data.createdAt?.toMillis?.() ?? fallback.createdAt
      const role: UserRole = claimAdmin ? 'admin' : 'user'
      if (displayName !== user.displayName && user.displayName) {
        void setDoc(ref, { displayName: user.displayName, avatarURL: user.photoURL ?? null, role }, { merge: true }).catch(() => {})
      }
      return { uid: user.uid, displayName, avatarURL, role, createdAt }
    }
    await setDoc(ref, {
      uid: user.uid,
      displayName: fallback.displayName,
      avatarURL: fallback.avatarURL,
      role: fallback.role,
      createdAt: serverTimestamp(),
    })
    return fallback
  } catch {
    return fallback
  }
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
    if (!user) {
      setState({ loading: false, user: null, profile: null, isAdmin: false })
      return
    }
    let claimAdmin = false
    try {
      const token = await user.getIdTokenResult()
      claimAdmin = token.claims.admin === true
    } catch {
      claimAdmin = false
    }
    const profile = await syncUserProfile(user, claimAdmin)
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

export async function signOutAccount(): Promise<void> {
  if (!isFirebaseConfigured()) return
  await signOut(getFirebaseAuth())
  setState({ user: null, profile: null, isAdmin: false, error: null })
}

export async function deleteMyAccountData(): Promise<'deleted' | 'profile-only-needs-reauth'> {
  const user = state.user
  if (!user) throw new Error('Sign in first to delete your account.')
  const db = getFirebaseDb()
  await deleteDoc(doc(getCollections(db).users, user.uid))
  try {
    await deleteUser(user)
    setState({ user: null, profile: null, isAdmin: false, error: null })
    return 'deleted'
  } catch {
    await signOut(getFirebaseAuth())
    setState({ user: null, profile: null, isAdmin: false, error: null })
    return 'profile-only-needs-reauth'
  }
}
