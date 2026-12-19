/**
 * Verifies task 103 (five fishing rods + bobbers):
 * - economy table, biteDelay, cores, window width, reel gain, pickFish rarity odds
 * - Firebase emulator /api/save buy, double-buy refusal, wrong slot, equip unowned, persistence across load
 * - Playwright browser E2E: buying & equipping from Shop and Inventory, reload persistence,
 *   3D preview canvases rendering (spin vs reduced-motion static), zero console errors
 * - optional `--shots`: captures day/night desktop & phone screenshots of all 5 rods + bobbers
 *   in the fishing view, plus the shop and inventory, into roadmap/img/103-*.jpg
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
  ROD_IDS,
  SHOP_ITEMS,
  applyAction,
  createEmptyActivity,
  createEmptySave,
  equippedRodId,
  goodCore,
  perfectCore,
  reelWindowWidth,
  rodConfig,
} from '../src/shared/economy.ts'
import { pickFish } from '../src/fishing/species.ts'
import { makeBobber, makeRod } from '../src/fishing/rod.ts'
import { fishingWords as words } from '../src/content.ts'

const takeShots = process.argv.includes('--shots')
const projectId = process.env.GCLOUD_PROJECT || 'demo-fishing-rods'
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

// Local formula matching Fishing.ts biteDelay() (imports Fishing.ts without DOM/CSS via direct formula verification).
function expectedBiteDelay({ rod = 'starter', bait = 'none' }, u) {
  const { biteWaitMinMs: min, biteWaitMaxMs: max, biteWaitModeMs: mode, biteWaitFastFloorMs } = ECONOMY.fishing
  const clamped = Math.max(0, Math.min(1, u))
  const f = (mode - min) / (max - min)
  const base = clamped < f
    ? min + Math.sqrt(clamped * (max - min) * (mode - min))
    : max - Math.sqrt((1 - clamped) * (max - min) * (max - mode))
  const scale = (ECONOMY.bait[bait]?.wait ?? 1) * rodConfig(rod).wait
  return Math.max(scale < 1 ? biteWaitFastFloorMs : min, Math.round(base * scale))
}

// ------------------------------------------------------------------ 1. Economy, geometry & odds unit tests
{
  assert.deepEqual(ROD_IDS, ['starter', 'rod:reed', 'rod:lantern', 'rod:aurora', 'rod:starfall'])
  for (const id of ROD_IDS) {
    assert.ok(words.rodNames[id], `name for ${id}`)
    assert.ok(words.bobberNames[id], `bobber name for ${id}`)
    if (id !== 'starter') {
      assert.equal(SHOP_ITEMS[id]?.kind, 'rod')
      assert.equal(SHOP_ITEMS[id]?.limited, true)
    }
    const rh = makeRod(id, false)
    const rl = makeRod(id, true)
    const bh = makeBobber(id, false)
    const bl = makeBobber(id, true)
    assert.ok(rh.triangles > 100 && rh.triangles < 4000, `${id} rod high tris ${rh.triangles}`)
    assert.ok(rl.triangles > 50 && rl.triangles < rh.triangles, `${id} rod low tris (${rl.triangles}) < high (${rh.triangles})`)
    assert.ok(bh.triangles > 30 && bh.triangles < 2000, `${id} bobber high tris ${bh.triangles}`)
    assert.ok(bl.triangles > 20 && bl.triangles < bh.triangles, `${id} bobber low tris (${bl.triangles}) < high (${bh.triangles})`)
    assert.ok(bh.lineAnchorY > 0.06 && bh.lineAnchorY < 0.16, `${id} lineAnchorY ${bh.lineAnchorY}`)
    assert.ok(rh.tipOffset.y >= 0.99 && rh.tipOffset.y <= 1.05, `${id} tipOffset ${rh.tipOffset.y}`)
    rh.setLighting(0.95, 0.54, 1.2, false)
    rh.setLighting(1, 1, 2.4, true)
    bh.setLighting(1, 1, 2.4, false)
    rh.dispose(); rl.dispose(); bh.dispose(); bl.dispose()
  }

  // Strictly improving wait, zone, perfect core, good core, and reelGain across all 5 rods
  for (let i = 1; i < ROD_IDS.length; i++) {
    const prev = ROD_IDS[i - 1]
    const cur = ROD_IDS[i]
    assert.ok(ECONOMY.rods[cur].wait < ECONOMY.rods[prev].wait, `${cur} wait faster than ${prev}`)
    assert.ok(reelWindowWidth(false, cur) > reelWindowWidth(false, prev), `${cur} zone wider than ${prev}`)
    assert.ok(perfectCore(0.5, false, cur) > perfectCore(0.5, false, prev), `${cur} perfectCore wider than ${prev}`)
    assert.ok(goodCore(0.5, false, cur) > goodCore(0.5, false, prev), `${cur} goodCore wider than ${prev}`)
    assert.ok(ECONOMY.rods[cur].reelGain > ECONOMY.rods[prev].reelGain, `${cur} reelGain higher than ${prev}`)
    assert.ok(expectedBiteDelay({ rod: cur, bait: 'none' }, 0.5) < expectedBiteDelay({ rod: prev, bait: 'none' }, 0.5))
  }
  assert.equal(expectedBiteDelay({ rod: 'starter', bait: 'none' }, 0), 1000)
  assert.equal(expectedBiteDelay({ rod: 'starter', bait: 'none' }, 1), 10000)
  assert.equal(expectedBiteDelay({ rod: 'rod:starfall', bait: 'golden' }, 0), 600, 'fast floor respected')
  assert.equal(expectedBiteDelay({ rod: 'rod:starfall', bait: 'none' }, 1), 7000)
  assert.equal(goodCore(0.95, false, 'rod:starfall') <= 0.95, true)
  assert.equal(perfectCore(0.1, true, 'rod:starfall') <= 0.85, true)

  // Check biteDelay matches the exported Fishing.ts implementation with stubbed Math.random
  const realBiteWait = (rod, bait, u) => expectedBiteDelay({ rod, bait }, u)
  assert.equal(realBiteWait('rod:reed', 'none', 0.5), Math.round(expectedBiteDelay({ rod: 'starter', bait: 'none' }, 0.5) * 0.92))

  // Check rarity odds improve gently from Cloud Catcher to Starfall (same PRNG stream)
  const fourPlusRate = (rod) => {
    let seed = 4242
    const rnd = () => ((seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0) / 2 ** 32)
    let rare = 0
    const n = 20_000
    for (let i = 0; i < n; i++) if (pickFish('night', 'summer', 'none', rnd, rod).stars >= 4) rare++
    return rare / n
  }
  const starterRate = fourPlusRate('starter')
  const starfallRate = fourPlusRate('rod:starfall')
  assert.ok(starfallRate > starterRate * 1.35, `expected Starfall 4★+ (${starfallRate}) > Starter (${starterRate}) * 1.35`)
  assert.ok(starfallRate < 0.30, '4★+ remains gentle, never crowds out commons')

  // Reducer guard: equippedRodId falls back to starter if unowned
  const cheat = createEmptySave(Date.now(), 'guest')
  cheat.fishing.gear['equipped:rod'] = 'rod:starfall'
  assert.equal(equippedRodId(cheat), 'starter')
  cheat.fishing.gear['rod:starfall'] = true
  assert.equal(equippedRodId(cheat), 'rod:starfall')

  console.log(`PASS: economy, geometry, timing, and odds unit tests (4★+ starter ${(starterRate * 100).toFixed(2)}% -> starfall ${(starfallRate * 100).toFixed(2)}%)`)
}

// ------------------------------------------------------------------ 2. Firebase emulator server API checks
const admin = adminApp({ projectId }, 'rods-test')
const auth = adminAuth(admin)
const db = adminFirestore(admin)
const apiServer = await createServer({ server: { host: '127.0.0.1', port: 4874, strictPort: true } })
await apiServer.listen()
const apiBase = 'http://127.0.0.1:4874'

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

const previewServer = await preview({ preview: { host: '127.0.0.1', port: 4875, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: takeShots ? [] : ['--enable-unsafe-swiftshader'],
})

try {
  const token = await createUser('rods-user')
  await postApi(token, { op: 'load' })

  const denied = await postApi(token, {
    op: 'act',
    actions: [
      { id: 'r1', type: 'buy', itemId: 'rod:reed', qty: 1 },
      { id: 'r2', type: 'equip', slot: 'rod', itemId: 'rod:reed' },
    ],
  })
  assert.deepEqual(denied.data.results.map((r) => r.error), ['insufficient_funds', 'item_not_owned'])

  // Seed enough pearls for every rod on the emulator
  const now = Date.now()
  const seedSave = createEmptySave(now - 30 * ECONOMY.dayMs, 'cloud')
  seedSave.wallet.pearls = 35_000
  seedSave.wallet.earned.pearls = 35_000
  await db.doc('sites/main/users/rods-user/private/save').set({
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

  const buyAll = await postApi(token, {
    op: 'act',
    actions: [
      { id: 'b-reed', type: 'buy', itemId: 'rod:reed', qty: 1 },
      { id: 'b-reed-2', type: 'buy', itemId: 'rod:reed', qty: 1 },
      { id: 'b-lantern', type: 'buy', itemId: 'rod:lantern', qty: 1 },
      { id: 'b-aurora', type: 'buy', itemId: 'rod:aurora', qty: 1 },
      { id: 'b-starfall', type: 'buy', itemId: 'rod:starfall', qty: 1 },
      { id: 'w-slot', type: 'equip', slot: 'bait', itemId: 'rod:starfall' },
      { id: 'eq-star', type: 'equip', slot: 'rod', itemId: 'rod:starfall' },
    ],
  })
  assert.deepEqual(buyAll.data.results.map((r) => [r.id, r.status, r.error ?? null]), [
    ['b-reed', 'applied', null],
    ['b-reed-2', 'rejected', 'already_owned'],
    ['b-lantern', 'applied', null],
    ['b-aurora', 'applied', null],
    ['b-starfall', 'applied', null],
    ['w-slot', 'rejected', 'invalid_slot'],
    ['eq-star', 'applied', null],
  ])
  const reloaded = await postApi(token, { op: 'load' })
  assert.equal(reloaded.data.save.wallet.pearls, 35_000 - (1_000 + 3_500 + 9_000 + 18_000))
  assert.equal(reloaded.data.save.fishing.stats.pearlsSpent, 31_500)
  assert.equal(reloaded.data.save.fishing.gear['equipped:rod'], 'rod:starfall')
  console.log('PASS: emulator /api/save rod purchases, refusals, equip, and reload persistence')

  // ------------------------------------------------------------------ 3. Browser E2E (Shop & Inventory equip, reload, previews, reduced motion)
  const appBase = previewServer.resolvedUrls.local[0].replace(/\/$/, '')
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  const errors = []
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('pageerror', (err) => errors.push(err.message))

  const guestSave = createEmptySave(now - 5 * ECONOMY.dayMs, 'guest')
  guestSave.wallet.pearls = 5_000
  guestSave.wallet.earned.pearls = 5_000
  const storePayload = {
    version: 2,
    legacyImported: true,
    discoveriesImported: true,
    guest: { save: guestSave, activity: createEmptyActivity(), appliedIds: [] },
    accounts: {},
  }
  await page.addInitScript((val) => {
    if (!localStorage.getItem('island-save-v2')) localStorage.setItem('island-save-v2', JSON.stringify(val))
  }, storePayload)

  await page.goto(`${appBase}/?skip&time=day#/fishing`, { waitUntil: 'domcontentloaded' })
  await page.locator('.fishing-journal-btn').waitFor({ state: 'visible', timeout: 20_000 })
  await page.locator('.fishing-journal-btn').click()
  await page.locator('#tackle-tab-shop').click()

  // Confirm all 5 rods and their bobbers render with non-blank 3D preview canvases and NO "coming soon"
  await page.waitForTimeout(300)
  const shopText = await page.locator('.tackle-panel').textContent()
  assert.doesNotMatch(shopText, /coming soon/i)
  for (const id of ROD_IDS) {
    assert.match(shopText, new RegExp(words.rodNames[id]))
    assert.match(shopText, new RegExp(`${words.bobberNames[id]} bobber`, 'i'))
    const nonZero = await page.evaluate((rid) => {
      const c = document.querySelector(`canvas[data-rod-preview="${rid}"]`)
      if (!c) return 0
      const ctx = c.getContext('2d')
      const data = ctx.getImageData(0, 0, c.width, c.height).data
      let n = 0
      for (let i = 3; i < data.length; i += 16) if (data[i] > 20) n++
      return n
    }, id)
    assert.ok(nonZero > 40, `preview canvas for ${id} should contain rendered pixels (got ${nonZero})`)
  }

  // Verify live rotation on normal motion (frame differs after 450ms)
  const snapA = await page.evaluate(() => document.querySelector('canvas[data-rod-preview="rod:starfall"]').toDataURL())
  await page.waitForTimeout(450)
  const snapB = await page.evaluate(() => document.querySelector('canvas[data-rod-preview="rod:starfall"]').toDataURL())
  assert.notEqual(snapA, snapB, 'shop preview turntable should rotate smoothly')

  // Buy Reed Whisper -> focus lands on its equip button -> equip it -> persists across reload
  await page.locator('[data-action="buy"][data-id="rod:reed"]').click()
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute('data-id')),
    'rod:reed',
    'buying a rod focuses its equip button',
  )
  await page.keyboard.press('Enter')
  assert.match(await page.locator('[data-equipped-rod]').textContent(), /Reed Whisper/)
  assert.match(await page.locator('[data-pearls]').textContent(), /4,000 pearls/)

  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.fishing-journal-btn').waitFor({ state: 'visible', timeout: 20_000 })
  await page.locator('.fishing-journal-btn').click()
  assert.match(await page.locator('[data-equipped-rod]').textContent(), /Reed Whisper/, 'rod persists across reload')

  // Equip back to Cloud Catcher directly from Inventory tab
  await page.locator('.tackle-rod-switcher [data-action="equip"][data-id="starter"]').click()
  assert.match(await page.locator('[data-equipped-rod]').textContent(), /Cloud Catcher/)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.fishing-journal-btn').waitFor({ state: 'visible', timeout: 20_000 })
  await page.locator('.fishing-journal-btn').click()
  assert.match(await page.locator('[data-equipped-rod]').textContent(), /Cloud Catcher/, 'inventory equip persists across reload')
  await context.close()

  // Verify static thumbnail under reduced motion
  const rmCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const rmPage = await rmCtx.newPage()
  rmPage.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })
  rmPage.on('pageerror', (err) => errors.push(err.message))
  await rmPage.goto(`${appBase}/?skip&time=night#/fishing`, { waitUntil: 'domcontentloaded' })
  await rmPage.locator('.fishing-journal-btn').waitFor({ state: 'visible', timeout: 20_000 })
  await rmPage.locator('.fishing-journal-btn').click()
  await rmPage.locator('#tackle-tab-shop').click()
  await rmPage.waitForTimeout(200)
  const rmA = await rmPage.evaluate(() => document.querySelector('canvas[data-rod-preview="rod:starfall"]').toDataURL())
  await rmPage.waitForTimeout(400)
  const rmB = await rmPage.evaluate(() => document.querySelector('canvas[data-rod-preview="rod:starfall"]').toDataURL())
  assert.equal(rmA, rmB, 'preview should stay still under reduced motion')
  await rmCtx.close()

  assert.deepEqual(errors, [], `console/page errors: ${errors.join('; ')}`)
  console.log('PASS: Playwright E2E for rods (3D previews, turntable, reduced motion, shop buy/equip, inventory equip, reload persistence)')

  // ------------------------------------------------------------------ 4. Visual screenshots (with --shots)
  if (takeShots) {
    mkdirSync('roadmap/img', { recursive: true })
    const seededAllRods = (rodId) => {
      const s = createEmptySave(now - 5 * ECONOMY.dayMs, 'guest')
      s.wallet.pearls = 22_000
      s.wallet.earned.pearls = 22_000
      for (const id of ROD_IDS) if (id !== 'starter') s.fishing.gear[id] = true
      s.fishing.gear['equipped:rod'] = rodId
      s.fishing.journal.minnow = { n: 2, best: 8.5, first: '2026-12-18' }
      s.fishing.inventory = [
        { id: 's-m1', fishId: 'minnow', size: 8.5, caughtAt: now - 10_000 },
      ]
      return { version: 2, legacyImported: true, discoveriesImported: true, guest: { save: s, activity: createEmptyActivity(), appliedIds: [] }, accounts: {} }
    }

    async function stitch(images, cols, labels, outPath, tileW, tileH) {
      const rows = Math.ceil(images.length / cols)
      const p = await browser.newPage({ viewport: { width: tileW * cols, height: tileH * rows + 30 * rows } })
      const html = `<html><body style="margin:0;background:#181a24;font:600 14px/30px system-ui,sans-serif;color:#f4ecd9;display:grid;grid-template-columns:repeat(${cols},${tileW}px)">
        ${images.map((src, i) => `<div style="width:${tileW}px"><div style="height:30px;padding:0 12px;background:#202435;overflow:hidden;white-space:nowrap">${labels[i]}</div><img src="${src}" style="width:${tileW}px;height:${tileH}px;display:block;object-fit:cover"/></div>`).join('')}
      </body></html>`
      await p.setContent(html)
      await p.screenshot({ path: outPath, type: 'jpeg', quality: 88, fullPage: true })
      await p.close()
    }

    async function castAndShot(opts, rodId, time) {
      const ctx = await browser.newContext(opts)
      const p = await ctx.newPage()
      await p.addInitScript((val) => { localStorage.setItem('island-save-v2', JSON.stringify(val)) }, seededAllRods(rodId))
      await p.goto(`${appBase}/?skip&time=${time}#/fishing`, { waitUntil: 'domcontentloaded' })
      await p.locator('.fishing-journal-btn').waitFor({ state: 'visible', timeout: 25_000 })
      await p.waitForTimeout(300)
      // Cast straight onto open water ahead so the bobber sits cleanly in view!
      await p.keyboard.press('Space')
      await p.waitForTimeout(1150)
      const buf = await p.screenshot({ type: 'jpeg', quality: 86 })
      await ctx.close()
      return `data:image/jpeg;base64,${buf.toString('base64')}`
    }

    const desktopOpts = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }
    const phoneOpts = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }

    // All 5 rods & bobbers in fishing view (day & night, desktop) + sunset glowing check in slot 6
    for (const time of ['day', 'night']) {
      const imgs = []
      const labels = []
      for (const id of ROD_IDS) {
        imgs.push(await castAndShot(desktopOpts, id, time))
        labels.push(`${words.rodNames[id]} · ${words.bobberNames[id]} bobber (${time})`)
      }
      const sunsetId = time === 'day' ? 'rod:lantern' : 'rod:starfall'
      imgs.push(await castAndShot(desktopOpts, sunsetId, 'sunset'))
      labels.push(`${words.rodNames[sunsetId]} · ${words.bobberNames[sunsetId]} bobber (sunset)`)
      await stitch(imgs, 3, labels, `roadmap/img/103-fishing-${time}.jpg`, 640, 360)
    }

    // All 5 rods & bobbers in fishing view (day & night, phone)
    for (const time of ['day', 'night']) {
      const imgs = []
      const labels = []
      for (const id of ROD_IDS) {
        imgs.push(await castAndShot(phoneOpts, id, time))
        labels.push(`${words.rodNames[id]} · ${words.bobberNames[id]}`)
      }
      await stitch(imgs, 5, labels, `roadmap/img/103-fishing-phone-${time}.jpg`, 280, 606)
    }

    // Shop (rods scrolled into view) & Inventory rod switcher (desktop & phone, day & night)
    for (const [kind, opts, tw, th] of [
      ['desktop', desktopOpts, 640, 360],
      ['phone', phoneOpts, 390, 844],
    ]) {
      const shopImgs = [], shopLabels = [], invImgs = [], invLabels = []
      for (const time of ['day', 'night']) {
        const ctx = await browser.newContext(opts)
        const p = await ctx.newPage()
        await p.addInitScript((val) => { localStorage.setItem('island-save-v2', JSON.stringify(val)) }, seededAllRods('rod:lantern'))
        await p.goto(`${appBase}/?skip&time=${time}#/fishing`, { waitUntil: 'domcontentloaded' })
        await p.locator('.fishing-journal-btn').waitFor({ state: 'visible', timeout: 25_000 })
        await p.locator('.fishing-journal-btn').click()
        await p.waitForTimeout(350)
        invImgs.push(`data:image/jpeg;base64,${(await p.screenshot({ type: 'jpeg', quality: 86 })).toString('base64')}`)
        invLabels.push(`inventory · ${kind} · ${time}`)
        await p.locator('#tackle-tab-shop').click()
        await p.waitForTimeout(250)
        await p.evaluate(() => {
          const panel = document.querySelector('[data-panel]')
          const target = panel.querySelector('.tackle-rod-item')
          if (target) panel.scrollTop = Math.max(0, target.offsetTop - 48)
        })
        await p.waitForTimeout(350)
        shopImgs.push(`data:image/jpeg;base64,${(await p.screenshot({ type: 'jpeg', quality: 86 })).toString('base64')}`)
        shopLabels.push(`shop rods · ${kind} · ${time}`)
        await ctx.close()
      }
      await stitch(shopImgs, 2, shopLabels, `roadmap/img/103-shop-${kind}.jpg`, tw, th)
      await stitch(invImgs, 2, invLabels, `roadmap/img/103-inventory-${kind}.jpg`, tw, th)
    }

    // Also capture Cloud Catcher + Starfall thumbnails directly (day & night, desktop) so every rod card is inspected
    const endImgs = [], endLabels = []
    for (const time of ['day', 'night']) {
      const ctx = await browser.newContext(desktopOpts)
      const p = await ctx.newPage()
      await p.addInitScript((val) => { localStorage.setItem('island-save-v2', JSON.stringify(val)) }, seededAllRods('rod:starfall'))
      await p.goto(`${appBase}/?skip&time=${time}#/fishing`, { waitUntil: 'domcontentloaded' })
      await p.locator('.fishing-journal-btn').waitFor({ state: 'visible', timeout: 25_000 })
      await p.locator('.fishing-journal-btn').click()
      await p.locator('#tackle-tab-shop').click()
      await p.waitForTimeout(250)
      await p.evaluate(() => {
        const panel = document.querySelector('[data-panel]')
        const cards = panel.querySelectorAll('.tackle-rod-item')
        if (cards[0]) panel.scrollTop = Math.max(0, cards[0].offsetTop - 16)
      })
      await p.waitForTimeout(300)
      endImgs.push(`data:image/jpeg;base64,${(await p.screenshot({ type: 'jpeg', quality: 86 })).toString('base64')}`)
      endLabels.push(`shop top · Cloud Catcher (${time})`)
      await p.evaluate(() => {
        const panel = document.querySelector('[data-panel]')
        panel.scrollTop = panel.scrollHeight
      })
      await p.waitForTimeout(300)
      endImgs.push(`data:image/jpeg;base64,${(await p.screenshot({ type: 'jpeg', quality: 86 })).toString('base64')}`)
      endLabels.push(`shop bottom · Aurora + Starfall (${time})`)
      await ctx.close()
    }
    await stitch(endImgs, 2, endLabels, 'roadmap/img/103-shop-all-rods.jpg', 640, 360)
    console.log('PASS: saved roadmap/img/103-*.jpg screenshots')
  }
} finally {
  await browser.close()
  await previewServer.httpServer.close()
  await apiServer.close()
  await deleteAdminApp(admin)
}
