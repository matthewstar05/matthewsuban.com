/**
 * Server-only save storage in Cloud Firestore (`sites/{ns}/users/{uid}/private/save`).
 * Only the Admin SDK reads or writes this document; browser rules default-deny it.
 */
import type { DocumentReference, Firestore, Transaction } from 'firebase-admin/firestore'
import {
  ECONOMY,
  applyAction,
  cloneActivity,
  createEmptyActivity,
  createEmptySave,
  importGuestSave,
  mergeLegacyRecordIntoSave,
  normalizeSave,
  type ActionDelta,
  type ActionErrorCode,
  type ImportClamp,
  type Save,
  type SaveActivity,
} from '../src/shared/economy.ts'
import { adminFirestore } from './firebaseAdmin.ts'

export interface RateBucket {
  tokens: number
  lastRefillAt: number
}

interface StoredSaveDoc {
  save: Save
  appliedIds: string[]
  activity: SaveActivity
  rateBucket: RateBucket
}

export interface ActionOutcome {
  id: string
  status: 'applied' | 'duplicate' | 'rejected'
  delta?: ActionDelta
  error?: ActionErrorCode
  message?: string
}

export class RateLimitedError extends Error {
  readonly retryAfterMs: number
  constructor(retryAfterMs: number) {
    super('Too many save requests. Try again in a moment.')
    this.retryAfterMs = retryAfterMs
  }
}

export function saveNamespace(): string {
  const ns = process.env.FIREBASE_NAMESPACE?.trim() || process.env.VITE_FIRESTORE_NAMESPACE?.trim() || 'main'
  return /^[a-zA-Z0-9_-]{1,64}$/.test(ns) ? ns : 'main'
}

function saveRef(db: Firestore, uid: string): DocumentReference {
  return db.doc(`sites/${saveNamespace()}/users/${uid}/private/save`)
}

function legacyRecordsCol(db: Firestore, uid: string) {
  return db.collection(`sites/${saveNamespace()}/users/${uid}/gameRecords`)
}

function cleanAppliedIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id))
    .slice(-ECONOMY.recentActionIdsCap)
}

function cleanRateBucket(raw: unknown, now: number): RateBucket {
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>
    const tokens = typeof obj.tokens === 'number' && Number.isFinite(obj.tokens)
      ? Math.max(0, Math.min(ECONOMY.rateBucketCapacity, obj.tokens))
      : ECONOMY.rateBucketCapacity
    const lastRefillAt = typeof obj.lastRefillAt === 'number' && Number.isSafeInteger(obj.lastRefillAt) && obj.lastRefillAt > 0
      ? Math.min(now, obj.lastRefillAt)
      : now
    return { tokens, lastRefillAt }
  }
  return { tokens: ECONOMY.rateBucketCapacity, lastRefillAt: now }
}

function refillBucket(bucket: RateBucket, now: number): RateBucket {
  const elapsedSec = Math.max(0, (now - bucket.lastRefillAt) / 1000)
  return {
    tokens: Math.min(ECONOMY.rateBucketCapacity, bucket.tokens + elapsedSec * ECONOMY.rateBucketRefillPerSec),
    lastRefillAt: now,
  }
}

function consumeToken(bucket: RateBucket, now: number): RateBucket {
  const refilled = refillBucket(bucket, now)
  if (refilled.tokens < 1) {
    const missing = 1 - refilled.tokens
    throw new RateLimitedError(Math.ceil((missing / ECONOMY.rateBucketRefillPerSec) * 1000))
  }
  return { tokens: refilled.tokens - 1, lastRefillAt: now }
}

async function readOrInitDoc(
  tx: Transaction,
  db: Firestore,
  uid: string,
  now: number,
): Promise<{ doc: StoredSaveDoc; created: boolean }> {
  const ref = saveRef(db, uid)
  const snap = await tx.get(ref)
  if (snap.exists) {
    const data = snap.data() as Partial<StoredSaveDoc>
    const save = normalizeSave(data.save, now, 'cloud') ?? createEmptySave(now, 'cloud')
    return {
      doc: {
        save,
        appliedIds: cleanAppliedIds(data.appliedIds),
        activity: cloneActivity(data.activity),
        rateBucket: cleanRateBucket(data.rateBucket, now),
      },
      created: false,
    }
  }

  // First time this account loads v2: migrate any existing task-50 gameRecords once via Admin SDK.
  let save = createEmptySave(now, 'cloud')
  const legacySnap = await tx.get(legacyRecordsCol(db, uid))
  if (!legacySnap.empty) {
    for (const d of legacySnap.docs) {
      save = mergeLegacyRecordIntoSave(save, d.data(), now)
    }
    save.meta.migratedFromGameRecords = true
  }
  return {
    doc: {
      save,
      appliedIds: [],
      activity: createEmptyActivity(),
      rateBucket: { tokens: ECONOMY.rateBucketCapacity, lastRefillAt: now },
    },
    created: true,
  }
}

