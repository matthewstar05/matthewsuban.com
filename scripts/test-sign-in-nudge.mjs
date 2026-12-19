import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

// firebase emulators:exec --config firebase/firebase.json --project demo-nudge --only auth,firestore "node scripts/test-sign-in-nudge.mjs"
const projectId = process.env.GCLOUD_PROJECT
assert.match(projectId ?? '', /^demo-/)
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
Object.assign(process.env, {
  FIREBASE_PROJECT_ID: projectId, FIREBASE_NAMESPACE: 'main', VITE_FIREBASE_API_KEY: 'demo-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`, VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:nudge', VITE_FIRESTORE_NAMESPACE: 'main', VITE_USE_FIREBASE_EMULATOR: '1',
})

const address = 'http://127.0.0.1:4872'
const viewports = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
}
const admin = initializeApp({ projectId }, 'nudge-test')
const auth = getAuth(admin)
const db = getFirestore(admin)
const vite = await createServer({
  server: { host: '127.0.0.1', port: 4872, strictPort: true, watch: { ignored: ['**/qa/**'] } },
})
const errors = []
const welcome = 'sign in with Google to keep your progress on every device'
const fish = 'you caught your first fish! sign in to keep it'
const starlights = 'you earned your first starlights! sign in to start saving to your account'
const nudge = (page) => page.locator('.sign-in-nudge')
const message = (page) => nudge(page).getByRole('status')
const later = (page) => nudge(page).getByRole('button', { name: 'not now', exact: true })
const signIn = (page) => nudge(page).getByRole('button', { name: 'sign in', exact: true })
const account = (page) => page.locator('[data-profile-toggle]')
let browser

async function visit(path, device = 'desktop', reducedMotion = 'no-preference') {
  const context = await browser.newContext({ ...viewports[device], reducedMotion })
  // Keep the demo photography list in the emulator and stub the unrelated radio.
  await context.route(`https://firestore.googleapis.com/v1/projects/${projectId}/**`, async (route) => {
    const url = new URL(route.request().url())
    const response = await route.fetch({ url: `http://${process.env.FIRESTORE_EMULATOR_HOST}${url.pathname}${url.search}` })
    await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } })
  })
  await context.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ body: '', contentType: 'text/javascript' }))
  await context.route('https://www.youtube-nocookie.com/embed/**', (route) => route.fulfill({ body: '', contentType: 'text/html' }))
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(`${path}: ${error}`))
  page.on('console', (entry) => {
    if (['warning', 'error'].includes(entry.type())) errors.push(`${path}: ${entry.text()}`)
  })
  await page.clock.install()
  await page.goto(address + path)
  return page
}

async function see(page, text) {
  await message(page).getByText(text, { exact: true }).waitFor()
  assert.ok(await nudge(page).isVisible())
}

async function arrive(page) {
  await account(page).waitFor()
  await page.waitForFunction(() => window.exp ? !window.exp.tweening : !window.cottage?.flying)
}

async function claimProgress(page, kind) {
  await page.evaluate(async (kind) => {
    const store = await import('/src/shared/save.ts')
    const result = kind === 'fish'
      ? store.recordFishCatch('minnow', 7)
      : store.act({ type: 'claim', key: `daily:${new Date().toISOString().slice(0, 10)}` })
    if (!result.ok) throw new Error(JSON.stringify(result))
  }, kind)
}

