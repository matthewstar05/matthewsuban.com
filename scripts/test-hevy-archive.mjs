import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { createServer } from 'vite'

const projectId = process.env.FIREBASE_PROJECT_ID || 'demo-msweb-29031'
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST
assert.match(projectId, /^demo-/)
assert.match(firestoreHost ?? '', /^127\.0\.0\.1:\d+$/)
assert.match(authHost ?? '', /^127\.0\.0\.1:\d+$/)

process.env.FIREBASE_PROJECT_ID = projectId
process.env.CRON_SECRET = 'archive-test-cron'
process.env.HEVY_WEBHOOK_SIGNING_SECRET = 'archive-test-hook'
process.env.HEVY_WEBHOOK_USER_ID = 'archive-test-owner'

const app = initializeApp({ projectId }, 'hevy-archive-test')
const auth = getAuth(app)
const collection = getFirestore(app).collection('sites/main/hevyArchive')
const networkFetch = globalThis.fetch
let upstream = null
globalThis.fetch = (input, ...rest) => {
  if (String(input) === 'https://api.hevyapp.com/public_user_profile/matthesu') {
    if (!upstream) return Promise.resolve(new Response(null, { status: 503 }))
    return Promise.resolve(Response.json({ username: 'matthesu', workout_count: 2, last_workout: upstream }))
  }
  return networkFetch(input, ...rest)
}

const request = (path, init) => networkFetch(new URL(path, 'http://127.0.0.1:4855'), init)
const cron = () => request('/api/hevy-sync', { headers: { Authorization: 'Bearer archive-test-cron' } })
function workout(name, time, shortId) {
  return { name, start_time: time, end_time: time + 3600, short_id: shortId, username: 'matthesu',
    is_private: false, description: 'Test note', media: [{ type: 'image', url: 'https://example.test/fixture.jpg' }] }
}

async function tokenFor(isAdmin) {
  const email = `hevy-${isAdmin ? 'admin' : 'guest'}-${process.pid}@example.test`
  const password = 'emulator-only-password'
  const user = await auth.createUser({ email, password })
  if (isAdmin) await auth.setCustomUserClaims(user.uid, { admin: true })
  const response = await networkFetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) },
  )
  assert.equal(response.status, 200)
  return (await response.json()).idToken
}

function importBatch(token, workouts) {
  return request('/api/hevy-import', { method: 'POST', headers: {
    Authorization: `Bearer ${token}`, 'Content-Type': 'application/json',
  }, body: JSON.stringify({ workouts }) })
}

