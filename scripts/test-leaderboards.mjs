import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { createEmptySave } from '../src/shared/economy.ts'
import { profileAvatarURL, PROFILE_AVATARS } from '../src/shared/profileAvatars.ts'
import { loadUserSave } from '../server/saveStore.ts'

const projectId = process.env.GCLOUD_PROJECT
assert.match(projectId ?? '', /^demo-/)
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
Object.assign(process.env, {
  FIREBASE_PROJECT_ID: projectId,
  FIREBASE_NAMESPACE: 'main',
  VITE_FIREBASE_API_KEY: 'demo-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:leaderboards',
  VITE_FIRESTORE_NAMESPACE: 'main',
  VITE_USE_FIREBASE_EMULATOR: '1',
})
const shots = process.argv.includes('--shots')
if (shots) await mkdir('roadmap/img', { recursive: true })

const app = initializeApp({ projectId }, 'leaderboards-test')
const auth = getAuth(app)
const db = getFirestore(app)
const server = await createServer({ server: { host: '127.0.0.1', port: 4874, strictPort: true } })
let browser

async function createUser(uid, displayName, admin = false) {
  await auth.createUser({ uid, displayName })
  if (admin) await auth.setCustomUserClaims(uid, { admin: true })
  const customToken = await auth.createCustomToken(uid)
  const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: customToken, returnSecureToken: true }),
  })
  assert.equal(response.status, 200, await response.clone().text())
  return { customToken, idToken: (await response.json()).idToken }
}

function seedSave(batch, uid, name, starlights, pearls, avatarURL = null) {
  const profile = db.doc(`sites/main/users/${uid}`)
  const save = createEmptySave(Date.now() - 86_400_000, 'cloud')
  save.wallet = { starlights, pearls, earned: { starlights, pearls } }
  batch.set(profile, { uid, displayName: name, avatarURL, role: 'user', customProfile: true })
  batch.set(profile.collection('private').doc('save'), { save })
}

