import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const [base, option, shots] = process.argv.slice(2)
assert.ok(base && (!option || (shots && ['--before', '--screenshots'].includes(option))),
  'usage: node scripts/test-polaroid-swipe.mjs <preview URL> [--before DIR | --screenshots DIR]')
const before = option === '--before'
const photography = '#/creative/photography'
const sizes = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }
const workoutPhotos = await Promise.all(['big-sur', 'joshua-tree'].map(name =>
  readFile(new URL(`../public/photos/${name}-1600.jpg`, import.meta.url))))
const browser = await chromium.launch({ channel: 'chrome', headless: true })

async function setup(surface, size, time, reducedMotion = 'no-preference') {
  const phone = size === 'phone'
  const page = await browser.newPage({ viewport: sizes[size], isMobile: phone, hasTouch: phone, reducedMotion })
  const issues = []
  page.on('pageerror', error => issues.push(error.message))
  page.on('console', message => {
    if (!['error', 'warning'].includes(message.type())) return
    if (/AudioContext was not allowed to start|\[.WebGL-.*GPU stall due to ReadPixels/.test(message.text())) return
    issues.push(message.text())
  })
  // Keep the public photo seed and lifting fixtures stable even if the live catalogs change.
  await page.route('https://firestore.googleapis.com/v1/**/photography?**', route => route.fulfill({ json: { documents: [] } }))
  await page.route('https://firestore.googleapis.com/v1/**/hevyPrs', route => route.fulfill({ status: 204 }))
  await page.route('https://www.youtube.com/iframe_api', route => route.fulfill({ contentType: 'text/javascript', body: '// radio fixture' }))
  await page.route('https://www.youtube-nocookie.com/embed/**', route => route.fulfill({ body: '<title>radio fixture</title>' }))
  const mockPhotos = workoutPhotos.map((_, i) => `https://workout.test/${i}.jpg`)
  await page.route('https://workout.test/**', route => route.fulfill({
    contentType: 'image/jpeg', body: workoutPhotos[Number(new URL(route.request().url()).pathname[1])],
  }))
  await page.route('**/api/hevy?**', route => route.fulfill({ json: {
    source: 'snapshot', workoutCount: 1, workouts: [{
      name: 'Sample workout', startTime: 1797552000, photos: mockPhotos, exercises: [],
    }],
  } }))

  const photo = surface === 'photography'
  const cottage = surface === 'lifting'
  const path = photo ? `/?skip&time=${time}${photography}`
    : cottage ? `/cottage/?open=lifting&time=${time}` : `/?skip&time=${time}#/simple`
  await page.goto(base + path)
  if (surface === 'simple') await page.locator('#simple-lifting > summary').click()
  const opener = page.locator(photo ? '#panel.open img[data-photo="1"]' : '[data-lift-photo]').first()
  const viewer = page.locator('.viewer')
  const card = viewer.locator('.viewer-card')
  const win = viewer.locator('.viewer-window')
  const cdp = phone && await page.context().newCDPSession(page)
  const touch = (type, points = [], timestamp) => cdp.send('Input.dispatchTouchEvent', {
    type, timestamp, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 2, radiusY: 2, force: 1 })),
  })

  async function settled() {
    await viewer.waitFor({ state: 'visible' })
    await page.waitForFunction(() => {
      const viewer = document.querySelector('.viewer')
      const image = viewer.querySelector('img')
      return image.complete && image.naturalWidth && viewer.getAnimations({ subtree: true }).length === 0
    })
  }

  async function open() {
    await opener.click()
    await settled()
  }

  async function closed() {
    await viewer.waitFor({ state: 'hidden' })
    if (photo) assert.equal(new URL(page.url()).hash, photography)
    else {
      const journal = cottage ? '#card.lifting-open' : '#simple-lifting[open]'
      assert.ok(await page.locator(journal).isVisible(), 'the lifting log stays open')
      assert.ok(await opener.evaluate(el => el === document.activeElement),
        `${surface}/${size}/${time}: focus returns to the polaroid`)
    }
  }

  async function drag(dx, dy, timestamp) {
    const b = await win.boundingBox()
    const x = b.x + b.width / 2, y = b.y + b.height * 0.35
    await touch('touchStart', [[x, y]], timestamp)
    for (const fraction of [0.25, 0.5, 1]) {
      await touch('touchMove', [[x + dx * fraction, y + dy * fraction]], timestamp && timestamp + 0.036 * fraction)
    }
  }

  async function shot(stage) {
    if (shots) await page.screenshot({
      path: join(shots, `${surface}-${size}-${time}-${stage}.jpg`), quality: 90,
    })
  }

  return { page, viewer, card, win, open, closed, touch, settled, drag, shot, issues }
}