const server = await createServer({ server: { host: '127.0.0.1', port: 4855, strictPort: true } })
try {
  await server.listen()
  assert.equal((await collection.get()).size, 0, 'use a fresh emulator')
  const firstTime = Date.UTC(2026, 4, 10, 20, 30) / 1000
  const secondTime = firstTime + 86400
  upstream = workout('Public test one', firstTime + 15, 'post-one')
  assert.equal((await request('/api/hevy')).status, 200)
  assert.equal((await collection.get()).size, 1, 'opening the journal captures the latest public post')
  assert.deepEqual((await collection.get()).docs[0].data().photos, ['https://example.test/fixture.jpg'], 'with its photos')
  assert.equal((await request('/api/hevy')).status, 200)
  assert.equal((await collection.get()).size, 1, 'repeat visits do not duplicate it')
  assert.equal((await request('/api/hevy-sync')).status, 401)
  assert.deepEqual(await (await cron()).json(), { saved: true })
  assert.equal((await cron()).status, 200)
  assert.equal((await collection.get()).size, 1, 'duplicate sync is idempotent')

  upstream = workout('Public test two', secondTime, 'post-two')
  const body = JSON.stringify({ type: 'workout.created', userId: 'archive-test-owner', workoutId: 'workout-two' })
  const signature = 'sha256=' + createHmac('sha256', process.env.HEVY_WEBHOOK_SIGNING_SECRET).update(body).digest('hex')
  assert.equal((await request('/api/hevy-sync', { method: 'POST', body })).status, 401)
  assert.equal((await request('/api/hevy-sync', { method: 'POST', body, headers: { 'Hevy-Signature': signature } })).status, 200)
  assert.equal((await collection.get()).size, 2, 'new capture retains earlier workouts')

  upstream = { ...workout('Private test', secondTime + 86400, 'private-test'), is_private: true }
  assert.deepEqual(await (await cron()).json(), { saved: false })
  assert.equal((await collection.get()).size, 2)

  const [admin, guest] = await Promise.all([tokenFor(true), tokenFor(false)])
  const older = { name: 'Older CSV workout', description: 'Owner-selected note', startTime: firstTime - 86400,
    durationMin: 48, volumeLbs: 2400, exercises: [{ title: 'Squat', sets: 3, bestSet: '135 lb × 5' }] }
  assert.equal((await importBatch(guest, [older])).status, 401)
  assert.equal((await importBatch(admin, [{ ...older, name: '' }, older])).status, 400)
  assert.equal((await collection.get()).size, 2, 'invalid batch makes no writes')
  const duplicate = { ...older, name: 'public test one', startTime: firstTime }
  assert.deepEqual(await (await importBatch(admin, [older, duplicate])).json(), { saved: 1 })
  assert.deepEqual(await (await importBatch(admin, [older])).json(), { saved: 0 })
  const anonymous = await networkFetch(
    `http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents/sites/main/hevyArchive`,
  )
  assert.equal(anonymous.status, 403, 'archive documents require the backend')

  upstream = null
  const history = await (await request('/api/hevy')).json()
  assert.equal(history.source, 'archive')
  assert.deepEqual(history.workouts.map(({ name }) => name), ['Public test two', 'Public test one', 'Older CSV workout'])
  assert.equal(history.workouts[1].photos.length, 1, 'CSV overlap preserves public photos')
  assert.equal(history.workouts[2].url, '', 'CSV import does not invent a public link')
  assert.ok(history.workouts.every((item) => !Object.hasOwn(item, 'updatedAt')))
  const rich = Array.from({ length: 25 }, (_, i) => ({ ...older, name: `Fixture ${i}`, startTime: firstTime - (i + 2) * 86400,
    exercises: [{ title: 'Squat', sets: 1, bestSet: '135 lb × 5', muscle: 'Quadriceps',
      setDetails: [{ kind: 'warmup', lbs: 95, reps: 8, rpe: 6 }, { kind: 'normal', lbs: 135, reps: 5, rpe: 9.5 }, { kind: 'dropset', lbs: 95, reps: 9, bogus: 'x' }] }],
    prs: [{ exercise: 'Squat', result: '135 lb × 5', kind: 'weight', workoutUrl: '' }],
    photos: ['https://example.test/photo.jpg'], url: 'https://hevy.com/workout/fixture', shortId: 'fixture' }))
  assert.equal((await importBatch(admin, rich)).status, 200)
  const enriched = { ...older, exercises: [{ ...older.exercises[0], muscle: 'Quadriceps' }], prs: [{ exercise: 'Squat', result: '135 lb × 5', kind: 'weight', workoutUrl: '' }] }
  assert.deepEqual(await (await importBatch(admin, [enriched])).json(), { saved: 1 })
  assert.deepEqual(await (await importBatch(admin, [enriched])).json(), { saved: 0 })
  const pages = []
  let offset = 0
  do {
    const page = await (await request(`/api/hevy?offset=${offset}`)).json()
    pages.push(...page.workouts)
    offset = page.nextOffset
  } while (offset !== null)
  assert.equal(pages.length, 28)
  assert.equal(pages.at(-1).name, 'Fixture 24')
  assert.equal(pages.at(-1).exercises[0].muscle, 'Quadriceps')
  assert.equal(pages.at(-1).prs[0].result, '135 lb × 5')
  assert.equal(pages.at(-1).photos.length, 1)
  assert.deepEqual(pages.at(-1).exercises[0].setDetails, [{ kind: 'warmup', lbs: 95, reps: 8, rpe: 6 }, { kind: 'normal', lbs: 135, reps: 5, rpe: 9.5 }, { kind: 'dropset', lbs: 95, reps: 9 }])
  // A later summary-only import must not drop the saved set rows or muscle label.
  const fixture = { ...older, name: 'Fixture 24', startTime: firstTime - 26 * 86400, exercises: [{ title: 'Squat', sets: 3, bestSet: '135 lb × 5' }] }
  assert.equal((await importBatch(admin, [fixture])).status, 200)
  const last = (await (await request('/api/hevy?offset=24')).json()).workouts.at(-1)
  assert.equal(last.exercises[0].muscle, 'Quadriceps')
  assert.equal(last.exercises[0].setDetails.length, 3)

  await getFirestore(app).doc('sites/main/config/hevyPrs').set({ squat: { lbs: 275, reps: 1, updatedAt: 1796864313 }, bogus: { lbs: 999, reps: 1 } })
  const withPrs = await (await request('/api/hevy')).json()
  assert.deepEqual(withPrs.selfReportedPrs, { squat: { lbs: 275, reps: 1, updatedAt: 1796864313 } })
  const anonWrite = await networkFetch(
    `http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents/sites/main/config/hevyPrs`,
    { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: {} }) },
  )
  assert.equal(anonWrite.status, 403, 'self-reported PRs require an admin account')
  console.log('Passed pagination, rich metadata, set rows, scheduled sync, webhook signature, idempotency, privacy, admin import, self-reported PRs, and archive fallback.')
} finally {
  globalThis.fetch = networkFetch
  await server.close()
  await deleteApp(app)
}
