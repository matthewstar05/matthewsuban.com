// firebase emulators:exec --config firebase/firebase.json --project demo-fireside-unread \
//   --only auth,firestore "node scripts/test-fireside-unread.mjs"
import assert from 'node:assert/strict'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const projectId = 'demo-fireside-unread'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'use the isolated demo emulator')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId, VITE_FIREBASE_APP_ID: '1:123:web:test',
  VITE_FIRESTORE_NAMESPACE: 'main', VITE_USE_FIREBASE_EMULATOR: '1',
})

const admin = initializeApp({ projectId })
const db = getFirestore(admin)
const messages = db.collection('sites/main/chatMessages')
const problems = []
const label = 'open the fireside chat'
const viewport = { width: 1440, height: 900 }
const app = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
let browser
let base

async function client(uid) {
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  await page.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({
    contentType: 'text/javascript', body: '// radio fixture',
  }))
  await page.route('**/api/goodreads?**', (route) => route.fulfill({ json: {} }))
  await page.addInitScript(() => {
    window.badgePops = 0
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args) {
      if (this.matches('[data-unread]')) window.badgePops++
      return animate.apply(this, args)
    }
  })
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => {
    if (!['error', 'warning'].includes(message.type())) return
    const url = message.location().url
    if (url && !url.startsWith('http://127.0.0.1:')) return
    if (/AudioContext was not allowed to start|^\[\.WebGL-.*GPU stall/.test(message.text())) return
    problems.push(message.text())
  })
  await getAuth(admin).createUser({ uid, displayName: uid })
  await page.goto(base + '/cottage/collection/')
  const token = await getAuth(admin).createCustomToken(uid)
  await page.evaluate(async (token) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    await signInWithCustomToken(getFirebaseAuth(), token)
  }, token)
  return page
}

async function enter(page, quality = 'high') {
  await page.goto(`${base}/cottage/?q=${quality}&time=day`)
  await page.locator('body.ready .fs-panel.connected').waitFor({ state: 'attached', timeout: 60_000 })
}

async function expectBadge(page, text, mobile = false) {
  const count = text === '99+' ? 'more than 99 unread messages' : `${text} unread message${text === '1' ? '' : 's'}`
  const name = text ? `${label} (${count})` : label
  const button = page.getByRole('button', { name, exact: true })
  await button.waitFor()
  assert.equal(await button.getAttribute('class'), mobile ? 'fs-mobile-open' : 'fs-reopen')
  assert.equal(await button.locator('[data-unread]').textContent(), text)
  return button
}

function fixture(authorId, text, at) {
  return { authorId, authorName: authorId, text, createdAt: Timestamp.fromMillis(at) }
}

try {
  const past = Date.now() - 60_000
  await messages.add(fixture('writer', 'earlier by the fire', past))
  await db.doc('sites/main/config/hevyPrs').set({ seeded: true })
  await app.listen()
  base = app.resolvedUrls.local[0].replace(/\/$/, '')
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  const writer = await client('writer')
  const reader = await client('reader')
  await enter(reader)
  await expectBadge(reader, '')
  await enter(writer)
  await writer.getByRole('button', { name: label, exact: true }).click()
  const input = writer.getByRole('textbox', { name: 'your message' })
  await input.fill('a new log on the fire')
  await input.press('Enter')
  await expectBadge(reader, '1')
  assert.equal(await reader.evaluate(() => window.badgePops), 1, 'the higher count pops once')

  await enter(reader)
  const arrow = await expectBadge(reader, '1')
  for (let i = 0; i < 30; i++) {
    await reader.keyboard.press('Tab')
    if (await arrow.evaluate((el) => el === document.activeElement)) break
  }
  assert.equal(await arrow.evaluate((el) => getComputedStyle(el).outlineStyle), 'solid', 'Tab shows the focus ring')
  assert.equal(await arrow.evaluate((el) => el === document.activeElement), true, 'Tab reaches the arrow')
  await reader.keyboard.press('Enter')
  await reader.getByRole('log').getByText('a new log on the fire').waitFor()
  assert.equal(await reader.locator('.fs-reopen [data-unread]').textContent(), '')
  await reader.keyboard.press('Escape')
  const clearedArrow = await expectBadge(reader, '')
  assert.equal(await clearedArrow.evaluate((el) => el === document.activeElement), true, 'Escape folds the chat and restores focus')
  await enter(reader)
  await expectBadge(reader, '')

  await reader.goto('about:blank')
  await messages.add(fixture('reader', 'my message from another session', Date.now()))
  await messages.add(fixture('writer', 'while the cottage was empty', Date.now()))
  await reader.emulateMedia({ reducedMotion: 'reduce' })
  await enter(reader)
  await expectBadge(reader, '1')
  assert.equal(await reader.evaluate(() => window.badgePops), 0, 'reduced motion skips the badge pop')
  await reader.setViewportSize({ width: 390, height: 844 })
  assert.equal(await reader.getByRole('button', { name: 'close the chat' }).count(), 0, 'the folded sheet is hidden from assistive technology')
  await (await expectBadge(reader, '1', true)).click()
  await reader.getByRole('log').getByText('while the cottage was empty').waitFor()
  await reader.locator('.fs-sheet-close:focus').waitFor({ timeout: 5000 })
  await reader.keyboard.press('Escape')
  await expectBadge(reader, '', true)
  await reader.locator('.fs-mobile-open:focus').waitFor()
  await enter(reader)
  await expectBadge(reader, '', true)

  // Exceed both the visible 50-message window and the first unread query with a mix of authors.
  await reader.goto('about:blank')
  const burst = db.batch()
  const at = Date.now()
  for (let i = 0; i < 105; i++) burst.set(messages.doc(), fixture('reader', 'mine', at + i))
  for (let i = 0; i < 99; i++) burst.set(messages.doc(), fixture('writer', 'theirs', at + 105 + i))
  await burst.commit()
  await enter(reader)
  await expectBadge(reader, '99', true)
  await messages.add(fixture('writer', 'over the cap', at + 204))
  await expectBadge(reader, '99+', true)
  await reader.emulateMedia({ reducedMotion: 'no-preference' })
  await enter(reader, 'low')
  await expectBadge(reader, '99+', true)
  assert.equal(await reader.evaluate(() => window.badgePops), 0, 'low graphics settings skip the badge pop')
  await (await expectBadge(reader, '99+', true)).click()
  await reader.getByRole('log').getByText('over the cap').waitFor()
  await reader.keyboard.press('Escape')
  await expectBadge(reader, '', true)
  assert.deepEqual(problems, [], 'no site console errors or warnings')
  console.log('Passed: live delivery, away and reload counts, own-message exclusion, 99+, keyboard, phone and reduced motion')
} finally {
  await browser?.close()
  await app.close()
  await deleteApp(admin)
}
