import { createHash } from 'node:crypto'
import type { HevyWorkout } from '../src/shared/hevyData.ts'
import { adminFirestore } from './firebaseAdmin.ts'

const COLLECTION = 'sites/main/hevyArchive'
const DEFAULT_LIMIT = 12
const MAX_LIMIT = 50
const MAX_IMPORT = 50

function normalizedName(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US')
}

/** Stable dedupe identity shared by the live Hevy response and CSV archive. */
export function workoutIdentity(workout: HevyWorkout): string {
  const minute = Math.floor(Number(workout.startTime) / 60)
  return `${normalizedName(workout.name)}|${minute}`
}

function documentId(identity: string): string {
  return createHash('sha256').update(identity).digest('hex')
}

function safeWorkout(workout: HevyWorkout): HevyWorkout {
  if (!workout || typeof workout.name !== 'string' || !workout.name.trim()
    || !Number.isFinite(workout.startTime) || workout.startTime <= 0
    || !Array.isArray(workout.exercises) || !Array.isArray(workout.photos) || !Array.isArray(workout.prs)) {
    throw new Error('Invalid archived workout')
  }
  return {
    name: workout.name.slice(0, 200),
    shortId: typeof workout.shortId === 'string' ? workout.shortId.slice(0, 100) : '',
    url: typeof workout.url === 'string' && /^https:\/\/hevy\.com\//i.test(workout.url) ? workout.url : '',
    nthWorkout: Number.isFinite(workout.nthWorkout) ? workout.nthWorkout : 0,
    startTime: Math.floor(workout.startTime),
    durationMin: Number.isFinite(workout.durationMin) ? workout.durationMin : 0,
    volumeLbs: Number.isFinite(workout.volumeLbs) ? workout.volumeLbs : 0,
    exercises: workout.exercises.slice(0, 100).map(exercise => ({
      title: String(exercise.title).slice(0, 200),
      sets: Number.isFinite(exercise.sets) ? exercise.sets : 0,
      bestSet: String(exercise.bestSet).slice(0, 120),
    })),
    description: typeof workout.description === 'string' ? workout.description.slice(0, 4000) : '',
    photos: workout.photos.slice(0, 12).filter(url => typeof url === 'string' && /^https:\/\//i.test(url)),
    prs: workout.prs.slice(0, 30).map(pr => ({
      exercise: String(pr.exercise).slice(0, 200), result: String(pr.result).slice(0, 120),
      kind: String(pr.kind).slice(0, 80), workoutUrl: String(pr.workoutUrl).slice(0, 500),
    })),
  }
}

export async function readArchivedWorkouts(limit = DEFAULT_LIMIT): Promise<HevyWorkout[]> {
  const boundedLimit = Math.max(1, Math.min(MAX_LIMIT, Math.floor(limit) || DEFAULT_LIMIT))
  const snapshot = await (await adminFirestore()).collection(COLLECTION)
    .orderBy('startTime', 'desc').limit(boundedLimit).get()
  return snapshot.docs.map(doc => safeWorkout(doc.data() as HevyWorkout))
}

/** Save live public profile data, preserving its direct Hevy URL and photos on collisions. */
export async function savePublicWorkout(workout: HevyWorkout): Promise<void> {
  const clean = safeWorkout(workout)
  if (!clean.shortId || !clean.url) throw new Error('Missing public workout link')
  const identity = workoutIdentity(clean)
  const db = await adminFirestore()
  const ref = db.collection(COLLECTION).doc(documentId(identity))
  await db.runTransaction(async transaction => {
    const previous = (await transaction.get(ref)).data()
    if (previous?.source === 'public' && JSON.stringify(safeWorkout(previous as HevyWorkout)) === JSON.stringify(clean)) return
    transaction.set(ref, { ...clean, source: 'public', updatedAt: new Date() })
  })
}

/** Import bounded CSV batches idempotently; existing public records win over CSV rows. */
export async function importArchivedWorkouts(workouts: HevyWorkout[]): Promise<number> {
  const unique = new Map(workouts.slice(0, MAX_IMPORT).map((row) => {
    const workout = safeWorkout(row)
    return [documentId(workoutIdentity(workout)), workout] as const
  }))
  if (!unique.size) return 0
  const db = await adminFirestore()
  const refs = [...unique.keys()].map((id) => db.collection(COLLECTION).doc(id))
  return db.runTransaction(async transaction => {
    const missing = (await transaction.getAll(...refs)).filter((doc) => !doc.exists)
    for (const doc of missing) {
      transaction.set(doc.ref, { ...unique.get(doc.id), source: 'csv', updatedAt: new Date() })
    }
    return missing.length
  })
}
