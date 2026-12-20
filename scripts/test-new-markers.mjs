// Run with the Auth and Firestore emulators for demo-new-markers.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const projectId = 'demo-new-markers'
assert.equal(process.env.GCLOUD_PROJECT, projectId)
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
Object.assign(process.env, {
  FIREBASE_PROJECT_ID: projectId,
  FIREBASE_NAMESPACE: 'main',
  VITE_FIREBASE_API_KEY: 'demo-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:test',
  VITE_FIRESTORE_NAMESPACE: 'main',
  VITE_USE_FIREBASE_EMULATOR: '1',
})

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const base = server.resolvedUrls.local[0].replace(/\/$/, '')
const admin = initializeApp({ projectId }, projectId)
const browser = await chromium.launch({ channel: 'chrome' })
const problems = []

async function pageFor(options = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options })
  page.setDefaultTimeout(15_000)
  await page.addInitScript(() => localStorage.setItem('cottage-v1', '{"radio":{"on":false}}'))
  // The public photography feed uses REST even in dev. Use the bundled photos in this emulator test.
  await page.route(`https://firestore.googleapis.com/v1/projects/${projectId}/**/photography?*`, (route) =>
    route.fulfill({ json: { documents: [] }, headers: { 'Access-Control-Allow-Origin': '*' } }))
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (message) => {
    if (!['warning', 'error'].includes(message.type())) return
    if (/AudioContext was not allowed|Firebase Auth Emulator is intended/.test(message.text())) return
    problems.push(`${message.location().url}: ${message.text()}`)
  })
  return page
}
const marker = (page, id) => page.locator(`.seen-marker[data-seen-id="${id}"]`)
const visibleBadges = (page) => page.locator('.seen-marker:visible')
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('island-seen-v1') ?? '{}'))
const landed = (page) => page.waitForFunction(() => window.exp && !window.exp.tweening && document.querySelector('#loader.gone'))
const cottageReady = (page) => page.waitForFunction(() =>
  document.body.classList.contains('ready') && window.cottage?.rightPanel && window.cottage?.fireside)
