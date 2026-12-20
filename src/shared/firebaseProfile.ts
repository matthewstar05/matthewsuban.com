import type { User } from 'firebase/auth'
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import type { UserProfile, UserRole } from './auth'
import { isValidUploadedAvatarPath } from './avatarUrl'
import { getCollections } from './collections'
import { getFirebaseDb } from './firebase'
import { PROFILE_AVATARS, profileAvatarURL } from './profileAvatars'

const PRESET_AVATAR_URLS = new Set(PROFILE_AVATARS.map(profileAvatarURL))

export async function syncUserProfile(user: User, claimAdmin: boolean): Promise<UserProfile> {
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
      // A name or picture chosen on /account/ wins over Google's; otherwise follow Google.
      if (data.customProfile === true) return { uid: user.uid, displayName, avatarURL, role, createdAt, custom: true }
      if (displayName !== user.displayName && user.displayName) {
        void setDoc(ref, { displayName: user.displayName, avatarURL: user.photoURL ?? null, role }, { merge: true }).catch(() => {})
        return { uid: user.uid, displayName: user.displayName, avatarURL: user.photoURL ?? null, role, createdAt }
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

/** Saves a visitor-chosen name and picture; `custom: false` goes back to following Google. */
export async function saveCustomProfile(user: User, edit: { displayName: string; avatarURL: string | null; custom: boolean }) {
  const ref = doc(getCollections(getFirebaseDb()).users, user.uid)
  const avatarURL = edit.avatarURL
  if (avatarURL !== null) {
    const allowedDirect =
      avatarURL.length <= 1000 && (
        isValidUploadedAvatarPath(avatarURL, user.uid)
        || PRESET_AVATAR_URLS.has(avatarURL)
        || Boolean(user.photoURL && avatarURL === user.photoURL && /^https:\/\//i.test(avatarURL))
      )
    if (!allowedDirect) {
      if (!edit.custom) throw new Error('Upload a picture instead of using an image link.')
      const existing = await getDoc(ref)
      if (!existing.exists() || existing.data().avatarURL !== avatarURL) {
        throw new Error('Upload a picture instead of using an image link.')
      }
    }
  }
  await setDoc(ref, {
    displayName: edit.displayName,
    avatarURL,
    customProfile: edit.custom,
  }, { merge: true })
}

export async function deletePublicProfile(uid: string) {
  await deleteDoc(doc(getCollections(getFirebaseDb()).users, uid))
}
