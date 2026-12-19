// Emulator + browser verification for task 95 (PRs as multiples of bodyweight).
// Run: npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-prs-bw --only auth,firestore "node scripts/test-prs-bodyweight.mjs"
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { getFirestore as adminDb } from 'firebase-admin/firestore'
import {
  cleanIsoDate,
  cleanSelfReportedPrs,
  formatBodyweightDate,
  formatBodyweightMultiple,
  todayIsoDate,
} from '../src/shared/hevyData.ts'

const projectId = 'demo-prs-bw'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'run only through the isolated demo emulator')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^127\.0\.0\.1:\d+$/)

Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'demo-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:test',
  VITE_FIRESTORE_NAMESPACE: 'main',
  VITE_USE_FIREBASE_EMULATOR: '1',
})

const OUT_DIR = 'roadmap/img'
const SAVE_SHOTS = process.env.SAVE_SHOTS !== '0'
const PORT = 4895
const SITE = `http://127.0.0.1:${PORT}`

// 1. Pure unit checks on cleaning & formatting helpers.
assert.deepEqual(cleanSelfReportedPrs({ squat: { lbs: 275, reps: 1, updatedAt: 1796864313 }, bogus: { lbs: 999, reps: 1 } }), {
  squat: { lbs: 275, reps: 1, updatedAt: 1796864313 },
})
assert.deepEqual(cleanSelfReportedPrs({ bodyweight: 79.9, bodyweightDate: '2026-12-19' }), {})
assert.deepEqual(cleanSelfReportedPrs({ bodyweight: 400.1, bodyweightDate: '2026-12-19' }), {})
assert.deepEqual(cleanSelfReportedPrs({ bodyweight: 80, bodyweightDate: '2026-02-31' }), { bodyweight: 80 })
assert.deepEqual(cleanSelfReportedPrs({ bodyweight: 400, bodyweightDate: '2026-12-19' }), {
  bodyweight: 400,
  bodyweightDate: '2026-12-19',
})
assert.deepEqual(cleanSelfReportedPrs({ bodyweight: 165.46, bodyweightDate: '2026-12-19' }), {
  bodyweight: 165.5,
  bodyweightDate: '2026-12-19',
})
assert.deepEqual(cleanSelfReportedPrs({ bodyweightDate: '2026-12-19' }), {})
assert.equal(cleanIsoDate('2026-12-19'), '2026-12-19')
assert.equal(cleanIsoDate('2026-02-29'), undefined)
assert.equal(cleanIsoDate('2024-02-29'), '2024-02-29')
assert.equal(formatBodyweightMultiple(272, 165), '1.65× bw')
assert.equal(formatBodyweightMultiple(315, 165), '1.91× bw')
assert.equal(formatBodyweightMultiple(405, 165), '2.45× bw')
assert.equal(formatBodyweightMultiple(992, 165), '6.01× bw')
assert.ok(formatBodyweightDate('2026-12-19').includes('19'))
console.log('Unit checks passed.')

if (SAVE_SHOTS) await mkdir(OUT_DIR, { recursive: true })

const admin = adminApp({ projectId }, 'prs-bw-test')
const auth = adminAuth(admin)
const db = adminDb(admin)
await auth.createUser({ uid: 'visitor', email: 'visitor@example.test', password: 'emulator-only-password', displayName: 'Visitor' })
await auth.createUser({ uid: 'boss', email: 'boss@example.test', password: 'emulator-only-password', displayName: 'Matthew' })
await auth.setCustomUserClaims('boss', { admin: true })

const customToken = (uid) => auth.createCustomToken(uid)
async function idToken(email) {
  const res = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'emulator-only-password', returnSecureToken: true }),
    },
  )
  assert.equal(res.status, 200)
  return (await res.json()).idToken
}

const server = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const issues = []
let allowMissingPrsDoc404 = false

async function signInPage(page, uid) {
  const t = await customToken(uid)
  await page.evaluate(async (tok) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    await signInWithCustomToken(getFirebaseAuth(), tok)
  }, t)
}

function attachGuards(page) {
  page.on('pageerror', (e) => issues.push(`pageerror: ${e.message}`))
  page.on('console', (msg) => {
    if (!['error', 'warning'].includes(msg.type())) return
    const url = msg.location().url
    const text = msg.text()
    // Before the admin creates config/hevyPrs, the Firestore emulator returns 404 on the public REST read;
    // fetchSelfReportedPrs handles 404 cleanly as "no PRs/bodyweight set yet".
    if (allowMissingPrsDoc404 && msg.type() === 'error' && url.endsWith('/sites/main/config/hevyPrs') && /404/.test(text)) return
    if (url && !url.startsWith(SITE) && !url.startsWith('http://127.0.0.1:')) return
    if (text.startsWith('[.WebGL-') && text.includes('GPU stall')) return
    issues.push(`${msg.type()}: ${text} (${url})`)
  })
}

