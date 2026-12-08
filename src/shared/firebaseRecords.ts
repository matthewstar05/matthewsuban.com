/** Deferred full Firestore backend. Imported only once an account UID exists. */
import { collection, doc, getDocs, onSnapshot, runTransaction, writeBatch } from 'firebase/firestore'
import { getCollections } from './collections'
import { getFirebaseDb } from './firebase'
import type { RecordContribution } from './gameRecords'
function records(uid: string) { return collection(doc(getCollections(getFirebaseDb()).users, uid), 'gameRecords') }
export function watchContributions(uid: string, receive: (events: Record<string, unknown>, fromCache: boolean) => void, failed: () => void) {
  return onSnapshot(records(uid), { includeMetadataChanges: true }, (snapshot) => {
    receive(Object.fromEntries(snapshot.docs.map((d) => [d.id, d.data()])), snapshot.metadata.fromCache)
  }, failed)
}
export async function uploadContribution(uid: string, id: string, value: RecordContribution, isCurrent: () => boolean) {
  const ref = doc(records(uid), id)
  await runTransaction(getFirebaseDb(), async (tx) => {
    const existing = await tx.get(ref)
    if (!isCurrent()) throw new Error('Account changed')
    if (!existing.exists()) tx.set(ref, value)
  })
}
export async function deleteContributions(uid: string) {
  const docs = await getDocs(records(uid))
  for (let start = 0; start < docs.docs.length; start += 400) {
    const batch = writeBatch(getFirebaseDb())
    for (const snapshot of docs.docs.slice(start, start + 400)) batch.delete(snapshot.ref)
    await batch.commit()
  }
}
