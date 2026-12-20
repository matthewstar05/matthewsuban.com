import type { Firestore, Transaction } from 'firebase-admin/firestore'
import type { Currency, Save } from '../src/shared/economy.ts'
import { isValidUploadedAvatarPath } from '../src/shared/avatarUrl.ts'
import { PROFILE_AVATARS, profileAvatarURL } from '../src/shared/profileAvatars.ts'

function entries(db: Firestore, namespace: string) {
  return db.collection(`sites/${namespace}/leaderboards`)
}

export function leaderboardRef(db: Firestore, namespace: string, uid: string) {
  return entries(db, namespace).doc(uid)
}

/** Read before save writes so the account preference, wallet and ranking change together. */
export async function updateLeaderboard(tx: Transaction, db: Firestore, namespace: string, uid: string, save: Save) {
  const ref = leaderboardRef(db, namespace, uid)
  const entry = await tx.get(ref)
  if (entry.get('hidden') === true) return

  const { pearls, starlights } = save.wallet.earned
  if (save.showOnLeaderboards === false || (pearls === 0 && starlights === 0)) {
    if (entry.exists) tx.delete(ref)
    return
  }
  // Omit zero scores so each board lists only people who have earned that currency.
  tx.set(ref, { ...(pearls > 0 ? { pearls } : {}), ...(starlights > 0 ? { starlights } : {}) })
}

export async function hideLeaderboardEntry(db: Firestore, namespace: string, uid: string) {
  const ref = leaderboardRef(db, namespace, uid)
  await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) tx.set(ref, { hidden: true })
  })
}

const presetUrls = new Set(PROFILE_AVATARS.map(profileAvatarURL))

function readAvatar(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 1000) return null
  if (isValidUploadedAvatarPath(value)) return value
  if (presetUrls.has(value)) return value
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch { /* Use the initial when there is no supported image. */ }
  return null
}

interface Viewer { uid: string; admin: boolean }

export async function readLeaderboard(db: Firestore, namespace: string, board: Currency, viewer: Viewer | null) {
  // Firestore uses descending document IDs to break ties on a descending single-field index.
  const order = entries(db, namespace).orderBy(board, 'desc')
  return db.runTransaction(async (tx) => {
    const top = await tx.get(order.limit(50))
    const topIndex = viewer ? top.docs.findIndex((row) => row.id === viewer.uid) : -1
    const own = viewer && topIndex === -1 ? await tx.get(leaderboardRef(db, namespace, viewer.uid)) : undefined
    const outsideRank = own && own.get(board) > 0
      ? (await tx.get(order.endBefore(own).count())).data().count + 1
      : null
    const ranked = top.docs.map((row, index) => ({ uid: row.id, earned: row.get(board) as number, rank: index + 1 }))
    const outside = outsideRank && own ? { uid: own.id, earned: own.get(board) as number, rank: outsideRank } : null
    const withViewer = outside ? [...ranked, outside] : ranked
    const profiles = withViewer.length
      ? await tx.getAll(...withViewer.map(({ uid }) => db.doc(`sites/${namespace}/users/${uid}`)), { fieldMask: ['displayName', 'avatarURL'] })
      : []
    const rows = withViewer.map(({ uid, earned, rank }, i) => {
      const name = profiles[i]?.get('displayName')
      return {
        rank,
        earned,
        displayName: (typeof name === 'string' && name.trim().slice(0, 80)) || 'Visitor',
        avatarURL: readAvatar(profiles[i]?.get('avatarURL')),
        ...(viewer?.admin ? { uid } : {}),
      }
    })
    return { rows: rows.slice(0, 50), me: rows[topIndex] ?? (outside ? rows.at(-1) : null) }
  }, { readOnly: true })
}
