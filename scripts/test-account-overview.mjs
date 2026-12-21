// Task 111: verify the redesigned account overview card, chevron bubble, shared-element FLIP
// open/close motion, reduced-motion fade, keyboard flow, shortcuts, and signed-out card across
// both the island and the cottage (desktop & phone, day/sunrise/sunset/night).
// Run: firebase emulators:exec --config firebase/firebase.json --project demo-account-overview --only auth,firestore "node scripts/test-account-overview.mjs"
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { getFirestore as adminDb } from 'firebase-admin/firestore'

const projectId = 'demo-account-overview'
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

const admin = adminApp({ projectId }, 'overview-test')
const auth = adminAuth(admin)
const db = adminDb(admin)

await auth.createUser({ uid: 'stella', displayName: 'Stella Starlight' })
const tokenFor = (uid) => auth.createCustomToken(uid)

const joinedAt = Date.parse('2025-03-14T12:00:00Z')
await db.doc('sites/main/users/stella').set({
  uid: 'stella',
  displayName: 'Stella Starlight',
  avatarURL: null,
  role: 'user',
  createdAt: joinedAt,
  customProfile: true,
})

const sampleJournal = {
  minnow: { n: 5, best: 8.4, first: '2025-03-15' },
  perch: { n: 3, best: 18.2, first: '2025-03-18' },
  loach: { n: 2, best: 12.1, first: '2025-04-01' },
  darter: { n: 4, best: 14.0, first: '2025-04-05' },
  cloudcarp: { n: 2, best: 41.7, first: '2025-05-02' },
  sunscale: { n: 1, best: 33.9, first: '2025-05-12' },
  petalcarp: { n: 1, best: 46.2, first: '2025-05-21' },
  guppy: { n: 3, best: 5.5, first: '2025-06-03' },
  moonkoi: { n: 2, best: 61.3, first: '2025-07-07' },
  starfin: { n: 1, best: 77.8, first: '2025-08-19' },
  whiskers: { n: 1, best: 109.5, first: '2025-09-22' },
  respawn_salmon: { n: 2, best: 65.4, first: '2025-10-01' },
  speedrun_sardine: { n: 3, best: 12.6, first: '2025-11-04' },
  bitfin: { n: 4, best: 9.8, first: '2025-12-01' },
}

const seedSave = {
  version: 2,
  updatedAt: Date.now(),
  wallet: { pearls: 1420, starlights: 386, earned: { pearls: 2150, starlights: 420 } },
  secrets: ['fragrances', 'lifting', 'selene'],
  chess: { won: 7, lost: 2, drawn: 1 },
  fishing: {
    journal: sampleJournal,
    inventory: [],
    overflow: null,
    casts: 48,
    firstCatchAt: '2025-03-15',
    owned: ['starter', 'rod:reed', 'rod:lantern'],
    equipped: { rod: 'rod:lantern', bobber: 'rod:lantern', bait: 'none' },
    bait: {},
  },
  claims: {},
  showOnLeaderboards: true,
}

await db.doc('sites/main/users/stella/private/save').set({
  save: seedSave,
  appliedIds: [],
  activity: { day: '2026-12-19', cottageMinutes: 0, stars: 0, starlightsEarned: 0, lastCottageAt: 0, lastDailyAt: 0, lastChessAt: 0, lastCatchAt: 0 },
  rateBucket: { tokens: 20, lastRefillAt: Date.now() },
  revision: 'rev-seed-1',
  branch: 'branch-seed-1',
  backup: null,
  decisionId: null,
  claimLedger: {},
  imported: false,
  leaderboardSynced: true,
})

const PORT = 4872
const ORIGIN = `http://127.0.0.1:${PORT}`
const server = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const errors = []

async function newPage(vp = { width: 1440, height: 900 }, extra = {}) {
  const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'no-preference', ...extra })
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

