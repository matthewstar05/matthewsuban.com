import assert from 'node:assert/strict'
import fs from 'node:fs'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import {
  ECONOMY,
  applyAction,
  cottageProgress,
  createEmptyActivity,
  createEmptySave,
  importGuestSave,
  localDateKey,
  normalizeSave,
  pruneClaims,
} from '../src/shared/economy.ts'
import { actOnUserSave } from '../server/saveStore.ts'
import { savesAtPageTime } from './lib/page-time-saves.mjs'

const writeShots = process.argv.includes('--shots')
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
  VITE_FIREBASE_APP_ID: '1:123:web:starlights',
  VITE_FIRESTORE_NAMESPACE: 'main',
  VITE_USE_FIREBASE_EMULATOR: '1',
})

// ------------------------------------------------------------------ 1. Pure reducer & economy unit tests
{
  const t0 = Date.UTC(2026, 11, 19, 12, 0, 0)
  const day0 = '2026-12-19'
  const day1 = '2026-12-20'
  const save0 = createEmptySave(t0 - ECONOMY.dayMs, 'guest')
  const act0 = createEmptyActivity()

  // Daily: +10, duplicate rejected, tz shift <20h rejected, >=20h allowed
  assert.equal(ECONOMY.dailyStarlights, 10)
  const d1 = applyAction(save0, { id: 'd1', type: 'claim', key: `daily:${day0}` }, t0, act0)
  assert.equal(d1.ok, true)
  assert.equal(d1.delta.starlights, 10)
  assert.equal(d1.save.wallet.starlights, 10)
  assert.equal(applyAction(d1.save, { id: 'd1-dup', type: 'claim', key: `daily:${day0}` }, t0 + 1000, d1.activity).error, 'already_claimed')
  assert.equal(applyAction(d1.save, { id: 'd1-tz', type: 'claim', key: `daily:${day1}` }, t0 + ECONOMY.dailyMinIntervalMs - 1, d1.activity).error, 'claim_cooldown')
  // Even without in-memory activity (fresh device reading save.claims), daily cooldown still blocks tz double-dip!
  assert.equal(applyAction(d1.save, { id: 'd1-tz-noact', type: 'claim', key: `daily:${day1}` }, t0 + 60_000, act0).error, 'claim_cooldown')
  const d2 = applyAction(d1.save, { id: 'd2', type: 'claim', key: `daily:${day1}` }, t0 + ECONOMY.dailyMinIntervalMs, d1.activity)
  assert.equal(d2.ok, true)
  assert.equal(d2.save.wallet.starlights, 20)

  // Cottage: +1, >=55s spacing, 60/day cap, 20h rolling cap across tz shift, compact 1-key-per-day storage
  let sCot = save0
  let aCot = act0
  const c1 = applyAction(sCot, { id: 'cot-1', type: 'claim', key: `cottage:${day0}` }, t0, aCot)
  assert.equal(c1.ok, true)
  assert.equal(c1.delta.starlights, 1)
  assert.equal(c1.delta.cottageCount, 1)
  assert.equal(applyAction(c1.save, { id: 'cot-fast', type: 'claim', key: `cottage:${day0}` }, t0 + ECONOMY.cottageMinIntervalMs - 1, c1.activity).error, 'claim_cooldown')
  const c2 = applyAction(c1.save, { id: 'cot-2', type: 'claim', key: `cottage:${day0}` }, t0 + ECONOMY.cottageMinIntervalMs, c1.activity)
  assert.equal(c2.ok, true)
  assert.equal(c2.delta.cottageCount, 2)
  assert.equal(Object.keys(c2.save.claims).filter((k) => k.startsWith('cottage:')).length, 1, 'one compact key per day')

  sCot = c2.save
  aCot = c2.activity
  let tCot = t0 + ECONOMY.cottageMinIntervalMs
  for (let i = 2; i < ECONOMY.cottageDailyCap; i++) {
    tCot += 60_000
    const r = applyAction(sCot, { id: `cot-${i + 1}`, type: 'claim', key: `cottage:${day0}` }, tCot, aCot)
    assert.equal(r.ok, true, `cottage minute ${i + 1} should succeed`)
    sCot = r.save
    aCot = r.activity
  }
  assert.equal(cottageProgress(sCot, day0).count, ECONOMY.cottageDailyCap)
  assert.equal(applyAction(sCot, { id: 'cot-over', type: 'claim', key: `cottage:${day0}` }, tCot + 60_000, aCot).error, 'claim_cooldown')
  assert.equal(applyAction(sCot, { id: 'cot-tz', type: 'claim', key: `cottage:${day1}` }, tCot + 60_000, aCot).error, 'claim_cooldown', 'timezone flip cannot double cottage cap')
  // Once 20h passes, cottage resumes on the new day.
  const cotNext = applyAction(sCot, { id: 'cot-next', type: 'claim', key: `cottage:${day1}` }, t0 + ECONOMY.dailyMinIntervalMs + 60_000, aCot)
  assert.equal(cotNext.ok, true)

  // Cottage pruning & normalization reject forged values
  const oldCottage = pruneClaims({
    [`cottage:${day0}`]: `5:${t0 - ECONOMY.claimRetentionMs - 1000}`,
    [`cottage:${day1}`]: `3:${t0}`,
  }, t0)
  assert.equal(Object.hasOwn(oldCottage, `cottage:${day0}`), false)
  assert.equal(Object.hasOwn(oldCottage, `cottage:${day1}`), true)
  const forged = normalizeSave({
    ...save0,
    claims: { [`cottage:${day0}`]: `999:${t0}`, [`cottage:${day1}`]: `4:${t0}` },
  }, t0, 'guest')
  assert.equal(Object.hasOwn(forged.claims, `cottage:${day0}`), false)
  assert.equal(Object.hasOwn(forged.claims, `cottage:${day1}`), true)

  // Direct claim of fish-daily is rejected
  assert.equal(applyAction(save0, { id: 'fd-cheat', type: 'claim', key: `fish-daily:${day0}` }, t0, act0).error, 'unknown_claim')

  // Chess: won +5, drawn +3, lost +1, spam refused
  const cw = applyAction(save0, { id: 'cw', type: 'chessResult', result: 'won' }, t0, act0)
  assert.equal(cw.ok, true)
  assert.equal(cw.delta.starlights, ECONOMY.chessStarlights.won)
  assert.equal(applyAction(cw.save, { id: 'cw-spam', type: 'chessResult', result: 'won' }, t0 + ECONOMY.chessMinIntervalMs - 1, cw.activity).error, 'chess_too_fast')
  const cd = applyAction(cw.save, { id: 'cd', type: 'chessResult', result: 'drawn' }, t0 + 25_000, cw.activity)
  assert.equal(cd.ok, true)
  assert.equal(cd.delta.starlights, ECONOMY.chessStarlights.drawn)
  const cl = applyAction(cd.save, { id: 'cl', type: 'chessResult', result: 'lost' }, t0 + 50_000, cd.activity)
  assert.equal(cl.ok, true)
  assert.equal(cl.delta.starlights, ECONOMY.chessStarlights.lost)
  assert.equal(cl.save.wallet.starlights, ECONOMY.chessStarlights.won + ECONOMY.chessStarlights.drawn + ECONOMY.chessStarlights.lost)

  // Fishing first catch: 2★=1, 3★=2, 4★=5, 5★=15, 6★=50, once per species + daily +3
  const f1 = applyAction(save0, { id: 'f1', type: 'catch', fishId: 'minnow', size: 6, day: day0 }, t0, act0) // 2★
  assert.equal(f1.ok, true)
  assert.equal(f1.delta.speciesStarlights, 1)
  assert.equal(f1.delta.dailyFirstCatch, true)
  assert.equal(f1.delta.starlights, 1 + 3)

  const f1Again = applyAction(f1.save, { id: 'f1b', type: 'catch', fishId: 'minnow', size: 7, day: day0 }, t0 + 5000, f1.activity)
  assert.equal(f1Again.ok, true)
  assert.equal(f1Again.delta.starlights, undefined, 're-catching same species same day earns 0')

  const f3 = applyAction(f1Again.save, { id: 'f3', type: 'catch', fishId: 'darter', size: 12, day: day0 }, t0 + 10_000, f1Again.activity) // 3★
  assert.equal(f3.delta.speciesStarlights, 2)
  assert.equal(f3.delta.dailyFirstCatch, undefined)
  assert.equal(f3.delta.starlights, 2)

  const f4 = applyAction(f3.save, { id: 'f4', type: 'catch', fishId: 'wishstar', size: 14, day: day0 }, t0 + 15_000, f3.activity) // 4★
  assert.equal(f4.delta.starlights, 5)

  const f5 = applyAction(f4.save, { id: 'f5', type: 'catch', fishId: 'baby_leviathan', size: 95, day: day0 }, t0 + 20_000, f4.activity) // 5★
  assert.equal(f5.delta.starlights, 15)

  const f6 = applyAction(f5.save, { id: 'f6', type: 'catch', fishId: 'whiskers', size: 90, day: day0 }, t0 + 25_000, f5.activity) // 6★
  assert.equal(f6.delta.starlights, 50)

  // Timezone flip on fish-daily blocked inside 20h, allowed after 20h even on repeat species
  const fTz = applyAction(f6.save, { id: 'ftz', type: 'catch', fishId: 'minnow', size: 6, day: day1 }, t0 + 35_000, f6.activity)
  assert.equal(fTz.delta.dailyFirstCatch, undefined)
  assert.equal(fTz.delta.starlights, undefined)
  const fNextDay = applyAction(fTz.save, { id: 'fnext', type: 'catch', fishId: 'minnow', size: 6, day: day1 }, t0 + ECONOMY.dailyMinIntervalMs, fTz.activity)
  assert.equal(fNextDay.delta.dailyFirstCatch, true)
  assert.equal(fNextDay.delta.speciesStarlights, undefined)
  assert.equal(fNextDay.delta.starlights, 3)

  // Invalid fish catch day rejected
  assert.equal(applyAction(save0, { id: 'fbad', type: 'catch', fishId: 'minnow', size: 6, day: '2099-01-01' }, t0, act0).error, 'claim_window')
  assert.equal(applyAction(save0, { id: 'fbaddate', type: 'catch', fishId: 'minnow', size: 6, day: '2026-02-31' }, t0, act0).error, 'invalid_claim')

  // Import clamp allows legitimate day-1 rewards incl. Old Whiskers, clamps forged starlights
  const legitGuest = createEmptySave(t0 - 3600_000, 'guest')
  legitGuest.fishing.journal.whiskers = { n: 1, best: 90, first: day0 }
  legitGuest.wallet = { pearls: 0, starlights: 128, earned: { pearls: 0, starlights: 128 } }
  const legitImp = importGuestSave(createEmptySave(t0, 'cloud'), legitGuest, t0)
  assert.equal(legitImp.ok, true)
  assert.equal(legitImp.clamped, false)
  assert.equal(legitImp.save.wallet.starlights, 128)

  // Signed out: claims and the pearl exchange need an account; catches and chess still count, without starlights
  const guest = { guest: true }
  for (const key of [`daily:${day0}`, `cottage:${day0}`, `starbits:${day0}`, `present:box-coral:${day0}`]) {
    assert.equal(applyAction(save0, { id: 'g-claim', type: 'claim', key }, t0, act0, guest).error, 'sign_in_required', key)
  }
  assert.equal(applyAction(save0, { id: 'g-ex', type: 'exchangePearls', starlights: 1 }, t0, act0, guest).error, 'sign_in_required')
  const gFish = applyAction(save0, { id: 'g-fish', type: 'catch', fishId: 'whiskers', size: 90, day: day0 }, t0, act0, guest)
  assert.equal(gFish.ok, true)
  assert.equal(gFish.delta.isNew, true)
  assert.equal(gFish.delta.starlights, undefined)
  assert.equal(gFish.save.fishing.journal.whiskers.n, 1)
  assert.deepEqual(gFish.save.claims, {}, 'a guest catch leaves the daily first catch for the account')
  const gChess = applyAction(gFish.save, { id: 'g-chess', type: 'chessResult', result: 'won' }, t0, gFish.activity, guest)
  assert.equal(gChess.save.chess.won, 1)
  assert.equal(gChess.delta.starlights, undefined)
  assert.equal(gChess.save.wallet.earned.starlights, 0)

  console.log('PASS: pure starlight reducer unit tests (daily, cottage, chess, fishing, pruning, import clamp)')
}

