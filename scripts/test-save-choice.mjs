import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { createEmptySave, ECONOMY, isBasicallyBlank } from '../src/shared/economy.ts'

const projectId = process.env.GCLOUD_PROJECT
assert.match(projectId ?? '', /^demo-/, 'run inside the Firebase emulators with a demo project')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
Object.assign(process.env, {
  FIREBASE_PROJECT_ID: projectId,
  FIREBASE_NAMESPACE: 'main',
  VITE_FIREBASE_API_KEY: 'demo-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:save-choice',
  VITE_FIRESTORE_NAMESPACE: 'main',
  VITE_USE_FIREBASE_EMULATOR: '1',
})

const admin = initializeApp({ projectId }, 'save-choice')
const auth = getAuth(admin)
const db = getFirestore(admin)
const now = Date.now()
const day = new Date(now).toISOString().slice(0, 10)
const errors = []
const timeout = 40_000
const dialog = 'dialog.save-choice[open]'
const viewports = {
  desktop: { viewport: { width: 1440, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
}
const url = (port) => `http://127.0.0.1:${port}`
const ref = (uid) => db.doc(`sites/main/users/${uid}/private/save`)
const source = (save) => Object.keys(save.fishing.journal).join(',')
const guest = createEmptySave(now - 2 * ECONOMY.dayMs, 'guest')
guest.wallet = { pearls: 52, starlights: 12, earned: { pearls: 52, starlights: 12 } }
guest.fishing.journal.minnow = { first: day, n: 9, best: 8.2 }
guest.fishing.journal.darter = { first: day, n: 3, best: 14.6 }
const cloud = createEmptySave(now - 21 * ECONOMY.dayMs, 'cloud')
cloud.wallet = { pearls: 147, starlights: 34, earned: { pearls: 147, starlights: 34 } }
cloud.fishing.journal.sunscale = { first: day, n: 14, best: 37 }
cloud.fishing.journal.moonkoi = { first: day, n: 4, best: 58 }
cloud.fishing.journal.whiskers = { first: day, n: 2, best: 108.6 }
const priorClaim = `star:test-slot:${day}`
cloud.claims[priorClaim] = now - 60_000
const blank = createEmptySave(now, 'guest')
blank.wallet.starlights = blank.wallet.earned.starlights = ECONOMY.dailyStarlights + ECONOMY.starMaxPerDay * ECONOMY.starStarlights
assert.equal(isBasicallyBlank(blank), true)
assert.equal(isBasicallyBlank(guest), false)
assert.equal(isBasicallyBlank(cloud), false)

async function site(port, root) {
  const vite = await createServer({
    ...(root ? { root: resolve(root), cacheDir: resolve(root, '.vite-test') } : {}),
    server: { host: '127.0.0.1', port, strictPort: true },
  })
  await vite.listen()
  return vite
}

async function seed(uid, account) {
  await auth.createUser({ uid, displayName: 'Island visitor' })
  if (account) await ref(uid).set({ save: account })
  return auth.createCustomToken(uid)
}

async function api(token, body) {
  const response = await fetch(`${url(4866)}/api/save`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: response.status, ...(await response.json()) }
}

function watchConsole(page, route) {
  const watch = (error) => { errors.push(`${route}: ${error}`) }
  page.on('pageerror', watch)
  page.on('console', (msg) => {
    if (['warning', 'error'].includes(msg.type())) watch(`${msg.text()} (${msg.location().url})`)
  })
}

async function visit(browser, route, local, opts = {}) {
  const context = await browser.newContext({
    ...viewports[opts.device ?? 'desktop'], ...(opts.reduced ? { reducedMotion: 'reduce' } : {}),
  })
  const page = await context.newPage()
  page.setDefaultTimeout(timeout)
  watchConsole(page, route)
  // The island's public photography list uses an absolute REST URL.
  // Send the demo project to the local emulator before the island can request it.
  await context.route(`https://firestore.googleapis.com/v1/projects/${projectId}/**`, async (route) => {
    const upstream = new URL(route.request().url())
    const response = await route.fetch({ url: `http://${process.env.FIRESTORE_EMULATOR_HOST}${upstream.pathname}${upstream.search}` })
    await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } })
  })
  // The cottage radio is unrelated to saving. Keep its cross-origin iframe off the emulator page.
  await context.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ body: '', contentType: 'text/javascript' }))
  await context.route('https://www.youtube-nocookie.com/embed/**', (route) => route.fulfill({ body: '', contentType: 'text/html' }))
  await page.goto(`${url(opts.port ?? 4866)}${route}`)
  await page.evaluate(async (save) => {
    const module = await import('/src/shared/save.ts')
    module.getSave()
    const store = JSON.parse(localStorage.getItem(module.SAVE_KEY))
    store.guest.save = save
    localStorage.setItem(module.SAVE_KEY, JSON.stringify(store))
  }, local)
  await waitForAccountUI(page, route)
  return page
}

async function waitForAccountUI(page, route) {
  await page.locator(route.startsWith('/account') ? '[data-auth-in], [data-auth-out]' : '[data-profile-toggle]').waitFor({ state: 'attached' })
}

