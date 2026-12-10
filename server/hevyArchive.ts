import { createHash } from 'node:crypto'
import { cleanSelfReportedPrs, cleanSets, mergeExercises, richExercises, type HevyWorkout, type SelfReportedPrs } from '../src/shared/hevyData.ts'
import { adminFirestore } from './firebaseAdmin.ts'

const COLLECTION = 'sites/main/hevyArchive'
const PRS_DOC = 'sites/main/config/hevyPrs'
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
    exercises: workout.exercises.slice(0, 100).map(exercise => {
      const setDetails = cleanSets(exercise.setDetails)
      return {
        title: String(exercise.title).slice(0, 200),
        sets: Number.isFinite(exercise.sets) ? exercise.sets : 0,
        bestSet: String(exercise.bestSet).slice(0, 120),
        ...(exercise.muscle ? { muscle: String(exercise.muscle).slice(0, 80) } : {}),
        ...(setDetails ? { setDetails } : {}),
      }
    }),
    description: typeof workout.description === 'string' ? workout.description.slice(0, 4000) : '',
    photos: workout.photos.slice(0, 12).filter(url => typeof url === 'string' && /^https:\/\//i.test(url)),
    prs: workout.prs.slice(0, 30).map(pr => ({
      exercise: String(pr.exercise).slice(0, 200), result: String(pr.result).slice(0, 120),
      kind: String(pr.kind).slice(0, 80), workoutUrl: String(pr.workoutUrl).slice(0, 500),
    })),
  }
}

export async function readSelfReportedPrs(): Promise<SelfReportedPrs> {
  const snap = await (await adminFirestore()).doc(PRS_DOC).get()
  return snap.exists ? cleanSelfReportedPrs(snap.data()) : {}
}

export async function readArchivedWorkouts(limit = DEFAULT_LIMIT, offset = 0): Promise<HevyWorkout[]> {
  const boundedLimit = Math.max(1, Math.min(MAX_LIMIT, Math.floor(limit) || DEFAULT_LIMIT))
  const snapshot = await (await adminFirestore()).collection(COLLECTION)
    .orderBy('startTime', 'desc').offset(Math.max(0, Math.floor(offset))).limit(boundedLimit).get()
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
    const prior = previous ? safeWorkout(previous as HevyWorkout) : null
    const merged: HevyWorkout = prior ? safeWorkout({ ...clean,
      exercises: mergeExercises(clean.exercises, prior.exercises),
      prs: prior.prs.length ? prior.prs : clean.prs, photos: clean.photos.length ? clean.photos : prior.photos,
    }) : clean
    if (previous?.source === 'public' && JSON.stringify(prior) === JSON.stringify(merged)) return
    transaction.set(ref, { ...merged, source: 'public', updatedAt: new Date() })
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
  // Exports carry no muscle labels: reuse the label already given to the same exercise elsewhere in the archive.
  const labels = new Map<string, string>()
  for (const doc of (await db.collection(COLLECTION).select('exercises').get()).docs) {
    for (const e of (doc.get('exercises') ?? []) as HevyWorkout['exercises']) {
      if (e?.muscle && typeof e.title === 'string') labels.set(e.title.trim().toLowerCase(), String(e.muscle).slice(0, 80))
    }
  }
  for (const [id, w] of unique) {
    unique.set(id, { ...w, exercises: w.exercises.map(e => {
      const muscle = e.muscle || labels.get(e.title.trim().toLowerCase())
      return muscle ? { ...e, muscle } : e
    }) })
  }
  const refs = [...unique.keys()].map((id) => db.collection(COLLECTION).doc(id))
  return db.runTransaction(async transaction => {
    const docs = await transaction.getAll(...refs)
    let changed = 0
    for (const doc of docs) {
      const incoming = unique.get(doc.id)!
      const previous = doc.exists ? safeWorkout(doc.data() as HevyWorkout) : null
      const merged = previous ? safeWorkout({ ...previous,
        exercises: richExercises(incoming.exercises)
          ? mergeExercises(incoming.exercises, previous.exercises) : mergeExercises(previous.exercises, incoming.exercises),
        prs: incoming.prs.length ? incoming.prs : previous.prs,
        photos: previous.photos.length ? previous.photos : incoming.photos,
        url: previous.url || incoming.url, shortId: previous.shortId || incoming.shortId,
        description: previous.description || incoming.description,
      }) : safeWorkout(incoming)
      if (!previous || JSON.stringify(previous) !== JSON.stringify(merged)) {
        transaction.set(doc.ref, { ...merged, source: doc.data()?.source || 'owner', updatedAt: new Date() })
        changed++
      }
    }
    return changed
  })
}
