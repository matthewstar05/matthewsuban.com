import type { App } from 'firebase-admin/app'
import type { Firestore } from 'firebase-admin/firestore'

const APP_NAME = 'ms-web-hevy-archive'
let cachedApp: App | undefined

function configuration(): { projectId: string; serviceAccount?: Record<string, unknown> } | null {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim()
  if (emulator) return { projectId: projectId || process.env.GCLOUD_PROJECT?.trim() || 'demo-msweb-29031' }
  if (!projectId) return null

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  if (!raw) return null
  try {
    const serviceAccount = JSON.parse(raw) as Record<string, unknown>
    if (serviceAccount.project_id !== projectId || !serviceAccount.client_email || !serviceAccount.private_key) return null
    return { projectId, serviceAccount }
  } catch {
    return null
  }
}

export function archiveConfigured(): boolean {
  return configuration() !== null
}

async function adminApp(): Promise<App> {
  if (cachedApp) return cachedApp
  const config = configuration()
  if (!config) throw new Error('Workout archive is not configured')

  const { cert, getApps, initializeApp } = await import('firebase-admin/app')
  cachedApp = getApps().find(app => app.name === APP_NAME)
    ?? initializeApp({
      projectId: config.projectId,
      ...(config.serviceAccount ? { credential: cert(config.serviceAccount as Parameters<typeof cert>[0]) } : {}),
    }, APP_NAME)
  return cachedApp
}

export async function adminFirestore(): Promise<Firestore> {
  const [{ getFirestore }, app] = await Promise.all([import('firebase-admin/firestore'), adminApp()])
  return getFirestore(app)
}

export async function verifyWorkoutAdmin(token: string): Promise<boolean> {
  if (!token.trim() || !archiveConfigured()) return false
  try {
    const [{ getAuth }, app] = await Promise.all([import('firebase-admin/auth'), adminApp()])
    const decoded = await getAuth(app).verifyIdToken(token, true)
    return decoded.admin === true
  } catch {
    return false
  }
}

export async function verifyUserToken(
  token: string,
): Promise<{ uid: string; admin: boolean; name?: string; picture?: string } | null> {
  if (!token.trim() || !archiveConfigured()) return null
  try {
    const [{ getAuth }, app] = await Promise.all([import('firebase-admin/auth'), adminApp()])
    const decoded = await getAuth(app).verifyIdToken(token, true)
    if (!decoded.uid) return null
    return {
      uid: decoded.uid,
      admin: decoded.admin === true,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
      picture: typeof decoded.picture === 'string' ? decoded.picture : undefined,
    }
  } catch {
    return null
  }
}