async function login(page, customToken) {
  return page.evaluate(async (token) => {
    const module = '/src/shared/firebaseAuth.ts'
    const transformed = await fetch(module).then((response) => response.text())
    const sdk = transformed.match(/from ["']([^"']*firebase_auth\.js[^"']*)["']/)?.[1]
    if (!sdk) throw new Error('Could not locate the Vite Auth emulator module')
    const { signInWithCustomToken } = await import(sdk)
    const { getFirebaseAuth } = await import(module)
    return (await signInWithCustomToken(getFirebaseAuth(), token)).user.getIdToken()
  }, customToken)
}

async function waitSaved(page, uid) {
  await page.evaluate(async () => { window.testSave = await import('/src/shared/save.ts') })
  await page.waitForFunction((owner) => {
    let state
    window.testSave.subscribeSaveStatus((current) => { state = current })()
    return window.testSave.getSaveOwner() === owner && state === 'saved'
  }, uid)
}

async function localGuest(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('island-save-v2')).guest.save)
}

async function state(uid) {
  return (await ref(uid).get()).data()
}

async function screenshot(page, name) {
  await page.screenshot({ path: `qa/99/captures/${name}.jpg`, quality: 82, scale: 'css' })
}

const server = await site(4866)
let before
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
  for (const { uid, local, account, expected, imported, hasBackup } of [
    { uid: 'blank-browser', local: blank, account: cloud, expected: cloud },
    { uid: 'blank-account', local: guest, account: null, expected: guest, imported: true },
    { uid: 'nearly-blank-account', local: guest, account: blank, expected: guest, imported: true, hasBackup: true },
    { uid: 'same-save', local: guest, account: guest, expected: guest },
  ]) {
    const token = await seed(uid, account)
    const page = await visit(browser, '/?skip&time=day', local)
    await login(page, token)
    await waitSaved(page, uid)
    assert.equal(await page.locator(dialog).count(), 0, uid)
    assert.equal(source((await state(uid)).save), source(expected), uid)
    if (imported) await page.locator('.save-import-toast').getByText('your progress is saved to your account ✨').waitFor()
    else assert.equal(await page.locator('.save-import-toast').count(), 0, uid)
    const backup = (await state(uid)).backup
    assert.equal(Boolean(backup), Boolean(hasBackup), uid)
    if (backup) {
      const other = await ref(uid).collection('backups').doc(backup.id).get()
      assert.equal(other.data().save.wallet.starlights, blank.wallet.starlights)
    }
    await page.context().close()
  }
  console.log('PASS: blank browser, blank account and identical progress stay quiet, with a toast after import')

  const uid = 'choice-browser'
  const token = await seed(uid, cloud)
  const page = await visit(browser, '/?skip&time=day', guest)
  const idToken = await login(page, token)
  await page.locator(dialog).waitFor()
  assert.match(await page.locator(dialog).ariaSnapshot(), /dialog "choose your progress"/)
  assert.match(await page.locator(dialog).ariaSnapshot(), /Old Whiskers/)
  assert.equal(await page.evaluate(() => document.activeElement.dataset.select), 'browser')
  await page.keyboard.press('Shift+Tab')
  assert.ok(await page.locator('.save-choice-later').evaluate((el) => el === document.activeElement))
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement.dataset.select), 'browser')
  await page.keyboard.press('Escape')
  await waitSaved(page, uid)
  assert.equal(source((await state(uid)).save), source(cloud))
  assert.equal(source(await localGuest(page)), source(guest))
  await page.reload()
  await waitSaved(page, uid)
  assert.equal(await page.locator(dialog).count(), 0)
  const otherTab = await page.context().newPage()
  watchConsole(otherTab, '#/simple')
  await otherTab.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (context, options) {
      return context === 'webgl2' ? null : getContext.call(this, context, options)
    }
  })
  await otherTab.goto(`${url(4866)}/?skip&time=night#/simple`)
  await otherTab.locator('#simple').waitFor()
  await waitSaved(otherTab, uid)
  assert.equal(await otherTab.locator(dialog).count(), 0, 'deferred for this sign-in in another tab')
  await otherTab.close()
  await page.evaluate(async () => (await import('/src/shared/auth.ts')).signOutAccount())
  await page.waitForFunction(() => window.testSave.getSaveOwner() === null)
  await login(page, token)
  await page.locator(dialog).waitFor()
  const beforeChoice = await api(idToken, { op: 'load' })
  await page.locator('[data-select=browser]').click()
  await waitSaved(page, uid)
  assert.equal(source((await state(uid)).save), source(guest))
  assert.equal(source(await localGuest(page)), '')
  const chosen = await api(idToken, { op: 'load' })
  assert.ok(chosen.backup.expiresAt > now + 29 * ECONOMY.dayMs)
  assert.equal(source((await ref(uid).collection('backups').doc(chosen.backup.id).get()).data().save), source(cloud))
  assert.equal((await api(idToken, { op: 'act', branch: beforeChoice.branch, actions: [{ id: 'wrong-branch', type: 'discover', secretId: 'selene' }] })).status, 409)
  assert.equal((await api(idToken, { op: 'restore', revision: beforeChoice.revision, backupId: chosen.backup.id, id: 'stale-restore' })).status, 409)
  const claimRetry = await api(idToken, { op: 'act', branch: chosen.branch,
    actions: [{ id: 'claim-from-other-save', type: 'claim', key: priorClaim }] })
  assert.equal(claimRetry.results[0].error, 'already_claimed')

  await page.goto(`${url(4866)}/account/`)
  await page.locator('#save-backup-switch').click()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'save-backup-cancel')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#save-backup-dialog[open]').count(), 0)
  assert.equal(source((await state(uid)).save), source(guest))
  await page.locator('#save-backup-switch').click()
  await page.locator('#save-backup-confirm').click()
  await page.locator('#save-backup-status').getByText('Switched to your other save.').waitFor()
  const restored = await api(idToken, { op: 'load' })
  assert.equal(source(restored.save), source(cloud))
  assert.equal(source((await ref(uid).collection('backups').doc(chosen.backup.id).get()).data().save), source(guest))
  const duplicate = await api(idToken, { op: 'restore', revision: chosen.revision, backupId: chosen.backup.id, id: restored.decisionId })
  assert.equal(duplicate.revision, restored.revision, 'retry returns the existing decision without switching a second time')
  assert.equal((await api(idToken, { op: 'delete' })).status, 200)
  assert.equal((await ref(uid).collection('backups').get()).empty, true)
  await page.context().close()
  console.log('PASS: Escape preserves both saves, re-sign-in asks again, restore swaps progress, deletion removes backup')

  const cottageUid = 'choice-cottage'
  const cottageToken = await seed(cottageUid, cloud)
  const cottage = await visit(browser, '/cottage/?time=night', guest, { reduced: true })
  const cottageIdToken = await login(cottage, cottageToken)
  await cottage.locator(dialog).waitFor()
  assert.equal(await cottage.locator('.save-choice-calm').count(), 1)
  await cottage.locator('[data-select=account]').click()
  await waitSaved(cottage, cottageUid)
  const kept = await api(cottageIdToken, { op: 'load' })
  assert.equal(source(kept.save), source(cloud))
  assert.equal(source((await ref(cottageUid).collection('backups').doc(kept.backup.id).get()).data().save), source(guest))
  const expired = ref(cottageUid).collection('backups').doc(kept.backup.id)
  await Promise.all([ref(cottageUid).update({ 'backup.expiresAt': now - 1 }), expired.update({ expiresAt: now - 1 })])
  assert.equal((await api(cottageIdToken, { op: 'load' })).backup, null)
  assert.equal((await expired.get()).exists, false)
  assert.equal((await api(cottageIdToken, { op: 'restore', revision: kept.revision, backupId: kept.backup.id, id: 'expired-restore' })).status, 409)
  await cottage.context().close()
  console.log('PASS: cottage keeps the account save and offers the browser backup until expiry')

  if (process.argv.includes('--shots')) {
    await mkdir('qa/99/captures', { recursive: true })
    const root = process.argv.find((arg) => arg.startsWith('--before='))?.slice('--before='.length)
    if (root) before = await site(4867, root)
    for (const phase of before ? ['before', 'after'] : ['after']) {
      for (const surface of ['island', 'cottage', 'account']) {
        for (const device of Object.keys(viewports)) {
          for (const time of ['day', 'night']) {
            const uid = `${phase}-${surface}-${device}-${time}`
            const route = `${surface === 'island' ? '/' : `/${surface}/`}?skip&time=${time}`
            const token = await seed(uid, cloud)
            const page = await visit(browser, route, guest, { device, port: phase === 'before' ? 4867 : 4866 })
            await login(page, token)
            if (phase === 'after') {
              await page.locator(dialog).waitFor()
              if (surface === 'account') {
                await page.locator('[data-select=account]').click()
                await waitSaved(page, uid)
                await page.locator('#save-backup-switch').scrollIntoViewIfNeeded()
              }
            } else {
              await waitSaved(page, uid)
            }
            await page.waitForTimeout(850)
            await screenshot(page, uid)
            if (phase === 'after' && surface === 'account') {
              await page.locator('#save-backup-switch').click()
              await screenshot(page, `${uid}-confirm`)
            }
            if (uid === 'after-island-desktop-day') {
              await page.locator('[data-select=browser]').click()
              const fly = page.locator('.save-choice-flying')
              await fly.waitFor()
              await fly.evaluate((el) => el.getAnimations().forEach((animation) => animation.pause()))
              for (const [i, t] of [0, 160, 280, 410, 530].entries()) {
                await fly.evaluate((el, time) => { el.getAnimations()[0].currentTime = time }, t)
                await screenshot(page, `fly-${i}`)
              }
              await fly.evaluate((el) => el.getAnimations()[0].finish())
            }
            await page.context().close()
          }
        }
      }
    }
  }
  assert.deepEqual(errors, [], 'console warnings and errors')
} finally {
  await browser?.close()
  await before?.close()
  await server.close()
  await db.terminate()
  await deleteApp(admin)
}
