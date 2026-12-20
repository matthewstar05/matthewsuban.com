// "manage photos" on the photography panel is the admin's alone: hidden for guests and signed-in visitors, shown
// once the admin signs in (and hidden again on sign-out), on the island panel and on the simple page.
// Run: npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-admin-links --only auth,firestore "node scripts/test-admin-only-links.mjs"
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'

const projectId = 'demo-admin-links'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'run only through the isolated demo emulator')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'demo-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:test',
  VITE_FIRESTORE_NAMESPACE: 'main',
  VITE_USE_FIREBASE_EMULATOR: '1',
})

const admin = adminApp({ projectId }, 'admin-links-test')
await adminAuth(admin).createUser({ uid: 'boss', displayName: 'Boss Matthew' })
await adminAuth(admin).setCustomUserClaims('boss', { admin: true })
await adminAuth(admin).createUser({ uid: 'visitor', displayName: 'Visitor Vee' })

const PORT = 4871
const ORIGIN = `http://127.0.0.1:${PORT}`
const server = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const errors = []

const login = async (page, uid) => {
  const t = await adminAuth(admin).createCustomToken(uid)
  await page.evaluate(async (t) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    await signInWithCustomToken(getFirebaseAuth(), t)
  }, t)
}
const logout = (page) => page.evaluate(async () => {
  const { signOut } = await import('/node_modules/.vite/deps/firebase_auth.js')
  const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
  await signOut(getFirebaseAuth())
})

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  // the public photo feed is read over Firestore REST from Google, which a demo project can't reach: serve an empty feed
  await ctx.route(`https://firestore.googleapis.com/v1/projects/${projectId}/**`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const text = m.text()
    if (/picture-in-picture|AudioContext was not allowed|GPU stall|WebGL|GL_|swiftshader|ReadPixels/i.test(text)) return
    errors.push(`console: ${text}`)
  })

  // the island panel
  await page.goto(`${ORIGIN}/?skip&q=low#/creative/photography`)
  await page.waitForFunction(() => window.exp && document.querySelector('#loader')?.classList.contains('gone'), undefined, { timeout: 45000 })
  const manage = page.locator('#panel-body a[data-admin-only]', { hasText: 'manage photos' })
  await manage.waitFor({ state: 'attached', timeout: 15000 })
  assert.equal(await manage.isVisible(), false, 'a guest must not see "manage photos"')

  await page.waitForTimeout(1500) // auth loads about a second after entry
  await login(page, 'visitor')
  await page.waitForTimeout(800)
  assert.equal(await manage.isVisible(), false, 'a signed-in visitor must not see "manage photos"')

  await logout(page)
  await login(page, 'boss')
  await manage.waitFor({ state: 'visible', timeout: 10000 })
  console.log('PASS: island panel hides "manage photos" from guests and visitors, shows it to the admin')

  // a panel opened while signed in as the admin starts with the link showing
  await page.evaluate(() => { location.hash = '#/' })
  await page.waitForTimeout(600)
  await page.evaluate(() => { location.hash = '#/creative/photography' })
  await manage.waitFor({ state: 'visible', timeout: 10000 })

  await logout(page)
  await manage.waitFor({ state: 'hidden', timeout: 10000 })
  console.log('PASS: signing out hides it again')

  // the simple page
  await page.evaluate(() => { location.hash = '#/simple' })
  const simpleManage = page.locator('#simple a[data-admin-only]', { hasText: 'manage photos' })
  await simpleManage.waitFor({ state: 'attached', timeout: 15000 })
  await page.waitForTimeout(800)
  assert.equal(await simpleManage.isVisible(), false, 'a guest must not see "manage photos" on the simple page')
  await login(page, 'boss')
  await simpleManage.waitFor({ state: 'visible', timeout: 10000 })
  console.log('PASS: simple page hides it from guests and shows it to the admin')
  await ctx.close()

  assert.deepEqual(errors, [], `unexpected console/page errors: ${errors.join('\n')}`)
  console.log('admin-only links: all checks passed')
} finally {
  await browser.close()
  await server.close()
  await deleteAdminApp(admin)
}
