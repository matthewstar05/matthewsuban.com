// Task 109: verify the shared settings/account/admin overlay on both the island and the cottage,
// plus full-page /account/ parity, keyboard/focus trapping, live settings, and screenshots.
// Run: firebase emulators:exec --config firebase/firebase.json --project demo-settings-overlay --only auth,firestore "node scripts/test-settings-overlay.mjs"
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { getFirestore as adminDb } from 'firebase-admin/firestore'

const projectId = 'demo-settings-overlay'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'run only through the isolated demo emulator')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'demo-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:test',
  VITE_FIRESTORE_NAMESPACE: 'main',
  VITE_USE_FIREBASE_EMULATOR: '1',
})

const SHOTS = process.env.SHOTS ?? ''
if (SHOTS) mkdirSync(SHOTS, { recursive: true })

const admin = adminApp({ projectId }, 'overlay-test')
await adminAuth(admin).createUser({ uid: 'boss', displayName: 'Boss Matthew' })
await adminAuth(admin).setCustomUserClaims('boss', { admin: true })
await adminAuth(admin).createUser({ uid: 'visitor', displayName: 'Visitor Vee' })
await adminDb(admin).doc('sites/main/config/hevyPrs').set({
  squat: { lbs: 315, reps: 1, updatedAt: Math.floor(Date.now() / 1000) },
  bodyweight: 165,
  bodyweightDate: '2026-12-18',
})
const tokenFor = (uid) => adminAuth(admin).createCustomToken(uid)

const PORT = 4870
const ORIGIN = `http://127.0.0.1:${PORT}`
const server = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const errors = []

async function newPage(vp = { width: 1440, height: 900 }, extra = {}) {
  const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'reduce', ...extra })
  const page = await ctx.newPage()
  const ours = (url) => !url || url.startsWith(ORIGIN) || url.startsWith('http://127.0.0.1:8080/') || url.startsWith('http://127.0.0.1:9099/')
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() !== 'error' || !ours(m.location()?.url)) return
    const text = m.text()
    if (/picture-in-picture|AudioContext was not allowed|GPU stall|WebGL|GL_|swiftshader|ReadPixels/i.test(text)) return
    errors.push(`console: ${text}`)
  })
  return { ctx, page }
}

async function login(page, uid) {
  const t = await tokenFor(uid)
  await page.evaluate(async (t) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    await signInWithCustomToken(getFirebaseAuth(), t)
  }, t)
}

async function saveShot(page, name) {
  if (!SHOTS) return
  await page.waitForTimeout(160)
  await page.screenshot({ path: join(SHOTS, `${name}.jpg`), type: 'jpeg', quality: 86 })
}