// ------------------------------------------------------------------ 2. Verify zero Firebase SDK in production island entry
if (fs.existsSync('dist/index.html')) {
  const html = fs.readFileSync('dist/index.html', 'utf8')
  const staticImports = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1])
  const seen = new Set()
  const queue = [...staticImports]
  while (queue.length) {
    const file = queue.shift()
    if (!file || seen.has(file)) continue
    seen.add(file)
    const full = path.join('dist', file)
    if (!fs.existsSync(full)) continue
    const code = fs.readFileSync(full, 'utf8')
    for (const m of code.matchAll(/import\s*(?:[^"']*from\s*)?["']\.\/([^"']+\.js)["']/g)) {
      queue.push(`assets/${m[1]}`)
    }
  }
  const sdkChunks = [...seen].filter((file) => /firebase|index\.esm/i.test(file))
  assert.deepEqual(sdkChunks, [], `island static entry must not include Firebase SDK chunks: ${sdkChunks.join(', ')}`)
  console.log(`PASS: production island entry has zero Firebase SDK chunks (${seen.size} static chunks)`)
}

const admin = initializeApp({ projectId }, 'starlights-test')
const auth = getAuth(admin)
const db = getFirestore(admin)
const PORT = 4872
const BASE = `http://127.0.0.1:${PORT}`
const vite = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true } })
await vite.listen()