async function gestures(test, surface, photo, capture) {
  const { page, viewer, card, win, closed, touch, settled, drag, shot, open } = test
  const transform = () => card.evaluate(el => getComputedStyle(el).transform)
  const backdrop = () => viewer.locator('.viewer-backdrop').evaluate(el => Number(getComputedStyle(el).opacity))
  const height = await card.evaluate(el => el.offsetHeight)

  await drag(4, 24)
  assert.notEqual(await transform(), 'none', 'the card follows a downward drag')
  assert.ok(await backdrop() < 1, 'the backdrop fades with the drag')
  await page.waitForTimeout(135) // a short drag held still before release
  await touch('touchEnd')
  await settled()
  assert.equal(await transform(), 'none', 'a short swipe springs back')
  assert.equal(await backdrop(), 1, 'the backdrop is restored')

  await drag(0, height * 0.35)
  await touch('touchCancel')
  await settled()
  assert.equal(await transform(), 'none', 'a canceled drag returns even past the distance threshold')

  const image = win.locator('img')
  const original = await image.getAttribute('src')
  await drag(-110, 30)
  await touch('touchEnd')
  await page.waitForFunction(src => document.querySelector('.viewer img').getAttribute('src') !== src, original)
  if (photo) assert.equal(new URL(page.url()).hash, `${photography}/2`)
  await settled()

  const b = await win.boundingBox()
  const x = b.x + b.width / 2, y = b.y + b.height / 2
  await touch('touchStart', [[x - 25, y], [x + 25, y]])
  await touch('touchMove', [[x - 75, y], [x + 75, y]])
  await touch('touchEnd')
  await viewer.locator('.viewer-window.zoomed').waitFor({ state: 'visible' })
  const zoomTransform = await image.evaluate(el => el.style.transform)
  await drag(2, Math.min(115, b.height * 0.35))
  await touch('touchEnd')
  assert.notEqual(await image.evaluate(el => el.style.transform), zoomTransform, 'vertical drag pans the zoomed image')
  assert.equal(await transform(), 'none', 'panning moves the image inside the card')
  assert.equal(await backdrop(), 1)
  await page.keyboard.press('0')
  await settled()
  assert.equal(await win.evaluate(el => el.classList.contains('zoomed')), false)

  if (capture) {
    // Show the first photo in the resting and moving captures.
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(src => document.querySelector('.viewer img').getAttribute('src') === src, original)
    await settled()
  }
  await drag(0, (await card.evaluate(el => el.offsetHeight)) * 0.38)
  if (capture) await shot('mid-swipe')
  await page.waitForTimeout(135)
  await touch('touchEnd')
  await closed()

  await open()
  // Keep the input velocity independent of browser and CDP round-trip time.
  const start = Date.now() / 1000 - 0.1
  const distance = Math.min(72, (await card.evaluate(el => el.offsetHeight)) * 0.2)
  await drag(0, distance, start)
  await touch('touchEnd', [], start + 0.048)
  await closed()
  console.log(`${surface}: distance, speed, snap-back, cancellation, horizontal swipe, pinch and pan passed`)
}

async function keyboard(test) {
  const { page, viewer, win, closed } = test
  assert.match(await viewer.ariaSnapshot(), /dialog ".+"/)
  await page.keyboard.press('Tab')
  assert.ok(await win.evaluate(el => el === document.activeElement && el.matches(':focus-visible')))
  await page.keyboard.press('Shift+Tab')
  const close = viewer.getByRole('button', { name: 'Close the photo' })
  assert.ok(await close.evaluate(el => el === document.activeElement && el.matches(':focus-visible')))
  await page.keyboard.press('Escape')
  await closed()
}

try {
  if (shots) await mkdir(shots, { recursive: true })
  for (const surface of ['photography', 'lifting', 'simple']) {
    for (const [size, time] of shots
      ? Object.keys(sizes).flatMap(size => ['day', 'night'].map(time => [size, time]))
      : [['desktop', 'day'], ['phone', 'day']]) {
      const test = await setup(surface, size, time)
      try {
        await test.open()
        await test.shot('rest')
        if (!before && size === 'desktop') await keyboard(test)
        if (!before && size === 'phone') await gestures(test, surface, surface === 'photography', !!shots)
        assert.deepEqual(test.issues, [], `${surface}/${size}/${time} console`)
      } finally {
        await test.page.context().close()
      }
    }
    if (!before && surface !== 'simple') {
      const test = await setup(surface, 'phone', 'day', 'reduce')
      try {
        await test.open()
        await test.drag(0, (await test.card.evaluate(el => el.offsetHeight)) * 0.33)
        assert.match(await test.card.evaluate(el => el.style.transform), /rotate\(0deg\)/)
        await test.page.evaluate(() => {
          const card = document.querySelector('.viewer-card')
          card.addEventListener('pointerup', () => {
            card.dataset.releaseAnimations = card.getAnimations().filter(a => !(a instanceof CSSTransition)).length
          }, { once: true })
        })
        await test.touch('touchEnd')
        await test.closed()
        assert.equal(await test.card.getAttribute('data-release-animations'), '0', 'reduced motion skips the flick')
        assert.deepEqual(test.issues, [])
      } finally {
        await test.page.context().close()
      }
    }
  }
} finally {
  await browser.close()
}
