/**
 * Task 108 emulator + browser E2E test for the pearls-to-starlights exchange.
 * Run under Firebase emulators:
 *   npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-exchange --only auth,firestore "node scripts/test-pearl-exchange.mjs --shots"
 */
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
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
  localDateKey,
  normalizeSave,
  pearlExchangeStatus,
} from '../src/shared/economy.ts'

const takeShots = process.argv.includes('--shots')
const projectId = process.env.GCLOUD_PROJECT || 'demo-exchange'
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

const paidRods = Object.values(SHOP_ITEMS).filter((item) => item.limited === true)
const rate = ECONOMY.pearlExchangeRate

// ------------------------------------------------------------------ 1. Pure reducer & status tests
{
  const now = Date.UTC(2026, 11, 19, 18, 0, 0)
  const fresh = createEmptySave(now, 'guest')
  fresh.wallet.pearls = 50_000
  fresh.wallet.earned.pearls = 50_000
  const s0 = pearlExchangeStatus(fresh)
  assert.equal(s0.unlocked, false)
  assert.equal(s0.ownedRods, 1)
  assert.equal(s0.totalRods, 5)
  assert.equal(s0.ownedLimited, 0)
  assert.equal(s0.totalLimited, paidRods.length)
  assert.equal(s0.rodsOnly, true)
  assert.equal(applyAction(fresh, { id: 'lk-0', type: 'exchangePearls', starlights: 1 }, now, createEmptyActivity()).error, 'exchange_locked')

  // Partial progress: 3 / 5 rods owned (starter + reed + lantern)
  fresh.fishing.gear['rod:reed'] = true
  fresh.fishing.gear['rod:lantern'] = true
  const sPartial = pearlExchangeStatus(fresh)
  assert.equal(sPartial.unlocked, false)
  assert.equal(sPartial.ownedRods, 3)
  assert.equal(sPartial.totalRods, 5)
  assert.equal(applyAction(fresh, { id: 'lk-3', type: 'exchangePearls', starlights: 1 }, now, createEmptyActivity()).error, 'exchange_locked')

  // 4 / 5 rods owned still locked
  fresh.fishing.gear['rod:aurora'] = true
  assert.equal(pearlExchangeStatus(fresh).unlocked, false)
  assert.equal(applyAction(fresh, { id: 'lk-4', type: 'exchangePearls', starlights: 1 }, now, createEmptyActivity()).error, 'exchange_locked')

  // Custom shop with a limited cosmetic stays locked even when all rods are owned
  fresh.fishing.gear['rod:starfall'] = true
  const customShop = {
    ...SHOP_ITEMS,
    'cosmetic:hat': { id: 'cosmetic:hat', kind: 'cosmetic', currency: 'pearls', price: 500, limited: true },
  }
  const sCosmetic = pearlExchangeStatus(fresh, customShop)
  assert.equal(sCosmetic.unlocked, false)
  assert.equal(sCosmetic.rodsOnly, false)
  assert.equal(sCosmetic.ownedLimited, 4)
  assert.equal(sCosmetic.totalLimited, 5)
  assert.equal(
    applyAction(fresh, { id: 'lk-cos', type: 'exchangePearls', starlights: 1 }, now, createEmptyActivity(), { shopItems: customShop }).error,
    'exchange_locked',
  )
  fresh.fishing.gear['cosmetic:hat'] = true
  assert.equal(pearlExchangeStatus(fresh, customShop).unlocked, true)
  delete fresh.fishing.gear['cosmetic:hat']

  // Standard shop: all 4 paid rods owned -> 5 / 5 unlocked
  const sFull = pearlExchangeStatus(fresh)
  assert.equal(sFull.unlocked, true)
  assert.equal(sFull.ownedRods, 5)
  assert.equal(sFull.totalRods, 5)
  assert.equal(sFull.rodsOnly, true)

  // Invalid quantities refused
  for (const bad of [0, -1, 1.5, NaN, '2', ECONOMY.pearlExchangeMaxBatch + 1, undefined]) {
    assert.equal(
      applyAction(fresh, { id: `bad-${String(bad).replace(/\W/g, '') || 'u'}`, type: 'exchangePearls', starlights: bad }, now, createEmptyActivity()).error,
      'invalid_quantity',
    )
  }

  // Exact boundary & insufficient funds
  const lowSave = structuredClone(fresh)
  lowSave.wallet.pearls = rate - 1
  assert.equal(applyAction(lowSave, { id: 'ins-1', type: 'exchangePearls', starlights: 1 }, now, createEmptyActivity()).error, 'insufficient_funds')
  lowSave.wallet.pearls = rate * 4
  assert.equal(applyAction(lowSave, { id: 'ins-5', type: 'exchangePearls', starlights: 5 }, now, createEmptyActivity()).error, 'insufficient_funds')

  // Max currency cap guard
  const capSave = structuredClone(fresh)
  capSave.wallet.starlights = ECONOMY.maxCurrency
  assert.equal(applyAction(capSave, { id: 'cap-1', type: 'exchangePearls', starlights: 1 }, now, createEmptyActivity()).error, 'max_owned')

  // Successful exchange at rate
  const ok = applyAction(fresh, { id: 'ex-ok', type: 'exchangePearls', starlights: 4 }, now, createEmptyActivity())
  assert.equal(ok.ok, true)
  assert.equal(ok.save.wallet.pearls, 50_000 - 4 * rate)
  assert.equal(ok.save.wallet.starlights, 4)
  assert.equal(ok.save.wallet.earned.starlights, 4, 'converted starlights count toward lifetime earned')
  assert.equal(ok.save.wallet.earned.pearls, 50_000, 'spending pearls never drops lifetime earned pearls')
  assert.equal(ok.save.fishing.stats.pearlsSpent, 4 * rate)
  assert.equal(ok.save.fishing.stats.pearlsExchanged, 4 * rate)
  assert.equal(ok.save.fishing.stats.starlightsExchanged, 4)
  assert.equal(ok.delta.pearls, -4 * rate)
  assert.equal(ok.delta.starlights, 4)

  // normalizeSave preserves large pearlsExchanged (> maxCount)
  const normSave = structuredClone(ok.save)
  normSave.fishing.stats.pearlsExchanged = 2_500_000
  const normalized = normalizeSave(normSave, now + 1000, 'cloud')
  assert.equal(normalized.fishing.stats.pearlsExchanged, 2_500_000)
  assert.equal(normalized.fishing.stats.starlightsExchanged, 4)

  console.log(`PASS: exchange unit tests (rate=${rate}, lock progression, custom limited item, refusals, lifetime earned, normalizeSave)`)
}