async function uploadPaintedAvatar(page) {
  return page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const c = canvas.getContext('2d')
    const bg = c.createRadialGradient(256, 200, 40, 256, 256, 360)
    bg.addColorStop(0, '#ffe8b8')
    bg.addColorStop(0.55, '#e89578')
    bg.addColorStop(1, '#5d4a72')
    c.fillStyle = bg
    c.fillRect(0, 0, 512, 512)
    // Cozy painted crescent + hills + stars
    c.fillStyle = '#fff5da'
    c.beginPath(); c.arc(348, 138, 48, 0, Math.PI * 2); c.fill()
    c.fillStyle = '#e89a7a'
    c.beginPath(); c.arc(366, 128, 42, 0, Math.PI * 2); c.fill()
    c.fillStyle = '#3b4a5e'
    c.beginPath(); c.moveTo(0, 390); c.quadraticCurveTo(140, 290, 290, 360); c.quadraticCurveTo(410, 415, 512, 330); c.lineTo(512, 512); c.lineTo(0, 512); c.closePath(); c.fill()
    // Cat silhouette on hill
    c.fillStyle = '#242c3d'
    c.beginPath(); c.ellipse(230, 305, 34, 42, 0, 0, Math.PI * 2); c.fill()
    c.beginPath(); c.arc(232, 252, 28, 0, Math.PI * 2); c.fill()
    c.beginPath(); c.moveTo(210, 236); c.lineTo(204, 204); c.lineTo(226, 226); c.closePath(); c.fill()
    c.beginPath(); c.moveTo(240, 226); c.lineTo(258, 204); c.lineTo(254, 236); c.closePath(); c.fill()
    c.fillStyle = '#ffe59c'
    c.beginPath(); c.arc(222, 252, 4, 0, Math.PI * 2); c.arc(242, 252, 4, 0, Math.PI * 2); c.fill()
    c.fillStyle = '#fff8de'
    for (const [x, y, r] of [[112, 118, 5], [164, 178, 3.5], [278, 92, 4], [430, 210, 4.5], [90, 240, 3]]) {
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill()
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86))
    const { uploadMyAvatar } = await import('/src/shared/auth.ts')
    return uploadMyAvatar(blob)
  })
}

async function waitProfileReady(page, name) {
  await page.waitForFunction((n) => {
    const b = document.querySelector('[data-profile-toggle]')
    return b && b.getAttribute('aria-label') === `Account for ${n}`
  }, name, { timeout: 20000 })
  await page.evaluate(async () => {
    const { getAuthState, subscribeAuth } = await import('/src/shared/auth.ts')
    if (!getAuthState().loading && getAuthState().profile) return
    await new Promise((resolve) => {
      const stop = subscribeAuth((s) => {
        if (!s.loading && s.profile) { stop(); resolve() }
      })
    })
  })
}

async function saveShot(page, name, waitMs = 460) {
  if (!SHOTS) return
  await page.waitForTimeout(waitMs)
  await page.screenshot({ path: join(SHOTS, `${name}.jpg`), type: 'jpeg', quality: 86 })
}

async function makeSheet(page, items, outPath, cols = 2, tileW = 460) {
  if (!SHOTS) return
  const data = await page.evaluate(async ({ items, cols, tileW }) => {
    const imgs = []
    for (const item of items) {
      const img = new Image()
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = item.src })
      imgs.push({ ...item, img })
    }
    const pad = 16
    const labelH = 30
    const rows = Math.ceil(imgs.length / cols)
    const sampleAspect = imgs[0].img.naturalHeight / imgs[0].img.naturalWidth
    const tileH = Math.round(tileW * sampleAspect)
    const c = document.createElement('canvas')
    c.width = cols * tileW + (cols + 1) * pad
    c.height = rows * (tileH + labelH) + (rows + 1) * pad
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#181a24'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.font = '600 16px system-ui, sans-serif'
    imgs.forEach((it, idx) => {
      const col = idx % cols
      const row = Math.floor(idx / cols)
      const x = pad + col * (tileW + pad)
      const y = pad + row * (tileH + labelH + pad)
      ctx.fillStyle = '#f2eadc'
      ctx.fillText(it.label, x + 2, y + 20)
      ctx.drawImage(it.img, x, y + labelH, tileW, tileH)
    })
    return c.toDataURL('image/jpeg', 0.86)
  }, { items, cols, tileW })
  const { writeFileSync } = await import('node:fs')
  writeFileSync(outPath, Buffer.from(data.split(',')[1], 'base64'))
}

