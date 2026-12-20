/**
 * Firebase-free browser save module (task 98).
 * - Guests store `Save` (v2) locally in `localStorage['island-save-v2']` (with in-memory fallback).
 * - Signed-in visitors sync solely through `POST /api/save` using an ID token from the Auth caller.
 * - Both paths run the exact same reducer (`applyAction`) from `./economy`.
 */
import type { AuthState } from './auth'
import { localSeen, SEEN_CHANGED, showAccountSeen } from './seen'
import { coversSeen } from './seenVersions'
import {
  ECONOMY,
  LEGACY_CHESS_KEY,
  LEGACY_DISCOVERIES_KEY,
  LEGACY_FISHING_KEY,
  LEGACY_RECORDS_KEY_V1,
  LEGACY_RECORDS_KEY_V2,
  SAVE_KEY,
  SAVE_VERSION,
  applyAction,
  cloneActivity,
  cloneSave,
  createEmptyActivity,
  createEmptySave,
  isBasicallyBlank,
  localDateKey,
  sameSaveProgress,
  mergeLegacyRecordIntoSave,
  normalizeSave,
  type ActionDelta,
  type ActionErrorCode,
  type ChessOutcome,
  type Currency,
  type FishJournalEntry,
  type ImportClamp,
  type InventoryFish,
  type Save,
  type SaveAction,
  type SaveActionInput,
  type SaveActivity,
  type SecretId,
  type Wallet,
} from './economy'

export {
  ECONOMY,
  SAVE_KEY,
  SAVE_VERSION,
  type ActionDelta,
  type ActionErrorCode,
  type ChessOutcome,
  type Currency,
  type FishJournalEntry,
  type ImportClamp,
  type InventoryFish,
  type Save,
  type SaveAction,
  type SaveActionInput,
  type SaveActivity,
  type SecretId,
  type Wallet,
}

export const SAVE_CHANGED_EVENT = 'island-save-changed'
export const SAVE_REJECTED_EVENT = 'island-save-rejected'

export type SaveSyncStatus = 'guest' | 'syncing' | 'saved' | 'offline'

export type ActResult =
  | { ok: true; id: string; save: Save; delta: ActionDelta }
  | { ok: false; id: string; error: ActionErrorCode; message: string }

interface GuestBucket {
  save: Save
  activity: SaveActivity
  appliedIds: string[]
}

type QueuedAction = SaveAction & { branch?: string }
export interface SaveBackup { id: string; expiresAt: number }

interface AccountBucket {
  confirmedSave: Save
  pending: QueuedAction[]
  branch: string
  revision: string
  syncedAt: number
  appliedIds: string[]
  activity: SaveActivity
}

interface LocalStore {
  version: typeof SAVE_VERSION
  legacyImported: boolean
  discoveriesImported: boolean
  guest: GuestBucket
  accounts: Record<string, AccountBucket>
}

