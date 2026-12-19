/**
 * Shared save schema, economy constants, and pure action reducer.
 * Used identically by the browser (for guests and optimistic updates) and by /api/save (for accounts).
 * No DOM, CSS or Firebase imports belong here.
 */
import { FISH, FISH_BY_ID, FISH_IDS, type Fish } from '../fishing/species.ts'

export { FISH, FISH_BY_ID, FISH_IDS, type Fish }

export const SAVE_VERSION = 2
export const SAVE_KEY = 'island-save-v2'
export const LEGACY_RECORDS_KEY_V2 = 'island-game-records-v2'
export const LEGACY_RECORDS_KEY_V1 = 'island-game-records-v1'
export const LEGACY_DISCOVERIES_KEY = 'island-discoveries-v1'
export const LEGACY_CHESS_KEY = 'chess-v1'
export const LEGACY_FISHING_KEY = 'fishing-v1'

export type Currency = 'pearls' | 'starlights'
export const CURRENCIES: readonly Currency[] = ['pearls', 'starlights']

export type SecretId = 'fragrances' | 'lifting' | 'selene'
export const SECRET_IDS: readonly SecretId[] = ['fragrances', 'lifting', 'selene']

export type ChessOutcome = 'won' | 'lost' | 'drawn'
export const CHESS_OUTCOMES: readonly ChessOutcome[] = ['won', 'lost', 'drawn']

export type EquipSlot = 'rod' | 'bobber' | 'bait'
export const EQUIP_SLOTS: readonly EquipSlot[] = ['rod', 'bobber', 'bait']

export interface Wallet {
  pearls: number
  starlights: number
  earned: { pearls: number; starlights: number }
}

export interface FishJournalEntry {
  n: number
  best: number
  first: string // YYYY-MM-DD
}

export interface InventoryFish {
  id: string
  fishId: string
  size: number
  caughtAt: number
}

export interface FishingSave {
  journal: Record<string, FishJournalEntry>
  inventory: InventoryFish[]
  gear: Record<string, string | number | boolean>
  stats: Record<string, number>
}

export interface ChessSave {
  won: number
  lost: number
  drawn: number
}

export interface ImportClamp {
  pearlsBefore: number
  pearlsAfter: number
  pearlsMax: number
  starlightsBefore: number
  starlightsAfter: number
  starlightsMax: number
  daysSinceCreated: number
  clampedAt: number
}

export interface SaveMeta {
  createdAt: number
  updatedAt: number
  source: 'guest' | 'cloud'
  importedAt?: number
  importClamp?: ImportClamp
  migratedFromGameRecords?: boolean
}

export interface Save {
  version: typeof SAVE_VERSION
  wallet: Wallet
  fishing: FishingSave
  chess: ChessSave
  secrets: SecretId[]
  claims: Record<string, string | number>
  meta: SaveMeta
}

export interface SaveActivity {
  lastCatchAt?: number
  recentCatches: number[]
  lastChessAt?: number
  recentChess: number[]
  lastDailyAt?: number
  recentStars: number[]
}

export interface ShopItem {
  id: string
  kind: 'rod' | 'bait' | 'upgrade' | 'cosmetic'
  currency: Currency
  price: number
  consumable?: boolean
  maxOwned?: number
}

/** Single table of economy caps, prices, rewards and cooldowns for tasks 98–108 to tune. */
export const ECONOMY = {
  saveVersion: SAVE_VERSION,
  inventoryCap: 200,
  recentActionIdsCap: 150,
  maxClaimKeys: 400,
  claimRetentionMs: 45 * 86_400_000,
  maxCount: 1_000_000,
  maxCurrency: 100_000_000,
  catchMinIntervalMs: 4_000,
  catchMaxPerHour: 120,
  chessMinIntervalMs: 20_000,
  chessMaxPerHour: 12,
  dailyMinIntervalMs: 20 * 3_600_000,
  dailyStarlights: 3,
  starStarlights: 1,
  starMaxPerDay: 5,
  /** Daily starlight cap used when clamping imported guest saves. */
  dailyStarlightsMax: 15,
  rateBucketCapacity: 40,
  rateBucketRefillPerSec: 1,
  maxActionsPerRequest: 25,
  maxRequestBytes: 64_000,
  maxGearKeys: 64,
  maxStatsKeys: 32,
  fishBasePearls: {
    common: 6,
    uncommon: 15,
    rare: 40,
    legendary: 120,
  } as Record<Fish['rarity'], number>,
  fishSizeMaxMultiplier: 2.5,
  /** Earliest timestamp accepted for guest-save age clamping (2026-01-01 UTC). */
  minSiteEpochMs: Date.UTC(2026, 0, 1),
  maxImportDays: 3650,
  hourMs: 3_600_000,
  dayMs: 86_400_000,
} as const

/** Server-trusted shop catalog. Minimal unexposed entry until task 102 builds the tackle shack. */
export const SHOP_ITEMS: Readonly<Record<string, ShopItem>> = {
  'bait:basic': { id: 'bait:basic', kind: 'bait', currency: 'pearls', price: 25, consumable: true, maxOwned: 99 },
}

export type SaveAction =
  | { id: string; type: 'catch'; fishId: string; size: number; itemId?: string }
  | { id: string; type: 'sell'; itemId: string }
  | { id: string; type: 'buy'; itemId: string; qty?: number }
  | { id: string; type: 'equip'; slot: EquipSlot; itemId: string }
  | { id: string; type: 'claim'; key: string }
  | { id: string; type: 'chessResult'; result: ChessOutcome }
  | { id: string; type: 'discover'; secretId: SecretId }

