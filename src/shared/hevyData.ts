/**
 * Shared Hevy public-profile model, normalizer and verified snapshot (task 26).
 * Used by Vercel function (/api/hevy), Vite dev/preview middleware, and the /cottage/ lifting card.
 */

export const HEVY_USERNAME = 'matthesu'
export const HEVY_PROFILE_URL = `https://hevy.com/user/${HEVY_USERNAME}`
export const HEVY_API_URL = `https://api.hevyapp.com/public_user_profile/${HEVY_USERNAME}`

export interface HevyRoutine {
  id: string
  shortId: string
  title: string
  url: string
}

export type HevySetKind = 'warmup' | 'normal' | 'dropset' | 'failure'

/** One logged set. Weight is in pounds (0 for bodyweight); RPE only when the lifter logged it. */
export interface HevySet {
  kind: HevySetKind
  lbs: number
  reps: number
  rpe?: number
  seconds?: number
  meters?: number
  /** Hevy flagged this set as a personal record. */
  pr?: boolean
}

export interface HevyExerciseSummary {
  title: string
  sets: number
  bestSet: string
  muscle?: string
  /** Every set in order, warmups included. Absent for older archive rows. */
  setDetails?: HevySet[]
}

export interface HevyPersonalRecord {
  exercise: string
  result: string
  kind: string
  workoutUrl: string
}

export interface HevyWorkout {
  name: string
  shortId: string
  url: string
  nthWorkout: number
  startTime: number
  durationMin: number
  volumeLbs: number
  exercises: HevyExerciseSummary[]
  description: string
  photos: string[]
  prs: HevyPersonalRecord[]
}

export type BigThreeLift = 'bench' | 'squat' | 'deadlift'

export interface SelfReportedPr {
  lbs: number
  reps: number
  updatedAt?: number
}

export const BODYWEIGHT_MIN_LB = 80
export const BODYWEIGHT_MAX_LB = 400

export type SelfReportedPrs = Partial<Record<BigThreeLift, SelfReportedPr>> & {
  bodyweight?: number
  bodyweightDate?: string
}

export const BIG_THREE_LIFTS: readonly { key: BigThreeLift; label: string; pattern: RegExp }[] = [
  { key: 'bench', label: 'Bench', pattern: /^bench press \(barbell\)$/i },
  { key: 'squat', label: 'Squat', pattern: /^squat \(barbell\)$/i },
  { key: 'deadlift', label: 'Deadlift', pattern: /^deadlift \(barbell\)$/i },
]

export interface HevySummary {
  source: 'live' | 'archive' | 'snapshot'
  username: string
  fullName: string
  bio: string
  profileUrl: string
  workoutCount: number
  routines: HevyRoutine[]
  lastWorkout: HevyWorkout | null
  workouts: HevyWorkout[]
  fetchedAt: string
  nextOffset?: number | null
  archiveAvailable?: boolean
  selfReportedPrs?: SelfReportedPrs
}

const KG_TO_LBS = 2.2046226218

function toLbs(kg: unknown): number {
  return typeof kg === 'number' && Number.isFinite(kg) && kg > 0 ? Math.round(kg * KG_TO_LBS) : 0
}

const MAX_SETS = 60

export function setKind(raw: unknown): HevySetKind {
  const t = typeof raw === 'string' ? raw.toLowerCase().replace(/[\s_-]/g, '') : ''
  return t === 'warmup' ? 'warmup' : t === 'dropset' ? 'dropset' : t === 'failure' ? 'failure' : 'normal'
}

const positive = (v: unknown, max: number) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 && n <= max ? n : 0
}

/** Pounds to one decimal: Hevy stores kilograms, so 61.235 kg reads back as the 135 lb that was logged. */
export function kgToLbs(kg: unknown): number {
  return Math.round(positive(kg, 2000) * KG_TO_LBS * 10) / 10
}

/** Bounded, well-typed copy of untrusted set rows (archive, uploads). */
export function cleanSets(raw: unknown): HevySet[] | undefined {
  if (!Array.isArray(raw) || !raw.length) return undefined
  const sets = raw.slice(0, MAX_SETS).filter(s => s && typeof s === 'object').map((s: any): HevySet => {
    const rpe = positive(s.rpe, 10), seconds = positive(s.seconds, 86400), meters = positive(s.meters, 1e6)
    return {
      kind: setKind(s.kind), lbs: Math.round(positive(s.lbs, 5000) * 10) / 10, reps: Math.round(positive(s.reps, 10000)),
      ...(rpe ? { rpe: Math.round(rpe * 2) / 2 } : {}), ...(seconds ? { seconds: Math.round(seconds) } : {}),
      ...(meters ? { meters: Math.round(meters) } : {}), ...(s.pr === true ? { pr: true } : {}),
    }
  })
  return sets.length ? sets : undefined
}

