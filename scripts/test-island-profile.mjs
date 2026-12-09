import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithCustomToken } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, terminate } from 'firebase/firestore'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
const projectId = 'demo-island-profile'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'run only through the isolated demo emulator')
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
Object.assign(process.env, { VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`, VITE_FIREBASE_PROJECT_ID: projectId, VITE_FIREBASE_APP_ID: '1:123:web:test', VITE_FIRESTORE_NAMESPACE: 'main', VITE_USE_FIREBASE_EMULATOR: '1' })
const admin = adminApp({ projectId }, 'profile-test')
for (const uid of ['profile-a', 'profile-b']) await adminAuth(admin).createUser({ uid, displayName: uid })
const tokens = Object.fromEntries(await Promise.all(['profile-a', 'profile-b'].map(async (uid) => [uid, await adminAuth(admin).createCustomToken(uid)])))
const server = await createServer({ server: { host: '127.0.0.1', port: 4859, strictPort: true } })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const contexts = [], clients = []
let missingServer
async function pageFor(storageState) {
  const context = await browser.newContext(storageState ? { storageState } : {})
  contexts.push(context)
  const page = await context.newPage()
  await page.goto('http://127.0.0.1:4859/forum/')
  await page.evaluate(async () => { window.records = await import('/src/shared/gameRecords.ts'); window.authModule = await import('/src/shared/auth.ts'); window.sync = await import('/src/shared/profileSync.ts'); window.sync.initProfileSync(window.authModule.subscribeAuth) })
  return page
}
async function login(page, uid) {
  await page.evaluate(async (token) => { const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js'); const { getFirebaseAuth } = await import('/src/shared/firebase.ts'); await signInWithCustomToken(getFirebaseAuth(), token) }, tokens[uid])
  await page.waitForFunction((uid) => window.records.getRecordOwner() === uid && !window.authModule.getAuthState().loading, uid)
}
async function totals(page) { return page.evaluate(() => window.records.getGameRecords()) }
async function waitSaved(page, uid) { await page.waitForFunction((uid) => window.records.pendingContributions(uid).length === 0, uid) }
const payload = { version: 1, chess: { won: 1, lost: 0, drawn: 0 }, fish: { minnow: { n: 1, best: 7, first: '2026-12-08' } } }
try {
  const context = await browser.newContext(); contexts.push(context)
  const page = await context.newPage()
  await page.addInitScript(() => {
    if (!localStorage.getItem('fixture-seeded')) {
      localStorage.setItem('chess-v1', JSON.stringify({ record: { won: 3, lost: 2, drawn: 1 }, history: [], player: 'w', result: null }))
      localStorage.setItem('fishing-v1', JSON.stringify({ caught: { minnow: { n: 2, best: 8, first: '2026-01-02' } } }))
      localStorage.setItem('island-discoveries-v1', JSON.stringify({ found: ['fragrances', 'unknown'] }))
      const prior = { version: 1, chess: { won: 0, lost: 1, drawn: 0 }, fish: {}, secrets: ['selene'] }
      localStorage.setItem('island-game-records-v1', JSON.stringify({ version: 1, accounts: { 'prior-owner': { events: { prior }, pending: ['prior'] } } }))
      localStorage.setItem('fixture-seeded', '1')
    }
  })
  await page.goto('http://127.0.0.1:4859/forum/')
  await page.evaluate(async () => { window.records = await import('/src/shared/gameRecords.ts'); window.authModule = await import('/src/shared/auth.ts'); window.sync = await import('/src/shared/profileSync.ts'); window.sync.initProfileSync(window.authModule.subscribeAuth) })
  assert.equal((await totals(page)).chess.won, 3, 'legacy guest chess is preserved')
  assert.deepEqual((await totals(page)).secrets, ['fragrances'], 'legacy discoveries import into guest records')
  assert.deepEqual(await page.evaluate(() => window.records.pendingContributions('prior-owner')), [{
    id: 'prior', value: { version: 1, chess: { won: 0, lost: 1, drawn: 0 }, fish: {}, secrets: ['selene'] },
  }], 'upgrading the cache preserves other accounts and their unsynced records')
  assert.equal(await page.evaluate(() => window.records.recordDiscovery('fragrances')), false, 'migrated discovery does not create duplicate contribution')
  assert.equal(await page.evaluate(() => window.records.recordDiscovery('lifting')), true, 'new manual discoveries are accepted once')
  assert.equal(await page.evaluate(() => window.records.recordDiscovery('lifting')), false, 'duplicate discovery does not create a contribution')
  assert.deepEqual((await totals(page)).secrets, ['fragrances', 'lifting'], 'local discoveries union with migrated records')
  await page.evaluate(() => { window.records.recordChessResult('won'); window.records.recordFishCatch('minnow', 6) })
  assert.equal((await totals(page)).fish.minnow.n, 3, 'guest play works without sign-in')
  await login(page, 'profile-a'); await waitSaved(page, 'profile-a')
  assert.deepEqual((await totals(page)).chess, { won: 4, lost: 2, drawn: 1 })
  assert.deepEqual((await totals(page)).secrets, ['fragrances', 'lifting'], 'guest manual discoveries migrate to first signed-in account')
  assert.equal(await page.evaluate(() => window.authModule.getAuthState().profile.uid), 'profile-a', 'forum shares the same singleton identity')
  await page.reload()
  await page.evaluate(async () => { window.records = await import('/src/shared/gameRecords.ts'); window.authModule = await import('/src/shared/auth.ts'); window.sync = await import('/src/shared/profileSync.ts'); window.sync.initProfileSync(window.authModule.subscribeAuth) })
  await page.waitForFunction(() => window.records.getRecordOwner() === 'profile-a')
  assert.equal((await totals(page)).chess.won, 4, 'reload does not double-import legacy totals')
  await page.evaluate(() => window.authModule.signOutAccount())
  assert.deepEqual((await totals(page)).chess, { won: 0, lost: 0, drawn: 0 }, 'sign-out hides account totals')
  assert.deepEqual((await totals(page)).secrets, [], 'sign-out hides account discoveries')
  await page.evaluate(() => window.records.recordChessResult('lost'))
  await login(page, 'profile-b'); await waitSaved(page, 'profile-b')
  assert.deepEqual((await totals(page)).chess, { won: 0, lost: 1, drawn: 0 }, 'B receives only the new guest records')
  assert.deepEqual((await totals(page)).fish, {}, 'A fish never migrate into B')
  assert.deepEqual((await totals(page)).secrets, [], 'A discoveries never migrate into B')
  await login(page, 'profile-a')
  assert.equal((await totals(page)).chess.won, 4)
  assert.deepEqual((await totals(page)).secrets, ['fragrances', 'lifting'], 'A retains migrated discoveries')
  const fresh = await pageFor()
  await login(fresh, 'profile-a')
  await fresh.waitForFunction(() => window.records.getGameRecords().chess.won === 4)
  await fresh.evaluate(() => { if (!window.records.recordDiscovery('selene')) throw new Error('expected new cross-device discovery') })
  await waitSaved(fresh, 'profile-a')
  await page.waitForFunction(() => window.records.getGameRecords().secrets.includes('selene'))
  assert.deepEqual((await totals(page)).secrets, ['fragrances', 'lifting', 'selene'], 'secret union syncs across devices')
  await fresh.evaluate(() => { window.records.recordChessResult('drawn'); window.records.recordFishCatch('minnow', 9) })
  await waitSaved(fresh, 'profile-a')
  await page.waitForFunction(() => window.records.getGameRecords().chess.drawn === 2)
  assert.deepEqual((await totals(page)).fish.minnow, { n: 4, best: 9, first: '2026-01-02' }, 'cross-device counts, best, and first date merge')
  await contexts[1].setOffline(true)
  await fresh.evaluate(() => window.records.recordChessResult('won'))
  assert.equal((await totals(fresh)).chess.won, 5, 'offline play updates immediately')
  await contexts[1].setOffline(false)
  await waitSaved(fresh, 'profile-a')
  await page.waitForFunction(() => window.records.getGameRecords().chess.won === 5)
  const storageState = await fresh.context().storageState({ indexedDB: true })
  const restored = await pageFor(storageState)
  await restored.waitForFunction(() => window.records.getRecordOwner() === 'profile-a')
  assert.equal((await totals(restored)).chess.won, 5, 'fresh browser context restores identity and cached records')
  await restored.evaluate(async () => { const { mountIslandProfile } = await import('/src/shared/islandProfile.ts'); const root = document.createElement('div'); root.id = 'profile-fixture'; document.body.append(root); mountIslandProfile(root) })
  await restored.locator('[data-profile-toggle]').click()
  await restored.locator('#island-profile-panel').waitFor({ state: 'visible' })
  assert.equal(await restored.locator('[data-profile-toggle]').getAttribute('aria-expanded'), 'true')
  await restored.locator('[data-profile-toggle]').press('Escape')
  assert.equal(await restored.locator('[data-profile-toggle]').getAttribute('aria-expanded'), 'false')

  await restored.evaluate(() => {
    window.originalSetItem = Storage.prototype.setItem
    Storage.prototype.setItem = function(key, value) { if (key === window.records.RECORDS_KEY) throw new DOMException('Fixture quota full', 'QuotaExceededError'); window.originalSetItem.call(this, key, value) }
    const before = window.records.getGameRecords().chess.lost
    window.records.recordChessResult('lost')
    if (window.records.getGameRecords().chess.lost !== before + 1) throw new Error('Quota failure lost the in-memory record')
    Storage.prototype.setItem = window.originalSetItem
    window.records.recordFishCatch('minnow', 5)
  })
  await waitSaved(restored, 'profile-a')

  // Two fresh browser contexts use the actual page entry points and share only their account.
  const cottage = await pageFor()
  await login(cottage, 'profile-b')
  await cottage.setViewportSize({ width: 320, height: 720 })
  await cottage.emulateMedia({ reducedMotion: 'reduce' })
  await cottage.goto('http://127.0.0.1:4859/cottage/?q=low')
  await cottage.locator('body.ready').waitFor()
  const cottageAccount = cottage.getByRole('button', { name: 'Account for profile-b' })
  await cottageAccount.click()
  await cottage.getByRole('region', { name: 'Island account' }).waitFor()
  const accountBounds = await cottage.locator('#island-profile-panel').boundingBox()
  assert.ok(accountBounds.x >= 0 && accountBounds.x + accountBounds.width <= 320, `account popup fits 320px: ${JSON.stringify(accountBounds)}`)
  await cottageAccount.press('Escape')
  const cottageMenu = cottage.locator('#cottage-menu-btn')
  await cottageMenu.press('ArrowDown')
  const menuBounds = await cottage.getByRole('menu', { name: 'Island navigation' }).boundingBox()
  assert.ok(menuBounds.x >= 0 && menuBounds.x + menuBounds.width <= 320, `menu fits 320px: ${JSON.stringify(menuBounds)}`)
  assert.equal(await cottage.getByRole('menuitem', { name: 'about', exact: true }).evaluate(el => el === document.activeElement), true)
  assert.equal(await cottage.getByRole('menuitem', { name: 'settings' }).getAttribute('href'), '/#/settings')
  await cottage.keyboard.press('Escape')
  assert.equal(await cottageMenu.getAttribute('aria-expanded'), 'false')
  assert.equal(await cottageMenu.evaluate(el => el === document.activeElement), true)

  const island = await pageFor()
  await login(island, 'profile-b')
  await island.emulateMedia({ reducedMotion: 'reduce' })
  await island.goto('http://127.0.0.1:4859/?skip&q=low#/about')
  await island.getByRole('button', { name: 'Account for profile-b' }).waitFor()
  const islandCount = island.locator('#menu-secrets strong')
  await islandCount.filter({ hasText: /^0 \/ 5$/ }).waitFor({ state: 'attached' })
  await cottage.locator('#things button[data-thing="fragrances"]').press('Enter')
  await islandCount.filter({ hasText: /^1 \/ 5$/ }).waitFor({ state: 'attached' })
  await cottage.getByRole('button', { name: 'Secrets found: 1 of 5. View list' }).click()
  await cottage.getByRole('heading', { name: 'Secrets (1 / 5)' }).waitFor()
  await island.evaluate(async () => (await import('/src/shared/discoveries.ts')).markDiscovered('selene'))
  await cottage.getByRole('heading', { name: 'Secrets (2 / 5)' }).waitFor()
  await cottage.locator('.disc-list .found').filter({ hasText: 'Selene on the swing' }).waitFor()

  // A pre-upgrade tab can keep writing the old v1 storage key after a newer tab has
  // loaded the complete account records. Its stale snapshot may omit discoveries.
  await island.evaluate(async () => {
    const records = window.records = await import('/src/shared/gameRecords.ts')
    records.recordDiscovery('lifting')
    records.recordChessResult('won')
    records.recordFishCatch('whiskers', 12)
  })
  await waitSaved(island, 'profile-b')
  await islandCount.filter({ hasText: /^5 \/ 5$/ }).waitFor({ state: 'attached' })
  await cottage.getByRole('heading', { name: 'Secrets (5 / 5)' }).waitFor()

  const staleWriter = await island.context().newPage()
  await staleWriter.goto('http://127.0.0.1:4859/privacy/')
  await island.evaluate(() => {
    window.legacyStorageEvent = false
    window.addEventListener('storage', (event) => {
      if (event.key === 'island-game-records-v1') window.legacyStorageEvent = true
    })
  })
  const staleSnapshot = await island.evaluate(async () => {
    const records = await import('/src/shared/gameRecords.ts')
    const snapshot = JSON.parse(localStorage.getItem(records.RECORDS_KEY))
    const bucket = snapshot.accounts['profile-b']
    for (const event of Object.values(bucket.events)) delete event.secrets
    snapshot.version = 1
    return JSON.stringify(snapshot)
  })
  await staleWriter.evaluate((snapshot) => localStorage.setItem('island-game-records-v1', snapshot), staleSnapshot)
  await island.waitForFunction(() => window.legacyStorageEvent)
  assert.equal((await totals(island)).secrets.length, 3, 'an old v1 writer cannot replace current discoveries')
  await islandCount.filter({ hasText: /^5 \/ 5$/ }).waitFor({ state: 'attached' })
  await cottage.getByRole('heading', { name: 'Secrets (5 / 5)' }).waitFor()

  const { key, snapshot, first } = await island.evaluate(() => {
    const key = window.records.RECORDS_KEY
    const snapshot = JSON.parse(localStorage.getItem(key))
    const bucket = snapshot.accounts['profile-b']
    for (const [id, event] of Object.entries(bucket.events)) if (event.secrets) delete bucket.events[id]
    return { key, snapshot, first: window.records.getGameRecords().fish.whiskers.first }
  })
  await staleWriter.evaluate(({ key, snapshot }) => localStorage.setItem(key, JSON.stringify(snapshot)), { key, snapshot })
  await island.waitForFunction(() => {
    const cache = JSON.parse(localStorage.getItem(window.records.RECORDS_KEY))
    return Object.values(cache.accounts['profile-b'].events).filter(event => event.secrets).length === 3
  })
  assert.equal((await totals(island)).secrets.length, 3, 'a concurrent smaller snapshot cannot drop immutable account records')
  await island.evaluate(async () => (await import('/src/shared/gameRecords.ts')).recordFishCatch('whiskers', 14))
  await waitSaved(island, 'profile-b')
  assert.deepEqual((await totals(island)).fish.whiskers, { n: 2, best: 14, first }, 'new records still update after stale writes')
  await staleWriter.close()
  console.log('PASS: actual cottage and island pages sync both ways; stale v1 writes cannot erase discoveries; new records still sync; cottage account and keyboard menu fit a 320px viewport')

  // A fresh config-free origin still permits guest play and clearly explains unavailable sign-in.
  const firebaseEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith('VITE_FIREBASE_')))
  for (const key of Object.keys(firebaseEnv)) delete process.env[key]
  missingServer = await createServer({ envDir: '/tmp/island-profile-no-env-files', server: { host: '127.0.0.1', port: 4860, strictPort: true } })
  Object.assign(process.env, firebaseEnv)
  await missingServer.listen()
  const missingContext = await browser.newContext(); contexts.push(missingContext)
  const missing = await missingContext.newPage()
  await missing.goto('http://127.0.0.1:4860/account/')
  await missing.evaluate(async () => {
    const records = await import('/src/shared/gameRecords.ts')
    const auth = await import('/src/shared/auth.ts')
    if (auth.getAuthState().configured) throw new Error('Expected missing config fixture')
    records.recordChessResult('won')
    records.recordFishCatch('minnow', 7)
    if (records.getGameRecords().chess.won !== 1 || records.getGameRecords().fish.minnow.n !== 1) throw new Error('Guest play requires config')
    const { mountIslandProfile } = await import('/src/shared/islandProfile.ts')
    const root = document.createElement('div'); root.id = 'missing-profile'; document.body.append(root); mountIslandProfile(root)
  })
  await missing.evaluate(async () => {
    const { ChessGame, loadRecord } = await import('/src/chess/game.ts')
    const { FISH, record, loadJournal } = await import('/src/fishing/fish.ts')
    const game = new ChessGame()
    game.open()
    game.g.load('7k/6Q1/5K2/8/8/8/8/8 b - - 0 1')
    game.finish()
    if (loadRecord().won !== 2) throw new Error('Chess completion did not reach profile records')
    game.close()
    const caught = record(FISH[0], 8)
    if (!caught.isBest || loadJournal().minnow.n !== 2 || loadJournal().minnow.best !== 8) throw new Error('Fishing catch did not reach profile journal')
  })
  await missing.locator('[data-profile-toggle]').click()
  assert.match(await missing.locator('#island-profile-panel').textContent(), /Sign-in is unavailable/)
  assert.equal(await missing.locator('[data-profile-auth]').isDisabled(), true)

  async function client(uid) {
    const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo' }, `rules-${uid || 'guest'}`)
    const auth = getAuth(app); connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    const db = getFirestore(app); connectFirestoreEmulator(db, '127.0.0.1', 8080)
    if (uid) await signInWithCustomToken(auth, tokens[uid])
    clients.push({ app, db }); return db
  }
  const [a, b, guest] = await Promise.all([client('profile-a'), client('profile-b'), client(null)])
  const path = 'sites/main/users/profile-a/gameRecords/rules-fixture'
  await setDoc(doc(a, path), payload)
  assert.equal((await getDoc(doc(a, path))).exists(), true)
  assert.ok((await getDocs(collection(a, 'sites/main/users/profile-a/gameRecords'))).size > 0)
  for (const other of [b, guest]) {
    await assert.rejects(getDoc(doc(other, path)), /permission-denied|permissions/i)
    await assert.rejects(getDocs(collection(other, 'sites/main/users/profile-a/gameRecords')), /permission-denied|permissions/i)
    await assert.rejects(setDoc(doc(other, 'sites/main/users/profile-a/gameRecords/foreign-write'), payload), /permission-denied|permissions/i)
    await assert.rejects(deleteDoc(doc(other, path)), /permission-denied|permissions/i)
  }
  await assert.rejects(updateDoc(doc(a, path), { 'chess.won': 999 }), /permission-denied|permissions/i)
  const secretPayload = { ...payload, secrets: ['fragrances', 'lifting', 'selene'] }
  await setDoc(doc(a, 'sites/main/users/profile-a/gameRecords/valid-secrets'), secretPayload)
  assert.equal((await getDoc(doc(a, 'sites/main/users/profile-a/gameRecords/valid-secrets'))).exists(), true, 'known bounded secret lists are valid')
  for (const [index, secrets] of [[0, 'selene'], [1, ['unknown']], [2, ['fragrances', 'lifting', 'selene', 'extra']]]) {
    await assert.rejects(setDoc(doc(a, `sites/main/users/profile-a/gameRecords/invalid-secrets-${index}`), { ...payload, secrets }), /permission-denied|permissions/i)
  }
  for (const [index, invalid] of [
    { ...payload, extra: 'pollution' }, { version: 1, chess: payload.chess },
    { ...payload, chess: { ...payload.chess, won: -1 } }, { ...payload, chess: { ...payload.chess, won: 1.5 } },
    { ...payload, chess: { ...payload.chess, won: 1000001 } }, { ...payload, fish: { unknown: payload.fish.minnow } },
    { ...payload, fish: { minnow: { ...payload.fish.minnow, n: '1' } } },
    { ...payload, fish: { minnow: { ...payload.fish.minnow, best: -7 } } },
    { ...payload, fish: { minnow: { ...payload.fish.minnow, first: 'bad-date' } } },
    { ...payload, fish: { minnow: { ...payload.fish.minnow, arbitrary: true } } },
  ].entries()) await assert.rejects(setDoc(doc(a, `sites/main/users/profile-a/gameRecords/invalid-${index}`), invalid), /permission-denied|permissions/i)
  await assert.rejects(setDoc(doc(b, 'sites/main/users/profile-b'), { uid: 'profile-b', role: 'admin' }), /permission-denied|permissions/i)
  await deleteDoc(doc(a, path))
  await page.evaluate(async () => { await window.authModule.deleteMyAccountData() })
  assert.equal((await totals(page)).chess.won, 0, 'explicit account deletion clears local game cache')
  await assert.rejects(adminAuth(admin).getUser('profile-a'), /no user record|not found/i)

  console.log('PASS: guest/legacy migration; manual discovery migration and union; reload and fresh-context persistence; shared forum auth; A/B isolation; cross-device totals; offline retry; HUD keyboard; missing config; storage quota fallback; real chess/fish record hooks; account deletion; owner CRUD and adversarial rule denials')
} finally {
  await Promise.all(contexts.map((context) => context.close()))
  await browser.close(); await server.close(); await missingServer?.close()
  for (const { db, app } of clients) { await terminate(db); await deleteApp(app) }
  await deleteAdminApp(admin)
}
