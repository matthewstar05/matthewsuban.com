// Run with node scripts/test-cottage-idle-sway.mjs.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { build, preview } from 'vite'

// Use a guest-only build so the fake clock cannot time out the live chat connection.
process.env.VITE_FIREBASE_API_KEY = ''
const buildOptions = { outDir: 'qa/t116-test-dist' }
await build({ build: buildOptions, logLevel: 'error' })
const server = await preview({ build: buildOptions, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const base = `http://127.0.0.1:${server.httpServer.address().port}`
let browser
const problems = []
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }

async function cottagePage(options) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options })
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => {
    if (['warning', 'error'].includes(message.type())) problems.push(message.text())
  })
  await page.addInitScript(() => localStorage.setItem('cottage-v1', '{"radio":{"on":false}}'))
  await page.route('**/api/goodreads?*', (route) => route.fulfill({ json: null }))
  await page.clock.install()
  await page.goto(`${base}/cottage/?time=day`)
  await settle(page)
  return page
}

async function settle(page) {
  await page.waitForFunction(() => {
    const cottage = window.cottage
    return cottage?.fireside && cottage.rightPanel && cottage.controls.enabled && !cottage.flying
  })
}

async function freeze(page) {
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 250))
}

const pose = (page) => page.evaluate(() => {
  const { camera, controls } = window.cottage
  return {
    azimuth: controls.getAzimuthalAngle(),
    polar: controls.getPolarAngle(),
    distance: camera.position.distanceTo(controls.target),
    target: controls.target.toArray(),
    projection: camera.projectionMatrix.toArray(),
  }
})
const near = (actual, expected, label, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${label}: ${actual} vs ${expected}`)
const jump = (page, ms) => page.clock.fastForward(ms)
const azimuth = async (page) => (await pose(page)).azimuth

async function staysStill(page, label) {
  const start = await azimuth(page)
  await jump(page, 21_000)
  near(await azimuth(page), start, label)
}

try {
  browser = await chromium.launch({ channel: 'chrome' })
  const desktop = await cottagePage()
  await freeze(desktop)
  await desktop.mouse.move(4, 4)
  const start = await pose(desktop)
  await jump(desktop, 14_900)
  near(await azimuth(desktop), start.azimuth, 'before the 15-second idle threshold')
  await jump(desktop, 300)
  const eased = await azimuth(desktop) - start.azimuth
  assert.ok(eased > 0 && eased < 0.005, `ease-in angle: ${eased}`)
  await jump(desktop, 5_800)
  const right = await pose(desktop)
  const tenDegrees = Math.PI / 18
  near(right.azimuth - start.azimuth, tenDegrees, 'positive peak', 0.002)
  near(right.polar, start.polar, 'elevation')
  near(right.distance, start.distance, 'distance')
  assert.deepEqual(right.target, start.target, 'look target')
  assert.deepEqual(right.projection, start.projection, 'panel framing')
  await jump(desktop, 12_000)
  const left = await azimuth(desktop)
  near(left - start.azimuth, -tenDegrees, 'negative peak', 0.002)
  await jump(desktop, 2_000)
  const stopped = await azimuth(desktop)
  await desktop.mouse.move(5, 5)
  await jump(desktop, 14_900)
  near(await azimuth(desktop), stopped, 'input holds the exact pose and resets the delay')
  await jump(desktop, 6_100)
  near(await azimuth(desktop), stopped + tenDegrees, 'restart around interrupted angle', 0.002)
  await desktop.keyboard.press('Shift')
  await jump(desktop, 2_000)
  near(await azimuth(desktop), stopped + tenDegrees, 'keyboard interrupts sway', 0.002)

  await desktop.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await staysStill(desktop, 'hidden tab')
  await desktop.evaluate(() => {
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const visible = await azimuth(desktop)
  await jump(desktop, 14_900)
  near(await azimuth(desktop), visible, 'returning starts a fresh idle delay')
  await desktop.clock.resume()

  // a room close-up with no card open (the cat used to stand in here; it's switched off again, task 55)
  await desktop.locator('#rooms [data-room="living"]').click()
  await settle(desktop)
  assert.equal(await desktop.locator('#card').isHidden(), true, 'room close-up has no card')
  await freeze(desktop)
  await staysStill(desktop, 'close-up')
  await desktop.clock.resume()
  await desktop.locator('#rooms [data-room="whole"]').click()
  await settle(desktop)

  await desktop.getByRole('button', { name: 'Open site menu' }).focus()
  await desktop.keyboard.press('Enter')
  await desktop.locator('#cottage-menu-secrets').focus()
  await desktop.keyboard.press('Enter')
  await desktop.locator('#card.open').waitFor()
  await settle(desktop)
  assert.equal(await desktop.evaluate(() => window.cottage.place), 'whole')
  await freeze(desktop)
  await staysStill(desktop, 'card on the whole view')
  await desktop.clock.resume()
  await desktop.keyboard.press('Escape')
  assert.equal(await desktop.locator('#card').isHidden(), true)
  assert.equal(await desktop.evaluate(() => document.activeElement.id), 'cottage-menu-btn')

  await desktop.locator('.rp-reopen').click()
  await settle(desktop)
  await desktop.waitForFunction(() => {
    const { camera, rightPanel } = window.cottage
    return camera.view?.enabled && Math.abs(camera.view.offsetX - (rightPanel.desktopWidth() + 24) / 2) < 0.001
  })
  await freeze(desktop)
  const limit = await desktop.evaluate(() => {
    const { controls } = window.cottage
    const limit = controls.maxAzimuthAngle
    controls.enableDamping = false
    controls.rotateLeft(controls.getAzimuthalAngle() - (limit - 0.04))
    controls.enableDamping = true
    return limit
  })
  await desktop.keyboard.press('Shift')
  const docked = await pose(desktop)
  assert.ok(docked.projection[8] !== 0, 'right panel shifts the view off center')
  await jump(desktop, 21_000)
  near(await azimuth(desktop), limit, 'sway narrows near the orbit limit', 1e-4)
  near((await pose(desktop)).projection[8], docked.projection[8], 'docked panel offset is preserved', 1e-5)
  await desktop.close()

  const reduced = await cottagePage({ reducedMotion: 'reduce' })
  await freeze(reduced)
  await staysStill(reduced, 'reduced motion in the whole view')
  await reduced.close()

  const mobile = await cottagePage(phone)
  assert.equal(await mobile.evaluate(() => window.cottage.place), 'living')
  await freeze(mobile)
  await staysStill(mobile, 'single room on phone')
  await mobile.clock.resume()
  const whole = mobile.locator('#rooms [data-room="whole"]')
  await whole.tap()
  await settle(mobile)
  assert.equal(await whole.getAttribute('aria-pressed'), 'true')
  await freeze(mobile)
  const phoneStart = await azimuth(mobile)
  await jump(mobile, 21_000)
  near(await azimuth(mobile) - phoneStart, tenDegrees, 'touch device swings the same amount', 0.002)
  await mobile.touchscreen.tap(5, 70)
  const touched = await azimuth(mobile)
  await jump(mobile, 2_000)
  near(await azimuth(mobile), touched, 'touch input stops the camera')
  await mobile.clock.resume()
  await mobile.locator('.rp-mobile-open').tap()
  await freeze(mobile)
  await staysStill(mobile, 'phone sheet')
  await mobile.keyboard.press('Escape')
  assert.equal(await mobile.locator('.rp-mobile-open').getAttribute('aria-expanded'), 'false')
  await mobile.close()
  assert.deepEqual(problems, [], 'browser console')
  console.log('Cottage idle sway passed with a fake clock on desktop and touch.')
} finally {
  await browser?.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
