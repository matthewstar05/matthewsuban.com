/** Firebase-free local records. Immutable contributions make retries and device merges idempotent. */
export interface ChessRecord { won: number; lost: number; drawn: number }
export interface FishEntry { n: number; best: number; first: string }
export type SecretId = 'fragrances' | 'lifting' | 'selene'
export const SECRET_IDS: readonly SecretId[] = ['fragrances', 'lifting', 'selene']
export interface GameRecords { chess: ChessRecord; fish: Record<string, FishEntry>; secrets: SecretId[] }
export interface RecordContribution extends Omit<GameRecords, 'secrets'> { version: 1; secrets?: SecretId[] }
interface OwnerRecords { events: Record<string, RecordContribution>; pending: string[] }
interface Store { version: 2; legacyImported: boolean; discoveriesImported: boolean; guest: OwnerRecords; accounts: Record<string, OwnerRecords> }
// Older tabs can still rewrite v1 without discovery data. Migrate once and let them keep their own cache.
export const RECORDS_KEY = 'island-game-records-v2'
const PREVIOUS_RECORDS_KEY = 'island-game-records-v1'
const DISCOVERIES_KEY = 'island-discoveries-v1'
export const FISH_IDS = ['minnow', 'perch', 'loach', 'darter', 'cloudcarp', 'sunscale', 'petalcarp', 'guppy', 'moonkoi', 'starfin', 'whiskers']
const empty = (): GameRecords => ({ chess: { won: 0, lost: 0, drawn: 0 }, fish: {}, secrets: [] })
const emptyContribution = (): RecordContribution => ({ version: 1, chess: { won: 0, lost: 0, drawn: 0 }, fish: {} })
const ownerEmpty = (): OwnerRecords => ({ events: {}, pending: [] })
let memory: Store = { version: 2, legacyImported: false, discoveriesImported: false, guest: ownerEmpty(), accounts: {} }
let owner: string | null = null
let lastStorageValue: string | null | undefined
const listeners = new Set<() => void>()
const count = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000 ? v : 0
const object = (v: unknown): Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}

