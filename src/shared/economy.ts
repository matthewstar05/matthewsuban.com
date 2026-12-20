import { dailyStarSpots } from '../world/collectiblesData.ts'
/**
 * Shared save schema, economy constants, and pure action reducer.
 * Used identically by the browser (for guests and optimistic updates) and by /api/save (for accounts).
 * No DOM, CSS or Firebase imports belong here.
 */
import type { Bait, Fish, Season, Stars, Time } from '../fishing/catalogue.ts'
import { FISH_BY_ID, FISH_IDS } from '../fishing/saveCatalogue.ts'
import { mergeSeen, normalizeSeen, type SeenVersions } from './seenVersions.ts'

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

export type RodId = 'starter' | 'rod:reed' | 'rod:lantern' | 'rod:aurora' | 'rod:starfall'
export const ROD_IDS: readonly RodId[] = ['starter', 'rod:reed', 'rod:lantern', 'rod:aurora', 'rod:starfall']

export interface RodConfig {
  wait: number
  zoneBonus: number
  perfectBonus: number
  goodBonus: number
  reelGain: number
  rarity: Partial<Record<Stars, number>>
}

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
  locked?: true
}

export interface FishingSave {
  journal: Record<string, FishJournalEntry>
  inventory: InventoryFish[]
  overflow?: InventoryFish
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
  seen?: SeenVersions
}

export interface Save {
  version: typeof SAVE_VERSION
  wallet: Wallet
  fishing: FishingSave
  chess: ChessSave
  secrets: SecretId[]
  claims: Record<string, string | number>
  collectibleZone?: string
  showOnLeaderboards?: boolean
  meta: SaveMeta
}

export interface SaveActivity {
  lastCatchAt?: number
  recentCatches: number[]
  lastChessAt?: number
  recentChess: number[]
  lastDailyAt?: number
  lastDailyFishAt?: number
  lastCottageAt?: number
  recentCottage: number[]
  recentStars: number[]
}

export const PRESENT_SLOTS = ['box-coral', 'box-sage', 'box-indigo', 'box-plum'] as const
export type PresentSlot = typeof PRESENT_SLOTS[number]

export interface ShopItem {
  id: string
  kind: 'rod' | 'bait' | 'cosmetic'
  currency: Currency
  price: number
  consumable?: boolean
  limited?: true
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
  dailyStarlights: 10,
  dailyVisitDelayMs: 10_000,
  starStarlights: 2,
  starMaxPerDay: 5,
  starbitsStarlights: 5,
  presentMaxPerDay: 4,
  presentRewards: [
    { currency: 'starlights', amount: 3 },
    { currency: 'starlights', amount: 3 },
    { currency: 'pearls', amount: 35 },
    { currency: 'pearls', amount: 55 },
  ] as readonly { currency: Currency; amount: number }[],
  cottageStarlights: 1,
  cottageMinIntervalMs: 55_000,
  cottageActiveWindowMs: 10 * 60_000,
  cottageDailyCap: 60,
  chessStarlights: { won: 5, drawn: 3, lost: 1 } satisfies Record<ChessOutcome, number>,
  fishingFirstCatchStarlights: { 2: 1, 3: 2, 4: 5, 5: 15, 6: 50 } satisfies Record<Stars, number>,
  fishingDailyFirstCatchStarlights: 3,
  /** Pearls spent per 1 starlight once every limited: true shop item is owned (sink for leftovers, ~7-8 ✦/hr max vs 60 ✦/hr cottage). */
  pearlExchangeRate: 250,
  /** Cap per single exchange confirmation so a typo can't convert everything unexpectedly. */
  pearlExchangeMaxBatch: 1_000,
  /** Daily starlight cap used when clamping imported guest saves (10 daily + 60 cottage + 10 stars + 5 starbits + 6 presents + 3 daily first catch + chess & species bonuses). */
  dailyStarlightsMax: 150,
  rateBucketCapacity: 40,
  rateBucketRefillPerSec: 1,
  maxActionsPerRequest: 25,
  maxRequestBytes: 64_000,
  maxGearKeys: 64,
  maxStatsKeys: 32,
  fishBiteWeights: { 2: 600, 3: 270, 4: 100, 5: 28, 6: 2 } satisfies Record<Stars, number>,
  rareSaleStars: 5,
  market: {
    sizeMin: 0.75,
    sizeMax: 1.5,
    oppositeTime: 1.25,
    offSeason: 1.5,
    dayStartsUtcHour: 4,
    nightStartsUtcHour: 19,
    legacyImportMultiplier: 2.5,
  },
  bait: {
    none: { wait: 1 },
    basic: { wait: 0.85 },
    sunrise: { wait: 0.8, favours: ['sunrise', 'day'], phaseAffinity: 3 },
    moon: { wait: 0.8, favours: ['night'], phaseAffinity: 3 },
    winter: { wait: 0.88, season: 'winter', seasonAffinity: 4 },
    spring: { wait: 0.88, season: 'spring', seasonAffinity: 4 },
    summer: { wait: 0.88, season: 'summer', seasonAffinity: 4 },
    autumn: { wait: 0.88, season: 'autumn', seasonAffinity: 4 },
    glitter: { wait: 0.75, rarity: { 4: 2, 5: 3 } },
    golden: { wait: 0.6, rarity: { 4: 3, 5: 5, 6: 12 } },
  } satisfies Record<Bait, {
    wait: number
    favours?: readonly Time[]
    phaseAffinity?: number
    season?: Season
    seasonAffinity?: number
    rarity?: Partial<Record<Stars, number>>
  }>,
  fishing: {
    biteWaitMinMs: 1000,
    biteWaitMaxMs: 10000,
    biteWaitModeMs: 4000,
    biteWaitFastFloorMs: 600,
    zone: [0.26, 0.34] as readonly [number, number],
    perfectBase: 0.46,
    goodBase: 0.78,
    difficultySlope: 0.22,
    easyCoreBonus: 0.04,
  },
  rods: {
    starter: { wait: 1, zoneBonus: 0, perfectBonus: 0, goodBonus: 0, reelGain: 1, rarity: {} },
    'rod:reed': { wait: 0.92, zoneBonus: 0.015, perfectBonus: 0.03, goodBonus: 0.03, reelGain: 1.06, rarity: { 4: 1.15, 5: 1.1 } },
    'rod:lantern': { wait: 0.85, zoneBonus: 0.03, perfectBonus: 0.06, goodBonus: 0.05, reelGain: 1.12, rarity: { 4: 1.3, 5: 1.25, 6: 1.25 } },
    'rod:aurora': { wait: 0.78, zoneBonus: 0.045, perfectBonus: 0.09, goodBonus: 0.07, reelGain: 1.18, rarity: { 4: 1.45, 5: 1.45, 6: 1.6 } },
    'rod:starfall': { wait: 0.7, zoneBonus: 0.06, perfectBonus: 0.12, goodBonus: 0.09, reelGain: 1.25, rarity: { 4: 1.6, 5: 1.7, 6: 2 } },
  } satisfies Record<RodId, RodConfig>,
  /** Earliest timestamp accepted for guest-save age clamping (2026-01-01 UTC). */
  minSiteEpochMs: Date.UTC(2026, 0, 1),
  maxImportDays: 3650,
  hourMs: 3_600_000,
  dayMs: 86_400_000,
} as const

