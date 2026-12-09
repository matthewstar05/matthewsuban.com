import type { AuthState } from './auth'
import { acknowledgeContribution, clearLocalAccountRecords, getRecordOwner, mergeRemoteContributions, pendingContributions, setRecordOwner, subscribeGameRecords } from './gameRecords'

export type RecordSyncStatus = 'guest' | 'syncing' | 'saved' | 'offline'
let status: RecordSyncStatus = 'guest'
let started = false
let uid: string | null = null
let generation = 0
let stopSnapshot: (() => void) | undefined
let flushing = false
const listeners = new Set<(s: RecordSyncStatus) => void>()
function update(next: RecordSyncStatus) {
  if (status === next) return
  status = next
  for (const fn of listeners) fn(next)
}
let backend: Promise<typeof import('./firebaseRecords')> | undefined
function loadBackend() {
  return backend ??= import('./firebaseRecords').catch((error) => { backend = undefined; throw error })
}
async function flush() {
  if (!uid || flushing || (typeof navigator !== 'undefined' && !navigator.onLine)) return
  const userId = uid, epoch = generation
  const pending = pendingContributions(userId)
  if (!pending.length) return
  flushing = true
  update('syncing')
  try {
    for (const { id, value } of pending) {
      if (uid !== userId || epoch !== generation) break
      const { uploadContribution } = await loadBackend()
      if (uid !== userId || epoch !== generation) break
      await uploadContribution(userId, id, value, () => uid === userId && epoch === generation)
      acknowledgeContribution(userId, id)
    }
    if (uid === userId && epoch === generation) update('saved')
  } catch {
    if (uid === userId && epoch === generation) update('offline')
  } finally {
    flushing = false
    if (uid && (uid !== userId || (status !== 'offline' && pendingContributions(uid).length))) void flush()
  }
}
/** The caller supplies the shared auth observer, avoiding an auth/sync module cycle. */
export function initProfileSync(subscribeAuthState: (fn: (state: AuthState) => void) => () => void) {
  if (started) return
  started = true
  subscribeGameRecords(() => { if (getRecordOwner() === uid) void flush() })
  window.addEventListener('online', () => { if (uid) void flush() })
  window.addEventListener('offline', () => { if (uid) update('offline') })
  subscribeAuthState((s) => {
    if (s.loading && !s.user) return
    const next = s.user?.uid ?? null
    if (next === uid) return
    generation++
    stopSnapshot?.()
    uid = next
    setRecordOwner(uid)
    if (!uid) { update('guest'); return }
    const userId = uid, epoch = generation
    update('syncing')
    void loadBackend().then(({ watchContributions }) => {
      if (epoch !== generation || uid !== userId) return
      stopSnapshot = watchContributions(userId, (events, fromCache) => {
        if (epoch !== generation || uid !== userId) return
        mergeRemoteContributions(userId, events)
        if (!fromCache && !pendingContributions(userId).length) update('saved')
        else if (fromCache) update('offline')
      }, () => { if (epoch === generation) update('offline') })
    }).catch(() => { if (epoch === generation) update('offline') })
    void flush()
  })
}
export function subscribeRecordSync(fn: (s: RecordSyncStatus) => void) { listeners.add(fn); fn(status); return () => { listeners.delete(fn) } }
export async function deletePrivateGameRecords(userId: string) {
  generation++
  stopSnapshot?.()
  uid = null
  // Deletes are explicit user actions from the existing account privacy panel.
  const { deleteContributions } = await loadBackend()
  await deleteContributions(userId)
  clearLocalAccountRecords(userId)
}
