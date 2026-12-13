// Run with `npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-rotary-lock --only auth,firestore "node scripts/test-rotary-lock.mjs"`. The browser clock advances the actual blitz timer.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'

const shots = process.env.SHOTS ?? 'qa/79'
const projectId = 'demo-rotary-lock'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'run only through the isolated auth emulator')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`, VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:rotary-test', VITE_USE_FIREBASE_EMULATOR: '1',
})
const admin = adminApp({ projectId }, 'rotary-lock-test')
await adminAuth(admin).createUser({ uid: 'visitor', displayName: 'Visitor Vee' })
await adminAuth(admin).createUser({ uid: 'boss', displayName: 'Boss' })
await adminAuth(admin).setCustomUserClaims('boss', { admin: true })
mkdirSync(shots, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
let browser
const wrap = (value) => ((value % 360) + 360) % 360
const boardState = (page) => page.locator('.arcade-board').evaluate((board) => ({
  level: Number(board.dataset.level), angle: Number(board.dataset.angle), speed: Number(board.dataset.speed),
  direction: board.dataset.direction, active: board.dataset.active === 'true',
  pins: [...board.querySelectorAll('.rl-pin')].map((pin) => ({ angle: Number(pin.dataset.angle), seated: pin.dataset.seated === 'true' })),
}))
const seatedCount = (state) => state.pins.filter((pin) => pin.seated).length

async function advanceTo(page, angle) {
  const state = await boardState(page)
  const travel = wrap((angle - state.angle) * (state.direction === 'cw' ? 1 : -1))
  await page.clock.runFor(Math.ceil(travel * 1000 / state.speed) + 16)
}

async function nextPin(page, target) {
  const state = await boardState(page)
  const direction = state.direction === 'cw' ? 1 : -1
  const targets = state.pins.filter(pin => !pin.seated)
  targets.sort((a, b) => wrap((a.angle - state.angle) * direction) - wrap((b.angle - state.angle) * direction))
  const angle = target ?? targets[0].angle
  await advanceTo(page, angle)
  assert.equal(await page.locator('.rl-pin.in-window:not(.seated)').count(), 1,
    `the hand reaches an eligible pin at ${angle}°: ${JSON.stringify(await boardState(page))}`)
}

async function login(page, uid) {
  const token = await adminAuth(admin).createCustomToken(uid)
  await page.evaluate(async (customToken) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    await signInWithCustomToken(getFirebaseAuth(), customToken)
  }, token)
}

async function waitForAuth(page, expectedUid) {
  await page.evaluate(async (expectedUid) => new Promise((resolve) => {
    let unsubscribe
    const finish = () => { unsubscribe?.(); resolve() }
    import('/src/shared/auth.ts').then(({ subscribeAuth }) => {
      unsubscribe = subscribeAuth((state) => {
        if (!state.loading && (state.user?.uid ?? null) === expectedUid) queueMicrotask(finish)
      })
    })
  }), expectedUid)
}

// Plan the shortest path around the visible pins. Taking the nearest option can leave a long sweep after a reversal.
function pinOrder(state) {
  const angles = state.pins.filter(pin => !pin.seated).map(pin => pin.angle)
  let best = { distance: Infinity, path: [] }
  function search(angle, direction, remaining, travel, path) {
    if (travel >= best.distance) return
    if (!remaining.length) { best = { distance: travel, path }; return }
    for (const target of remaining) {
      search(target, state.level >= 3 ? -direction : direction, remaining.filter(value => value !== target),
        travel + wrap((target - angle) * direction), [...path, target])
    }
  }
  search(state.angle, state.direction === 'cw' ? 1 : -1, angles, 0, [])
  return best.path
}

async function finishAtDeadline(page, startedAt) {
  const elapsed = await page.evaluate((start) => performance.now() - start, startedAt)
  assert.ok(elapsed < 44_950, `the checks finished before the 45-second clock (${elapsed} ms)`)
  await page.clock.runFor(Math.floor(44_960 - elapsed))
  assert.equal(await page.locator('.arcade').getAttribute('data-phase'), 'playing')
  await page.clock.runFor(80)
  assert.equal(await page.locator('.arcade').getAttribute('data-phase'), 'over')
  assert.equal(await page.locator('.arcade-time').innerText(), '0.0')
  assert.equal(await page.locator('.rl-dial').isDisabled(), true)
}

try {
  await server.listen()
  const address = server.httpServer.address()
  assert(address && typeof address === 'object', 'Vite did not bind a local port')
  const origin = `http://127.0.0.1:${address.port}`
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  const errors = []
  for (const mobile of [false, true]) {
    const name = mobile ? 'phone' : 'desktop'
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1240, height: 840 },
      hasTouch: mobile, isMobile: mobile, reducedMotion: mobile ? 'reduce' : 'no-preference',
    })
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', entry => {
      if (entry.type() === 'error' && entry.location().url.startsWith(origin + '/src/')) errors.push(entry.text())
    })
    await page.route('**/*', route => {
      const url = route.request().url()
      return url.startsWith(`${origin}/`) || url.startsWith('http://127.0.0.1:9099/') || url.startsWith('http://127.0.0.1:8080/')
        ? route.continue() : route.fulfill({ status: 204 })
    })
    try {
      await page.goto(`${origin}/?skip&q=low&time=${mobile ? 'day' : 'night'}#/creative/games`)
      // the whole arcade is the admin's for now: anyone else gets the cabinet's "coming soon", and no deck
      const soon = page.locator('#panel.open .soon-note')
      await soon.waitFor({ timeout: 90_000 })
      assert.match(await soon.innerText(), /Coming soon/)
      assert.equal(await page.evaluate(() => !!document.querySelector('.arcade')), false, 'signed-out visitors get no deck')
      const reenter = async () => {
        await page.evaluate(() => { location.hash = '#/creative' })
        await page.locator('[data-sticker="games"]').waitFor()
        await page.evaluate(() => { location.hash = '#/creative/games' })
      }
      if (!mobile) {
        await page.waitForFunction(() => {
          const slot = window.exp?.island?.slots.get('arcade')
          const screen = slot?.children.find(node => node.userData.hotspot === 'games')
          const image = screen?.material?.uniforms?.uB?.value?.image
          window.testAttractFrames ??= new Set()
          if (image instanceof HTMLCanvasElement) window.testAttractFrames.add(image)
          return window.testAttractFrames.size === 3
        }, undefined, { timeout: 18_000 })
      }
      await login(page, 'visitor')
      await waitForAuth(page, 'visitor')
      await reenter()
      await soon.waitFor()
      assert.equal(await page.evaluate(() => !!document.querySelector('.arcade')), false, 'signed-in non-admins get no deck either')
      await page.evaluate(async () => (await import('/src/shared/auth.ts')).signOutAccount())
      await login(page, 'boss')
      await waitForAuth(page, 'boss')
      await reenter()
      const deck = page.getByRole('dialog', { name: 'The Arcade' })
      const play = deck.getByRole('button', { name: 'Play Rotary Lock' })
      await play.waitFor({ timeout: 30_000 })
      // Rotary Lock is still marked a work in progress, for the admin
      await deck.getByText('WIP', { exact: true }).waitFor()
      assert.equal(await deck.getByRole('button', { name: 'Play Hex Matrix' }).count(), 1)
      await page.screenshot({ path: `${shots}/${name}-deck.jpg` })
      await page.waitForFunction(() => {
        const button = document.querySelector('[data-play="lock"]')
        return button && !button.disabled
      })
      assert.equal(await play.isDisabled(), false, 'the admin can start Rotary Lock')
      assert.equal(await deck.getByText('Admin only', { exact: true }).isVisible(), false, 'the admin does not see the disabled explanation')
      await play.click()
      assert.equal(await deck.getByRole('button', { name: /^Rotary Lock\. Press Space/ }).isDisabled(), true)
      await page.evaluate(() => {
        localStorage.setItem('island.arcade.best', JSON.stringify({ hex: 11 }))
        window.testArcadeSounds = []
        const playSound = window.audio.arcade.bind(window.audio)
        window.audio.arcade = (kind) => { window.testArcadeSounds.push(kind); playSound(kind) }
      })
      const clockStart = Date.now()
      await page.clock.install({ time: clockStart })
      await page.clock.pauseAt(clockStart + 500)
      await deck.getByRole('button', { name: /Start · 45 s/ }).click({ force: true })
      const startedAt = await page.evaluate(() => performance.now())
      const dial = deck.getByRole('button', { name: /^Rotary Lock\. Press Space/ })
      const press = () => mobile ? dial.tap({ force: true }) : dial.click({ force: true })
      await page.clock.runFor(32)
      assert.equal(await dial.evaluate(button => button === document.activeElement), true)
      assert.equal(await page.locator('.arcade-time').innerText(), '45.0')

      // A gap cannot set a pin. Space and touch use the same scoring as a pointer click.
      await press()
      assert.equal(seatedCount(await boardState(page)), 0)
      await nextPin(page)
      if (mobile) await press()
      else await page.keyboard.press('Space')
      assert.equal(seatedCount(await boardState(page)), 1)
      await press()
      assert.equal(seatedCount(await boardState(page)), 0, 'an already-seated slot ejects a pin')
      await press()
      assert.equal(seatedCount(await boardState(page)), 1)
      const beforeGap = await boardState(page)
      const anchor = beforeGap.pins.find(pin => pin.seated).angle
      await advanceTo(page, wrap(anchor + 60))
      await press()
      assert.equal(seatedCount(await boardState(page)), 0, 'a gap ejects a pin')

      const counts = []
      const rounds = mobile ? 1 : 7
      for (let round = 0; round < rounds; round++) {
        const before = await boardState(page)
        counts.push(before.pins.length)
        assert.equal(before.level, round)
        if (round === 3) {
          assert.ok(before.speed > 65)
          await nextPin(page)
          await press()
          const pinned = await boardState(page)
          assert.equal(pinned.direction, 'ccw')
          assert.ok(pinned.speed > before.speed, 'seating a pin accelerates an advanced lock')
          assert.match(await page.locator('.rl-direction').innerText(), /COUNTERCLOCKWISE/)
          await page.clock.runFor(16)
          assert.match(await page.locator('.arcade-sr').innerText(), /Pin 1 of 5 seated. Counterclockwise/)
          await page.screenshot({ path: `${shots}/${name}-lock.jpg` })
          await press()
          const ejected = await boardState(page)
          assert.equal(ejected.direction, 'cw')
          assert.equal(ejected.speed, before.speed)
        }
        for (const angle of pinOrder(await boardState(page))) { await nextPin(page, angle); await press() }
        assert.equal(await page.locator('.arcade-score').innerText(), String(round + 1))
        await page.clock.runFor(450)
      }
      assert.deepEqual(counts, mobile ? [3] : [3, 3, 4, 5, 6, 7, 8])
      if (mobile) await page.screenshot({ path: `${shots}/${name}-lock.jpg` })
      await finishAtDeadline(page, startedAt)
      assert.equal(await page.locator('.arcade-score').innerText(), String(rounds))
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('island.arcade.best'))), { hex: 11, lock: rounds })
      const sounds = await page.evaluate(() => window.testArcadeSounds)
      for (const sound of ['start', 'pin', 'miss', 'eject', 'lockClear', 'best']) assert.ok(sounds.includes(sound), `played ${sound}`)
      await page.screenshot({ path: `${shots}/${name}-result.jpg` })
      await deck.getByRole('button', { name: 'All games', exact: true }).click({ force: true })
      assert.match(await page.locator('[data-best="lock"]').innerText(), new RegExp(`your best: ${rounds}`))
      assert.equal(await play.evaluate(button => button === document.activeElement), true)
      await page.getByRole('button', { name: 'Play Rotary Lock' }).click()
      await page.getByRole('button', { name: /Start · 45 s/ }).click({ force: true })
      assert.equal(await page.locator('.rl-dial').count(), 1)
      // signing out mid-game closes the whole deck, back up to the grove
      await page.evaluate(async () => (await import('/src/shared/auth.ts')).signOutAccount())
      await page.locator('.rl-dial').waitFor({ state: 'detached' })
      await page.clock.runFor(200)
      assert.equal(await deck.isVisible(), false, 'sign-out closes the deck')
      assert.equal(await page.evaluate(() => location.hash), '#/creative')
      console.log(`${name}: input, ejection, timer, sound cues and stored best passed (${rounds} ${rounds === 1 ? 'clear' : 'clears'})`)
    } finally {
      await page.close()
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