/** Valid calendar date string in YYYY-MM-DD format (rejects impossible dates like 2026-02-31). */
export function cleanIsoDate(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim())
  if (!m) return undefined
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  const check = new Date(Date.UTC(y, mo - 1, d))
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return undefined
  return `${m[1]}-${m[2]}-${m[3]}`
}

/** Local today as YYYY-MM-DD. */
export function todayIsoDate(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Formats a YYYY-MM-DD string using the visitor's locale without timezone drift. */
export function formatBodyweightDate(iso?: string): string {
  const clean = cleanIsoDate(iso)
  if (!clean) return ''
  const [y, mo, d] = clean.split('-').map(Number)
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(y, mo - 1, d))
}

/** Formats a lift weight divided by bodyweight to two decimals, e.g. "1.65× bw". */
export function formatBodyweightMultiple(lbs: number, bodyweight: number): string {
  return `${(lbs / bodyweight).toFixed(2)}× bw`
}

/** Bounded, well-typed copy of self-reported Bench/Squat/Deadlift PRs and optional bodyweight. */
export function cleanSelfReportedPrs(raw: unknown): SelfReportedPrs {
  if (!raw || typeof raw !== 'object') return {}
  const out: SelfReportedPrs = {}
  const src = raw as Record<string, unknown>
  for (const { key } of BIG_THREE_LIFTS) {
    const entry = src[key]
    if (!entry || typeof entry !== 'object') continue
    const e = entry as Record<string, unknown>
    const lbs = Math.round(positive(e.lbs, 5000) * 10) / 10
    const reps = Math.round(positive(e.reps, 10000))
    if (lbs > 0 && reps >= 1) {
      const updatedAt = Number.isFinite(Number(e.updatedAt)) && Number(e.updatedAt) > 0
        ? Math.floor(Number(e.updatedAt)) : undefined
      out[key] = updatedAt ? { lbs, reps, updatedAt } : { lbs, reps }
    }
  }
  const bwRaw = Number(src.bodyweight)
  if (Number.isFinite(bwRaw) && bwRaw >= BODYWEIGHT_MIN_LB && bwRaw <= BODYWEIGHT_MAX_LB) {
    out.bodyweight = Math.round(bwRaw * 10) / 10
    const bwDate = cleanIsoDate(src.bodyweightDate)
    if (bwDate) out.bodyweightDate = bwDate
  }
  return out
}

export function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10)
}

/** "155 lb × 4", "12 reps", "1:30" — always with the rep count when there is one. */
export function formatSet(s: Pick<HevySet, 'lbs' | 'reps' | 'seconds' | 'meters'>): string {
  if (s.lbs && s.reps) return `${formatNumber(s.lbs)} lb × ${s.reps}`
  if (s.lbs) return `${formatNumber(s.lbs)} lb`
  if (s.reps) return `${s.reps} reps`
  if (s.seconds) return `${Math.floor(s.seconds / 60)}:${String(s.seconds % 60).padStart(2, '0')}`
  if (s.meters) return `${s.meters} m`
  return 'completed'
}

/** Heaviest working set (most reps breaking a tie), warmups excluded unless that is all there is. */
export function topSet(sets: HevySet[]): HevySet | undefined {
  const working = sets.filter(s => s.kind !== 'warmup')
  let best: HevySet | undefined
  for (const s of working.length ? working : sets) {
    if (!best || s.lbs > best.lbs || (s.lbs === best.lbs && (s.reps > best.reps || (s.reps === best.reps && (s.seconds ?? 0) > (best.seconds ?? 0))))) best = s
  }
  return best
}

/** Working-set count and best-set label derived from full set rows. */
export function summarizeSets(sets: HevySet[]): Pick<HevyExerciseSummary, 'sets' | 'bestSet'> {
  const working = sets.filter(s => s.kind !== 'warmup')
  const best = topSet(sets)
  return { sets: working.length || sets.length, bestSet: best ? formatSet(best) : 'completed' }
}

/**
 * Combine two copies of one session's exercises. `primary` keeps its order and values; muscle labels and
 * full set rows it lacks are filled from the matching (same title, same occurrence) exercise in `extra`.
 */
export function mergeExercises(primary: HevyExerciseSummary[], extra: HevyExerciseSummary[]): HevyExerciseSummary[] {
  const pool = new Map<string, HevyExerciseSummary[]>()
  for (const e of extra) { const k = e.title.trim().toLowerCase(); pool.set(k, [...(pool.get(k) ?? []), e]) }
  return primary.map(e => {
    const m = pool.get(e.title.trim().toLowerCase())?.shift()
    if (!m) return e
    return {
      ...e,
      ...(!e.muscle && m.muscle ? { muscle: m.muscle } : {}),
      ...(!e.setDetails?.length && m.setDetails?.length ? { setDetails: m.setDetails, sets: m.sets, bestSet: m.bestSet } : {}),
    }
  })
}

