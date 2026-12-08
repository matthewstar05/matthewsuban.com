import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore'
import { emulatorHost, getOrInitApp } from './firebaseAuth'

// Existing data-page facade. The island auth UI imports firebaseAuth directly instead.
export { firebaseProjectId, getFirebaseAuth, isFirebaseConfigured } from './firebaseAuth'
let cachedDb: Firestore | null = null
let emulatorBound = false
export function getFirebaseDb(): Firestore {
  if (!cachedDb) cachedDb = getFirestore(getOrInitApp())
  const host = emulatorHost()
  if (host && !emulatorBound) {
    emulatorBound = true
    connectFirestoreEmulator(cachedDb, host, 8080)
  }
  return cachedDb
}