const uids = ['sl-server', 'sl-import', 'sl-browser', 'sl-cottage', 'sl-rollover', 'sl-idle']
const tokens = {}
for (const uid of uids) {
  await auth.createUser({ uid, displayName: `Starlight ${uid}` })
  tokens[uid] = await auth.createCustomToken(uid)
}

const errors = []
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})

async function api(body, idToken) {
  const res = await fetch(`${BASE}/api/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  })
  return { status: res.status, data: await res.json() }
}

async function idTokenFor(uid) {
  const resp = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokens[uid], returnSecureToken: true }),
    },
  )
  const json = await resp.json()
  assert.ok(json.idToken, `failed to exchange token for ${uid}`)
  return json.idToken
}

async function routeExternal(context) {
  await context.route(`https://firestore.googleapis.com/v1/projects/${projectId}/**`, async (route) => {
    const upstream = new URL(route.request().url())
    const response = await route.fetch({ url: `http://${process.env.FIRESTORE_EMULATOR_HOST}${upstream.pathname}${upstream.search}` })
    await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } })
  })
  await context.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ body: '', contentType: 'text/javascript' }))
  await context.route('https://www.youtube-nocookie.com/embed/**', (route) => route.fulfill({ body: '', contentType: 'text/html' }))
  await context.route('**/api/hevy**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ workouts: [], updatedAt: null }) }))
}

