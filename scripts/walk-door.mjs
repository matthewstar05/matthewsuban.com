/**
 * Regression check for walk-mode cottage entry.
 *
 * Run with `node scripts/walk-door.mjs`. The runner starts its own loopback Vite
 * server, uses the existing development-only forumAdmin fixture, and opens a
 * fresh browser context for each of 20 sequential cases. Use --cases N for a
 * shorter smoke run and --headed to show Chrome.
 *
 * Coverage: keyboard E on desktop, the touch action target on desktop-sized
 * touch devices, and the same target in a phone viewport. Each case starts
 * near the cottage at a left, centre, or right offset and moves toward it.
 * This does not assert pointer-lock acquisition, pixel brightness, collision
 * clearance along a complete route, or real-device performance.
 */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const args = process.argv.slice(2)
const casesIndex = args.indexOf('--cases')
const count = casesIndex < 0 ? 20 : Number(args[casesIndex + 1])
if (!Number.isInteger(count) || count < 1 || count > 20) {
  throw new Error('--cases must be an integer between 1 and 20')
}

const modes = [
  { name: 'desktop-e', viewport: { width: 1280, height: 800 }, touch: false },
  { name: 'desktop-touch', viewport: { width: 1280, height: 800 }, touch: true },
  { name: 'phone-touch', viewport: { width: 390, height: 844 }, touch: true, mobile: true },
]
const offsets = [-0.65, 0, 0.65]
const server = await createServer({
  server: { host: '127.0.0.1', port: 0 },
  logLevel: 'error',
})
let browser
const failures = []

async function details(page) {
  try {
    return await page.evaluate(() => ({
      url: location.href,
      walk: window.walk?.state() ?? null,
      tweening: window.exp?.tweening ?? null,
      walkActive: window.exp?.walkActive ?? null,
      badge: document.querySelector('[data-walk-act]')?.textContent?.trim() ?? null,
      badgeHidden: document.querySelector('[data-walk-act]')?.hidden ?? null,
      doorFade: document.querySelector('#door-fade')?.className ?? null,
    }))
  } catch {
    return { url: page.url(), note: 'Page was navigating or had closed' }
  }
}

try {
  await server.listen()
  const address = server.httpServer.address()
  assert(address && typeof address === 'object', 'Vite did not bind a local port')
  const base = `http://127.0.0.1:${address.port}`
  console.log(`Walk door regression: ${count} sequential cases on ${base}`)

  for (let i = 0; i < count; i++) {
    // Restart periodically to release Chrome's WebGL contexts between cases.
    if (i % 3 === 0) {
      await browser?.close()
      browser = await chromium.launch({
        channel: 'chrome',
        headless: !args.includes('--headed'),
        args: ['--enable-unsafe-swiftshader'],
      })
    }
    const mode = modes[i % modes.length]
    const offset = offsets[Math.floor(i / modes.length) % offsets.length]
    const label = `${i + 1}/${count} ${mode.name} offset=${offset}`
    const context = await browser.newContext({
      viewport: mode.viewport,
      isMobile: !!mode.mobile,
      hasTouch: mode.touch,
    })
    // Keep the run local: no Firebase, YouTube, font, or other third-party traffic.
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.origin === base) await route.continue()
      else await route.fulfill({ status: 204, body: '' })
    })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })

    try {
      await page.goto(`${base}/?skip&forumAdmin`, { waitUntil: 'domcontentloaded' })
      await page.waitForFunction(() =>
        window.exp?.island?.hotspots?.size > 0 &&
        document.querySelector('#toggle-walk')?.getAttribute('aria-disabled') === 'false',
      null, { timeout: 120000 })
      // skipIntro finishes asynchronously; click the view once and let it settle.
      await page.locator('#scene').click({ position: { x: 20, y: 200 } })
      await page.waitForTimeout(2000)
      await page.locator('#menu-btn').click()
      await page.locator('#toggle-walk').click()
      await page.waitForFunction(() => window.walk?.active, null, { timeout: 60000 })

      await page.evaluate((lateral) => {
        const island = window.exp.island
        const doorway = island.doorway()
        if (!doorway) throw new Error('Cottage doorway is missing')
        const side = doorway.outward.clone().cross({ x: 0, y: 1, z: 0 })
        const start = doorway.center.clone().addScaledVector(doorway.outward, 2.0)
          .addScaledVector(side, lateral)
        island.group.worldToLocal(start)
        window.walk.warp(start.x, start.z)
        const door = island.group.worldToLocal(doorway.center.clone())
        const dx = door.x - start.x, dz = door.z - start.z
        window.walk.camYaw = Math.atan2(-dx, -dz)
      }, offset)

      // Keep this short enough to avoid overshooting the door or leaving the island.
      if (mode.touch) {
        const pad = page.locator('#walk-pad')
        const rect = await pad.boundingBox()
        assert(rect, 'Touch movement pad is unavailable')
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
        await page.mouse.down()
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height * 0.1)
        await page.waitForTimeout(250)
        await page.mouse.up()
      } else {
        await page.keyboard.down('w')
        await page.waitForTimeout(250)
        await page.keyboard.up('w')
      }

      await page.waitForFunction(() => window.walk?.state().near === 'door', null, { timeout: 10000 })
      const before = await details(page)
      let started = 0
      await page.exposeFunction('__walkDoorStarted', () => { started = Date.now() })
      await page.evaluate((touch) => {
        const target = touch ? document.querySelector('[data-walk-act]') : document
        target.addEventListener(touch ? 'pointerdown' : 'keydown', (event) => {
          if (touch || event.code === 'KeyE') window.__walkDoorStarted()
        }, { once: true, capture: true })
      }, mode.touch)
      const navigation = page.waitForRequest((request) => {
        const url = new URL(request.url())
        return request.isNavigationRequest() && url.origin === base &&
          url.pathname === '/cottage/' && url.searchParams.get('from') === 'door'
      }, { timeout: 15000 })
      if (mode.touch) await page.locator('[data-walk-act]').tap()
      else await page.keyboard.press('e')
      await navigation
      assert(started, 'Did not observe the entry input')
      const elapsed = Date.now() - started
      assert(elapsed <= 2500, `Door navigation took ${elapsed} ms (limit 2500 ms)`)
      assert.equal(errors.length, 0, `Browser errors: ${errors.join(' | ')}`)
      console.log(`PASS ${label} ${elapsed}ms`)
      if (before.walk?.near !== 'door') throw new Error('Target changed before entry')
    } catch (error) {
      const report = { label, error: String(error), state: await details(page), errors }
      failures.push(report)
      console.error('FAIL', JSON.stringify(report))
    } finally {
      await context.close()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}

console.log(`Walk door regression: ${count - failures.length}/${count} passed`)
console.log('Not covered: real pointer lock, screenshot brightness, full route collision audit, real-device performance.')
if (failures.length) process.exitCode = 1