const stripData = { open: [], close: [] }

try {
  // 1. Seed Stella's uploaded painted avatar once via a quick page session.
  {
    const { ctx, page } = await newPage()
    await page.goto(`${ORIGIN}/?skip&q=low&time=day`)
    await page.waitForSelector('#island-account [data-profile-toggle]', { timeout: 20000 })
    await login(page, 'stella')
    await waitProfileReady(page, 'Stella Starlight')
    const url = await uploadPaintedAvatar(page)
    assert.ok(url.startsWith('/api/avatar?uid=stella&v='), `expected uploaded avatar url, got ${url}`)
    await ctx.close()
    console.log('PASS: seeded Stella painted avatar', url)
  }

  // 2. Island signed-in: desktop day, sunrise, sunset, night + FLIP frame strips + keyboard + shortcuts
  {
    const { ctx, page } = await newPage({ width: 1440, height: 900 })
    await page.goto(`${ORIGIN}/?skip&q=low&time=day`)
    await page.waitForSelector('#island-account [data-profile-toggle]', { timeout: 20000 })
    await login(page, 'stella')
    await waitProfileReady(page, 'Stella Starlight')
    await page.waitForFunction(() => {
      const img = document.querySelector('.island-profile-bubble img')
      return img && img.complete && img.naturalWidth === 512
    }, { timeout: 15000 })
    await page.waitForFunction(() => /1\.4k|1,420|386/.test(document.querySelector('#island-currency')?.textContent ?? ''), { timeout: 15000 })

    // Verify open FLIP ghost + frame strip (clip top-right region for crisp detail!)
    const clip = { x: 960, y: 0, width: 480, height: 560 }
    await page.evaluate(() => { window.__flipSeenOpen = 0 })
    const toggle = page.locator('#island-account [data-profile-toggle]')

    // Capture frame 0 (closed)
    if (SHOTS) stripData.open.push({ label: 'open · 0 ms (closed)', src: `data:image/jpeg;base64,${(await page.screenshot({ clip, type: 'jpeg', quality: 84 })).toString('base64')}` })
    await toggle.focus()
    await page.keyboard.press('Enter')

    // Sample open mid-flight frames
    const seenGhostOpen = await page.waitForFunction(() => Boolean(document.querySelector('.ip-flip-ghost.is-to-hero')), { timeout: 1000 }).then(() => true).catch(() => false)
    assert.equal(seenGhostOpen, true, 'FLIP ghost should appear on open under normal motion')
    if (SHOTS) {
      for (const delay of [35, 95, 160]) {
        await page.waitForTimeout(delay)
        stripData.open.push({
          label: `open · mid ${delay}ms`,
          src: `data:image/jpeg;base64,${(await page.screenshot({ clip, type: 'jpeg', quality: 84 })).toString('base64')}`,
        })
      }
    }
    await page.waitForTimeout(440)
    assert.equal(await page.locator('.ip-flip-ghost').count(), 0, 'FLIP ghost removed after open settles')
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
    if (SHOTS) stripData.open.push({ label: 'open · settled', src: `data:image/jpeg;base64,${(await page.screenshot({ clip, type: 'jpeg', quality: 84 })).toString('base64')}` })

    // Verify signed-in card content: hero, name, here since, all 4 stats, 6 shortcuts
    const panelText = (await page.locator('#island-profile-panel').textContent() ?? '').replace(/\s+/g, ' ').trim()
    assert.match(panelText, /Stella Starlight/)
    assert.match(panelText, /here since march 2025/i)
    assert.match(panelText, /386/)
    assert.doesNotMatch(panelText, /1\.4k|pearl/i, 'pearls stay at the pond')
    assert.match(panelText, /14\s*\/\s*114/)
    assert.match(panelText, /7/)
    assert.match(panelText, /5\s*\/\s*5/)
    for (const label of ['leaderboards', 'tackle shack', 'settings & account', 'change picture', 'forum', 'sign out']) {
      assert.ok(panelText.toLowerCase().includes(label), `missing shortcut "${label}" in "${panelText}"`)
    }

    // Tab moves cleanly through every shortcut in order
    const visited = []
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      const txt = await page.evaluate(() => document.activeElement?.textContent?.replace(/\s+/g, ' ').trim().toLowerCase() ?? '')
      visited.push(txt)
    }
    assert.match(visited[0], /leaderboards/)
    assert.match(visited[1], /tackle shack/)
    assert.match(visited[2], /settings & account/)
    assert.match(visited[3], /change picture/)
    assert.match(visited[4], /forum/)
    assert.match(visited[5], /sign out/)
    console.log('PASS: keyboard Enter opens + Tab walks all 6 shortcuts')

    // Capture island desktop day, sunrise, sunset, night shots (switching the real 3D lighting phase!)
    await page.evaluate(() => { document.activeElement instanceof HTMLElement && document.activeElement.blur() })
    await saveShot(page, 'island-signedin-desktop-day', 120)
    for (const phase of ['sunrise', 'sunset', 'night']) {
      await page.evaluate((p) => {
        if (window.exp?.dayNight?.setPhase) {
          window.exp.dayNight.setPhase(p, true)
        } else {
          document.body.dataset.phase = p
          document.body.classList.toggle('night', p === 'night')
        }
      }, phase)
      await saveShot(page, `island-signedin-desktop-${phase}`, 500)
    }
    await page.evaluate(() => {
      if (window.exp?.dayNight?.setPhase) window.exp.dayNight.setPhase('day', true)
      else {
        document.body.dataset.phase = 'day'
        document.body.classList.remove('night')
      }
    })

    // Close FLIP frame strip with Escape (and focus return check!)
    if (SHOTS) stripData.close.push({ label: 'close · 0 ms (open)', src: `data:image/jpeg;base64,${(await page.screenshot({ clip, type: 'jpeg', quality: 84 })).toString('base64')}` })
    await page.keyboard.press('Escape')
    const seenGhostClose = await page.waitForFunction(() => Boolean(document.querySelector('.ip-flip-ghost.is-to-bubble')), { timeout: 1000 }).then(() => true).catch(() => false)
    assert.equal(seenGhostClose, true, 'FLIP ghost should appear on close under normal motion')
    if (SHOTS) {
      for (const delay of [40, 100]) {
        await page.waitForTimeout(delay)
        stripData.close.push({
          label: `close · mid ${delay}ms`,
          src: `data:image/jpeg;base64,${(await page.screenshot({ clip, type: 'jpeg', quality: 84 })).toString('base64')}`,
        })
      }
    }
    await page.waitForTimeout(380)
    assert.equal(await page.locator('.ip-flip-ghost').count(), 0, 'FLIP ghost removed after close settles')
    assert.equal(await page.locator('#island-profile-panel').isHidden(), true)
    assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-profile-toggle')), true, 'Escape returns focus to bubble')
    if (SHOTS) stripData.close.push({ label: 'close · settled', src: `data:image/jpeg;base64,${(await page.screenshot({ clip, type: 'jpeg', quality: 84 })).toString('base64')}` })

    // Verify click outside closes
    await toggle.click()
    await page.locator('#island-profile-panel').waitFor({ state: 'visible' })
    await page.mouse.click(40, 400)
    await page.waitForTimeout(420)
    assert.equal(await page.locator('#island-profile-panel').isHidden(), true, 'click outside closes overview')

    // Verify shortcut: change picture opens Account overlay and focuses #profile-upload-btn
    await toggle.click()
    await page.locator('[data-profile-shortcut="change-picture"]').click()
    await page.locator('dialog[data-account-settings-overlay][open]').waitFor()
    assert.equal(await page.locator('#as-tab-account').getAttribute('aria-selected'), 'true')
    await page.waitForFunction(() => document.activeElement?.id === 'profile-upload-btn', { timeout: 5000 })
    await page.keyboard.press('Escape')
    await page.locator('dialog[data-account-settings-overlay]').waitFor({ state: 'detached' })
    console.log('PASS: change picture focuses #profile-upload-btn')

    // Verify shortcut: leaderboards opens dialog
    await toggle.click()
    await page.locator('[data-profile-shortcut="leaderboards"]').click()
    await page.locator('dialog[open]').waitFor({ timeout: 5000 })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(160)
    console.log('PASS: leaderboards shortcut opens dialog')

    // Verify shortcut: tackle shack flies to fishing and opens tackle shack
    await toggle.click()
    await page.locator('[data-profile-shortcut="tackle-shack"]').click()
    await page.waitForFunction(() => location.hash.startsWith('#/fishing'), { timeout: 10000 })
    await page.locator('.tackle-sheet[role="dialog"]').waitFor({ timeout: 15000 })
    console.log('PASS: tackle shack shortcut opens fishing shack')

    await ctx.close()
  }

  // 3. Reduced motion: fades cleanly with ZERO FLIP ghost
  {
    const { ctx, page } = await newPage({ width: 1440, height: 900 }, { reducedMotion: 'reduce' })
    await page.goto(`${ORIGIN}/?skip&q=low&time=day`)
    await page.waitForSelector('#island-account [data-profile-toggle]', { timeout: 20000 })
    await login(page, 'stella')
    await waitProfileReady(page, 'Stella Starlight')
    await page.locator('#island-account [data-profile-toggle]').click()
    await page.locator('#island-profile-panel').waitFor({ state: 'visible' })
    assert.equal(await page.locator('.ip-flip-ghost').count(), 0, 'no FLIP ghost under reduced motion')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(260)
    assert.equal(await page.locator('#island-profile-panel').isHidden(), true)
    await ctx.close()
    console.log('PASS: reduced motion fades without FLIP ghost')
  }

  // 4. Signed-in phone (390×844 & 320×720 overflow check) day & night + Signed-out desktop & phone day/night
  for (const vpName of ['desktop', 'phone']) {
    const isPhone = vpName === 'phone'
    const vp = isPhone ? { width: 390, height: 844 } : { width: 1440, height: 900 }
    for (const time of ['day', 'night']) {
      // Signed out island
      {
        const { ctx, page } = await newPage(vp, isPhone ? { isMobile: true, hasTouch: true } : {})
        await page.goto(`${ORIGIN}/?skip&q=low&time=${time}`)
        await page.waitForSelector('#island-account [data-profile-toggle]', { timeout: 20000 })
        await page.locator('#island-account [data-profile-toggle]').click()
        await page.locator('#island-profile-panel').waitFor({ state: 'visible' })
        const guestText = (await page.locator('#island-profile-panel').textContent() ?? '').toLowerCase()
        assert.ok(guestText.includes('keep your progress') && guestText.includes('leaderboards') && guestText.includes('fireside chat'))
        await saveShot(page, `island-guest-${vpName}-${time}`)
        await ctx.close()
      }
      // Signed in island phone
      if (isPhone) {
        const { ctx, page } = await newPage(vp, { isMobile: true, hasTouch: true })
        await page.goto(`${ORIGIN}/?skip&q=low&time=${time}`)
        await page.waitForSelector('#island-account [data-profile-toggle]', { timeout: 20000 })
        await login(page, 'stella')
        await waitProfileReady(page, 'Stella Starlight')
        await page.waitForFunction(() => {
          const img = document.querySelector('.island-profile-bubble img')
          return img && img.complete && img.naturalWidth === 512
        }, { timeout: 15000 })
        await page.locator('#island-account [data-profile-toggle]').click()
        await page.locator('#island-profile-panel').waitFor({ state: 'visible' })
        const box = await page.locator('#island-profile-panel').boundingBox()
        assert.ok(box && box.x >= 0 && box.x + box.width <= 390, `phone panel fits 390px: ${JSON.stringify(box)}`)
        assert.equal(await page.locator('#island-profile-panel').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true, 'no horizontal overflow on 390px phone')
        await saveShot(page, `island-signedin-phone-${time}`)
        if (time === 'day') {
          await page.setViewportSize({ width: 320, height: 720 })
          await page.waitForTimeout(100)
          const narrow = await page.locator('#island-profile-panel').boundingBox()
          assert.ok(narrow && narrow.x >= 0 && narrow.x + narrow.width <= 320, `phone panel fits 320px: ${JSON.stringify(narrow)}`)
          assert.equal(await page.locator('#island-profile-panel').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true, 'no horizontal overflow on 320px phone')
        }
        await ctx.close()
      }
    }
  }

  // 5. Cottage signed-in & signed-out (desktop & phone, day & night) + 320px fit
  for (const vpName of ['desktop', 'phone']) {
    const isPhone = vpName === 'phone'
    const vp = isPhone ? { width: 390, height: 844 } : { width: 1440, height: 900 }
    for (const time of ['day', 'night']) {
      // Cottage signed in
      {
        const { ctx, page } = await newPage(vp, isPhone ? { isMobile: true, hasTouch: true } : {})
        await page.goto(`${ORIGIN}/cottage/?q=low&time=${time}`)
        await page.locator('body.ready').waitFor({ timeout: 60000 })
        await page.waitForSelector('#cottage-account-root [data-profile-toggle]', { timeout: 20000 })
        await login(page, 'stella')
        await waitProfileReady(page, 'Stella Starlight')
        await page.waitForFunction(() => {
          const img = document.querySelector('#cottage-account-root .island-profile-bubble img')
          return img && img.complete && img.naturalWidth === 512
        }, { timeout: 15000 })
        await page.locator('#cottage-account-root [data-profile-toggle]').click()
        await page.locator('#island-profile-panel').waitFor({ state: 'visible' })
        const box = await page.locator('#island-profile-panel').boundingBox()
        assert.ok(box && box.x >= 0 && box.x + box.width <= vp.width, `cottage panel fits ${vp.width}px: ${JSON.stringify(box)}`)
        await saveShot(page, `cottage-signedin-${vpName}-${time}`)
        if (vpName === 'desktop' && time === 'day') {
          await page.locator('[data-profile-shortcut="change-picture"]').click()
          await page.locator('dialog[data-account-settings-overlay][open]').waitFor()
          await page.waitForFunction(() => document.activeElement?.id === 'profile-upload-btn', { timeout: 5000 })
          await page.keyboard.press('Escape')
          await page.locator('dialog[data-account-settings-overlay]').waitFor({ state: 'detached' })
          // Test sign out!
          await page.locator('#cottage-account-root [data-profile-toggle]').click()
          await page.locator('[data-profile-auth]').click()
          await page.waitForFunction(() => document.querySelector('[data-profile-toggle]')?.getAttribute('aria-label') === 'Sign in with Google', { timeout: 10000 })
          console.log('PASS: cottage change picture + sign out')
        }
        await ctx.close()
      }
      // Cottage signed out
      {
        const { ctx, page } = await newPage(vp, isPhone ? { isMobile: true, hasTouch: true } : {})
        await page.goto(`${ORIGIN}/cottage/?q=low&time=${time}`)
        await page.locator('body.ready').waitFor({ timeout: 60000 })
        await page.waitForSelector('#cottage-account-root [data-profile-toggle]', { timeout: 20000 })
        await page.locator('#cottage-account-root [data-profile-toggle]').click()
        await page.locator('#island-profile-panel').waitFor({ state: 'visible' })
        await saveShot(page, `cottage-guest-${vpName}-${time}`)
        await ctx.close()
      }
    }
  }

  // 6. Stitch FLIP open & close frame strip right in Chromium!
  if (SHOTS) {
    const { ctx, page } = await newPage({ width: 1200, height: 800 })
    const allOpen = [...stripData.open]
    const allClose = [...stripData.close]
    await makeSheet(page, [...allOpen, ...allClose], join(SHOTS, 'flip-strip.jpg'), 5, 320)
    await ctx.close()
    console.log('PASS: wrote flip-strip.jpg')
  }

  assert.deepEqual(errors, [], `unexpected console/page errors: ${errors.join('\n')}`)
  console.log('ALL PASS: task 111 account overview')
} finally {
  await browser.close()
  await server.close()
  await deleteAdminApp(admin)
}
