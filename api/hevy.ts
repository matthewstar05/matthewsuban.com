import { archiveConfigured } from '../server/firebaseAdmin.ts'
import { readArchivedWorkouts, readSelfReportedPrs, savePublicWorkout, workoutIdentity } from '../server/hevyArchive.ts'
import { FALLBACK_HEVY, fetchHevySummary, mergeExercises, type HevyWorkout } from '../src/shared/hevyData.ts'

const LIMIT = 12
const RESAVE_MS = 10 * 60_000
const SAVE_BUDGET_MS = 2500

/**
 * Visiting the lifting journal (or the 30-minute GitHub Actions ping) captures the latest public post, photos
 * included, so it survives in the archive after the next workout replaces it on the profile. The save is an
 * idempotent transaction; this per-instance memo just skips repeating it for an unchanged post.
 */
let lastCaptured = { key: '', at: 0 }
async function capture(workout: HevyWorkout): Promise<void> {
  const key = JSON.stringify([workout.shortId, workout.name, workout.description, workout.photos, workout.exercises.length])
  if (key === lastCaptured.key && Date.now() - lastCaptured.at < RESAVE_MS) return
  try {
    await Promise.race([savePublicWorkout(workout), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), SAVE_BUDGET_MS))])
    lastCaptured = { key, at: Date.now() }
  } catch {
    console.error('[api/hevy] could not capture the latest public workout')
  }
}

export async function GET(request: Request): Promise<Response> {
  const rawOffset = Number(new URL(request.url).searchParams.get('offset') ?? 0)
  if (!Number.isSafeInteger(rawOffset) || rawOffset < 0 || rawOffset > 100000) return Response.json({ error: 'Invalid offset' }, { status: 400 })
  const offset = rawOffset
  const [live, archive, prs] = await Promise.allSettled([
    offset === 0 ? fetchHevySummary() : Promise.reject(new Error('archive page')),
    archiveConfigured() ? readArchivedWorkouts(LIMIT + 1, offset) : Promise.resolve([]),
    offset === 0 && archiveConfigured() ? readSelfReportedPrs() : Promise.resolve({}),
  ])
  if (archive.status === 'rejected') console.error('[api/hevy] archive read failed')
  if (prs.status === 'rejected') console.error('[api/hevy] self-reported PRs read failed')
  if (live.status === 'fulfilled' && live.value.lastWorkout && archiveConfigured()) await capture(live.value.lastWorkout)
  if (offset > 0 && archive.status === 'rejected') return Response.json({ error: 'Archive is unavailable' }, { status: 503 })
  const saved = archive.status === 'fulfilled' ? archive.value : []
  if (offset === 0 && live.status === 'rejected' && !saved.length) {
    return Response.json({ error: 'Hevy is unavailable' }, { status: 502 })
  }
  const data = live.status === 'fulfilled' ? live.value : { ...FALLBACK_HEVY, source: 'archive' }
  const hasMore = saved.length > LIMIT
  const page = saved.slice(0, LIMIT)
  const current = live.status === 'fulfilled' ? live.value.workouts : []
  const bySession = new Map<string, HevyWorkout>()
  for (const workout of page) bySession.set(workoutIdentity(workout), workout)
  for (const workout of current) {
    const key = workoutIdentity(workout)
    const savedWorkout = bySession.get(key)
    bySession.set(key, savedWorkout ? { ...workout,
      exercises: mergeExercises(workout.exercises, savedWorkout.exercises),
      prs: savedWorkout.prs.length ? savedWorkout.prs : workout.prs, photos: workout.photos.length ? workout.photos : savedWorkout.photos,
    } : workout)
  }
  const workouts = [...bySession.values()].sort((a, b) => b.startTime - a.startTime)
  const source = saved.length && !current.length ? 'archive' : data.source
  return Response.json({
    ...data,
    source,
    workouts,
    archiveAvailable: archiveConfigured() && archive.status === 'fulfilled',
    nextOffset: hasMore ? offset + LIMIT : null,
    lastWorkout: workouts[0] ?? null,
    ...(prs.status === 'fulfilled' ? { selfReportedPrs: prs.value } : {}),
  }, {
    headers: { 'Cache-Control': source === 'archive' ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=120' },
  })
}
