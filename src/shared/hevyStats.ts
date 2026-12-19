/**
 * Muscle-group rollups and 30-day vs all-time normalization for the lifting log's Statistics hexagon (task 94).
 *
 * Uses working sets (`exercise.sets`), not volume (lb × reps): bodyweight movements like abdominals, pull-ups,
 * and dips record 0 lb volume and would vanish from a volume-based radar, whereas working sets reflect how much
 * training focus each muscle group actually received.
 */
import type { HevyWorkout } from './hevyData'

export const MUSCLE_DAYS = 30
export const DAY_SECONDS = 86400

/**
 * Six hexagon axes in clockwise order starting at 12 o'clock.
 * Upper-body pushing/pulling groups form the top crown (Chest, Shoulders, Back) while Arms sit right,
 * Core sits left, and Legs sit at the bottom.
 */
export const STATS_AXES = [
  { key: 'chest', label: 'Chest' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'arms', label: 'Arms' },
  { key: 'legs', label: 'Legs' },
  { key: 'core', label: 'Core' },
  { key: 'back', label: 'Back' },
] as const

export type StatsAxisKey = (typeof STATS_AXES)[number]['key']

/**
 * Mapping from normalized Hevy muscle group labels (lowercase, underscores/hyphens turned into spaces)
 * to the six Statistics axes:
 * - chest: chest, pectorals, pecs
 * - back: lats, latissimus dorsi, upper back, lower back, traps, trapezius, back
 * - shoulders: shoulders, delts, deltoids
 * - arms: biceps, triceps, forearms
 * - legs: quadriceps, quads, hamstrings, glutes, calves, adductors, abductors
 * - core: abdominals, abs, obliques, core
 *
 * Excluded (return null, never included in the 100% denominator):
 * - cardio, full body, other, neck (and any unrecognized label)
 */
export const MUSCLE_AXIS_MAP: Readonly<Record<string, StatsAxisKey>> = {
  chest: 'chest',
  pectorals: 'chest',
  pecs: 'chest',

  lats: 'back',
  'latissimus dorsi': 'back',
  'upper back': 'back',
  'lower back': 'back',
  traps: 'back',
  trapezius: 'back',
  back: 'back',

  shoulders: 'shoulders',
  delts: 'shoulders',
  deltoids: 'shoulders',

  biceps: 'arms',
  triceps: 'arms',
  forearms: 'arms',

  quadriceps: 'legs',
  quads: 'legs',
  hamstrings: 'legs',
  glutes: 'legs',
  calves: 'legs',
  adductors: 'legs',
  abductors: 'legs',

  abdominals: 'core',
  abs: 'core',
  obliques: 'core',
  core: 'core',
}

export const EXCLUDED_MUSCLES: ReadonlySet<string> = new Set([
  'cardio',
  'full body',
  'other',
  'neck',
])

export function normalizeMuscleName(raw: string): string {
  return raw.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
}

export function classifyMuscle(raw?: string): StatsAxisKey | null {
  if (!raw) return null
  const key = normalizeMuscleName(raw)
  if (!key || EXCLUDED_MUSCLES.has(key)) return null
  return MUSCLE_AXIS_MAP[key] ?? null
}

export interface AxisStat {
  key: StatsAxisKey
  label: string
  recentSets: number
  /** Share of counted working sets in the last 30 days (0..1; sums to 1 when recentCountedSets > 0). */
  recentShare: number
  allTimeSets: number
  /** Share of counted working sets across loaded all-time workouts (0..1; sums to 1 when allTimeCountedSets > 0). */
  allTimeShare: number
  /** Percentage-point shift: (recentShare - allTimeShare) * 100. */
  deltaPts: number
}

export interface ExcludedMuscleStat {
  name: string
  recentSets: number
  allTimeSets: number
}

export interface GranularMuscleStat {
  name: string
  axis: StatsAxisKey
  axisLabel: string
  sets: number
  /** Share of counted working sets in the last 30 days (0..1). */
  share: number
}