const gotoHash = (page, hash) => page.evaluate((value) => { location.hash = value }, hash)
const description = (control) => control.evaluate((node) =>
  (node.getAttribute('aria-describedby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent).join(' '))
const cloudDoc = (uid) => getFirestore(admin).doc(`sites/main/users/${uid}/private/save`)
async function login(page, uid) {
  const token = await getAuth(admin).createCustomToken(uid)
  await page.evaluate(async (customToken) => {
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    window.markerSaveTest = await import('/src/shared/save.ts')
    await signInWithCustomToken(getFirebaseAuth(), customToken)
  }, token)
}
const waitForAccountMarker = (page, id) => page.waitForFunction((markerId) => {
  const saves = window.markerSaveTest
  return saves.getSaveOwner() === 'markers' && saves.isSaveHydrated() && saves.getSave().meta.seen?.[markerId] === 1
}, id)
async function expectStored(page, id) {
  assert.equal((await stored(page))[id], 1, id)
}

try {
  const island = await pageFor()
  await island.goto(`${base}/?time=day`)
  await island.locator('#enter').waitFor()
  assert.equal(await visibleBadges(island).count(), 0, 'the loader has no markers')
  await island.locator('#enter').click()
  await island.waitForFunction(() => window.exp?.tweening)
  assert.equal(await visibleBadges(island).count(), 0, 'the intro flight has no markers')
  const creative = marker(island, 'island:creative')
  const studio = marker(island, 'island:studio')
  await creative.waitFor()
  assert.equal(await studio.isVisible(), false, 'Grove markers are hidden from the overview')
  await island.locator('.hud-nav a[href="#/creative"]').focus()
  assert.match(await description(island.locator('.hud-nav a[href="#/creative"]')), /not tried yet/i)
  await island.keyboard.press('Enter')
  await island.waitForFunction(() => window.exp?.tweening)
  await creative.waitFor({ state: 'hidden' })
  assert.equal(await visibleBadges(island).count(), 0, 'camera flights hide markers')
  await landed(island)
  await studio.waitFor()
  assert.equal(await creative.isVisible(), false)
  await expectStored(island, 'island:creative')
  assert.equal(await marker(island, 'island:windmill').isVisible(), false, 'only nested points are shown at the Grove')
  await island.keyboard.press('Escape')
  await studio.waitFor({ state: 'hidden' })
  await landed(island)
  assert.equal(await creative.isVisible(), false)
  const about = marker(island, 'island:about')
  await about.waitFor()
  await island.locator('.hud-nav a[href="#/about"]').click()
  await island.locator('#panel.open').waitFor()
  await landed(island)
  assert.equal(await about.isVisible(), false)
  assert.equal(await marker(island, 'island:windmill').isVisible(), false, 'only the cottage door belongs in the About view')
  await expectStored(island, 'island:about')
  await gotoHash(island, '#/')
  await island.reload()
  await island.locator('#enter').click()
  await marker(island, 'island:windmill').waitFor()
  assert.equal(await about.isVisible(), false, 'opened things stay cleared on reload')
  const versionState = await island.evaluate(async () => {
    const { seen, markSeen } = await import('/src/shared/seen.ts')
    const before = [seen('island:about', 1), seen('island:about', 2), seen('island:future', 2)]
    markSeen('island:about', 2)
    markSeen('island:about', 1)
    return [...before, seen('island:about', 2), seen('island:about', 3)]
  })
  assert.deepEqual(versionState, [true, false, false, true, false])
  await gotoHash(island, '#/simple')
  await island.locator('#simple').waitFor()
  assert.equal(await visibleBadges(island).count(), 0, 'no projection on the simple page')
  console.log('✓ intro, flight, Grove nesting, panels, keyboard, reload and versioned history')

  const cottage = await pageFor()
  await cottage.clock.install()
  await cottage.goto(`${base}/cottage/?time=night`)
  await cottageReady(cottage)
  await marker(cottage, 'cottage:books').waitFor()
  // the fire, the cat and the window are switched off (task 55): no marker, no hotspot, no keyboard button
  for (const id of ['fire', 'cat', 'window']) {
    assert.equal(await marker(cottage, `cottage:${id}`).count(), 0, `switched-off ${id} must have no marker`)
    assert.equal(await cottage.locator(`#things [data-thing="${id}"]`).count(), 0, `switched-off ${id} must have no button`)
  }
  const bookshelf = cottage.locator('#things [data-thing="books"]')
  await bookshelf.focus()
  assert.match(await description(bookshelf), /not tried yet/i)
  await cottage.keyboard.press('Enter')
  await cottage.locator('#card.open').waitFor()
  await marker(cottage, 'cottage:books').waitFor({ state: 'hidden' })
  assert.equal(await visibleBadges(cottage).count(), 0)
  await expectStored(cottage, 'cottage:books')
  await cottage.keyboard.press('Escape')
  await cottage.waitForFunction(() => document.querySelector('#card').hidden && !window.cottage.flying)
  assert.equal(await marker(cottage, 'cottage:books').isVisible(), false)
  assert.equal(await bookshelf.evaluate((node) => node === document.activeElement), true, 'Escape restores focus')
  const chat = cottage.locator('.fs-reopen')
  const right = cottage.locator('.rp-reopen')
  const bump = (control) => control.evaluate((node) => {
    const active = node.getAnimations({ subtree: true })
    return active.some((a) => a.animationName?.includes('nudge'))
  })
  // Observe animationstart so a short animation is observable even after fast-forwarding.
  await cottage.evaluate(() => {
    window.bumpCounts = { chat: 0, 'right-panel': 0 }
    document.addEventListener('animationstart', ({ animationName, target }) => {
      const control = target.closest('[data-discovery-nudge]')
      if (control && animationName.includes('nudge')) window.bumpCounts[control.dataset.discoveryNudge]++
    })
  })
  await cottage.clock.fastForward(31_000)
  await cottage.waitForFunction(() => window.bumpCounts.chat && window.bumpCounts['right-panel'])
  const counts = () => cottage.evaluate(() => ({ ...window.bumpCounts }))
  const first = await counts()
  assert.ok(first.chat > 0 && first['right-panel'] > 0, `both closed notches nudge: ${JSON.stringify(first)}`)
  await chat.click()
  await cottage.locator('.fs-notch').click()
  await right.click()
  await cottage.locator('.rp-notch').click()
  await expectStored(cottage, 'cottage:chat')
  await expectStored(cottage, 'cottage:right-panel')
  assert.equal(await bump(chat), false)
  assert.equal(await bump(right), false)
  await cottage.clock.fastForward(31_000)
  assert.deepEqual(await counts(), first, 'opening each side stops its nudges')
  console.log('✓ cottage thing, keyboard and both notch nudges stop after opening')

  const phone = await pageFor({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  })
  await phone.goto(`${base}/cottage/?time=day`)
  await cottageReady(phone)
  const staticBadge = visibleBadges(phone).first()
  await staticBadge.waitFor()
  assert.equal(await staticBadge.evaluate((node) => getComputedStyle(node, '::before').animationName), 'none')
  assert.equal(await phone.locator('[data-discovery-nudge]:visible').evaluateAll((nodes) =>
    nodes.every((node) => node.getAnimations({ subtree: true }).length === 0)), true)
  await phone.locator('.fs-mobile-open').tap()
  await phone.waitForFunction(() => window.cottage.fireside.isSheetOpen())
  await staticBadge.waitFor({ state: 'hidden' })
  assert.equal(await visibleBadges(phone).count(), 0)
  await phone.keyboard.press('Escape')
  await phone.waitForFunction(() => !window.cottage.fireside.isSheetOpen())
  await expectStored(phone, 'cottage:chat')
  await phone.evaluate(() => localStorage.setItem('island-settings-v1', JSON.stringify({ hints: false })))
  await phone.reload()
  await cottageReady(phone)
  assert.equal(await visibleBadges(phone).count(), 0, 'markers follow the hints setting')
  console.log('✓ phone sheet, Escape, reduced motion and hints off')

  const account = await pageFor({ reducedMotion: 'reduce' })
  await account.addInitScript(() => localStorage.setItem('island-seen-v1', '{"island:creative":1}'))
  await account.goto(`${base}/?skip&time=day`)
  await landed(account)
  await login(account, 'markers')
  await waitForAccountMarker(account, 'island:creative')
  assert.equal((await cloudDoc('markers').get()).data().save.meta.seen['island:creative'], 1)
  await account.locator('.hud-nav a[href="#/about"]').click()
  await waitForAccountMarker(account, 'island:about')
  assert.equal((await cloudDoc('markers').get()).data().save.meta.seen['island:about'], 1)

  const other = await pageFor({ reducedMotion: 'reduce' })
  await other.goto(`${base}/?skip&time=day`)
  await marker(other, 'island:about').waitFor()
  await login(other, 'markers')
  await waitForAccountMarker(other, 'island:about')
  await marker(other, 'island:about').waitFor({ state: 'hidden' })
  assert.equal(await marker(other, 'island:creative').isVisible(), false)
  assert.deepEqual(await stored(other), {}, 'the account overlay uses the signed-in save in a fresh browser')
  assert.deepEqual(problems, [])
  console.log('✓ account sign-in, use after signing in and fresh-device hydration on Auth and Firestore emulators')
} finally {
  await browser.close()
  await server.close()
  await deleteApp(admin)
}