/** True when a copy carries labels or set rows worth preferring over a plain summary. */
export const richExercises = (list: HevyExerciseSummary[]) => list.some(e => e.muscle || e.setDetails?.length)

const PR_NAMES: Record<string, string> = {
  best_weight: 'heaviest weight', best_reps: 'most reps', best_volume: 'best set volume', best_1rm: 'best est. 1RM',
  best_duration: 'longest duration', best_distance: 'longest distance', best_set_volume: 'best set volume',
}
function prKinds(s: any): string[] {
  const entries = [s?.prs, s?.personalRecords, s?.personal_records].flatMap(v => Array.isArray(v) ? v : [])
  const kinds = entries.map(p => typeof p === 'string' ? p : String(p?.type ?? p?.record_type ?? p?.kind ?? ''))
    .map(k => PR_NAMES[k.toLowerCase()] ?? k.replace(/_/g, ' ').trim().toLowerCase())
  return entries.length ? [...new Set(kinds.map(k => k || 'personal record'))] : []
}

export function normalizeHevyProfile(raw: Record<string, any>): HevySummary {
  const username = typeof raw.username === 'string' ? raw.username : HEVY_USERNAME
  const routines: HevyRoutine[] = Array.isArray(raw.routines)
    ? raw.routines
        .filter((r) => r && typeof r.title === 'string' && typeof r.short_id === 'string')
        .map((r) => ({
          id: String(r.id ?? r.short_id),
          shortId: r.short_id,
          title: r.title,
          url: `https://hevy.com/routine/${r.short_id}`,
        }))
    : []

  const lw = raw.last_workout
  let lastWorkout: HevySummary['lastWorkout'] = null
  if (lw?.is_private === false && lw.username === HEVY_USERNAME
      && typeof lw.short_id === 'string' && /^[a-zA-Z0-9_-]+$/.test(lw.short_id)) {
    const startTime = Number(lw.start_time ?? 0)
    const endTime = Number(lw.end_time ?? 0)
    const durationMin = startTime && endTime > startTime ? Math.max(1, Math.round((endTime - startTime) / 60)) : 0
    const url = `https://hevy.com/workout/${lw.short_id}`
    const prs: HevyPersonalRecord[] = []
    const exercises: HevyExerciseSummary[] = Array.isArray(lw.exercises)
      ? lw.exercises.map((ex: any) => {
          const title = String(ex?.title ?? 'Exercise')
          const rawSets: any[] = Array.isArray(ex?.sets) ? ex.sets : []
          const setDetails: HevySet[] = rawSets.slice(0, MAX_SETS).map((s) => {
            const rpe = positive(s?.rpe, 10), seconds = positive(s?.duration_seconds, 86400), meters = positive(s?.distance_meters, 1e6)
            const kinds = prKinds(s)
            const set: HevySet = {
              kind: setKind(s?.indicator ?? s?.type), lbs: kgToLbs(s?.weight_kg), reps: Math.round(positive(s?.reps, 10000)),
              ...(rpe ? { rpe } : {}), ...(seconds ? { seconds: Math.round(seconds) } : {}), ...(meters ? { meters: Math.round(meters) } : {}),
              ...(kinds.length ? { pr: true } : {}),
            }
            if (kinds.length) prs.push({ exercise: title, result: formatSet(set), kind: kinds.join(', '), workoutUrl: url })
            return set
          })
          const muscleRaw = typeof ex?.muscle_group === 'string' ? ex.muscle_group.trim() : ''
          const muscle = muscleRaw ? muscleRaw.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) : ''
          return {
            title,
            ...summarizeSets(setDetails),
            ...(muscle ? { muscle } : {}),
            ...(setDetails.length ? { setDetails } : {}),
          }
        })
      : []

    lastWorkout = {
      name: String(lw.name ?? 'Latest session'),
      shortId: String(lw.short_id ?? ''),
      url,
      nthWorkout: Number(lw.nth_workout ?? raw.workout_count ?? 0),
      startTime,
      durationMin,
      volumeLbs: toLbs(lw.estimated_volume_kg),
      exercises,
      description: typeof lw.description === 'string' ? lw.description : '',
      photos: Array.isArray(lw.media)
        ? lw.media
            .filter((item: any) => item?.type === 'image' && typeof item.url === 'string' && /^https:\/\//i.test(item.url))
            .map((item: any) => item.url)
        : [],
      // Only sets Hevy itself flagged as records; best sets are never promoted to PRs.
      prs,
    }
  }

  return {
    source: 'live',
    username,
    fullName: String(raw.full_name ?? 'Matthew Suban'),
    bio: String(raw.description ?? ''),
    profileUrl: `https://hevy.com/user/${username}`,
    workoutCount: Number(raw.workout_count ?? 0),
    routines,
    lastWorkout,
    workouts: lastWorkout ? [lastWorkout] : [],
    fetchedAt: new Date().toISOString(),
  }
}