export type SaveActionInput =
  | { id?: string; type: 'catch'; fishId: string; size: number; itemId?: string }
  | { id?: string; type: 'sell'; itemId: string }
  | { id?: string; type: 'buy'; itemId: string; qty?: number }
  | { id?: string; type: 'equip'; slot: EquipSlot; itemId: string }
  | { id?: string; type: 'claim'; key: string }
  | { id?: string; type: 'chessResult'; result: ChessOutcome }
  | { id?: string; type: 'discover'; secretId: SecretId }

export type ActionErrorCode =
  | 'invalid_action'
  | 'invalid_action_id'
  | 'invalid_time'
  | 'unknown_action'
  | 'unknown_fish'
  | 'invalid_fish_size'
  | 'catch_too_fast'
  | 'catch_rate_limit'
  | 'item_not_found'
  | 'unknown_item'
  | 'invalid_quantity'
  | 'already_owned'
  | 'max_owned'
  | 'insufficient_funds'
  | 'invalid_slot'
  | 'item_not_owned'
  | 'invalid_claim'
  | 'unknown_claim'
  | 'already_claimed'
  | 'claim_cooldown'
  | 'claim_window'
  | 'invalid_chess_result'
  | 'chess_too_fast'
  | 'chess_rate_limit'
  | 'unknown_secret'
  | 'already_discovered'
  | 'gear_full'
  | 'invalid_import'

export const ERROR_MESSAGES: Readonly<Record<ActionErrorCode, string>> = {
  invalid_action: "That change couldn't be saved.",
  invalid_action_id: "That change couldn't be saved.",
  invalid_time: "That change couldn't be saved right now.",
  unknown_action: "That action isn't supported.",
  unknown_fish: "That fish isn't in the pond.",
  invalid_fish_size: "That fish measurement didn't look right, so it wasn't saved.",
  catch_too_fast: "That catch came in a little too fast, so it wasn't saved.",
  catch_rate_limit: 'The pond needs a little rest before more catches are saved.',
  item_not_found: "That fish isn't in your bag anymore.",
  unknown_item: "That item isn't in the shop.",
  invalid_quantity: "That quantity didn't look right.",
  already_owned: 'You already own that item.',
  max_owned: "You can't carry any more of that item.",
  insufficient_funds: "You don't have enough for that yet.",
  invalid_slot: "That gear slot isn't recognized.",
  item_not_owned: "You don't own that item yet.",
  invalid_claim: "That reward key didn't look right.",
  unknown_claim: "That reward isn't available.",
  already_claimed: "You've already claimed that reward.",
  claim_cooldown: 'Come back a little later to claim that again.',
  claim_window: "That reward isn't open right now.",
  invalid_chess_result: "That chess result didn't look right.",
  chess_too_fast: "That chess game finished a bit too quickly to count.",
  chess_rate_limit: "You've logged plenty of chess games this hour. Try again later.",
  unknown_secret: "That discovery isn't recognized.",
  already_discovered: "You've already found that secret.",
  gear_full: "Your tackle box is full.",
  invalid_import: "That guest save couldn't be imported.",
}

export interface ActionDelta {
  pearls?: number
  starlights?: number
  fishId?: string
  size?: number
  isNew?: boolean
  isBest?: boolean
  itemAdded?: boolean
  inventoryFull?: boolean
  soldItemId?: string
  boughtItemId?: string
  qty?: number
  equipped?: { slot: EquipSlot; itemId: string }
  claimed?: string
  chessResult?: ChessOutcome
  secretId?: SecretId
}

export type ApplyActionResult =
  | { ok: true; save: Save; activity: SaveActivity; delta: ActionDelta }
  | { ok: false; error: ActionErrorCode; message: string }

export interface ApplyOptions {
  shopItems?: Readonly<Record<string, ShopItem>>
}

const ACTION_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/
const ITEM_ID_RE = /^[a-zA-Z0-9:_-]{1,64}$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const STAR_SLOT_RE = /^[a-z0-9-]{1,24}$/
const STAR_PERIOD_RE = /^(\d{4}-\d{2}-\d{2})(?:-(?:am|pm|[01]\d|2[0-3]))?$/
const STATS_KEY_RE = /^[a-zA-Z0-9_-]{1,32}$/

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

const safeInt = (v: unknown, min = 0, max: number = ECONOMY.maxCount): number | null =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max ? v : null

const clampedInt = (v: unknown, min = 0, max: number = ECONOMY.maxCount): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return min
  return Math.min(max, Math.max(min, Math.trunc(v)))
}

