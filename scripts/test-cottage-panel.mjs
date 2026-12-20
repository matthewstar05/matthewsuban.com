// Task 113: Cottage right panel (To-do, Focus/Pomodoro, Ambience), gramophone cleanup, no overlap & mobile swipe-down.
// Run: npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-cottage-panel --only auth,firestore "node scripts/test-cottage-panel.mjs"
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { getFirestore as adminDb } from 'firebase-admin/firestore'

const projectId = 'demo-cottage-panel'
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

const admin = adminApp({ projectId }, 'cottage-panel-test')
const db = adminDb(admin)
await adminAuth(admin).createUser({ uid: 'alice', displayName: 'Alice' })
await adminAuth(admin).createUser({ uid: 'bob', displayName: 'Bob' })
// Seed a few fireside chat messages so mobile swipe-down from scrolled content can actually scroll.
const seedBase = Date.now() - 3600_000
for (let i = 0; i < 24; i++) {
  await db.doc(`sites/main/chatMessages/seed_${String(i).padStart(2, '0')}`).set({
    authorId: i % 2 ? 'alice' : 'bob',
    authorName: i % 2 ? 'Alice' : 'Bob',
    authorAvatarURL: null,
    text: `Cozy message number ${i + 1} by the hearth fire.`,
    createdAt: new Date(seedBase + i * 60_000),
  })
}
// Seed Alice's existing account to-do list.
await db.doc('sites/main/users/alice/settings/todo').set({
  version: 1,
  items: [
    { id: 'acct_1', text: 'water the herbs', done: false, order: 0, createdAt: 1000, updatedAt: 1000 },
    { id: 'acct_2', text: 'brew chamomile', done: true, order: 1, createdAt: 2000, updatedAt: 2000 },
  ],
  clientUpdatedAt: 2000,
})

const todoDoc = async (uid) => (await db.doc(`sites/main/users/${uid}/settings/todo`).get()).data()

const PORT = 4871
const ORIGIN = `http://127.0.0.1:${PORT}`
const server = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const SHOTS = process.env.SHOTS ?? 'qa/113'
mkdirSync(SHOTS, { recursive: true })
const errors = []
let allowDenied = false
let allowOffline = false

async function pageFor(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', ...options })
  const page = await context.newPage()
  // Keep YouTube offline/fast so tests never depend on external network.
  await page.route('https://www.youtube.com/**', (route) => route.abort())
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.abort())
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  const ours = (url) => !url || url.startsWith(ORIGIN) || url.startsWith('http://127.0.0.1:8080/') || url.startsWith('http://127.0.0.1:9099/')
  page.on('response', (r) => {
    if (r.status() >= 400 && ours(r.url())) {
      if (allowDenied && /firestore|8080/.test(r.url())) return
      errors.push(`http ${r.status()}: ${r.url()}`)
    }
  })
  page.on('console', (m) => {
    if (m.type() !== 'error' || !ours(m.location()?.url)) return
    const text = m.text()
    if (/picture-in-picture|GPU stall|WebGL|GL_|swiftshader|AudioContext was not allowed|Failed to load resource.*ERR_FAILED/i.test(text)) return
    if (allowDenied && /permission|insufficient|403/i.test(text)) return
    if (allowOffline && /ERR_INTERNET_DISCONNECTED/i.test(text)) return
    errors.push(`console: ${text}`)
  })
  return page
}

async function login(page, uid) {
  const t = await adminAuth(admin).createCustomToken(uid)
  await page.evaluate(async (tok) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    await signInWithCustomToken(getFirebaseAuth(), tok)
  }, t)
}

async function waitCottageReady(page, waitPanels = true) {
  await page.waitForFunction((needPanels) => {
    if (!window.cottage?.room || !document.body.classList.contains('ready')) return false
    if (!needPanels) return true
    return Boolean(window.cottage.rightPanel && window.cottage.fireside)
  }, waitPanels, { timeout: 45000 })
}

async function pointerSwipe(page, startX, startY, endX, endY, steps = 10, stepDelayMs = 14) {
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) {
    const k = i / steps
    await page.mouse.move(startX + (endX - startX) * k, startY + (endY - startY) * k)
    if (stepDelayMs > 0) await page.waitForTimeout(stepDelayMs)
  }
  await page.mouse.up()
}