interface TokenSource {
  getIdToken(forceRefresh?: boolean): Promise<string>
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

const newId = () =>
  globalThis.crypto?.randomUUID?.()
  ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

const emptyGuest = (now = Date.now()): GuestBucket => ({
  save: createEmptySave(now, 'guest'),
  activity: createEmptyActivity(),
  appliedIds: [],
})

const emptyAccount = (now = Date.now()): AccountBucket => ({
  confirmedSave: createEmptySave(now, 'cloud'),
  pending: [],
  branch: 'initial',
  revision: 'initial',
  syncedAt: 0,
  appliedIds: [],
  activity: createEmptyActivity(),
})

let memory: LocalStore = {
  version: SAVE_VERSION,
  legacyImported: false,
  discoveriesImported: false,
  guest: emptyGuest(),
  accounts: {},
}
let owner: string | null = null
let activeUser: TokenSource | null = null
let loadedUid: string | null = null
let lastLoadAt = 0
let lastStorageValue: string | null | undefined
let status: SaveSyncStatus = 'guest'
let lastNotice = ''
let started = false
let generation = 0
let syncing = false
let resyncRequested = false
let resyncReload = false
let choiceChecked = false
let choiceController: AbortController | null = null
let backup: SaveBackup | null = null
const DEFERRED_CHOICE_KEY = 'island-save-choice-deferred'
const DECISION_KEY = 'island-save-choice-pending'
const syncWaiters = new Set<() => void>()
const backupListeners = new Set<(backup: SaveBackup | null) => void>()

function sessionValue(key: string, value?: string): string | null {
  try {
    if (value === '') sessionStorage.removeItem(key)
    else if (value !== undefined) sessionStorage.setItem(key, value)
    return sessionStorage.getItem(key)
  } catch { return null }
}

function deferredChoice(uid?: string): string | null {
  // Firebase sign-in spans tabs. Keep the deferral for that sign-in across tabs too.
  let shared: string | null = null
  try {
    if (uid === '') localStorage.removeItem(DEFERRED_CHOICE_KEY)
    else if (uid !== undefined) localStorage.setItem(DEFERRED_CHOICE_KEY, uid)
    shared = localStorage.getItem(DEFERRED_CHOICE_KEY)
  } catch { /* Fall back to this tab's session storage. */ }
  return sessionValue(DEFERRED_CHOICE_KEY, uid) ?? shared
}

function updateBackup(next: SaveBackup | null) {
  if (backup?.id === next?.id && backup?.expiresAt === next?.expiresAt) return
  backup = next
  for (const listener of backupListeners) listener(backup)
}

export function subscribeSaveBackup(listener: (value: SaveBackup | null) => void): () => void {
  backupListeners.add(listener)
  listener(backup)
  return () => { backupListeners.delete(listener) }
}

const saveListeners = new Set<(save: Save) => void>()
const statusListeners = new Set<(status: SaveSyncStatus, notice: string) => void>()

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function cleanActionList(raw: unknown): QueuedAction[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((item): item is QueuedAction =>
    isObj(item) && typeof item.id === 'string' && typeof item.type === 'string',
  ).slice(-200)
}

function cleanAppliedIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 80)
    .slice(-ECONOMY.recentActionIdsCap)
}

function replayAccount(bucket: AccountBucket, now = Date.now()): { save: Save; activity: SaveActivity } {
  let save = cloneSave(bucket.confirmedSave)
  let activity = cloneActivity(bucket.activity)
  for (const action of bucket.pending) {
    if (action.branch && action.branch !== bucket.branch) continue
    const res = applyAction(save, action, now, activity)
    if (res.ok) {
      save = res.save
      activity = res.activity
    }
  }
  return { save, activity }
}

function migrateLegacySources(store: LocalStore, now: number): void {
  const prevV2 = readJson(LEGACY_RECORDS_KEY_V2)
  const prevV1 = prevV2 === null ? readJson(LEGACY_RECORDS_KEY_V1) : null
  const prevObj = isObj(prevV2) ? prevV2 : isObj(prevV1) ? prevV1 : null

  const alreadyLegacy = prevObj?.legacyImported === true
  const alreadyDiscoveries = prevObj?.discoveriesImported === true

  let guestSave = store.guest.save
  if (prevObj) {
    const guestBucket = isObj(prevObj.guest) ? prevObj.guest : {}
    const events = isObj(guestBucket.events) ? guestBucket.events : {}
    for (const event of Object.values(events)) {
      guestSave = mergeLegacyRecordIntoSave(guestSave, event, now)
    }
  }

  if (!alreadyLegacy) {
    const oldChess = isObj(readJson(LEGACY_CHESS_KEY)) ? readJson(LEGACY_CHESS_KEY) as Record<string, unknown> : {}
    const oldFish = isObj(readJson(LEGACY_FISHING_KEY)) ? readJson(LEGACY_FISHING_KEY) as Record<string, unknown> : {}
    guestSave = mergeLegacyRecordIntoSave(
      guestSave,
      { chess: oldChess.record, fish: oldFish.caught },
      now,
    )
  }

  if (!alreadyDiscoveries) {
    const oldDisc = isObj(readJson(LEGACY_DISCOVERIES_KEY))
      ? readJson(LEGACY_DISCOVERIES_KEY) as Record<string, unknown>
      : {}
    guestSave = mergeLegacyRecordIntoSave(guestSave, { secrets: oldDisc.found }, now)
  }

  store.guest.save = guestSave
  store.legacyImported = true
  store.discoveriesImported = true
}

