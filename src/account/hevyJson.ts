import type { HevyWorkout } from '../shared/hevyData'

/** Validate the owner-prepared public archive format before enabling publication. */
export function parseHevyJson(input: string): HevyWorkout[] {
  let payload: unknown
  try { payload = JSON.parse(input) } catch { throw new Error('The JSON file is not valid JSON.') }
  const rows = Array.isArray(payload) ? payload : (payload && typeof payload === 'object' ? (payload as { workouts?: unknown }).workouts : null)
  if (!Array.isArray(rows) || !rows.length) throw new Error('JSON must contain a non-empty workouts array.')
  const text = (v: unknown, max: number) => typeof v === 'string' && v.length <= max
  const integer = (v: unknown, min: number, max: number) => Number.isSafeInteger(v) && Number(v) >= min && Number(v) <= max
  const workoutUrl = (v: unknown) => typeof v === 'string' && (!v || /^https:\/\/hevy\.com\/workout\/[a-zA-Z0-9_-]+$/.test(v))
  return rows.map((item, i) => {
    const prefix = `Workout ${i + 1}`
    if (!item || typeof item !== 'object') throw new Error(`${prefix} must be an object.`)
    const w = item as Record<string, any>
    if (!text(w.name, 160) || !w.name.trim()) throw new Error(`${prefix} needs a name of at most 160 characters.`)
    if (!integer(w.startTime, 1262304000, Math.floor(Date.now() / 1000) + 86400)) throw new Error(`${prefix} needs a valid startTime in Unix seconds.`)
    if (!integer(w.durationMin, 0, 1440) || !integer(w.volumeLbs, 0, 1000000) || !text(w.description, 4000)) throw new Error(`${prefix} needs description, durationMin and volumeLbs within the documented limits.`)
    if (!Array.isArray(w.exercises) || w.exercises.length > 100 || w.exercises.some((e: any) => !e || !text(e.title, 160) || !e.title.trim() || !text(e.bestSet, 64) || !integer(e.sets, 0, 1000) || (e.muscle !== undefined && !text(e.muscle, 80)))) throw new Error(`${prefix} has an invalid exercise. Each needs title, sets and bestSet; muscle is optional.`)
    if (w.shortId !== undefined && (typeof w.shortId !== 'string' || !/^[a-zA-Z0-9_-]{0,100}$/.test(w.shortId))) throw new Error(`${prefix} has an invalid shortId.`)
    if (w.url !== undefined && !workoutUrl(w.url)) throw new Error(`${prefix} has an invalid Hevy workout URL.`)
    if (w.nthWorkout !== undefined && !integer(w.nthWorkout, 0, 1000000)) throw new Error(`${prefix} has an invalid workout number.`)
    if (w.photos !== undefined && (!Array.isArray(w.photos) || w.photos.length > 12 || w.photos.some((url: unknown) => typeof url !== 'string' || !/^https:\/\//i.test(url)))) throw new Error(`${prefix} photos must be an array of up to 12 HTTPS URLs.`)
    if (w.prs !== undefined && (!Array.isArray(w.prs) || w.prs.length > 30 || w.prs.some((p: any) => !p || !text(p.exercise, 160) || !text(p.result, 120) || !text(p.kind, 80) || !workoutUrl(p.workoutUrl)))) throw new Error(`${prefix} has an invalid PR. Include exercise, result, kind and a Hevy workoutUrl or empty string.`)
    return { ...w, shortId: w.shortId ?? '', url: w.url ?? '', nthWorkout: w.nthWorkout ?? 0, photos: w.photos ?? [], prs: w.prs ?? [] } as HevyWorkout
  })
}