function attachConsole(page, label) {
  page.on('pageerror', (err) => errors.push(`${label} pageerror: ${err}`))
  page.on('console', (msg) => {
    const text = msg.text()
    if (msg.type() === 'error' || msg.type() === 'warning') {
      if (/SwiftShader|ReadPixels|GPU stall|webgl/i.test(text)) return
      errors.push(`${label} console.${msg.type()}: ${text} (${msg.location().url})`)
    }
  })
}

async function saveShot(page, name) {
  if (!writeShots) return
  await mkdir('roadmap/img', { recursive: true })
  await page.screenshot({ path: `roadmap/img/${name}`, type: 'jpeg', quality: 82 })
}

async function waitForEnter(page) {
  const enter = page.locator('#enter')
  await enter.waitFor({ state: 'visible', timeout: 45_000 })
  await page.waitForFunction(() => {
    const btn = document.querySelector('#enter')
    return btn && !btn.disabled
  }, { timeout: 45_000 })
  await enter.click()
  await page.locator('#hud:not(.hidden)').waitFor({ state: 'visible', timeout: 15_000 })
}

async function signInPage(page, token) {
  await page.evaluate(async (tok) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    await signInWithCustomToken(getFirebaseAuth(), tok)
  }, token)
  await page.waitForFunction(
    () => document.querySelector('[data-currency-toggle]')?.getAttribute('data-state') === 'signed-in',
    { timeout: 20_000 },
  )
}

async function setIslandPhase(page, phase) {
  await page.evaluate((p) => {
    const picker = document.querySelector('#toggle-time')
    if (picker) picker.click()
    const chip = document.querySelector(`.tp-chip[data-phase="${p}"]`)
    if (chip) chip.click()
    else {
      document.body.dataset.phase = p
      document.body.classList.toggle('night', p === 'night')
    }
  }, phase)
  await page.waitForTimeout(1800)
}

