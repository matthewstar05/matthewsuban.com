// Run with firebase emulators:exec --config firebase/firebase.json --project demo-fragrance-phones \
//   --only auth,firestore "node scripts/test-fragrance-phones.mjs"
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const projectId = 'demo-fragrance-phones'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'use the isolated demo emulator')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId, VITE_FIREBASE_APP_ID: '1:123:web:test',
  VITE_FIRESTORE_NAMESPACE: 'main', VITE_USE_FIREBASE_EMULATOR: '1',
})

const shots = process.env.SHOTS
const sizes = [[360, 640], [390, 844], [412, 915], [430, 932], [844, 390]]
const bottles = [8098, 106625, 815] // priced pyramid with an accord, documented missing price, saved personal details
const review = 'A sample review for the test. Soft violet up front, with a dry, woody finish.'
const fields = '.fragrance-title div > *, h3, p:not(.fragrance-status, .fragrance-source, :has(.fragrance-rating)), .fragrance-rating, .fragrance-edit, .fragrance-notes :is(strong, li), .fragrance-source > *'
const controls = '.bottle-form :is(input:not([type=checkbox]), textarea, .bottle-check, button)'
const site = 'http://127.0.0.1:4888'
const issues = []
const admin = initializeApp({ projectId })
const uid = `fragrance-phones-admin-${process.pid}`
const app = await createServer({ server: { host: '127.0.0.1', port: 4888, strictPort: true }, logLevel: 'error' })

async function newPage(browser, width, height, mobile, storageState) {
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce', storageState,
  })
  const page = await context.newPage()
  await page.route('https://www.youtube.com/iframe_api', route => route.fulfill({ contentType: 'text/javascript', body: '// radio fixture' }))
  await page.route('https://www.youtube-nocookie.com/embed/**', route => route.fulfill({ body: '<title>radio fixture</title>' }))
  page.on('pageerror', error => issues.push(error.message))
  page.on('console', (message) => {
    const url = message.location().url
    if (!['error', 'warning'].includes(message.type())) return
    if (url && !url.startsWith(site) && !url.startsWith('http://127.0.0.1:')) return
    if (message.text().startsWith('[.WebGL-') && message.text().includes('GPU stall')) return
    issues.push(message.text())
  })
  return page
}

async function signIn(browser) {
  const page = await newPage(browser, 1440, 900, false)
  try {
    await page.goto(site + '/cottage/collection/')
    const token = await getAuth(admin).createCustomToken(uid)
    await page.evaluate(async (token) => {
      const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
      const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
      await signInWithCustomToken(getFirebaseAuth(), token)
    }, token)
    return await page.context().storageState({ indexedDB: true })
  } finally {
    await page.context().close()
  }
}

async function enter(page, time) {
  await page.goto(`${site}/cottage/?time=${time}&q=low`)
  await page.locator('body.ready').waitFor({ timeout: 60000 })
  await page.waitForFunction(() => !window.cottage.flying)
  await page.locator('#things [data-thing=fragrances]').press('Enter')
  await page.getByRole('button', { name: 'Edit bottle' }).waitFor()
  await page.waitForFunction(() => !window.cottage.flying)
  await page.evaluate(() => document.fonts.ready)
}

async function pick(page, id, mobile) {
  if (mobile) await page.getByRole('tab', { name: /^Collection/ }).tap()
  const option = page.locator(`[role=option][data-id="${id}"]`)
  const name = await option.locator('strong').textContent()
  if (mobile) await option.tap()
  else await option.click()
  assert.equal(await page.locator('.fragrance-title h2').textContent(), name)
  assert.equal(await page.locator('.fragrance-detail').evaluate(el => el.scrollTop), 0, 'a new bottle opens at its title')
}

async function snapshot(page) {
  return page.locator('.fragrance-detail').locator(fields).evaluateAll(elements => elements.map(el => [
    el.textContent.trim(), el.getAttribute('aria-label'), el.getAttribute('href'),
  ]))
}

