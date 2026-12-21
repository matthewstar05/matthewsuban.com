import assert from 'node:assert/strict'
import fs from 'node:fs'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { createEmptySave, ECONOMY } from '../src/shared/economy.ts'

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
  VITE_FIREBASE_APP_ID: '1:123:web:currency-counter',
  VITE_FIRESTORE_NAMESPACE: 'main',
  VITE_USE_FIREBASE_EMULATOR: '1',
})

// 1. Compact formatting unit cases (run through Vite inside Chromium below)
const formatCases = [
  [0, '0'],
  [-5, '0'],
  [null, '0'],
  [12, '12'],
  [999, '999'],
  [1000, '1k'],
  [1200, '1.2k'],
  [1234, '1.2k'],
  [9949, '9.9k'],
  [9950, '10k'],
  [12345, '12k'],
  [999499, '999k'],
  [999500, '1m'],
  [1_000_000, '1m'],
  [1_234_567, '1.2m'],
  [9_950_000, '10m'],
  [99_999_999, '100m'],
]

// 2. Verify zero Firebase SDK chunks in production island static entry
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

const admin = initializeApp({ projectId }, 'currency-counter')
const auth = getAuth(admin)
const db = getFirestore(admin)
const now = Date.now()
const day = new Date(now).toISOString().slice(0, 10)
const ref = (uid) => db.doc(`sites/main/users/${uid}/private/save`)
const errors = []
const PORT = 4871
const BASE = `http://127.0.0.1:${PORT}`

const guestSave = createEmptySave(now - ECONOMY.dayMs, 'guest')
guestSave.wallet = { pearls: 1234, starlights: 56, earned: { pearls: 1234, starlights: 56 } }
guestSave.fishing.journal.minnow = { first: day, n: 4, best: 9.2 }

const cloudSave = createEmptySave(now - 5 * ECONOMY.dayMs, 'cloud')
cloudSave.wallet = { pearls: 2450, starlights: 128, earned: { pearls: 2450, starlights: 128 } }
cloudSave.fishing.journal.sunscale = { first: day, n: 6, best: 31.4 }
cloudSave.fishing.journal.minnow = { first: day, n: 1, best: 8.5 }
cloudSave.fishing.inventory = [
  { id: 'fish-1', fishId: 'minnow', size: 8.5, caughtAt: now - 30_000 },
]

const vite = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true } })
await vite.listen()

const uidMain = 'cc-main'
const uidPopup = 'cc-popup'
await auth.createUser({ uid: uidMain, displayName: 'Currency Tester' })
await ref(uidMain).set({ save: cloudSave })
const tokenMain = await auth.createCustomToken(uidMain)
await auth.createUser({ uid: uidPopup, displayName: 'Popup Tester' })

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})

