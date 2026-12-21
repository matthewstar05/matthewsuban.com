import { dailyStarSpots } from '../src/world/collectiblesData.ts'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithCustomToken } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, doc, getDoc, setDoc, deleteDoc, terminate } from 'firebase/firestore'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { getFirestore as adminFirestore } from 'firebase-admin/firestore'
import {
  ECONOMY,
  applyAction,
  createEmptyActivity,
  createEmptySave,
  fishMaxSellPrice,
  fishSellPrice,
  importGuestSave,
  pruneClaims,
} from '../src/shared/economy.ts'

const projectId = process.env.GCLOUD_PROJECT || 'demo-save'
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST
assert.match(projectId, /^demo-/, 'run only through an isolated demo emulator project')
assert.equal(firestoreHost, '127.0.0.1:8080', 'expected Firestore emulator on 127.0.0.1:8080')
assert.equal(authHost, '127.0.0.1:9099', 'expected Auth emulator on 127.0.0.1:9099')

process.env.FIREBASE_PROJECT_ID = projectId
Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'demo-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:test',
  VITE_FIRESTORE_NAMESPACE: 'main',
  VITE_USE_FIREBASE_EMULATOR: '1',
})

// ------------------------------------------------------------------ 1. Pure reducer unit tests
{
  const t0 = Date.UTC(2026, 11, 19, 12, 0, 0)
  const day0 = '2026-12-19'
  const day1 = '2026-12-20'
  const save0 = createEmptySave(t0, 'guest')
  const act0 = createEmptyActivity()

  // Catch: valid, immutability, unknown fish, bad sizes, cooldown, hourly cap, inventory cap
  const c1 = applyAction(save0, { id: 'c1', type: 'catch', fishId: 'minnow', size: 7.5 }, t0, act0)
  assert.equal(c1.ok, true)
  assert.equal(Object.keys(save0.fishing.journal).length, 0, 'reducer does not mutate input save')
  assert.equal(c1.save.fishing.journal.minnow.n, 1)
  assert.equal(c1.save.fishing.journal.minnow.best, 7.5)
  assert.equal(c1.save.fishing.inventory.length, 1)

  for (const badFish of ['unknown', '', '__proto__', 'constructor']) {
    const r = applyAction(save0, { id: 'bf', type: 'catch', fishId: badFish, size: 5 }, t0, act0)
    assert.equal(r.ok, false)
    assert.equal(r.error, 'unknown_fish')
  }
  for (const badSize of [0, -1, 3.9, 9.1, NaN, Infinity, -Infinity, 1e12, '7']) {
    const r = applyAction(save0, { id: 'bs', type: 'catch', fishId: 'minnow', size: badSize }, t0, act0)
    assert.equal(r.ok, false)
    assert.equal(r.error, 'invalid_fish_size')
  }
  assert.equal(applyAction(c1.save, { id: 'c2', type: 'catch', fishId: 'minnow', size: 6 }, t0 + ECONOMY.catchMinIntervalMs - 1, c1.activity).error, 'catch_too_fast')
  const c2 = applyAction(c1.save, { id: 'c2', type: 'catch', fishId: 'minnow', size: 6 }, t0 + ECONOMY.catchMinIntervalMs, c1.activity)
  assert.equal(c2.ok, true)

  // Hourly catch cap & inventory cap (200)
  let sCap = createEmptySave(t0, 'guest')
  let aCap = createEmptyActivity()
  for (let i = 0; i < ECONOMY.catchMaxPerHour; i++) {
    const r = applyAction(sCap, { id: `hc-${i}`, type: 'catch', fishId: 'minnow', size: 5 }, t0 + i * 5000, aCap)
    assert.equal(r.ok, true)
    sCap = r.save; aCap = r.activity
  }
  assert.equal(
    applyAction(sCap, { id: 'hc-over', type: 'catch', fishId: 'minnow', size: 5 }, t0 + ECONOMY.catchMaxPerHour * 5000, aCap).error,
    'catch_rate_limit',
  )
  // After an hour passes, catches resume, and inventory never exceeds cap.
  let sInv = sCap
  let aInv = aCap
  for (let i = 0; i < 100; i++) {
    const r = applyAction(sInv, { id: `inv-${i}`, type: 'catch', fishId: 'perch', size: 15 }, t0 + ECONOMY.hourMs + 10_000 + i * 5000, aInv)
    assert.equal(r.ok, true)
    sInv = r.save; aInv = r.activity
  }
  assert.equal(sInv.fishing.inventory.length, ECONOMY.inventoryCap)
  assert.equal(sInv.fishing.stats.catches, ECONOMY.catchMaxPerHour + 100)

  // Sell, buy, equip
  assert.equal(applyAction(c1.save, { id: 's0', type: 'sell', itemId: 'nope' }, t0, c1.activity).error, 'item_not_found')
  assert.equal(applyAction(c1.save, { id: 'b0', type: 'buy', itemId: 'bait:basic', qty: 1 }, t0, c1.activity).error, 'insufficient_funds')
  for (const badQty of [0, -1, 1.5, NaN, Infinity, 100, 1e9]) {
    assert.equal(applyAction(c1.save, { id: 'bq', type: 'buy', itemId: 'bait:basic', qty: badQty }, t0, c1.activity).error, 'invalid_quantity')
  }
  assert.equal(applyAction(c1.save, { id: 'bu', type: 'buy', itemId: 'rod:fake', qty: 1 }, t0, c1.activity).error, 'unknown_item')
  assert.equal(applyAction(c1.save, { id: 'eq0', type: 'equip', slot: 'bait', itemId: 'bait:basic' }, t0, c1.activity).error, 'item_not_owned')
  const sold = applyAction(c1.save, { id: 's1', type: 'sell', itemId: 'c1' }, t0 + 1000, c1.activity)
  assert.equal(sold.ok, true)
  const expectedMinnowPrice = fishSellPrice('minnow', 7.5)
  assert.equal(sold.save.wallet.pearls, expectedMinnowPrice)
  assert.equal(sold.save.wallet.earned.pearls, expectedMinnowPrice)
  assert.equal(sold.save.fishing.inventory.length, 0)
  // Selling same fish again fails
  assert.equal(applyAction(sold.save, { id: 's2', type: 'sell', itemId: 'c1' }, t0 + 2000, sold.activity).error, 'item_not_found')

  // Buy with sufficient pearls & equip
  const richSave = { ...sold.save, wallet: { pearls: 50, starlights: 0, earned: { pearls: 50, starlights: 0 } } }
  const bought = applyAction(richSave, { id: 'buy1', type: 'buy', itemId: 'bait:basic', qty: 2 }, t0 + 3000, sold.activity)
  assert.equal(bought.ok, true)
  assert.equal(bought.save.wallet.pearls, 0)
  assert.equal(bought.save.fishing.gear['bait:basic'], 2)
  const equipped = applyAction(bought.save, { id: 'eq1', type: 'equip', slot: 'bait', itemId: 'bait:basic' }, t0 + 4000, bought.activity)
  assert.equal(equipped.ok, true)
  assert.equal(equipped.save.fishing.gear['equipped:bait'], 'bait:basic')
  const defaultEquip = applyAction(equipped.save, { id: 'eq2', type: 'equip', slot: 'rod', itemId: 'starter' }, t0 + 5000, equipped.activity)
  assert.equal(defaultEquip.ok, true)

  // Daily & star claims
  const d1 = applyAction(save0, { id: 'd1', type: 'claim', key: `daily:${day0}` }, t0, act0)
  assert.equal(d1.ok, true)
  assert.equal(d1.save.wallet.starlights, ECONOMY.dailyStarlights)
  assert.equal(applyAction(d1.save, { id: 'd1b', type: 'claim', key: `daily:${day0}` }, t0 + 1000, d1.activity).error, 'already_claimed')
  assert.equal(applyAction(d1.save, { id: 'd2', type: 'claim', key: `daily:${day1}` }, t0 + ECONOMY.dailyMinIntervalMs - 1, d1.activity).error, 'claim_cooldown')
  const d2 = applyAction(d1.save, { id: 'd2ok', type: 'claim', key: `daily:${day1}` }, t0 + ECONOMY.dailyMinIntervalMs, d1.activity)
  assert.equal(d2.ok, true)
  assert.equal(applyAction(save0, { id: 'dfut', type: 'claim', key: 'daily:2099-01-01' }, t0, act0).error, 'claim_window')
  assert.equal(applyAction(save0, { id: 'dbad', type: 'claim', key: 'daily:2026-02-31' }, t0, act0).error, 'unknown_claim')
  assert.equal(applyAction(save0, { id: 'dbog', type: 'claim', key: 'bonus:free' }, t0, act0).error, 'unknown_claim')

  // Star claims: selected slots only, once per pinned day
  let sStar = save0
  let aStar = act0
  for (let i = 0; i < ECONOMY.starMaxPerDay; i++) {
    const r = applyAction(sStar, { id: `st-${i}`, type: 'claim', key: `star:${dailyStarSpots(day0)[i].slot}:${day0}` }, t0 + i * 1000, aStar)
    assert.equal(r.ok, true)
    sStar = r.save; aStar = r.activity
  }
  assert.equal(applyAction(sStar, { id: 'st-dup', type: 'claim', key: `star:${dailyStarSpots(day0)[0].slot}:${day0}` }, t0 + 60_000, aStar).error, 'already_claimed')
  assert.equal(applyAction(sStar, { id: 'st-over', type: 'claim', key: `star:spot-extra:${day0}` }, t0 + 60_000, aStar).error, 'unknown_claim')

  // Chess cooldown & hourly limit
  const ch1 = applyAction(save0, { id: 'ch1', type: 'chessResult', result: 'won' }, t0, act0)
  assert.equal(ch1.ok, true)
  assert.equal(applyAction(ch1.save, { id: 'ch2', type: 'chessResult', result: 'won' }, t0 + ECONOMY.chessMinIntervalMs - 1, ch1.activity).error, 'chess_too_fast')
  let sCh = ch1.save
  let aCh = ch1.activity
  for (let i = 1; i < ECONOMY.chessMaxPerHour; i++) {
    const r = applyAction(sCh, { id: `ch-${i}`, type: 'chessResult', result: 'drawn' }, t0 + i * 60_000, aCh)
    assert.equal(r.ok, true)
    sCh = r.save; aCh = r.activity
  }
  assert.equal(applyAction(sCh, { id: 'ch-over', type: 'chessResult', result: 'lost' }, t0 + ECONOMY.chessMaxPerHour * 60_000, aCh).error, 'chess_rate_limit')

  // Prune claims
  const manyClaims = {}
  for (let i = 0; i < 450; i++) manyClaims[`star:s:${i}`] = t0 - i * 1000
  manyClaims['daily:old'] = t0 - ECONOMY.claimRetentionMs - 1000
  const pruned = pruneClaims(manyClaims, t0)
  assert.equal(Object.hasOwn(pruned, 'daily:old'), false)
  assert.equal(Object.keys(pruned).length, ECONOMY.maxClaimKeys)

  // Guest import clamping + inventory smuggling guard
  const guestRaw = createEmptySave(t0 - 2 * ECONOMY.dayMs, 'guest')
  guestRaw.fishing.journal.minnow = { n: 2, best: 8, first: day0 }
  guestRaw.fishing.inventory = [
    { id: 'smuggle-1', fishId: 'whiskers', size: 100, caughtAt: t0 },
    { id: 'ok-1', fishId: 'minnow', size: 8, caughtAt: t0 },
    { id: 'ok-2', fishId: 'minnow', size: 7, caughtAt: t0 },
    { id: 'ok-3', fishId: 'minnow', size: 6, caughtAt: t0 },
  ]
  guestRaw.wallet = { pearls: 10_000, starlights: 999, earned: { pearls: 10_000, starlights: 999 } }
  const imp = importGuestSave(createEmptySave(t0, 'cloud'), guestRaw, t0)
  assert.equal(imp.ok, true)
  assert.equal(imp.clamped, true)
  assert.equal(imp.save.wallet.pearls, 2 * fishMaxSellPrice('minnow'), 'pearls clamped to max catch sell value')
  assert.equal(imp.save.wallet.starlights, 2 * ECONOMY.dailyStarlightsMax, 'starlights clamped to daily max * days')
  assert.equal(imp.save.fishing.inventory.length, 2, 'inventory smuggling rejected and capped at journal.n')
  assert.ok(imp.save.fishing.inventory.every((i) => i.fishId === 'minnow'))
  assert.ok(imp.save.meta.importClamp, 'import clamp recorded in meta')

  // Backdated createdAt (e.g. 1970) cannot mint decades of starlights
  const backdated = createEmptySave(1000, 'guest')
  backdated.wallet = { pearls: -5, starlights: 1e12, earned: { pearls: 0, starlights: 1e12 } }
  const impBack = importGuestSave(createEmptySave(t0, 'cloud'), backdated, t0)
  assert.equal(impBack.ok, true)
  assert.equal(impBack.save.wallet.pearls, 0)
  assert.equal(impBack.save.wallet.starlights, ECONOMY.dailyStarlightsMax, 'invalid pre-site createdAt resets to now (1 day)')

  console.log('PASS: pure economy reducer, caps, cooldowns, pruning, and import clamping unit tests')
}

