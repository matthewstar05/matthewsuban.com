/** Run with `node scripts/cottage-door.mjs` using the installed Chrome. */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
let browser
try {
  await server.listen()
  const address = server.httpServer.address()
  assert(address && typeof address === 'object', 'Vite did not bind a local port')
  const origin = `http://127.0.0.1:${address.port}`
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })

  for (const scenario of ['interrupted approach', 'click during flight', 'touch', 'cancelled navigation']) {
    const cancelFirst = scenario === 'cancelled navigation'
    const useTouch = scenario === 'touch'
    const page = await browser.newPage({
      viewport: useTouch ? { width: 390, height: 844 } : { width: 1000, height: 700 },
      isMobile: useTouch,
      hasTouch: useTouch,
      reducedMotion: cancelFirst ? 'reduce' : 'no-preference',
    })
    const errors = []
    let cottageRequests = 0
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.fulfill({ status: 204 })
      if (request.isNavigationRequest() && url.pathname === '/cottage/' && url.searchParams.get('from') === 'door') {
        cottageRequests++
        if (cancelFirst && cottageRequests === 1) return route.fulfill({ status: 204 })
      }
      return route.continue()
    })
    try {
      await page.goto(`${origin}/?skip&q=low${scenario === 'interrupted approach' ? '' : '#/about'}`, { waitUntil: 'domcontentloaded' })
      await page.locator('#menu-btn').waitFor()
      await page.waitForFunction(() => window.exp?.island?.doorway() && !window.exp.tweening)
      await page.evaluate(() => {
        const { composer, island } = window.exp
        const closed = island.doorPivot.rotation.y
        const render = composer.render.bind(composer)
        const fade = document.querySelector('#door-fade')
        composer.render = (dt) => {
          render(dt)
          const angle = island.doorPivot.rotation.y - closed
          if (angle > 0.1 && angle < 1.65 && !fade.classList.contains('open')) {
            sessionStorage.setItem('qa-door-swing', 'visible')
          } else if (angle > 1.7 && sessionStorage.getItem('qa-door-swing') === 'visible') {
            sessionStorage.setItem('qa-door-swing', 'completed')
          }
        }
      })

      if (cancelFirst) {
        const entry = page.locator('#panel [data-enter-cottage]')
        await entry.click()
        await page.waitForFunction(() => document.querySelector('#hud').inert)
        await page.waitForFunction(() => !document.querySelector('#hud').inert, undefined, { timeout: 12_000 })
        assert.equal(cottageRequests, 1)
        assert.equal(await page.evaluate(() => sessionStorage.getItem('qa-door-swing')), 'completed')
        await page.evaluate(() => sessionStorage.removeItem('qa-door-swing'))
        await entry.click()
      } else if (scenario === 'interrupted approach') {
        await page.evaluate(() => {
          const exp = window.exp
          const glide = exp.glideTo.bind(exp)
          exp.glideTo = () => {
            window.interruptedDoorApproach = true
            exp.glideTo = glide
            exp.tweening = true
            exp.controls.enabled = false
            return () => {}
          }
        })
        await page.locator('#menu-btn').click()
        await page.locator('#menu-enter-cottage').click()
        assert.equal(await page.evaluate(() => window.interruptedDoorApproach), true)
      } else {
        const point = await page.evaluate((duringFlight) => {
          const exp = window.exp
          const projected = exp.island.doorway().center.project(exp.camera)
          const hit = exp.pick(projected).id
          if (hit !== 'door') throw new Error(`Could not target 3D door: ${hit}`)
          if (duringFlight) {
            exp.glideTo(exp.camera.position.clone().addScalar(0.1), exp.controls.target.clone(), 0, 0, 1.5, true)
          }
          return { x: (projected.x + 1) * innerWidth / 2, y: (1 - projected.y) * innerHeight / 2 }
        }, scenario === 'click during flight')
        if (useTouch) await page.touchscreen.tap(point.x, point.y)
        else await page.mouse.click(point.x, point.y)
      }

      await page.waitForURL(url => url.pathname === '/cottage/', { timeout: 5000 })
      await page.waitForSelector('body.ready #room')
      assert.equal(cottageRequests, cancelFirst ? 2 : 1)
      assert.equal(await page.evaluate(() => sessionStorage.getItem('qa-door-swing')), 'completed')
      assert.deepEqual(errors, [])
      console.log(`PASS ${scenario}: cottage ready`)
    } finally {
      await page.close()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}