try {
  // ------------------------------------------------------------------ 3. Server /api/save & saveStore emulator checks
  {
    const now = Date.now()
    const today = new Date(now).toISOString().slice(0, 10)
    const tomorrow = new Date(now + ECONOMY.dayMs).toISOString().slice(0, 10)
    const tok = await idTokenFor('sl-server')

    const r1 = await api({
      op: 'act',
      actions: [
        { id: 's-d1', type: 'claim', key: `daily:${today}` },
        { id: 's-d2', type: 'claim', key: `daily:${tomorrow}` },
        { id: 's-fd-cheat', type: 'claim', key: `fish-daily:${today}` },
        { id: 's-ch1', type: 'chessResult', result: 'won' },
        { id: 's-ch2', type: 'chessResult', result: 'won' },
        { id: 's-f1', type: 'catch', fishId: 'wishstar', size: 14, day: today },
        { id: 's-cot1', type: 'claim', key: `cottage:${today}` },
        { id: 's-cot-fast', type: 'claim', key: `cottage:${today}` },
      ],
    }, tok)
    assert.equal(r1.status, 200)
    assert.deepEqual(r1.data.results.map((r) => [r.id, r.status, r.error ?? r.delta?.starlights]), [
      ['s-d1', 'applied', 10],
      ['s-d2', 'rejected', 'claim_cooldown'],
      ['s-fd-cheat', 'rejected', 'unknown_claim'],
      ['s-ch1', 'applied', 5],
      ['s-ch2', 'rejected', 'chess_too_fast'],
      ['s-f1', 'applied', 8], // 4★ (5) + daily first catch (3)
      ['s-cot1', 'applied', 1],
      ['s-cot-fast', 'rejected', 'claim_cooldown'],
    ])
    assert.equal(r1.data.save.wallet.starlights, 24)

    // Advance server time explicitly via saveStore to verify 55s spacing, 60/day cap, and species bonus once
    let serverNow = r1.data.save.meta.updatedAt + ECONOMY.cottageMinIntervalMs
    const r2 = await actOnUserSave('sl-server', [{ id: 's-cot2', type: 'claim', key: `cottage:${today}` }], serverNow)
    assert.equal(r2.results[0].status, 'applied')
    assert.equal(r2.results[0].delta.starlights, 1)
    assert.equal(r2.results[0].delta.cottageCount, 2)
    for (let i = 2; i < ECONOMY.cottageDailyCap; i++) {
      serverNow += 60_000
      const ri = await actOnUserSave('sl-server', [{ id: `s-cot-${i + 1}`, type: 'claim', key: `cottage:${today}` }], serverNow)
      assert.equal(ri.results[0].status, 'applied', `server cottage minute ${i + 1}`)
    }
    const rOver = await actOnUserSave('sl-server', [{ id: 's-cot-61', type: 'claim', key: `cottage:${today}` }], serverNow + 60_000)
    assert.equal(rOver.results[0].status, 'rejected')
    assert.equal(rOver.results[0].error, 'claim_cooldown', 'server enforces 60/day cottage cap')

    const rRepeat = await actOnUserSave('sl-server', [
      { id: 's-f2', type: 'catch', fishId: 'wishstar', size: 16, day: today },
    ], serverNow + 10_000)
    assert.equal(rRepeat.results[0].status, 'applied')
    assert.equal(rRepeat.results[0].delta.starlights, undefined, 'repeat wishstar earns 0')
    const rWhiskers = await actOnUserSave('sl-server', [
      { id: 's-f3', type: 'catch', fishId: 'whiskers', size: 92, day: today },
    ], serverNow + 20_000)
    assert.equal(rWhiskers.results[0].status, 'applied')
    assert.equal(rWhiskers.results[0].delta.starlights, 50, '6★ whiskers earns 50 once')

    // Guest import seeds cottage & daily & fish-daily cooldowns
    const impTok = await idTokenFor('sl-import')
    const gSave = createEmptySave(now - 1000, 'guest')
    gSave.claims[`daily:${today}`] = now
    gSave.claims[`fish-daily:${today}`] = now
    gSave.claims[`cottage:${today}`] = `60:${now}`
    gSave.wallet = { pearls: 0, starlights: 73, earned: { pearls: 0, starlights: 73 } }
    const impRes = await api({ op: 'import', save: gSave }, impTok)
    assert.equal(impRes.status, 200)
    const afterImp = await api({
      op: 'act',
      actions: [
        { id: 'imp-d2', type: 'claim', key: `daily:${tomorrow}` },
        { id: 'imp-cot', type: 'claim', key: `cottage:${tomorrow}` },
        { id: 'imp-fish', type: 'catch', fishId: 'minnow', size: 6, day: tomorrow },
      ],
    }, impTok)
    assert.equal(afterImp.data.results[0].error, 'claim_cooldown')
    assert.equal(afterImp.data.results[1].error, 'claim_cooldown', 'imported cottage 60 cap blocks tz flip')
    assert.equal(afterImp.data.results[2].delta.dailyFirstCatch, undefined, 'imported fish-daily cooldown blocks tz flip')
    assert.equal(afterImp.data.results[2].delta.speciesStarlights, 1, 'new species still awards species bonus')

    console.log('PASS: /api/save & saveStore starlight enforcement (daily, cottage, chess, fishing, import cooldowns)')
  }

  // ------------------------------------------------------------------ 4. Browser: Island 10s daily claim (signed in) + screenshots
  {
    const baseTime = new Date(2026, 11, 19, 11, 0, 0)
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
    await routeExternal(context)
    const page = await context.newPage()
    page.setDefaultTimeout(45_000)
    attachConsole(page, 'island-daily')
    await savesAtPageTime(context, 'sl-browser')
    await page.clock.install({ time: baseTime })
    await page.goto(`${BASE}/?time=day`)
    await waitForEnter(page)
    await page.clock.runFor(1500)
    await signInPage(page, tokens['sl-browser'])

    // Test visibility pause: hide tab for 12 s before advancing while visible
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.clock.runFor(12_000)
    assert.equal(await page.locator('[data-currency-exact="starlights"]').textContent(), '0', 'hidden tab pauses 10 s daily timer')
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
    })

    // Wait 9 s visible: must NOT have claimed yet
    await page.clock.runFor(7000)
    assert.equal(await page.locator('[data-currency-exact="starlights"]').textContent(), '0', 'not claimed before 10 s')

    // Advance past 10 s visible: claims +10 daily starlights and celebrates!
    await page.clock.runFor(4500)
    await page.waitForFunction(() => document.querySelector('.starlight-toast')?.classList.contains('show'), { timeout: 10_000 })
    assert.match(await page.locator('.starlight-toast').textContent(), /\+10[\s\S]*daily starlights/i)
    const sawFly = await page.locator('.cc-flying-starlights').count()
    assert.ok(sawFly >= 1, `expected flying starlights when signed in, got ${sawFly}`)
    await page.waitForTimeout(350)
    await saveShot(page, '105-island-desktop-day-daily.jpg')
    await page.waitForFunction(() => document.querySelector('[data-currency-exact="starlights"]')?.textContent === '10', { timeout: 10_000 })

    // Verify dropdown "where starlights come from" list & toast stays clear of dropdown
    await page.locator('[data-currency-toggle]').click()
    await page.waitForTimeout(360)
    const dropdownText = await page.locator('[data-currency-sources]').textContent()
    assert.match(dropdownText, /where starlights come from/i)
    assert.match(dropdownText, /\+10 daily visit/i)
    assert.match(dropdownText, /\+1 each active minute in the cottage/i)
    assert.match(dropdownText, /\+5 \/ \+3 \/ \+1 chess/i)
    assert.match(dropdownText, /\+1–50 first catch/i)
    const overlap = await page.evaluate(() => {
      const toast = document.querySelector('.starlight-toast')
      const panel = document.querySelector('#currency-panel')
      if (!toast || !panel || toast.hidden || panel.hidden || !toast.classList.contains('show')) return false
      const a = toast.getBoundingClientRect()
      const b = panel.getBoundingClientRect()
      return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
        && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
    })
    assert.equal(overlap, false, 'starlight toast must not overlap the open currency dropdown')
    await saveShot(page, '105-island-dropdown-sources.jpg')
    await page.keyboard.press('Escape')

    // Re-capture celebration toast at night & phone 360px (wait for previous toast to dismiss cleanly)
    await setIslandPhase(page, 'night')
    await page.clock.runFor(4500)
    await page.evaluate(async () => {
      const { celebrateStarlights } = await import('/src/shared/starlights.ts')
      celebrateStarlights(10, 'daily starlights')
    })
    await page.waitForFunction(() => document.querySelector('.starlight-toast')?.classList.contains('show'))
    await page.waitForTimeout(350)
    await saveShot(page, '105-island-desktop-night-daily.jpg')

    await page.setViewportSize({ width: 360, height: 800 })
    await setIslandPhase(page, 'day')
    await page.waitForTimeout(300)
    await page.clock.runFor(4500)
    await page.evaluate(async () => {
      const { celebrateStarlights } = await import('/src/shared/starlights.ts')
      celebrateStarlights(10, 'daily starlights')
    })
    await page.waitForFunction(() => document.querySelector('.starlight-toast')?.classList.contains('show'))
    await page.waitForTimeout(350)
    await saveShot(page, '105-island-phone-day-daily.jpg')
    await setIslandPhase(page, 'night')
    await page.clock.runFor(4500)
    await page.evaluate(async () => {
      const { celebrateStarlights } = await import('/src/shared/starlights.ts')
      celebrateStarlights(10, 'daily starlights')
    })
    await page.waitForFunction(() => document.querySelector('.starlight-toast')?.classList.contains('show'))
    await page.waitForTimeout(350)
    await saveShot(page, '105-island-phone-night-daily.jpg')

    // Test chess win celebration & fishing catch-card starlight badge screenshots
    await page.setViewportSize({ width: 1440, height: 900 })
    await setIslandPhase(page, 'day')
    await page.evaluate(async () => {
      const { recordChessResult } = await import('/src/shared/save.ts')
      const { celebrateStarlights } = await import('/src/shared/starlights.ts')
      const r = recordChessResult('won')
      if (!r.ok || r.delta.starlights !== 5) throw new Error(`expected +5 chess win, got ${JSON.stringify(r)}`)
      celebrateStarlights(5, 'chess win')
    })
    await page.waitForFunction(() => document.querySelector('[data-currency-exact="starlights"]')?.textContent === '15', { timeout: 10_000 })

    // Fishing first-catch badge via real Fishing record()
    const catchRes = await page.evaluate(async () => {
      const { record } = await import('/src/fishing/fish.ts')
      const { FISH } = await import('/src/fishing/species.ts')
      const wish = FISH.find((f) => f.id === 'wishstar')
      return record(wish, 15)
    })
    assert.equal(catchRes.speciesStarlights, 5)
    assert.equal(catchRes.dailyFirstCatch, true)
    assert.equal(catchRes.starlights, 8)
    await page.waitForFunction(() => document.querySelector('[data-currency-exact="starlights"]')?.textContent === '23', { timeout: 10_000 })

    // Re-catching wishstar returns 0 starlights
    const catchRepeat = await page.evaluate(async () => {
      const { record } = await import('/src/fishing/fish.ts')
      const { FISH } = await import('/src/fishing/species.ts')
      const wish = FISH.find((f) => f.id === 'wishstar')
      return record(wish, 16)
    })
    assert.equal(catchRepeat.starlights, 0, 'repeat species catch returns 0 starlights')

    await context.close()
    console.log('PASS: island 10 s daily claim, hidden pause, dropdown sources, chess win, fishing first-catch & screenshots')
  }

  // ------------------------------------------------------------------ 5. Browser: nothing for guests, then the signed-in midnight rollover
  {
    const nearMidnight = new Date(2026, 11, 19, 23, 59, 55)
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
    await routeExternal(context)
    const page = await context.newPage()
    page.setDefaultTimeout(45_000)
    attachConsole(page, 'island-rollover')
    await savesAtPageTime(context, 'sl-rollover')
    await page.clock.install({ time: nearMidnight })
    const seeded = createEmptySave(nearMidnight.getTime() - 5 * ECONOMY.dayMs, 'cloud')
    seeded.claims['daily:2026-12-19'] = nearMidnight.getTime() - 3_600_000
    seeded.wallet = { pearls: 0, starlights: 10, earned: { pearls: 0, starlights: 10 } }
    await db.doc('sites/main/users/sl-rollover/private/save').set({ save: seeded, imported: true })
    await page.goto(`${BASE}/?time=day`)
    await waitForEnter(page)

    // Signed out: well past 10 s on a brand new day, with no gift and no toast
    await page.clock.runFor(20_000)
    assert.equal(await page.locator('[data-currency-toggle]').getAttribute('data-state'), 'guest')
    assert.equal(await page.locator('[data-currency-exact="starlights"]').textContent(), '0', 'guests get no daily starlights')
    assert.equal(await page.locator('.starlight-toast.show').count(), 0)
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('island-save-v2'))?.guest.save.claims ?? {}), {})

    // Signed in: yesterday's gift was an hour ago, so midnight must NOT double-claim
    await signInPage(page, tokens['sl-rollover'])
    await page.waitForFunction(() => document.querySelector('[data-currency-exact="starlights"]')?.textContent === '10')
    await page.clock.runFor(16_000)
    assert.equal(await page.locator('[data-currency-exact="starlights"]').textContent(), '10', 'midnight <20h does not double-claim')

    // 20 hours later, still on the new day -> claims +10!
    await page.clock.fastForward(20 * 3_600_000)
    await page.clock.runFor(2000)
    await page.waitForFunction(() => document.querySelector('.starlight-toast')?.classList.contains('show'), { timeout: 10_000 })
    assert.match(await page.locator('.starlight-toast').textContent(), /\+10[\s\S]*daily starlights/i)
    await page.waitForFunction(() => document.querySelector('[data-currency-exact="starlights"]')?.textContent === '20')

    await context.close()
    console.log('PASS: no daily gift for guests & signed-in midnight rollover (blocked <20h, allowed >=20h)')
  }

  // ------------------------------------------------------------------ 6a. Browser: Cottage signed-in minute claim + screenshots + server blocks fake-clock spam
  {
    const baseTime = new Date()
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
    await routeExternal(context)
    const page = await context.newPage()
    page.setDefaultTimeout(45_000)
    attachConsole(page, 'cottage-minute')
    await page.clock.install({ time: baseTime })

    const today = localDateKey(baseTime.getTime())
    const seeded = createEmptySave(baseTime.getTime() - ECONOMY.dayMs, 'cloud')
    seeded.claims[`daily:${today}`] = baseTime.getTime() - 3600_000
    seeded.wallet = { pearls: 0, starlights: 10, earned: { pearls: 0, starlights: 10 } }
    await db.doc('sites/main/users/sl-cottage/private/save').set({ save: seeded, imported: true })

    await page.goto(`${BASE}/cottage/?time=day`)
    await page.locator('body.ready').waitFor({ timeout: 45_000 })
    await page.clock.runFor(2500)
    await signInPage(page, tokens['sl-cottage'])
    await page.waitForFunction(() => document.querySelector('[data-currency-exact="starlights"]')?.textContent === '10', { timeout: 15_000 })

    // Advance up to 65 s in 1 s steps so we catch the toast the instant it pops (before its 3.8 s auto-hide)
    await page.mouse.move(400, 300)
    let sawCottageToast = false
    for (let i = 0; i < 65; i++) {
      await page.clock.runFor(1000)
      if (await page.evaluate(() => Boolean(document.querySelector('.starlight-toast')?.classList.contains('show')))) {
        sawCottageToast = true
        break
      }
    }
    assert.equal(sawCottageToast, true, 'cottage minute toast should appear at 60 s active')
    assert.match(await page.locator('.starlight-toast').textContent(), /\+1[\s\S]*cottage minute/i)
    await saveShot(page, '105-cottage-desktop-day-minute.jpg')
    await page.waitForFunction(() => document.querySelector('[data-currency-exact="starlights"]')?.textContent === '11', { timeout: 10_000 })

    // Wait for the day toast to auto-dismiss cleanly, then switch cottage to real night & capture screenshots
    await page.clock.runFor(4500)
    await page.evaluate(() => {
      const c = window.cottage
      if (c?.dayNight && !c.dayNight.isNight) c.dayNight.toggle()
    })
    await page.waitForTimeout(1400)
    await page.evaluate(async () => {
      const { celebrateStarlights } = await import('/src/shared/starlights.ts')
      celebrateStarlights(1, 'cottage minute')
    })
    await page.waitForFunction(() => document.querySelector('.starlight-toast')?.classList.contains('show'), { timeout: 10_000 })
    await page.waitForTimeout(350)
    const nightBg = await page.locator('.starlight-toast').evaluate((el) => getComputedStyle(el).backgroundColor)
    assert.match(nightBg, /rgba?\(255,\s*250,\s*236/, `cottage toast stays warm cream at night, got ${nightBg}`)
    await saveShot(page, '105-cottage-desktop-night-minute.jpg')

    await page.setViewportSize({ width: 360, height: 800 })
    await page.waitForTimeout(600)
    await page.clock.runFor(4500)
    await page.evaluate(async () => {
      const { celebrateStarlights } = await import('/src/shared/starlights.ts')
      celebrateStarlights(1, 'cottage minute')
    })
    await page.waitForFunction(() => document.querySelector('.starlight-toast')?.classList.contains('show'), { timeout: 10_000 })
    await page.waitForTimeout(350)
    await saveShot(page, '105-cottage-phone-night-minute.jpg')

    await page.evaluate(() => {
      const c = window.cottage
      if (c?.dayNight && c.dayNight.isNight) c.dayNight.toggle()
    })
    await page.waitForTimeout(1400)
    await page.clock.runFor(4500)
    await page.evaluate(async () => {
      const { celebrateStarlights } = await import('/src/shared/starlights.ts')
      celebrateStarlights(1, 'cottage minute')
    })
    await page.waitForFunction(() => document.querySelector('.starlight-toast')?.classList.contains('show'), { timeout: 10_000 })
    await page.waitForTimeout(350)
    await saveShot(page, '105-cottage-phone-day-minute.jpg')

    // Fast-forwarding fake clock by another minute must be rejected by real server wall time!
    await page.mouse.down()
    await page.mouse.up()
    await page.clock.runFor(61_000)
    await page.waitForTimeout(600)
    const serverAfter = await db.doc('sites/main/users/sl-cottage/private/save').get()
    assert.equal(serverAfter.data().save.wallet.starlights, 11, 'real server rejects fake-clock second cottage claim inside 55s')

    await context.close()
    console.log('PASS: cottage signed-in minute claim, screenshots & fake-clock spam blocked by server')
  }

  // ------------------------------------------------------------------ 6b. Browser: no cottage minutes for guests; signed-in idle pause & resume (fake clock)
  {
    const baseTime = new Date(2026, 11, 19, 14, 0, 0)
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
    await routeExternal(context)
    const page = await context.newPage()
    page.setDefaultTimeout(45_000)
    attachConsole(page, 'cottage-idle')
    await savesAtPageTime(context, 'sl-idle')
    await page.clock.install({ time: baseTime })
    const seeded = createEmptySave(baseTime.getTime() - 5 * ECONOMY.dayMs, 'cloud')
    seeded.claims['daily:2026-12-19'] = baseTime.getTime() - 3_600_000
    seeded.wallet = { pearls: 0, starlights: 10, earned: { pearls: 0, starlights: 10 } }
    await db.doc('sites/main/users/sl-idle/private/save').set({ save: seeded, imported: true })

    await page.goto(`${BASE}/cottage/?time=day`)
    await page.locator('body.ready').waitFor({ timeout: 45_000 })
    const balance = async () => Number((await page.locator('[data-currency-exact="starlights"]').textContent()).replace(/,/g, ''))
    // One minute at a time, letting each claim settle before the next one is due.
    const minutes = async (count) => {
      for (let i = 0; i < count; i++) {
        await page.clock.runFor(60_000)
        await page.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('island-save-v2')).accounts).every((a) => !a.pending.length))
      }
    }

    // Signed out: an active minute earns nothing
    await page.mouse.move(300, 300)
    await page.clock.runFor(61_000)
    assert.equal(await balance(), 0, 'guests earn no cottage minutes')
    assert.equal(await page.locator('.starlight-toast.show').count(), 0)

    // Signed in: the first active minute earns +1
    await signInPage(page, tokens['sl-idle'])
    await page.waitForFunction(() => document.querySelector('[data-currency-exact="starlights"]')?.textContent === '10')
    await page.mouse.move(400, 320)
    await page.clock.runFor(61_000)
    await page.waitForFunction(() => document.querySelector('[data-currency-exact="starlights"]')?.textContent === '11', { timeout: 10_000 })

    // Idle 14 minutes with no input: stops awarding past the ~10-minute active window!
    await minutes(14)
    const afterIdle = await balance()
    assert.ok(afterIdle >= 12 && afterIdle <= 21, `expected active window to cap idle earnings (got ${afterIdle})`)
    await minutes(4)
    assert.equal(await balance(), afterIdle, 'no more starlights while still idle')

    // User interaction resumes earning after 1 active minute
    await page.mouse.down()
    await page.mouse.up()
    await page.clock.runFor(61_000)
    await page.waitForFunction(
      (expected) => Number(document.querySelector('[data-currency-exact="starlights"]')?.textContent?.replace(/,/g, '')) === expected,
      afterIdle + 1,
      { timeout: 10_000 },
    )

    await context.close()
    console.log('PASS: guests earn no cottage minutes; signed-in idle pause (~10 min) & resume on interaction')
  }

  assert.deepEqual(errors, [], `Console/page errors:\n${errors.join('\n')}`)
  console.log('PASS: all starlight tests passed with zero console/page errors')
} finally {
  await browser.close()
  await vite.close()
  await Promise.all(uids.map((uid) => auth.deleteUser(uid).catch(() => {})))
  await deleteApp(admin)
}
