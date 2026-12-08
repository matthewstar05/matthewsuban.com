import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'

/**
 * Auth-only Firebase initialization. Safe for the deferred island account UI: it imports
 * neither the Firestore database nor the account editor Storage client.
 */
function readConfig() {
  const env = import.meta.env
  return {
    apiKey: env.VITE_FIREBASE_API_KEY?.trim() ?? '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '',
    projectId: env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ?? '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '',
    appId: env.VITE_FIREBASE_APP_ID?.trim() ?? '',
    ...(env.VITE_FIREBASE_MEASUREMENT_ID?.trim() ? { measurementId: env.VITE_FIREBASE_MEASUREMENT_ID.trim() } : {}),
  }
}

export function isFirebaseConfigured(): boolean {
  const { apiKey, projectId, appId } = readConfig()
  return Boolean(apiKey && projectId && appId && !apiKey.startsWith('your-'))
}

export function firebaseProjectId(): string {
  return readConfig().projectId || 'msweb-29031'
}

export function getOrInitApp(): FirebaseApp {
  if (getApps().length) return getApp()
  const cfg = readConfig()
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase is not configured (set public VITE_FIREBASE_* variables in .env.local or Vercel).')
  }
  return initializeApp(cfg)
}

let cachedAuth: Auth | null = null
let emulatorBound = false

export function emulatorHost(): string | null {
  if (typeof location === 'undefined') return null
  const override = (globalThis as { __FIREBASE_EMULATOR_HOST__?: string }).__FIREBASE_EMULATOR_HOST__
  if (override) return override
  const envFlag = import.meta.env.VITE_USE_FIREBASE_EMULATOR
  if (envFlag === '1' || envFlag === 'true') return '127.0.0.1'
  return null
}

export function getFirebaseAuth(): Auth {
  if (!cachedAuth) cachedAuth = getAuth(getOrInitApp())
  const host = emulatorHost()
  if (host && !emulatorBound) {
    emulatorBound = true
    connectAuthEmulator(cachedAuth, `http://${host}:9099`, { disableWarnings: true })
  }
  return cachedAuth
}