function readStore(): LocalStore {
  const now = Date.now()
  let rawValue: string | null | undefined
  try {
    rawValue = localStorage.getItem(SAVE_KEY)
  } catch {
    /* Storage unavailable: keep memory copy. */
  }

  let needsPersist = false
  if (rawValue !== undefined && rawValue !== lastStorageValue) {
    lastStorageValue = rawValue
    if (rawValue === null) {
      needsPersist = true
    } else {
      let parsed: unknown = null
      try {
        parsed = JSON.parse(rawValue)
      } catch {
        /* Keep usable in-memory data when storage JSON is corrupt. */
      }
      if (isObj(parsed) && parsed.version === SAVE_VERSION) {
        const rawGuest = isObj(parsed.guest) ? parsed.guest : {}
        const incomingGuest: GuestBucket = {
          save: normalizeSave(rawGuest.save, now, 'guest') ?? createEmptySave(now, 'guest'),
          activity: cloneActivity(isObj(rawGuest.activity) ? rawGuest.activity : undefined),
          appliedIds: cleanAppliedIds(rawGuest.appliedIds),
        }

        const incomingAccounts: Record<string, AccountBucket> = {}
        if (isObj(parsed.accounts)) {
          for (const [uid, val] of Object.entries(parsed.accounts)) {
            if (!uid || !isObj(val)) continue
            incomingAccounts[uid] = {
              confirmedSave: normalizeSave(val.confirmedSave, now, 'cloud') ?? createEmptySave(now, 'cloud'),
              pending: cleanActionList(val.pending),
              branch: typeof val.branch === 'string' ? val.branch : 'initial',
              revision: typeof val.revision === 'string' ? val.revision : 'initial',
              syncedAt: typeof val.syncedAt === 'number' ? val.syncedAt : 0,
              appliedIds: cleanAppliedIds(val.appliedIds),
              activity: cloneActivity(isObj(val.activity) ? val.activity : undefined),
            }
          }
        }

        // Preserve any in-memory pending actions if another tab wrote an older snapshot.
        if (owner && Object.hasOwn(memory.accounts, owner) && Object.hasOwn(incomingAccounts, owner)) {
          const prev = memory.accounts[owner]
          const inc = incomingAccounts[owner]
          const seen = new Set(inc.pending.map((a) => a.id))
          for (const a of prev.pending) {
            if (!seen.has(a.id) && !inc.appliedIds.includes(a.id)) {
              inc.pending.push(a)
              seen.add(a.id)
              needsPersist = true
            }
          }
          if (prev.syncedAt > inc.syncedAt) {
            inc.confirmedSave = prev.confirmedSave
            inc.branch = prev.branch
            inc.revision = prev.revision
            inc.syncedAt = prev.syncedAt
            needsPersist = true
          }
        }

        memory = {
          version: SAVE_VERSION,
          legacyImported: parsed.legacyImported === true,
          discoveriesImported: parsed.discoveriesImported === true,
          guest: incomingGuest,
          accounts: incomingAccounts,
        }
      }
    }
  }

  if (!memory.legacyImported || !memory.discoveriesImported) {
    migrateLegacySources(memory, now)
    needsPersist = true
  }

  if (needsPersist) persist(memory)
  return memory
}

function persist(store: LocalStore): boolean {
  memory = store
  const serialized = JSON.stringify(store)
  if (serialized === lastStorageValue) return false
  try {
    localStorage.setItem(SAVE_KEY, serialized)
    lastStorageValue = serialized
  } catch {
    /* Storage unavailable or quota full: keep working in memory. */
  }
  return true
}

function accountBucket(store: LocalStore, uid: string): AccountBucket {
  if (!Object.hasOwn(store.accounts, uid)) {
    Object.defineProperty(store.accounts, uid, {
      value: emptyAccount(),
      enumerable: true,
      configurable: true,
      writable: true,
    })
  }
  return store.accounts[uid]
}

