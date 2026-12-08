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

export interface HevyExerciseSummary {
  title: string
  sets: number
  bestSet: string
  muscle?: string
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
}

const KG_TO_LBS = 2.2046226218

function toLbs(kg: unknown): number {
  return typeof kg === 'number' && Number.isFinite(kg) && kg > 0 ? Math.round(kg * KG_TO_LBS) : 0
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
    const exercises: HevyExerciseSummary[] = Array.isArray(lw.exercises)
      ? lw.exercises.map((ex: any) => {
          const allSets: any[] = Array.isArray(ex?.sets) ? ex.sets : []
          const working = allSets.filter((s) => s?.indicator !== 'warmup')
          const pool = working.length ? working : allSets
          let best = pool[0]
          for (const s of pool) {
            const w = Number(s?.weight_kg ?? 0) || 0
            const bw = Number(best?.weight_kg ?? 0) || 0
            if (w > bw || (w === bw && (Number(s?.reps ?? 0) || 0) > (Number(best?.reps ?? 0) || 0))) best = s
          }
          const lbs = toLbs(best?.weight_kg)
          const reps = Number(best?.reps ?? 0)
          const bestSet = lbs && reps ? `${lbs} lb × ${reps}` : reps ? `${reps} reps` : 'completed'
          const muscleRaw = typeof ex?.muscle_group === 'string' ? ex.muscle_group.trim() : ''
          const muscle = muscleRaw ? muscleRaw.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) : ''
          return {
            title: String(ex?.title ?? 'Exercise'),
            sets: working.length || allSets.length,
            bestSet,
            ...(muscle ? { muscle } : {}),
          }
        })
      : []

    lastWorkout = {
      name: String(lw.name ?? 'Latest session'),
      shortId: String(lw.short_id ?? ''),
      url: lw.short_id ? `https://hevy.com/workout/${lw.short_id}` : HEVY_PROFILE_URL,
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
      // The public profile has no documented lifetime-record schema.
      prs: [],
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
    { title: 'Bench Press (Barbell)', sets: 3, bestSet: '155 lb × 4' },
    { title: 'Low Cable Fly Crossovers', sets: 3, bestSet: '45 lb × 5' },
    { title: 'Shoulder Press (Dumbbell)', sets: 2, bestSet: '70 lb × 9' },
    { title: 'Lateral Raise (Dumbbell)', sets: 3, bestSet: '40 lb × 10' },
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
