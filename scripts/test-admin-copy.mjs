// Task 112: admin in-place text editing, Words tab, REST reading, caching, history & XSS safety.
// Run: npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-admin-copy --only auth,firestore "node scripts/test-admin-copy.mjs"
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { getFirestore as adminDb } from 'firebase-admin/firestore'

const projectId = 'demo-admin-copy'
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

const admin = adminApp({ projectId }, 'admin-copy-test')
const db = adminDb(admin)
await adminAuth(admin).createUser({ uid: 'visitor', displayName: 'Visitor Vee' })
await adminAuth(admin).createUser({ uid: 'boss', displayName: 'Boss' })
await adminAuth(admin).setCustomUserClaims('boss', { admin: true })
await db.doc('sites/main/config/hevyPrs').set({ seeded: true })

const copyDoc = async () => (await db.doc('sites/main/config/copy').get()).data()
const historyDoc = async () => (await db.doc('sites/main/config/copyHistory').get()).data()

const PORT = 4868
const ORIGIN = `http://127.0.0.1:${PORT}`
const server = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const SHOTS = process.env.SHOTS ?? 'qa/112'
mkdirSync(SHOTS, { recursive: true })
const errors = []
let allowDenied = false

async function pageFor(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce', ...options })
  const page = await context.newPage()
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
    if (m.text().includes('picture-in-picture')) return
    if (allowDenied && /permission|insufficient|403/i.test(text)) return
    if (/GPU stall|WebGL|GL_|swiftshader|AudioContext was not allowed|Failed to load resource.*ERR_FAILED/i.test(text)) return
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

async function waitIsland(page) {
  await page.waitForFunction(() => Boolean(window.exp && document.querySelector('#loader')?.classList.contains('gone') && !document.querySelector('#hud')?.classList.contains('hidden')), undefined, { timeout: 35000 })
}

async function waitCottage(page) {
  await page.waitForFunction(() => Boolean(window.cottage?.room && document.body.classList.contains('ready')), undefined, { timeout: 35000 })
}

try {
  // 1) Signed-out visitor: no edit mode, no Words tab, sees original text
  {
    const page = await pageFor()
    await page.goto(`${ORIGIN}/?skip&time=day#/about`)
    await waitIsland(page)
    await page.waitForSelector('#panel.open [data-copy-key="about.facts.0.value"]')
    assert.equal(await page.locator('#toggle-copy-edit').isVisible(), false, 'signed-out visitor sees no edit words toggle')
    assert.equal(await page.locator('[data-copy-key="about.facts.0.value"]').textContent(), 'San Luis Obispo, CA')
    await page.context().close()
    console.log('✓ signed-out baseline')
  }

  // 2) Signed-in non-admin: no edit button, no Words tab, Firestore refuses writes to copy and copyHistory
  {
    const page = await pageFor()
    await page.goto(`${ORIGIN}/account/`)
    await login(page, 'visitor')
    await page.waitForSelector('#profile-card:not([hidden])')
    assert.equal(await page.locator('#as-page-tab-words').isVisible(), false, 'non-admin sees no Words tab on /account/')

    await page.goto(`${ORIGIN}/?skip&time=day`)
    await waitIsland(page)
    await page.waitForTimeout(1400)
    await page.locator('#menu-btn').click()
    assert.equal(await page.locator('#toggle-copy-edit').isVisible(), false, 'non-admin sees no edit words switch in menu')
    await page.keyboard.press('Escape')

    allowDenied = true
    const refused = await page.evaluate(async () => {
      const { saveCopyChange } = await import('/src/shared/copyOverrides.ts')
      const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
      const results = []
      try { await saveCopyChange('about.facts.0.value', 'Hacked'); results.push('saved-via-helper') }
      catch (e) { results.push(e.message) }
      const token = await getFirebaseAuth().currentUser?.getIdToken()
      for (const id of ['copy', 'copyHistory']) {
        const res = await fetch(`http://127.0.0.1:8080/v1/projects/demo-admin-copy/databases/(default)/documents/sites/main/config/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ fields: { hacked: { booleanValue: true } } }),
        })
        const body = await res.json().catch(() => ({}))
        results.push(`${res.status}:${body?.error?.status ?? ''}`)
      }
      return results
    })
    allowDenied = false
    assert.equal(refused[0], 'Only the admin account can save words.', 'saveCopyChange refused for non-admin')
    assert.match(refused[1], /^403:PERMISSION_DENIED$/, 'direct write to config/copy refused')
    assert.match(refused[2], /^403:PERMISSION_DENIED$/, 'direct write to config/copyHistory refused')
    assert.equal(await copyDoc(), undefined, 'config/copy untouched')
    assert.equal(await historyDoc(), undefined, 'config/copyHistory untouched')
    await page.context().close()
    console.log('✓ non-admin refused')
  }

  // 3) Admin edits inline (short text), popover dialog (long text + formatting + XSS), concurrent write, history cap
  const boss = await pageFor()
  await boss.goto(`${ORIGIN}/account/`)
  await login(boss, 'boss')
  await boss.waitForSelector('#cottage-admin-card:not([hidden])')
  assert.equal(await boss.locator('#as-page-tab-words').isVisible(), true, 'admin sees Words tab on /account/')

  await boss.goto(`${ORIGIN}/?skip&time=day#/about`)
  await waitIsland(boss)
  await boss.waitForSelector('#panel.open [data-copy-key="about.facts.0.value"]')
  await boss.waitForFunction(() => !document.querySelector('#toggle-copy-edit')?.hidden, undefined, { timeout: 10000 })

  // Turn on edit mode from menu
  await boss.locator('#menu-btn').click()
  assert.equal(await boss.locator('#toggle-copy-edit').isVisible(), true, 'admin sees edit words in menu')
  await boss.screenshot({ path: `${SHOTS}/menu-admin-day.jpg`, type: 'jpeg', quality: 88 })
  await boss.locator('#toggle-copy-edit').click()
  await boss.waitForSelector('body.copy-edit-mode .ce-bar')
  await boss.screenshot({ path: `${SHOTS}/edit-about-desktop-day.jpg`, type: 'jpeg', quality: 88 })

  // Click short text (about.facts.0.value) -> inline popover opens -> save
  await boss.locator('#panel-body [data-copy-key="about.facts.0.value"]').click()
  await boss.waitForSelector('.ce-popover [name="val"]')
  await boss.locator('.ce-popover [name="val"]').fill('SLO, California')
  await boss.screenshot({ path: `${SHOTS}/popover-short-desktop-day.jpg`, type: 'jpeg', quality: 88 })
  await boss.locator('.ce-popover [data-ce-save]').click()
  await boss.waitForSelector('.ce-popover', { state: 'detached' })
  await boss.waitForFunction(() => document.querySelector('#panel-body [data-copy-key="about.facts.0.value"]')?.textContent === 'SLO, California')
  assert.equal(await boss.locator('#panel-body [data-copy-key="about.facts.0.value"]').getAttribute('data-copy-edited'), '1', 'edited mark set')
  let saved = await copyDoc()
  assert.equal(saved.version, 1)
  assert.equal(saved.copy['about.facts.0.value'], 'SLO, California')
  let hist = await historyDoc()
  assert.equal(hist.history['about.facts.0.value'].length, 1)
  assert.equal(hist.history['about.facts.0.value'][0].value, null)

  // Length limit check on short field
  await boss.locator('#panel-body [data-copy-key="about.facts.0.value"]').click()
  await boss.waitForSelector('.ce-popover [name="val"]')
  const tooLongMsg = await boss.evaluate(async () => {
    const { saveCopyChange } = await import('/src/shared/copyOverrides.ts')
    try { await saveCopyChange('about.facts.0.value', 'x'.repeat(500)); return 'saved' }
    catch (e) { return e.message }
  })
  assert.match(tooLongMsg, /under \d+ characters/, 'over-length text refused')
  await boss.keyboard.press('Escape')
  await boss.waitForSelector('.ce-popover', { state: 'detached' })

  // Click long text (about.intro) -> modal dialog with live preview + inline formatting + XSS payloads
  const xssPayload = 'Hello **island** and *friends*! [visit](https://example.com) [bad](javascript:alert(1)) <script>window.__xss=1</script><img src=x onerror="window.__xss=2">'
  await boss.locator('#panel-body [data-copy-key="about.intro"]').click()
  await boss.waitForSelector('dialog.ce-dialog[open] textarea')
  await boss.locator('dialog.ce-dialog textarea').fill(xssPayload)
  const previewHtml = await boss.locator('[data-ce-preview]').innerHTML()
  assert.match(previewHtml, /<strong>island<\/strong>/, 'bold preview rendered')
  assert.match(previewHtml, /<em>friends<\/em>/, 'italic preview rendered')
  assert.match(previewHtml, /<a href="https:\/\/example\.com"[^>]*>visit<\/a>/, 'safe link preview rendered')
  assert.equal(await boss.locator('[data-ce-preview] a').count(), 1, 'only the safe link becomes an anchor')
  assert.equal(await boss.locator('[data-ce-preview] a[href^="javascript:" i]').count(), 0, 'javascript link not turned into anchor')
  assert.equal(await boss.locator('[data-ce-preview] script, [data-ce-preview] img').count(), 0, 'no script/img elements in preview')
  assert.match(await boss.locator('[data-ce-preview]').innerText(), /<script>window\.__xss=1<\/script>/, 'script renders literally in preview')
  await boss.screenshot({ path: `${SHOTS}/dialog-long-desktop-day.jpg`, type: 'jpeg', quality: 88 })
  await boss.locator('dialog.ce-dialog [data-ce-save]').click()
  await boss.waitForSelector('dialog.ce-dialog', { state: 'detached' })

  await boss.waitForFunction(() => document.querySelector('#panel-body [data-copy-key="about.intro"] strong')?.textContent === 'island')
  assert.equal(await boss.locator('#panel-body script, #panel-body img[src="x"]').count(), 0, 'no injected script or img in panel')
  assert.equal(await boss.evaluate(() => window.__xss), undefined, 'XSS did not execute on island panel')

  // Concurrent write preservation: write another key directly to Firestore behind the tab, then edit a different key
  await db.doc('sites/main/config/copy').set({
    version: 3,
    copy: { ...(await copyDoc()).copy, 'projects.0.year': '2027' },
  })
  await boss.locator('#panel-body [data-copy-key="about.facts.1.value"]').click()
  await boss.waitForSelector('.ce-popover [name="val"]')
  await boss.locator('.ce-popover [name="val"]').fill('Thousand Oaks, California')
  await boss.locator('.ce-popover [data-ce-save]').click()
  await boss.waitForSelector('.ce-popover', { state: 'detached' })
  saved = await copyDoc()
  assert.equal(saved.copy['projects.0.year'], '2027', 'concurrent edit preserved by re-read')
  assert.equal(saved.copy['about.facts.1.value'], 'Thousand Oaks, California', 'new edit also saved')

  // History cap of 20 changes per key
  await db.doc('sites/main/config/copyHistory').set({
    history: {
      ...(await historyDoc()).history,
      'about.facts.1.value': Array.from({ length: 20 }, (_, i) => ({ value: `v${i}`, at: 1700000000000 + i })),
    },
  })
  await boss.locator('#panel-body [data-copy-key="about.facts.1.value"]').click()
  await boss.waitForSelector('.ce-popover [name="val"]')
  await boss.locator('.ce-popover [name="val"]').fill('Thousand Oaks, CA (latest)')
  await boss.locator('.ce-popover [data-ce-save]').click()
  await boss.waitForSelector('.ce-popover', { state: 'detached' })
  hist = await historyDoc()
  assert.equal(hist.history['about.facts.1.value'].length, 20, 'history stays capped at 20 changes per key')
  assert.equal(hist.history['about.facts.1.value'][0].value, 'Thousand Oaks, California', 'newest previous value sits first')

  // Night mode edit screenshot
  await boss.evaluate(() => document.body.classList.add('night'))
  await boss.waitForTimeout(250)
  await boss.screenshot({ path: `${SHOTS}/edit-about-desktop-night.jpg`, type: 'jpeg', quality: 88 })
  await boss.evaluate(() => document.body.classList.remove('night'))

  // Open Words tab from edit mode bar "all keys" button
  await boss.locator('[data-ce-words]').click()
  await boss.waitForSelector('#as-panel-words:not([hidden]) .cw-row')
  await boss.locator('[data-cw-search]').fill('cottage.words.records')
  await boss.waitForSelector('[data-cw-key="cottage.words.records"]')
  await boss.locator('[data-cw-search]').fill('')
  await boss.locator('[data-cw-filter="edited"]').click()
  assert.ok(await boss.locator('.cw-row').count() >= 3, 'edited filter lists edited keys')
  await boss.screenshot({ path: `${SHOTS}/words-tab-desktop-day.jpg`, type: 'jpeg', quality: 88 })

  // Revert about.facts.0.value from Words tab
  await boss.locator('[data-cw-revert="about.facts.0.value"]').click()
  await boss.waitForFunction(() => !document.querySelector('[data-cw-key="about.facts.0.value"]'))
  saved = await copyDoc()
  assert.equal('about.facts.0.value' in saved.copy, false, 'reverted key deleted from config/copy')
  // Close overlay and confirm DOM reverted to original
  await boss.locator('[data-as-close]').click()
  await boss.waitForSelector('dialog.as-dialog', { state: 'detached' })
  assert.equal(await boss.locator('#panel-body [data-copy-key="about.facts.0.value"]').textContent(), 'San Luis Obispo, CA')

  // XSS payloads in short text: panel heading + map cartouche SVG
  await boss.evaluate(async () => {
    const { saveCopyChange } = await import('/src/shared/copyOverrides.ts')
    await saveCopyChange('labels.about.title', '<script>window.__xss=9</script>')
    await saveCopyChange('mapLabels.places.about.name', '<img src=x onerror="window.__xss=10">')
  })
  await boss.waitForFunction(() => document.querySelector('#panel-title')?.textContent === '<script>window.__xss=9</script>')
  assert.equal(await boss.evaluate(() => window.__xss), undefined, 'XSS in panel heading neutralized')
  await boss.locator('[data-ce-done]').click()
  await boss.goto(`${ORIGIN}/?skip&time=day#/map`)
  await boss.waitForSelector('#map.shown .mp-label-text[data-copy-key="mapLabels.places.about.name"]')
  const mapText = await boss.locator('.mp-big .mp-label-text[data-copy-key="mapLabels.places.about.name"]').textContent()
  assert.equal(mapText, '<IMG SRC=X ONERROR="WINDOW.__XSS=10">', 'XSS in map label rendered harmlessly')
  assert.equal(await boss.evaluate(() => window.__xss), undefined, 'XSS in map label did not execute')

  // Phone edit mode screenshot (with clean copy — restore the XSS title after asserting it, before shooting phone)
  await boss.evaluate(async () => {
    const { saveCopyChange } = await import('/src/shared/copyOverrides.ts')
    await saveCopyChange('labels.about.title', null)
    await saveCopyChange('mapLabels.places.about.name', null)
    await saveCopyChange('about.intro', 'Hi! I am **Matthew**, building worlds on this floating island.')
  })
  const phone = await pageFor({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await phone.goto(`${ORIGIN}/account/`)
  await login(phone, 'boss')
  await phone.waitForSelector('#cottage-admin-card:not([hidden])')
  await phone.goto(`${ORIGIN}/?skip&time=day#/about`)
  await waitIsland(phone)
  await phone.waitForSelector('#panel.open [data-copy-key="about.facts.0.value"]')
  await phone.waitForFunction(() => !document.querySelector('#toggle-copy-edit')?.hidden, undefined, { timeout: 10000 })
  await phone.locator('#menu-btn').click()
  await phone.locator('#toggle-copy-edit').click()
  await phone.waitForSelector('body.copy-edit-mode .ce-bar')
  await phone.screenshot({ path: `${SHOTS}/edit-about-phone-day.jpg`, type: 'jpeg', quality: 88 })
  await phone.locator('#panel-body [data-copy-key="about.facts.0.value"]').click()
  await phone.waitForSelector('.ce-popover [name="val"]')
  await phone.screenshot({ path: `${SHOTS}/popover-short-phone-day.jpg`, type: 'jpeg', quality: 88 })
  await phone.keyboard.press('Escape')
  await phone.locator('[data-ce-words]').click()
  await phone.waitForSelector('#as-panel-words:not([hidden]) .cw-row')
  await phone.screenshot({ path: `${SHOTS}/words-tab-phone-day.jpg`, type: 'jpeg', quality: 88 })
  await phone.context().close()

  // Re-apply XSS test payloads for the signed-out visitor verification pass
  await boss.evaluate(async () => {
    const { saveCopyChange } = await import('/src/shared/copyOverrides.ts')
    await saveCopyChange('labels.about.title', '<script>window.__xss=9</script>')
    await saveCopyChange('about.intro', 'Hello **island** and *friends*! [visit](https://example.com) [bad](javascript:alert(1)) <script>window.__xss=1</script><img src=x onerror="window.__xss=2">')
  })

  // Cottage edit mode check
  await boss.goto(`${ORIGIN}/cottage/`)
  await waitCottage(boss)
  await boss.waitForFunction(() => !document.querySelector('#cottage-toggle-copy-edit')?.hidden, undefined, { timeout: 10000 })
  await boss.locator('#cottage-menu-btn').click()
  await boss.locator('#cottage-toggle-copy-edit').click()
  await boss.waitForSelector('body.copy-edit-mode .ce-bar')
  await boss.evaluate(() => window.cottage.activate('desk'))
  await boss.waitForSelector('#card.open [data-copy-key="cottage.words.desk.note"]')
  await boss.locator('#card [data-copy-key="cottage.words.desk.note"]').click()
  await boss.waitForSelector('dialog.ce-dialog[open] textarea')
  await boss.locator('dialog.ce-dialog textarea').fill('A cozy desk with **warm light** and fresh notes.')
  await boss.locator('dialog.ce-dialog [data-ce-save]').click()
  await boss.waitForSelector('dialog.ce-dialog', { state: 'detached' })
  await boss.waitForFunction(() => document.querySelector('#card [data-copy-key="cottage.words.desk.note"] strong')?.textContent === 'warm light')
  await boss.screenshot({ path: `${SHOTS}/edit-cottage-desktop.jpg`, type: 'jpeg', quality: 88 })
  await boss.context().close()
  console.log('✓ admin inline, dialog, history cap, concurrent write, Words tab, XSS & cottage edits')

  // 4) Signed-out visitor sees all edits on #/about, #/simple, /cottage/, and from offline localStorage cache
  {
    const visitor = await pageFor()
    await visitor.goto(`${ORIGIN}/?skip&time=day#/about`)
    await waitIsland(visitor)
    await visitor.waitForFunction(() => document.querySelector('#panel-body [data-copy-key="about.intro"] strong')?.textContent === 'island')
    assert.equal(await visitor.locator('#panel-title').textContent(), '<script>window.__xss=9</script>')
    assert.equal(await visitor.locator('#panel-body [data-copy-key="about.facts.1.value"]').textContent(), 'Thousand Oaks, CA (latest)')
    assert.equal(await visitor.evaluate(() => window.__xss), undefined, 'visitor XSS check clean')

    const cache = await visitor.evaluate(() => JSON.parse(localStorage.getItem('ms-copy-v1') || 'null'))
    assert.ok(cache && cache.schema === 1 && cache.version > 0 && cache.copy['about.intro'], 'localStorage cache populated with version')

    // Simple page reflects edits too
    await visitor.goto(`${ORIGIN}/#/simple`)
    await visitor.waitForSelector('#simple:not(.hidden) [data-copy-key="about.intro"] strong')
    assert.equal(await visitor.locator('#simple [data-copy-key="about.intro"] strong').textContent(), 'island')
    assert.equal(await visitor.locator('#simple script, #simple img[src="x"]').count(), 0, 'simple page escapes HTML')
    assert.equal(await visitor.evaluate(() => window.__xss), undefined, 'simple page XSS clean')

    // Offline reload still shows cached edited words immediately
    await visitor.route('**/documents/sites/main/config**', (route) => route.abort())
    await visitor.goto(`${ORIGIN}/?skip&time=day#/about`)
    await waitIsland(visitor)
    await visitor.waitForSelector('#panel.open [data-copy-key="about.intro"] strong')
    assert.equal(await visitor.locator('#panel-body [data-copy-key="about.facts.1.value"]').textContent(), 'Thousand Oaks, CA (latest)', 'cache serves edited words offline')
    await visitor.unroute('**/documents/sites/main/config**')

    // Cottage reflects edited desk note for signed-out visitor
    await visitor.goto(`${ORIGIN}/cottage/?open=desk`)
    await waitCottage(visitor)
    await visitor.waitForSelector('#card.open [data-copy-key="cottage.words.desk.note"] strong')
    assert.equal(await visitor.locator('#card [data-copy-key="cottage.words.desk.note"] strong').textContent(), 'warm light')
    await visitor.context().close()
    console.log('✓ signed-out visitor + simple page + offline cache + cottage')
  }

  assert.deepEqual(errors, [], `unexpected errors:\n${errors.join('\n')}`)
  console.log('ALL ADMIN COPY TESTS PASSED')
} finally {
  await browser.close()
  await server.close()
}