function notifySave() {
  const current = getSave()
  showAccountSeen(owner ? current.meta.seen : undefined)
  for (const cb of saveListeners) cb(current)
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SAVE_CHANGED_EVENT))
}

function notifyStatus() {
  for (const cb of statusListeners) cb(status, lastNotice)
}

function updateStatus(next: SaveSyncStatus, notice?: string) {
  const nextNotice = notice !== undefined ? notice : lastNotice
  if (status === next && nextNotice === lastNotice) return
  status = next
  lastNotice = nextNotice
  notifyStatus()
}

function setNotice(message: string) {
  lastNotice = message
  notifyStatus()
}

function emitRejected(id: string, error: ActionErrorCode, message: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SAVE_REJECTED_EVENT, { detail: { id, error, message } }))
  }
}

export function getSaveOwner(): string | null {
  return owner
}

/** True once the current owner's save is ready (always true for guests, after initial load for accounts). */
export function isSaveHydrated(): boolean {
  return !owner || loadedUid === owner
}

export function getSaveNotice(): string {
  return lastNotice
}

export function getSave(): Save {
  const store = readStore()
  if (!owner) return cloneSave(store.guest.save)
  const bucket = accountBucket(store, owner)
  return replayAccount(bucket).save
}

export function subscribeSave(cb: (save: Save) => void): () => void {
  saveListeners.add(cb)
  return () => { saveListeners.delete(cb) }
}

export function subscribeSaveStatus(cb: (s: SaveSyncStatus, notice: string) => void): () => void {
  statusListeners.add(cb)
  cb(status, lastNotice)
  return () => { statusListeners.delete(cb) }
}

/**
 * Apply an action through the shared reducer.
 * - Guests update locally and immediately.
 * - Signed-in visitors update optimistically, queue the action, and settle to `/api/save`.
 */
export function act(input: SaveActionInput): ActResult {
  const store = readStore()
  const now = Date.now()
  const action = { ...input, id: input.id && input.id.length > 0 ? input.id : newId() } as SaveAction

  if (!owner) {
    if (store.guest.appliedIds.includes(action.id)) {
      return { ok: true, id: action.id, save: cloneSave(store.guest.save), delta: {} }
    }
    const res = applyAction(store.guest.save, action, now, store.guest.activity)
    if (!res.ok) {
      setNotice(res.message)
      emitRejected(action.id, res.error, res.message)
      return { ok: false, id: action.id, error: res.error, message: res.message }
    }
    store.guest.save = res.save
    store.guest.activity = res.activity
    store.guest.appliedIds = [...store.guest.appliedIds, action.id].slice(-ECONOMY.recentActionIdsCap)
    lastNotice = ''
    persist(store)
    notifySave()
    notifyStatus()
    return { ok: true, id: action.id, save: cloneSave(res.save), delta: res.delta }
  }

  const bucket = accountBucket(store, owner)
  if (bucket.appliedIds.includes(action.id) || bucket.pending.some((a) => a.id === action.id)) {
    return { ok: true, id: action.id, save: replayAccount(bucket, now).save, delta: {} }
  }

  const optimistic = replayAccount(bucket, now)
  const res = applyAction(optimistic.save, action, now, optimistic.activity)
  if (!res.ok) {
    setNotice(res.message)
    emitRejected(action.id, res.error, res.message)
    return { ok: false, id: action.id, error: res.error, message: res.message }
  }

  bucket.pending = [...bucket.pending, { ...action, branch: bucket.syncedAt ? bucket.branch : undefined }]
  lastNotice = ''
  persist(store)
  notifySave()
  void syncNow()
  return { ok: true, id: action.id, save: cloneSave(res.save), delta: res.delta }
}

/** Convenience wrappers matching the existing game callers. */
export function recordChessResult(result: ChessOutcome): ActResult {
  return act({ type: 'chessResult', result })
}