const isValidUtcDate = (value: string): boolean => {
  if (!DATE_RE.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

const utcDateMs = (value: string): number => {
  const [y, m, d] = value.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

const utcDayString = (now: number): string => new Date(now).toISOString().slice(0, 10)

export function createEmptyActivity(): SaveActivity {
  return { recentCatches: [], recentChess: [], recentStars: [] }
}

export function createEmptySave(now = Date.now(), source: 'guest' | 'cloud' = 'guest'): Save {
  const ts = safeInt(Math.trunc(now), 1, 9_000_000_000_000) ?? Date.now()
  return {
    version: SAVE_VERSION,
    wallet: { pearls: 0, starlights: 0, earned: { pearls: 0, starlights: 0 } },
    fishing: { journal: {}, inventory: [], gear: {}, stats: {} },
    chess: { won: 0, lost: 0, drawn: 0 },
    secrets: [],
    claims: {},
    meta: { createdAt: ts, updatedAt: ts, source },
  }
}

export function cloneSave(save: Save): Save {
  return {
    version: SAVE_VERSION,
    wallet: {
      pearls: save.wallet.pearls,
      starlights: save.wallet.starlights,
      earned: { pearls: save.wallet.earned.pearls, starlights: save.wallet.earned.starlights },
    },
    fishing: {
      journal: Object.fromEntries(Object.entries(save.fishing.journal).map(([k, v]) => [k, { ...v }])),
      inventory: save.fishing.inventory.map((item) => ({ ...item })),
      gear: { ...save.fishing.gear },
      stats: { ...save.fishing.stats },
    },
    chess: { ...save.chess },
    secrets: [...save.secrets],
    claims: { ...save.claims },
    meta: {
      ...save.meta,
      ...(save.meta.importClamp ? { importClamp: { ...save.meta.importClamp } } : {}),
    },
  }
}

export function cloneActivity(activity?: Partial<SaveActivity>): SaveActivity {
  const cleanTimes = (arr: unknown) =>
    Array.isArray(arr)
      ? arr.filter((t): t is number => typeof t === 'number' && Number.isSafeInteger(t) && t > 0).slice(-250)
      : []
  const last = (v: unknown) =>
    typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : undefined
  const lastCatchAt = last(activity?.lastCatchAt)
  const lastChessAt = last(activity?.lastChessAt)
  const lastDailyAt = last(activity?.lastDailyAt)
  return {
    ...(lastCatchAt !== undefined ? { lastCatchAt } : {}),
    recentCatches: cleanTimes(activity?.recentCatches),
    ...(lastChessAt !== undefined ? { lastChessAt } : {}),
    recentChess: cleanTimes(activity?.recentChess),
    ...(lastDailyAt !== undefined ? { lastDailyAt } : {}),
    recentStars: cleanTimes(activity?.recentStars),
  }
}

export function isValidFishSize(fish: Fish, size: number): boolean {
  const [min, max] = fish.size
  return typeof size === 'number' && Number.isFinite(size) && size >= min && size <= max
}

export function fishSellPrice(fishId: string, size: number): number {
  const fish = Object.hasOwn(FISH_BY_ID, fishId) ? FISH_BY_ID[fishId] : undefined
  if (!fish || !isValidFishSize(fish, size)) return 0
  const [min, max] = fish.size
  const t = max > min ? Math.max(0, Math.min(1, (size - min) / (max - min))) : 0
  const base = ECONOMY.fishBasePearls[fish.rarity]
  return Math.max(1, Math.round(base * (1 + t * (ECONOMY.fishSizeMaxMultiplier - 1))))
}

export function fishMaxSellPrice(fishId: string): number {
  const fish = Object.hasOwn(FISH_BY_ID, fishId) ? FISH_BY_ID[fishId] : undefined
  return fish ? fishSellPrice(fishId, fish.size[1]) : 0
}

export function pruneClaims(claims: Record<string, string | number>, now: number): Record<string, string | number> {
  const cutoff = now - ECONOMY.claimRetentionMs
  const kept: [string, string | number][] = []
  for (const [key, value] of Object.entries(claims)) {
    if (key.length > 64) continue
    if (typeof value === 'number') {
      if (!Number.isSafeInteger(value) || value < cutoff) continue
      kept.push([key, value])
    } else if (typeof value === 'string' && value.length <= 64) {
      kept.push([key, value])
    }
  }
  kept.sort((a, b) => {
    const an = typeof a[1] === 'number'
    const bn = typeof b[1] === 'number'
    if (an !== bn) return an ? 1 : -1
    if (an && bn) return (b[1] as number) - (a[1] as number)
    return a[0].localeCompare(b[0])
  })
  return Object.fromEntries(kept.slice(0, ECONOMY.maxClaimKeys))
}

function isValidClaimKey(key: string): { kind: 'daily'; date: string } | { kind: 'star'; slot: string; period: string; date: string } | null {
  if (typeof key !== 'string' || key.length > 64) return null
  if (key.startsWith('daily:')) {
    const date = key.slice(6)
    return isValidUtcDate(date) ? { kind: 'daily', date } : null
  }
  if (key.startsWith('star:')) {
    const parts = key.split(':')
    if (parts.length !== 3) return null
    const [, slot, period] = parts
    const m = period.match(STAR_PERIOD_RE)
    if (!STAR_SLOT_RE.test(slot) || !m || !isValidUtcDate(m[1])) return null
    return { kind: 'star', slot, period, date: m[1] }
  }
  return null
}

function pruneWindow(times: number[], now: number, windowMs: number): number[] {
  const cutoff = now - windowMs
  return times.filter((t) => Number.isSafeInteger(t) && t > cutoff && t <= now + 60_000)
}

function fail(error: ActionErrorCode): ApplyActionResult {
  return { ok: false, error, message: ERROR_MESSAGES[error] }
}

/**
 * Pure reducer run identically by browsers (guests & optimistic updates) and `/api/save` (server truth).
 * Never mutates `inputSave` or `inputActivity`.
 */
export function applyAction(
  inputSave: Save,
  rawAction: unknown,
  now: number,
  inputActivity?: Partial<SaveActivity>,
  options?: ApplyOptions,
): ApplyActionResult {
  if (!Number.isSafeInteger(now) || now <= 0) return fail('invalid_time')
  if (!isRecord(rawAction)) return fail('invalid_action')
  const id = rawAction.id
  if (typeof id !== 'string' || !ACTION_ID_RE.test(id)) return fail('invalid_action_id')
  const type = rawAction.type
  if (typeof type !== 'string') return fail('unknown_action')

  const save = cloneSave(inputSave)
  const activity = cloneActivity(inputActivity)
  const shop = options?.shopItems ?? SHOP_ITEMS
  const delta: ActionDelta = {}

  switch (type) {
    case 'catch': {
      const fishId = rawAction.fishId
      if (typeof fishId !== 'string' || !Object.hasOwn(FISH_BY_ID, fishId)) return fail('unknown_fish')
      const fish = FISH_BY_ID[fishId]
      const size = rawAction.size
      if (typeof size !== 'number' || !isValidFishSize(fish, size)) return fail('invalid_fish_size')
      const itemId = rawAction.itemId === undefined ? id : rawAction.itemId
      if (typeof itemId !== 'string' || !ITEM_ID_RE.test(itemId)) return fail('invalid_action')
      if (activity.lastCatchAt !== undefined && now - activity.lastCatchAt < ECONOMY.catchMinIntervalMs) {
        return fail('catch_too_fast')
      }
      const recent = pruneWindow(activity.recentCatches, now, ECONOMY.hourMs)
      if (recent.length >= ECONOMY.catchMaxPerHour) return fail('catch_rate_limit')

      const roundedSize = Math.round(size * 100) / 100
      const day = utcDayString(now)
      const prev = Object.hasOwn(save.fishing.journal, fishId) ? save.fishing.journal[fishId] : undefined
      const isNew = !prev
      const isBest = !!prev && roundedSize > prev.best
      save.fishing.journal[fishId] = prev
        ? {
          n: Math.min(ECONOMY.maxCount, prev.n + 1),
          best: Math.max(prev.best, roundedSize),
          first: prev.first < day ? prev.first : day,
        }
        : { n: 1, best: roundedSize, first: day }

      let itemAdded = false
      let inventoryFull = false
      if (save.fishing.inventory.some((item) => item.id === itemId)) {
        itemAdded = false
      } else if (save.fishing.inventory.length < ECONOMY.inventoryCap) {
        save.fishing.inventory.push({ id: itemId, fishId, size: roundedSize, caughtAt: now })
        itemAdded = true
      } else {
        inventoryFull = true
      }

      save.fishing.stats.catches = Math.min(ECONOMY.maxCount, (save.fishing.stats.catches ?? 0) + 1)
      activity.lastCatchAt = now
      activity.recentCatches = [...recent, now]
      delta.fishId = fishId
      delta.size = roundedSize
      delta.isNew = isNew
      delta.isBest = isBest
      delta.itemAdded = itemAdded
      if (inventoryFull) delta.inventoryFull = true
      break
    }

    case 'sell': {
      const itemId = rawAction.itemId
      if (typeof itemId !== 'string' || !ITEM_ID_RE.test(itemId)) return fail('item_not_found')
      const idx = save.fishing.inventory.findIndex((item) => item.id === itemId)
      if (idx === -1) return fail('item_not_found')
      const item = save.fishing.inventory[idx]
      const price = fishSellPrice(item.fishId, item.size)
      if (price <= 0) return fail('invalid_fish_size')
      save.fishing.inventory.splice(idx, 1)
      save.wallet.pearls = Math.min(ECONOMY.maxCurrency, save.wallet.pearls + price)
      save.wallet.earned.pearls = Math.min(ECONOMY.maxCurrency, save.wallet.earned.pearls + price)
      save.fishing.stats.sold = Math.min(ECONOMY.maxCount, (save.fishing.stats.sold ?? 0) + 1)
      delta.soldItemId = itemId
      delta.pearls = price
      break
    }

    case 'buy': {
      const itemId = rawAction.itemId
      if (typeof itemId !== 'string' || !Object.hasOwn(shop, itemId)) return fail('unknown_item')
      const item = shop[itemId]
      const qty = rawAction.qty === undefined ? 1 : safeInt(rawAction.qty, 1, 99)
      if (qty === null) return fail('invalid_quantity')
      if (!item.consumable && qty !== 1) return fail('invalid_quantity')
      const currentRaw = Object.hasOwn(save.fishing.gear, itemId) ? save.fishing.gear[itemId] : undefined
      if (!item.consumable) {
        if (currentRaw === true || (typeof currentRaw === 'number' && currentRaw > 0)) return fail('already_owned')
      } else if (item.maxOwned !== undefined) {
        const currentQty = typeof currentRaw === 'number' ? currentRaw : 0
        if (currentQty + qty > item.maxOwned) return fail('max_owned')
      }
      if (!Object.hasOwn(save.fishing.gear, itemId) && Object.keys(save.fishing.gear).length >= ECONOMY.maxGearKeys) {
        return fail('gear_full')
      }
      const total = item.price * qty
      if (!Number.isSafeInteger(total) || total < 0 || total > ECONOMY.maxCurrency) return fail('invalid_quantity')
      if (save.wallet[item.currency] < total) return fail('insufficient_funds')
      save.wallet[item.currency] -= total
      save.fishing.gear[itemId] = item.consumable
        ? (typeof currentRaw === 'number' ? currentRaw : 0) + qty
        : true
      delta.boughtItemId = itemId
      delta.qty = qty
      delta[item.currency] = -total
      break
    }

    case 'equip': {
      const slot = rawAction.slot
      const itemId = rawAction.itemId
      if (typeof slot !== 'string' || !EQUIP_SLOTS.includes(slot as EquipSlot)) return fail('invalid_slot')
      if (typeof itemId !== 'string' || !ITEM_ID_RE.test(itemId)) return fail('invalid_action')
      const freeDefault = (slot === 'rod' || slot === 'bobber') ? itemId === 'starter' : itemId === 'none'
      const owned = Object.hasOwn(save.fishing.gear, itemId) && Boolean(save.fishing.gear[itemId])
      if (!freeDefault && !owned) return fail('item_not_owned')
      const key = `equipped:${slot}`
      if (!Object.hasOwn(save.fishing.gear, key) && Object.keys(save.fishing.gear).length >= ECONOMY.maxGearKeys) {
        return fail('gear_full')
      }
      save.fishing.gear[key] = itemId
      delta.equipped = { slot: slot as EquipSlot, itemId }
      break
    }

    case 'claim': {
      const key = rawAction.key
      if (typeof key !== 'string' || key.length > 64) return fail('invalid_claim')
      if (Object.hasOwn(save.claims, key)) return fail('already_claimed')
      const parsed = isValidClaimKey(key)
      if (!parsed) return fail('unknown_claim')

      const serverDayMs = utcDateMs(utcDayString(now))
      const claimDayMs = utcDateMs(parsed.date)
      if (Math.abs(claimDayMs - serverDayMs) > ECONOMY.dayMs) return fail('claim_window')

      if (parsed.kind === 'daily') {
        if (activity.lastDailyAt !== undefined && now - activity.lastDailyAt < ECONOMY.dailyMinIntervalMs) {
          return fail('claim_cooldown')
        }
        save.claims[key] = now
        activity.lastDailyAt = now
        save.wallet.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.starlights + ECONOMY.dailyStarlights)
        save.wallet.earned.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.earned.starlights + ECONOMY.dailyStarlights)
        delta.claimed = key
        delta.starlights = ECONOMY.dailyStarlights
      } else {
        const recentStars = pruneWindow(activity.recentStars, now, ECONOMY.dailyMinIntervalMs)
        if (recentStars.length >= ECONOMY.starMaxPerDay) return fail('claim_cooldown')
        save.claims[key] = now
        activity.recentStars = [...recentStars, now]
        save.wallet.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.starlights + ECONOMY.starStarlights)
        save.wallet.earned.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.earned.starlights + ECONOMY.starStarlights)
        delta.claimed = key
        delta.starlights = ECONOMY.starStarlights
      }
      save.claims = pruneClaims(save.claims, now)
      break
    }

    case 'chessResult': {
      const result = rawAction.result
      if (typeof result !== 'string' || !CHESS_OUTCOMES.includes(result as ChessOutcome)) {
        return fail('invalid_chess_result')
      }
      if (activity.lastChessAt !== undefined && now - activity.lastChessAt < ECONOMY.chessMinIntervalMs) {
        return fail('chess_too_fast')
      }
      const recent = pruneWindow(activity.recentChess, now, ECONOMY.hourMs)
      if (recent.length >= ECONOMY.chessMaxPerHour) return fail('chess_rate_limit')
      const outcome = result as ChessOutcome
      save.chess[outcome] = Math.min(ECONOMY.maxCount, save.chess[outcome] + 1)
      activity.lastChessAt = now
      activity.recentChess = [...recent, now]
      delta.chessResult = outcome
      break
    }

    case 'discover': {
      const secretId = rawAction.secretId
      if (typeof secretId !== 'string' || !SECRET_IDS.includes(secretId as SecretId)) return fail('unknown_secret')
      if (save.secrets.includes(secretId as SecretId)) return fail('already_discovered')
      save.secrets.push(secretId as SecretId)
      save.secrets.sort()
      delta.secretId = secretId as SecretId
      break
    }

    default:
      return fail('unknown_action')
  }

  save.meta.updatedAt = now
  return { ok: true, save, activity, delta }
}