function seedClaimActivityFromSave(activity: SaveActivity, save: Save, now: number): SaveActivity {
  const next = cloneActivity(activity)
  let lastDaily = next.lastDailyAt ?? 0
  const starTimes = new Set<number>(next.recentStars)
  for (const [key, value] of Object.entries(save.claims)) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0 || value > now + 60_000) continue
    if (key.startsWith('daily:')) {
      if (value > lastDaily) lastDaily = value
    } else if (key.startsWith('star:') && now - value < ECONOMY.dailyMinIntervalMs) {
      starTimes.add(value)
    }
  }
  if (lastDaily > 0) next.lastDailyAt = lastDaily
  next.recentStars = [...starTimes].sort((a, b) => a - b).slice(-100)
  return next
}

export async function loadUserSave(uid: string, now = Date.now()): Promise<{ save: Save; appliedIds: string[] }> {
  const db = await adminFirestore()
  const ref = saveRef(db, uid)
  return db.runTransaction(async (tx) => {
    const { doc, created } = await readOrInitDoc(tx, db, uid, now)
    const refilled = refillBucket(doc.rateBucket, now)
    if (refilled.tokens < 1) {
      throw new RateLimitedError(Math.ceil(((1 - refilled.tokens) / ECONOMY.rateBucketRefillPerSec) * 1000))
    }
    if (created) {
      tx.set(ref, { ...doc, rateBucket: { tokens: refilled.tokens - 1, lastRefillAt: now } })
    }
    return { save: doc.save, appliedIds: doc.appliedIds }
  })
}

export async function actOnUserSave(
  uid: string,
  actions: unknown[],
  now = Date.now(),
): Promise<{ save: Save; results: ActionOutcome[]; appliedIds: string[] }> {
  const db = await adminFirestore()
  const ref = saveRef(db, uid)
  return db.runTransaction(async (tx) => {
    const { doc } = await readOrInitDoc(tx, db, uid, now)
    const rateBucket = consumeToken(doc.rateBucket, now)

    let save = doc.save
    let activity = doc.activity
    const appliedIds = [...doc.appliedIds]
    const seen = new Set(appliedIds)
    const results: ActionOutcome[] = []

    for (const raw of actions) {
      const rawId = raw && typeof raw === 'object' && 'id' in raw && typeof (raw as { id?: unknown }).id === 'string'
        ? (raw as { id: string }).id
        : ''
      if (rawId && seen.has(rawId)) {
        results.push({ id: rawId, status: 'duplicate' })
        continue
      }
      const res = applyAction(save, raw, now, activity)
      if (!res.ok) {
        results.push({ id: rawId, status: 'rejected', error: res.error, message: res.message })
        continue
      }
      save = res.save
      activity = res.activity
      seen.add(rawId)
      appliedIds.push(rawId)
      results.push({ id: rawId, status: 'applied', delta: res.delta })
    }

    const boundedIds = appliedIds.slice(-ECONOMY.recentActionIdsCap)
    tx.set(ref, { save, appliedIds: boundedIds, activity, rateBucket })
    return { save, results, appliedIds: boundedIds }
  })
}

export async function importIntoUserSave(
  uid: string,
  rawGuestSave: unknown,
  now = Date.now(),
): Promise<
  | { ok: true; save: Save; imported: true; clamped: boolean; importClamp: ImportClamp | null; appliedIds: string[] }
  | { ok: false; status: 400 | 409; error: string; message: string; save?: Save }
> {
  const db = await adminFirestore()
  const ref = saveRef(db, uid)
  return db.runTransaction(async (tx) => {
    const { doc } = await readOrInitDoc(tx, db, uid, now)
    const rateBucket = consumeToken(doc.rateBucket, now)

    if (doc.save.meta.importedAt) {
      return {
        ok: false,
        status: 409,
        error: 'already_imported',
        message: 'A guest save has already been imported into this account.',
        save: doc.save,
      }
    }

    const res = importGuestSave(doc.save, rawGuestSave, now)
    if (!res.ok) {
      return { ok: false, status: 400, error: res.error, message: res.message }
    }

    // Carry any guest claim timestamps into the server guard so a daily/star can't be double-claimed right after import.
    const activity = seedClaimActivityFromSave(doc.activity, res.save, now)
    tx.set(ref, { save: res.save, appliedIds: doc.appliedIds, activity, rateBucket })
    return {
      ok: true,
      save: res.save,
      imported: true,
      clamped: res.clamped,
      importClamp: res.importClamp ?? null,
      appliedIds: doc.appliedIds,
    }
  })
}

export async function deleteUserSave(uid: string): Promise<void> {
  const db = await adminFirestore()
  const ref = saveRef(db, uid)
  const legacySnap = await legacyRecordsCol(db, uid).get()
  const refs = [ref, ...legacySnap.docs.map((d) => d.ref)]
  for (let start = 0; start < refs.length; start += 400) {
    const batch = db.batch()
    for (const target of refs.slice(start, start + 400)) batch.delete(target)
    await batch.commit()
  }
}