function attachConsole(page, label) {
  page.on('pageerror', (err) => errors.push(`${label} pageerror: ${err}`))
  page.on('console', (msg) => {
    const text = msg.text()
    if (msg.type() === 'error' || msg.type() === 'warning') {
      // Ignore WebGL SwiftShader perf/driver advisory messages unrelated to app code.
      if (/SwiftShader|ReadPixels|GPU stall|webgl/i.test(text)) return
      errors.push(`${label} console.${msg.type()}: ${text} (${msg.location().url})`)
    }
  })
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

async function seedGuest(page, save) {
  await page.evaluate(async (data) => {
    const mod = await import('/src/shared/save.ts')
    mod.getSave()
    const store = JSON.parse(localStorage.getItem(mod.SAVE_KEY))
    store.guest.save = data
    localStorage.setItem(mod.SAVE_KEY, JSON.stringify(store))
    window.dispatchEvent(new Event(mod.SAVE_CHANGED_EVENT))
  }, save)
}

async function enterIsland(page) {
  const enter = page.locator('#enter')
  await enter.waitFor({ state: 'visible', timeout: 45_000 })
  await page.waitForFunction(() => {
    const btn = document.querySelector('#enter')
    return btn && !btn.disabled
  }, { timeout: 45_000 })
  await enter.click()
  await page.locator('#hud:not(.hidden)').waitFor({ state: 'visible', timeout: 15_000 })
  await page.locator('[data-currency-toggle]').waitFor({ state: 'visible', timeout: 15_000 })
}

async function enterCottage(page) {
  await page.locator('body.ready').waitFor({ timeout: 45_000 })
  await page.locator('[data-currency-toggle]').waitFor({ state: 'visible', timeout: 15_000 })
  await page.waitForTimeout(1150)
}

async function checkOverlap(page, label, isCottage = false) {
  const report = await page.evaluate((cottage) => {
    const pill = document.querySelector('[data-currency-toggle]')
    if (!pill) return { ok: false, reason: 'missing pill' }
    const pr = pill.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const hits = (a, b) => {
      const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      return ix > 1 && iy > 1
    }
    if (pr.left < 0 || pr.right > vw + 0.5 || pr.top < 0 || pr.bottom > vh + 0.5) {
      return { ok: false, reason: `pill clipped: ${JSON.stringify(pr)} in ${vw}x${vh}` }
    }
    if (document.documentElement.scrollWidth > vw + 1) {
      return { ok: false, reason: `horizontal overflow ${document.documentElement.scrollWidth} > ${vw}` }
    }
    const selectors = cottage
      ? ['#back', '#weather', '#time', '#sound', '#cottage-account-root button, #cottage-account-root a', '#cottage-menu-btn', '.music-dock:not(.hidden)', '.room-nav']
      : ['.brand', '#toggle-time', '#island-account button, #island-account a', '#menu-btn', '.hud-nav', '.music-dock:not(.hidden)']
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        const style = getComputedStyle(el)
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue
        const er = el.getBoundingClientRect()
        if (!er.width || !er.height) continue
        if (hits(pr, er)) {
          return { ok: false, reason: `pill overlaps ${sel}: pill=${JSON.stringify(pr)} el=${JSON.stringify(er)}` }
        }
      }
    }
    return { ok: true, rect: { left: Math.round(pr.left), top: Math.round(pr.top), width: Math.round(pr.width), height: Math.round(pr.height) } }
  }, isCottage)
  assert.equal(report.ok, true, `${label}: ${report.reason}`)
  return report.rect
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
  await page.waitForTimeout(2200)
}

async function setCottageTime(page, mode) {
  await page.evaluate((m) => {
    const c = window.cottage
    if (!c?.dayNight) return
    if (m === 'day' && c.dayNight.isNight) c.dayNight.toggle()
    if (m === 'night' && !c.dayNight.isNight) c.dayNight.toggle()
  }, mode)
  await page.waitForTimeout(1600)
}

/** Pearls only belong at the pond: checks the pill, its label and the wallet panel. */
async function assertPearls(page, shown, label) {
  await page.waitForFunction((on) => document.querySelector('[data-currency-entry="pearls"]').hidden !== on, shown)
  assert.equal(await page.locator('[data-currency-entry="pearls"]').isVisible(), shown, `${label}: pearls in the pill`)
  const pill = page.locator('[data-currency-toggle]')
  const words = `${await pill.getAttribute('aria-label')} ${await pill.getAttribute('title')} ${await page.locator('#currency-panel').getAttribute('aria-label')}`
  assert.equal(/pearl/.test(words), shown, `${label}: "${words}"`)
}

async function goTo(page, hash) {
  await page.evaluate((h) => { location.hash = h }, hash)
  await page.waitForTimeout(400)
  await page.waitForFunction(() => !window.exp.tweening)
}