/** Verified public snapshot from api.hevyapp.com/public_user_profile/matthesu when offline or blocked. */
const FALLBACK_WORKOUT: HevyWorkout = {
  name: 'boob day',
  shortId: 'pRo4TB5EZ0U',
  url: 'https://hevy.com/workout/pRo4TB5EZ0U',
  nthWorkout: 29,
  startTime: 1796587616,
  durationMin: 34,
  volumeLbs: 6900,
  description: '518008!',
  photos: [],
  prs: [],
  exercises: [
    { title: 'Bench Press (Barbell)', sets: 3, bestSet: '155 lb × 4', muscle: 'Chest', setDetails: [
      { kind: 'warmup', lbs: 45, reps: 10, rpe: 6 }, { kind: 'warmup', lbs: 95, reps: 8, rpe: 6 },
      { kind: 'normal', lbs: 135, reps: 8, rpe: 9 }, { kind: 'normal', lbs: 155, reps: 4, rpe: 9.5 }, { kind: 'normal', lbs: 135, reps: 8, rpe: 9 }] },
    { title: 'Low Cable Fly Crossovers', sets: 3, bestSet: '45 lb × 5', muscle: 'Chest', setDetails: [
      { kind: 'warmup', lbs: 25, reps: 12, rpe: 6 }, { kind: 'normal', lbs: 35, reps: 10, rpe: 9.5 },
      { kind: 'normal', lbs: 45, reps: 5, rpe: 10 }, { kind: 'normal', lbs: 25, reps: 5, rpe: 8 }] },
    { title: 'Shoulder Press (Dumbbell)', sets: 2, bestSet: '70 lb × 9', muscle: 'Shoulders', setDetails: [
      { kind: 'normal', lbs: 70, reps: 8, rpe: 9 }, { kind: 'normal', lbs: 70, reps: 9, rpe: 9 }] },
    { title: 'Lateral Raise (Dumbbell)', sets: 2, bestSet: '40 lb × 10', muscle: 'Shoulders', setDetails: [
      { kind: 'normal', lbs: 40, reps: 8, rpe: 8 }, { kind: 'normal', lbs: 40, reps: 10, rpe: 8.5 }] },
  ],
}

export const FALLBACK_HEVY: HevySummary = {
  source: 'snapshot',
  username: 'matthesu',
  fullName: 'matthew suban',
  bio: 'mini pekka',
  profileUrl: HEVY_PROFILE_URL,
  workoutCount: 29,
  routines: [
    { id: 'e876eee1-9854-4043-a599-4c9c9e3a3c7f', shortId: 'beVxcScI05S', title: 'DEADLIFT DAY', url: 'https://hevy.com/routine/beVxcScI05S' },
    { id: '777d0964-e0ca-429d-93ff-3f7f6f1d4ee1', shortId: 'f3Jzg56hcGV', title: 'flat bench push day', url: 'https://hevy.com/routine/f3Jzg56hcGV' },
    { id: '35873840-bd22-449d-ba83-e814f26cce1b', shortId: '7SXtkOc2DNn', title: 'technically optimal push day', url: 'https://hevy.com/routine/7SXtkOc2DNn' },
    { id: '8268ec99-ed4a-4e9f-979c-c4ee86c2ecc3', shortId: '6XRbQC0cqFd', title: 'pull (hypertrophy)', url: 'https://hevy.com/routine/6XRbQC0cqFd' },
  ],
  lastWorkout: FALLBACK_WORKOUT,
  workouts: [FALLBACK_WORKOUT],
  fetchedAt: '2026-12-06T00:00:00.000Z',
}

export async function fetchHevySummary(fetchFn: typeof fetch = fetch): Promise<HevySummary> {
  const res = await fetchFn(HEVY_API_URL, {
    headers: {
      'x-api-key': 'shelobs_hevy_web',
      'hevy-platform': 'web',
    },
    signal: AbortSignal.timeout(7000),
  })
  if (!res.ok) throw new Error(`Hevy HTTP ${res.status}`)
  const raw = (await res.json()) as Record<string, any>
  if (raw?.username !== HEVY_USERNAME) throw new Error('Unexpected Hevy profile')
  return normalizeHevyProfile(raw)
}