export function normalizeContribution(value: unknown): RecordContribution {
  const data = object(value), chess = object(data.chess), fish = object(data.fish)
  const result = emptyContribution()
  for (const k of ['won', 'lost', 'drawn'] as const) result.chess[k] = count(chess[k])
  for (const id of FISH_IDS) {
    const e = object(fish[id])
    if (count(e.n) && typeof e.best === 'number' && Number.isFinite(e.best) && e.best > 0 && e.best <= 1000 && typeof e.first === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.first)) {
      result.fish[id] = { n: count(e.n), best: e.best, first: e.first }
    }
  }
  if (Array.isArray(data.secrets)) {
    const secrets = [...new Set(data.secrets.filter((id): id is SecretId => typeof id === 'string' && SECRET_IDS.includes(id as SecretId)))].slice(0, SECRET_IDS.length)
    if (secrets.length) result.secrets = secrets
  }
  return result
}
function readJson(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
function store(): Store {
  let rawValue: string | null | undefined
  try { rawValue = localStorage.getItem(RECORDS_KEY) } catch { /* Keep the memory copy. */ }
  let saved: unknown, needsPersist = false
  if (rawValue !== undefined && rawValue !== lastStorageValue) {
    needsPersist = rawValue === null && lastStorageValue === undefined
    lastStorageValue = rawValue
    if (needsPersist) saved = readJson(PREVIOUS_RECORDS_KEY)
    else try { saved = JSON.parse(rawValue ?? 'null') } catch { /* Preserve usable in-memory data. */ }
  }
  if (object(saved).version === 2 || (needsPersist && object(saved).version === 1)) {
    const raw = object(saved)
    const normalizeOwner = (value: unknown): OwnerRecords => {
      const data = object(value), events: Record<string, RecordContribution> = {}
      for (const [id, event] of Object.entries(object(data.events))) {
        if (/^[a-zA-Z0-9-]{1,100}$/.test(id)) events[id] = normalizeContribution(event)
      }
      const pending = Array.isArray(data.pending) ? data.pending.filter((id): id is string => typeof id === 'string' && !!events[id]) : []
      return { events, pending }
    }
    const accounts = Object.fromEntries(Object.entries(object(raw.accounts)).map(([id, data]) => [id, normalizeOwner(data)]))
    // Two tabs can read the same cache before either writes. Keep already-known immutable
    // events when another write lacks them, but respect an explicitly removed account bucket.
    if (owner && Object.hasOwn(memory.accounts, owner) && Object.hasOwn(accounts, owner)) {
      const previous = memory.accounts[owner], incoming = accounts[owner]
      for (const [id, value] of Object.entries(previous.events)) {
        if (Object.hasOwn(incoming.events, id)) continue
        incoming.events[id] = value
        if (previous.pending.includes(id)) incoming.pending.push(id)
        needsPersist = true
      }
    }
    memory = { version: 2, legacyImported: raw.legacyImported === true, discoveriesImported: raw.discoveriesImported === true, guest: normalizeOwner(raw.guest), accounts }
  }
  if (!memory.legacyImported || !memory.discoveriesImported) {
    const oldChess = object(readJson('chess-v1')), oldFish = object(readJson('fishing-v1'))
    const oldDiscoveries = object(readJson(DISCOVERIES_KEY))
    const contribution = normalizeContribution({
      chess: memory.legacyImported ? undefined : oldChess.record,
      fish: memory.legacyImported ? undefined : oldFish.caught,
      secrets: memory.discoveriesImported ? undefined : oldDiscoveries.found,
    })
    if (hasRecords(contribution)) { const id = newId(); memory.guest.events[id] = contribution; memory.guest.pending.push(id) }
    memory.legacyImported = true
    memory.discoveriesImported = true
    needsPersist = true
  }
  if (needsPersist) persist(memory)
  return memory
}
function persist(s: Store): boolean {
  memory = s
  const serialized = JSON.stringify(s)
  if (serialized === lastStorageValue) return false
  try {
    localStorage.setItem(RECORDS_KEY, serialized)
    lastStorageValue = serialized
  } catch { /* Remains playable in memory when storage is unavailable. */ }
  return true
}
const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
const hasRecords = (r: { chess: ChessRecord; fish: Record<string, FishEntry>; secrets?: SecretId[] }) => Object.values(r.chess).some(Boolean) || Object.keys(r.fish).length > 0 || (r.secrets?.length ?? 0) > 0
function bucket(s: Store, uid = owner) {
  if (!uid) return s.guest
  if (!Object.hasOwn(s.accounts, uid)) Object.defineProperty(s.accounts, uid, { value: ownerEmpty(), enumerable: true, configurable: true, writable: true })
  return s.accounts[uid]
}
function notify() {
  for (const listener of listeners) listener()
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('island-records-changed'))
}
export function getRecordOwner() { return owner }
export function setRecordOwner(uid: string | null) {
  const s = store()
  if (uid) {
    // Transfer, never copy: the first signed-in account claims this guest's records exactly once.
    const target = bucket(s, uid)
    for (const [id, value] of Object.entries(s.guest.events)) {
      target.events[id] = value
      if (!target.pending.includes(id)) target.pending.push(id)
    }
    s.guest = ownerEmpty()
  }
  owner = uid
  persist(s)
  notify()
}
export function getGameRecords(): GameRecords {
  const result = empty()
  for (const value of Object.values(bucket(store()).events)) {
    const event = normalizeContribution(value)
    for (const k of ['won', 'lost', 'drawn'] as const) result.chess[k] += event.chess[k]
    for (const [id, e] of Object.entries(event.fish)) {
      const prev = result.fish[id]
      result.fish[id] = prev ? { n: prev.n + e.n, best: Math.max(prev.best, e.best), first: prev.first < e.first ? prev.first : e.first } : { ...e }
    }
    for (const id of event.secrets ?? []) if (!result.secrets.includes(id)) result.secrets.push(id)
  }
  result.secrets.sort()
  return result
}
function add(value: RecordContribution) {
  const s = store(), target = bucket(s), id = newId()
  target.events[id] = value
  target.pending.push(id)
  persist(s)
  notify()
}
export function recordChessResult(result: keyof ChessRecord) {
  const value = emptyContribution()
  value.chess[result] = 1
  add(value)
}
export function recordFishCatch(id: string, size: number) {
  if (!FISH_IDS.includes(id) || !Number.isFinite(size) || size <= 0 || size > 1000) return
  const value = emptyContribution()
  value.fish[id] = { n: 1, best: size, first: new Date().toISOString().slice(0, 10) }
  add(value)
}
export function recordDiscovery(id: SecretId): boolean {
  if (!SECRET_IDS.includes(id)) return false
  if (getGameRecords().secrets.includes(id)) return false
  const value: RecordContribution = { ...emptyContribution(), secrets: [id] }
  add(value)
  return true
}
export function pendingContributions(uid: string) {
  const target = bucket(store(), uid)
  return target.pending.filter((id) => target.events[id]).map((id) => ({ id, value: target.events[id] }))
}
export function acknowledgeContribution(uid: string, id: string) {
  const s = store(), target = bucket(s, uid)
  target.pending = target.pending.filter((key) => key !== id)
  persist(s)
}
export function mergeRemoteContributions(uid: string, events: Record<string, unknown>) {
  if (owner !== uid) return
  const s = store(), target = bucket(s, uid)
  for (const [id, value] of Object.entries(events)) target.events[id] = normalizeContribution(value)
  if (persist(s)) notify()
}
export function clearLocalAccountRecords(uid: string) {
  const s = store()
  delete s.accounts[uid]
  try {
    localStorage.removeItem(`chess-session-v2:${uid}`)
    const previous = object(readJson(PREVIOUS_RECORDS_KEY))
    const accounts = object(previous.accounts)
    if (previous.version === 1 && Object.hasOwn(accounts, uid)) {
      delete accounts[uid]
      localStorage.setItem(PREVIOUS_RECORDS_KEY, JSON.stringify(previous))
    }
  } catch { /* Storage may be unavailable. */ }
  persist(s)
  if (owner === uid) { owner = null; notify() }
}
export function subscribeGameRecords(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => { if (event.key === RECORDS_KEY) notify() })
  window.addEventListener('pageshow', (event) => { if (event.persisted) notify() })
}
/** Keep unfinished games private to the current identity too. Legacy board state stays with the guest. */
export function chessSessionKey() { return owner ? `chess-session-v2:${owner}` : 'chess-v1' }