/** The greyed pill asks first: Google only opens from the prompt's own button. */
async function checkPrompt(page, context, label) {
  const pill = page.locator('[data-currency-toggle]')
  const prompt = page.locator('#currency-panel')
  const popups = []
  const onPage = (opened) => popups.push(opened.url())
  context.on('page', onPage)
  await pill.click()
  await page.waitForTimeout(700)
  context.off('page', onPage)
  assert.deepEqual(popups, [], `${label}: tapping the pill must not open Google`)
  assert.equal(await pill.getAttribute('title'), 'save your progress')
  assert.match(await pill.getAttribute('aria-label'), /Sign in to save your progress$/)
  const tree = await prompt.ariaSnapshot()
  assert.match(tree, /region "save your progress"/)
  assert.match(tree, /heading "save your progress"/)
  assert.match(tree, /button "sign in with Google"/)
  assert.match(tree, /button "not now"/)
  assert.equal(await page.locator('[data-currency-wallet]').isHidden(), true, `${label}: no wallet while signed out`)
  const box = await prompt.boundingBox()
  const size = page.viewportSize()
  assert.ok(box.x >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height, `${label}: the prompt fits the screen`)
  for (const button of await prompt.getByRole('button').all()) assert.ok((await button.boundingBox()).height >= 44, `${label}: 44px buttons`)
}

async function closePrompt(page, how) {
  if (how === 'Escape') await page.keyboard.press('Escape')
  else await page.locator('[data-currency-not-now]').click()
  assert.equal(await page.locator('#currency-panel').isHidden(), true, `${how} closes the prompt`)
  assert.equal(await page.locator('[data-currency-toggle]').evaluate((el) => document.activeElement === el), true, `${how} returns focus to the pill`)
}

async function saveShot(page, name) {
  if (!writeShots) return
  await mkdir('roadmap/img', { recursive: true })
  await page.screenshot({ path: `roadmap/img/${name}`, type: 'jpeg', quality: 82 })
}