const baitItem = (id: string, price: number): ShopItem =>
  ({ id, kind: 'bait', currency: 'pearls', price, consumable: true, maxOwned: 99 })
const rodItem = (id: string, price: number): ShopItem =>
  ({ id, kind: 'rod', currency: 'pearls', price, limited: true })

export function isRodId(id: unknown): id is RodId {
  return typeof id === 'string' && Object.hasOwn(ECONOMY.rods, id)
}

export function rodConfig(id?: string | null): RodConfig {
  return isRodId(id) ? ECONOMY.rods[id] : ECONOMY.rods.starter
}

export function equippedRodId(save: Pick<Save, 'fishing'>): RodId {
  const raw = save.fishing.gear['equipped:rod']
  if (!isRodId(raw) || raw === 'starter') return 'starter'
  return save.fishing.gear[raw] === true ? raw : 'starter'
}

export function reelWindowWidth(easy: boolean, rod: string = 'starter'): number {
  const cfg = rodConfig(rod)
  return ECONOMY.fishing.zone[easy ? 1 : 0] + cfg.zoneBonus
}

export function perfectCore(difficulty: number, easy: boolean, rod: string = 'starter'): number {
  const f = ECONOMY.fishing
  const cfg = rodConfig(rod)
  return Math.min(0.85, f.perfectBase - difficulty * f.difficultySlope + (easy ? f.easyCoreBonus : 0) + cfg.perfectBonus)
}

export function goodCore(difficulty: number, easy: boolean, rod: string = 'starter'): number {
  const f = ECONOMY.fishing
  const cfg = rodConfig(rod)
  const perf = perfectCore(difficulty, easy, rod)
  return Math.min(0.95, Math.max(perf + 0.05, f.goodBase - difficulty * f.difficultySlope + (easy ? f.easyCoreBonus : 0) + cfg.goodBonus))
}

/** The server trusts these shop prices. Plain bait and the starter rod are implicit defaults. */
export const SHOP_ITEMS: Readonly<Record<string, ShopItem>> = {
  'bait:sunrise': baitItem('bait:sunrise', 8),
  'bait:moon': baitItem('bait:moon', 8),
  'bait:winter': baitItem('bait:winter', 12),
  'bait:spring': baitItem('bait:spring', 12),
  'bait:summer': baitItem('bait:summer', 12),
  'bait:autumn': baitItem('bait:autumn', 12),
  'bait:glitter': baitItem('bait:glitter', 18),
  'bait:basic': baitItem('bait:basic', 25),
  'bait:golden': baitItem('bait:golden', 60),
  'rod:reed': rodItem('rod:reed', 1_000),
  'rod:lantern': rodItem('rod:lantern', 3_500),
  'rod:aurora': rodItem('rod:aurora', 9_000),
  'rod:starfall': rodItem('rod:starfall', 18_000),
}

type Action =
  | { type: 'cast' }
  | { type: 'catch'; fishId: string; size: number; itemId?: string; holdOverflow?: true; day?: string }
  | { type: 'sell'; itemId: string; confirmRare?: boolean }
  | { type: 'sellMany'; itemIds: string[]; confirmRare?: boolean }
  | { type: 'lockFish'; itemId: string; locked: boolean }
  | { type: 'releaseFish'; itemId: string }
  | { type: 'buy'; itemId: string; qty?: number }
  | { type: 'exchangePearls'; starlights: number }
  | { type: 'equip'; slot: EquipSlot; itemId: string }
  | { type: 'claim'; key: string; timeZone?: string }
  | { type: 'chessResult'; result: ChessOutcome }
  | { type: 'discover'; secretId: SecretId }

