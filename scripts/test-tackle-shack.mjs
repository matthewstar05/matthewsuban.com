import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { getFirestore as adminFirestore } from 'firebase-admin/firestore'
import {
  ECONOMY,
  SHOP_ITEMS,
  applyAction,
  createEmptyActivity,
  createEmptySave,
  fishSaleQuote,
  fishSellPrice,
  normalizeSave,
} from '../src/shared/economy.ts'
import { FISH, pickFish } from '../src/fishing/species.ts'

const projectId = process.env.GCLOUD_PROJECT || 'demo-tackle-shack'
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

// ------------------------------------------------------------------ 1. Pure reducer, price formula & bait pool tests
{
  const winterDay = Date.UTC(2026, 0, 15, 12, 0, 0)     // Jan 12:00 UTC -> day, winter
  const winterNight = Date.UTC(2026, 0, 15, 22, 0, 0)   // Jan 22:00 UTC -> night, winter
  const springDay = Date.UTC(2026, 3, 15, 12, 0, 0)     // Apr 12:00 UTC -> day, spring
  const summerNight = Date.UTC(2026, 6, 15, 22, 0, 0)   // Jul 22:00 UTC -> night, summer

  // petalcarp: base 40, size [30, 55], day-only, spring-only
  const minInSeasonDay = fishSaleQuote('petalcarp', 30, springDay)
  assert.equal(minInSeasonDay.price, Math.round(40 * 0.75 * 1 * 1))
  assert.equal(minInSeasonDay.timeMultiplier, 1)
  assert.equal(minInSeasonDay.seasonMultiplier, 1)

  const maxOutSeasonNight = fishSaleQuote('petalcarp', 55, winterNight)
  assert.equal(maxOutSeasonNight.timeMultiplier, ECONOMY.market.oppositeTime)
  assert.equal(maxOutSeasonNight.seasonMultiplier, ECONOMY.market.offSeason)
  assert.equal(maxOutSeasonNight.price, Math.round(40 * 1.5 * 1.25 * 1.5)) // 112.5 -> 113
  assert.equal(maxOutSeasonNight.timeLabel, 'night')
  assert.equal(maxOutSeasonNight.offSeason, true)

  const midOutSeasonDay = fishSaleQuote('petalcarp', 42.5, winterDay)
  assert.equal(midOutSeasonDay.sizeMultiplier, 1.125)
  assert.equal(midOutSeasonDay.timeMultiplier, 1)
  assert.equal(midOutSeasonDay.seasonMultiplier, 1.5)
  assert.equal(midOutSeasonDay.price, Math.round(40 * 1.125 * 1.5)) // 67.5 -> 68

  // guppy: base 15, size [3, 6], night-only, year-round -> bonus by day
  const guppyDay = fishSaleQuote('guppy', 3, winterDay)
  assert.equal(guppyDay.timeMultiplier, 1.25)
  assert.equal(guppyDay.timeLabel, 'day')
  assert.equal(guppyDay.price, Math.round(15 * 0.75 * 1.25)) // 14.0625 -> 14

  const guppyNight = fishSaleQuote('guppy', 3, winterNight)
  assert.equal(guppyNight.timeMultiplier, 1)
  assert.equal(guppyNight.price, Math.round(15 * 0.75)) // 11.25 -> 11

  // Verify reducer sell matches fishSaleQuote at exact timestamps
  let s = createEmptySave(winterNight, 'guest')
  let a = createEmptyActivity()
  let r = applyAction(s, { id: 'p1', type: 'catch', fishId: 'petalcarp', size: 55, itemId: 'item-p1' }, winterNight, a)
  assert.equal(r.ok, true)
  s = r.save; a = r.activity
  // Rare? petalcarp is 4★ -> sells without confirm
  r = applyAction(s, { id: 'sell-p1', type: 'sell', itemId: 'item-p1' }, winterNight, a)
  assert.equal(r.ok, true)
  assert.equal(r.save.wallet.pearls, maxOutSeasonNight.price)

  // Bait pool checks (deterministic PRNG)
  const sample = (time, season, bait, n = 4000) => {
    let seed = 102
    const rnd = () => ((seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0) / 2 ** 32)
    return Array.from({ length: n }, () => pickFish(time, season, bait, rnd))
  }
  const plainNight = sample('night', 'summer', 'none')
  const sunriseAtNight = sample('night', 'summer', 'sunrise')
  const moonAtDay = sample('day', 'summer', 'moon')
  const winterInSummer = sample('day', 'summer', 'winter')
  const glitterNight = sample('night', 'summer', 'glitter')
  const goldenNight = sample('night', 'summer', 'golden')

  assert.equal(plainNight.filter((f) => !f.time.includes('night')).length, 0, 'plain bait at night only catches night-eligible')
  assert.ok(sunriseAtNight.filter((f) => !f.time.includes('night')).length > 1500, 'sunrise bait pulls day-only fish at night')
  assert.ok(moonAtDay.filter((f) => f.time.length === 1 && f.time[0] === 'night').length > 1500, 'moon bait pulls night-only fish by day')
  assert.equal(sample('day', 'summer', 'none').filter((f) => f.seasons.includes('winter') && !f.seasons.includes('summer')).length, 0)
  assert.ok(winterInSummer.filter((f) => f.seasons.includes('winter') && !f.seasons.includes('summer')).length > 600, 'winter bait catches winter fish in summer')
  assert.ok(glitterNight.filter((f) => f.stars >= 4).length > plainNight.filter((f) => f.stars >= 4).length * 1.4, 'glitter raises 4★+ odds')
  assert.ok(goldenNight.filter((f) => f.stars >= 5).length > plainNight.filter((f) => f.stars >= 5).length * 2.5, 'golden strongly raises 5★+ odds')

  // Bait consumption on cast
  let sb = createEmptySave(winterDay, 'guest')
  sb.wallet.pearls = 50
  let ab = createEmptyActivity()
  let rb = applyAction(sb, { id: 'buy-sr', type: 'buy', itemId: 'bait:sunrise', qty: 2 }, winterDay, ab)
  assert.equal(rb.ok, true)
  sb = rb.save; ab = rb.activity
  assert.equal(sb.fishing.stats.pearlsSpent, 16)
  rb = applyAction(sb, { id: 'eq-sr', type: 'equip', slot: 'bait', itemId: 'bait:sunrise' }, winterDay + 1, ab)
  assert.equal(rb.ok, true)
  sb = rb.save; ab = rb.activity
  rb = applyAction(sb, { id: 'cast-1', type: 'cast' }, winterDay + 2, ab)
  assert.equal(rb.ok, true)
  assert.equal(rb.delta.bait, 'sunrise')
  assert.equal(rb.save.fishing.gear['bait:sunrise'], 1)
  rb = applyAction(rb.save, { id: 'cast-2', type: 'cast' }, winterDay + 3, rb.activity)
  assert.equal(rb.ok, true)
  assert.equal(rb.delta.bait, 'sunrise')
  assert.equal(rb.save.fishing.gear['bait:sunrise'], undefined)
  assert.equal(rb.save.fishing.gear['equipped:bait'], 'none')
  assert.equal(rb.save.fishing.stats.casts, 2)

  // Locks, rare confirmation, bulk sell, normalizeSave preserving lock/overflow/pearlsSpent & blocking overflow smuggling
  let sl = createEmptySave(summerNight, 'guest')
  let al = createEmptyActivity()
  for (const [idx, fishId, size] of [
    [0, 'minnow', 6],
    [1, 'minnow', 7],
    [2, 'aurora_koi', 70],
    [3, 'perch', 15],
  ]) {
    const res = applyAction(sl, { id: `lc-${idx}`, type: 'catch', fishId, size, itemId: `i-${idx}` }, summerNight + idx * 5000, al)
    assert.equal(res.ok, true)
    sl = res.save; al = res.activity
  }
  const locked = applyAction(sl, { id: 'lk-1', type: 'lockFish', itemId: 'i-0', locked: true }, summerNight + 30_000, al)
  assert.equal(locked.ok, true)
  assert.equal(locked.save.fishing.inventory.find((x) => x.id === 'i-0').locked, true)
  const normLocked = normalizeSave(locked.save, summerNight + 31_000, 'cloud')
  assert.equal(normLocked.fishing.inventory.find((x) => x.id === 'i-0').locked, true, 'normalizeSave keeps lock')
  assert.equal(applyAction(locked.save, { id: 's-lk', type: 'sell', itemId: 'i-0' }, summerNight + 32_000, locked.activity).error, 'fish_locked')
  assert.equal(applyAction(locked.save, { id: 'sm-lk', type: 'sellMany', itemIds: ['i-0', 'i-1'] }, summerNight + 32_000, locked.activity).error, 'fish_locked')
  assert.equal(applyAction(locked.save, { id: 's-rare', type: 'sell', itemId: 'i-2' }, summerNight + 32_000, locked.activity).error, 'confirm_rare')
  assert.equal(applyAction(locked.save, { id: 'sm-rare', type: 'sellMany', itemIds: ['i-1', 'i-2'] }, summerNight + 32_000, locked.activity).error, 'confirm_rare')
  const soldRare = applyAction(locked.save, { id: 's-rare-ok', type: 'sell', itemId: 'i-2', confirmRare: true }, summerNight + 32_000, locked.activity)
  assert.equal(soldRare.ok, true)
  assert.equal(soldRare.save.wallet.pearls, fishSellPrice('aurora_koi', 70, summerNight + 32_000))
  const soldMany = applyAction(soldRare.save, { id: 'sm-ok', type: 'sellMany', itemIds: ['i-1', 'i-3'] }, summerNight + 33_000, soldRare.activity)
  assert.equal(soldMany.ok, true)
  assert.equal(soldMany.delta.soldCount, 2)
  assert.equal(soldMany.save.fishing.inventory.length, 1, 'locked minnow stays safe')

  // Full inventory overflow + smuggling check + high pearlsSpent preservation
  const fullSave = createEmptySave(winterDay, 'guest')
  for (let i = 0; i < ECONOMY.inventoryCap; i++) {
    fullSave.fishing.inventory.push({ id: `f-${i}`, fishId: 'minnow', size: 6, caughtAt: winterDay })
  }
  fullSave.fishing.journal.minnow = { n: ECONOMY.inventoryCap, best: 6, first: '2026-01-15' }
  fullSave.fishing.stats.pearlsSpent = 2_500_000
  const overRes = applyAction(fullSave, { id: 'ov-1', type: 'catch', fishId: 'darter', size: 12, itemId: 'ov-item', holdOverflow: true }, winterDay + 10_000, createEmptyActivity())
  assert.equal(overRes.ok, true)
  assert.equal(overRes.delta.inventoryFull, true)
  assert.equal(overRes.save.fishing.overflow.id, 'ov-item')
  const normOver = normalizeSave(overRes.save, winterDay + 11_000, 'cloud')
  assert.equal(normOver.fishing.overflow.id, 'ov-item', 'normalizeSave keeps valid overflow')
  assert.equal(normOver.fishing.stats.pearlsSpent, 2_500_000, 'normalizeSave keeps pearlsSpent > maxCount')

  // Smuggled unjournaled fish inside overflow is dropped
  const smuggleOver = structuredClone(overRes.save)
  smuggleOver.fishing.overflow = { id: 'bad-ov', fishId: 'whiskers', size: 100, caughtAt: winterDay }
  assert.equal(normalizeSave(smuggleOver, winterDay + 11_000, 'cloud').fishing.overflow, undefined)

  assert.equal(applyAction(overRes.save, { id: 'cast-bl', type: 'cast' }, winterDay + 12_000, overRes.activity).error, 'overflow_pending')
  assert.equal(applyAction(overRes.save, { id: 'catch-bl', type: 'catch', fishId: 'minnow', size: 6 }, winterDay + 20_000, overRes.activity).error, 'overflow_pending')
  const relRes = applyAction(overRes.save, { id: 'rel-1', type: 'releaseFish', itemId: 'ov-item' }, winterDay + 21_000, overRes.activity)
  assert.equal(relRes.ok, true)
  assert.equal(relRes.save.fishing.overflow, undefined)
  assert.equal(applyAction(relRes.save, { id: 'cast-ok', type: 'cast' }, winterDay + 22_000, relRes.activity).ok, true)

  // Every rod in SHOP_ITEMS is limited: true and cannot be bought twice
  for (const item of Object.values(SHOP_ITEMS).filter((i) => i.kind === 'rod')) {
    assert.equal(item.limited, true, `${item.id} must be limited`)
  }
  console.log('PASS: pricing formula, bait pools, locks, rare confirm, bulk sell, and overflow unit tests')
}

