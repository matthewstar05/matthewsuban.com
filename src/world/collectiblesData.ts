/**
 * Pure collectible placement data (task 106): zero DOM, Three.js or Firebase imports
 * so scripts and tests can read slot lists and daily selections directly.
 *
 * Island spots use island-local Three.js `(x, z)` coordinates (Blender `(x, y)` -> `(x, -y)`).
 * Heights are raycast onto `exp.island.walkSurfaces` at runtime + `hoverY`.
 */
export interface IslandStarSpot {
  slot: string
  /** Island-local X (matches Blender X). */
  x: number
  /** Island-local Z (matches Blender -Y). */
  z: number
  /** Height above the sampled ground/deck surface in metres. */
  hoverY: number
  /** Short plain description for docs/debugging. */
  note: string
}

/** Ten hand-picked open spots around the island, clear of building hotspots and roof lines. */
export const ISLAND_STAR_SPOTS: readonly IslandStarSpot[] = [
  { slot: 'pond-bank', x: 1.5, z: 8.8, hoverY: 0.9, note: 'grassy bank east of the pond' },
  { slot: 'meadow-front', x: 4.8, z: 6.4, hoverY: 0.95, note: 'front meadow between plaza and mailbox' },
  { slot: 'plaza-step', x: -0.9, z: 2.7, hoverY: 0.95, note: 'grass edge southwest of the plaza' },
  { slot: 'cottage-yard', x: -4.8, z: 6.6, hoverY: 0.95, note: 'sunny grass south of the cottage garden' },
  { slot: 'workshop-edge', x: 6.2, z: 0.5, hoverY: 0.95, note: 'pathside lawn near the workshop lanterns' },
  { slot: 'windmill-hill', x: 0.4, z: -8.2, hoverY: 0.95, note: 'open slope below the windmill' },
  { slot: 'grove-path', x: 1.4, z: -3.5, hoverY: 0.95, note: 'lawn east of the wishing tree' },
  { slot: 'chess-ridge', x: -4.6, z: -7.8, hoverY: 0.95, note: 'ridge between wishing tree and chess table' },
  { slot: 'east-lawn', x: 10.4, z: 2.2, hoverY: 0.95, note: 'east edge meadow overlooking the clouds' },
  { slot: 'south-rim', x: 5.8, z: 10.6, hoverY: 0.95, note: 'rim grass between pond and pier' },
]

export const DAILY_ISLAND_STARS = 5

/** Deterministic 32-bit FNV-1a hash for date-seeded selection. */
function hashStr(s: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

/** Deterministic daily subset of five distinct island star spots for a YYYY-MM-DD local date. */
export function dailyStarSpots(date: string): IslandStarSpot[] {
  const scored = ISLAND_STAR_SPOTS.map((spot) => ({
    spot,
    score: hashStr(`${date}:${spot.slot}`),
  }))
  scored.sort((a, b) => a.score - b.score || a.spot.slot.localeCompare(b.spot.slot))
  return scored.slice(0, DAILY_ISLAND_STARS).map((x) => x.spot)
}

/**
 * Sky starbits drift schedule constants (Mario Galaxy-style daily cluster).
 * Timing lives in `localStorage['island-starbits-v1']`; claiming lives strictly in `save.claims`.
 */
export const STARBITS_SCHEDULE = {
  storageKey: 'island-starbits-v1',
  maxAppearances: 3,
  firstDelayMs: 8_000,
  driftDurationMs: 36_000,
  retryDelayMs: 90_000,
} as const

/**
 * Cottage Christmas tree interactive presents (task 106).
 * Positions sit in the open front arc around the tree skirt at Three `(5.95, 0, -3.85)`
 * (Blender `(5.95, 3.85, 0)`), clear of the five baked presents, the rose hat box, the floor plant,
 * and the studio oak threshold at `x = 6.85`.
 *
 * Seasonal decision: visible year-round to match task 56's Christmas tree (which also stays all year).
 */
export const PRESENTS_SEASONAL_ONLY = false

export interface TreePresentSpec {
  slot: 'box-coral' | 'box-sage' | 'box-indigo' | 'box-plum'
  x: number
  z: number
  w: number
  h: number
  d: number
  yawDeg: number
  paper: string
  lid: string
  ribbon: string
  inside: string
}

export const TREE_PRESENTS: readonly TreePresentSpec[] = [
  {
    slot: 'box-coral',
    x: 5.76,
    z: -4.65,
    w: 0.24,
    h: 0.17,
    d: 0.21,
    yawDeg: 18,
    paper: '#d4615e',
    lid: '#df726e',
    ribbon: '#f5ebd3',
    inside: '#faf1df',
  },
  {
    slot: 'box-sage',
    x: 6.14,
    z: -4.69,
    w: 0.20,
    h: 0.14,
    d: 0.20,
    yawDeg: -14,
    paper: '#4e7f63',
    lid: '#5d8e71',
    ribbon: '#e9c46a',
    inside: '#faf1df',
  },
  {
    slot: 'box-indigo',
    x: 6.50,
    z: -4.56,
    w: 0.22,
    h: 0.16,
    d: 0.18,
    yawDeg: 26,
    paper: '#425285',
    lid: '#526398',
    ribbon: '#ebe6dc',
    inside: '#faf1df',
  },
  {
    slot: 'box-plum',
    x: 6.68,
    z: -4.28,
    w: 0.18,
    h: 0.19,
    d: 0.18,
    yawDeg: -22,
    paper: '#7a3f68',
    lid: '#8c4e79',
    ribbon: '#f2cd74',
    inside: '#faf1df',
  },
]

/** Whether presents should show on a given local date (always true while the tree stays year-round). */
export function presentsVisible(now = Date.now()): boolean {
  if (!PRESENTS_SEASONAL_ONLY) return true
  const dt = new Date(now)
  const month = dt.getMonth()
  const day = dt.getDate()
  return month === 11 || (month === 0 && day <= 7)
}