// ------------------------------------------------------------------ 2. Static bundle check (zero Firebase on island first load)
if (fs.existsSync('dist/index.html')) {
  const html = fs.readFileSync('dist/index.html', 'utf8')
  const entry = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1].slice(1))
  const seen = new Set()
  const queue = [...entry]
  while (queue.length) {
    const file = queue.shift()
    if (seen.has(file)) continue
    seen.add(file)
    const code = fs.readFileSync(path.join('dist', file), 'utf8')
    for (const m of code.matchAll(/(?:from|import)\s*"\.\/([^"]+\.js)"/g)) queue.push(`assets/${m[1]}`)
    // the entry only boots; the island itself is its one dynamic `main` chunk (task 119)
    if (entry.includes(file)) for (const m of code.matchAll(/import\([`"]\.\/(main-[^`"]+\.js)[`"]\)/g)) queue.push(`assets/${m[1]}`)
  }
  const sdkChunks = [...seen].filter((file) => /firebase|index\.esm/i.test(file))
  assert.deepEqual(sdkChunks, [], `island static entry must not include Firebase SDK chunks: ${sdkChunks.join(', ')}`)
  const saveChunk = [...seen].find((file) => /assets\/save-/.test(file))
  assert.ok(saveChunk, 'expected save chunk in island static graph')
  assert.equal(/firebase|firestore/i.test(fs.readFileSync(path.join('dist', saveChunk), 'utf8')), false, 'save chunk is Firebase-free')
  console.log(`PASS: production island entry has zero Firebase SDK modules (${seen.size} static chunks)`)
}

