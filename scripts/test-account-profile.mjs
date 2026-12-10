// Run: firebase emulators:exec --config firebase/firebase.json --project demo-island-profile --only auth,firestore "node scripts/test-account-profile.mjs"
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { getFirestore as adminDb } from 'firebase-admin/firestore'
const projectId = 'demo-island-profile'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'run only through the isolated demo emulator')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
Object.assign(process.env, { VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`, VITE_FIREBASE_PROJECT_ID: projectId, VITE_FIREBASE_APP_ID: '1:123:web:test', VITE_FIRESTORE_NAMESPACE: 'main', VITE_USE_FIREBASE_EMULATOR: '1' })
const admin = adminApp({ projectId }, 'account-test')
const googlePhoto = 'https://example.com/google-photo.png'
await adminAuth(admin).createUser({ uid: 'visitor', displayName: 'Visitor Vee', photoURL: googlePhoto })
await adminAuth(admin).createUser({ uid: 'boss', displayName: 'Boss' })
await adminAuth(admin).setCustomUserClaims('boss', { admin: true })
const token = (uid) => adminAuth(admin).createCustomToken(uid)
const userDoc = async (uid) => (await adminDb(admin).doc(`sites/main/users/${uid}`).get()).data()
const server = await createServer({ server: { host: '127.0.0.1', port: 4860, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
async function login(page, uid) {
  const t = await token(uid)
  await page.evaluate(async (t) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    await signInWithCustomToken(getFirebaseAuth(), t)
  }, t)
}
const visible = (page, sel) => page.locator(sel).isVisible()
try {
  const context = await browser.newContext({ viewport: { width: 900, height: 1300 } })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:4860/account/')
  await page.waitForSelector('.ms-auth-google')
  assert.equal(await visible(page, '#photos-card'), false, 'signed-out visitors do not see tree polaroids')
  assert.equal(await visible(page, '#profile-card'), false, 'profile editor needs sign-in')

  await login(page, 'visitor')
  await page.waitForSelector('#profile-card:not([hidden])')
  assert.equal(await visible(page, '#photos-card'), false, 'non-admins do not see tree polaroids')
  assert.equal(await visible(page, '#hevy-prs-card'), false, 'non-admins do not see self-reported PR editor')
  assert.equal(await visible(page, '#hevy-import-card'), false)
  assert.equal(await page.inputValue('#profile-name'), 'Visitor Vee')
  assert.equal(await page.getAttribute('[aria-label="Google photo"]', 'aria-checked'), 'true')

  await page.fill('#profile-name', '  Pond   Friend ')
  await page.click('[aria-label="Frog"]')
  await page.click('#profile-save')
  await page.waitForFunction(() => document.querySelector('#profile-status')?.textContent?.startsWith('Saved'))
  let d = await userDoc('visitor')
  assert.equal(d.displayName, 'Pond Friend')
  assert.match(d.avatarURL, /^data:image\/svg\+xml,/)
  assert.ok(d.avatarURL.length <= 1000)
  assert.equal(d.customProfile, true)
  assert.equal(await page.textContent('.ms-auth-name'), 'Pond Friend', 'sign-in strip updates live')
  await page.screenshot({ path: process.env.SHOT ?? 'account-profile.png', fullPage: true })

  await page.reload()
  await page.waitForSelector('#profile-card:not([hidden])')
  assert.equal(await page.inputValue('#profile-name'), 'Pond Friend', 'Google name does not overwrite a custom one')
  assert.equal(await page.getAttribute('[aria-label="Frog"]', 'aria-checked'), 'true')

  await page.fill('#profile-url', 'http://insecure.example/a.png')
  await page.click('#profile-save')
  assert.match(await page.textContent('#profile-status'), /https/)
  await page.fill('#profile-url', '')

  await page.click('#profile-google')
  await page.waitForFunction(() => document.querySelector('#profile-status')?.textContent?.startsWith('Back'))
  d = await userDoc('visitor')
  assert.equal(d.displayName, 'Visitor Vee')
  assert.equal(d.avatarURL, googlePhoto)
  assert.equal(d.customProfile, false)

  await page.evaluate(async () => (await import('/src/shared/auth.ts')).signOutAccount())
  await page.waitForSelector('#profile-card', { state: 'hidden' })
  await login(page, 'boss')
  await page.waitForSelector('#photos-card:not([hidden])')
  assert.equal(await visible(page, '#hevy-prs-card'), true, 'admin sees self-reported PR editor')
  assert.equal(await visible(page, '#hevy-import-card'), true, 'admin tools stay for the admin')
  await page.waitForSelector('#photos-list .acc-row')
  await page.fill('#hevy-prs-form input[name="lbs-squat"]', '275')
  await page.fill('#hevy-prs-form input[name="reps-squat"]', '1')
  await page.click('#hevy-prs-save')
  await page.waitForFunction(() => document.querySelector('#hevy-prs-status')?.textContent?.startsWith('Saved'))
  const prDoc = (await adminDb(admin).doc('sites/main/config/hevyPrs').get()).data()
  assert.equal(prDoc?.squat?.lbs, 275)
  assert.equal(prDoc?.squat?.reps, 1)
  await page.reload()
  await page.waitForSelector('#hevy-prs-card:not([hidden])')
  await page.waitForFunction(() => (document.querySelector('#hevy-prs-form input[name="lbs-squat"]'))?.value === '275')
  assert.equal(await page.inputValue('#hevy-prs-form input[name="reps-squat"]'), '1')
  assert.deepEqual(errors, [])
  console.log('account profile: all checks passed')
} finally {
  await browser.close()
  await server.close()
  await deleteAdminApp(admin)
}