export function recordFishCatch(fishId: string, size: number, opts?: { itemId?: string; holdOverflow?: true }): ActResult {
  return act({
    type: 'catch',
    fishId,
    size,
    day: localDateKey(),
    ...(opts?.itemId ? { itemId: opts.itemId } : {}),
    ...(opts?.holdOverflow ? { holdOverflow: true as const } : {}),
  })
}

export function recordDiscovery(secretId: SecretId): boolean {
  return act({ type: 'discover', secretId }).ok
}

async function postSave(
  user: TokenSource,
  payload: Record<string, unknown>,
  checkCurrent: () => boolean,
): Promise<{ status: number; data: Record<string, unknown> } | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await user.getIdToken(attempt === 1)
    if (!checkCurrent()) return null
    const response = await fetch('/api/save', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    if (response.status === 401 && attempt === 0) continue
    let data: Record<string, unknown> = {}
    try {
      const parsed: unknown = await response.json()
      if (isObj(parsed)) data = parsed
    } catch { /* non-JSON error */ }
    return { status: response.status, data }
  }
  return null
}

function applyServerSave(bucket: AccountBucket, data: Record<string, unknown>, now: number): Save | null {
  const normalized = normalizeSave(data.save, now, 'cloud')
  if (!normalized || typeof data.branch !== 'string' || typeof data.revision !== 'string') return null
  bucket.confirmedSave = normalized
  bucket.branch = data.branch
  bucket.revision = data.revision
  bucket.syncedAt = now
  if (Array.isArray(data.appliedIds)) {
    const ids = cleanAppliedIds(data.appliedIds)
    const idSet = new Set(ids)
    bucket.appliedIds = ids
    bucket.pending = bucket.pending.filter((a) => !idSet.has(a.id))
      .map((a) => a.branch ? a : { ...a, branch: data.branch as string })
  }
  const other = data.backup
  updateBackup(isObj(other) && typeof other.id === 'string' && typeof other.expiresAt === 'number'
    && other.expiresAt > now ? { id: other.id, expiresAt: other.expiresAt } : null)
  return normalized
}

function consumeGuest(store: LocalStore, guest: Save, now: number): void {
  const current = store.guest.save
  if (guest.meta.createdAt === current.meta.createdAt && guest.meta.updatedAt === current.meta.updatedAt
    && sameSaveProgress(guest, current)) store.guest = emptyGuest(now)
}

function decisionKey(uid: string, guest: Save): string {
  return JSON.stringify([uid, guest.meta.createdAt, guest.meta.updatedAt, guest])
}

function pendingDecision(): { id: string; snapshotKey: string; revision: string; choice: string } | null {
  try {
    const value: unknown = JSON.parse(sessionValue(DECISION_KEY) ?? 'null')
    if (isObj(value) && typeof value.id === 'string' && typeof value.snapshotKey === 'string'
      && typeof value.revision === 'string' && typeof value.choice === 'string') {
      return { id: value.id, snapshotKey: value.snapshotKey, revision: value.revision, choice: value.choice }
    }
  } catch { /* A previous session receipt may be unavailable. */ }
  return null
}

