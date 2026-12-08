import { archiveConfigured } from '../server/firebaseAdmin.ts'
import { readArchivedWorkouts, workoutIdentity } from '../server/hevyArchive.ts'
import { FALLBACK_HEVY, fetchHevySummary, type HevyWorkout } from '../src/shared/hevyData.ts'

const LIMIT = 12

export async function GET(): Promise<Response> {
  const [live, archive] = await Promise.allSettled([
    fetchHevySummary(),
    archiveConfigured() ? readArchivedWorkouts(LIMIT) : Promise.resolve([]),
  ])
  if (archive.status === 'rejected') console.error('[api/hevy] archive read failed')
  const saved = archive.status === 'fulfilled' ? archive.value : []
  if (live.status === 'rejected' && !saved.length) {
    return Response.json({ error: 'Hevy is unavailable' }, { status: 502 })
  }
  const data = live.status === 'fulfilled' ? live.value : { ...FALLBACK_HEVY, source: 'archive' }
  const current = live.status === 'fulfilled' ? live.value.workouts : []
  const bySession = new Map<string, HevyWorkout>()
  for (const workout of [...saved, ...current]) bySession.set(workoutIdentity(workout), workout)
  const workouts = [...bySession.values()].sort((a, b) => b.startTime - a.startTime).slice(0, LIMIT)
  const source = saved.length && !current.length ? 'archive' : data.source
  return Response.json({ ...data, source, workouts, lastWorkout: workouts[0] ?? null }, {
    headers: { 'Cache-Control': source === 'archive' ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=120' },
  })
}