async function tabTo(page, locator) {
  for (let i = 0; i < 40; i++) {
    if (await locator.evaluate((button) => button === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  assert.fail('Tab did not reach the expected control')
}

async function signInWithEmulatorToken(page) {
  await auth.createUser({ uid: 'returning-nudge-visitor', displayName: 'Island visitor' })
  await page.evaluate(async (token) => {
    const script = '/src/shared/firebaseAuth.ts'
    const transformed = await fetch(script).then((res) => res.text())
    const sdk = transformed.match(/from ["']([^"']*firebase_auth\.js[^"']*)["']/)?.[1]
    if (!sdk) throw new Error('Could not locate the Vite Auth emulator module')
    const { signInWithCustomToken } = await import(sdk)
    const { getFirebaseAuth } = await import(script)
    await signInWithCustomToken(getFirebaseAuth(), token)
  }, await auth.createCustomToken('returning-nudge-visitor'))
}

async function capture(page, path) {
  await page.screenshot({ path: `qa/t100-after/${path}.jpg`, type: 'jpeg', quality: 88, scale: 'css' })
}

try {
  await vite.listen()
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  const page = await visit('/?time=day')
  const enter = page.locator('#enter')
  await enter.waitFor()
  await page.clock.fastForward(30_000)
  assert.equal(await nudge(page).isVisible(), false, 'unentered island')
  await enter.click()
  await page.waitForFunction(() => window.exp?.tweening)
  assert.equal(await nudge(page).isVisible(), false, 'during the actual intro flight')
  await arrive(page)
  await account(page).focus()
  await page.clock.fastForward(20_000)
  assert.equal(await nudge(page).isVisible(), false, 'too soon after the intro')
  await page.clock.fastForward(6_000)
  await see(page, welcome)
  assert.ok(await account(page).evaluate((button) => button === document.activeElement), 'focus stayed where it was')
  assert.match(await nudge(page).ariaSnapshot(), /status:[\s\S]*button "sign in"[\s\S]*button "not now"/)
  await tabTo(page, signIn(page))
  assert.equal(await signIn(page).evaluate((button) => getComputedStyle(button).outlineStyle), 'solid')
  await page.keyboard.press('Tab')
  assert.ok(await later(page).evaluate((button) => button === document.activeElement))
  await page.keyboard.press('Enter')
  assert.equal(await nudge(page).isVisible(), false)
  await page.clock.fastForward(30_000)
  assert.equal(await nudge(page).isVisible(), false, 'welcome only once in this visit')

  await page.evaluate(() => { location.hash = '#/fishing' })
  await page.waitForFunction(() => window.exp?.tweening)
  await claimProgress(page, 'fish')
  assert.equal(await nudge(page).isVisible(), false, 'no progress note mid-flight')
  await see(page, fish)
  await signIn(page).focus()
  await page.keyboard.press('Escape')
  assert.equal(await nudge(page).isVisible(), false)
  assert.equal(await page.evaluate(() => location.hash), '#/fishing', 'Escape dismisses the toast first')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('island-nudge-v1')).dismissals), 2)
  await page.goto(address + '/cottage/?time=day')
  await arrive(page)
  await page.clock.fastForward(30_000)
  assert.equal(await nudge(page).isVisible(), false, 'dismissals carry across pages and reloads')
  await page.context().close()
  console.log('PASS: real intro, fake welcome clock, keyboard and live status, first catch, two dismissals and cross-page memory')

  const phone = await visit('/?skip&time=night#/about', 'phone')
  await phone.locator('#panel.open').waitFor()
  await arrive(phone)
  await phone.clock.fastForward(30_000)
  assert.equal(await nudge(phone).isVisible(), false, 'never over the phone panel')
  await phone.locator('.panel-close').click()
  await phone.waitForFunction(() => window.exp?.tweening)
  assert.equal(await nudge(phone).isVisible(), false, 'never during the return flight')
  await see(phone, welcome)
  await phone.goto(address + '/?skip&time=night#/simple')
  await phone.locator('#simple:not(.hidden)').waitFor()
  await phone.clock.fastForward(35_000)
  assert.equal(await nudge(phone).isVisible(), false, 'simple page has no toast')
  await phone.context().close()
  console.log('PASS: phone panel and return flight defer the toast, simple page stays clear')

  const cottage = await visit('/cottage/?time=night', 'phone', 'reduce')
  await arrive(cottage)
  await claimProgress(cottage, 'starlights')
  await see(cottage, starlights)
  assert.equal(await nudge(cottage).evaluate((toast) => getComputedStyle(toast).animationName), 'none')
  await cottage.context().close()
  console.log('PASS: starlights trigger the progress note on a first visit to the cottage')

  const returning = await visit('/account/')
  await signInWithEmulatorToken(returning)
  await returning.locator('[data-auth-out]').waitFor()
  await returning.goto(address + '/?skip&time=night')
  await arrive(returning)
  await returning.clock.fastForward(35_000)
  assert.equal(await nudge(returning).isVisible(), false, 'a signed-in visitor never sees the welcome')
  await returning.reload()
  await arrive(returning)
  await returning.clock.fastForward(35_000)
  assert.equal(await nudge(returning).isVisible(), false, 'a restored session never flashes a guest toast')
  await returning.evaluate(async () => (await import('/src/shared/auth.ts')).signOutAccount())
  await claimProgress(returning, 'fish')
  await returning.clock.fastForward(1_000)
  assert.equal(await nudge(returning).isVisible(), false, 'a browser that has signed in stays quiet after sign-out')
  await returning.context().close()
  console.log('PASS: signed-in, restored and subsequently signed-out browser')

  const importing = await visit('/?skip&time=day')
  await arrive(importing)
  await claimProgress(importing, 'fish')
  await see(importing, fish)
  const popupPromise = importing.waitForEvent('popup')
  await signIn(importing).click()
  const popup = await popupPromise
  await popup.waitForURL('http://127.0.0.1:9099/**')
  const email = 'nudge-visitor@example.test'
  await popup.getByRole('button', { name: 'Add new account' }).click()
  await popup.locator('#email-input').fill(email)
  await popup.locator('#display-name-input').fill('New island visitor')
  await popup.locator('#sign-in').click()
  await importing.locator('.save-import-toast').getByText('your progress is saved to your account ✨').waitFor()
  assert.equal(await nudge(importing).isVisible(), false, 'Google sign-in hides the nudge')
  const visitor = await auth.getUserByEmail(email)
  const saved = await db.doc(`sites/main/users/${visitor.uid}/private/save`).get()
  assert.equal(saved.get('save.fishing.journal.minnow.n'), 1)
  await importing.context().close()
  console.log('PASS: the nudge opens the Google emulator popup and task 99 keeps the catch in the new account')

  if (process.env.NUDGE_QA_SHOTS === '1') {
    await mkdir('qa/t100-after', { recursive: true })
    for (const device of Object.keys(viewports)) {
      for (const time of ['day', 'night']) {
        for (const [view, path] of [
          ['overview', `/?skip&time=${time}`],
          ['cottage', `/cottage/?time=${time}`],
          ['fishing', `/?skip&time=${time}#/fishing`],
        ]) {
          const shot = await visit(path, device)
          await arrive(shot)
          if (view === 'cottage') {
            await shot.locator('.fs-mobile-open').waitFor({ state: 'attached' })
            await shot.waitForFunction(() => !window.cottage.flying)
          }
          if (view === 'fishing') {
            await shot.locator('.fishing-journal-btn').waitFor()
            await claimProgress(shot, 'fish')
            await see(shot, fish)
            const hint = await shot.locator('.fishing-hint').boundingBox()
            const toast = await nudge(shot).boundingBox()
            assert.ok(toast.y >= hint.y + hint.height, 'the progress toast clears the fishing hint')
          } else {
            await shot.clock.fastForward(30_000)
            await see(shot, welcome)
          }
          await shot.waitForTimeout(300)
          assert.ok(await nudge(shot).isVisible(), `${device} ${time} ${view} toast is visible for the screenshot`)
          await capture(shot, `${device}-${time}-${view}`)
          await shot.context().close()
        }
      }
    }
  }

  assert.deepEqual(errors, [], 'console and page errors')
} finally {
  await browser?.close()
  await vite.close()
  await deleteApp(admin)
}