// ------------------------------------------------------------------ 3. Emulator + API + browser tests
const admin = adminApp({ projectId }, 'save-test')
const auth = adminAuth(admin)
const db = adminFirestore(admin)
const networkFetch = globalThis.fetch

async function createUserAndIdToken(uid) {
  const email = `${uid}@example.test`
  const password = 'emulator-only-password'
  await auth.createUser({ uid, email, password, displayName: uid })
  const customToken = await auth.createCustomToken(uid)
  const resp = await networkFetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  )
  assert.equal(resp.status, 200)
  const { idToken } = await resp.json()
  return { uid, customToken, idToken }
}

const server = await createServer({ server: { host: '127.0.0.1', port: 4862, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const contexts = []
const clients = []
let missingServer
let previewServer

async function api(baseUrl, body, token, rawBody) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const resp = await networkFetch(new URL('/api/save', baseUrl), {
    method: 'POST',
    headers,
    body: rawBody !== undefined ? rawBody : JSON.stringify(body),
  })
  const data = await resp.json().catch(() => ({}))
  return { status: resp.status, data }
}

async function pageFor(storageState) {
  const context = await browser.newContext(storageState ? { storageState } : {})
  contexts.push(context)
  const page = await context.newPage()
  await page.goto('http://127.0.0.1:4862/forum/')
  await page.evaluate(async () => {
    window.save = await import('/src/shared/save.ts')
    window.authModule = await import('/src/shared/auth.ts')
    window.save.initSaveSync(window.authModule.subscribeAuth)
  })
  return page
}

async function login(page, customToken, uid) {
  await page.evaluate(async (token) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebase.ts')
    await signInWithCustomToken(getFirebaseAuth(), token)
  }, customToken)
  await page.waitForFunction((target) => window.save.getSaveOwner() === target && !window.authModule.getAuthState().loading, uid)
  await page.evaluate(() => window.save.syncNow({ reload: true }))
}

try {
  await server.listen()
  const baseUrl = 'http://127.0.0.1:4862'
  const [userA, userB, apiUser, rateUser, revokedUser, legacyUser] = await Promise.all([
    createUserAndIdToken('save-a'),
    createUserAndIdToken('save-b'),
    createUserAndIdToken('save-api'),
    createUserAndIdToken('save-rate'),
    createUserAndIdToken('save-revoked'),
    createUserAndIdToken('save-legacy'),
  ])

  // Seed legacy Firestore gameRecords for legacyUser before its first v2 load.
  await db.doc('sites/main/users/save-legacy/gameRecords/rec-1').set({
    version: 1,
    chess: { won: 2, lost: 1, drawn: 0 },
    fish: { minnow: { n: 3, best: 7.5, first: '2026-06-01' } },
    secrets: ['fragrances'],
  })
  const legLoad = await api(baseUrl, { op: 'load' }, legacyUser.idToken)
  assert.equal(legLoad.status, 200)
  assert.equal(legLoad.data.save.meta.migratedFromGameRecords, true)
  assert.deepEqual(legLoad.data.save.chess, { won: 2, lost: 1, drawn: 0 })
  assert.deepEqual(legLoad.data.save.fishing.journal.minnow, { n: 3, best: 7.5, first: '2026-06-01' })
  assert.deepEqual(legLoad.data.save.secrets, ['fragrances'])

  // Auth & HTTP validation refusals
  assert.equal((await networkFetch(`${baseUrl}/api/save`)).status, 405, 'GET is rejected with 405')
  assert.equal((await api(baseUrl, { op: 'load' })).status, 401, 'missing token rejected')
  assert.equal((await api(baseUrl, { op: 'load' }, 'not-a-jwt')).status, 401, 'malformed token rejected')
  // Fake expired token with plausible JWT structure
  const expPayload = Buffer.from(JSON.stringify({ iss: `https://securetoken.google.com/${projectId}`, aud: projectId, sub: 'save-api', exp: 1000, iat: 900 })).toString('base64url')
  assert.equal((await api(baseUrl, { op: 'load' }, `eyJhbGciOiJSUzI1NiJ9.${expPayload}.sig`)).status, 401, 'expired token rejected')
  // Revoked token rejected (checkRevoked = true); wait past the token's issuance second so validSince > auth_time.
  await new Promise((resolve) => setTimeout(resolve, 1100))
  await auth.revokeRefreshTokens(revokedUser.uid)
  assert.equal((await api(baseUrl, { op: 'load' }, revokedUser.idToken)).status, 401, 'revoked token rejected')
  // Cross-uid attempt rejected
  assert.equal((await api(baseUrl, { op: 'load', uid: userB.uid }, apiUser.idToken)).status, 403, 'another user uid rejected')
  assert.equal((await api(baseUrl, { op: 'nope' }, apiUser.idToken)).status, 400, 'unknown op rejected')
  assert.equal((await api(baseUrl, null, apiUser.idToken, '{bad')).status, 400, 'invalid JSON rejected')
  assert.equal((await api(baseUrl, null, apiUser.idToken, 'x'.repeat(ECONOMY.maxRequestBytes + 10))).status, 413, 'oversized request rejected')

  // Server action checks via real POST /api/save
  const nowDate = new Date()
  const today = nowDate.toISOString().slice(0, 10)
  const tomorrow = new Date(nowDate.getTime() + 86_400_000).toISOString().slice(0, 10)
  const badBatch = await api(baseUrl, {
    op: 'act',
    actions: [
      { id: 'f1', type: 'catch', fishId: 'minnow', size: 99 },
      { id: 'f2', type: 'catch', fishId: 'minnow', size: -3 },
      { id: 'f3', type: 'catch', fishId: 'minnow', size: null }, // JSON representation of NaN
      { id: 'f4', type: 'catch', fishId: 'minnow', size: 1e15 },
      { id: 'f5', type: 'catch', fishId: 'kraken', size: 10 },
      { id: 'b1', type: 'buy', itemId: 'bait:basic', qty: 1 },
      { id: 'b2', type: 'buy', itemId: 'bait:basic', qty: -2 },
      { id: 'b3', type: 'buy', itemId: 'bait:basic', qty: 1e9 },
    ],
  }, apiUser.idToken)
  assert.equal(badBatch.status, 200)
  assert.deepEqual(
    badBatch.data.results.map((r) => [r.id, r.status, r.error]),
    [
      ['f1', 'rejected', 'invalid_fish_size'],
      ['f2', 'rejected', 'invalid_fish_size'],
      ['f3', 'rejected', 'invalid_fish_size'],
      ['f4', 'rejected', 'invalid_fish_size'],
      ['f5', 'rejected', 'unknown_fish'],
      ['b1', 'rejected', 'insufficient_funds'],
      ['b2', 'rejected', 'invalid_quantity'],
      ['b3', 'rejected', 'invalid_quantity'],
    ],
  )

  // Daily claim + timezone change attempt, star claim + reload attempt, catch/chess speed, repeated action id
  const okActions = await api(baseUrl, {
    op: 'act',
    actions: [
      { id: 'api-d1', type: 'claim', key: `daily:${today}` },
      { id: 'api-d2', type: 'claim', key: `daily:${tomorrow}` },
      { id: 'api-st1', type: 'claim', key: `star:${dailyStarSpots(today)[0].slot}:${today}` },
      { id: 'api-c1', type: 'catch', fishId: 'whiskers', size: 100 },
      { id: 'api-c2', type: 'catch', fishId: 'minnow', size: 6 },
      { id: 'api-ch1', type: 'chessResult', result: 'won' },
      { id: 'api-ch2', type: 'chessResult', result: 'won' },
    ],
  }, apiUser.idToken)
  assert.deepEqual(
    okActions.data.results.map((r) => [r.id, r.status, r.error ?? null]),
    [
      ['api-d1', 'applied', null],
      ['api-d2', 'rejected', 'claim_cooldown'],
      ['api-st1', 'applied', null],
      ['api-c1', 'applied', null],
      ['api-c2', 'rejected', 'catch_too_fast'],
      ['api-ch1', 'applied', null],
      ['api-ch2', 'rejected', 'chess_too_fast'],
    ],
  )
  // Reload then try collecting the same star again & replaying an already-applied action id
  await api(baseUrl, { op: 'load' }, apiUser.idToken)
  const retry = await api(baseUrl, {
    op: 'act',
    actions: [
      { id: 'api-c1', type: 'catch', fishId: 'whiskers', size: 100 },
      { id: 'api-st-again', type: 'claim', key: `star:${dailyStarSpots(today)[0].slot}:${today}` },
    ],
  }, apiUser.idToken)
  assert.deepEqual(
    retry.data.results.map((r) => [r.id, r.status, r.error ?? null]),
    [
      ['api-c1', 'duplicate', null],
      ['api-st-again', 'rejected', 'already_claimed'],
    ],
  )
  assert.equal(retry.data.save.fishing.journal.whiskers.n, 1, 'repeated action id did not double count')

  // Sell whiskers, buy bait, equip bait through /api/save
  const shopRun = await api(baseUrl, {
    op: 'act',
    actions: [
      { id: 'api-sell', type: 'sell', itemId: 'api-c1', confirmRare: true },
      { id: 'api-buy', type: 'buy', itemId: 'bait:basic', qty: 2 },
      { id: 'api-equip', type: 'equip', slot: 'bait', itemId: 'bait:basic' },
    ],
  }, apiUser.idToken)
  assert.ok(shopRun.data.results.every((r) => r.status === 'applied'))
  assert.equal(shopRun.data.save.wallet.pearls, fishSellPrice('whiskers', 100) - 50)
  assert.equal(shopRun.data.save.fishing.gear['bait:basic'], 2)
  assert.equal(shopRun.data.save.fishing.gear['equipped:bait'], 'bait:basic')

  // New catalogue entries are valid through the endpoint and keep their own size bounds.
  const catalogueUser = await createUserAndIdToken('save-catalogue')
  const catalogueCatch = await api(baseUrl, {
    op: 'act',
    actions: [
      { id: 'wish-small', type: 'catch', fishId: 'wishstar', size: 11.5 },
      { id: 'wish-catch', type: 'catch', fishId: 'wishstar', size: 12 },
    ],
  }, catalogueUser.idToken)
  assert.deepEqual(catalogueCatch.data.results.map((r) => r.status), ['rejected', 'applied'])
  assert.equal(catalogueCatch.data.results[0].error, 'invalid_fish_size')
  const catalogueReload = await api(baseUrl, { op: 'load' }, catalogueUser.idToken)
  assert.equal(catalogueReload.data.save.fishing.journal.wishstar.best, 12)
  assert.ok(catalogueReload.data.save.fishing.inventory.some((item) => item.fishId === 'wishstar' && item.size === 12))

  // Import clamping over /api/save + one-time import enforcement
  const clampGuest = createEmptySave(Date.now() - 12 * 3_600_000, 'guest')
  clampGuest.fishing.journal.minnow = { n: 1, best: 6, first: today }
  clampGuest.wallet = { pearls: 999_999, starlights: 999_999, earned: { pearls: 999_999, starlights: 999_999 } }
  const cloudConflict = await api(baseUrl, { op: 'import', save: clampGuest }, apiUser.idToken)
  assert.equal(cloudConflict.data.error, 'choice_required', 'old import callers cannot bypass the explicit choice')
  const importUser = await createUserAndIdToken('save-clamp-import')
  const firstImport = await api(baseUrl, { op: 'import', save: clampGuest }, importUser.idToken)
  assert.equal(firstImport.status, 200)
  assert.equal(firstImport.data.clamped, true)
  assert.equal(firstImport.data.importClamp.pearlsAfter, fishMaxSellPrice('minnow'))
  assert.equal(firstImport.data.importClamp.starlightsAfter, ECONOMY.dailyStarlightsMax)
  const secondImport = await api(baseUrl, { op: 'import', save: clampGuest }, importUser.idToken)
  assert.equal(secondImport.status, 409)
  assert.equal(secondImport.data.error, 'already_imported')

  // Guest daily claim imported carries cooldown to account
  const dailyGuestUser = await createUserAndIdToken('save-daily-guest')
  const dailyGuest = createEmptySave(Date.now(), 'guest')
  dailyGuest.claims[`daily:${today}`] = Date.now()
  dailyGuest.wallet.starlights = 3
  assert.equal((await api(baseUrl, { op: 'import', save: dailyGuest }, dailyGuestUser.idToken)).status, 200)
  const afterImp = await api(baseUrl, { op: 'act', actions: [{ id: 'after-tz', type: 'claim', key: `daily:${tomorrow}` }] }, dailyGuestUser.idToken)
  assert.equal(afterImp.data.results[0].error, 'claim_cooldown')

  // Per-uid rate limit bucket hits 429 once drained
  let got429 = false
  for (let i = 0; i < ECONOMY.rateBucketCapacity + 5; i++) {
    const r = await api(baseUrl, { op: 'act', actions: [{ id: `rl-${i}`, type: 'discover', secretId: 'selene' }] }, rateUser.idToken)
    if (r.status === 429) { got429 = true; break }
  }
  assert.equal(got429, true, 'token bucket returns 429 when exhausted')

  console.log('PASS: /api/save auth, revocation, cross-uid, legacy migration, action refusals, shop flow, import clamping, and rate limiting')

  // ------------------------------------------------------------------ 4. Browser flows: migration, import, two devices, offline queue, quota fallback, real game hooks, account deletion
  const context = await browser.newContext()
  contexts.push(context)
  const page = await context.newPage()
  await page.addInitScript(() => {
    if (!localStorage.getItem('fixture-seeded')) {
      localStorage.setItem('chess-v1', JSON.stringify({ record: { won: 3, lost: 2, drawn: 1 }, history: [], player: 'w', result: null }))
      localStorage.setItem('fishing-v1', JSON.stringify({ caught: { minnow: { n: 2, best: 8, first: '2026-01-02' } } }))
      localStorage.setItem('island-discoveries-v1', JSON.stringify({ found: ['fragrances', 'unknown'] }))
      localStorage.setItem('fixture-seeded', '1')
    }
  })
  await page.goto(`${baseUrl}/forum/`)
  await page.evaluate(async () => {
    window.save = await import('/src/shared/save.ts')
    window.authModule = await import('/src/shared/auth.ts')
    window.save.initSaveSync(window.authModule.subscribeAuth)
  })
  const migrated = await page.evaluate(() => ({
    save: window.save.getSave(),
    origChess: localStorage.getItem('chess-v1'),
    origFish: localStorage.getItem('fishing-v1'),
    origDisc: localStorage.getItem('island-discoveries-v1'),
  }))
  assert.deepEqual(migrated.save.chess, { won: 3, lost: 2, drawn: 1 }, 'legacy chess migrated')
  assert.deepEqual(migrated.save.fishing.journal.minnow, { n: 2, best: 8, first: '2026-01-02' }, 'legacy fish migrated')
  assert.deepEqual(migrated.save.secrets, ['fragrances'], 'legacy secrets migrated')
  assert.ok(migrated.origChess && migrated.origFish && migrated.origDisc, 'legacy keys stay recoverable')

  // Guest play before sign-in
  await page.evaluate(() => {
    if (!window.save.recordDiscovery('lifting')) throw new Error('expected lifting discovery')
    if (window.save.recordDiscovery('lifting')) throw new Error('duplicate discovery rejected')
    window.save.recordChessResult('won')
    window.save.recordFishCatch('minnow', 6)
  })
  assert.equal((await page.evaluate(() => window.save.getSave().chess.won)), 4)
  assert.equal((await page.evaluate(() => window.save.getSave().fishing.journal.minnow.n)), 3)

  // Sign into A: guest save imports once, reload does not double-import
  await login(page, userA.customToken, userA.uid)
  await page.waitForFunction(() => window.save.getSave().meta.importedAt > 0)
  assert.deepEqual(await page.evaluate(() => window.save.getSave().chess), { won: 4, lost: 2, drawn: 1 })
  assert.deepEqual(await page.evaluate(() => window.save.getSave().secrets), ['fragrances', 'lifting'])
  await page.reload()
  await page.evaluate(async () => {
    window.save = await import('/src/shared/save.ts')
    window.authModule = await import('/src/shared/auth.ts')
    window.save.initSaveSync(window.authModule.subscribeAuth)
  })
  await page.waitForFunction(() => window.save.getSaveOwner() === 'save-a' && window.save.getSave().chess.won === 4)

  // Sign out hides A totals; new guest play goes to B only
  await page.evaluate(() => window.authModule.signOutAccount())
  await page.waitForFunction(() => window.save.getSaveOwner() === null)
  assert.deepEqual(await page.evaluate(() => window.save.getSave().chess), { won: 0, lost: 0, drawn: 0 })
  await page.evaluate(() => window.save.recordChessResult('lost'))
  await login(page, userB.customToken, userB.uid)
  await page.waitForFunction(() => window.save.getSave().meta.importedAt > 0 && window.save.getSave().chess.lost === 1)
  assert.equal(await page.evaluate(() => window.save.getSave().chess.won), 0, 'A chess never leaks to B')
  assert.deepEqual(await page.evaluate(() => window.save.getSave().fishing.journal), {}, 'A fish never leak to B')
  await login(page, userA.customToken, userA.uid)
  await page.waitForFunction(() => window.save.getSave().chess.won === 4)

  // Two devices + offline queue replay
  const device2 = await pageFor()
  await login(device2, userA.customToken, userA.uid)
  await device2.waitForFunction(() => window.save.getSave().chess.won === 4)
  await contexts[1].setOffline(true)
  await device2.evaluate(() => {
    if (!window.save.recordDiscovery('selene')) throw new Error('expected selene offline')
    window.save.recordChessResult('drawn')
  })
  assert.equal(await device2.evaluate(() => window.save.getSave().chess.drawn), 2, 'offline action updates optimistically')
  assert.deepEqual(await device2.evaluate(() => window.save.getSave().secrets), ['fragrances', 'lifting', 'selene'])
  await contexts[1].setOffline(false)
  await device2.evaluate(() => window.save.syncNow())
  await device2.waitForFunction(() => {
    const raw = JSON.parse(localStorage.getItem(window.save.SAVE_KEY))
    return raw.accounts['save-a'].pending.length === 0
  })
  await page.evaluate(() => window.save.syncNow({ reload: true }))
  await page.waitForFunction(() => window.save.getSave().chess.drawn === 2 && window.save.getSave().secrets.includes('selene'))

  // Quota error fallback retains in-memory state
  await page.evaluate(() => {
    const orig = Storage.prototype.setItem
    Storage.prototype.setItem = function(key, val) {
      if (key === window.save.SAVE_KEY) throw new DOMException('Quota full', 'QuotaExceededError')
      return orig.call(this, key, val)
    }
    const before = window.save.getSave().chess.lost
    const res = window.save.recordChessResult('lost')
    if (!res.ok || window.save.getSave().chess.lost !== before + 1) throw new Error('quota failure lost state')
    Storage.prototype.setItem = orig
  })

  // Missing config still supports guest play and real ChessGame/fishing hooks
  const savedEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('VITE_FIREBASE_')))
  for (const k of Object.keys(savedEnv)) delete process.env[k]
  missingServer = await createServer({ envDir: '/tmp/save-no-env-files', server: { host: '127.0.0.1', port: 4863, strictPort: true } })
  Object.assign(process.env, savedEnv)
  await missingServer.listen()
  const guestCtx = await browser.newContext(); contexts.push(guestCtx)
  const guestPage = await guestCtx.newPage()
  await guestPage.goto('http://127.0.0.1:4863/account/')
  await guestPage.evaluate(async () => {
    const { ChessGame, loadRecord } = await import('/src/chess/game.ts')
    const { FISH, record, loadJournal } = await import('/src/fishing/fish.ts')
    const game = new ChessGame()
    game.open()
    game.g.load('7k/6Q1/5K2/8/8/8/8/8 b - - 0 1')
    game.finish()
    if (loadRecord().won !== 1) throw new Error('chess finish did not reach save')
    game.close()
    const caught = record(FISH[0], 6)
    if (!caught.isNew || loadJournal().minnow.n !== 1) throw new Error('fishing catch did not reach save')
  })

  // Firestore client SDK rules default-deny direct access to private/save
  async function client(uid, token) {
    const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo' }, `save-rules-${uid || 'guest'}`)
    const cAuth = getAuth(app); connectAuthEmulator(cAuth, 'http://127.0.0.1:9099', { disableWarnings: true })
    const cDb = getFirestore(app); connectFirestoreEmulator(cDb, '127.0.0.1', 8080)
    if (token) await signInWithCustomToken(cAuth, token)
    clients.push({ app, db: cDb })
    return cDb
  }
  const [cA, cB, cGuest] = await Promise.all([client('save-a', userA.customToken), client('save-b', userB.customToken), client(null)])
  const privPath = 'sites/main/users/save-a/private/save'
  for (const c of [cA, cB, cGuest]) {
    await assert.rejects(getDoc(doc(c, privPath)), /permission-denied|permissions/i)
    await assert.rejects(setDoc(doc(c, privPath), { forged: true }), /permission-denied|permissions/i)
    await assert.rejects(deleteDoc(doc(c, privPath)), /permission-denied|permissions/i)
  }

  // Account deletion removes private/save, legacy gameRecords, local cache, and Auth user
  await db.doc('sites/main/users/save-a/gameRecords/legacy-del').set({ version: 1, chess: { won: 0, lost: 0, drawn: 0 }, fish: {} })
  await page.evaluate(() => window.authModule.deleteMyAccountData())
  assert.equal((await db.doc(privPath).get()).exists, false, 'private/save removed on account deletion')
  assert.equal((await db.collection('sites/main/users/save-a/gameRecords').get()).size, 0, 'legacy gameRecords removed on account deletion')
  assert.equal(await page.evaluate(() => window.save.getSaveOwner()), null)
  await assert.rejects(auth.getUser('save-a'), /no user record|not found/i)

  // Smoke-check vite preview serving /api/save against built dist/
  if (fs.existsSync('dist/index.html')) {
    previewServer = await preview({ preview: { host: '127.0.0.1', port: 4864, strictPort: true } })
    const previewRes = await api('http://127.0.0.1:4864', { op: 'load' }, userB.idToken)
    assert.equal(previewRes.status, 200)
    assert.equal(previewRes.data.save.chess.lost, 1)
    console.log('PASS: vite preview serves POST /api/save cleanly')
  }

  console.log('PASS: browser migration, guest play, import on sign-in, isolation, two devices, offline queue, quota fallback, real game hooks, rules default-deny, and account deletion')
} finally {
  await Promise.all(contexts.map((c) => c.close()))
  await browser.close()
  await server.close()
  await missingServer?.close()
  previewServer?.httpServer?.close()
  for (const { db: cDb, app } of clients) { await terminate(cDb); await deleteApp(app) }
  await deleteAdminApp(admin)
}
