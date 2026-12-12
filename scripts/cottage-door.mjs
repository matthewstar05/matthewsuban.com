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

  for (const scenario of ['interrupted approach', 'cancelled navigation']) {
    const cancelFirst = scenario === 'cancelled navigation'
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, reducedMotion: cancelFirst ? 'reduce' : 'no-preference' })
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
      await page.goto(`${origin}/?skip&q=low${cancelFirst ? '#/about' : ''}`, { waitUntil: 'domcontentloaded' })
      await page.locator('#menu-btn').waitFor()
      await page.waitForFunction(() => window.exp?.island?.doorway() && !window.exp.tweening)

      if (cancelFirst) {
        const entry = page.locator('#panel [data-enter-cottage]')
        await entry.click()
        await page.waitForFunction(() => document.querySelector('#hud').inert)
        await page.waitForFunction(() => !document.querySelector('#hud').inert, undefined, { timeout: 12_000 })
        assert.equal(cottageRequests, 1)
        await entry.click()
      } else {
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
      }

      await page.waitForURL(url => url.pathname === '/cottage/', { timeout: 5000 })
      await page.waitForSelector('body.ready #room')
      assert.equal(cottageRequests, cancelFirst ? 2 : 1)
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