async function checkSignInChoice(uid: string, user: TokenSource, isCurrent: () => boolean): Promise<boolean> {
  if (choiceChecked) return true
  const store = readStore()
  const { confirmedSave: account, revision } = accountBucket(store, uid)
  const browser = cloneSave(store.guest.save)
  if (deferredChoice() === uid || sameSaveProgress(browser, account) || isBasicallyBlank(browser)) {
    choiceChecked = true
    return true
  }

  const snapshotKey = decisionKey(uid, browser)
  let stale = false
  const select = async (choice?: 'browser' | 'account'): Promise<boolean> => {
    if (!isCurrent()) return false
    const intent = choice ?? 'import'
    const prior = pendingDecision()
    const id = prior?.snapshotKey === snapshotKey && prior.revision === revision && prior.choice === intent ? prior.id : newId()
    sessionValue(DECISION_KEY, JSON.stringify({ id, snapshotKey, revision, choice: intent }))
    try {
      const res = await postSave(user, {
        ...(choice ? { op: 'resolve', choice } : { op: 'import' }), save: browser, revision, id,
      }, isCurrent)
      if (!res || !isCurrent()) return false
      if (res.status !== 200 && res.status !== 409) return false
      const current = readStore()
      if (!applyServerSave(accountBucket(current, uid), res.data, Date.now())) return false
      stale = res.status === 409
      if (!stale) consumeGuest(current, browser, Date.now())
      sessionValue(DECISION_KEY, '')
      persist(current)
      notifySave()
      if (stale) choiceController?.abort()
      return !stale
    } catch {
      return false
    }
  }

  if (isBasicallyBlank(account)) {
    const imported = await select()
    if (!isCurrent()) return false
    if (stale) return checkSignInChoice(uid, user, isCurrent)
    if (!imported) return false
    choiceChecked = true
    void import('./saveChoice').then(({ showSaveImported }) => { if (isCurrent()) showSaveImported() }).catch(() => {})
    return true
  }

  const { openSaveChoice } = await import('./saveChoice')
  if (!isCurrent()) return false
  const controller = new AbortController()
  choiceController = controller
  let selected = false
  try {
    await openSaveChoice({ browser, account }, {
      signal: controller.signal,
      select: async (choice) => {
        selected = await select(choice)
        return selected
      },
    })
  } finally {
    if (choiceController === controller) choiceController = null
  }
  if (!isCurrent()) return false
  if (stale) return checkSignInChoice(uid, user, isCurrent)
  if (!selected) deferredChoice(uid)
  choiceChecked = true
  return true
}

function finishSync(): void {
  syncing = false
  for (const done of syncWaiters) done()
  syncWaiters.clear()
  if (resyncRequested && owner && activeUser) {
    const reload = resyncReload
    resyncRequested = false
    resyncReload = false
    void syncNow({ reload })
  }
}

export async function setLeaderboardVisibility(show: boolean): Promise<boolean> {
  const uid = owner
  const user = activeUser
  const epoch = generation
  const isCurrent = () => owner === uid && generation === epoch
  if (!uid || !user || !isSaveHydrated() || choiceController) return false
  while (syncing) await new Promise<void>((done) => syncWaiters.add(done))
  if (!isCurrent() || choiceController) return false
  syncing = true
  try {
    const res = await postSave(user, { op: 'leaderboard_visibility', show }, isCurrent)
    if (!res || res.status !== 200 || !isCurrent()) return false
    const store = readStore()
    if (!applyServerSave(accountBucket(store, uid), res.data, Date.now())) return false
    persist(store)
    notifySave()
    return true
  } catch {
    return false
  } finally {
    finishSync()
  }
}

export async function restoreSaveBackup(backupId: string): Promise<boolean> {
  const uid = owner
  const user = activeUser
  const epoch = generation
  const isCurrent = () => owner === uid && generation === epoch
  if (!uid || !user || backup?.id !== backupId || choiceController) return false
  while (syncing) await new Promise<void>((done) => syncWaiters.add(done))
  if (!isCurrent() || backup?.id !== backupId) return false
  const bucket = accountBucket(readStore(), uid)
  if (bucket.pending.some((a) => !a.branch || a.branch === bucket.branch)) return false
  syncing = true
  try {
    const res = await postSave(user, { op: 'restore', revision: bucket.revision, backupId, id: newId() }, isCurrent)
    if (!res || !isCurrent()) return false
    const store = readStore()
    if (applyServerSave(accountBucket(store, uid), res.data, Date.now())) {
      persist(store)
      notifySave()
    }
    return res.status === 200
  } catch {
    return false
  } finally {
    finishSync()
  }
}

