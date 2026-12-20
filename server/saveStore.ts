/**
 * Server-only save storage in Cloud Firestore (`sites/{ns}/users/{uid}/private/save`).
 * Only the Admin SDK reads or writes this document; browser rules default-deny it.
 */
import { randomUUID } from 'node:crypto'
import type { DocumentReference, Firestore, Transaction } from 'firebase-admin/firestore'
import {
  ECONOMY,
  applyAction,
  cloneActivity,
  claimsInCollectibleZone,
  createEmptyActivity,
  createEmptySave,
  ERROR_MESSAGES,
  importGuestSave,
  isBasicallyBlank,
  mergeLegacyRecordIntoSave,
  normalizeSave,
  parseCottageClaim,
  pruneClaims,
  sameSaveProgress,
  type ActionDelta,
  type ActionErrorCode,
  type Save,
  type SaveActivity,
} from '../src/shared/economy.ts'
import { coversSeen, mergeSeen, type SeenVersions } from '../src/shared/seenVersions.ts'
import { adminFirestore } from './firebaseAdmin.ts'
import { deleteUserAvatar } from './avatars.ts'
import { leaderboardRef, updateLeaderboard } from './leaderboards.ts'

export interface RateBucket {
  tokens: number
  lastRefillAt: number
}

interface StoredSaveDoc {
  save: Save
  appliedIds: string[]
  activity: SaveActivity
  rateBucket: RateBucket
  revision: string
  branch: string
  backup: BackupInfo | null
  decisionId: string | null
  claimLedger: Save['claims']
  imported: boolean
  leaderboardSynced: boolean
}

interface BackupInfo { id: string; expiresAt: number }
interface Backup extends BackupInfo { save: Save; branch: string }
const BACKUP_MS = 30 * ECONOMY.dayMs

function publicState(doc: StoredSaveDoc, now: number) {
  const { save, appliedIds, revision, branch, backup, decisionId } = doc
  return {
    save, appliedIds, revision, branch, decisionId,
    backup: backup && backup.expiresAt > now ? backup : null,
  }
}

type SaveState = ReturnType<typeof publicState>
type Decision = { ok: true; state: SaveState } | {
  ok: false; status: 400 | 409; error: string; message: string; state?: SaveState
}

function backupsCol(db: Firestore, uid: string) {
  return saveRef(db, uid).collection('backups')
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
        revision: data.revision ?? 'initial',
        branch: data.branch ?? 'initial',
        backup: data.backup ?? null,
        decisionId: data.decisionId ?? null,
        claimLedger: pruneClaims(data.claimLedger ?? save.claims, now),
        imported: data.imported ?? Boolean(save.meta.importedAt),
        leaderboardSynced: data.leaderboardSynced === true,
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
      revision: 'initial',
      branch: 'initial',
      backup: null,
      decisionId: null,
      claimLedger: save.claims,
      imported: false,
      leaderboardSynced: false,
    },
    created: true,
  }
}

function seedClaimActivityFromSave(activity: SaveActivity, save: Save, now: number): SaveActivity {
  const next = cloneActivity(activity)
  let lastDaily = next.lastDailyAt ?? 0
  let lastDailyFish = next.lastDailyFishAt ?? 0
  let lastCottage = next.lastCottageAt ?? 0
  const starTimes = new Set<number>(next.recentStars)
  const cottageTimes = new Set<number>(next.recentCottage)
  for (const [key, value] of Object.entries(save.claims)) {
    if (key.startsWith('cottage:')) {
      const parsed = parseCottageClaim(value)
      if (!parsed || parsed.lastAt > now + 60_000) continue
      if (parsed.lastAt > lastCottage) lastCottage = parsed.lastAt
      if (now - parsed.lastAt < ECONOMY.dailyMinIntervalMs) {
        const cutoff = now - ECONOMY.dailyMinIntervalMs + 1
        for (let i = 0; i < parsed.count; i++) {
          const ts = Math.max(cutoff, parsed.lastAt - i * 60_000)
          cottageTimes.add(ts)
        }
      }
      continue
    }
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0 || value > now + 60_000) continue
    if (key.startsWith('daily:')) {
      if (value > lastDaily) lastDaily = value
    } else if (key.startsWith('fish-daily:')) {
      if (value > lastDailyFish) lastDailyFish = value
    } else if (key.startsWith('star:') && now - value < ECONOMY.dailyMinIntervalMs) {
      starTimes.add(value)
    }
  }
  if (lastDaily > 0) next.lastDailyAt = lastDaily
  if (lastDailyFish > 0) next.lastDailyFishAt = lastDailyFish
  if (lastCottage > 0) next.lastCottageAt = lastCottage
  next.recentStars = [...starTimes].sort((a, b) => a - b).slice(-100)
  next.recentCottage = [...cottageTimes].sort((a, b) => a - b).slice(-250)
  return next
}