try {
  await server.listen()
  const origin = 'http://127.0.0.1:4874'
  const leaderboardPath = '/api/leaderboard'
  const team = ['Finch', 'Moss', 'Clover', 'Juniper', 'Poppy', 'Willow', 'River', 'Ivy', 'Aster', 'Wren', 'Lark', 'Rowan']
  const viewer = await createUser('viewer', 'Tidepool')
  const moderator = await createUser('moderator', 'Moderator', true)
  const batch = db.batch()
  const avatar = profileAvatarURL(PROFILE_AVATARS[0])
  const scores = Array.from({ length: 52 }, (_, i) => `player-${String(i).padStart(2, '0')}`)
  scores.forEach((uid, i) => seedSave(batch, uid, `${team[i % team.length]}${i < team.length ? '' : ` ${i + 1}`}`, 400 - Math.max(i, 1), 8_800 - i * 80,
    profileAvatarURL(PROFILE_AVATARS[i % PROFILE_AVATARS.length])))
  seedSave(batch, 'viewer', 'Tidepool', 349, 100, avatar)
  await batch.commit()
  for (let i = 0; i < scores.length; i += 10) {
    await Promise.all(scores.slice(i, i + 10).map((uid) => loadUserSave(uid)))
  }

  function request(path, { token, body } = {}) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {}
    return fetch(origin + path, {
      headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
      method: body ? 'POST' : 'GET',
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  }
  function save(body, token = viewer.idToken) { return request('/api/save', { token, body }) }
  function leaderboard(board, token) { return request(`${leaderboardPath}?board=${board}${token ? '&viewer=1' : ''}`, { token }) }
  async function json(response) {
    const body = await response.json()
    assert.equal(response.status, 200, JSON.stringify(body))
    return body
  }

  await json(await save({ op: 'load' }))
  const publicResponse = await leaderboard('starlights')
  assert.match(publicResponse.headers.get('Cache-Control'), /public.*s-maxage=60/)
  assert.match(publicResponse.headers.get('Vary'), /authorization/i)
  const publicBoard = await json(publicResponse)
  assert.equal(publicBoard.rows.length, 50)
  assert.equal(publicBoard.rows[0].displayName, 'Moss', 'ties use descending document ID')
  assert.equal(publicBoard.rows[1].displayName, 'Finch')
  assert.ok(publicBoard.rows.every((row) => !Object.hasOwn(row, 'uid') && !Object.hasOwn(row, 'email')))
  assert.equal(publicBoard.me, null)

  const personalResponse = await leaderboard('starlights', viewer.idToken)
  assert.match(personalResponse.headers.get('Cache-Control'), /private.*no-store/)
  const { me } = await json(personalResponse)
  assert.deepEqual(me, { rank: 52, displayName: 'Tidepool', avatarURL: avatar, earned: 349 })
  assert.equal((await json(await leaderboard('pearls', viewer.idToken))).me.rank, 53)
  assert.equal((await leaderboard('wrong')).status, 400)
  assert.equal((await leaderboard('pearls', 'invalid')).status, 401)
  assert.equal((await request(`${leaderboardPath}?board=pearls&viewer=1`)).status, 401)

  const spent = await json(await save({ op: 'act', actions: [{ id: 'buy-bait', type: 'buy', itemId: 'bait:golden' }] }))
  assert.equal(spent.save.wallet.pearls, 40)
  assert.equal((await json(await leaderboard('pearls', viewer.idToken))).me.earned, 100)

  const day = new Date().toISOString().slice(0, 10)
  const earned = await json(await save({ op: 'act', actions: [{ id: 'daily-test', type: 'claim', key: `daily:${day}`, timeZone: 'UTC' }] }))
  assert.equal(earned.results[0].status, 'applied')
  assert.equal((await json(await leaderboard('starlights', viewer.idToken))).me.earned, 359)
  assert.equal((await json(await leaderboard('starlights', viewer.idToken))).me.rank, 42)

  assert.equal((await save({ op: 'leaderboard_visibility', uid: scores[0], show: false })).status, 403)
  assert.equal((await save({ op: 'leaderboard_visibility', show: 'false' })).status, 400)
  assert.equal((await json(await save({ op: 'leaderboard_visibility', show: false }))).save.showOnLeaderboards, false)
  for (const board of ['starlights', 'pearls']) {
    assert.equal((await json(await leaderboard(board, viewer.idToken))).me, null)
    assert.ok((await json(await leaderboard(board))).rows.every((row) => row.displayName !== 'Tidepool'))
  }
  await json(await save({ op: 'act', actions: [{ id: 'chess-test', type: 'chessResult', result: 'won' }] }))
  assert.equal((await json(await leaderboard('starlights', viewer.idToken))).me, null, 'earning cannot publish an opted-out entry')
  await json(await save({ op: 'leaderboard_visibility', show: true }))
  assert.equal((await json(await leaderboard('pearls', viewer.idToken))).me.earned, 100)
  await db.doc('sites/main/users/viewer').update({ displayName: 'Tidepool on the island' })
  assert.equal((await json(await leaderboard('pearls', viewer.idToken))).me.displayName, 'Tidepool on the island')

  const modRows = (await json(await leaderboard('pearls', moderator.idToken))).rows
  assert.equal(modRows[0].uid, scores[0])
  assert.equal((await request(leaderboardPath, { token: viewer.idToken, body: { uid: scores[0] } })).status, 403)
  await json(await request(leaderboardPath, { token: moderator.idToken, body: { uid: scores[0] } }))
  const hidden = await json(await leaderboard('pearls'))
  assert.equal(hidden.rows[0].displayName, 'Moss')
  assert.ok((await json(await leaderboard('starlights'))).rows.every((row) => row.displayName !== 'Finch'))
  await loadUserSave(scores[0])
  assert.equal((await db.doc(`sites/main/leaderboards/${scores[0]}`).get()).get('hidden'), true)

  const directUrl = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/sites/main/leaderboards/viewer`
  for (const token of [undefined, viewer.idToken, moderator.idToken]) {
    const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    for (const method of ['PATCH', 'DELETE']) {
      const direct = await fetch(directUrl, { headers, method, ...(method === 'PATCH' ? { body: JSON.stringify({ fields: { starlights: { integerValue: '999999' } } }) } : {}) })
      assert.equal(direct.status, 403, await direct.text())
    }
  }
  console.log('PASS: top 50, ties, outside ranks, earned vs. spent, privacy, moderation, rules and cache headers')

  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
  const errors = []
  async function contextFor(phone) {
    const context = await browser.newContext({
      viewport: phone ? { width: 360, height: 800 } : { width: 1440, height: 900 },
      deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce',
    })
    await context.route(`https://firestore.googleapis.com/v1/projects/${projectId}/**`, async (route) => {
      const url = new URL(route.request().url())
      const response = await route.fetch({ url: `http://127.0.0.1:8080${url.pathname}${url.search}` })
      await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } })
    })
    await context.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ body: '', contentType: 'text/javascript' }))
    await context.route('https://www.youtube-nocookie.com/embed/**', (route) => route.fulfill({ body: '', contentType: 'text/html' }))
    return context
  }
  async function take(page, label) {
    if (shots) await page.screenshot({ path: `roadmap/img/107-${label}.jpg`, quality: 84, animations: 'disabled' })
  }
  async function openPage(page, screen, phase) {
    await page.goto(`${origin}${screen === 'cottage' ? '/cottage/' : '/'}?time=${phase}${screen === 'simple' ? '#/simple' : screen === 'pond' ? '&skip#/fishing' : ''}`)
    if (screen === 'pond') {
      await page.locator('.fishing-journal-btn').waitFor()
      await page.waitForFunction(() => !window.exp.tweening)
    } else if (screen === 'island') {
      await page.locator('#enter').click()
      await page.locator('#hud:not(.hidden)').waitFor()
    } else if (screen === 'cottage') {
      await page.locator('body.ready').waitFor()
    }
    if (screen !== 'simple') {
      await page.waitForFunction((night) => document.body.classList.contains('night') === night, phase === 'night')
    }
  }

  for (const phone of [false, true]) {
    const context = await contextFor(phone)
    const page = await context.newPage()
    page.setDefaultTimeout(45_000)
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => {
      if (['warning', 'error'].includes(message.type()) && !/SwiftShader|ReadPixels|GPU stall/i.test(message.text())) {
        errors.push(`${page.url()}: ${message.text()}`)
      }
    })
    const size = phone ? 'phone' : 'desktop'
    await page.goto(`${origin}/account/`)
    {
      // Guest can open the same leaderboard without leaving the wallet or simple view.
      await openPage(page, 'simple', 'day')
      await page.locator('[data-open-leaderboards]').click()
      await page.getByRole('button', { name: 'sign in to join' }).waitFor()
      await page.locator('[data-lb-rows] li').first().waitFor()
      await take(page, `simple-${size}-guest`)
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('[data-open-leaderboards]').evaluate((el) => el === document.activeElement), true)
      await page.goto(`${origin}/account/`)
    }
    await page.evaluate(async (token) => {
      const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
      const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
      await signInWithCustomToken(getFirebaseAuth(), token)
    }, viewer.customToken)
    const checkbox = page.getByRole('checkbox', { name: 'show me on the leaderboards' })
    await checkbox.waitFor()
    await page.waitForFunction(() => document.querySelector('#leaderboard-visibility')?.checked)
    await checkbox.scrollIntoViewIfNeeded()
    await take(page, `account-${size}`)
    if (!phone) {
      await checkbox.focus()
      assert.equal(await checkbox.evaluate((element) => getComputedStyle(element).outlineWidth), '3px')
      await page.keyboard.press('Space')
      await page.getByText('preference saved').waitFor()
      assert.equal(await checkbox.isChecked(), false)
      assert.equal((await json(await leaderboard('pearls', viewer.idToken))).me, null)
      await page.reload()
      await page.waitForFunction(() => document.querySelector('#leaderboard-visibility')?.disabled === false)
      assert.equal(await checkbox.isChecked(), false)
      await checkbox.check()
      await page.getByText('preference saved').waitFor()
      await page.locator('[data-auth-out]').waitFor()
    }
    for (const screen of ['island', 'cottage', 'pond']) {
      for (const phase of ['day', 'night']) {
        await openPage(page, screen, phase)
        const pill = page.locator('[data-currency-toggle][data-state="signed-in"]')
        await pill.focus()
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Tab')
        assert.equal(await page.getByRole('button', { name: 'see leaderboards' })
          .evaluate((element) => element === document.activeElement), true)
        await page.keyboard.press('Enter')
        const dialog = page.getByRole('dialog', { name: 'leaderboards' })
        const starlights = dialog.getByRole('tab', { name: 'starlights' })
        await dialog.locator('[data-lb-rank="1"]').waitFor()
        assert.equal(await starlights.getAttribute('aria-selected'), 'true')
        assert.equal(await starlights.evaluate((el) => el === document.activeElement), true)
        await page.keyboard.press('ArrowRight')
        const board = screen === 'pond' ? 'pearls' : 'starlights'
        assert.deepEqual(await dialog.getByRole('tab').allTextContents(), screen === 'pond' ? ['starlights', 'pearls'] : ['starlights'], 'the pearl board stays at the pond')
        assert.equal(await dialog.getByRole('tab', { name: board }).getAttribute('aria-selected'), 'true')
        // Rank 52 in pearls is pinned under the top 50; the starlights rank is a row inside it
        const mine = dialog.locator(screen === 'pond' ? '.lb-pinned' : 'li[data-lb-self]')
        await mine.waitFor()
        assert.match(await mine.innerText(), /Tidepool on the island/)
        const box = await dialog.boundingBox()
        assert.ok(box && box.y + box.height <= page.viewportSize().height, 'the board fits on screen')
        const tree = await dialog.ariaSnapshot()
        assert.match(tree, /tablist "leaderboard currency"/)
        assert.match(tree, new RegExp(`tabpanel "${board}"`))
        assert.match(tree, screen === 'pond' ? /place 52/ : /place \d+/)
        await take(page, `${screen}-${size}-${phase}`)
        await page.keyboard.press('Escape')
        await dialog.waitFor({ state: 'detached' })
        await page.waitForFunction(() => document.activeElement?.matches('[data-currency-toggle]'))
      }
    }
    await context.close()
  }
  assert.deepEqual(errors, [], 'browser console should be clean')
  await json(await save({ op: 'delete' }))
  assert.equal((await json(await leaderboard('pearls', viewer.idToken))).me, null)
  console.log('PASS: account setting persists; guest, island and cottage access; keyboard, accessibility tree and console')
} finally {
  await browser?.close()
  await server.close()
  await deleteApp(app)
}