export interface MuscleStats {
  days: number
  axes: AxisStat[]
  maxShare: number
  /** Outer ring scale: maxShare × 1.1, capped at 1.0 (100%). */
  scaleMax: number
  recentWorkouts: number
  allTimeWorkouts: number
  recentCountedSets: number
  recentExcludedSets: number
  recentUnlabeledSets: number
  recentTotalSets: number
  allTimeCountedSets: number
  allTimeExcludedSets: number
  allTimeUnlabeledSets: number
  allTimeTotalSets: number
  allTimeComplete: boolean
  allTimeSinceSec: number | null
  excludedMuscles: ExcludedMuscleStat[]
  recentBreakdown: GranularMuscleStat[]
  summary: string
}

const AXIS_LABELS: Readonly<Record<StatsAxisKey, string>> = Object.fromEntries(
  STATS_AXES.map((a) => [a.key, a.label]),
) as Record<StatsAxisKey, string>

export function formatSignedPts(pts: number, digits = 0): string {
  const factor = 10 ** digits
  const rounded = Math.round(pts * factor) / factor
  const abs = Math.abs(rounded)
  const num = digits > 0 ? abs.toFixed(digits) : String(abs)
  if (abs === 0) return digits > 0 ? `0.${'0'.repeat(digits)} pts` : '0 pts'
  const sign = rounded > 0 ? '+' : '\u2212'
  const unit = abs === 1 ? 'pt' : 'pts'
  return `${sign}${num} ${unit}`
}

export function formatPercent(share: number, digits = 1): string {
  return `${(share * 100).toFixed(digits)}%`
}

