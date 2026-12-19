/**
 * Regression check for task 81: walk-mode camera clearance/recovery, Selene
 * interaction without soft lock, and interact-then-exit across every hotspot
 * the walker can reach.
 *
 * Run with `node scripts/test-walk-mode.mjs`. Starts its own loopback Vite dev
 * server with the development-only `?forumAdmin` and `?walkdebug` flags.
 * Pass `--headed` to show Chrome, or `--shots <dir>` to save screenshots.
 */
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const args = process.argv.slice(2)
const shotsIdx = args.indexOf('--shots')
const shotsDir = shotsIdx >= 0 ? args[shotsIdx + 1] : null
if (shotsDir) mkdirSync(shotsDir, { recursive: true })

const STAY_IN_WALK = new Set(['selene', 'windmill', 'guitar', 'viola'])
const NAV_TARGETS = {
  door: (url) => url.pathname === '/cottage/' && url.searchParams.get('from') === 'door',
  writing: (url) => url.pathname === '/diary/',
}
const HASH_TARGETS = {
  chess: '#/chess',
  fishing: '#/fishing',
  games: '#/creative/games',
  contact: '#/contact',
  projects: '#/projects',
  studio: '#/creative/studio',
  map: '#/map',
  about: '#/about',
  video: '#/creative/video',
  photography: '#/creative/photography',
  creative: '#/creative',
  'photo:0': '#/creative/photography/1',
}
const CHECK_HOTSPOTS = [
  'selene', 'windmill', 'guitar', 'viola', 'photo:0', 'photography',
  'chess', 'fishing', 'games', 'contact', 'projects', 'studio',
  'map', 'about', 'video', 'creative', 'writing', 'door',
]

const server = await createServer({
  server: { host: '127.0.0.1', port: 0 },
  logLevel: 'error',
})
let browser

async function openWalkPage(base, opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport ?? { width: 1280, height: 800 },
    isMobile: !!opts.mobile,
    hasTouch: !!opts.touch,
  })
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin === base) await route.continue()
    else await route.fulfill({ status: 204, body: '' })
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  await page.goto(`${base}/?skip&forumAdmin&walkdebug`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() =>
    window.exp?.island?.hotspots?.size > 0 &&
    document.querySelector('#toggle-walk')?.getAttribute('aria-disabled') === 'false',
    null, { timeout: 120000 })
  await page.locator('#scene').click({ position: { x: 20, y: 200 } })
  await page.waitForTimeout(2000)
  await page.waitForFunction(() => window.exp.island.hotspots.has('selene'), null, { timeout: 30000 })
  await page.locator('#menu-btn').click()
  await page.locator('#toggle-walk').click()
  await page.waitForFunction(() => window.walk?.active && window.walk.cat, null, { timeout: 60000 })
  await page.waitForTimeout(500)
  return { context, page, errors }
}

async function enterWalkAgain(page) {
  await page.waitForFunction(() => !window.exp.tweening, null, { timeout: 15000 })
  await page.locator('#menu-btn').click()
  await page.locator('#toggle-walk').click()
  await page.waitForFunction(() => window.walk?.active, null, { timeout: 15000 })
  await page.waitForTimeout(150)
}

async function exitToOverview(page) {
  for (let i = 0; i < 4; i++) {
    const done = await page.evaluate(() => location.hash === '#/' || location.hash === '')
    if (done) break
    await page.keyboard.press('Escape')
    await page.waitForTimeout(250)
  }
  await page.waitForFunction(() =>
    (location.hash === '#/' || location.hash === '') &&
    !window.exp.tweening &&
    !window.walk.active &&
    window.exp.controls.enabled,
    null, { timeout: 15000 })
}