try {
  // 1. Verify island dist entry bundle excludes both accountSettings and Firebase SDKs.
  const distHtml = join(process.cwd(), 'dist', 'index.html')
  if (existsSync(distHtml)) {
    const assetsDir = join(process.cwd(), 'dist', 'assets')
    const queue = [...readFileSync(distHtml, 'utf8').matchAll(/assets\/([\w.-]+\.js)/g)].map((m) => m[1])
    const seen = new Set()
    const staticHits = []
    while (queue.length) {
      const name = queue.pop()
      if (!name || seen.has(name) || !existsSync(join(assetsDir, name))) continue
      seen.add(name)
      const code = readFileSync(join(assetsDir, name), 'utf8')
      if (/accountSettings-/.test(name) || /firebase(?:Auth|Storage|Profile)?-/.test(name) || /initializeApp\(/.test(code)) {
        staticHits.push(name)
      }
      for (const m of code.matchAll(/from"\.\/([\w.-]+\.js)"/g)) queue.push(m[1])
    }
    assert.deepEqual(staticHits, [], `island static entry chunks must stay free of Firebase and accountSettings: ${staticHits.join(', ')}`)
    console.log('PASS: island static entry chunks exclude Firebase and accountSettings')
  }

  // 2. Island: menu open without navigation, live settings, keyboard/focus, Escape restore, day/night shots.
  for (const vpName of ['desktop', 'phone']) {
    const isPhone = vpName === 'phone'
    const vp = isPhone ? { width: 390, height: 844 } : { width: 1440, height: 900 }
    for (const time of ['day', 'night']) {
      const { ctx, page } = await newPage(vp, isPhone ? { isMobile: true, hasTouch: true } : {})
      await page.goto(`${ORIGIN}/?skip&q=low&time=${time}`)
      await page.waitForFunction(() => window.exp && document.querySelector('#loader')?.classList.contains('gone') && !document.querySelector('#hud')?.classList.contains('hidden'), undefined, { timeout: 45000 })
      await page.evaluate(() => { window.__staySentinel = 'island-alive' })

      // Open Settings from hamburger menu without reloading
      await page.locator('#menu-btn').click()
      await page.locator('#menu a[href="#/settings"]').click()
      const dialog = page.locator('dialog[data-account-settings-overlay][open]')
      await dialog.waitFor({ state: 'visible' })
      assert.equal(await page.evaluate(() => window.__staySentinel), 'island-alive', 'no page reload on island menu -> settings')
      assert.equal(await page.evaluate(() => location.pathname), '/')
      assert.equal(await page.evaluate(() => location.hash), '#/settings')
      assert.equal(await page.locator('#as-tab-settings').getAttribute('aria-selected'), 'true')
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'as-tab-settings', 'focus lands on active tab')
      if (vpName === 'desktop' && time === 'day') {
        await page.keyboard.press('Shift+Tab')
        await page.keyboard.press('Shift+Tab')
        assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest('dialog[data-account-settings-overlay]'))), true, 'Shift+Tab focus remains trapped inside dialog')
        await page.locator('#as-tab-settings').focus()
      }

      if (isPhone) {
        const box = await dialog.boundingBox()
        assert.ok(box && Math.abs(box.width - 390) <= 1 && Math.abs(box.height - 844) <= 1, `phone sheet should be full-height: ${JSON.stringify(box)}`)
        assert.equal(await dialog.evaluate((el) => getComputedStyle(el).borderRadius), '0px')
        assert.equal(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth), true, 'no horizontal overflow on phone settings')
      }

      if (vpName === 'desktop' && time === 'day') {
        // Test live settings on island
        await page.locator('#settings-form [name="hints"]').uncheck()
        assert.equal(await page.evaluate(() => document.body.classList.contains('no-hints')), true)
        await page.locator('#settings-form [name="time"][value="sunset"]').check()
        assert.equal(await page.evaluate(() => document.body.dataset.phase), 'sunset')
        await page.locator('#settings-form [name="time"][value="day"]').check()
        await page.locator('#settings-form [name="motion"]').selectOption('reduce')
        assert.equal(await page.evaluate(() => window.exp.reducedMotion), true)
        await page.locator('#settings-form [name="quality"]').selectOption('medium')
        assert.equal(await page.locator('#settings-form [data-reload]').isVisible(), true)
        await page.locator('#settings-form [name="volume"]').fill('45')
        await page.locator('#settings-form [name="volume"]').dispatchEvent('input')
        assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('island-settings-v1') || '{}').volume), 0.45)
        await page.locator('#settings-form [data-reset]').click()
        assert.equal(await page.evaluate(() => document.body.classList.contains('no-hints')), false)
        assert.equal(await page.locator('#settings-form [data-reload]').isVisible(), false)
        // Re-apply day so screenshot stays day
        await page.locator('#settings-form [name="time"][value="day"]').check()
        await page.locator('#as-tab-settings').focus()
        await page.locator('.as-body').evaluate((el) => { el.scrollTop = 0 })
      }
      await saveShot(page, `island-${vpName}-${time}-settings`)

      // Switch to Account tab via keyboard ArrowRight
      await page.keyboard.press('ArrowRight')
      assert.equal(await page.locator('#as-tab-account').getAttribute('aria-selected'), 'true')
      assert.equal(await page.evaluate(() => location.hash), '#/account')
      await login(page, 'boss')
      await page.locator('#profile-card:not([hidden])').waitFor()
      await page.locator('#as-tab-admin:not([hidden])').waitFor()
      await page.locator('#save-info-card').waitFor()
      await saveShot(page, `island-${vpName}-${time}-account`)
      if (vpName === 'desktop' && time === 'day') {
        await page.locator('#save-info-card').scrollIntoViewIfNeeded()
        await saveShot(page, 'island-desktop-day-save-info')
      }

      // Switch to Admin tab via keyboard ArrowRight
      await page.locator('#as-tab-account').focus()
      await page.keyboard.press('ArrowRight')
      assert.equal(await page.locator('#as-tab-admin').getAttribute('aria-selected'), 'true')
      assert.equal(await page.evaluate(() => location.hash), '#/admin')
      await page.locator('#hevy-prs-form input[name="lbs-squat"]').waitFor()
      await saveShot(page, `island-${vpName}-${time}-admin`)

      // Verify nested photo dialog Escape only closes inner dialog
      if (vpName === 'desktop' && time === 'day') {
        await page.locator('#add-photo-btn').click()
        await page.locator('#photo-dialog[open]').waitFor()
        await page.keyboard.press('Escape')
        assert.equal(await page.locator('#photo-dialog[open]').count(), 0)
        assert.equal(await dialog.isVisible(), true, 'outer dialog stays open after inner photo-dialog closes')
      }

      // Close with Escape and verify focus returns to #menu-btn & hash returns to #/
      await page.keyboard.press('Escape')
      await page.locator('dialog[data-account-settings-overlay]').waitFor({ state: 'detached' })
      assert.equal(await page.evaluate(() => location.hash), '#/')
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'menu-btn', 'Escape restores focus to menu button')
      assert.equal(await page.evaluate(() => window.__staySentinel), 'island-alive')
      await ctx.close()
    }
  }
  console.log('PASS: island overlay checks + screenshots')

  // 3. Island: opening from profile popover ("Privacy & account") returns focus to profile bubble,
  //    and opening over #/about keeps the About panel intact behind the overlay.
  {
    const { ctx, page } = await newPage({ width: 1280, height: 900 })
    await page.goto(`${ORIGIN}/?skip&q=low&time=day#/about`)
    await page.locator('#panel.open').waitFor()
    const bubble = page.locator('#island-account .island-profile-bubble')
    await bubble.waitFor()
    await bubble.click()
    await page.locator('[data-profile-account]').click()
    const dialog = page.locator('dialog[data-account-settings-overlay][open]')
    await dialog.waitFor()
    assert.equal(await page.locator('#as-tab-account').getAttribute('aria-selected'), 'true')
    assert.equal(await page.locator('#panel.open').count(), 1, 'underlying About panel stays open')
    await page.keyboard.press('Escape')
    await page.locator('dialog[data-account-settings-overlay]').waitFor({ state: 'detached' })
    assert.equal(await page.evaluate(() => location.hash), '#/about', 'closing overlay restores previous hash')
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('island-profile-bubble')), true, 'focus returns to account bubble')
    await ctx.close()
    console.log('PASS: island profile popover & underlying route preservation')
  }

  // 4. Cottage: menu open without navigation, live settings, keyboard, Escape restore, day/night shots.
  for (const vpName of ['desktop', 'phone']) {
    const isPhone = vpName === 'phone'
    const vp = isPhone ? { width: 390, height: 844 } : { width: 1440, height: 900 }
    for (const time of ['day', 'night']) {
      const { ctx, page } = await newPage(vp, isPhone ? { isMobile: true, hasTouch: true } : {})
      await page.goto(`${ORIGIN}/cottage/?q=low&time=${time}`)
      await page.locator('body.ready').waitFor({ timeout: 60000 })
      await page.evaluate(() => { window.__staySentinel = 'cottage-alive' })

      await page.locator('#cottage-menu-btn').click()
      await page.locator('#cottage-site-menu a[href="#/settings"]').click()
      const dialog = page.locator('dialog[data-account-settings-overlay][open]')
      await dialog.waitFor({ state: 'visible' })
      assert.equal(await page.evaluate(() => window.__staySentinel), 'cottage-alive', 'no page reload on cottage menu -> settings')
      assert.equal(await page.evaluate(() => location.pathname), '/cottage/')
      assert.equal(await page.evaluate(() => location.hash), '#/settings')
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'as-tab-settings')

      if (isPhone) {
        const box = await dialog.boundingBox()
        assert.ok(box && Math.abs(box.width - 390) <= 1 && Math.abs(box.height - 844) <= 1, `cottage phone sheet should be full-height: ${JSON.stringify(box)}`)
        assert.equal(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth), true, 'no horizontal overflow on cottage phone')
      }

      if (vpName === 'desktop' && time === 'day') {
        await page.locator('#settings-form [name="hints"]').uncheck()
        assert.equal(await page.evaluate(() => document.body.classList.contains('no-hints')), true)
        await page.locator('#settings-form [name="motion"]').selectOption('reduce')
        assert.equal(await page.evaluate(() => document.body.classList.contains('reduce-motion')), true)
        await page.locator('#settings-form [name="time"][value="night"]').check()
        assert.equal(await page.evaluate(() => document.body.dataset.phase), 'night')
        await page.locator('#settings-form [name="time"][value="sunrise"]').check()
        assert.equal(await page.evaluate(() => document.body.dataset.phase), 'sunrise')
        await page.locator('#settings-form [name="time"][value="day"]').check()
        await page.locator('#settings-form [name="music"]').fill('35')
        await page.locator('#settings-form [name="music"]').dispatchEvent('input')
        assert.equal(await page.evaluate(() => window.cottage.radio.musicVolume), 0.35, 'cottage radio music volume updates live')
        await page.locator('#settings-form [name="sound"]').uncheck()
        assert.equal(await page.evaluate(() => window.cottage.sound.muted), true)
        await page.locator('#settings-form [name="sound"]').check()
        assert.equal(await page.evaluate(() => window.cottage.sound.muted), false)
        await page.locator('#as-tab-settings').focus()
      }
      await saveShot(page, `cottage-${vpName}-${time}-settings`)

      await page.keyboard.press('ArrowRight')
      assert.equal(await page.locator('#as-tab-account').getAttribute('aria-selected'), 'true')
      await login(page, 'boss')
      await page.locator('#profile-card:not([hidden])').waitFor()
      await page.locator('#as-tab-admin:not([hidden])').waitFor()
      await saveShot(page, `cottage-${vpName}-${time}-account`)

      await page.locator('#as-tab-account').focus()
      await page.keyboard.press('ArrowRight')
      assert.equal(await page.locator('#as-tab-admin').getAttribute('aria-selected'), 'true')
      await page.locator('#hevy-prs-form input[name="lbs-squat"]').waitFor()
      await saveShot(page, `cottage-${vpName}-${time}-admin`)

      // Test Escape restores focus to #cottage-menu-btn and clears hash
      await page.keyboard.press('Escape')
      await page.locator('dialog[data-account-settings-overlay]').waitFor({ state: 'detached' })
      assert.equal(await page.evaluate(() => location.hash), '')
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'cottage-menu-btn')
      assert.equal(await page.evaluate(() => window.__staySentinel), 'cottage-alive')
      await ctx.close()
    }
  }
  console.log('PASS: cottage overlay checks + screenshots')

  // 5. Cottage Admin shortcut button opens bookshelf without reloading the page.
  {
    const { ctx, page } = await newPage({ width: 1280, height: 900 })
    await page.goto(`${ORIGIN}/cottage/?q=low&time=day`)
    await page.locator('body.ready').waitFor({ timeout: 60000 })
    await page.evaluate(() => { window.__staySentinel = 'cottage-shortcut' })
    await page.locator('#cottage-menu-btn').click()
    await page.locator('#cottage-site-menu a[href="#/account"]').click()
    await page.locator('dialog[data-account-settings-overlay][open]').waitFor()
    await login(page, 'boss')
    await page.locator('#as-tab-admin:not([hidden])').waitFor()
    await page.locator('#as-tab-admin').click()
    await page.locator('[data-open-cottage-thing="books"]').click()
    await page.locator('#card.open[data-thing="books"]').waitFor({ timeout: 15000 })
    assert.equal(await page.evaluate(() => window.__staySentinel), 'cottage-shortcut', 'bookshelf shortcut did not reload cottage')
    await ctx.close()
    console.log('PASS: cottage admin bookshelf shortcut')
  }

  // 6. Full-page /account/#privacy and /account/#settings deep links.
  {
    const { ctx, page } = await newPage({ width: 960, height: 900 })
    await page.goto(`${ORIGIN}/account/#privacy`)
    await page.locator('.ms-auth-privacy').waitFor()
    await page.locator('#as-page-tab-settings').click()
    await page.locator('#settings-form').waitFor({ state: 'visible' })
    await ctx.close()
    console.log('PASS: /account/ deep links (#privacy and Settings tab)')
  }

  assert.deepEqual(errors, [], `unexpected console/page errors: ${errors.join('\n')}`)
  console.log('settings overlay: all checks passed')
} finally {
  await browser.close()
  await server.close()
  await deleteAdminApp(admin)
}