export function formatSinceDate(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return ''
  const date = new Date(seconds * 1000)
  if (!Number.isFinite(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function summarize(
  axes: AxisStat[],
  days: number,
  recentWorkouts: number,
  allTimeWorkouts: number,
  recentCountedSets: number,
  allTimeCountedSets: number,
): string {
  if (!recentWorkouts) return `No workouts logged in the last ${days} days.`
  if (!recentCountedSets || !allTimeCountedSets) return 'Not enough muscle-labeled working sets to compare yet.'
  if (recentWorkouts === allTimeWorkouts) {
    return `All ${allTimeWorkouts} loaded workout${allTimeWorkouts === 1 ? ' is' : 's are'} within the last ${days} days.`
  }
  const more = [...axes].filter((a) => Math.round(a.deltaPts) >= 1).sort((a, b) => b.deltaPts - a.deltaPts)
  const less = [...axes].filter((a) => Math.round(a.deltaPts) <= -1).sort((a, b) => a.deltaPts - b.deltaPts)
  if (!more.length && !less.length) return 'Right in line with your all-time split.'
  const parts: string[] = []
  if (more[0]) parts.push(`more ${more[0].label.toLowerCase()} than usual (${formatSignedPts(more[0].deltaPts)})`)
  if (less[0]) parts.push(`less ${less[0].label.toLowerCase()} (${formatSignedPts(less[0].deltaPts)})`)
  const sentence = parts.join(', ')
  return `${sentence[0].toUpperCase()}${sentence.slice(1)}.`
}

export function computeMuscleStats(
  workouts: HevyWorkout[],
  options: { nowSec?: number; days?: number; allTimeComplete: boolean },
): MuscleStats {
  const days = options.days ?? MUSCLE_DAYS
  const nowSec = options.nowSec ?? Date.now() / 1000
  const cutoff = nowSec - days * DAY_SECONDS

  const recentCounts: Record<StatsAxisKey, number> = { chest: 0, shoulders: 0, arms: 0, legs: 0, core: 0, back: 0 }
  const allTimeCounts: Record<StatsAxisKey, number> = { chest: 0, shoulders: 0, arms: 0, legs: 0, core: 0, back: 0 }
  const excluded = new Map<string, ExcludedMuscleStat>()
  const granular = new Map<string, { name: string; axis: StatsAxisKey; sets: number }>()

  let recentWorkouts = 0
  let recentCountedSets = 0
  let recentExcludedSets = 0
  let recentUnlabeledSets = 0
  let recentTotalSets = 0

  let allTimeCountedSets = 0
  let allTimeExcludedSets = 0
  let allTimeUnlabeledSets = 0
  let allTimeTotalSets = 0
  let allTimeSinceSec = Infinity

  for (const w of workouts) {
    const isRecent = w.startTime >= cutoff
    if (isRecent) recentWorkouts++
    if (Number.isFinite(w.startTime) && w.startTime > 0 && w.startTime < allTimeSinceSec) {
      allTimeSinceSec = w.startTime
    }
    for (const e of w.exercises) {
      const sets = Number.isFinite(e.sets) && e.sets > 0 ? e.sets : 0
      if (!sets) continue
      allTimeTotalSets += sets
      if (isRecent) recentTotalSets += sets

      const label = e.muscle?.trim() ?? ''
      if (!label) {
        allTimeUnlabeledSets += sets
        if (isRecent) recentUnlabeledSets += sets
        continue
      }

      const axis = classifyMuscle(label)
      if (!axis) {
        allTimeExcludedSets += sets
        if (isRecent) recentExcludedSets += sets
        const key = normalizeMuscleName(label)
        const prev = excluded.get(key)
        if (prev) {
          prev.allTimeSets += sets
          if (isRecent) prev.recentSets += sets
        } else {
          excluded.set(key, { name: label, recentSets: isRecent ? sets : 0, allTimeSets: sets })
        }
        continue
      }

      allTimeCounts[axis] += sets
      allTimeCountedSets += sets
      if (isRecent) {
        recentCounts[axis] += sets
        recentCountedSets += sets
        const key = normalizeMuscleName(label)
        const prev = granular.get(key)
        if (prev) prev.sets += sets
        else granular.set(key, { name: label, axis, sets })
      }
    }
  }

  const axes: AxisStat[] = STATS_AXES.map(({ key, label }) => {
    const recentSets = recentCounts[key]
    const allTimeSets = allTimeCounts[key]
    const recentShare = recentCountedSets > 0 ? recentSets / recentCountedSets : 0
    const allTimeShare = allTimeCountedSets > 0 ? allTimeSets / allTimeCountedSets : 0
    return {
      key,
      label,
      recentSets,
      recentShare,
      allTimeSets,
      allTimeShare,
      deltaPts: (recentShare - allTimeShare) * 100,
    }
  })

  const maxShare = axes.reduce((max, a) => Math.max(max, a.recentShare, a.allTimeShare), 0)
  // Scale to max share × 1.1 so peaks have breathing room, capped at 100% so rings never exceed 100%.
  const scaleMax = maxShare > 0 ? Math.min(1, maxShare * 1.1) : 1

  const excludedMuscles = [...excluded.values()].sort((a, b) => b.allTimeSets - a.allTimeSets || a.name.localeCompare(b.name))
  const recentBreakdown: GranularMuscleStat[] = [...granular.values()]
    .sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name))
    .map((item) => ({
      name: item.name,
      axis: item.axis,
      axisLabel: AXIS_LABELS[item.axis],
      sets: item.sets,
      share: recentCountedSets > 0 ? item.sets / recentCountedSets : 0,
    }))

  return {
    days,
    axes,
    maxShare,
    scaleMax,
    recentWorkouts,
    allTimeWorkouts: workouts.length,
    recentCountedSets,
    recentExcludedSets,
    recentUnlabeledSets,
    recentTotalSets,
    allTimeCountedSets,
    allTimeExcludedSets,
    allTimeUnlabeledSets,
    allTimeTotalSets,
    allTimeComplete: options.allTimeComplete,
    allTimeSinceSec: Number.isFinite(allTimeSinceSec) ? allTimeSinceSec : null,
    excludedMuscles,
    recentBreakdown,
    summary: summarize(axes, days, recentWorkouts, workouts.length, recentCountedSets, allTimeCountedSets),
  }
}