export type SaveAction = Action & { id: string }
export type SaveActionInput = Action & { id?: string }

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
  | 'fish_locked'
  | 'confirm_rare'
  | 'overflow_pending'
  | 'unknown_item'
  | 'invalid_quantity'
  | 'exchange_locked'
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
  fish_locked: 'Unlock that fish before selling it.',
  confirm_rare: 'Please confirm before selling a rare fish.',
  overflow_pending: 'Sell or release the fish waiting in your tackle shack before casting again.',
  unknown_item: "That item isn't in the shop.",
  invalid_quantity: "That quantity didn't look right.",
  exchange_locked: 'Buy every one-time item in the shop to unlock the pearl exchange.',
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
  speciesStarlights?: number
  dailyFirstCatch?: boolean
  cottageCount?: number
  fishId?: string
  size?: number
  isNew?: boolean
  isBest?: boolean
  itemAdded?: boolean
  inventoryFull?: boolean
  soldItemId?: string
  soldCount?: number
  bait?: Bait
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
const COTTAGE_CLAIM_RE = /^(\d{1,3}):(\d{1,15})$/

/** Visitor's local calendar date key (YYYY-MM-DD) for daily rewards. */
export function localDateKey(now = Date.now()): string {
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A collectible day stays in the zone chosen when the first claim succeeds. */
export function validCollectibleZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 100 || !value) return false
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }); return true } catch { return false }
}

export function collectibleDay(save: Pick<Save, 'collectibleZone'>, now = Date.now(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  const zone = validCollectibleZone(save.collectibleZone) ? save.collectibleZone : validCollectibleZone(timeZone) ? timeZone : 'UTC'
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now))
  const part = (type: string) => parts.find((item) => item.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** Map collectible claim timestamps to the destination zone while retaining original keys. */
export function claimsInCollectibleZone(claims: Save['claims'], zone?: string, now = Date.now()): Save['claims'] {
  const result = { ...claims }
  if (!validCollectibleZone(zone)) return result
  for (const [key, value] of Object.entries(claims)) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0 || now - value > 2 * ECONOMY.dayMs || value > now + 60_000) continue
    const match = key.match(/^(star:[a-z0-9-]+|starbits|present:[a-z0-9-]+):\d{4}-\d{2}-\d{2}$/)
    if (!match) continue
    const mapped = `${match[1]}:${collectibleDay({ collectibleZone: zone }, value)}`
    if (!Object.hasOwn(result, mapped)) result[mapped] = value
  }
  return result
}

export function parseCottageClaim(value: unknown): { count: number; lastAt: number } | null {
  if (typeof value !== 'string') return null
  const m = value.match(COTTAGE_CLAIM_RE)
  if (!m) return null
  const count = Number(m[1])
  const lastAt = Number(m[2])
  if (!Number.isSafeInteger(count) || count < 1 || count > ECONOMY.cottageDailyCap) return null
  if (!Number.isSafeInteger(lastAt) || lastAt <= 0) return null
  return { count, lastAt }
}

export function lastDailyClaimAt(save: Pick<Save, 'claims'>): number {
  let latest = 0
  for (const [key, value] of Object.entries(save.claims)) {
    if (key.startsWith('daily:') && typeof value === 'number' && Number.isSafeInteger(value) && value > latest) {
      latest = value
    }
  }
  return latest
}

