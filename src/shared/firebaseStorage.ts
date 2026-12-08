import { connectStorageEmulator, getStorage, type FirebaseStorage } from 'firebase/storage'
import { emulatorHost, getOrInitApp } from './firebaseAuth'

/** Account photo editor only. Island identity and game records never import Storage. */
let cachedStorage: FirebaseStorage | null = null
let emulatorBound = false
export function getFirebaseStorage(): FirebaseStorage {
  if (!cachedStorage) cachedStorage = getStorage(getOrInitApp())
  const host = emulatorHost()
  if (host && !emulatorBound) {
    emulatorBound = true
    connectStorageEmulator(cachedStorage, host, 9199)
  }
  return cachedStorage
}