export async function loadUserSave(uid: string, now = Date.now(), seen: SeenVersions = {}): Promise<SaveState> {
  const db = await adminFirestore()
  const ref = saveRef(db, uid)
  return db.runTransaction(async (tx) => {
    const { doc, created } = await readOrInitDoc(tx, db, uid, now)
    const refilled = refillBucket(doc.rateBucket, now)
    if (refilled.tokens < 1) {
      throw new RateLimitedError(Math.ceil(((1 - refilled.tokens) / ECONOMY.rateBucketRefillPerSec) * 1000))
    }
    const expired = doc.backup && doc.backup.expiresAt <= now
      ? await tx.get(backupsCol(db, uid).where('expiresAt', '<=', now).limit(100)) : null
    const needsProjection = !doc.leaderboardSynced
    if (needsProjection) {
      await updateLeaderboard(tx, db, saveNamespace(), uid, doc.save)
      doc.leaderboardSynced = true
    }
    const mergedSeen = mergeSeen(doc.save.meta.seen ?? {}, seen)
    const newSeen = !coversSeen(doc.save.meta.seen, mergedSeen)
    if (newSeen) doc.save.meta.seen = mergedSeen
    if (expired) {
      for (const snapshot of expired.docs) tx.delete(snapshot.ref)
      doc.backup = null
      doc.revision = randomUUID()
      tx.set(ref, doc)
    } else if (created || newSeen) {
      tx.set(ref, { ...doc, rateBucket: { tokens: refilled.tokens - 1, lastRefillAt: now } })
    } else if (needsProjection) {
      tx.set(ref, doc)
    }
    return publicState(doc, now)
  })
}

export async function setUserLeaderboardVisibility(uid: string, show: boolean, now: number): Promise<SaveState> {
  const db = await adminFirestore()
  return db.runTransaction(async (tx) => {
    const { doc } = await readOrInitDoc(tx, db, uid, now)
    const rateBucket = consumeToken(doc.rateBucket, now)
    const save = { ...doc.save, showOnLeaderboards: show }
    await updateLeaderboard(tx, db, saveNamespace(), uid, save)
    const next = { ...doc, save, rateBucket, leaderboardSynced: true }
    tx.set(saveRef(db, uid), next)
    return publicState(next, now)
  })
}