/** A single day's free rewards do not need a save choice on their own. */
export function isBasicallyBlank(save: Save): boolean {
  const freeStarlights = ECONOMY.dailyStarlights + ECONOMY.starStarlights * ECONOMY.starMaxPerDay
  return save.wallet.pearls === 0 && save.wallet.earned.pearls === 0
    && Math.max(save.wallet.starlights, save.wallet.earned.starlights) <= freeStarlights
    && Object.keys(save.fishing.journal).length === 0 && save.fishing.inventory.length === 0
    && !save.fishing.stats.catches
    && !Object.entries(save.fishing.gear).some(([key, owned]) => !key.startsWith('equipped:') && Boolean(owned))
    && !save.chess.won && !save.chess.lost && !save.chess.drawn && save.secrets.length === 0
}

export function sameSaveProgress(left: Save, right: Save): boolean {
  function canonical(save: Save): string {
    const { meta: _meta, ...progress } = save
    return JSON.stringify(progress, (_key, value) => {
      if (!isRecord(value)) return value
      return Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
    })
  }
  return canonical(left) === canonical(right)
}

/** Strict sanitizer for reading a stored v2 save or a guest save sent to `/api/save` `import`. */
export function normalizeSave(
  value: unknown,
  now: number,
  source: 'guest' | 'cloud',
  options?: { shopItems?: Readonly<Record<string, ShopItem>>; strictVersion?: boolean },
): Save | null {
  if (!isRecord(value)) return null
  if (options?.strictVersion && value.version !== SAVE_VERSION) return null
  if (value.version !== SAVE_VERSION && value.version !== undefined) return null

  const shop = options?.shopItems ?? SHOP_ITEMS
  const rawWallet = isRecord(value.wallet) ? value.wallet : {}
  const rawEarned = isRecord(rawWallet.earned) ? rawWallet.earned : {}
  const rawFishing = isRecord(value.fishing) ? value.fishing : {}
  const rawJournal = isRecord(rawFishing.journal) ? rawFishing.journal : {}
  const rawChess = isRecord(value.chess) ? value.chess : {}
  const rawMeta = isRecord(value.meta) ? value.meta : {}

  const today = utcDayString(now)
  const journal: Record<string, FishJournalEntry> = {}
  for (const fishId of FISH_IDS) {
    if (!Object.hasOwn(rawJournal, fishId)) continue
    const e = rawJournal[fishId]
    if (!isRecord(e)) continue
    const n = safeInt(e.n, 1, ECONOMY.maxCount)
    const fish = FISH_BY_ID[fishId]
    if (n === null || typeof e.best !== 'number' || !isValidFishSize(fish, e.best)) continue
    const first = typeof e.first === 'string' && isValidUtcDate(e.first) && e.first <= today ? e.first : today
    journal[fishId] = { n, best: Math.round(e.best * 100) / 100, first }
  }

  // Never allow more imported inventory fish of a species than the journal recorded.
  const inventoryCounts: Record<string, number> = {}
  const seenItemIds = new Set<string>()
  const inventory: InventoryFish[] = []
  if (Array.isArray(rawFishing.inventory)) {
    for (const row of rawFishing.inventory) {
      if (inventory.length >= ECONOMY.inventoryCap) break
      if (!isRecord(row)) continue
      const itemId = row.id
      const fishId = row.fishId
      if (typeof itemId !== 'string' || !ITEM_ID_RE.test(itemId) || seenItemIds.has(itemId)) continue
      if (typeof fishId !== 'string' || !Object.hasOwn(journal, fishId)) continue
      const fish = FISH_BY_ID[fishId]
      if (typeof row.size !== 'number' || !isValidFishSize(fish, row.size)) continue
      const used = inventoryCounts[fishId] ?? 0
      if (used >= journal[fishId].n) continue
      const caughtAt = safeInt(row.caughtAt, ECONOMY.minSiteEpochMs, now + 60_000) ?? now
      seenItemIds.add(itemId)
      inventoryCounts[fishId] = used + 1
      inventory.push({ id: itemId, fishId, size: Math.round(row.size * 100) / 100, caughtAt })
    }
  }

  const gear: Record<string, string | number | boolean> = {}
  if (isRecord(rawFishing.gear)) {
    for (const [key, val] of Object.entries(rawFishing.gear)) {
      if (Object.keys(gear).length >= ECONOMY.maxGearKeys) break
      if (key.startsWith('equipped:')) {
        const slot = key.slice(9)
        if (EQUIP_SLOTS.includes(slot as EquipSlot) && typeof val === 'string' && ITEM_ID_RE.test(val)) {
          gear[key] = val
        }
      } else if (Object.hasOwn(shop, key)) {
        const item = shop[key]
        if (item.consumable) {
          const qty = safeInt(val, 0, item.maxOwned ?? ECONOMY.maxCount)
          if (qty !== null && qty > 0) gear[key] = qty
        } else if (val === true) {
          gear[key] = true
        }
      }
    }
    // Drop equipped references to unowned items.
    for (const slot of EQUIP_SLOTS) {
      const equipKey = `equipped:${slot}`
      const equipped = gear[equipKey]
      if (typeof equipped !== 'string') continue
      const freeDefault = (slot === 'rod' || slot === 'bobber') ? equipped === 'starter' : equipped === 'none'
      if (!freeDefault && !Object.hasOwn(gear, equipped)) delete gear[equipKey]
    }
  }

  const stats: Record<string, number> = {}
  if (isRecord(rawFishing.stats)) {
    for (const [key, val] of Object.entries(rawFishing.stats)) {
      if (Object.keys(stats).length >= ECONOMY.maxStatsKeys) break
      if (!STATS_KEY_RE.test(key)) continue
      const n = safeInt(val, 0, ECONOMY.maxCount)
      if (n !== null) stats[key] = n
    }
  }

  const secrets: SecretId[] = Array.isArray(value.secrets)
    ? [...new Set(value.secrets.filter((s): s is SecretId => typeof s === 'string' && SECRET_IDS.includes(s as SecretId)))].sort()
    : []

  const rawClaims: Record<string, string | number> = {}
  if (isRecord(value.claims)) {
    for (const [key, val] of Object.entries(value.claims)) {
      if (!isValidClaimKey(key)) continue
      if (typeof val === 'number' && Number.isSafeInteger(val) && val > 0 && val <= now + 60_000) {
        rawClaims[key] = val
      } else if (typeof val === 'string' && val.length <= 64) {
        rawClaims[key] = val
      }
    }
  }

  const minCreated = Math.max(ECONOMY.minSiteEpochMs, now - ECONOMY.maxImportDays * ECONOMY.dayMs)
  const rawCreated = safeInt(rawMeta.createdAt, minCreated, now)
  const createdAt = rawCreated ?? now
  const rawUpdated = safeInt(rawMeta.updatedAt, createdAt, now + 60_000)
  const updatedAt = rawUpdated !== null ? Math.min(now, rawUpdated) : now

  const meta: SaveMeta = { createdAt, updatedAt, source }
  if (typeof rawMeta.importedAt === 'number' && Number.isSafeInteger(rawMeta.importedAt) && rawMeta.importedAt > 0) {
    meta.importedAt = rawMeta.importedAt
  }
  if (rawMeta.migratedFromGameRecords === true) meta.migratedFromGameRecords = true
  if (isRecord(rawMeta.importClamp)) {
    const ic = rawMeta.importClamp
    meta.importClamp = {
      pearlsBefore: clampedInt(ic.pearlsBefore, 0, ECONOMY.maxCurrency),
      pearlsAfter: clampedInt(ic.pearlsAfter, 0, ECONOMY.maxCurrency),
      pearlsMax: clampedInt(ic.pearlsMax, 0, ECONOMY.maxCurrency),
      starlightsBefore: clampedInt(ic.starlightsBefore, 0, ECONOMY.maxCurrency),
      starlightsAfter: clampedInt(ic.starlightsAfter, 0, ECONOMY.maxCurrency),
      starlightsMax: clampedInt(ic.starlightsMax, 0, ECONOMY.maxCurrency),
      daysSinceCreated: clampedInt(ic.daysSinceCreated, 1, ECONOMY.maxImportDays),
      clampedAt: safeInt(ic.clampedAt, 1, now + 60_000) ?? now,
    }
  }

  return {
    version: SAVE_VERSION,
    wallet: {
      pearls: clampedInt(rawWallet.pearls, 0, ECONOMY.maxCurrency),
      starlights: clampedInt(rawWallet.starlights, 0, ECONOMY.maxCurrency),
      earned: {
        pearls: clampedInt(rawEarned.pearls, 0, ECONOMY.maxCurrency),
        starlights: clampedInt(rawEarned.starlights, 0, ECONOMY.maxCurrency),
      },
    },
    fishing: { journal, inventory, gear, stats },
    chess: {
      won: clampedInt(rawChess.won, 0, ECONOMY.maxCount),
      lost: clampedInt(rawChess.lost, 0, ECONOMY.maxCount),
      drawn: clampedInt(rawChess.drawn, 0, ECONOMY.maxCount),
    },
    secrets,
    claims: pruneClaims(rawClaims, now),
    meta,
  }
}