// ------------------------------------------------------------------ 2. Firebase emulator server API refusals & persistence
const admin = adminApp({ projectId }, 'shack-test')
const auth = adminAuth(admin)
const db = adminFirestore(admin)
const apiServer = await createServer({ server: { host: '127.0.0.1', port: 4872, strictPort: true } })
await apiServer.listen()
const apiBase = 'http://127.0.0.1:4872'

async function createUser(uid) {
  const email = `${uid}@example.test`
  const password = 'emulator-only-password'
  await auth.createUser({ uid, email, password, displayName: uid })
  const resp = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  )
  assert.equal(resp.status, 200)
  return (await resp.json()).idToken
}

async function postApi(token, body) {
  const res = await fetch(`${apiBase}/api/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  return { status: res.status, data: await res.json() }
}

const previewServer = await preview({ preview: { host: '127.0.0.1', port: 4873, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })

try {
  const token = await createUser('shack-user')
  const loaded = await postApi(token, { op: 'load' })
  assert.equal(loaded.status, 200)

  // Refusals: selling fish you don't have, buying without pearls, equipping unowned bait, wrong slot, empty/duplicate sellMany
  const refusals = await postApi(token, {
    op: 'act',
    actions: [
      { id: 'r-sell', type: 'sell', itemId: 'missing-fish' },
      { id: 'r-buy', type: 'buy', itemId: 'bait:sunrise', qty: 1 },
      { id: 'r-rod', type: 'buy', itemId: 'rod:reed', qty: 1 },
      { id: 'r-eq', type: 'equip', slot: 'bait', itemId: 'bait:moon' },
      { id: 'r-empty', type: 'sellMany', itemIds: [] },
      { id: 'r-dup', type: 'sellMany', itemIds: ['a', 'a'] },
    ],
  })
  assert.equal(refusals.status, 200)
  assert.deepEqual(refusals.data.results.map((r) => r.error), [
    'item_not_found',
    'insufficient_funds',
    'insufficient_funds',
    'item_not_owned',
    'invalid_quantity',
    'item_not_found',
  ])

  // Seed a save in Firestore (emulator only) with pearls, a 5★ fish, and a 200-fish bag to verify emulator persistence
  const now = Date.now()
  const seedSave = createEmptySave(now - 3 * ECONOMY.dayMs, 'cloud')
  seedSave.wallet.pearls = 1200
  seedSave.wallet.earned.pearls = 1200
  seedSave.fishing.journal.minnow = { n: 199, best: 8, first: '2026-12-18' }
  seedSave.fishing.journal.aurora_koi = { n: 1, best: 80, first: '2026-12-18' }
  for (let i = 0; i < 199; i++) seedSave.fishing.inventory.push({ id: `m-${i}`, fishId: 'minnow', size: 6, caughtAt: now - 1000 })
  seedSave.fishing.inventory.push({ id: 'rare-1', fishId: 'aurora_koi', size: 80, caughtAt: now - 500 })
  await db.doc('sites/main/users/shack-user/private/save').set({
    save: seedSave,
    appliedIds: [],
    activity: createEmptyActivity(),
    rateBucket: { tokens: ECONOMY.rateBucketCapacity, lastRefillAt: now },
    revision: 'seed-rev',
    branch: 'seed-branch',
    backup: null,
    decisionId: null,
    claimLedger: {},
    imported: true,
  })

  // Wrong slot refusal, lock persistence, rare confirm refusal, limited rod double-buy refusal, overflow blocking
  const seq = await postApi(token, {
    op: 'act',
    actions: [
      { id: 's-rare-no', type: 'sell', itemId: 'rare-1' },
      { id: 's-dup', type: 'sellMany', itemIds: ['m-1', 'm-1'] },
      { id: 's-lock', type: 'lockFish', itemId: 'm-0', locked: true },
      { id: 's-locked-sell', type: 'sell', itemId: 'm-0' },
      { id: 's-buy-rod', type: 'buy', itemId: 'rod:reed', qty: 1 },
      { id: 's-buy-rod2', type: 'buy', itemId: 'rod:reed', qty: 1 },
      { id: 's-wrong-slot', type: 'equip', slot: 'bait', itemId: 'rod:reed' },
      { id: 's-buy-bait', type: 'buy', itemId: 'bait:glitter', qty: 2 },
      { id: 's-eq-bait', type: 'equip', slot: 'bait', itemId: 'bait:glitter' },
      { id: 's-ov-catch', type: 'catch', fishId: 'darter', size: 12, itemId: 'ov-srv', holdOverflow: true },
      { id: 's-ov-cast', type: 'cast' },
    ],
  })
  assert.equal(seq.status, 200)
  assert.deepEqual(seq.data.results.map((r) => [r.id, r.status, r.error ?? null]), [
    ['s-rare-no', 'rejected', 'confirm_rare'],
    ['s-dup', 'rejected', 'invalid_quantity'],
    ['s-lock', 'applied', null],
    ['s-locked-sell', 'rejected', 'fish_locked'],
    ['s-buy-rod', 'applied', null],
    ['s-buy-rod2', 'rejected', 'already_owned'],
    ['s-wrong-slot', 'rejected', 'invalid_slot'],
    ['s-buy-bait', 'applied', null],
    ['s-eq-bait', 'applied', null],
    ['s-ov-catch', 'applied', null],
    ['s-ov-cast', 'rejected', 'overflow_pending'],
  ])

  // Reload from server confirms lock, rod, bait, pearlsSpent, and overflow persisted
  const afterReload = await postApi(token, { op: 'load' })
  assert.equal(afterReload.data.save.fishing.inventory.find((i) => i.id === 'm-0').locked, true)
  assert.equal(afterReload.data.save.fishing.gear['rod:reed'], true)
  assert.equal(afterReload.data.save.fishing.gear['bait:glitter'], 2)
  assert.equal(afterReload.data.save.fishing.gear['equipped:bait'], 'bait:glitter')
  assert.equal(afterReload.data.save.fishing.stats.pearlsSpent, 1036)
  assert.equal(afterReload.data.save.wallet.pearls, 164)
  assert.equal(afterReload.data.save.fishing.overflow.id, 'ov-srv')

  // Sell overflow clears it and credits exact server price
  const clearOv = await postApi(token, {
    op: 'act',
    actions: [{ id: 's-ov-sell', type: 'sell', itemId: 'ov-srv' }],
  })
  assert.equal(clearOv.data.results[0].status, 'applied')
  assert.equal(clearOv.data.save.fishing.overflow, undefined)
  assert.equal(clearOv.data.save.wallet.pearls, 164 + fishSellPrice('darter', 12))
  console.log('PASS: emulator /api/save tackle shack flows and refusals')

  // ------------------------------------------------------------------ 3. Browser E2E (vite preview built dist)
  const appBase = previewServer.resolvedUrls.local[0].replace(/\/$/, '')
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  const errors = []
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('pageerror', (err) => errors.push(err.message))

  const guestSave = createEmptySave(Date.now() - 2 * ECONOMY.dayMs, 'guest')
  guestSave.wallet.pearls = 180
  guestSave.wallet.earned.pearls = 220
  guestSave.fishing.stats = { casts: 14, catches: 6, sold: 2, pearlsSpent: 40 }
  guestSave.fishing.journal = {
    minnow: { n: 2, best: 8.5, first: '2026-12-17' },
    sunscale: { n: 1, best: 36, first: '2026-12-18' },
    guppy: { n: 1, best: 5.5, first: '2026-12-18' },
    petalcarp: { n: 1, best: 52, first: '2026-12-18' },
    aurora_koi: { n: 1, best: 81, first: '2026-12-19' },
  }
  guestSave.fishing.inventory = [
    { id: 'b-minnow-1', fishId: 'minnow', size: 6.5, caughtAt: Date.now() - 50000 },
    { id: 'b-minnow-2', fishId: 'minnow', size: 8.5, caughtAt: Date.now() - 40000, locked: true },
    { id: 'b-sun', fishId: 'sunscale', size: 36, caughtAt: Date.now() - 30000 },
    { id: 'b-guppy', fishId: 'guppy', size: 5.5, caughtAt: Date.now() - 20000 },
    { id: 'b-petal', fishId: 'petalcarp', size: 52, caughtAt: Date.now() - 10000 },
    { id: 'b-koi', fishId: 'aurora_koi', size: 81, caughtAt: Date.now() - 5000 },
  ]
  const storePayload = {
    version: 2,
    legacyImported: true,
    discoveriesImported: true,
    guest: { save: guestSave, activity: createEmptyActivity(), appliedIds: [] },
    accounts: {},
  }
  await page.addInitScript((val) => {
    localStorage.setItem('island-save-v2', JSON.stringify(val))
  }, storePayload)

  await page.goto(`${appBase}/?skip&time=day#/fishing`, { waitUntil: 'domcontentloaded' })
  const shackBtn = page.locator('.fishing-journal-btn')
  await shackBtn.waitFor({ state: 'visible', timeout: 20_000 })
  assert.equal((await shackBtn.textContent()).trim(), 'tackle shack')
  await shackBtn.click()
  await page.locator('[role="dialog"]#tackle-title, .tackle-sheet[role="dialog"]').waitFor({ state: 'visible' })
  assert.match(await page.locator('[data-pearls]').textContent(), /180 pearls/)

  // Expand price breakdown and close it first with Escape
  const priceBtn = page.locator('[data-action="breakdown"][data-id="b-petal"]')
  await priceBtn.click()
  await page.locator('.tackle-breakdown').waitFor({ state: 'visible' })
  assert.match(await page.locator('.tackle-breakdown').textContent(), /out of season|base 40/)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.tackle-breakdown').count(), 0, 'Escape closes breakdown first')
  assert.equal(await page.locator('.tackle-sheet').isVisible(), true, 'shack remains open after breakdown Escape')

  // Selling 5★ aurora_koi opens alertdialog confirmation; Escape cancels safely
  await page.locator('[data-action="sell"][data-id="b-koi"]').click()
  await page.locator('[role="alertdialog"]').waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('[role="alertdialog"]').count(), 0)
  assert.equal(await page.locator('[data-action="sell"][data-id="b-koi"]').isVisible(), true)

  // Confirm selling 5★ updates pearl balance
  await page.locator('[data-action="sell"][data-id="b-koi"]').click()
  await page.locator('[data-confirm-choice="yes"]').click()
  assert.equal(await page.locator('[data-action="sell"][data-id="b-koi"]').count(), 0)
  const pearlsAfterRare = Number((await page.locator('[data-pearls]').textContent()).replace(/[^\d]/g, ''))
  assert.ok(pearlsAfterRare > 250, `expected pearls > 250 after selling aurora_koi, got ${pearlsAfterRare}`)

  // Lock button disables sell
  const lockBtn = page.locator('[data-action="lock"][data-id="b-minnow-2"]')
  assert.equal(await lockBtn.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('[data-action="sell"][data-id="b-minnow-2"]').isDisabled(), true)

  // Bulk sell species (unlocked minnow)
  await page.locator('[data-filter="bulkSpecies"]').selectOption('minnow')
  await page.locator('[data-action="sellSpecies"]').click()
  assert.equal(await page.locator('[data-action="sell"][data-id="b-minnow-1"]').count(), 0)
  assert.equal(await page.locator('[data-action="sell"][data-id="b-minnow-2"]').count(), 1, 'locked minnow preserved')

  // Clicking tabs directly switches cleanly without triggering main.ts's panel [data-tab] listener
  await page.locator('#tackle-tab-shop').click()
  assert.equal(await page.locator('#tackle-tab-shop').getAttribute('aria-selected'), 'true')
  await page.locator('#tackle-tab-inventory').click()
  assert.equal(await page.locator('#tackle-tab-inventory').getAttribute('aria-selected'), 'true')

  // Roving tabindex arrow keys switch tabs
  const invTab = page.locator('#tackle-tab-inventory')
  await invTab.focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('#tackle-tab-shop').getAttribute('aria-selected'), 'true')
  assert.equal(await page.locator('#tackle-tab-shop').getAttribute('tabindex'), '0')
  assert.equal(await page.locator('#tackle-tab-inventory').getAttribute('tabindex'), '-1')

  // Shop: buy & equip sunrise grub, confirm rods show their bobbers & stats (no coming soon)
  assert.match(await page.locator('.tackle-panel').textContent(), /Cloud Catcher/)
  assert.match(await page.locator('.tackle-panel').textContent(), /Reed Whisper/)
  assert.match(await page.locator('.tackle-panel').textContent(), /cloud puff bobber/i)
  assert.match(await page.locator('.tackle-panel').textContent(), /star bobber/i)
  assert.doesNotMatch(await page.locator('.tackle-panel').textContent(), /coming soon/i)
  await page.locator('[data-action="buy"][data-id="bait:sunrise"][data-qty="1"]').click()
  await page.locator('[data-action="equip"][data-slot="bait"][data-id="bait:sunrise"]').click()
  assert.match(await page.locator('[data-equipped-bait]').textContent(), /sunrise grub \(1\)/)

  // Journal tab reuses 114-species filterable journal
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('#tackle-tab-journal').getAttribute('aria-selected'), 'true')
  assert.match(await page.locator('[data-fish-count]').textContent(), new RegExp(`5 / ${FISH.length} species caught`))
  await page.locator('select[name="stars"]').selectOption('5')
  assert.ok((await page.locator('.fishing-species li').count()) >= 1)

  // Stats tab shows required metrics
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('#tackle-tab-stats').getAttribute('aria-selected'), 'true')
  const statsText = await page.locator('.tackle-panel').textContent()
  assert.match(statsText, /fish caught/)
  assert.match(statsText, /5 \/ 114/)
  assert.match(statsText, /2026-12-17/)
  assert.match(statsText, /Aurora Koi/)
  assert.match(statsText, /catches by rarity/)

  // Escape closes the shack and restores focus to the opener button
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.tackle-sheet').count(), 0)
  assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('fishing-journal-btn')), true)

  // Overflow banner in browser
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('island-save-v2'))
    raw.guest.save.fishing.journal.minnow.n = 200
    raw.guest.save.fishing.journal.darter = { n: 1, best: 12, first: '2026-12-19' }
    raw.guest.save.fishing.inventory = Array.from({ length: 200 }, (_, i) => ({
      id: `of-${i}`, fishId: 'minnow', size: 6, caughtAt: Date.now() - i,
    }))
    raw.guest.save.fishing.overflow = { id: 'wait-1', fishId: 'darter', size: 12, caughtAt: Date.now() }
    localStorage.setItem('island-save-v2', JSON.stringify(raw))
    window.dispatchEvent(new Event('island-save-changed'))
  })
  await shackBtn.click()
  await page.locator('.tackle-overflow').waitFor({ state: 'visible' })
  await page.locator('.tackle-overflow [data-action="release"]').click()
  assert.equal(await page.locator('.tackle-overflow').count(), 0)

  assert.deepEqual(errors, [], `console/page errors: ${errors.join('; ')}`)
  console.log('PASS: Playwright browser E2E for tackle shack (tabs, roving tabindex, Esc, confirm, locks, bulk sell, shop, journal, stats, overflow)')
  await context.close()
} finally {
  await browser.close()
  await previewServer.httpServer.close()
  await apiServer.close()
  await deleteAdminApp(admin)
}