export async function actOnUserSave(
  uid: string,
  actions: unknown[],
  now = Date.now(),
  branch?: string,
): Promise<SaveState & { results: ActionOutcome[]; staleBranch: boolean }> {
  const db = await adminFirestore()
  const ref = saveRef(db, uid)
  return db.runTransaction(async (tx) => {
    const { doc } = await readOrInitDoc(tx, db, uid, now)
    const rateBucket = consumeToken(doc.rateBucket, now)
    if (branch !== undefined && branch !== doc.branch) {
      return { ...publicState(doc, now), results: [], staleBranch: true }
    }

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
      if (raw && typeof raw === 'object' && 'type' in raw && raw.type === 'claim'
        && 'key' in raw && typeof raw.key === 'string'
        && (raw.key.startsWith('daily:') || raw.key.startsWith('star:') || raw.key.startsWith('starbits:') || raw.key.startsWith('present:'))
        && Object.hasOwn(doc.claimLedger, raw.key)) {
        results.push({ id: rawId, status: 'rejected', error: 'already_claimed', message: ERROR_MESSAGES.already_claimed })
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
    const next = {
      ...doc, save, appliedIds: boundedIds, activity, rateBucket,
      revision: save === doc.save ? doc.revision : randomUUID(),
      claimLedger: pruneClaims({ ...doc.claimLedger, ...save.claims }, now),
      leaderboardSynced: true,
    }
    if (!doc.leaderboardSynced || save.wallet.earned.pearls !== doc.save.wallet.earned.pearls
      || save.wallet.earned.starlights !== doc.save.wallet.earned.starlights) {
      await updateLeaderboard(tx, db, saveNamespace(), uid, save)
    }
    tx.set(ref, next)
    return { ...publicState(next, now), results, staleBranch: false }
  })
}

type SaveSelection =
  | { op: 'import'; save: unknown; id?: string; revision?: string }
  | { op: 'resolve'; save: unknown; choice: 'account' | 'browser'; id: string; revision: string }
  | { op: 'restore'; backupId: string; id: string; revision: string }

export async function selectUserSave(uid: string, selection: SaveSelection, now = Date.now()): Promise<Decision> {
  const db = await adminFirestore()
  const ref = saveRef(db, uid)
  const backups = backupsCol(db, uid)
  return db.runTransaction(async (tx) => {
    const { doc } = await readOrInitDoc(tx, db, uid, now)
    const state = publicState(doc, now)
    const conflict = (error: string, message: string): Decision => ({ ok: false, status: 409, error, message, state })
    if (selection.id && selection.id === doc.decisionId) return { ok: true, state }
    if (selection.revision !== undefined && selection.revision !== doc.revision) {
      return conflict('stale_save', 'Your account save changed. Please check the latest progress.')
    }
    const rateBucket = consumeToken(doc.rateBucket, now)
    let activeSave = doc.save
    let activeBranch = doc.branch
    let backup: Backup | undefined
    let imported = doc.imported
    if (selection.op === 'restore') {
      if (!state.backup || state.backup.id !== selection.backupId) {
        return conflict('backup_unavailable', 'This backup is no longer available.')
      }
      const snapshot = await tx.get(backups.doc(state.backup.id))
      const other = snapshot.data() as Backup | undefined
      if (!other || other.expiresAt <= now) return conflict('backup_unavailable', 'This backup is no longer available.')
      backup = { id: other.id, expiresAt: now + BACKUP_MS, save: doc.save, branch: doc.branch }
      activeSave = other.save
      activeBranch = other.branch
    } else {
      const guest = normalizeSave(selection.save, now, 'guest', { strictVersion: true })
      if (!guest) return { ok: false, status: 400, error: 'invalid_import', message: ERROR_MESSAGES.invalid_import }
      const accountBlank = isBasicallyBlank(doc.save)
      const guestBlank = isBasicallyBlank(guest)
      if (selection.op === 'import') {
        if (!selection.id && doc.imported) {
          return conflict('already_imported', 'A guest save has already been imported into this account.')
        }
        if (!accountBlank || (selection.id && guestBlank)) {
          return conflict('choice_required', 'Check which save you want to keep.')
        }
      } else if (accountBlank || guestBlank || sameSaveProgress(guest, doc.save)) {
        return conflict('stale_save', 'Your saved progress changed. Please check the latest progress.')
      }

      // Reuse the guest wallet and inventory clamps, with an empty destination for this separate save.
      const empty = createEmptySave(guest.meta.createdAt, 'cloud')
      const result = importGuestSave(empty, selection.save, now)
      if (!result.ok) return { ok: false, status: 400, error: result.error, message: result.message }
      const guestSave = result.save
      guestSave.meta.updatedAt = guest.meta.updatedAt
      const guestBranch = randomUUID()
      if (selection.op === 'resolve' && selection.choice === 'account') {
        backup = { id: randomUUID(), expiresAt: now + BACKUP_MS, save: guestSave, branch: guestBranch }
      } else {
        // Even the small amount of progress below the choice threshold stays recoverable.
        if (!sameSaveProgress(doc.save, empty)) {
          backup = { id: randomUUID(), expiresAt: now + BACKUP_MS, save: doc.save, branch: doc.branch }
        }
        activeSave = guestSave
        activeBranch = guestBranch
      }
      imported = true
    }

    const expired = backup ? await tx.get(backups.where('expiresAt', '<=', now).limit(100)) : null
    // Visibility belongs to the account even when another save becomes active.
    activeSave = { ...activeSave, showOnLeaderboards: doc.save.showOnLeaderboards !== false }
    if (doc.save.meta.seen) {
      activeSave.meta = { ...activeSave.meta, seen: mergeSeen(doc.save.meta.seen, activeSave.meta.seen ?? {}) }
    }
    // Changing save branches must preserve the account's calendar and claimed collectibles.
    const collectibleZone = doc.save.collectibleZone ?? activeSave.collectibleZone
    if (collectibleZone) {
      activeSave = {
        ...activeSave,
        collectibleZone,
        claims: claimsInCollectibleZone(activeSave.claims, collectibleZone, now),
      }
    }
    const collectibleLedger = claimsInCollectibleZone(doc.claimLedger, activeSave.collectibleZone, now)
    for (const [key, value] of Object.entries(collectibleLedger)) {
      if (/^(?:star:[a-z0-9-]+|starbits|present:[a-z0-9-]+):\d{4}-\d{2}-\d{2}$/.test(key)
        && !Object.hasOwn(activeSave.claims, key)) activeSave.claims[key] = value
    }
    activeSave.claims = pruneClaims(activeSave.claims, now)
    const next: StoredSaveDoc = {
      ...doc, save: activeSave, branch: activeBranch, rateBucket, imported,
      revision: randomUUID(), decisionId: selection.id ?? null,
      backup: backup ? { id: backup.id, expiresAt: backup.expiresAt } : doc.backup,
      activity: seedClaimActivityFromSave(doc.activity, activeSave, now),
      claimLedger: pruneClaims(claimsInCollectibleZone({ ...activeSave.claims, ...doc.claimLedger }, activeSave.collectibleZone, now), now),
      leaderboardSynced: true,
    }
    await updateLeaderboard(tx, db, saveNamespace(), uid, activeSave)
    if (backup && expired) {
      for (const snapshot of expired.docs) tx.delete(snapshot.ref)
      tx.set(backups.doc(backup.id), backup)
    }
    tx.set(ref, next)
    return { ok: true, state: publicState(next, now) }
  })
}

export async function deleteUserSave(uid: string): Promise<void> {
  const db = await adminFirestore()
  const ref = saveRef(db, uid)
  const [legacySnap, backupSnap] = await Promise.all([legacyRecordsCol(db, uid).get(), backupsCol(db, uid).get()])
  const refs = [ref, leaderboardRef(db, saveNamespace(), uid), ...legacySnap.docs.map((d) => d.ref), ...backupSnap.docs.map((d) => d.ref)]
  for (let start = 0; start < refs.length; start += 400) {
    const batch = db.batch()
    for (const target of refs.slice(start, start + 400)) batch.delete(target)
    await batch.commit()
  }
  await deleteUserAvatar(db, saveNamespace(), uid, { includeLimit: true })
}