/** Merge a legacy v1 gameRecord contribution or record map into a v2 Save. */
export function mergeLegacyRecordIntoSave(save: Save, raw: unknown, now: number): Save {
  if (!isRecord(raw)) return save
  const next = cloneSave(save)
  const today = utcDayString(now)
  const chess = isRecord(raw.chess) ? raw.chess : {}
  for (const key of CHESS_OUTCOMES) {
    const n = safeInt(chess[key], 0, ECONOMY.maxCount)
    if (n !== null) next.chess[key] = Math.min(ECONOMY.maxCount, next.chess[key] + n)
  }
  const fishMap = isRecord(raw.fish) ? raw.fish : {}
  for (const fishId of FISH_IDS) {
    if (!Object.hasOwn(fishMap, fishId)) continue
    const e = fishMap[fishId]
    if (!isRecord(e)) continue
    const n = safeInt(e.n, 1, ECONOMY.maxCount)
    const fish = FISH_BY_ID[fishId]
    if (n === null || typeof e.best !== 'number' || !Number.isFinite(e.best) || e.best <= 0 || e.best > 1000) continue
    // Legacy catches came from pickSize, so clamp to valid species range if ever slightly outside.
    const clampedBest = Math.min(fish.size[1], Math.max(fish.size[0], Math.round(e.best * 100) / 100))
    const first = typeof e.first === 'string' && isValidUtcDate(e.first) && e.first <= today ? e.first : today
    const prev = next.fishing.journal[fishId]
    next.fishing.journal[fishId] = prev
      ? {
        n: Math.min(ECONOMY.maxCount, prev.n + n),
        best: Math.max(prev.best, clampedBest),
        first: prev.first < first ? prev.first : first,
      }
      : { n, best: clampedBest, first }
  }
  if (Array.isArray(raw.secrets)) {
    for (const s of raw.secrets) {
      if (typeof s === 'string' && SECRET_IDS.includes(s as SecretId) && !next.secrets.includes(s as SecretId)) {
        next.secrets.push(s as SecretId)
      }
    }
    next.secrets.sort()
  }
  next.meta.updatedAt = now
  return next
}