// ------------------------------------------------------------------ 2. Firebase emulator API + leaderboard tests
const admin = adminApp({ projectId }, 'exchange-test')
const auth = adminAuth(admin)
const db = adminFirestore(admin)
const apiServer = await createServer({ server: { host: '127.0.0.1', port: 4882, strictPort: true } })
await apiServer.listen()
const apiBase = 'http://127.0.0.1:4882'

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

async function postSave(token, body) {
  const res = await fetch(`${apiBase}/api/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  return { status: res.status, data: await res.json() }
}

const previewServer = await preview({ preview: { host: '127.0.0.1', port: 4883, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })

try {
  const token = await createUser('exchange-user')
  assert.equal((await postSave(token, { op: 'load' })).status, 200)

  // Locked on a brand-new account
  const locked0 = await postSave(token, { op: 'act', actions: [{ id: 'srv-lk0', type: 'exchangePearls', starlights: 1 }] })
  assert.equal(locked0.data.results[0].error, 'exchange_locked')

  // Seed enough pearls + 2 rods (3 / 5 owned) in emulator Firestore
  const now = Date.now()
  const seed = createEmptySave(now - 5 * ECONOMY.dayMs, 'cloud')
  seed.wallet.pearls = 28_000 // enough for aurora (9,000) + starfall (18,000) + 1,000 spare (4 ✦)
  seed.wallet.earned.pearls = 32_500
  seed.wallet.starlights = 10
  seed.wallet.earned.starlights = 10
  seed.fishing.gear['rod:reed'] = true
  seed.fishing.gear['rod:lantern'] = true
  seed.fishing.stats.pearlsSpent = 4_500
  await db.doc('sites/main/users/exchange-user/private/save').set({
    save: seed,
    appliedIds: [],
    activity: createEmptyActivity(),
    rateBucket: { tokens: ECONOMY.rateBucketCapacity, lastRefillAt: now },
    revision: 'ex-seed-rev',
    branch: 'ex-seed-branch',
    backup: null,
    decisionId: null,
    claimLedger: {},
    imported: true,
    leaderboardSynced: false,
  })

  // Still locked with 3 / 5 rods, then buy the remaining 2, test refusals, exchange 3 ✦, and check duplicate idempotency
  const seq = await postSave(token, {
    op: 'act',
    actions: [
      { id: 'srv-lk3', type: 'exchangePearls', starlights: 1 },
      { id: 'srv-buy-au', type: 'buy', itemId: 'rod:aurora', qty: 1 },
      { id: 'srv-lk4', type: 'exchangePearls', starlights: 1 },
      { id: 'srv-buy-sf', type: 'buy', itemId: 'rod:starfall', qty: 1 },
      { id: 'srv-bad-qty', type: 'exchangePearls', starlights: 0 },
      { id: 'srv-bad-frac', type: 'exchangePearls', starlights: 1.5 },
      { id: 'srv-ins', type: 'exchangePearls', starlights: 5 },
      { id: 'srv-ok', type: 'exchangePearls', starlights: 3 },
      { id: 'srv-ok', type: 'exchangePearls', starlights: 3 },
    ],
  })
  assert.equal(seq.status, 200)
  assert.deepEqual(seq.data.results.map((r) => [r.id, r.status, r.error ?? null]), [
    ['srv-lk3', 'rejected', 'exchange_locked'],
    ['srv-buy-au', 'applied', null],
    ['srv-lk4', 'rejected', 'exchange_locked'],
    ['srv-buy-sf', 'applied', null],
    ['srv-bad-qty', 'rejected', 'invalid_quantity'],
    ['srv-bad-frac', 'rejected', 'invalid_quantity'],
    ['srv-ins', 'rejected', 'insufficient_funds'],
    ['srv-ok', 'applied', null],
    ['srv-ok', 'duplicate', null],
  ])

  const reloaded = await postSave(token, { op: 'load' })
  assert.equal(reloaded.data.save.wallet.pearls, 1_000 - 3 * rate)
  assert.equal(reloaded.data.save.wallet.starlights, 13)
  assert.equal(reloaded.data.save.wallet.earned.starlights, 13)
  assert.equal(reloaded.data.save.wallet.earned.pearls, 32_500)
  assert.equal(reloaded.data.save.fishing.stats.pearlsSpent, 31_500 + 3 * rate)
  assert.equal(reloaded.data.save.fishing.stats.pearlsExchanged, 3 * rate)
  assert.equal(reloaded.data.save.fishing.stats.starlightsExchanged, 3)

  // Starlights leaderboard reflects converted starlights in lifetime earned
  const lbRes = await fetch(`${apiBase}/api/leaderboard?board=starlights`)
  assert.equal(lbRes.status, 200)
  const lb = await lbRes.json()
  assert.equal(lb.rows.some((row) => row.earned === 13), true, 'converted starlights synced to leaderboard')
  console.log('PASS: emulator /api/save pearl exchange refusals, persistence, idempotency, and leaderboard sync')

  // ------------------------------------------------------------------ 3. Browser E2E + optional screenshots
  const appBase = previewServer.resolvedUrls.local[0].replace(/\/$/, '')
  const makeGuestStore = (gear, pearls, starlights) => {
    const save = createEmptySave(Date.now() - 5 * ECONOMY.dayMs, 'guest')
    save.wallet.pearls = pearls
    save.wallet.earned.pearls = Math.max(pearls, 32_500)
    save.wallet.starlights = starlights
    save.wallet.earned.starlights = starlights
    save.fishing.gear = { ...gear }
    return {
      version: 2,
      legacyImported: true,
      discoveriesImported: true,
      guest: { save, activity: createEmptyActivity(), appliedIds: [] },
      accounts: {},
    }
  }

  let accounts = 0
  /** The exchange pays starlights, so trading needs an account: the same balances, saved in the emulators. */
  const accountWith = async (gear, pearls, starlights) => {
    const uid = `exchange-browser-${accounts++}`
    const save = makeGuestStore(gear, pearls, starlights).guest.save
    // Today's gift is already in, so it can't land in the middle of a trade.
    save.claims[`daily:${localDateKey()}`] = Date.now()
    await auth.createUser({ uid, displayName: 'Exchange visitor' })
    await db.doc(`sites/main/users/${uid}/private/save`).set({ save, imported: true })
    return { uid, token: await auth.createCustomToken(uid) }
  }

  async function openShop(page, visitor, time = 'day') {
    await page.context().route(`https://firestore.googleapis.com/v1/projects/${projectId}/**`, async (route) => {
      const url = new URL(route.request().url())
      const response = await route.fetch({ url: `http://${firestoreHost}${url.pathname}${url.search}` })
      await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } })
    })
    // Guests use the built site; signed-in visitors use the dev server, which knows the Auth emulator.
    const base = visitor.token ? 'http://127.0.0.1:4882' : appBase
    if (!visitor.token) await page.addInitScript((val) => {
      if (!sessionStorage.getItem('__seeded_108')) {
        localStorage.setItem('island-save-v2', JSON.stringify(val))
        sessionStorage.setItem('__seeded_108', '1')
      }
    }, visitor)
    await page.goto(`${base}/?skip&time=${time}#/fishing`, { waitUntil: 'domcontentloaded' })
    const btn = page.locator('.fishing-journal-btn')
    await btn.waitFor({ state: 'visible', timeout: 20_000 })
    if (visitor.token) {
      await page.evaluate(async (token) => {
        const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
        const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
        await signInWithCustomToken(getFirebaseAuth(), token)
      }, visitor.token)
      const save = await page.evaluateHandle(() => import('/src/shared/save.ts'))
      await page.waitForFunction((save) => save.getSaveOwner() && save.isSaveHydrated(), save)
    }
    await btn.click()
    await page.locator('#tackle-tab-shop').click()
    await page.locator('.tackle-exchange').waitFor({ state: 'visible' })
    await page.locator('.tackle-exchange').scrollIntoViewIfNeeded()
    await page.waitForTimeout(250)
  }

  // Locked browser check (3 / 5 rods owned)
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await ctx.newPage()
    const errors = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push(e.message))

    await openShop(page, makeGuestStore({ 'rod:reed': true, 'rod:lantern': true }, 1250, 12))
    assert.equal(await page.locator('.tackle-exchange').getAttribute('data-exchange-state'), 'locked')
    assert.match(await page.locator('[data-exchange-progress]').textContent(), /3 \/ 5 rods owned/)
    const bar = page.locator('.tackle-progress-track')
    assert.equal(await bar.getAttribute('role'), 'progressbar')
    assert.equal(await bar.getAttribute('aria-valuenow'), '3')
    assert.equal(await bar.getAttribute('aria-valuemax'), '5')
    assert.equal(await page.locator('[data-action="exchange"]').count(), 0)
    assert.deepEqual(errors, [], `locked E2E console errors: ${errors.join('; ')}`)
    await ctx.close()
  }

  // Every rod owned but signed out: the exchange explains it needs an account
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await ctx.newPage()
    await openShop(page, makeGuestStore({ 'rod:reed': true, 'rod:lantern': true, 'rod:aurora': true, 'rod:starfall': true }, 1250, 12))
    const exchange = page.locator('.tackle-exchange')
    assert.equal(await exchange.getAttribute('data-exchange-state'), 'locked')
    assert.match(await exchange.textContent(), /Sign in with Google to turn spare pearls into starlights[\s\S]*5 \/ 5 rods owned/)
    assert.equal(await page.locator('[data-action="exchange"]').count(), 0)
    assert.match(await page.locator('[data-pearls]').textContent(), /1,250 pearls/, 'guests still see their pearls in the shack')
    await ctx.close()
  }

  // Unlocked browser check (signed in, 5 / 5 rods owned, 1,250 pearls -> 5 ✦ max)
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await ctx.newPage()
    const errors = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push(e.message))

    const allRods = { 'rod:reed': true, 'rod:lantern': true, 'rod:aurora': true, 'rod:starfall': true }
    const visitor = await accountWith(allRods, 1250, 12)
    await openShop(page, visitor)
    assert.equal(await page.locator('.tackle-exchange').getAttribute('data-exchange-state'), 'unlocked')
    assert.match(await page.locator('.tackle-exchange').textContent(), /5 \/ 5 rods owned/)
    assert.match(await page.locator('[data-exchange-spend]').textContent(), /250 pearls/)
    assert.match(await page.locator('[data-exchange-get]').textContent(), /1 starlight/)
    assert.match(await page.locator('[data-exchange-after]').textContent(), /1,000 pearls · 13 starlights/)

    // Touch targets >= 44px
    for (const sel of [
      '[data-action="exchangeStep"][data-step="dec"]',
      '[data-action="exchangeStep"][data-step="inc"]',
      '[data-action="exchangeStep"][data-step="max"]',
      '[data-exchange-input="number"]',
      '[data-exchange-input="range"]',
      '[data-action="exchange"]',
    ]) {
      const box = await page.locator(sel).boundingBox()
      assert.ok(box && box.height >= 44, `${sel} height should be >= 44px, got ${box?.height}`)
    }

    // Stepper +
    await page.locator('[data-action="exchangeStep"][data-step="inc"]').click()
    assert.equal(await page.locator('[data-exchange-input="number"]').inputValue(), '2')
    assert.match(await page.locator('[data-exchange-spend]').textContent(), /500 pearls/)
    assert.match(await page.locator('[data-exchange-get]').textContent(), /2 starlights/)
    assert.match(await page.locator('[data-exchange-after]').textContent(), /750 pearls · 14 starlights/)

    // Slider to 4
    await page.locator('[data-exchange-input="range"]').fill('4')
    assert.match(await page.locator('[data-exchange-spend]').textContent(), /1,000 pearls/)
    assert.match(await page.locator('[data-exchange-get]').textContent(), /4 starlights/)

    // Max button -> 5
    await page.locator('[data-action="exchangeStep"][data-step="max"]').click()
    assert.match(await page.locator('[data-exchange-spend]').textContent(), /1,250 pearls/)
    assert.match(await page.locator('[data-exchange-get]').textContent(), /5 starlights/)
    assert.match(await page.locator('[data-exchange-after]').textContent(), /0 pearls · 17 starlights/)

    // Open confirm -> Escape cancels and restores focus to exchange button
    const exchangeBtn = page.locator('[data-action="exchange"]')
    await exchangeBtn.click()
    await page.locator('[role="alertdialog"]').waitFor({ state: 'visible' })
    assert.match(await page.locator('[role="alertdialog"]').textContent(), /1,250 pearls for 5 starlights/)
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('[role="alertdialog"]').count(), 0)
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-action')), 'exchange')

    // Confirm exchange via Enter -> balances update, status announced, persists across reload
    await page.keyboard.press('Enter')
    await page.locator('[role="alertdialog"]').waitFor({ state: 'visible' })
    await page.locator('[data-confirm-choice="yes"]').click()
    assert.match(await page.locator('[data-pearls]').textContent(), /^0 pearls$/)
    assert.match(await page.locator('[data-status]').textContent(), /Traded 1,250 pearls for 5 starlights/)
    assert.equal(await page.locator('[data-action="exchange"]').isDisabled(), true)
    assert.match(await page.locator('.tackle-exchange-hint').textContent(), /Need at least 250 pearls/)

    // The account keeps the trade
    await page.waitForFunction((uid) => !JSON.parse(localStorage.getItem('island-save-v2')).accounts[uid].pending.length, visitor.uid)
    const persisted = (await db.doc(`sites/main/users/${visitor.uid}/private/save`).get()).data().save
    assert.equal(persisted.wallet.pearls, 0)
    assert.equal(persisted.wallet.starlights, 17)
    assert.equal(persisted.wallet.earned.starlights, 17)
    assert.equal(persisted.fishing.stats.pearlsExchanged, 1250)
    assert.equal(persisted.fishing.stats.starlightsExchanged, 5)
    assert.deepEqual(errors, [], `unlocked E2E console errors: ${errors.join('; ')}`)
    await ctx.close()
  }
  console.log('PASS: Playwright browser E2E (locked progress, stepper, slider, max, Escape focus restore, confirm, account persistence, touch targets, guest sign-in message)')

  // ------------------------------------------------------------------ 4. Screenshots (desktop + phone, day + night)
  if (takeShots) {
    mkdirSync('roadmap/img', { recursive: true })
    const stitch = async (dataUrls, labels, outPath, w, h) => {
      const p = await browser.newPage({ viewport: { width: w * dataUrls.length, height: h } })
      await p.setContent(`<!doctype html><html><body style="margin:0;background:#111;display:flex;font-family:system-ui,sans-serif">
        ${dataUrls.map((src, i) => `<div style="position:relative;width:${w}px;height:${h}px;overflow:hidden">
          <img src="${src}" style="width:${w}px;height:${h}px;display:block">
          <span style="position:absolute;left:10px;bottom:10px;padding:4px 9px;border-radius:999px;background:rgba(15,15,24,.78);color:#fff;font:600 12px/1 system-ui">${labels[i]}</span>
        </div>`).join('')}
      </body></html>`)
      await p.screenshot({ path: outPath, type: 'jpeg', quality: 84 })
      await p.close()
    }

    const allRods = { 'rod:reed': true, 'rod:lantern': true, 'rod:aurora': true, 'rod:starfall': true }
    const partialRods = { 'rod:reed': true, 'rod:lantern': true }

    const capturePair = async (name, store, viewport, setup) => {
      const urls = []
      const labels = []
      for (const time of ['day', 'night']) {
        const ctx = await browser.newContext({ viewport })
        const page = await ctx.newPage()
        await openShop(page, await store(), time)
        if (setup) await setup(page)
        await page.waitForTimeout(200)
        urls.push(`data:image/jpeg;base64,${(await page.screenshot({ type: 'jpeg', quality: 84 })).toString('base64')}`)
        labels.push(`${name} · ${time}`)
        await ctx.close()
      }
      await stitch(urls, labels, `roadmap/img/108-${name}.jpg`, viewport.width, viewport.height)
    }

    await capturePair('locked-desktop', () => makeGuestStore(partialRods, 1250, 12), { width: 1280, height: 800 })
    await capturePair('locked-phone', () => makeGuestStore(partialRods, 1250, 12), { width: 360, height: 780 })
    await capturePair('unlocked-desktop', () => accountWith(allRods, 1250, 12), { width: 1280, height: 800 }, async (p) => {
      await p.locator('[data-exchange-input="range"]').fill('3')
    })
    await capturePair('unlocked-phone', () => accountWith(allRods, 1250, 12), { width: 360, height: 780 }, async (p) => {
      await p.locator('[data-exchange-input="range"]').fill('3')
    })
    await capturePair('confirm-desktop', () => accountWith(allRods, 1250, 12), { width: 1280, height: 800 }, async (p) => {
      await p.locator('[data-exchange-input="range"]').fill('3')
      await p.locator('[data-action="exchange"]').click()
      await p.locator('[role="alertdialog"]').waitFor({ state: 'visible' })
    })
    console.log('PASS: captured roadmap/img/108-*.jpg screenshots')
  }
} finally {
  await browser.close()
  await previewServer.httpServer.close()
  await apiServer.close()
  await deleteAdminApp(admin)
}
