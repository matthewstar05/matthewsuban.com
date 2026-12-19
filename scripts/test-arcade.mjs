// Task 78: The Arcade. Coming soon for everyone but the admin; for the admin, the deck over the island, Hex Matrix
// played by mouse, keyboard and touch, the 45-second blitz and its bests; the map's new landmark, and Game dev's move
// into Projects. Against a Vite dev server and the auth emulator.
// Run: npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-arcade --only auth,firestore "node scripts/test-arcade.mjs"
//      (SHOTS=qa/78 for where the screenshots go)
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'

const projectId = 'demo-arcade'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'run only through the isolated demo emulator')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`, VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:arcade-test', VITE_FIRESTORE_NAMESPACE: 'main', VITE_USE_FIREBASE_EMULATOR: '1',
})
const admin = adminApp({ projectId }, 'arcade-test')
await adminAuth(admin).createUser({ uid: 'visitor', displayName: 'Visitor Vee' })
await adminAuth(admin).createUser({ uid: 'boss', displayName: 'Boss' })
await adminAuth(admin).setCustomUserClaims('boss', { admin: true })

const PORT = 4862
const ORIGIN = `http://127.0.0.1:${PORT}`
const SHOTS = process.env.SHOTS ?? 'qa/78'
mkdirSync(SHOTS, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const errors = []

async function pageFor(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', ...options })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  // only the site's own requests and messages count (the radio's YouTube frame has its own)
  const ours = (url) => !url || url.startsWith(ORIGIN)
  page.on('response', (r) => { if (r.status() >= 400 && ours(r.url())) errors.push(`http ${r.status()}: ${r.url()}`) })
  page.on('console', (m) => {
    if (m.type() !== 'error' || !ours(m.location()?.url) || m.text().includes('picture-in-picture')) return
    if (/GPU stall|WebGL|GL_|swiftshader/i.test(m.text())) return
    errors.push(`console: ${m.text()}`)
  })
  return page
}
const deckOpen = (page) => page.waitForFunction(() => window.__arcade?.isOpen === true, null, { timeout: 90_000 })
const state = (page) => page.evaluate(() => window.__arcade.state)
const islandUp = (page) => page.waitForFunction(() => document.querySelector('#loader')?.classList.contains('gone'), null, { timeout: 90_000 })

/** sign in (or out, with no uid) and wait for the site's auth to say so */
async function signIn(page, uid) {
  const token = uid ? await adminAuth(admin).createCustomToken(uid) : null
  await page.evaluate(async ([token, uid]) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    const auth = await import('/src/shared/auth.ts')
    if (token) await signInWithCustomToken(getFirebaseAuth(), token)
    else await auth.signOutAccount()
    await new Promise((done) => {
      let stop = null
      stop = auth.subscribeAuth((s) => { if (!s.loading && (s.user?.uid ?? null) === uid) queueMicrotask(() => { stop?.(); done() }) })
    })
  }, [token, uid ?? null])
}
/** the admin, on the island, into the arcade */
async function adminInArcade(page, query = '') {
  await page.goto(`${ORIGIN}/?skip&q=low${query}#/`)
  await islandUp(page)
  await signIn(page, 'boss')
  await page.evaluate(() => { location.hash = '#/creative/games' })
  await deckOpen(page)
}
const soonPanel = (page) => page.locator('#panel.open #panel-body .soon-note')

/**
 * Read the Hex Matrix board off the page and solve it, independently of the game's own code: each tile's spokes from
 * its drawn lines and its turn, its neighbours from where the tiles sit on screen. Returns how far to turn each tile
 * (clockwise steps), whether the board is solved as it stands, and for each tile whether one turn either way solves it.
 */
const readAndSolve = (page) => page.evaluate(() => {
  const tiles = [...document.querySelectorAll('.hx-tile')]
  const info = tiles.map((t) => {
    const r = t.getBoundingClientRect()
    const deg = parseFloat((t.querySelector('.hx-spokes').style.transform.match(/-?[\d.]+/) ?? ['0'])[0])
    return {
      x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, active: !t.classList.contains('empty'),
      base: [...t.querySelectorAll('.hx-core')].reduce((m, l) => m | (1 << Number(l.dataset.d)), 0),
      turns: Math.round(deg / 60),
    }
  })
  // the tile through edge d (clockwise from straight up) is one tile-height away that way
  const nb = info.map((a) => [0, 1, 2, 3, 4, 5].map((d) => {
    const ang = ((-90 + 60 * d) * Math.PI) / 180
    const tx = a.x + Math.cos(ang) * a.h, ty = a.y + Math.sin(ang) * a.h
    return info.findIndex((b) => Math.hypot(b.x - tx, b.y - ty) < a.h * 0.2)
  }))
  const rot = (m, k) => { k = ((k % 6) + 6) % 6; return ((m << k) | (m >> (6 - k))) & 63 }
  const solved = (turns) => info.every((a, p) => {
    if (!a.active) return true
    const m = rot(a.base, turns[p])
    return [0, 1, 2, 3, 4, 5].every((d) => {
      if (!(m & (1 << d))) return true
      const q = nb[p][d]
      return q >= 0 && info[q].active && (rot(info[q].base, turns[q]) & (1 << ((d + 3) % 6)))
    })
  })
  const now = info.map((a) => a.turns)
  const act = info.map((a, p) => p).filter((p) => info[p].active)
  const pick = [...now]
  let found = null
  const go = (k) => {
    if (found) return
    if (k === act.length) { if (solved(pick)) found = [...pick]; return }
    for (let r = 0; r < 6 && !found; r++) { pick[act[k]] = r; go(k + 1) }
  }
  go(0)
  const oneAway = info.map((a, p) => a.active && [1, -1].some((s) => solved(now.map((t, q) => (q === p ? t + s : t)))))
  return {
    active: act, solvedNow: solved(now), oneAway, turns: now,
    clicks: found && info.map((a, p) => (a.active ? (((found[p] - now[p]) % 6) + 6) % 6 : 0)),
  }
})

/** clear the board on show with real clicks (or taps); resolves once the deck has scored it */
async function clearBoard(page, how = 'click') {
  const before = (await state(page)).score
  const b = await readAndSolve(page)
  assert.ok(b.clicks, 'every dealt board can be solved')
  assert.equal(b.solvedNow, false, 'a board is never dealt already solved')
  const tiles = page.locator('.hx-tile')
  for (const p of b.active) for (let i = 0; i < b.clicks[p]; i++) {
    if (how === 'tap') await tiles.nth(p).tap()
    else await tiles.nth(p).click()
  }
  await page.waitForFunction((n) => window.__arcade.state.score === n, before + 1)
  // and the next one is dealt
  await page.waitForFunction(() => !document.querySelector('.arcade-board').classList.contains('solved'))
}
const angleOf = (page, p) => page.locator('.hx-tile').nth(p).evaluate((t) => parseFloat((t.querySelector('.hx-spokes').style.transform.match(/-?[\d.]+/) ?? ['0'])[0]))
const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

try {
  // ---------------------------------------------------------------- the island: nothing of the deck until it opens
  {
    const page = await pageFor()
    const arcadeModules = []
    let attract = false
    page.on('request', (r) => {
      if (r.url().includes('/src/arcade/')) arcadeModules.push(r.url())
      if (r.url().includes('/src/world/arcadeAttract')) attract = true
    })
    await page.goto(`${ORIGIN}/?skip&q=low#/`)
    await islandUp(page)
    await page.waitForTimeout(1500)
    assert.deepEqual(arcadeModules, [], 'the island loads none of the deck before it opens')
    await page.waitForFunction(() => performance.getEntriesByType('resource').some((e) => e.name.includes('arcadeAttract')), null, { timeout: 15_000 })
    assert.ok(attract, "the cabinet's attract screen loads once the island is up")

    // the grove's sticker
    await page.evaluate(() => { location.hash = '#/creative' })
    const sticker = page.locator('[data-sticker="games"]')
    await sticker.waitFor()
    assert.match(await sticker.innerText(), /The Arcade/)
    assert.match(await sticker.innerText(), /coming soon/i, 'visitors see the coming soon sticker hint')
    assert.equal(await sticker.getAttribute('aria-label'), 'The Arcade (coming soon)')

    // anyone but the admin: the cabinet's panel says it's coming soon, and the deck never loads
    await sticker.click()
    await soonPanel(page).waitFor()
    assert.match(await soonPanel(page).innerText(), /Coming soon/)
    assert.equal(await page.locator('#panel-body .lede').count(), 0, 'visitors do not see the Arcade description')
    assert.equal(await page.locator('#panel-body .eyebrow').count(), 0, 'visitors see no Arcade hint in the panel')
    assert.equal(await page.evaluate(() => location.hash), '#/creative/games')
    assert.equal(await page.evaluate(() => window.__arcade), undefined, 'a signed-out visitor gets no deck')
    assert.deepEqual(arcadeModules, [], 'nor any of its code')
    await page.screenshot({ path: `${SHOTS}/test-soon.png` })
    await page.evaluate(() => { location.hash = '#/creative' })
    await sticker.waitFor()
    await signIn(page, 'visitor')
    await sticker.click()
    await soonPanel(page).waitFor()
    assert.equal(await page.evaluate(() => window.__arcade), undefined, 'nor does a signed-in visitor who is not the admin')
    assert.equal(await page.locator('#panel-body .lede').count(), 0, 'signed-in visitors do not see the Arcade description')
    assert.deepEqual(arcadeModules, [])
    await page.evaluate(() => { location.hash = '#/map' })
    const arcadePlace = page.locator('.mp[data-place="games"]')
    await arcadePlace.waitFor({ state: 'visible' })
    assert.equal(await arcadePlace.getAttribute('aria-label'), 'The Arcade, coming soon')

    // the admin: the deck opens over the paused island
    await page.evaluate(() => { location.hash = '#/creative' })
    await sticker.waitFor()
    await signIn(page, null)
    await signIn(page, 'boss')
    assert.match(await sticker.innerText(), /play minigames/)
    await sticker.click()
    await deckOpen(page)
    assert.ok(arcadeModules.length > 0, 'the deck loads when it opens')
    assert.equal(await page.evaluate(() => location.hash), '#/creative/games')
    const dialog = page.locator('.arcade[role="dialog"][aria-modal="true"]')
    assert.equal(await dialog.getAttribute('aria-labelledby'), 'arcade-title')
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Play Hex Matrix', 'focus starts on the first game')
    const hexCard = page.locator('.arcade-game-card', { has: page.locator('[data-play="hex"]') })
    assert.match(await hexCard.innerText(), /Hex Matrix[\s\S]*right-click: turn back/)
    assert.equal(await hexCard.locator('.arcade-controls.for-touch').isVisible(), false, 'mouse and keyboard controls on a desktop')
    await page.evaluate(() => localStorage.removeItem('island.arcade.best'))

    // ready: the board waits for Start
    await page.locator('[data-play="hex"]').click()
    assert.equal((await state(page)).phase, 'ready')
    assert.equal(await page.locator('.hx-tile:not([disabled])').count(), 0, 'no turning before the clock starts')
    assert.match(await page.evaluate(() => document.activeElement?.textContent ?? ''), /Start/)
    await page.locator('[data-arcade="start"]').click()
    assert.equal((await state(page)).phase, 'playing')
    await page.waitForTimeout(1200)
    const left = Number(await page.locator('.arcade-time').innerText())
    assert.ok(left < 44.5 && left > 40, `the clock runs down from 45 (${left})`)

    // left-click clears boards, each a little bigger
    const sizes = []
    for (let i = 0; i < 4; i++) {
      sizes.push(await page.locator('.hx-tile:not(.empty)').count())
      await clearBoard(page)
    }
    assert.deepEqual(sizes, [4, 5, 6, 7], 'the board grows a tile a puzzle until the whole honeycomb is in play')
    assert.equal(await page.locator('.arcade-score').innerText(), '4')

    // right-click turns back, and keeps the browser's menu away; keyboard turns both ways and moves between tiles
    let b = await readAndSolve(page)
    const p = b.active.find((q) => !b.oneAway[q])
    assert.notEqual(p, undefined, 'a tile one turn can\'t solve, to test turning on')
    {
      const a0 = await angleOf(page, p)
      const prevented = page.evaluate(() => new Promise((res) => document.querySelector('.arcade-board').addEventListener('contextmenu', (e) => res(e.defaultPrevented), { once: true })))
      await page.locator('.hx-tile').nth(p).click({ button: 'right' })
      assert.equal(await prevented, true, "right-click doesn't open the browser's menu")
      assert.equal(await angleOf(page, p), a0 - 60, 'right-click turns a tile back')
      await page.locator('.hx-tile').nth(p).click()
      assert.equal(await angleOf(page, p), a0)
      await page.locator('.hx-tile').nth(p).focus()
      await page.keyboard.press('e'); assert.equal(await angleOf(page, p), a0 + 60, 'E turns clockwise')
      await page.keyboard.press('q'); assert.equal(await angleOf(page, p), a0, 'Q turns back')
      await page.keyboard.press('Shift+Enter'); assert.equal(await angleOf(page, p), a0 - 60, 'Shift+Enter turns back')
      await page.keyboard.press('Enter'); assert.equal(await angleOf(page, p), a0, 'Enter turns clockwise')
      assert.match(await page.locator('.hx-tile').nth(p).getAttribute('aria-label'), /tile: .*(spoke|spokes) pointing .*; (all joined|\d of \d joined)/)
    }
    await page.locator('.hx-tile').nth(0).focus()
    await page.keyboard.press('ArrowUp')
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.p), '1', 'up from the middle is the top tile')
    await page.keyboard.press('ArrowDown')
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.p), '0', 'and down from the top is the middle again')
    // and a board cleared from the keyboard alone
    b = await readAndSolve(page)
    for (const q of b.active) { await page.locator('.hx-tile').nth(q).focus(); for (let i = 0; i < b.clicks[q]; i++) await page.keyboard.press('e') }
    await page.waitForFunction(() => window.__arcade.state.score === 5)

    // Escape mid-run steps back to the deck's games, even with focus fallen to the page
    await page.evaluate(() => document.activeElement.blur())
    await page.keyboard.press('Escape')
    assert.equal((await state(page)).phase, 'hub')
    assert.equal(await page.evaluate(() => [window.__arcade.isOpen, location.hash].join(' ')), 'true #/creative/games')

    // the 45 seconds run out: the scorecard and a best
    await page.locator('[data-play="hex"]').click()
    await page.locator('[data-arcade="start"]').click()
    await clearBoard(page)
    await clearBoard(page)
    await page.screenshot({ path: `${SHOTS}/test-playing.png` })
    await page.evaluate(() => window.__arcade.finishNow())
    await page.waitForFunction(() => window.__arcade.state.phase === 'over')
    assert.match(await page.locator('.arcade-card').innerText(), /Time![\s\S]*2[\s\S]*cleared[\s\S]*Your first best/)
    assert.equal(await page.evaluate(() => localStorage.getItem('island.arcade.best')), '{"hex":2}')
    assert.equal(await page.locator('.hx-tile:not([disabled])').count(), 0, 'the board stops when time is up')
    await page.screenshot({ path: `${SHOTS}/test-over.png` })
    // again: a lower score keeps the best
    await page.locator('[data-arcade="again"]').click()
    assert.equal(await page.locator('.arcade-score').innerText(), '0')
    await clearBoard(page)
    await page.evaluate(() => window.__arcade.finishNow())
    await page.waitForFunction(() => window.__arcade.state.phase === 'over')
    assert.match(await page.locator('.arcade-card').innerText(), /Your best is 2/)
    await page.locator('.arcade-card [data-arcade="hub"]').click()
    assert.match(await page.locator('[data-best="hex"]').innerText(), /your best: 2/)

    // Escape at the deck's games closes it, back up to the grove
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => location.hash === '#/creative' && !window.__arcade.isOpen)

    // the map: The Arcade is its own place, its label clear of the cottage's and the tree's
    await page.evaluate(() => { location.hash = '#/map' })
    await arcadePlace.waitFor({ state: 'visible' })
    assert.equal(await arcadePlace.getAttribute('href'), '#/creative/games')
    assert.equal(await arcadePlace.getAttribute('aria-label'), 'The Arcade, play minigames')
    await page.waitForTimeout(2500)
    const boxes = await page.evaluate(() => Object.fromEntries(['about', 'creative', 'games', 'chess'].map((id) => {
      const shown = [...document.querySelectorAll(`.mp-tag[data-place="${id}"] .mp-box`)].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0)
      return [id, shown && { left: shown.left, right: shown.right, top: shown.top, bottom: shown.bottom }]
    })))
    for (const other of ['about', 'creative', 'chess']) assert.ok(!overlaps(boxes.games, boxes[other]), `The Arcade's label is clear of ${other}'s`)
    await page.screenshot({ path: `${SHOTS}/test-map.png` })
    await arcadePlace.locator('.mp-hit').click()
    await deckOpen(page)
    assert.equal(await page.evaluate(() => location.hash), '#/creative/games', 'the map landmark opens the deck')
    // and the admin signing out closes it
    await signIn(page, null)
    await page.waitForFunction(() => !window.__arcade.isOpen && location.hash === '#/creative')

    // Projects: Voxism with its play button and screenshots, and Stratafall, once each
    await page.evaluate(() => { location.hash = '#/projects' })
    await page.locator('#panel-body .card h4', { hasText: 'Voxism' }).waitFor()
    const titles = await page.locator('#panel-body .card h4').allInnerTexts()
    assert.equal(titles.filter((t) => t === 'Voxism').length, 1)
    assert.equal(titles.filter((t) => t === 'Stratafall').length, 1)
    const vox = page.locator('#panel-body .card', { has: page.locator('h4', { hasText: 'Voxism' }) })
    assert.equal(await vox.locator('a', { hasText: 'Play Voxism ▶' }).getAttribute('href'), '/play/voxism/v1/index.html')
    assert.ok(await vox.locator('.strip[data-strip-ready] img').count() >= 9, 'its nine screenshots in a strip')
    await page.context().close()
  }

  // ---------------------------------------------------------------- the simple page
  {
    const page = await pageFor()
    await page.goto(`${ORIGIN}/#/simple`)
    const sec = page.locator('#s-games')
    await sec.waitFor()
    assert.equal(await sec.locator('h2').innerText(), 'The Arcade')
    assert.equal(await sec.locator('.lede').count(), 0, 'visitors do not see the Arcade description on the simple page')
    assert.equal(await page.locator('#simple').getByText('Game dev', { exact: true }).count(), 0, 'no Game dev section left')
    assert.equal(await page.locator('#simple .card h4', { hasText: 'Voxism' }).count(), 1, 'Voxism is with the projects')
    assert.equal(await sec.locator('.soon-badge').innerText(), 'Coming soon', 'visitors see the badge directly')
    assert.equal(await sec.locator('[data-arcade-play]').count(), 0, 'visitors have no play button')
    assert.equal(await page.evaluate(() => window.__arcade), undefined, 'and gets no deck')
    await signIn(page, 'visitor')
    assert.equal(await sec.locator('.lede').count(), 0, 'signed-in visitors see no Arcade description either')
    // the admin gets the deck
    await signIn(page, 'boss')
    assert.equal(await sec.locator('.lede').count(), 1, 'the admin still sees the Arcade description on the simple page')
    assert.equal(await sec.locator('[data-arcade-play]').count(), 1, 'the admin gets the play button')
    await sec.locator('[data-arcade-play]').click()
    await deckOpen(page)
    await page.locator('[data-play="hex"]').click()
    await page.locator('[data-arcade="start"]').click()
    await clearBoard(page)
    await page.locator('.arcade-close').click()
    await page.waitForFunction(() => !window.__arcade.isOpen)
    assert.equal(await page.evaluate(() => location.hash), '#/simple', 'closing the deck stays on the simple page')
    assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-arcade-play')), true, 'focus goes back to the button')
    await signIn(page, null)
    assert.equal(await sec.locator('.soon-badge').innerText(), 'Coming soon', 'signing out restores the visitor badge')
    assert.equal(await sec.locator('[data-arcade-play]').count(), 0, 'signing out removes the play button')
    await page.context().close()
  }

  // ---------------------------------------------------------------- a phone
  {
    const page = await pageFor({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    await adminInArcade(page)
    const hexCard = page.locator('.arcade-game-card', { has: page.locator('[data-play="hex"]') })
    assert.equal(await hexCard.locator('.arcade-controls.for-touch').isVisible(), true, 'touch controls on a phone')
    assert.equal(await hexCard.locator('.arcade-controls.for-fine').isVisible(), false)
    await page.locator('[data-play="hex"]').tap()
    await page.locator('[data-arcade="start"]').tap()
    const b = await readAndSolve(page)
    const p = b.active.find((q) => !b.oneAway[q])
    assert.notEqual(p, undefined, 'a tile one turn can\'t solve, to test turning on')
    {
      const a0 = await angleOf(page, p)
      await page.locator('.hx-tile').nth(p).tap()
      assert.equal(await angleOf(page, p), a0 + 60, 'a tap turns clockwise')
    }
    await clearBoard(page, 'tap')
    await clearBoard(page, 'tap')
    const stage = await page.locator('.arcade-stage').boundingBox()
    assert.ok(stage.x >= 0 && stage.x + stage.width <= 390, 'the board fits the phone')
    await page.screenshot({ path: `${SHOTS}/test-phone.png` })

    // the phone's map
    await page.evaluate(() => { window.__arcade.finishNow(); location.hash = '#/map' })
    await page.locator('.mp[data-place="games"]').waitFor({ state: 'attached' })
    await page.waitForTimeout(2500)
    const boxes = await page.evaluate(() => Object.fromEntries(['about', 'creative', 'games', 'chess'].map((id) => {
      const shown = [...document.querySelectorAll(`.mp-tag[data-place="${id}"] .mp-box`)].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0)
      return [id, shown && { left: shown.left, right: shown.right, top: shown.top, bottom: shown.bottom }]
    })))
    for (const other of ['about', 'creative', 'chess']) assert.ok(!overlaps(boxes.games, boxes[other]), `on a phone too, The Arcade's label is clear of ${other}'s`)
    await page.screenshot({ path: `${SHOTS}/test-phone-map.png` })
    await page.context().close()
  }

  // ---------------------------------------------------------------- landscape phone: the arcade still fits a short viewport
  {
    const page = await pageFor({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    await adminInArcade(page)
    const hexCard = page.locator('.arcade-game-card', { has: page.locator('[data-play="hex"]') })
    assert.equal(await hexCard.locator('.arcade-controls.for-touch').isVisible(), true, 'touch controls in landscape')
    await page.locator('[data-play="hex"]').tap()
    await page.locator('[data-arcade="start"]').tap()
    const stage = await page.locator('.arcade-stage').boundingBox()
    assert.ok(stage.x >= 0 && stage.x + stage.width <= 844, 'the board fits landscape width')
    await page.screenshot({ path: `${SHOTS}/test-landscape-phone.png` })
    assert.ok(stage.y >= 0 && stage.y + stage.height <= 390, `the board fits landscape height (${stage.y}, ${stage.height})`)
    await page.context().close()
  }

  // ---------------------------------------------------------------- system appearance captures
  for (const [name, viewport, mobile] of [
    ['desktop', { width: 1280, height: 900 }, false],
    ['phone', { width: 390, height: 844 }, true],
  ]) {
    for (const colorScheme of ['light', 'dark']) {
      const page = await pageFor({ viewport, colorScheme, ...(mobile ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true } : {}) })
      await adminInArcade(page)
      await page.screenshot({ path: `${SHOTS}/test-${name}-${colorScheme}.png` })
      await page.context().close()
    }
  }

  assert.deepEqual(errors, [], 'no console errors')
  console.log('arcade: all checks passed')
} finally {
  await browser.close()
  await server.close()
}