export async function syncNow(opts?: { reload?: boolean }): Promise<void> {
  if (!owner || !activeUser) return
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    updateStatus('offline')
    return
  }
  if (syncing) {
    resyncRequested = true
    if (opts?.reload) resyncReload = true
    return
  }

  syncing = true
  const userId = owner
  const epoch = generation
  const user = activeUser
  const isCurrent = () => owner === userId && generation === epoch
  const wantReload = opts?.reload === true || loadedUid !== userId

  updateStatus('syncing')
  try {
    // 1. Load authoritative cloud save (and migrate legacy Firestore gameRecords on the server if first load).
    const localMarkers = localSeen()
    const syncedMarkers = accountBucket(readStore(), userId).confirmedSave.meta.seen
    const uploadMarkers = !coversSeen(syncedMarkers, localMarkers)
    if (wantReload || uploadMarkers) {
      const res = await postSave(user, { op: 'load', ...(uploadMarkers ? { seen: localMarkers } : {}) }, isCurrent)
      if (!res || !isCurrent()) return
      if (res.status !== 200) {
        updateStatus('offline')
        return
      }
      const store = readStore()
      const bucket = accountBucket(store, userId)
      const now = Date.now()
      if (!applyServerSave(bucket, res.data, now)) {
        updateStatus('offline')
        return
      }
      const receipt = pendingDecision()
      if (receipt && res.data.decisionId === receipt.id && decisionKey(userId, store.guest.save) === receipt.snapshotKey) {
        store.guest = emptyGuest(now)
        sessionValue(DECISION_KEY, '')
      }
      loadedUid = userId
      lastLoadAt = now
      persist(store)
      notifySave()
    }

    // Settle queued actions on their original save before comparing or replacing it.
    let hadRejection = false
    for (;;) {
      if (!isCurrent()) return
      const store = readStore()
      const bucket = accountBucket(store, userId)
      if (!bucket.pending.length) break
      const batch = bucket.pending.filter((a) => !a.branch || a.branch === bucket.branch)
        .slice(0, ECONOMY.maxActionsPerRequest)
      if (!batch.length) break
      const res = await postSave(user, { op: 'act', actions: batch, branch: bucket.branch }, isCurrent)
      if (!res || !isCurrent()) return
      if (res.status === 409 && res.data.staleBranch === true) {
        const latest = readStore()
        if (!applyServerSave(accountBucket(latest, userId), res.data, Date.now())) break
        persist(latest)
        notifySave()
        continue
      }
      if (res.status !== 200) {
        updateStatus('offline')
        return
      }

      const now = Date.now()
      const freshStore = readStore()
      const freshBucket = accountBucket(freshStore, userId)
      const outcomes = Array.isArray(res.data.results) ? res.data.results : []
      const settled = new Set<string>()
      let rejectedMessage = ''
      for (const item of outcomes) {
        if (!isObj(item) || typeof item.id !== 'string') continue
        if (item.status === 'applied' || item.status === 'duplicate' || item.status === 'rejected') {
          settled.add(item.id)
        }
        if (item.status === 'applied') {
          const action = batch.find((a) => a.id === item.id)
          if (action) {
            if (action.type === 'catch') {
              freshBucket.activity.lastCatchAt = now
              freshBucket.activity.recentCatches = [...freshBucket.activity.recentCatches, now].slice(-250)
              if (isObj(item.delta) && item.delta.dailyFirstCatch === true) {
                freshBucket.activity.lastDailyFishAt = now
              }
            } else if (action.type === 'chessResult') {
              freshBucket.activity.lastChessAt = now
              freshBucket.activity.recentChess = [...freshBucket.activity.recentChess, now].slice(-250)
            } else if (action.type === 'claim') {
              if (action.key.startsWith('daily:')) freshBucket.activity.lastDailyAt = now
              if (action.key.startsWith('cottage:')) {
                freshBucket.activity.lastCottageAt = now
                freshBucket.activity.recentCottage = [...freshBucket.activity.recentCottage, now].slice(-250)
              }
              if (action.key.startsWith('star:')) {
                freshBucket.activity.recentStars = [...freshBucket.activity.recentStars, now].slice(-250)
              }
            }
          }
        } else if (item.status === 'rejected') {
          hadRejection = true
          const code = (typeof item.error === 'string' ? item.error : 'invalid_action') as ActionErrorCode
          rejectedMessage = typeof item.message === 'string' && item.message ? item.message : "That change couldn't be saved."
          emitRejected(item.id, code, rejectedMessage)
        }
      }
      freshBucket.pending = freshBucket.pending.filter((a) => !settled.has(a.id))
      applyServerSave(freshBucket, res.data, now)
      persist(freshStore)
      if (rejectedMessage) lastNotice = rejectedMessage
      notifySave()
      if (!settled.size) break
    }

    if (isCurrent()) {
      const choiceReady = await checkSignInChoice(userId, user, isCurrent)
      if (isCurrent()) updateStatus(choiceReady ? 'saved' : 'offline', hadRejection ? lastNotice : '')
    }
  } catch {
    if (isCurrent()) updateStatus('offline')
  } finally {
    finishSync()
  }
}