export type ImportGuestResult =
  | { ok: true; save: Save; clamped: boolean; importClamp?: ImportClamp }
  | { ok: false; error: ActionErrorCode; message: string }

/**
 * Clamp and merge a guest save into an account's cloud save (once per account).
 * Pearls are capped at the maximum value the imported catches could have sold for.
 * Starlights are capped at `ECONOMY.dailyStarlightsMax` × days since the guest save was created.
 */
export function importGuestSave(
  existingCloud: Save,
  rawGuest: unknown,
  now: number,
  options?: ApplyOptions,
): ImportGuestResult {
  if (!Number.isSafeInteger(now) || now <= 0) {
    return { ok: false, error: 'invalid_time', message: ERROR_MESSAGES.invalid_time }
  }
  const guest = normalizeSave(rawGuest, now, 'guest', { ...options, strictVersion: true })
  if (!guest) {
    return { ok: false, error: 'invalid_import', message: ERROR_MESSAGES.invalid_import }
  }

  // Use raw wallet numbers before normalizeSave's ceiling so importClamp reflects attempted values accurately.
  const rawWallet = isRecord(rawGuest) && isRecord(rawGuest.wallet) ? rawGuest.wallet : {}
  const attemptedPearls = typeof rawWallet.pearls === 'number' && Number.isFinite(rawWallet.pearls)
    ? Math.max(0, Math.trunc(rawWallet.pearls))
    : guest.wallet.pearls
  const attemptedStarlights = typeof rawWallet.starlights === 'number' && Number.isFinite(rawWallet.starlights)
    ? Math.max(0, Math.trunc(rawWallet.starlights))
    : guest.wallet.starlights

  let pearlsMax = 0
  for (const [fishId, entry] of Object.entries(guest.fishing.journal)) {
    pearlsMax = Math.min(ECONOMY.maxCurrency, pearlsMax + entry.n * fishMaxSellPrice(fishId))
  }
  const ageMs = Math.max(0, now - guest.meta.createdAt)
  const daysSinceCreated = Math.min(ECONOMY.maxImportDays, Math.max(1, Math.ceil(ageMs / ECONOMY.dayMs)))
  const starlightsMax = Math.min(ECONOMY.maxCurrency, daysSinceCreated * ECONOMY.dailyStarlightsMax)

  const pearlsAfter = Math.min(pearlsMax, guest.wallet.pearls)
  const starlightsAfter = Math.min(starlightsMax, guest.wallet.starlights)
  const earnedPearlsAfter = Math.min(pearlsMax, Math.max(pearlsAfter, guest.wallet.earned.pearls))
  const earnedStarlightsAfter = Math.min(starlightsMax, Math.max(starlightsAfter, guest.wallet.earned.starlights))

  const clamped = attemptedPearls > pearlsMax
    || attemptedStarlights > starlightsMax
    || guest.wallet.earned.pearls > pearlsMax
    || guest.wallet.earned.starlights > starlightsMax

  const importClamp: ImportClamp | undefined = clamped
    ? {
      pearlsBefore: Math.min(ECONOMY.maxCurrency, attemptedPearls),
      pearlsAfter,
      pearlsMax,
      starlightsBefore: Math.min(ECONOMY.maxCurrency, attemptedStarlights),
      starlightsAfter,
      starlightsMax,
      daysSinceCreated,
      clampedAt: now,
    }
    : undefined

  const merged = cloneSave(existingCloud)
  merged.wallet.pearls = Math.min(ECONOMY.maxCurrency, merged.wallet.pearls + pearlsAfter)
  merged.wallet.starlights = Math.min(ECONOMY.maxCurrency, merged.wallet.starlights + starlightsAfter)
  merged.wallet.earned.pearls = Math.min(ECONOMY.maxCurrency, merged.wallet.earned.pearls + earnedPearlsAfter)
  merged.wallet.earned.starlights = Math.min(ECONOMY.maxCurrency, merged.wallet.earned.starlights + earnedStarlightsAfter)

  for (const [fishId, entry] of Object.entries(guest.fishing.journal)) {
    const prev = merged.fishing.journal[fishId]
    merged.fishing.journal[fishId] = prev
      ? {
        n: Math.min(ECONOMY.maxCount, prev.n + entry.n),
        best: Math.max(prev.best, entry.best),
        first: prev.first < entry.first ? prev.first : entry.first,
      }
      : { ...entry }
  }
  const existingItemIds = new Set(merged.fishing.inventory.map((i) => i.id))
  for (const item of guest.fishing.inventory) {
    if (merged.fishing.inventory.length >= ECONOMY.inventoryCap) break
    if (existingItemIds.has(item.id)) continue
    existingItemIds.add(item.id)
    merged.fishing.inventory.push({ ...item })
  }
  const shop = options?.shopItems ?? SHOP_ITEMS
  for (const [key, val] of Object.entries(guest.fishing.gear)) {
    if (Object.hasOwn(shop, key)) {
      const item = shop[key]
      if (item.consumable && typeof val === 'number') {
        const cur = typeof merged.fishing.gear[key] === 'number' ? merged.fishing.gear[key] as number : 0
        merged.fishing.gear[key] = Math.min(item.maxOwned ?? ECONOMY.maxCount, cur + val)
      } else if (!item.consumable && val === true) {
        merged.fishing.gear[key] = true
      }
    } else if (key.startsWith('equipped:') && !Object.hasOwn(merged.fishing.gear, key)) {
      if (Object.keys(merged.fishing.gear).length < ECONOMY.maxGearKeys) merged.fishing.gear[key] = val
    }
  }
  for (const [key, val] of Object.entries(guest.fishing.stats)) {
    if (!Object.hasOwn(merged.fishing.stats, key) && Object.keys(merged.fishing.stats).length >= ECONOMY.maxStatsKeys) break
    merged.fishing.stats[key] = Math.min(ECONOMY.maxCount, (merged.fishing.stats[key] ?? 0) + val)
  }

  for (const outcome of CHESS_OUTCOMES) {
    merged.chess[outcome] = Math.min(ECONOMY.maxCount, merged.chess[outcome] + guest.chess[outcome])
  }
  for (const secretId of guest.secrets) {
    if (!merged.secrets.includes(secretId)) merged.secrets.push(secretId)
  }
  merged.secrets.sort()
  for (const [key, val] of Object.entries(guest.claims)) {
    if (!Object.hasOwn(merged.claims, key)) merged.claims[key] = val
  }
  merged.claims = pruneClaims(merged.claims, now)

  merged.meta.source = 'cloud'
  merged.meta.updatedAt = now
  merged.meta.importedAt = now
  if (importClamp) merged.meta.importClamp = importClamp

  return { ok: true, save: merged, clamped, ...(importClamp ? { importClamp } : {}) }
}