const stubExternal = async (page) => {
  await page.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: '// stub' }))
  await page.route('https://www.youtube-nocookie.com/embed/**', (r) => r.fulfill({ body: '<title>stub</title>' }))
  // Stub /api/hevy with a realistic empty/small archive page so cottage tests run deterministically offline without hitting production.
  await page.route('**/api/hevy*', (route) => route.fulfill({
    json: {
      source: 'archive',
      username: 'matthesu',
      fullName: 'matthew suban',
      bio: '',
      profileUrl: 'https://hevy.com/user/matthesu',
      workoutCount: 1,
      routines: [],
      lastWorkout: null,
      workouts: [{
        name: 'Push day',
        shortId: 'demo-push',
        url: 'https://hevy.com/workout/demo-push',
        nthWorkout: 1,
        startTime: 1796587616,
        durationMin: 45,
        volumeLbs: 4200,
        description: '',
        photos: [],
        prs: [],
        exercises: [
          { title: 'Bench Press (Barbell)', sets: 3, bestSet: '155 lb × 4', muscle: 'Chest' },
          { title: 'Overhead Press (Dumbbell)', sets: 3, bestSet: '55 lb × 8', muscle: 'Shoulders' },
        ],
      }],
      fetchedAt: '2026-12-19T00:00:00.000Z',
      nextOffset: null,
      archiveAvailable: true,
    },
  }))
}