async function checkReachable(page, selector, { mobile = false, tapTargets = false } = {}) {
  const failures = await page.locator('.fragrance-detail').locator(selector).evaluateAll((elements, { mobile, tapTargets }) => {
    const pane = document.querySelector('.fragrance-detail')
    const failures = []
    for (const el of elements) {
      if (el.closest('[hidden]')) continue
      el.scrollIntoView({ block: 'center', inline: 'nearest' })
      const box = el.getBoundingClientRect()
      const frame = pane.getBoundingClientRect()
      const label = el.getAttribute('aria-label') ?? el.getAttribute('name') ?? el.textContent.trim()
      const center = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      if (box.width < 1 || box.height < 1 || box.top < frame.top - 1 || box.bottom > frame.bottom + 1 ||
          box.left < frame.left - 1 || box.right > frame.right + 1 || !el.contains(center)) {
        failures.push(`${label}: clipped, covered or hidden`)
      }
      if (mobile && parseFloat(getComputedStyle(el).fontSize) < 14 && !el.matches('.fragrance-rating')) {
        failures.push(`${label}: text is below 14px`)
      }
      if (mobile && (tapTargets || el.matches('a, button')) && Math.min(box.width, box.height) < 44) {
        failures.push(`${label}: tap target is below 44px`)
      }
    }
    if (pane.clientWidth < pane.scrollWidth) failures.push('horizontal overflow')
    return failures
  }, { mobile, tapTargets })
  assert.deepEqual(failures, [], `${page.viewportSize().width}×${page.viewportSize().height}: ${selector}`)
}

async function photo(page, prefix, suffix) {
  if (!shots) return
  await page.screenshot({ path: `${shots}/${prefix}-${suffix}.jpg`, type: 'jpeg', quality: 90, scale: 'css' })
}

async function photographPane(page, prefix, name) {
  if (!shots) return
  const pane = page.locator('.fragrance-detail')
  const { height, end } = await pane.evaluate(el => ({ height: el.clientHeight, end: el.scrollHeight - el.clientHeight }))
  const clip = await pane.boundingBox()
  for (let index = 0, top = 0; ; index++, top = Math.min(top + height - 12, end)) {
    await pane.evaluate((el, top) => { el.scrollTop = top }, top)
    await page.screenshot({ clip, path: `${shots}/${prefix}-${name}-scroll-${index}-${top}.jpg`, type: 'jpeg', quality: 90, scale: 'css' })
    if (top >= end) break
  }
}