try {
  // ---- A. Island: signed-out render, tooltip, click opens sign-in (popup), no "+" button ----
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
    await routeExternal(context)
    const page = await context.newPage()
    page.setDefaultTimeout(35_000)
    attachConsole(page, 'island-guest')
    await page.goto(`${BASE}/?time=day`)
    await seedGuest(page, guestSave)
    await enterIsland(page)
    await page.locator('[data-profile-toggle]').waitFor({ state: 'visible', timeout: 15_000 })

    // Run compact formatter unit checks against the real Vite-served module
    const fmtResults = await page.evaluate(async (rows) => {
      const { formatCompactCurrency } = await import('/src/shared/currencyCounter.ts')
      return rows.map(([input, expected]) => {
        const actual = formatCompactCurrency(input === null ? Number.NaN : input)
        return { input, expected, actual }
      })
    }, formatCases)
    for (const r of fmtResults) assert.equal(r.actual, r.expected, `formatCompactCurrency(${r.input})`)
    console.log('PASS: formatCompactCurrency unit tests')

    const pill = page.locator('[data-currency-toggle]')
    assert.equal(await pill.getAttribute('data-state'), 'guest')
    await assertPearls(page, false, 'island guest')
    assert.equal(await pill.locator('[data-currency-amount="starlights"]').textContent(), '56')
    assert.equal(await pill.evaluate((el) => getComputedStyle(el).filter.includes('grayscale')), true, 'guest pill should be greyed/desaturated')
    assert.equal(await pill.textContent().then((t) => t.includes('+')), false, 'no + button allowed')
    assert.equal(await page.locator('#currency-panel').isHidden(), true)

    await checkOverlap(page, 'island-desktop-day-guest')
    await page.waitForTimeout(600)
    await saveShot(page, '104-island-desktop-day-signedout.jpg')

    await checkPrompt(page, context, 'island desktop day')
    await saveShot(page, '104-island-desktop-day-prompt.jpg')
    await closePrompt(page, 'not now')

    await setIslandPhase(page, 'sunrise')
    await checkOverlap(page, 'island-desktop-sunrise-guest')
    await saveShot(page, '104-island-desktop-sunrise-signedout.jpg')

    await setIslandPhase(page, 'sunset')
    await checkOverlap(page, 'island-desktop-sunset-guest')

    await setIslandPhase(page, 'night')
    await checkOverlap(page, 'island-desktop-night-guest')
    await saveShot(page, '104-island-desktop-night-signedout.jpg')

    // Only the prompt's own button opens Google sign-in (emulator auth handler).
    await checkPrompt(page, context, 'island desktop night')
    await saveShot(page, '104-island-desktop-night-prompt.jpg')
    await closePrompt(page, 'Escape')
    await pill.click()
    const popupPromise = context.waitForEvent('page', { timeout: 10_000 }).catch(() => null)
    await page.locator('[data-currency-sign-in]').click()
    const popup = await popupPromise
    assert.ok(popup, 'the prompt should open the Google sign-in flow')
    assert.match(popup.url(), /127\.0\.0\.1:9099\/emulator\/auth\/handler/)
    await popup.close()
    await page.waitForTimeout(250)

    // Verify signed-out phone 360px + landscape
    await page.setViewportSize({ width: 360, height: 800 })
    await setIslandPhase(page, 'day')
    await page.waitForTimeout(250)
    await checkOverlap(page, 'island-phone360-day-guest')
    await saveShot(page, '104-island-phone-day-signedout.jpg')

    await setIslandPhase(page, 'night')
    await checkOverlap(page, 'island-phone360-night-guest')
    await saveShot(page, '104-island-phone-night-signedout.jpg')
    await checkPrompt(page, context, 'island phone night')
    await saveShot(page, '104-island-phone-night-prompt.jpg')
    await closePrompt(page, 'Escape')

    await page.setViewportSize({ width: 844, height: 390 })
    await setIslandPhase(page, 'day')
    await checkOverlap(page, 'island-landscape-day-guest')
    await saveShot(page, '104-island-landscape-signedout.jpg')
    await checkPrompt(page, context, 'island landscape')
    await closePrompt(page, 'Escape')

    // Pearls join the counter at the pond, and leave with the camera
    await page.setViewportSize({ width: 1440, height: 900 })
    await goTo(page, '#/fishing')
    await assertPearls(page, true, 'pond guest')
    assert.equal(await pill.locator('[data-currency-amount="pearls"]').textContent(), '1.2k')
    await checkOverlap(page, 'pond-desktop-day-guest')
    await checkPrompt(page, context, 'pond desktop day')
    await saveShot(page, '104-pond-desktop-day-signedout.jpg')
    await closePrompt(page, 'Escape')
    await page.setViewportSize({ width: 360, height: 800 })
    await checkOverlap(page, 'pond-phone360-day-guest')
    await saveShot(page, '104-pond-phone-day-signedout.jpg')
    await page.setViewportSize({ width: 1440, height: 900 })
    await goTo(page, '#/')
    await assertPearls(page, false, 'back from the pond')

    await context.close()
    console.log('PASS: island signed-out prompt, sign-in popup, pearls only at the pond, phases, 360px & landscape')
  }

  // ---- B. Island: signed-in, live update + pop, flying icons, keyboard dropdown, Escape ----
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
    await routeExternal(context)
    const page = await context.newPage()
    page.setDefaultTimeout(35_000)
    attachConsole(page, 'island-signedin')
    await page.goto(`${BASE}/?time=day`)
    await enterIsland(page)
    await page.locator('[data-profile-toggle]').waitFor({ state: 'visible', timeout: 15_000 })

    // Run compact formatter unit checks against the real Vite-served module
    const fmtResults = await page.evaluate(async (rows) => {
      const { formatCompactCurrency } = await import('/src/shared/currencyCounter.ts')
      return rows.map(([input, expected]) => {
        const actual = formatCompactCurrency(input === null ? Number.NaN : input)
        return { input, expected, actual }
      })
    }, formatCases)
    for (const r of fmtResults) assert.equal(r.actual, r.expected, `formatCompactCurrency(${r.input})`)
    console.log('PASS: formatCompactCurrency unit tests')

    // Sign in with custom token through Firebase Auth emulator
    await page.evaluate(async (tok) => {
      const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
      const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
      await signInWithCustomToken(getFirebaseAuth(), tok)
    }, tokenMain)

    const pill = page.locator('[data-currency-toggle]')
    await page.waitForFunction(() => document.querySelector('[data-currency-toggle]')?.getAttribute('data-state') === 'signed-in', { timeout: 20_000 })
    await page.waitForFunction(() => document.querySelector('[data-currency-amount="starlights"]')?.textContent === '128', { timeout: 20_000 })
    await assertPearls(page, false, 'island signed in')
    await goTo(page, '#/fishing')
    await assertPearls(page, true, 'pond signed in')
    assert.equal(await pill.locator('[data-currency-amount="pearls"]').textContent(), '2.5k')

    assert.equal(await pill.getAttribute('data-state'), 'signed-in')
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-currency-toggle]')).filter === 'none', { timeout: 5_000 })
    assert.equal(await pill.evaluate((el) => getComputedStyle(el).filter), 'none', 'signed-in pill must be full colour')
    assert.equal(await pill.getAttribute('aria-haspopup'), 'true')
    assert.equal(await pill.locator('[data-currency-amount="starlights"]').textContent(), '128')

    // Live save update triggers count-up & pop class
    await page.evaluate(async () => {
      const { act } = await import('/src/shared/save.ts')
      const { emitCurrencyEarned } = await import('/src/shared/currencyCounter.ts')
      const res = act({ type: 'sell', itemId: 'fish-1' })
      if (!res.ok) throw new Error(res.message)
      emitCurrencyEarned('pearls', res.delta.pearls ?? 6, { x: 720, y: 520 })
    })
    const sawFlying = await page.waitForSelector('.cc-flying-pearls', { state: 'attached', timeout: 4_000 }).then(() => true).catch(() => false)
    assert.equal(sawFlying, true, 'flying pearl icon should spawn when earning currency while signed in')
    await page.waitForTimeout(750)
    const updatedExact = await page.locator('[data-currency-exact="pearls"]').textContent()
    assert.ok(Number(updatedExact.replace(/,/g, '')) > 2450, `expected pearls to increase above 2450, got ${updatedExact}`)
    await pill.click()
    assert.match(await page.locator('#currency-panel').innerText(), /pearls & starlights[\s\S]*Pearls come from selling fish/i)
    await page.waitForTimeout(260)
    await saveShot(page, '104-pond-desktop-day-signedin.jpg')
    await page.keyboard.press('Escape')
    await goTo(page, '#/')

    // Keyboard dropdown: Tab to pill -> verify focus-visible ring -> Enter opens -> Escape closes and restores focus
    await page.locator('.hud-nav a').last().focus()
    await page.keyboard.press('Tab')
    assert.equal(await pill.evaluate((el) => document.activeElement === el), true, 'Tab should reach currency pill before account bubble')
    const focusOutline = await pill.evaluate((el) => getComputedStyle(el).outlineStyle)
    assert.notEqual(focusOutline, 'none', 'pill must have visible focus ring')
    await page.keyboard.press('Enter')
    assert.equal(await pill.getAttribute('aria-expanded'), 'true')
    assert.equal(await page.locator('#currency-panel').isVisible(), true)
    assert.equal(await page.locator('[data-currency-sources]').isVisible(), true)
    assert.equal(await page.locator('[data-currency-leaderboards]').isVisible(), true, 'leaderboards button is available')
    assert.equal(await page.locator('[data-currency-guest]').isHidden(), true, 'no sign-in prompt when signed in')
    assert.doesNotMatch(await page.locator('#currency-panel').innerText(), /pearl/i, 'no pearls away from the pond')
    const panelButtons = await page.locator('#currency-panel button').allTextContents()
    assert.equal(panelButtons.some((t) => t.includes('+')), false, 'no + button in dropdown')
    await page.waitForTimeout(260)
    await saveShot(page, '104-island-desktop-day-signedin.jpg')

    await page.keyboard.press('Escape')
    assert.equal(await pill.getAttribute('aria-expanded'), 'false')
    assert.equal(await page.locator('#currency-panel').isHidden(), true)
    assert.equal(await pill.evaluate((el) => document.activeElement === el), true, 'Escape should return focus to pill')

    // ArrowDown also opens dropdown
    await page.keyboard.press('ArrowDown')
    assert.equal(await pill.getAttribute('aria-expanded'), 'true')
    await page.keyboard.press('Escape')

    await setIslandPhase(page, 'sunset')
    await saveShot(page, '104-island-desktop-sunset-signedin.jpg')
    await setIslandPhase(page, 'night')
    await pill.click()
    await page.waitForTimeout(260)
    assert.equal(await page.locator('#currency-panel').isVisible(), true)
    await saveShot(page, '104-island-desktop-night-signedin.jpg')
    await page.keyboard.press('Escape')

    // Signed-in 360px day & night
    await page.setViewportSize({ width: 360, height: 800 })
    await setIslandPhase(page, 'day')
    await page.waitForTimeout(250)
    await checkOverlap(page, 'island-phone360-day-signedin')
    await saveShot(page, '104-island-phone-day-signedin.jpg')

    await setIslandPhase(page, 'night')
    await page.waitForTimeout(250)
    await checkOverlap(page, 'island-phone360-night-signedin')
    await saveShot(page, '104-island-phone-night-signedin.jpg')

    await context.close()
    console.log('PASS: island signed-in, flying icon, live update, keyboard dropdown & Escape')
  }

  // ---- C. Reduced motion suppresses flying icons ----
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
    await routeExternal(context)
    const page = await context.newPage()
    page.setDefaultTimeout(35_000)
    attachConsole(page, 'island-reduced')
    await page.goto(`${BASE}/?time=day`)
    await enterIsland(page)
    await page.locator('[data-profile-toggle]').waitFor({ state: 'visible', timeout: 15_000 })

    // Run compact formatter unit checks against the real Vite-served module
    const fmtResults = await page.evaluate(async (rows) => {
      const { formatCompactCurrency } = await import('/src/shared/currencyCounter.ts')
      return rows.map(([input, expected]) => {
        const actual = formatCompactCurrency(input === null ? Number.NaN : input)
        return { input, expected, actual }
      })
    }, formatCases)
    for (const r of fmtResults) assert.equal(r.actual, r.expected, `formatCompactCurrency(${r.input})`)
    console.log('PASS: formatCompactCurrency unit tests')
    await page.evaluate(async (tok) => {
      const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
      const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
      await signInWithCustomToken(getFirebaseAuth(), tok)
    }, tokenMain)
    await page.waitForFunction(() => document.querySelector('[data-currency-toggle]')?.getAttribute('data-state') === 'signed-in', { timeout: 20_000 })
    await page.evaluate(async () => {
      const { emitCurrencyEarned } = await import('/src/shared/currencyCounter.ts')
      emitCurrencyEarned('starlights', 10, { x: 600, y: 450 })
    })
    await page.waitForTimeout(150)
    assert.equal(await page.locator('.cc-flying').count(), 0, 'no flying icons under reduced motion')
    await context.close()
    console.log('PASS: reduced motion skips flying icons')
  }

  // ---- D. Cottage: signed out, signed in, desktop & 360px, day & night, Escape ----
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
    await routeExternal(context)
    const page = await context.newPage()
    page.setDefaultTimeout(45_000)
    attachConsole(page, 'cottage')
    await page.goto(`${BASE}/cottage/?time=day`)
    await seedGuest(page, guestSave)
    await enterCottage(page)
    await page.locator('[data-profile-toggle]').waitFor({ state: 'visible', timeout: 20_000 })

    const pill = page.locator('[data-currency-toggle]')
    assert.equal(await pill.getAttribute('data-state'), 'guest')
    await assertPearls(page, false, 'cottage guest')
    await checkOverlap(page, 'cottage-desktop-day-guest', true)
    await saveShot(page, '104-cottage-desktop-day-signedout.jpg')
    await checkPrompt(page, context, 'cottage desktop day')
    await saveShot(page, '104-cottage-desktop-day-prompt.jpg')
    await closePrompt(page, 'not now')

    await setCottageTime(page, 'night')
    await checkOverlap(page, 'cottage-desktop-night-guest', true)
    await saveShot(page, '104-cottage-desktop-night-signedout.jpg')

    // Phone 360px signed out
    await page.setViewportSize({ width: 360, height: 800 })
    await setCottageTime(page, 'day')
    await checkOverlap(page, 'cottage-phone360-day-guest', true)
    await saveShot(page, '104-cottage-phone-day-signedout.jpg')
    await setCottageTime(page, 'night')
    await checkOverlap(page, 'cottage-phone360-night-guest', true)
    await saveShot(page, '104-cottage-phone-night-signedout.jpg')
    await checkPrompt(page, context, 'cottage phone night')
    await saveShot(page, '104-cottage-phone-night-prompt.jpg')
    await closePrompt(page, 'Escape')

    // Landscape signed out
    await page.setViewportSize({ width: 844, height: 390 })
    await setCottageTime(page, 'day')
    await checkOverlap(page, 'cottage-landscape-day-guest', true)

    // Back to desktop and sign in
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.evaluate(async (tok) => {
      const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
      const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
      await signInWithCustomToken(getFirebaseAuth(), tok)
    }, tokenMain)
    // Both guestSave and cloudSave have progress, so task 99's save-choice dialog appears — pick account!
    const choiceAccount = page.locator('dialog.save-choice [data-select="account"]')
    if (await choiceAccount.waitFor({ state: 'visible', timeout: 12_000 }).then(() => true).catch(() => false)) {
      await choiceAccount.click()
      await page.locator('dialog.save-choice[open]').waitFor({ state: 'hidden', timeout: 10_000 })
    }
    await page.waitForFunction(() => document.querySelector('[data-currency-toggle]')?.getAttribute('data-state') === 'signed-in', { timeout: 20_000 })
    await pill.focus()
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#currency-panel').isVisible(), true)
    await page.waitForTimeout(260)
    await saveShot(page, '104-cottage-desktop-day-signedin.jpg')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#currency-panel').isHidden(), true)
    assert.equal(await pill.evaluate((el) => document.activeElement === el), true)

    await setCottageTime(page, 'night')
    await pill.click()
    await page.waitForTimeout(260)
    assert.equal(await page.locator('#currency-panel').isVisible(), true)
    // Verify cottage stays warm cream at night (never dark glass with dark ink!)
    const nightPanelBg = await page.locator('#currency-panel').evaluate((el) => getComputedStyle(el).backgroundColor)
    assert.match(nightPanelBg, /rgba?\(255,\s*250,\s*240/, `cottage panel must stay cream at night, got ${nightPanelBg}`)
    await saveShot(page, '104-cottage-desktop-night-signedin.jpg')
    await page.keyboard.press('Escape')

    await page.setViewportSize({ width: 360, height: 800 })
    await setCottageTime(page, 'day')
    await checkOverlap(page, 'cottage-phone360-day-signedin', true)
    await saveShot(page, '104-cottage-phone-day-signedin.jpg')
    await setCottageTime(page, 'night')
    await checkOverlap(page, 'cottage-phone360-night-signedin', true)
    await saveShot(page, '104-cottage-phone-night-signedin.jpg')

    await context.close()
    console.log('PASS: cottage signed-out/signed-in, desktop/360px/landscape, day/night & Escape')
  }

  assert.deepEqual(errors, [], `Console/page errors:\n${errors.join('\n')}`)
  console.log('PASS: zero console/page errors across all currency counter checks')
} finally {
  await browser.close()
  await vite.close()
  await Promise.all([auth.deleteUser(uidMain).catch(() => {}), auth.deleteUser(uidPopup).catch(() => {})])
  await deleteApp(admin)
}