async function setPhase(page, phase) {
  await page.evaluate((p) => {
    const dn = window.cottage.dayNight
    dn.setPhase(p)
    // Snap sky/lightmap blend immediately for crisp screenshot captures.
    dn.value = p === 'night' ? 1 : p === 'day' ? 0 : dn.target
    if (typeof dn.apply === 'function') dn.apply()
  }, phase)
  await page.waitForTimeout(1600)
}

async function openDesktopPanel(page) {
  const collapsed = await page.evaluate(() => window.cottage.rightPanel.isCollapsed())
  if (collapsed) await page.locator('.rp-reopen').click()
  await page.waitForFunction(() => !window.cottage.rightPanel.isCollapsed())
}

async function openDesktopChat(page) {
  const collapsed = await page.evaluate(() => window.cottage.fireside.isCollapsed())
  if (collapsed) await page.locator('.fs-reopen').click()
  await page.waitForFunction(() => !window.cottage.fireside.isCollapsed())
}

try {
  // ------------------------------------------------------------------ 1) Guest to-do CRUD, reorder, limits & persistence
  {
    const page = await pageFor()
    await page.goto(`${ORIGIN}/cottage/?time=day`)
    await waitCottageReady(page)
    await openDesktopPanel(page)
    await page.locator('.rp-todo-guest').waitFor({ state: 'visible', timeout: 5000 })
    assert.match(await page.locator('.rp-todo-guest').innerText(), /sign in to keep your list on every device/i)

    // Add 3 tasks (including one with >200 chars clamped)
    const input = page.locator('#rp-todo-input')
    await input.fill('stretch by the fire')
    await page.locator('.rp-todo-add').click()
    await input.fill('a'.repeat(230))
    assert.equal((await input.inputValue()).length, 200, 'input clamps to 200 chars')
    await input.fill('finish sketching the pier')
    await page.keyboard.press('Enter')
    await input.fill('read chapter four')
    await page.locator('.rp-todo-add').click()

    const texts = async () => page.locator('.rp-todo-text').allInnerTexts()
    assert.deepEqual(await texts(), ['stretch by the fire', 'finish sketching the pier', 'read chapter four'])
    assert.equal(await page.locator('.rp-todo-empty').isVisible(), false, 'the empty note goes away once the list has tasks')

    // Edit second task (cancel with Escape first without closing panel)
    await page.locator('.rp-todo-item').nth(1).locator('.rp-todo-text').click()
    const editInp = page.locator('.rp-todo-edit-input')
    await editInp.fill('temporary typo')
    await editInp.press('Escape')
    assert.equal(await page.evaluate(() => window.cottage.rightPanel.isCollapsed()), false, 'Escape in edit keeps panel open')
    assert.deepEqual(await texts(), ['stretch by the fire', 'finish sketching the pier', 'read chapter four'])

    await page.locator('.rp-todo-item').nth(1).locator('.rp-todo-text').click()
    await page.locator('.rp-todo-edit-input').fill('sketch the lighthouse')
    await page.locator('.rp-todo-edit-input').press('Enter')
    assert.equal((await texts())[1], 'sketch the lighthouse')

    // Tick first task off
    await page.locator('.rp-todo-item').nth(0).locator('.rp-check-input').check({ force: true })
    assert.ok(await page.locator('.rp-todo-item').nth(0).evaluate((el) => el.classList.contains('is-done')))
    assert.equal(await page.locator('.rp-clear-done').isDisabled(), false)

    // Keyboard reorder on drag handle (move item 2 up to index 1)
    const grip2 = page.locator('.rp-todo-item').nth(2).locator('[data-drag-handle]')
    await grip2.focus()
    await page.keyboard.press('ArrowUp')
    assert.deepEqual(await texts(), ['stretch by the fire', 'read chapter four', 'sketch the lighthouse'])

    // Pointer drag reorder (drag item 2 up above item 0)
    const dragSrc = await page.locator('.rp-todo-item').nth(2).locator('[data-drag-handle]').boundingBox()
    const dragDst = await page.locator('.rp-todo-item').nth(0).locator('[data-drag-handle]').boundingBox()
    await pointerSwipe(page, dragSrc.x + dragSrc.width / 2, dragSrc.y + dragSrc.height / 2, dragDst.x + dragDst.width / 2, dragDst.y - 4, 8, 10)
    assert.equal((await texts())[0], 'sketch the lighthouse', 'pointer drag moved item to top')

    // Delete last item ('read chapter four')
    await page.locator('.rp-todo-item').nth(2).hover()
    await page.locator('.rp-todo-item').nth(2).locator('[data-del]').click()
    assert.deepEqual(await texts(), ['sketch the lighthouse', 'stretch by the fire'])

    // Reload persistence (guest)
    await page.reload()
    await waitCottageReady(page)
    assert.equal(await page.evaluate(() => window.cottage.rightPanel.isCollapsed()), false, 'open panel state remembered')
    assert.deepEqual(await texts(), ['sketch the lighthouse', 'stretch by the fire'], 'guest todos persisted across reload')
    assert.ok(await page.locator('.rp-todo-item').nth(1).evaluate((el) => el.classList.contains('is-done')), 'done state persisted')

    // Clear done
    await page.locator('.rp-clear-done').click()
    assert.deepEqual(await texts(), ['sketch the lighthouse'])

    // 100-item cap check
    await page.evaluate(() => {
      const seed = Array.from({ length: 100 }, (_, i) => ({
        id: `cap_${i}`, text: `item ${i + 1}`, done: false, order: i, createdAt: i, updatedAt: i,
      }))
      localStorage.setItem('cottage-todo-v1', JSON.stringify(seed))
    })
    await page.reload()
    await waitCottageReady(page)
    assert.equal(await page.locator('#rp-todo-input').isDisabled(), true, '100-item cap disables adding')
    assert.match(await page.locator('.rp-todo-note').innerText(), /full \(100 items\)/i)
    await page.context().close()
    console.log('✓ guest to-do CRUD, drag/keyboard reorder, limits & persistence')
  }

  // ------------------------------------------------------------------ 2) Merge at sign-in, account sync, offline & rules
  {
    const page = await pageFor()
    await page.addInitScript(() => {
      if (!localStorage.getItem('__seeded_guest')) {
        localStorage.setItem('__seeded_guest', '1')
        localStorage.setItem('cottage-right-panel-collapsed', 'false')
        localStorage.setItem('cottage-chat-collapsed', 'false')
        localStorage.setItem('cottage-todo-v1', JSON.stringify([
          { id: 'g_dup', text: 'Water the Herbs', done: false, order: 0, createdAt: 100, updatedAt: 100 },
          { id: 'g_new', text: 'pack camera film', done: false, order: 1, createdAt: 200, updatedAt: 200 },
        ]))
      }
    })
    await page.goto(`${ORIGIN}/cottage/?time=day`)
    await waitCottageReady(page)
    await login(page, 'alice')
    await page.waitForFunction(() => localStorage.getItem('cottage-todo-v1') === null, undefined, { timeout: 10000 })
    const texts = await page.locator('.rp-todo-text').allInnerTexts()
    assert.deepEqual(texts, ['water the herbs', 'brew chamomile', 'pack camera film'], 'merged without duplicating existing text')
    assert.equal(await page.locator('.rp-todo-guest').isVisible(), false, 'signed in: no "sign in with google" box')
    assert.equal(await page.locator('.rp-todo-empty').isVisible(), false, 'a list with tasks shows no empty note')
    const remote = await todoDoc('alice')
    assert.equal(remote.items.length, 3, 'Firestore settings/todo has merged list')
    assert.deepEqual(remote.items.map((x) => x.text), ['water the herbs', 'brew chamomile', 'pack camera film'])

    // Offline edit + reconnect sync
    allowOffline = true
    await page.context().setOffline(true)
    await page.locator('#rp-todo-input').fill('offline note')
    await page.locator('.rp-todo-add').click()
    await page.waitForFunction(() => /waiting to sync/i.test(document.querySelector('.rp-todo-status')?.textContent ?? ''), undefined, { timeout: 8000 })
    assert.equal((await todoDoc('alice')).items.length, 3, 'still unsynced while offline')
    await page.context().setOffline(false)
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await page.waitForFunction(async () => true)
    let synced = false
    for (let i = 0; i < 40; i++) {
      const d = await todoDoc('alice')
      if (d?.items?.some((x) => x.text === 'offline note')) { synced = true; break }
      await page.waitForTimeout(150)
    }
    await page.waitForTimeout(300)
    allowOffline = false
    assert.ok(synced, 'offline todo synced cleanly on reconnect')

    // Non-owner refusal: Bob cannot read or write Alice's settings/todo
    allowDenied = true
    const bobPage = await pageFor()
    await bobPage.goto(`${ORIGIN}/cottage/?time=day`)
    await waitCottageReady(bobPage)
    await login(bobPage, 'bob')
    const denied = await bobPage.evaluate(async () => {
      const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
      const tok = await getFirebaseAuth().currentUser.getIdToken()
      const url = 'http://127.0.0.1:8080/v1/projects/demo-cottage-panel/databases/(default)/documents/sites/main/users/alice/settings/todo'
      const r1 = await fetch(url, { headers: { Authorization: `Bearer ${tok}` } })
      const r2 = await fetch(url, { method: 'PATCH', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: '{}' })
      return [r1.status, r2.status]
    })
    allowDenied = false
    assert.deepEqual(denied, [403, 403], 'Firestore rules block other accounts from reading/writing settings/todo')
    await bobPage.context().close()
    await page.context().close()
    console.log('✓ guest-to-account merge, Firestore sync, offline queue & rule protection')
  }

  // ------------------------------------------------------------------ 3) Pomodoro timer with fake clock + radio pause
  {
    const page = await pageFor()
    await page.clock.install({ time: new Date('2026-12-19T12:00:00Z') })
    await page.addInitScript(() => {
      localStorage.setItem('cottage-right-panel-collapsed', 'false')
      localStorage.setItem('cottage-right-panel-tab', 'focus')
    })
    await page.goto(`${ORIGIN}/cottage/?time=day`)
    // Run clock smoothly during WebGL boot so animation frames settle.
    await page.clock.runFor(600)
    for (let i = 0; i < 60; i++) {
      const ready = await page.evaluate(() => Boolean(window.cottage?.rightPanel))
      if (ready) break
      await page.clock.runFor(250)
    }
    assert.equal(await page.evaluate(() => Boolean(window.cottage?.rightPanel)), true, 'rightPanel mounted under fake clock')

    // Spy on radio play/pause to verify "pause the radio during breaks"
    await page.evaluate(() => {
      window.__radioEvents = []
      let fakePlaying = true
      Object.defineProperty(window.cottage.radio, 'playing', { configurable: true, get: () => fakePlaying })
      const origPause = window.cottage.radio.pause.bind(window.cottage.radio)
      const origPlay = window.cottage.radio.play.bind(window.cottage.radio)
      window.cottage.radio.pause = () => { fakePlaying = false; window.__radioEvents.push('pause'); origPause() }
      window.cottage.radio.play = () => { fakePlaying = true; window.__radioEvents.push('play'); origPlay() }
    })
    await page.locator('[data-pomo-radio]').check({ force: true })
    assert.equal(await page.locator('.rp-timer-readout').innerText(), '25:00')
    const baseTitle = await page.title()

    await page.locator('[data-pomo="toggle"]').click()
    await page.clock.runFor(5_250)
    assert.match(await page.locator('.rp-timer-readout').innerText(), /^24:5[45]$/)
    assert.match(await page.title(), /^24:5[45] · focus/, 'tab title shows countdown while running')

    // Simulate background tab jumping straight past the 25-minute mark
    await page.clock.fastForward(25 * 60_000 + 250)
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await page.clock.runFor(300)
    assert.equal(await page.locator('.rp-timer-phase').innerText(), 'short break', 'completed focus moves to short break')
    assert.equal(await page.locator('.rp-timer-readout').innerText(), '05:00')
    assert.match(await page.locator('.rp-today-text').innerText(), /1 session today/)
    assert.equal(await page.title(), baseTitle, 'tab title restored when break awaits start')
    assert.ok((await page.evaluate(() => window.__radioEvents)).includes('pause'), 'radio paused on entering break')

    // Skip back to focus -> resumes radio
    await page.locator('[data-pomo="skip"]').click()
    assert.equal(await page.locator('.rp-timer-phase').innerText(), 'focus')
    assert.match(await page.locator('.rp-rounds-text').innerText(), /round 2 of 4/)
    assert.equal((await page.evaluate(() => window.__radioEvents)).at(-1), 'play', 'radio resumed on returning to focus')

    // Fast-forward rounds 2, 3, 4 -> verify long break after round 4
    for (const r of [2, 3, 4]) {
      await page.locator('[data-pomo="toggle"]').click()
      await page.clock.fastForward(25 * 60_000 + 200)
      if (r < 4) {
        assert.equal(await page.locator('.rp-timer-phase').innerText(), 'short break')
        await page.locator('[data-pomo="skip"]').click()
      } else {
        assert.equal(await page.locator('.rp-timer-phase').innerText(), 'long break', '4th round leads to long break')
        assert.equal(await page.locator('.rp-timer-readout').innerText(), '15:00')
      }
    }
    assert.match(await page.locator('.rp-today-text').innerText(), /4 sessions today/)

    // Custom lengths persist across reload
    await page.locator('.rp-focus-lengths summary').click()
    await page.locator('[data-len="focusMin"]').fill('40')
    await page.locator('[data-len="focusMin"]').dispatchEvent('change')
    await page.locator('[data-phase-pick="focus"]').click()
    assert.equal(await page.locator('.rp-timer-readout').innerText(), '40:00')
    await page.context().close()
    console.log('✓ pomodoro fake-clock timing, tab title, rounds/long break, today count & radio pause')
  }

  // ------------------------------------------------------------------ 4) Ambience controls, gramophone cleanup & no overlap across desktop widths
  {
    const page = await pageFor({ viewport: { width: 1440, height: 900 } })
    await page.addInitScript(() => {
      localStorage.setItem('cottage-right-panel-collapsed', 'false')
      localStorage.setItem('cottage-chat-collapsed', 'false')
      localStorage.setItem('cottage-right-panel-tab', 'ambience')
      localStorage.setItem('cottage-todo-v1', JSON.stringify([
        { id: 's1', text: 'tidy the desk', done: true, order: 0, createdAt: 100, updatedAt: 100 },
        { id: 's2', text: 'brew jasmine tea', done: false, order: 1, createdAt: 200, updatedAt: 200 },
        { id: 's3', text: 'sketch for 25 minutes', done: false, order: 2, createdAt: 300, updatedAt: 300 },
      ]))
    })
    await page.goto(`${ORIGIN}/cottage/?time=day`)
    await waitCottageReady(page)

    // Ambience toggles, weather sync & channel sliders
    assert.equal(await page.locator('.rp-amb-hint').isVisible(), true, 'muted hint shows when ambience off')
    await page.locator('[data-amb-toggle]').check({ force: true })
    assert.equal(await page.evaluate(() => window.cottage.sound.getAmbience()), true)
    assert.equal(await page.locator('.rp-amb-hint').isVisible(), false)

    await page.locator('[data-chat-toggle]').check({ force: true })
    assert.equal(await page.locator('.fs-bell').getAttribute('aria-pressed'), 'true', 'chat bell synced from ambience')
    await page.locator('.fs-bell').click()
    assert.equal(await page.locator('[data-chat-toggle]').isChecked(), false, 'ambience synced from chat bell')

    await page.locator('[data-amb-weather="rain"]').click()
    assert.equal(await page.evaluate(() => window.cottage.sound.getWeather()), 'rain')
    assert.equal(await page.locator('#weather').getAttribute('data-weather'), 'rain')
    await page.locator('#weather').click() // rain -> snow
    assert.equal(await page.locator('[data-amb-weather="snow"]').getAttribute('aria-pressed'), 'true')

    await page.locator('[data-amb-level="fire"]').fill('42')
    await page.locator('[data-amb-level="fire"]').dispatchEvent('input')
    await page.locator('[data-amb-level="room"]').fill('20')
    await page.locator('[data-amb-level="room"]').dispatchEvent('input')
    const levels = await page.evaluate(() => window.cottage.sound.getChannelLevels())
    assert.ok(Math.abs(levels.fire - 0.42) < 0.01 && Math.abs(levels.room - 0.2) < 0.01, 'sound channel levels updated')

    // Screenshots across desktop widths (day & night, all three tabs, plus card open)
    await page.screenshot({ path: `${SHOTS}/desktop-1440-day-ambience.png` })

    // Hover the second to-do row briefly so we also inspect the floating action pill? Keep clean resting state for default screenshot.
    await page.locator('#rp-tab-todo').click()
    await page.waitForTimeout(200)
    await page.screenshot({ path: `${SHOTS}/desktop-1440-day-todo.png` })

    // True night screenshot via fresh night boot (guarantees night lightmap + deep indigo sky)
    const nightPage = await pageFor({ viewport: { width: 1440, height: 900 } })
    await nightPage.addInitScript(() => {
      localStorage.setItem('cottage-right-panel-collapsed', 'false')
      localStorage.setItem('cottage-chat-collapsed', 'false')
      localStorage.setItem('cottage-right-panel-tab', 'todo')
      localStorage.setItem('cottage-todo-v1', JSON.stringify([
        { id: 's1', text: 'tidy the desk', done: true, order: 0, createdAt: 100, updatedAt: 100 },
        { id: 's2', text: 'brew jasmine tea', done: false, order: 1, createdAt: 200, updatedAt: 200 },
        { id: 's3', text: 'sketch for 25 minutes', done: false, order: 2, createdAt: 300, updatedAt: 300 },
      ]))
    })
    await nightPage.goto(`${ORIGIN}/cottage/?time=night`)
    await waitCottageReady(nightPage)
    await nightPage.waitForTimeout(1400)
    await nightPage.screenshot({ path: `${SHOTS}/desktop-1440-night-todo.png` })
    await nightPage.locator('#rp-tab-focus').click()
    await nightPage.locator('[data-pomo="toggle"]').click()
    await nightPage.waitForTimeout(1200)
    await nightPage.screenshot({ path: `${SHOTS}/desktop-1440-night-focus.png` })
    await nightPage.locator('[data-pomo="toggle"]').click()
    await nightPage.context().close()

    // Check 1024, 1280, 1440, 1920: no overlap between left & right columns, and card suppresses right panel cleanly
    for (const [w, h] of [[1024, 768], [1280, 800], [1440, 900], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h })
      await page.waitForTimeout(650)
      const boxes = await page.evaluate(() => {
        const fs = document.querySelector('.fs-panel').getBoundingClientRect()
        const rp = document.querySelector('.rp-panel').getBoundingClientRect()
        const nav = document.querySelector('.room-nav').getBoundingClientRect()
        const dock = document.querySelector('.music-dock.cottage-radio-dock').getBoundingClientRect()
        return { fsRight: fs.right, rpLeft: rp.left, fsBottom: fs.bottom, rpBottom: rp.bottom, navTop: nav.top, navLeft: nav.left, dockRight: dock.right }
      })
      assert.ok(boxes.fsRight < boxes.rpLeft, `at ${w}x${h} left (${boxes.fsRight}) and right (${boxes.rpLeft}) do not overlap`)
      assert.ok(boxes.rpBottom <= boxes.navTop + 1 && boxes.fsBottom <= boxes.navTop + 1, `at ${w}x${h} panels clear room-nav (${boxes.rpBottom} vs ${boxes.navTop})`)
      assert.ok(boxes.dockRight <= boxes.navLeft + 1, `at ${w}x${h} dock (${boxes.dockRight}) clears room-nav (${boxes.navLeft})`)
      if (w === 1024) {
        await setPhase(page, 'day')
        await page.locator('#rp-tab-todo').click()
        await page.waitForTimeout(200)
        await page.screenshot({ path: `${SHOTS}/desktop-1024-day-both.png` })
      }
      if (w === 1920) {
        const w1920 = await pageFor({ viewport: { width: 1920, height: 1080 } })
        await w1920.addInitScript(() => {
          localStorage.setItem('cottage-right-panel-collapsed', 'false')
          localStorage.setItem('cottage-chat-collapsed', 'false')
          localStorage.setItem('cottage-right-panel-tab', 'todo')
          localStorage.setItem('cottage-todo-v1', JSON.stringify([
            { id: 's1', text: 'tidy the desk', done: true, order: 0, createdAt: 100, updatedAt: 100 },
            { id: 's2', text: 'brew jasmine tea', done: false, order: 1, createdAt: 200, updatedAt: 200 },
            { id: 's3', text: 'sketch for 25 minutes', done: false, order: 2, createdAt: 300, updatedAt: 300 },
          ]))
        })
        await w1920.goto(`${ORIGIN}/cottage/?time=night`)
        await waitCottageReady(w1920)
        await w1920.waitForTimeout(1200)
        await w1920.screenshot({ path: `${SHOTS}/desktop-1920-night-both.png` })
        await w1920.context().close()
      }

    // Open gramophone card: verify only record controls & right panel tucked away
      await page.evaluate(() => window.cottage.activate('records'))
      await page.waitForSelector('#card.open[data-thing="records"]', { timeout: 10000 })
      await page.waitForTimeout(650)
      assert.equal(await page.locator('#card [data-ambience], #card [data-chat-sound]').count(), 0, 'gramophone has no ambience/chat toggles')
      assert.equal(await page.locator('#card [data-act="record"]').count(), 1, 'gramophone keeps record controls')
      const cardOverlap = await page.evaluate(() => {
        const rp = document.querySelector('.rp-panel')
        const reopen = document.querySelector('.rp-reopen')
        const cs = getComputedStyle(rp)
        return {
          suppressed: document.querySelector('.rp-root').classList.contains('suppressed'),
          rpHidden: cs.visibility === 'hidden' || rp.getBoundingClientRect().left >= innerWidth,
          reopenHidden: getComputedStyle(reopen).visibility === 'hidden',
        }
      })
      assert.equal(cardOverlap.suppressed, true, `right panel suppressed at ${w}`)
      assert.equal(cardOverlap.rpHidden, true, `right panel hidden behind card at ${w}`)
      assert.equal(cardOverlap.reopenHidden, true, `reopen tab hidden while card open at ${w}`)
      if (w === 1024) await page.screenshot({ path: `${SHOTS}/desktop-1024-day-records.png` })
      await page.evaluate(() => window.cottage.release())
      await page.waitForTimeout(650)
      assert.equal(await page.evaluate(() => window.cottage.rightPanel.isCollapsed()), false, 'right panel returns after card closes')
    }

    // Reload persistence of ambience settings
    await page.reload()
    await waitCottageReady(page)
    const afterLevels = await page.evaluate(() => ({
      amb: window.cottage.sound.getAmbience(),
      w: window.cottage.sound.getWeather(),
      lv: window.cottage.sound.getChannelLevels(),
    }))
    assert.equal(afterLevels.amb, true)
    assert.equal(afterLevels.w, 'snow')
    assert.ok(Math.abs(afterLevels.lv.fire - 0.42) < 0.01 && Math.abs(afterLevels.lv.room - 0.2) < 0.01)
    await page.context().close()
    console.log('✓ ambience controls, gramophone cleanup & zero overlap across 1024–1920')
  }

  // ------------------------------------------------------------------ 5) Mobile bottom sheets & swipe-down (390x844)
  {
    const page = await pageFor({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    await page.addInitScript(() => {
      localStorage.setItem('cottage-todo-v1', JSON.stringify([
        { id: 'm1', text: 'stretch shoulders', done: true, order: 0, createdAt: 100, updatedAt: 100 },
        { id: 'm2', text: 'make herbal tea', done: false, order: 1, createdAt: 200, updatedAt: 200 },
      ]))
    })
    await page.goto(`${ORIGIN}/cottage/?time=day`)
    await waitCottageReady(page)
    await page.waitForTimeout(350)

    // Verify floating buttons don't overlap music dock or each other
    const mobileBtns = await page.evaluate(() => {
      const dock = document.querySelector('.music-dock.cottage-radio-dock').getBoundingClientRect()
      const fs = document.querySelector('.fs-mobile-open').getBoundingClientRect()
      const rp = document.querySelector('.rp-mobile-open').getBoundingClientRect()
      return { dockRight: dock.right, fsLeft: fs.left, fsTop: fs.top, rpBottom: rp.bottom }
    })
    assert.ok(mobileBtns.dockRight <= mobileBtns.fsLeft + 1, 'dock does not overlap chat button')
    assert.ok(mobileBtns.rpBottom < mobileBtns.fsTop, 'right panel button sits cleanly above chat button')
    await page.screenshot({ path: `${SHOTS}/phone-390-day-closed.png` })

    // Open right panel sheet, verify screenshot
    await page.locator('.rp-mobile-open').click()
    await page.waitForFunction(() => window.cottage.rightPanel.isSheetOpen())
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${SHOTS}/phone-390-day-todo-sheet.png` })

    // One at a time: opening fireside closes right panel
    await page.locator('.rp-sheet-close').click()
    await page.waitForFunction(() => !window.cottage.rightPanel.isSheetOpen())
    // True night phone screenshot of fireside chat sheet
    const nightPhone = await pageFor({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    await nightPhone.goto(`${ORIGIN}/cottage/?time=night`)
    await waitCottageReady(nightPhone)
    await nightPhone.locator('.fs-mobile-open').click()
    await nightPhone.waitForFunction(() => window.cottage.fireside.isSheetOpen())
    await nightPhone.waitForSelector('.fs-msg', { timeout: 10000 })
    await nightPhone.waitForTimeout(450)
    await nightPhone.screenshot({ path: `${SHOTS}/phone-390-night-chat-sheet.png` })
    await nightPhone.context().close()

    // Open fireside chat sheet on day phone for gesture tests
    await page.locator('.fs-mobile-open').click()
    await page.waitForFunction(() => window.cottage.fireside.isSheetOpen())

    // Tap outside (scrim) closes chat sheet
    await page.mouse.click(195, 80)
    await page.waitForFunction(() => !window.cottage.fireside.isSheetOpen())

    // Swipe down on header closes fireside sheet
    await page.locator('.fs-mobile-open').click()
    await page.waitForFunction(() => window.cottage.fireside.isSheetOpen())
    const fsHead = await page.locator('.fs-head').boundingBox()
    await pointerSwipe(page, fsHead.x + fsHead.width * 0.5, fsHead.y + 16, fsHead.x + fsHead.width * 0.5, fsHead.y + 190, 8, 12)
    await page.waitForFunction(() => !window.cottage.fireside.isSheetOpen(), undefined, { timeout: 3000 })

    // Scrolled content down should NOT close sheet when dragging down; scrolled to top SHOULD close
    await page.locator('.fs-mobile-open').click()
    await page.waitForFunction(() => window.cottage.fireside.isSheetOpen())
    await page.waitForSelector('.fs-msg', { timeout: 10000 })
    const fsScrollBox = await page.locator('.fs-scroll').boundingBox()
    // Ensure scrolled down at bottom (>0)
    await page.evaluate(() => { const s = document.querySelector('.fs-scroll'); s.scrollTop = s.scrollHeight })
    const scrollTopBefore = await page.evaluate(() => document.querySelector('.fs-scroll').scrollTop)
    if (scrollTopBefore > 20) {
      await pointerSwipe(page, fsScrollBox.x + 150, fsScrollBox.y + 120, fsScrollBox.x + 150, fsScrollBox.y + 280, 6, 12)
      assert.equal(await page.evaluate(() => window.cottage.fireside.isSheetOpen()), true, 'swipe down while scrolled down keeps chat open')
    }
    // Now scroll to top and swipe down -> closes!
    await page.evaluate(() => { document.querySelector('.fs-scroll').scrollTop = 0 })
    await pointerSwipe(page, fsScrollBox.x + 150, fsScrollBox.y + 40, fsScrollBox.x + 150, fsScrollBox.y + 220, 8, 12)
    await page.waitForFunction(() => !window.cottage.fireside.isSheetOpen(), undefined, { timeout: 3000 })

    // Swipe down on right panel header + momentum flick + small drag snap-back
    await page.locator('.rp-mobile-open').click()
    await page.waitForFunction(() => window.cottage.rightPanel.isSheetOpen())
    const rpHead = await page.locator('.rp-head').boundingBox()
    // Small drag (only 35 px, slow) stays open
    await pointerSwipe(page, rpHead.x + 160, rpHead.y + 10, rpHead.x + 160, rpHead.y + 45, 10, 40)
    assert.equal(await page.evaluate(() => window.cottage.rightPanel.isSheetOpen()), true, 'small slow drag snaps back open')
    // Fast short downward flick (momentum) closes!
    await pointerSwipe(page, rpHead.x + 160, rpHead.y + 10, rpHead.x + 160, rpHead.y + 68, 4, 8)
    await page.waitForFunction(() => !window.cottage.rightPanel.isSheetOpen(), undefined, { timeout: 3000 })

    // Swipe down from right panel todo content when scrolled to top closes!
    await page.locator('.rp-mobile-open').click()
    await page.waitForFunction(() => window.cottage.rightPanel.isSheetOpen())
    const rpScroll = await page.locator('.rp-todo-scroll').boundingBox()
    await pointerSwipe(page, rpScroll.x + 180, rpScroll.y + rpScroll.height - 40, rpScroll.x + 180, rpScroll.y + rpScroll.height + 140, 8, 12)
    await page.waitForFunction(() => !window.cottage.rightPanel.isSheetOpen(), undefined, { timeout: 3000 })

    // Escape closes right panel sheet
    await page.locator('.rp-mobile-open').click()
    await page.waitForFunction(() => window.cottage.rightPanel.isSheetOpen())
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !window.cottage.rightPanel.isSheetOpen(), undefined, { timeout: 3000 })

    // Programmatic mutual exclusivity check (opening fireside closes right panel)
    await page.evaluate(() => {
      window.cottage.rightPanel.openMobile()
      window.cottage.fireside.openMobile()
    })
    assert.equal(await page.evaluate(() => window.cottage.rightPanel.isSheetOpen()), false, 'right panel closes when fireside opens')
    assert.equal(await page.evaluate(() => window.cottage.fireside.isSheetOpen()), true)

    await page.context().close()
    console.log('✓ mobile bottom sheets, mutual exclusivity, scrim tap & swipe-down with momentum')
  }

  assert.deepEqual(errors, [], `unexpected browser errors:\n${errors.join('\n')}`)
  console.log('\nPASS: all task 113 checks succeeded with 0 console errors!')
} finally {
  await browser.close()
  await server.close()
}