try {
  await server.listen()
  const address = server.httpServer.address()
  assert(address && typeof address === 'object', 'Vite did not bind a local port')
  const base = `http://127.0.0.1:${address.port}`
  console.log(`Walk mode test on ${base}`)

  browser = await chromium.launch({
    channel: 'chrome',
    headless: !args.includes('--headed'),
    args: ['--enable-unsafe-swiftshader'],
  })

  // 1. Camera distance route, wall clipping, ground clearance, recovery, and ?walkdebug HUD
  const { context, page, errors } = await openWalkPage(base)
  try {
    const debugHud = await page.locator('.walk-debug').textContent()
    assert(debugHud && debugHud.includes('cam chosen') && debugHud.includes('winner:'), `Missing ?walkdebug readout: ${debugHud}`)

    const cameraReport = await page.evaluate(() => {
      const walk = window.walk
      const exp = window.exp
      const V3 = walk.pos.constructor
      const segments = { tree: [], cottage: [], pond_pier: [], windmill: [], open_meadow: [] }
      const pushCircle = (arr, cx, cz, r, n, pitches = [0.34, 0.2]) => {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2
          for (const p of pitches) arr.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, yaw: a + Math.PI / 2, pitch: p })
        }
      }
      const treeCol = exp.island.colliders.find((c) => c.name === 'wishing_tree')
      if (treeCol) pushCircle(segments.tree, treeCol.pos.x, treeCol.pos.z, 2.8, 12, [0.34, 0.2])
      const dw = exp.island.doorway()
      if (dw) {
        const dc = exp.island.group.worldToLocal(dw.center.clone())
        const out = dw.outward.clone()
        const side = out.clone().cross(new V3(0, 1, 0))
        for (const f of [1.2, 2.2, 3.5, 4.8]) {
          for (const s of [-2.0, -1.0, 0, 1.0, 2.0]) {
            const px = dc.x + out.x * f + side.x * s
            const pz = dc.z + out.z * f + side.z * s
            for (const yaw of [Math.atan2(out.x, out.z), Math.atan2(-out.x, -out.z), Math.atan2(side.x, side.z)]) {
              segments.cottage.push({ x: px, z: pz, yaw, pitch: 0.34 })
            }
          }
        }
      }
      const pondCol = exp.island.colliders.find((c) => c.name === 'pond')
      if (pondCol) pushCircle(segments.pond_pier, pondCol.pos.x, pondCol.pos.z, 3.1, 12, [0.34, 0.18])
      const pierFloor = exp.island.colliders.find((c) => c.name === 'pier_floor')
      if (pierFloor) {
        for (let t = -2.2; t <= 2.2; t += 0.7) {
          const px = pierFloor.pos.x + pierFloor.dirX[0] * t
          const pz = pierFloor.pos.z + pierFloor.dirX[1] * t
          for (const yawOff of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            segments.pond_pier.push({ x: px, z: pz, yaw: Math.atan2(pierFloor.dirX[0], pierFloor.dirX[1]) + yawOff, pitch: 0.34 })
          }
        }
      }
      const wmCol = exp.island.colliders.find((c) => c.name === 'windmill')
      if (wmCol) pushCircle(segments.windmill, wmCol.pos.x, wmCol.pos.z, 3.2, 12, [0.34, 0.22])
      const meadowPts = [
        [1.2, 1.5], [2.5, 2.5], [3.5, 1.0], [4.0, -1.0], [2.0, -1.5], [0.5, 0.0],
        [-1.0, 4.0], [1.0, 4.8], [3.0, 4.5], [5.0, 2.5], [5.5, 0.5], [3.8, -3.5],
        [0.0, 2.5], [-2.5, 2.5], [-4.5, 4.0], [2.2, 6.2],
      ]
      for (const [x, z] of meadowPts) {
        for (const yaw of [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI, (-2 * Math.PI) / 3, -Math.PI / 3]) {
          segments.open_meadow.push({ x, z, yaw, pitch: 0.34 })
        }
      }

      const stats = {}
      const underGround = []
      for (const [seg, pts] of Object.entries(segments)) {
        const rows = []
        for (const pt of pts) {
          walk.camYaw = pt.yaw
          walk.camPitch = pt.pitch
          walk.warp(pt.x, pt.z)
          walk.updateCamera(1)
          const d = walk.cameraDebug()
          const camLocal = exp.island.group.worldToLocal(exp.camera.position.clone())
          const g = walk.sampleGround(camLocal.x, camLocal.y, camLocal.z, 12)
          if (g && camLocal.y < g.y - 0.02) {
            underGround.push({ seg, pt, camY: +camLocal.y.toFixed(2), groundY: +g.y.toFixed(2) })
          }
          rows.push(d)
        }
        const dists = rows.map((r) => r.target).sort((a, b) => a - b)
        const under70 = rows.filter((r) => r.target < 0.7 * r.chosen)
        const reasons = {}
        for (const r of under70) reasons[r.winner] = (reasons[r.winner] ?? 0) + 1
        const median = dists[Math.floor(dists.length / 2)]
        stats[seg] = {
          samples: rows.length,
          medianDist: median,
          medianPct: +((median / 4.9) * 100).toFixed(1),
          minDist: dists[0],
          under70Count: under70.length,
          under70Pct: +((under70.length / rows.length) * 100).toFixed(1),
          reasons,
        }
      }

      // Low-pitch open meadow check (pitch = 0.14)
      let lowPitchUnder = 0
      for (const [x, z] of meadowPts) {
        for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          walk.camYaw = yaw
          walk.camPitch = 0.14
          walk.warp(x, z)
          walk.updateCamera(1)
          const camLocal = exp.island.group.worldToLocal(exp.camera.position.clone())
          const g = walk.sampleGround(camLocal.x, camLocal.y, camLocal.z, 12)
          if (g && camLocal.y < g.y - 0.02) lowPitchUnder++
        }
      }

      // Wall clipping check: stand 1.0 m in front of cottage door looking away from cottage (camera behind walker hits wall)
      const cot = exp.island.colliders.find((c) => c.name === 'cottage')
      let wallClip = true
      let wallDist = NaN
      if (dw && cot) {
        const dc = exp.island.group.worldToLocal(dw.center.clone())
        const out = dw.outward.clone()
        walk.camYaw = Math.atan2(-out.x, -out.z)
        walk.camPitch = 0.34
        walk.warp(dc.x + out.x * 1.1, dc.z + out.z * 1.1)
        walk.updateCamera(1)
        wallDist = walk.cameraDebug().arm
        const cp = exp.island.group.worldToLocal(exp.camera.position.clone())
        const dx = cp.x - cot.pos.x, dz = cp.z - cot.pos.z
        const lx = dx * cot.dirX[0] + dz * cot.dirX[1]
        const lz = dx * cot.dirZ[0] + dz * cot.dirZ[1]
        wallClip = Math.abs(lx) < cot.halfX && Math.abs(lz) < cot.halfZ && cp.y < cot.topY
      }

      // Recovery check: start pulled in behind cottage wall, then step to open meadow for 1.0 s of frames
      walk.camYaw = 0.72
      walk.camPitch = 0.34
      walk.warp(1.0, 4.8)
      walk.cameraArm = 1.2
      walk.cameraHold = 0.22
      for (let i = 0; i < 60; i++) walk.updateCamera(1 / 60)
      const recovered = walk.cameraDebug().arm

      return { stats, underGround, lowPitchUnder, wallClip, wallDist, recovered }
    })

    for (const [seg, s] of Object.entries(cameraReport.stats)) {
      console.log(`CAM ${seg}: median=${s.medianDist}m (${s.medianPct}%) min=${s.minDist}m under70=${s.under70Count}/${s.samples} (${s.under70Pct}%) reasons=${JSON.stringify(s.reasons)}`)
    }
    console.log(`CAM wallClip=${cameraReport.wallClip} wallArm=${cameraReport.wallDist}m recovered1s=${cameraReport.recovered}m underGround=${cameraReport.underGround.length} lowPitchUnder=${cameraReport.lowPitchUnder}`)

    assert(cameraReport.stats.open_meadow.medianPct >= 90, `Open meadow median ${cameraReport.stats.open_meadow.medianPct}% < 90%`)
    assert.equal(cameraReport.wallClip, false, 'Camera clipped inside the cottage wall')
    assert(cameraReport.wallDist < 3.0, `Expected wall pull-in in front of cottage, got ${cameraReport.wallDist}m`)
    assert.equal(cameraReport.underGround.length, 0, `Camera dipped under ground: ${JSON.stringify(cameraReport.underGround.slice(0, 3))}`)
    assert.equal(cameraReport.lowPitchUnder, 0, `Camera dipped under ground at pitch 0.14 (${cameraReport.lowPitchUnder} samples)`)
    assert(cameraReport.recovered >= 4.41, `Camera recovered only to ${cameraReport.recovered}m in 1.0s`)

    // Optional screenshots of the three before/after spots (with ?walkdebug hidden for clean comparison, or kept via --debug)
    if (shotsDir) {
      const spots = await page.evaluate(() => {
        const tr = window.exp.island.colliders.find((c) => c.name === 'wishing_tree')
        const pd = window.exp.island.colliders.find((c) => c.name === 'pond')
        return [
          { name: 'after-meadow', x: 1.2, z: 1.5, yaw: 1.05, pitch: 0.34 },
          { name: 'after-tree', x: tr.pos.x + 1.98, z: tr.pos.z + 2.02, yaw: 2.62, pitch: 0.34 },
          { name: 'after-pier-pond', x: pd.pos.x, z: pd.pos.z + 3.1, yaw: 3.14, pitch: 0.18 },
        ]
      })
      await page.evaluate(() => { const d = document.querySelector('.walk-debug'); if (d) d.style.display = 'none' })
      for (const sh of spots) {
        await page.evaluate((s) => {
          window.walk.camYaw = s.yaw
          window.walk.camPitch = s.pitch
          window.walk.warp(s.x, s.z)
          window.walk.updateCamera(1)
        }, sh)
        await page.waitForTimeout(250)
        await page.screenshot({ path: `${shotsDir}/${sh.name}.jpg`, type: 'jpeg', quality: 88 })
      }
      await page.evaluate(() => { const d = document.querySelector('.walk-debug'); if (d) d.style.display = '' })
    }

    // 2. Selene: interact with E -> stay in walk -> Escape exits; interact with E -> exit walk button exits
    const seleneStand = await page.evaluate(() => {
      const exp = window.exp, walk = window.walk
      const h = exp.island.hotspots.get('selene')
      const p = exp.island.group.worldToLocal(h.meshes[0].getWorldPosition(h.meshes[0].position.clone()))
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2
        walk.warp(p.x + Math.cos(a) * 1.4, p.z + Math.sin(a) * 1.4)
        walk.updateNearby()
        if (walk.state().near === 'selene') return walk.state()
      }
      return null
    })
    assert(seleneStand, 'Could not find a spot to stand near Selene')

    await page.keyboard.press('e')
    await page.waitForTimeout(250)
    const afterSeleneE = await page.evaluate(() => ({
      active: window.walk.active,
      walkActive: window.exp.walkActive,
      bodyWalking: document.body.classList.contains('walking'),
      uiHidden: document.querySelector('#walk-ui')?.classList.contains('hidden'),
    }))
    assert.deepEqual(afterSeleneE, { active: true, walkActive: true, bodyWalking: true, uiHidden: false },
      `Selene E should keep walk mode active: ${JSON.stringify(afterSeleneE)}`)
    await page.keyboard.press('Escape')
    await exitToOverview(page)
    console.log('PASS selene E -> stay walking -> Esc exits')

    await enterWalkAgain(page)
    await page.evaluate((s) => { window.walk.warp(s.x, s.z); window.walk.updateNearby() }, seleneStand)
    await page.waitForFunction(() => window.walk.state().near === 'selene', null, { timeout: 5000 })
    await page.keyboard.press('e')
    await page.waitForTimeout(200)
    assert.equal(await page.evaluate(() => window.walk.active), true)
    await page.locator('[data-walk-exit]').click()
    await exitToOverview(page)
    console.log('PASS selene E -> stay walking -> exit button exits')

    // 3. Every reachable hotspot: interact-then-exit
    await enterWalkAgain(page)
    const hotspotReport = []
    for (const id of CHECK_HOTSPOTS) {
      const stand = await page.evaluate((hid) => {
        const exp = window.exp, walk = window.walk
        const h = exp.island.hotspots.get(hid)
        if (!h) return { missing: true }
        const slot = exp.island.slots.get(hid)
        const p = hid === 'door' && slot
          ? exp.island.group.worldToLocal(slot.getWorldPosition(slot.position.clone()))
          : h.center.lengthSq() > 0.001
            ? h.center.clone()
            : h.meshes[0]
              ? exp.island.group.worldToLocal(h.meshes[0].getWorldPosition(h.meshes[0].position.clone()))
              : null
        if (!p) return { missing: true }
        // Search rings close to the hotspot for a clear ground point where `near === hid`
        for (const r of [0.8, 1.25, 1.7, 2.2, 2.55]) {
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * Math.PI * 2
            const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r
            walk.warp(x, z)
            walk.updateNearby()
            if (walk.state().near === hid) return { x, z, dy: +(p.y - walk.state().y).toFixed(2) }
          }
        }
        return { unreachable: true, pos: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)] }
      }, id)

      if (stand.missing || stand.unreachable) {
        hotspotReport.push({ id, status: stand.missing ? 'missing' : 'unreachable', detail: stand })
        continue
      }

      if (NAV_TARGETS[id]) {
        // Test navigation hotspots cleanly in their own isolated context so route aborts
        // and private `doorBusy` state cannot affect the main session or its error count.
        const navCtx = await openWalkPage(base)
        try {
          const ok = await navCtx.page.evaluate((hid) => {
            const exp = window.exp, walk = window.walk
            const h = exp.island.hotspots.get(hid)
            if (!h) return false
            const slot = exp.island.slots.get(hid)
            const p = hid === 'door' && slot
              ? exp.island.group.worldToLocal(slot.getWorldPosition(slot.position.clone()))
              : h.center.clone()
            for (const r of [0.8, 1.25, 1.7, 2.2, 2.55]) {
              for (let i = 0; i < 24; i++) {
                const a = (i / 24) * Math.PI * 2
                walk.warp(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r)
                walk.updateNearby()
                if (walk.state().near === hid) return true
              }
            }
            return false
          }, id)
          assert(ok, `Could not stand near ${id} in fresh session`)
          const matcher = NAV_TARGETS[id]
          const navReq = navCtx.page.waitForRequest((req) => {
            const url = new URL(req.url())
            return req.isNavigationRequest() && url.origin === base && matcher(url)
          }, { timeout: 6000 })
          await navCtx.context.route('**/*', async (route) => {
            const req = route.request()
            const url = new URL(req.url())
            if (req.isNavigationRequest() && url.origin === base && matcher(url)) {
              await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>ok</title>' })
              return
            }
            if (url.origin === base) await route.continue()
            else await route.fulfill({ status: 204, body: '' })
          })
          await navCtx.page.keyboard.press('e')
          await navReq
          assert.equal(navCtx.errors.length, 0, `Errors on ${id}: ${navCtx.errors.join(' | ')}`)
          hotspotReport.push({ id, status: 'pass', kind: 'nav' })
        } finally {
          await navCtx.context.close()
        }
        continue
      }

      await page.keyboard.press('e')
      await page.waitForTimeout(250)

      if (STAY_IN_WALK.has(id)) {
        const stay = await page.evaluate(() => ({
          active: window.walk.active,
          walkActive: window.exp.walkActive,
        }))
        assert.deepEqual(stay, { active: true, walkActive: true }, `Hotspot ${id} should stay in walk mode`)
        await page.keyboard.press('Escape')
        await exitToOverview(page)
        hotspotReport.push({ id, status: 'pass', kind: 'in-place' })
        await enterWalkAgain(page)
      } else {
        const expectedHash = HASH_TARGETS[id]
        const gotHash = await page.evaluate(() => location.hash)
        const activeAfter = await page.evaluate(() => window.walk.active)
        assert.equal(activeAfter, false, `Hotspot ${id} left walk active`)
        if (expectedHash) assert.equal(gotHash, expectedHash, `Hotspot ${id}: expected hash ${expectedHash}, got ${gotHash}`)
        await exitToOverview(page)
        hotspotReport.push({ id, status: 'pass', kind: 'view', hash: gotHash })
        await enterWalkAgain(page)
      }
    }

    console.log('\n=== HOTSPOT REPORT ===')
    for (const r of hotspotReport) console.log(JSON.stringify(r))
    const realErrors = errors
    assert.equal(realErrors.length, 0, `Console/page errors: ${realErrors.join(' | ')}`)
  } finally {
    await context.close()
  }
} finally {
  await browser?.close()
  await server.close()
}

console.log('Walk mode test passed.')