async function inspect(page, mobile, time, prefix, expected) {
  await enter(page, time)
  if (mobile) {
    for (const button of await page.locator('.fragrance-nav button').all()) {
      const size = await button.boundingBox()
      assert.ok(Math.min(size.width, size.height) >= 44, 'sheet controls are at least 44px')
    }
    assert.equal(await page.locator('#rooms').isVisible(), false)
    assert.equal(await page.locator('#things').evaluate(el => el.inert), true)
  }
  const desktop = []
  const detail = page.getByRole('region', { name: 'Selected fragrance' })
  for (const id of bottles) {
    await pick(page, id, mobile)
    if (id === 815) {
      await detail.getByText(review).waitFor()
      assert.equal(await detail.getByRole('img', { name: '8.5 out of 10' }).count(), 1)
      assert.equal(await detail.getByText('#2 of 42', { exact: true }).count(), 1)
    }
    const actual = await snapshot(page)
    if (expected) assert.deepEqual(actual, expected[desktop.length], `all desktop fields for bottle ${id}`)
    desktop.push(actual)
    const content = await detail.innerText()
    assert.match(content, id === 106625 ? /Not sold in the US yet/ : /\$[\d,.]+\s*·\s*\d+\s*ml/)
    assert.match(content, /(?:19|20)\d{2} · Eau de/i)
    assert.match(content, /Top\s+.*\s+Heart\s+.*\s+Base/s)
    if (id === 8098) assert.match(content, /Citrus accord/)
    await photo(page, prefix, `${id}-top`)
    await checkReachable(page, fields, { mobile })
    await photo(page, prefix, `${id}-bottom`)
    await photographPane(page, prefix, String(id))
  }

  if (mobile) {
    // The detail can still scroll independently from the smallest sheet.
    const grip = page.getByRole('button', { name: /^Resize fragrance panel/ })
    await grip.press('Enter')
    await grip.press('Enter')
    assert.equal(await grip.getAttribute('aria-label'), 'Resize fragrance panel, peek height')
    await detail.evaluate(el => { el.scrollTop = 0 })
    assert.equal(await detail.evaluate(el => getComputedStyle(el).overflowY), 'auto')
    if (page.context().browser().browserType().name() === 'webkit') {
      await detail.locator('.fragrance-wip').scrollIntoViewIfNeeded()
    } else {
      await detail.focus()
      await detail.press('End')
    }
    await page.waitForFunction(() => document.querySelector('.fragrance-detail').scrollTop > 0, null, { timeout: 3000 })
    await checkReachable(page, fields, { mobile })
    await grip.press('Enter')
  }
  const edit = detail.getByRole('button', { name: 'Edit bottle' })
  await detail.focus()
  await page.keyboard.press('Tab')
  if (page.context().browser().browserType().name() === 'webkit' && !(await edit.evaluate(el => el === document.activeElement))) {
    // WebKit on macOS may reserve regular Tab for text inputs with the default keyboard settings.
    await detail.focus()
    await page.keyboard.press('Alt+Tab')
  }
  assert.equal(await edit.evaluate(el => el === document.activeElement && el.matches(':focus-visible')), true)
  await edit.press('Enter')
  const editor = page.getByRole('form', { name: 'Edit this bottle' })
  assert.equal(await editor.getByLabel('Review').inputValue(), review)
  await photo(page, prefix, 'editor-top')
  await checkReachable(page, controls, { mobile, tapTargets: true })
  await photo(page, prefix, 'editor-bottom')
  await photographPane(page, prefix, 'editor')
  await editor.getByLabel('Review').press('Escape')
  assert.equal(await editor.count(), 0)
  assert.equal(await edit.evaluate(el => el === document.activeElement), true)
  await edit.press('Escape')
  assert.equal(await detail.count(), 0)
  await page.waitForFunction(() => document.activeElement?.matches('#things [data-thing=fragrances]'), null, { timeout: 2000 })
  return desktop
}

try {
  await app.listen()
  await getAuth(admin).createUser({ uid })
  await getAuth(admin).setCustomUserClaims(uid, { admin: true })
  await getFirestore(admin).doc('sites/main/config/fragrances').set({ bottles: { 815: { rating: 8.5, rank: 2, notes: review } } })
  await getFirestore(admin).doc('sites/main/config/hevyPrs').set({ seeded: true })
  if (shots) await mkdir(shots, { recursive: true })
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch(engine === chromium ? { channel: 'chrome', args: ['--enable-unsafe-swiftshader'] } : {})
    try {
      const state = await signIn(browser)
      for (const time of shots ? ['day', 'night'] : ['day']) {
        const desktop = await newPage(browser, 1440, 900, false, state)
        let reference
        try {
          reference = await inspect(desktop, false, time, `${engine.name()}-1440x900-${time}`)
        } finally {
          await desktop.context().close()
        }
        for (const [width, height] of sizes) {
          const page = await newPage(browser, width, height, true, state)
          const label = `${engine.name()}-${width}x${height}-${time}`
          try {
            await inspect(page, true, time, label, reference)
            console.log(`Passed: ${label}, three bottles and admin editor`)
          } finally {
            await page.context().close()
          }
        }
      }
    } finally {
      await browser.close()
    }
  }
  assert.deepEqual(issues, [], 'no site console errors or warnings')
} finally {
  await app.close()
  await deleteApp(admin)
}
