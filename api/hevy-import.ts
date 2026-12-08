import { archiveConfigured, verifyWorkoutAdmin } from '../server/firebaseAdmin.ts'
import { importArchivedWorkouts } from '../server/hevyArchive.ts'
import { BodyTooLarge, readBody } from '../server/requestBody.ts'
import { cleanSets, type HevyWorkout } from '../src/shared/hevyData.ts'

const MAX_WORKOUTS = 50
const MAX_BODY = 1_500_000
const text = (value: unknown, limit: number) => typeof value === 'string' && value.length <= limit
const integer = (value: unknown, min: number, max: number) => Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max

function toWorkout(value: unknown): HevyWorkout | null {
  if (typeof value !== 'object' || value === null) return null
  const w = value as HevyWorkout
  if (!text(w.name, 160) || !w.name.trim() || !text(w.description, 4000)
      || !integer(w.startTime, 1262304000, Math.floor(Date.now() / 1000) + 86400)
      || !integer(w.durationMin, 0, 1440) || !integer(w.volumeLbs, 0, 1_000_000)) return null
  if (!Array.isArray(w.exercises) || w.exercises.length > 100 || w.exercises.some((e) =>
    !e || !text(e.title, 160) || !e.title.trim() || !text(e.bestSet, 64) || !integer(e.sets, 0, 1000),
  )) return null
  return {
    name: w.name.trim(), description: w.description.trim(), startTime: w.startTime,
    durationMin: w.durationMin, volumeLbs: w.volumeLbs,
    exercises: w.exercises.map(({ title, sets, bestSet, muscle, setDetails }) => {
      const details = cleanSets(setDetails)
      return { title: title.trim(), sets, bestSet, ...(typeof muscle === 'string' && muscle.length <= 80 && muscle.trim() ? { muscle: muscle.trim() } : {}), ...(details ? { setDetails: details } : {}) }
    }),
    shortId: typeof w.shortId === 'string' && /^[a-zA-Z0-9_-]{0,100}$/.test(w.shortId) ? w.shortId : '',
    url: typeof w.url === 'string' && /^https:\/\/hevy\.com\/workout\/[a-zA-Z0-9_-]+$/.test(w.url) ? w.url : '',
    nthWorkout: integer(w.nthWorkout, 0, 1000000) ? w.nthWorkout : 0,
    photos: Array.isArray(w.photos) ? w.photos.filter((url) => typeof url === 'string' && /^https:\/\//i.test(url)).slice(0, 12) : [],
    prs: Array.isArray(w.prs) ? w.prs.filter((p) => p && text(p.exercise, 160) && text(p.result, 120) && text(p.kind, 80) && text(p.workoutUrl, 500) && (!p.workoutUrl || /^https:\/\/hevy\.com\/workout\/[a-zA-Z0-9_-]+$/.test(p.workoutUrl))).slice(0, 30) : [],
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!archiveConfigured()) return Response.json({ error: 'Archive is not configured' }, { status: 503 })
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token || !await verifyWorkoutAdmin(token)) {
    return Response.json({ error: 'Admin sign-in required' }, { status: 401 })
  }
  let workouts: (HevyWorkout | null)[]
  try {
    const payload = JSON.parse((await readBody(request, MAX_BODY)).toString('utf8'))
    if (!Array.isArray(payload.workouts) || !payload.workouts.length || payload.workouts.length > MAX_WORKOUTS) {
      return Response.json({ error: `Import 1 to ${MAX_WORKOUTS} workouts per request` }, { status: 400 })
    }
    workouts = payload.workouts.map(toWorkout)
    if (workouts.some((workout) => !workout)) {
      return Response.json({ error: 'The batch contains invalid workout details' }, { status: 400 })
    }
  } catch (error) {
    return Response.json({ error: 'Invalid workout upload' }, { status: error instanceof BodyTooLarge ? 413 : 400 })
  }
  try {
    const saved = await importArchivedWorkouts(workouts.filter((workout) => workout !== null))
    return Response.json({ saved })
  } catch {
    console.error('[api/hevy-import] workout archive write failed')
    return Response.json({ error: 'Could not save workouts' }, { status: 503 })
  }
}