function hashRewardSeed(s: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

/** Deterministic daily reward for each cottage Christmas tree present (identical on browser and server). */
export function presentReward(slot: string, date: string): { currency: Currency; amount: number } | null {
  if (!(PRESENT_SLOTS as readonly string[]).includes(slot) || !isValidUtcDate(date)) return null
  const order = PRESENT_SLOTS.map((s) => ({ s, k: hashRewardSeed(`${date}:present:${s}`) }))
    .sort((a, b) => a.k - b.k || a.s.localeCompare(b.s))
  const idx = order.findIndex((entry) => entry.s === slot)
  if (idx < 0 || idx >= ECONOMY.presentRewards.length) return null
  return ECONOMY.presentRewards[idx]
}

export function presentDailyPearlsMax(): number {
  return ECONOMY.presentRewards
    .filter((r) => r.currency === 'pearls')
    .reduce((sum, r) => sum + r.amount, 0)
}

export function lastDailyFishClaimAt(save: Pick<Save, 'claims'>): number {
  let latest = 0
  for (const [key, value] of Object.entries(save.claims)) {
    if (key.startsWith('fish-daily:') && typeof value === 'number' && Number.isSafeInteger(value) && value > latest) {
      latest = value
    }
  }
  return latest
}

export function cottageProgress(save: Pick<Save, 'claims'>, date: string): { count: number; lastAt: number } {
  let lastAt = 0
  let count = 0
  for (const [key, value] of Object.entries(save.claims)) {
    if (!key.startsWith('cottage:')) continue
    const parsed = parseCottageClaim(value)
    if (!parsed) continue
    if (parsed.lastAt > lastAt) lastAt = parsed.lastAt
    if (key === `cottage:${date}`) count = parsed.count
  }
  return { count, lastAt }
}

export function createEmptyActivity(): SaveActivity {
  return { recentCatches: [], recentChess: [], recentCottage: [], recentStars: [] }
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
      ...(save.fishing.overflow ? { overflow: { ...save.fishing.overflow } } : {}),
      gear: { ...save.fishing.gear },
      stats: { ...save.fishing.stats },
    },
    chess: { ...save.chess },
    secrets: [...save.secrets],
    claims: { ...save.claims },
    ...(save.collectibleZone ? { collectibleZone: save.collectibleZone } : {}),
    ...(typeof save.showOnLeaderboards === 'boolean' ? { showOnLeaderboards: save.showOnLeaderboards } : {}),
    meta: {
      ...save.meta,
      ...(save.meta.seen ? { seen: { ...save.meta.seen } } : {}),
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
  const lastDailyFishAt = last(activity?.lastDailyFishAt)
  const lastCottageAt = last(activity?.lastCottageAt)
  return {
    ...(lastCatchAt !== undefined ? { lastCatchAt } : {}),
    recentCatches: cleanTimes(activity?.recentCatches),
    ...(lastChessAt !== undefined ? { lastChessAt } : {}),
    recentChess: cleanTimes(activity?.recentChess),
    ...(lastDailyAt !== undefined ? { lastDailyAt } : {}),
    ...(lastDailyFishAt !== undefined ? { lastDailyFishAt } : {}),
    ...(lastCottageAt !== undefined ? { lastCottageAt } : {}),
    recentCottage: cleanTimes(activity?.recentCottage),
    recentStars: cleanTimes(activity?.recentStars),
  }
}

export interface ExchangeStatus {
  unlocked: boolean
  ownedLimited: number
  totalLimited: number
  ownedRods: number
  totalRods: number
  rodsOnly: boolean
  missingIds: string[]
}

/**
 * Progress toward unlocking the pearls-to-starlights exchange.
 * Unlocks only when every `limited: true` item in the shop is owned.
 * `ownedRods` / `totalRods` include the free starter rod (Cloud Catcher).
 */
export function pearlExchangeStatus(
  save: Pick<Save, 'fishing'>,
  shop: Readonly<Record<string, ShopItem>> = SHOP_ITEMS,
): ExchangeStatus {
  const limited = Object.values(shop).filter((item) => item.limited === true)
  const missingIds = limited.filter((item) => save.fishing.gear[item.id] !== true).map((item) => item.id)
  const limitedRods = limited.filter((item) => item.kind === 'rod')
  const ownedLimitedRods = limitedRods.filter((item) => save.fishing.gear[item.id] === true).length
  const totalLimited = limited.length
  const ownedLimited = totalLimited - missingIds.length
  return {
    unlocked: totalLimited > 0 && missingIds.length === 0,
    ownedLimited,
    totalLimited,
    ownedRods: ownedLimitedRods + 1,
    totalRods: limitedRods.length + 1,
    rodsOnly: limitedRods.length === totalLimited,
    missingIds,
  }
}

export function isValidFishSize(fish: Pick<Fish, 'size'>, size: number): boolean {
  const [min, max] = fish.size
  return typeof size === 'number' && Number.isFinite(size) && size >= min && size <= max
}

export interface FishSaleQuote {
  price: number
  base: number
  sizeMultiplier: number
  timeMultiplier: number
  seasonMultiplier: number
  marketTime: 'day' | 'night'
  marketSeason: Season
  timeLabel: 'day' | 'night' | null
  offSeason: boolean
}

const MARKET_SEASONS: readonly Season[] = ['winter', 'spring', 'summer', 'autumn']

export function fishSaleQuote(fishId: string, size: number, now = Date.now()): FishSaleQuote {
  const fish = Object.hasOwn(FISH_BY_ID, fishId) ? FISH_BY_ID[fishId] : undefined
  const market = ECONOMY.market
  const date = new Date(now)
  const hour = date.getUTCHours()
  const marketTime = hour >= market.dayStartsUtcHour && hour < market.nightStartsUtcHour ? 'day' : 'night'
  const seasonIdx = Math.floor(((date.getUTCMonth() + 1) % 12) / 3)
  const marketSeason = MARKET_SEASONS[seasonIdx]
  if (!fish || !isValidFishSize(fish, size)) {
    return {
      price: 0, base: 0, sizeMultiplier: 1, timeMultiplier: 1, seasonMultiplier: 1,
      marketTime, marketSeason, timeLabel: null, offSeason: false,
    }
  }
  const [min, max] = fish.size
  const t = max > min ? (size - min) / (max - min) : 0
  const base = fish.basePrice
  const sizeMultiplier = market.sizeMin + t * (market.sizeMax - market.sizeMin)
  const oppositeTime = fish.marketTime !== 'any' && fish.marketTime !== marketTime
  const timeMultiplier = oppositeTime ? market.oppositeTime : 1
  const offSeason = !(fish.seasonMask & (1 << seasonIdx))
  const seasonMultiplier = offSeason ? market.offSeason : 1
  const price = Math.max(1, Math.round(base * sizeMultiplier * timeMultiplier * seasonMultiplier))
  return {
    price, base, sizeMultiplier, timeMultiplier, seasonMultiplier,
    marketTime, marketSeason, timeLabel: oppositeTime ? marketTime : null, offSeason,
  }
}

export const fishSellPrice = (fishId: string, size: number, now = Date.now()): number =>
  fishSaleQuote(fishId, size, now).price

/** Upper bound for guest imports, including pearls visitors could earn under the previous economy. */
export function fishMaxSellPrice(fishId: string): number {
  const fish = Object.hasOwn(FISH_BY_ID, fishId) ? FISH_BY_ID[fishId] : undefined
  if (!fish) return 0
  const market = ECONOMY.market
  const time = fish.marketTime === 'any' ? 1 : market.oppositeTime
  const season = fish.seasonMask === 15 ? 1 : market.offSeason
  return Math.round(fish.basePrice * Math.max(market.legacyImportMultiplier, market.sizeMax * time * season))
}

function spendBait(gear: FishingSave['gear']): Bait {
  const id = gear['equipped:bait']
  if (typeof id !== 'string' || !id.startsWith('bait:')) return 'none'
  const bait = id.slice(5)
  const qty = gear[id]
  if (!Object.hasOwn(ECONOMY.bait, bait) || typeof qty !== 'number' || qty < 1) {
    gear['equipped:bait'] = 'none'
    return 'none'
  }
  if (qty === 1) {
    delete gear[id]
    gear['equipped:bait'] = 'none'
  } else {
    gear[id] = qty - 1
  }
  return bait as Bait
}

export function pruneClaims(claims: Record<string, string | number>, now: number): Record<string, string | number> {
  const cutoff = now - ECONOMY.claimRetentionMs
  const kept: [string, string | number, number][] = []
  for (const [key, value] of Object.entries(claims)) {
    if (key.length > 64) continue
    if (typeof value === 'number') {
      if (!Number.isSafeInteger(value) || value < cutoff) continue
      kept.push([key, value, value])
    } else if (typeof value === 'string' && value.length <= 64) {
      if (key.startsWith('cottage:')) {
        const parsed = parseCottageClaim(value)
        if (!parsed || parsed.lastAt < cutoff) continue
        kept.push([key, value, parsed.lastAt])
      } else {
        kept.push([key, value, 0])
      }
    }
  }
  kept.sort((a, b) => {
    if (a[2] !== b[2]) return b[2] - a[2]
    return a[0].localeCompare(b[0])
  })
  return Object.fromEntries(kept.slice(0, ECONOMY.maxClaimKeys).map(([k, v]) => [k, v]))
}

type ParsedClaimKey =
  | { kind: 'daily'; date: string }
  | { kind: 'cottage'; date: string }
  | { kind: 'fish-daily'; date: string }
  | { kind: 'starbits'; date: string }
  | { kind: 'present'; slot: PresentSlot; date: string }
  | { kind: 'star'; slot: string; period: string; date: string }

function isValidClaimKey(key: string): ParsedClaimKey | null {
  if (typeof key !== 'string' || key.length > 64) return null
  if (key.startsWith('daily:')) {
    const date = key.slice(6)
    return isValidUtcDate(date) ? { kind: 'daily', date } : null
  }
  if (key.startsWith('cottage:')) {
    const date = key.slice(8)
    return isValidUtcDate(date) ? { kind: 'cottage', date } : null
  }
  if (key.startsWith('fish-daily:')) {
    const date = key.slice(11)
    return isValidUtcDate(date) ? { kind: 'fish-daily', date } : null
  }
  if (key.startsWith('starbits:')) {
    const date = key.slice(9)
    return isValidUtcDate(date) ? { kind: 'starbits', date } : null
  }
  if (key.startsWith('present:')) {
    const parts = key.split(':')
    if (parts.length !== 3) return null
    const [, slot, date] = parts
    if (!(PRESENT_SLOTS as readonly string[]).includes(slot) || !isValidUtcDate(date)) return null
    return { kind: 'present', slot: slot as PresentSlot, date }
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
    case 'cast': {
      if (save.fishing.overflow) return fail('overflow_pending')
      save.fishing.stats.casts = Math.min(ECONOMY.maxCount, (save.fishing.stats.casts ?? 0) + 1)
      delta.bait = spendBait(save.fishing.gear)
      break
    }

    case 'catch': {
      const fishId = rawAction.fishId
      if (typeof fishId !== 'string' || !Object.hasOwn(FISH_BY_ID, fishId)) return fail('unknown_fish')
      const fish = FISH_BY_ID[fishId]
      const size = rawAction.size
      if (typeof size !== 'number' || !isValidFishSize(fish, size)) return fail('invalid_fish_size')
      const itemId = rawAction.itemId === undefined ? id : rawAction.itemId
      if (typeof itemId !== 'string' || !ITEM_ID_RE.test(itemId)) return fail('invalid_action')
      if (save.fishing.overflow) return fail('overflow_pending')
      if (save.fishing.inventory.some((item) => item.id === itemId)) return fail('invalid_action')
      if (activity.lastCatchAt !== undefined && now - activity.lastCatchAt < ECONOMY.catchMinIntervalMs) {
        return fail('catch_too_fast')
      }
      const recent = pruneWindow(activity.recentCatches, now, ECONOMY.hourMs)
      if (recent.length >= ECONOMY.catchMaxPerHour) return fail('catch_rate_limit')

      const roundedSize = Math.round(size * 100) / 100
      const day = utcDayString(now)
      let catchDay = day
      if (rawAction.day !== undefined) {
        if (typeof rawAction.day !== 'string' || !isValidUtcDate(rawAction.day)) return fail('invalid_claim')
        if (Math.abs(utcDateMs(rawAction.day) - utcDateMs(day)) > ECONOMY.dayMs) return fail('claim_window')
        catchDay = rawAction.day
      }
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

      const item = { id: itemId, fishId, size: roundedSize, caughtAt: now }
      const inventoryFull = save.fishing.inventory.length >= ECONOMY.inventoryCap
      if (!inventoryFull) save.fishing.inventory.push(item)
      else if (rawAction.holdOverflow === true) save.fishing.overflow = item

      let starlightsEarned = 0
      if (isNew) {
        const speciesBonus = ECONOMY.fishingFirstCatchStarlights[fish.stars]
        starlightsEarned += speciesBonus
        delta.speciesStarlights = speciesBonus
      }
      const dailyFishKey = `fish-daily:${catchDay}`
      const lastFishDaily = Math.max(activity.lastDailyFishAt ?? 0, lastDailyFishClaimAt(save))
      if (!Object.hasOwn(save.claims, dailyFishKey) && (lastFishDaily === 0 || now - lastFishDaily >= ECONOMY.dailyMinIntervalMs)) {
        save.claims[dailyFishKey] = now
        save.claims = pruneClaims(save.claims, now)
        activity.lastDailyFishAt = now
        starlightsEarned += ECONOMY.fishingDailyFirstCatchStarlights
        delta.dailyFirstCatch = true
      }
      if (starlightsEarned > 0) {
        save.wallet.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.starlights + starlightsEarned)
        save.wallet.earned.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.earned.starlights + starlightsEarned)
        delta.starlights = starlightsEarned
      }

      save.fishing.stats.catches = Math.min(ECONOMY.maxCount, (save.fishing.stats.catches ?? 0) + 1)
      activity.lastCatchAt = now
      activity.recentCatches = [...recent, now]
      delta.fishId = fishId
      delta.size = roundedSize
      delta.isNew = isNew
      delta.isBest = isBest
      delta.itemAdded = !inventoryFull
      if (inventoryFull) delta.inventoryFull = true
      break
    }

    case 'lockFish': {
      const itemId = rawAction.itemId
      if (typeof rawAction.locked !== 'boolean') return fail('invalid_action')
      const item = save.fishing.inventory.find((fish) => fish.id === itemId)
      if (!item) return fail('item_not_found')
      if (rawAction.locked) item.locked = true
      else delete item.locked
      break
    }

    case 'releaseFish': {
      if (!save.fishing.overflow || save.fishing.overflow.id !== rawAction.itemId) return fail('item_not_found')
      delete save.fishing.overflow
      break
    }

    case 'sell':
    case 'sellMany': {
      const ids = type === 'sell' ? [rawAction.itemId] : rawAction.itemIds
      if (!Array.isArray(ids) || !ids.length || ids.length > ECONOMY.inventoryCap) return fail('invalid_quantity')
      const wanted = new Set<string>()
      const inventory = new Map(save.fishing.inventory.map((item) => [item.id, item]))
      const overflow = save.fishing.overflow
      if (overflow) inventory.set(overflow.id, overflow)
      let price = 0
      for (const id of ids) {
        if (typeof id !== 'string' || !ITEM_ID_RE.test(id)) return fail('item_not_found')
        if (wanted.has(id)) return fail('invalid_quantity')
        const item = inventory.get(id)
        if (!item) return fail('item_not_found')
        if (item.locked) return fail('fish_locked')
        if (FISH_BY_ID[item.fishId].stars >= ECONOMY.rareSaleStars && rawAction.confirmRare !== true) {
          return fail('confirm_rare')
        }
        const value = fishSellPrice(item.fishId, item.size, now)
        if (value <= 0) return fail('invalid_fish_size')
        wanted.add(id)
        price += value
      }
      save.fishing.inventory = save.fishing.inventory.filter((item) => !wanted.has(item.id))
      if (overflow && wanted.has(overflow.id)) delete save.fishing.overflow
      save.wallet.pearls = Math.min(ECONOMY.maxCurrency, save.wallet.pearls + price)
      save.wallet.earned.pearls = Math.min(ECONOMY.maxCurrency, save.wallet.earned.pearls + price)
      save.fishing.stats.sold = Math.min(ECONOMY.maxCount, (save.fishing.stats.sold ?? 0) + wanted.size)
      if (type === 'sell') delta.soldItemId = ids[0]
      delta.soldCount = wanted.size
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
      if (item.currency === 'pearls') {
        save.fishing.stats.pearlsSpent = Math.min(ECONOMY.maxCurrency, (save.fishing.stats.pearlsSpent ?? 0) + total)
      }
      save.fishing.gear[itemId] = item.consumable
        ? (typeof currentRaw === 'number' ? currentRaw : 0) + qty
        : true
      delta.boughtItemId = itemId
      delta.qty = qty
      delta[item.currency] = -total
      break
    }

    case 'exchangePearls': {
      if (!pearlExchangeStatus(save, shop).unlocked) return fail('exchange_locked')
      const qty = safeInt(rawAction.starlights, 1, ECONOMY.pearlExchangeMaxBatch)
      if (qty === null) return fail('invalid_quantity')
      const cost = qty * ECONOMY.pearlExchangeRate
      if (!Number.isSafeInteger(cost) || cost <= 0 || cost > ECONOMY.maxCurrency) return fail('invalid_quantity')
      if (save.wallet.pearls < cost) return fail('insufficient_funds')
      if (save.wallet.starlights + qty > ECONOMY.maxCurrency) return fail('max_owned')
      save.wallet.pearls -= cost
      save.wallet.starlights += qty
      // Converted starlights count toward lifetime earned (keeping earned >= balance) and therefore the leaderboard.
      save.wallet.earned.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.earned.starlights + qty)
      save.fishing.stats.pearlsSpent = Math.min(ECONOMY.maxCurrency, (save.fishing.stats.pearlsSpent ?? 0) + cost)
      save.fishing.stats.pearlsExchanged = Math.min(ECONOMY.maxCurrency, (save.fishing.stats.pearlsExchanged ?? 0) + cost)
      save.fishing.stats.starlightsExchanged = Math.min(ECONOMY.maxCount, (save.fishing.stats.starlightsExchanged ?? 0) + qty)
      delta.pearls = -cost
      delta.starlights = qty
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
      if (!freeDefault) {
        const entry = shop[itemId]
        if (!entry || (slot === 'bait' && entry.kind !== 'bait') || (slot === 'rod' && entry.kind !== 'rod')) {
          return fail('invalid_slot')
        }
      }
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
      const parsed = isValidClaimKey(key)
      if (!parsed || parsed.kind === 'fish-daily') return fail('unknown_claim')

      const isCollectible = parsed.kind === 'star' || parsed.kind === 'starbits' || parsed.kind === 'present'
      const zone = validCollectibleZone(save.collectibleZone) ? save.collectibleZone : validCollectibleZone(rawAction.timeZone) ? rawAction.timeZone : 'UTC'
      if (isCollectible && parsed.date !== collectibleDay(save, now, zone)) return fail('claim_window')
      if (parsed.kind === 'star' && (parsed.period !== parsed.date || !dailyStarSpots(parsed.date).some((spot) => spot.slot === parsed.slot))) return fail('unknown_claim')
      const serverDayMs = utcDateMs(utcDayString(now))
      const claimDayMs = utcDateMs(parsed.date)
      if (!isCollectible && Math.abs(claimDayMs - serverDayMs) > ECONOMY.dayMs) return fail('claim_window')

      if (parsed.kind === 'cottage') {
        const progress = cottageProgress(save, parsed.date)
        const lastAt = Math.max(activity.lastCottageAt ?? 0, progress.lastAt)
        if (lastAt > 0 && now - lastAt < ECONOMY.cottageMinIntervalMs) return fail('claim_cooldown')
        if (progress.count >= ECONOMY.cottageDailyCap) return fail('claim_cooldown')
        const recentCottage = pruneWindow(activity.recentCottage, now, ECONOMY.dailyMinIntervalMs)
        if (recentCottage.length >= ECONOMY.cottageDailyCap) return fail('claim_cooldown')
        const nextCount = progress.count + 1
        save.claims[key] = `${nextCount}:${now}`
        activity.lastCottageAt = now
        activity.recentCottage = [...recentCottage, now]
        save.wallet.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.starlights + ECONOMY.cottageStarlights)
        save.wallet.earned.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.earned.starlights + ECONOMY.cottageStarlights)
        delta.claimed = key
        delta.starlights = ECONOMY.cottageStarlights
        delta.cottageCount = nextCount
      } else if (parsed.kind === 'daily') {
        if (Object.hasOwn(save.claims, key)) return fail('already_claimed')
        const lastDaily = Math.max(activity.lastDailyAt ?? 0, lastDailyClaimAt(save))
        if (lastDaily > 0 && now - lastDaily < ECONOMY.dailyMinIntervalMs) {
          return fail('claim_cooldown')
        }
        save.claims[key] = now
        activity.lastDailyAt = now
        save.wallet.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.starlights + ECONOMY.dailyStarlights)
        save.wallet.earned.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.earned.starlights + ECONOMY.dailyStarlights)
        delta.claimed = key
        delta.starlights = ECONOMY.dailyStarlights
      } else if (parsed.kind === 'starbits') {
        if (Object.hasOwn(save.claims, key)) return fail('already_claimed')
        save.claims[key] = now
        save.wallet.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.starlights + ECONOMY.starbitsStarlights)
        save.wallet.earned.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.earned.starlights + ECONOMY.starbitsStarlights)
        delta.claimed = key
        delta.starlights = ECONOMY.starbitsStarlights
      } else if (parsed.kind === 'present') {
        if (Object.hasOwn(save.claims, key)) return fail('already_claimed')
        const reward = presentReward(parsed.slot, parsed.date)
        if (!reward) return fail('unknown_claim')
        save.claims[key] = now
        save.wallet[reward.currency] = Math.min(ECONOMY.maxCurrency, save.wallet[reward.currency] + reward.amount)
        save.wallet.earned[reward.currency] = Math.min(ECONOMY.maxCurrency, save.wallet.earned[reward.currency] + reward.amount)
        delta.claimed = key
        delta[reward.currency] = reward.amount
      } else {
        if (Object.hasOwn(save.claims, key)) return fail('already_claimed')
        const recentStars = pruneWindow(activity.recentStars, now, ECONOMY.dailyMinIntervalMs)
        save.claims[key] = now
        activity.recentStars = [...recentStars, now]
        save.wallet.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.starlights + ECONOMY.starStarlights)
        save.wallet.earned.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.earned.starlights + ECONOMY.starStarlights)
        delta.claimed = key
        delta.starlights = ECONOMY.starStarlights
      }
      if (isCollectible && !save.collectibleZone) save.collectibleZone = zone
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
      const reward = ECONOMY.chessStarlights[outcome]
      if (reward > 0) {
        save.wallet.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.starlights + reward)
        save.wallet.earned.starlights = Math.min(ECONOMY.maxCurrency, save.wallet.earned.starlights + reward)
        delta.starlights = reward
      }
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
    && !save.fishing.overflow && !save.fishing.stats.catches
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
      inventory.push({
        id: itemId,
        fishId,
        size: Math.round(row.size * 100) / 100,
        caughtAt,
        ...(row.locked === true ? { locked: true as const } : {}),
      })
    }
  }

  let overflow: InventoryFish | undefined
  if (isRecord(rawFishing.overflow)) {
    const row = rawFishing.overflow
    const itemId = row.id
    const fishId = row.fishId
    if (
      typeof itemId === 'string' && ITEM_ID_RE.test(itemId) && !seenItemIds.has(itemId)
      && typeof fishId === 'string' && Object.hasOwn(journal, fishId)
      && (inventoryCounts[fishId] ?? 0) < journal[fishId].n
      && typeof row.size === 'number' && isValidFishSize(FISH_BY_ID[fishId], row.size)
      && inventory.length >= ECONOMY.inventoryCap
    ) {
      const caughtAt = safeInt(row.caughtAt, ECONOMY.minSiteEpochMs, now + 60_000) ?? now
      overflow = { id: itemId, fishId, size: Math.round(row.size * 100) / 100, caughtAt }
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
      const max = key === 'pearlsSpent' || key === 'pearlsExchanged' ? ECONOMY.maxCurrency : ECONOMY.maxCount
      const n = safeInt(val, 0, max)
      if (n !== null) stats[key] = n
    }
  }

  const secrets: SecretId[] = Array.isArray(value.secrets)
    ? [...new Set(value.secrets.filter((s): s is SecretId => typeof s === 'string' && SECRET_IDS.includes(s as SecretId)))].sort()
    : []

  const rawClaims: Record<string, string | number> = {}
  if (isRecord(value.claims)) {
    for (const [key, val] of Object.entries(value.claims)) {
      const parsed = isValidClaimKey(key)
      if (!parsed) continue
      if (parsed.kind === 'cottage') {
        const info = parseCottageClaim(val)
        if (info && info.lastAt <= now + 60_000) rawClaims[key] = `${info.count}:${info.lastAt}`
      } else if (typeof val === 'number' && Number.isSafeInteger(val) && val > 0 && val <= now + 60_000) {
        rawClaims[key] = val
      } else if (typeof val === 'string' && val.length <= 64 && parsed.kind === 'star') {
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
  const seen = normalizeSeen(rawMeta.seen)
  if (Object.keys(seen).length) meta.seen = seen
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
    fishing: { journal, inventory, ...(overflow ? { overflow } : {}), gear, stats },
    chess: {
      won: clampedInt(rawChess.won, 0, ECONOMY.maxCount),
      lost: clampedInt(rawChess.lost, 0, ECONOMY.maxCount),
      drawn: clampedInt(rawChess.drawn, 0, ECONOMY.maxCount),
    },
    secrets,
    claims: pruneClaims(rawClaims, now),
    ...(validCollectibleZone(value.collectibleZone) ? { collectibleZone: value.collectibleZone } : {}),
    ...(typeof value.showOnLeaderboards === 'boolean' ? { showOnLeaderboards: value.showOnLeaderboards } : {}),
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
  let presentPearls = 0
  for (const key of Object.keys(guest.claims)) {
    if (!key.startsWith('present:')) continue
    const parsed = isValidClaimKey(key)
    if (!parsed || parsed.kind !== 'present') continue
    const reward = presentReward(parsed.slot, parsed.date)
    if (reward?.currency === 'pearls') presentPearls += reward.amount
  }
  const presentPearlCap = Math.min(ECONOMY.maxCurrency, Math.min(presentPearls, daysSinceCreated * presentDailyPearlsMax()))
  pearlsMax = Math.min(ECONOMY.maxCurrency, pearlsMax + presentPearlCap)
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
  if (guest.meta.seen) merged.meta.seen = mergeSeen(merged.meta.seen ?? {}, guest.meta.seen)
  if (!merged.collectibleZone && guest.collectibleZone) merged.collectibleZone = guest.collectibleZone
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
    const max = key === 'pearlsSpent' || key === 'pearlsExchanged' ? ECONOMY.maxCurrency : ECONOMY.maxCount
    merged.fishing.stats[key] = Math.min(max, (merged.fishing.stats[key] ?? 0) + val)
  }

  for (const outcome of CHESS_OUTCOMES) {
    merged.chess[outcome] = Math.min(ECONOMY.maxCount, merged.chess[outcome] + guest.chess[outcome])
  }
  for (const secretId of guest.secrets) {
    if (!merged.secrets.includes(secretId)) merged.secrets.push(secretId)
  }
  merged.secrets.sort()
  for (const [key, val] of Object.entries(claimsInCollectibleZone(guest.claims, merged.collectibleZone, now))) {
    if (!Object.hasOwn(merged.claims, key)) merged.claims[key] = val
  }
  merged.claims = pruneClaims(merged.claims, now)

  merged.meta.source = 'cloud'
  merged.meta.updatedAt = now
  merged.meta.importedAt = now
  if (importClamp) merged.meta.importClamp = importClamp

  return { ok: true, save: merged, clamped, ...(importClamp ? { importClamp } : {}) }
}