const openRecordsTab = async (page, url) => {
  await page.goto(url)
  await page.locator('body.ready').waitFor({ timeout: 60000 })
  await page.waitForFunction(() => !window.cottage?.flying)
  await page.locator('#things [data-thing="lifting"]').press('Enter')
  await page.getByRole('tab', { name: /Personal records|PRs/i }).waitFor({ timeout: 15000 })
  await page.getByRole('tab', { name: /Personal records|PRs/i }).click()
  await page.locator('.lift-big3').waitFor({ timeout: 15000 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
}

const checkNoOverflow = async (page, label) => {
  const result = await page.evaluate(() => {
    const card = document.querySelector('#card.lifting-open') || document.querySelector('#simple') || document.querySelector('.acc-wrap')
    const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 1
    const cardOverflow = card ? card.scrollWidth > card.clientWidth + 1 : false
    return { docOverflow, cardOverflow }
  })
  assert.equal(result.docOverflow, false, `${label}: horizontal doc overflow`)
  assert.equal(result.cardOverflow, false, `${label}: horizontal card overflow`)
}

try {
  // 2. Verify Firestore rules refuse writes from anonymous & non-admin users.
  const docUrl = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/sites/main/config/hevyPrs`
  const anonRes = await fetch(docUrl, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { bodyweight: { integerValue: '165' } } }),
  })
  assert.equal(anonRes.status, 403, 'anonymous write to hevyPrs must be refused')

  const visitorToken = await idToken('visitor@example.test')
  const nonAdminRes = await fetch(docUrl, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${visitorToken}` },
    body: JSON.stringify({ fields: { bodyweight: { integerValue: '165' } } }),
  })
  assert.equal(nonAdminRes.status, 403, 'non-admin write to hevyPrs must be refused')
  console.log('Firestore rules checks passed (anon + non-admin refused with 403).')

  // 3. Before any bodyweight is set, multiples and summary bar are hidden for visitors.
  allowMissingPrsDoc404 = true
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    attachGuards(page)
    await stubExternal(page)
    await openRecordsTab(page, `${SITE}/cottage/?time=day&q=low`)
    assert.equal(await page.locator('.lift-big3-bw').count(), 0, 'multiples hidden when no bodyweight is set')
    assert.equal(await page.locator('.lift-big3-summary').count(), 0, 'summary bar hidden when no bodyweight is set')
    if (SAVE_SHOTS) await page.screenshot({ path: `${OUT_DIR}/95-hidden-no-bw.jpg`, type: 'jpeg', quality: 82 })
    await ctx.close()
  }

  // 4. Account page: non-admin cannot see editor; admin validates & saves PRs + bodyweight.
  {
    const ctx = await browser.newContext({ viewport: { width: 980, height: 1100 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    attachGuards(page)
    await page.goto(`${SITE}/account/`)
    await page.waitForSelector('.ms-auth-google')
    await signInPage(page, 'visitor')
    await page.waitForSelector('#profile-card:not([hidden])')
    assert.equal(await page.locator('#hevy-prs-card').isVisible(), false, 'non-admin does not see PR/bw editor')
    await page.evaluate(async () => (await import('/src/shared/auth.ts')).signOutAccount())
    await page.waitForSelector('#profile-card', { state: 'hidden' })

    await signInPage(page, 'boss')
    await page.waitForSelector('#hevy-prs-card:not([hidden])')
    await page.fill('#hevy-prs-form input[name="lbs-bench"]', '272')
    await page.fill('#hevy-prs-form input[name="reps-bench"]', '1')
    await page.fill('#hevy-prs-form input[name="lbs-squat"]', '315')
    await page.fill('#hevy-prs-form input[name="reps-squat"]', '1')
    await page.fill('#hevy-prs-form input[name="lbs-deadlift"]', '405')
    await page.fill('#hevy-prs-form input[name="reps-deadlift"]', '1')

    // Validation: below 80 lb refused.
    await page.fill('#hevy-prs-form input[name="bodyweight"]', '70')
    await page.click('#hevy-prs-save')
    assert.match((await page.textContent('#hevy-prs-status')) ?? '', /80–400/)

    // Validation: above 400 lb refused.
    await page.fill('#hevy-prs-form input[name="bodyweight"]', '450')
    await page.click('#hevy-prs-save')
    assert.match((await page.textContent('#hevy-prs-status')) ?? '', /80–400/)

    // Validation: date without bodyweight refused.
    await page.fill('#hevy-prs-form input[name="bodyweight"]', '')
    await page.fill('#hevy-prs-form input[name="bodyweightDate"]', '2026-12-19')
    await page.click('#hevy-prs-save')
    assert.match((await page.textContent('#hevy-prs-status')) ?? '', /bodyweight in lb/i)

    // Valid save: 165 lb as of 2026-12-19.
    await page.fill('#hevy-prs-form input[name="bodyweight"]', '165')
    await page.fill('#hevy-prs-form input[name="bodyweightDate"]', '2026-12-19')
    await page.click('#hevy-prs-save')
    await page.waitForFunction(() => document.querySelector('#hevy-prs-status')?.textContent?.startsWith('Saved'))
    allowMissingPrsDoc404 = false

    const saved = (await db.doc('sites/main/config/hevyPrs').get()).data()
    assert.equal(saved?.bench?.lbs, 272)
    assert.equal(saved?.squat?.lbs, 315)
    assert.equal(saved?.deadlift?.lbs, 405)
    assert.equal(saved?.bodyweight, 165)
    assert.equal(saved?.bodyweightDate, '2026-12-19')

    await page.reload()
    await page.waitForSelector('#hevy-prs-card:not([hidden])')
    await page.waitForFunction(() => document.querySelector('#hevy-prs-form input[name="bodyweight"]')?.value === '165')
    assert.equal(await page.inputValue('#hevy-prs-form input[name="bodyweightDate"]'), '2026-12-19')
    await page.locator('#hevy-prs-card').scrollIntoViewIfNeeded()
    await checkNoOverflow(page, 'account-admin')
    if (SAVE_SHOTS) await page.screenshot({ path: `${OUT_DIR}/95-account-admin.jpg`, type: 'jpeg', quality: 84 })

    // Phone layout check for the admin form.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('#hevy-prs-card').scrollIntoViewIfNeeded()
    await page.waitForTimeout(100)
    await checkNoOverflow(page, 'account-admin-phone')
    if (SAVE_SHOTS) await page.screenshot({ path: `${OUT_DIR}/95-account-admin-phone.jpg`, type: 'jpeg', quality: 84 })
    await ctx.close()
    console.log('Account admin form validation & save passed.')
  }

  // 5. Signed-out visitor sees multiples, total, and "bw 165 lb · as of ..." on desktop & phone, day & night.
  const expectedDate = formatBodyweightDate('2026-12-19')
  const verifyVisitorView = async (page, label) => {
    await page.locator('.lift-big3-summary').waitFor({ timeout: 10000 })
    const mults = await page.locator('.lift-big3 .lift-big3-bw').allTextContents()
    assert.deepEqual(mults, ['1.65× bw', '1.91× bw', '2.45× bw'], `${label}: lift multiples`)
    const summaryText = (await page.locator('.lift-big3-summary').textContent())?.replace(/\s+/g, ' ').trim() ?? ''
    assert.match(summaryText, /Total 992 lb 6\.01× bw/)
    assert.ok(summaryText.includes(`bw 165 lb · as of ${expectedDate}`), `${label}: got "${summaryText}"`)
    await checkNoOverflow(page, label)
  }

  for (const cfg of [
    { name: '95-desktop-day.jpg', width: 1440, height: 900, mobile: false, time: 'day' },
    { name: '95-desktop-night.jpg', width: 1440, height: 900, mobile: false, time: 'night' },
    { name: '95-phone-day.jpg', width: 390, height: 844, mobile: true, time: 'day' },
    { name: '95-phone-night.jpg', width: 390, height: 844, mobile: true, time: 'night' },
  ]) {
    const ctx = await browser.newContext({
      viewport: { width: cfg.width, height: cfg.height },
      isMobile: cfg.mobile,
      hasTouch: cfg.mobile,
      deviceScaleFactor: cfg.mobile ? 2 : 1,
      reducedMotion: 'reduce',
    })
    const page = await ctx.newPage()
    attachGuards(page)
    await stubExternal(page)
    await openRecordsTab(page, `${SITE}/cottage/?time=${cfg.time}&q=low`)
    await verifyVisitorView(page, cfg.name)
    if (SAVE_SHOTS) await page.screenshot({ path: `${OUT_DIR}/${cfg.name}`, type: 'jpeg', quality: 84 })
    await ctx.close()
  }

  // Narrow phone (360×640) overflow check.
  {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    attachGuards(page)
    await stubExternal(page)
    await openRecordsTab(page, `${SITE}/cottage/?time=day&q=low`)
    await verifyVisitorView(page, 'phone-360')
    await ctx.close()
  }

  // Simple page night & day check.
  for (const time of ['day', 'night']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    attachGuards(page)
    await stubExternal(page)
    await page.goto(`${SITE}/?time=${time}#/simple`)
    await page.locator('#simple-lifting summary').waitFor({ timeout: 15000 })
    await page.evaluate((isNight) => document.body.classList.toggle('night', isNight), time === 'night')
    await page.locator('#simple-lifting summary').click()
    await page.getByRole('tab', { name: /Personal records|PRs/i }).waitFor({ timeout: 15000 })
    await page.getByRole('tab', { name: /Personal records|PRs/i }).click()
    await verifyVisitorView(page, `simple-${time}`)
    await page.locator('.lift-big3').scrollIntoViewIfNeeded()
    await page.waitForTimeout(150)
    if (SAVE_SHOTS && time === 'night') await page.screenshot({ path: `${OUT_DIR}/95-simple-night.jpg`, type: 'jpeg', quality: 82 })
    await ctx.close()
  }

  // 6. Cottage inline admin editor: update bodyweight (blank date auto-fills today), then clear bodyweight to hide multiples.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    attachGuards(page)
    await stubExternal(page)
    await openRecordsTab(page, `${SITE}/cottage/?time=day&q=low`)
    await signInPage(page, 'boss')
    await page.locator('.lift-self-report summary').waitFor({ timeout: 10000 })
    await page.locator('.lift-self-report summary').click()
    await page.locator('.lift-sr-form input[name="bodyweight"]').fill('170')
    await page.locator('.lift-sr-form input[name="bodyweightDate"]').fill('')
    if (SAVE_SHOTS) await page.screenshot({ path: `${OUT_DIR}/95-cottage-admin-form.jpg`, type: 'jpeg', quality: 84 })
    await page.locator('.lift-sr-save').click()
    await page.waitForFunction(() => document.querySelector('.lift-sr-status')?.textContent?.startsWith('Saved'))
    const updatedMults = await page.locator('.lift-big3 .lift-big3-bw').allTextContents()
    assert.deepEqual(updatedMults, ['1.60× bw', '1.85× bw', '2.38× bw'])
    const updatedDoc = (await db.doc('sites/main/config/hevyPrs').get()).data()
    assert.equal(updatedDoc?.bodyweight, 170)
    assert.equal(updatedDoc?.bodyweightDate, todayIsoDate())

    // Clear bodyweight and save -> multiples vanish.
    await page.locator('[data-clear-bw]').click()
    await page.locator('.lift-sr-save').click()
    await page.waitForFunction(() => document.querySelector('.lift-big3-summary') === null)
    assert.equal(await page.locator('.lift-big3-bw').count(), 0)
    const clearedDoc = (await db.doc('sites/main/config/hevyPrs').get()).data()
    assert.equal(clearedDoc?.bodyweight, undefined)
    assert.equal(clearedDoc?.bodyweightDate, undefined)
    await ctx.close()
    console.log('Cottage inline admin editor update & clear passed.')
  }

  assert.equal(issues.length, 0, `console/page issues:\n${issues.join('\n')}`)
  console.log('All task 95 emulator + browser checks passed with 0 console issues.')
} finally {
  await browser.close()
  await server.close()
  await deleteAdminApp(admin)
}