/** Caller supplies the shared auth observer so `save.ts` never imports Firebase or creates a cycle. */
export function initSaveSync(subscribeAuthState: (fn: (state: AuthState) => void) => () => void): void {
  if (started) return
  started = true

  if (typeof window !== 'undefined') {
    let previousLocalSeen = localSeen()
    window.addEventListener(SEEN_CHANGED, () => {
      const current = localSeen()
      if (current === previousLocalSeen) return
      previousLocalSeen = current
      if (owner) void syncNow()
    })
    window.addEventListener('online', () => { if (owner) void syncNow({ reload: loadedUid !== owner }) })
    window.addEventListener('offline', () => { if (owner) updateStatus('offline') })
    window.addEventListener('storage', (event) => {
      if (event.key === SAVE_KEY) notifySave()
      if (event.key === DEFERRED_CHOICE_KEY && event.newValue === owner) choiceController?.abort()
    })
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) notifySave()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !owner || !activeUser) return
      if (Date.now() - lastLoadAt < 5000) return
      void syncNow({ reload: true })
    })
  }

  subscribeAuthState((s) => {
    if (s.loading && !s.user) return
    const nextUid = s.user?.uid ?? null
    activeUser = s.user
    if (nextUid === owner) {
      if (!nextUid) deferredChoice('')
      return
    }

    generation++
    choiceController?.abort()
    choiceChecked = false
    updateBackup(null)
    if (owner) deferredChoice('')
    owner = nextUid
    loadedUid = null
    lastLoadAt = 0
    lastNotice = ''
    resyncRequested = false
    resyncReload = false
    readStore()
    notifySave()

    if (!owner) {
      updateStatus('guest', '')
      return
    }
    updateStatus('syncing', '')
    void syncNow({ reload: true })
  })
}

export function clearLocalAccountSave(uid: string): void {
  const store = readStore()
  delete store.accounts[uid]
  try {
    localStorage.removeItem(`chess-session-v2:${uid}`)
    for (const key of [LEGACY_RECORDS_KEY_V2, LEGACY_RECORDS_KEY_V1]) {
      const prev = readJson(key)
      if (isObj(prev) && isObj(prev.accounts) && Object.hasOwn(prev.accounts, uid)) {
        delete prev.accounts[uid]
        localStorage.setItem(key, JSON.stringify(prev))
      }
    }
  } catch { /* Storage may be unavailable. */ }
  persist(store)
  if (owner === uid) {
    generation++
    choiceController?.abort()
    updateBackup(null)
    deferredChoice('')
    sessionValue(DECISION_KEY, '')
    owner = null
    activeUser = null
    loadedUid = null
    updateStatus('guest', '')
    notifySave()
  }
}

/** Delete the server save (and any legacy gameRecords docs) through `/api/save`, then clear local cache. */
export async function deleteAccountSave(uid: string, user: TokenSource): Promise<void> {
  generation++
  const isCurrent = () => true
  const res = await postSave(user, { op: 'delete' }, isCurrent)
  if (!res || res.status !== 200) {
    const msg = typeof res?.data?.message === 'string'
      ? res.data.message
      : 'Could not delete your saved game records.'
    throw new Error(msg)
  }
  clearLocalAccountSave(uid)
}

/** Keep unfinished chess games private to the current identity too. Legacy board state stays with the guest. */
export function chessSessionKey(): string {
  return owner ? `chess-session-v2:${owner}` : LEGACY_CHESS_KEY
}
