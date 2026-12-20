// Run: npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-avatar --only auth,firestore "node scripts/test-avatar.mjs"
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { getFirestore as adminDb } from 'firebase-admin/firestore'

const projectId = 'demo-avatar'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'run only through the isolated demo emulator')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
Object.assign(process.env, {
  FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_API_KEY: 'demo-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:avatar',
  VITE_FIRESTORE_NAMESPACE: 'main',
  VITE_USE_FIREBASE_EMULATOR: '1',
})

const PORT = 4870
const ORIGIN = `http://127.0.0.1:${PORT}`
const googlePhoto = 'https://example.com/alice-google.png'
const legacyPhoto = 'https://example.com/legacy-cat.png'

const admin = adminApp({ projectId }, 'avatar-test')
const db = adminDb(admin)
const auth = adminAuth(admin)

await auth.createUser({ uid: 'alice', displayName: 'Alice', photoURL: googlePhoto })
await auth.createUser({ uid: 'bob', displayName: 'Bob' })
await auth.createUser({ uid: 'legacy', displayName: 'Legacy Visitor' })
await auth.createUser({ uid: 'limiter', displayName: 'Limiter' })
await auth.createUser({ uid: 'boss', displayName: 'Boss' })
await auth.setCustomUserClaims('boss', { admin: true })

// Seed legacy link avatar.
await db.doc('sites/main/users/legacy').set({
  uid: 'legacy',
  displayName: 'Legacy Visitor',
  avatarURL: legacyPhoto,
  role: 'user',
  customProfile: true,
})

const server = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })

async function login(page, uid) {
  const customToken = await auth.createCustomToken(uid)
  return page.evaluate(async (t) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    const cred = await signInWithCustomToken(getFirebaseAuth(), t)
    return cred.user.getIdToken()
  }, customToken)
}

async function waitForIsland(page) {
  await page.waitForFunction(
    () => window.exp && document.querySelector('#loader')?.classList.contains('gone') && !document.querySelector('#hud')?.classList.contains('hidden'),
    undefined,
    { timeout: 45_000 },
  )
}

async function makeSamplePngBuffer(page) {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 960
    c.height = 640
    const ctx = c.getContext('2d')
    const sky = ctx.createLinearGradient(0, 0, 0, 640)
    sky.addColorStop(0, '#5a99c8')
    sky.addColorStop(0.58, '#b8ddf2')
    sky.addColorStop(0.75, '#f6d7a8')
    sky.addColorStop(1, '#7ea87b')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 960, 640)
    // Soft clouds
    ctx.fillStyle = 'rgba(255,252,244,0.92)'
    for (const [x, y, r] of [[210, 170, 52], [255, 160, 64], [310, 175, 48], [670, 130, 44], [715, 122, 54], [755, 138, 38]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    }
    // Warm sun
    ctx.fillStyle = '#ffe59c'
    ctx.beginPath(); ctx.arc(480, 270, 82, 0, Math.PI * 2); ctx.fill()
    // Rolling hills
    ctx.fillStyle = '#6da076'
    ctx.beginPath(); ctx.moveTo(0, 460); ctx.quadraticCurveTo(260, 340, 540, 450); ctx.quadraticCurveTo(760, 370, 960, 430); ctx.lineTo(960, 640); ctx.lineTo(0, 640); ctx.closePath(); ctx.fill()
    ctx.fillStyle = '#4f805e'
    ctx.beginPath(); ctx.moveTo(0, 510); ctx.quadraticCurveTo(320, 410, 640, 520); ctx.quadraticCurveTo(820, 460, 960, 495); ctx.lineTo(960, 640); ctx.lineTo(0, 640); ctx.closePath(); ctx.fill()
    // Cute cottage silhouette
    ctx.fillStyle = '#fff5e4'
    ctx.fillRect(425, 365, 110, 86)
    ctx.fillStyle = '#c8644f'
    ctx.beginPath(); ctx.moveTo(405, 372); ctx.lineTo(480, 310); ctx.lineTo(555, 372); ctx.closePath(); ctx.fill()
    ctx.fillStyle = '#6b4737'
    ctx.fillRect(466, 405, 28, 46)
    ctx.fillStyle = '#ffd57a'
    ctx.fillRect(438, 386, 20, 20)
    ctx.fillRect(502, 386, 20, 20)
    // Cherry blossom branch corner
    ctx.fillStyle = '#f4b5c8'
    for (const [x, y, r] of [[80, 80, 36], [135, 65, 28], [160, 120, 22], [890, 95, 30], [835, 65, 24]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    }
    return c.toDataURL('image/png')
  })
  return Buffer.from(dataUrl.split(',')[1], 'base64')
}

async function stitchRow(page, panels, outPath) {
  await page.evaluate(async ({ panels }) => {
    const imgs = await Promise.all(panels.map((p) => new Promise((res, rej) => {
      const i = new Image()
      i.onload = () => res({ i, label: p.label })
      i.onerror = rej
      i.src = p.dataUrl
    })))
    const gap = 16
    const labelH = 32
    const cellW = Math.max(...imgs.map((x) => x.i.width))
    const cellH = Math.max(...imgs.map((x) => x.i.height))
    const c = document.createElement('canvas')
    c.width = cellW * imgs.length + gap * (imgs.length + 1)
    c.height = cellH + labelH + gap * 2
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#1b2030'
    ctx.fillRect(0, 0, c.width, c.height)
    imgs.forEach(({ i, label }, idx) => {
      const x = gap + idx * (cellW + gap)
      ctx.fillStyle = '#f4ecd9'
      ctx.font = '600 18px system-ui, sans-serif'
      ctx.fillText(label, x + 4, gap + 22)
      ctx.drawImage(i, x + Math.round((cellW - i.width) / 2), gap + labelH)
    })
    window.__stitched = c.toDataURL('image/jpeg', 0.88)
  }, { panels })
  const dataUrl = await page.evaluate(() => window.__stitched)
  const fs = await import('node:fs/promises')
  await fs.writeFile(outPath, Buffer.from(dataUrl.split(',')[1], 'base64'))
}

function buildAnimatedWebp() {
  const vp8x = Buffer.alloc(10)
  vp8x[0] = 0x02 // ANIM bit
  vp8x.writeUIntLE(15, 4, 3)
  vp8x.writeUIntLE(15, 7, 3)
  const riff = Buffer.alloc(12 + 8 + vp8x.length)
  riff.write('RIFF', 0, 'ascii')
  riff.writeUInt32LE(riff.length - 8, 4)
  riff.write('WEBP', 8, 'ascii')
  riff.write('VP8X', 12, 'ascii')
  riff.writeUInt32LE(vp8x.length, 16)
  vp8x.copy(riff, 20)
  return riff
}

function appendChunk(webp, id, payload) {
  const pad = payload.length & 1
  const chunk = Buffer.alloc(8 + payload.length + pad)
  chunk.write(id, 0, 'ascii')
  chunk.writeUInt32LE(payload.length, 4)
  payload.copy(chunk, 8)
  const merged = Buffer.concat([webp, chunk])
  merged.writeUInt32LE(merged.length - 8, 4)
  return merged
}

const errors = []
const consoleErrors = []
const trackErrors = (page) => {
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text()
      // Ignore expected 4xx responses from intentionally negative tests if browser logs them.
      if (!/Failed to load resource.*status of (400|401|403|404|413|415|429)/.test(txt)) {
        consoleErrors.push(txt)
      }
    }
  })
}

try {
  await mkdir('roadmap/img', { recursive: true })
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  trackErrors(page)

  // 1. Open island overlay, sign in as Alice, confirm link field is removed.
  await page.goto(`${ORIGIN}/?skip&q=low&time=day`)
  await waitForIsland(page)
  const aliceToken = await login(page, 'alice')
  await page.locator('#menu-btn').click()
  await page.locator('#menu a[href="#/account"]').click()
  await page.locator('dialog[data-account-settings-overlay][open]').waitFor()
  await page.waitForSelector('#profile-card:not([hidden])')
  assert.equal(await page.locator('#profile-url').count(), 0, 'image link input must be removed')
  assert.equal(await page.locator('#profile-upload-btn').isVisible(), true)

  // Verify updateMyProfile refuses new external links directly.
  const linkErr = await page.evaluate(async () => {
    const { updateMyProfile } = await import('/src/shared/auth.ts')
    try {
      await updateMyProfile({ displayName: 'Alice', avatarURL: 'https://evil.example/new.png' })
      return ''
    } catch (err) {
      return err instanceof Error ? err.message : String(err)
    }
  })
  assert.match(linkErr, /upload/i, 'new https:// avatar links must be refused by updateMyProfile')

  // 2. Upload sample landscape PNG -> circle editor opens -> interact via drag, wheel, slider, keyboard.
  const samplePng = await makeSamplePngBuffer(page)
  await page.setInputFiles('#profile-file', { name: 'island-sun.png', mimeType: 'image/png', buffer: samplePng })
  await page.locator('#avatar-crop-dialog[open]').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement?.className), 'av-canvas')
  assert.equal(await page.getAttribute('#av-zoom', 'min'), '1')

  // Verify 3 preview canvases have rendered content.
  const previewPixels = await page.evaluate(() =>
    [...document.querySelectorAll('[data-av-preview]')].map((c) => {
      const d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data
      return { size: c.dataset.avPreview, alpha: d[3], r: d[0], g: d[1], b: d[2] }
    }),
  )
  assert.equal(previewPixels.length, 3)
  assert.deepEqual(previewPixels.map((p) => p.size), ['64', '44', '28'])
  for (const p of previewPixels) assert.ok(p.alpha > 200, `preview ${p.size}px must be painted`)

  // Drag + keyboard + slider + wheel checks.
  const stageBox = await page.locator('.av-canvas').boundingBox()
  await page.mouse.move(stageBox.x + stageBox.width / 2, stageBox.y + stageBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(stageBox.x + stageBox.width / 2 + 36, stageBox.y + stageBox.height / 2, { steps: 4 })
  await page.mouse.up()
  await page.keyboard.press('+')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  const zoomAfterPlus = Number(await page.inputValue('#av-zoom'))
  assert.ok(zoomAfterPlus > 1.05, `expected + key to zoom in, got ${zoomAfterPlus}`)
  await page.mouse.move(stageBox.x + stageBox.width / 2, stageBox.y + stageBox.height / 2)
  await page.mouse.wheel(0, -180)
  await page.waitForTimeout(80)
  const zoomAfterWheel = Number(await page.inputValue('#av-zoom'))
  assert.ok(zoomAfterWheel > zoomAfterPlus, 'expected wheel up to zoom in further')
  await page.keyboard.press('0')
  await page.waitForTimeout(50)
  assert.equal(Number(await page.inputValue('#av-zoom')), 1)
  await page.locator('#av-zoom').fill('1.35')
  await page.locator('#av-zoom').dispatchEvent('input')
  await page.waitForTimeout(80)

  // Capture desktop day screenshot of editor + profile card background.
  const deskDayShot = (await page.screenshot({ type: 'png' })).toString('base64')
  const deskDayUrl = `data:image/png;base64,${deskDayShot}`

  // Capture desktop night screenshot.
  await page.evaluate(() => document.body.classList.add('night'))
  await page.waitForTimeout(100)
  const deskNightShot = (await page.screenshot({ type: 'png' })).toString('base64')
  const deskNightUrl = `data:image/png;base64,${deskNightShot}`
  await page.evaluate(() => document.body.classList.remove('night'))

  // Capture phone day & night screenshots.
  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const phonePage = await phoneCtx.newPage()
  trackErrors(phonePage)
  await phonePage.goto(`${ORIGIN}/?skip&q=low&time=day`)
  await waitForIsland(phonePage)
  await login(phonePage, 'alice')
  await phonePage.locator('#menu-btn').click()
  await phonePage.locator('#menu a[href="#/account"]').click()
  await phonePage.locator('#profile-card:not([hidden])').waitFor()
  await phonePage.setInputFiles('#profile-file', { name: 'island-sun.png', mimeType: 'image/png', buffer: samplePng })
  await phonePage.locator('#avatar-crop-dialog[open]').waitFor()
  await phonePage.locator('#av-zoom').fill('1.25')
  await phonePage.locator('#av-zoom').dispatchEvent('input')
  await phonePage.waitForTimeout(80)
  const phoneDayOverflow = await phonePage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
  assert.equal(phoneDayOverflow, false, 'phone editor must not overflow horizontally')
  const phoneDayUrl = `data:image/png;base64,${(await phonePage.screenshot({ type: 'png' })).toString('base64')}`
  await phonePage.evaluate(() => document.body.classList.add('night'))
  await phonePage.waitForTimeout(100)
  const phoneNightUrl = `data:image/png;base64,${(await phonePage.screenshot({ type: 'png' })).toString('base64')}`
  await phoneCtx.close()

  // Save the editor screenshots as two compact sheets (desktop + phone).
  const uploadShotPage = await context.newPage()
  await stitchRow(uploadShotPage, [
    { label: 'Desktop · day (island overlay)', dataUrl: deskDayUrl },
    { label: 'Desktop · night (island overlay)', dataUrl: deskNightUrl },
  ], 'roadmap/img/110-editor-desktop.jpg')
  await stitchRow(uploadShotPage, [
    { label: 'Phone · day (390×844)', dataUrl: phoneDayUrl },
    { label: 'Phone · night (390×844)', dataUrl: phoneNightUrl },
  ], 'roadmap/img/110-editor-phone.jpg')
  await uploadShotPage.close()

  // 3. Save picture -> verify WebP, Firestore, immutable caching, and 304/stale behavior.
  await page.click('[data-av-save]')
  await page.locator('#avatar-crop-dialog').waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.querySelector('#profile-status')?.textContent === 'Picture saved.')
  const aliceUser = (await db.doc('sites/main/users/alice').get()).data()
  assert.match(aliceUser.avatarURL, /^\/api\/avatar\?uid=alice&v=[a-f0-9]{16}$/)
  assert.equal(aliceUser.customProfile, true)

  const aliceAvatarDoc = (await db.doc('sites/main/avatars/alice').get()).data()
  assert.ok(aliceAvatarDoc, 'avatar doc must exist in Firestore')
  assert.equal(aliceAvatarDoc.contentType, 'image/webp')
  assert.equal(aliceAvatarDoc.width, 512)
  assert.equal(aliceAvatarDoc.height, 512)
  assert.ok(aliceAvatarDoc.size > 100 && aliceAvatarDoc.size <= 60 * 1024, `expected <= 60 KB, got ${aliceAvatarDoc.size} bytes`)
  const storedBytes = Buffer.isBuffer(aliceAvatarDoc.bytes) ? aliceAvatarDoc.bytes : Buffer.from(aliceAvatarDoc.bytes)
  assert.equal(storedBytes.toString('ascii', 0, 4), 'RIFF')
  assert.equal(storedBytes.toString('ascii', 8, 12), 'WEBP')

  const exactRes = await fetch(`${ORIGIN}${aliceUser.avatarURL}`)
  assert.equal(exactRes.status, 200)
  assert.equal(exactRes.headers.get('content-type'), 'image/webp')
  assert.equal(exactRes.headers.get('cache-control'), 'public, max-age=31536000, immutable')
  assert.equal(exactRes.headers.get('x-content-type-options'), 'nosniff')
  const etag = exactRes.headers.get('etag')
  assert.equal(etag, `"${aliceAvatarDoc.hash}"`)
  assert.deepEqual(Buffer.from(await exactRes.arrayBuffer()), storedBytes)

  const notModRes = await fetch(`${ORIGIN}${aliceUser.avatarURL}`, { headers: { 'If-None-Match': etag } })
  assert.equal(notModRes.status, 304)

  const staleRes = await fetch(`${ORIGIN}/api/avatar?uid=alice&v=0000000000000000`)
  assert.equal(staleRes.status, 200)
  assert.equal(staleRes.headers.get('cache-control'), 'public, max-age=60')

  // Verify live display inside auth widget strip, island profile bubble, and leaderboard API.
  const authAvatarLoaded = await page.evaluate(async () => {
    const img = document.querySelector('.ms-auth-avatar')
    if (!img) return false
    if (!img.complete) await new Promise((r) => { img.onload = r; img.onerror = r })
    return img.naturalWidth === 512 && img.getAttribute('src')?.startsWith('/api/avatar?uid=alice&v=')
  })
  assert.equal(authAvatarLoaded, true, 'auth strip must display uploaded 512px avatar')

  // Save a quick shot of the profile card itself showing the uploaded avatar + upload controls.
  await page.locator('#profile-card').scrollIntoViewIfNeeded()
  await page.waitForTimeout(60)
  const cardDayUrl = `data:image/png;base64,${(await page.screenshot({ type: 'png' })).toString('base64')}`
  await page.evaluate(() => document.body.classList.add('night'))
  await page.waitForTimeout(80)
  const cardNightUrl = `data:image/png;base64,${(await page.screenshot({ type: 'png' })).toString('base64')}`
  await page.evaluate(() => document.body.classList.remove('night'))
  const cardShotPage = await context.newPage()
  await stitchRow(cardShotPage, [
    { label: 'Profile card · day (saved avatar)', dataUrl: cardDayUrl },
    { label: 'Profile card · night (saved avatar)', dataUrl: cardNightUrl },
  ], 'roadmap/img/110-profile-card.jpg')
  await cardShotPage.close()

  // Close overlay to inspect island bubble + also check drag & drop and paste first.
  await page.evaluate(async () => {
    const drop = document.querySelector('#profile-dropzone')
    const c = document.createElement('canvas')
    c.width = 120; c.height = 120
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#79b8b0'; ctx.fillRect(0, 0, 120, 120)
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'))
    const file = new File([blob], 'dropped.png', { type: 'image/png' })
    const dt = new DataTransfer()
    dt.items.add(file)
    drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
  })
  await page.locator('#avatar-crop-dialog[open]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#avatar-crop-dialog').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('dialog[data-account-settings-overlay][open]').count(), 1, 'Escape closes only crop dialog')
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'profile-upload-btn')

  // Test paste opens editor.
  await page.evaluate(async () => {
    const c = document.createElement('canvas')
    c.width = 80; c.height = 80
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#e88a6a'; ctx.fillRect(0, 0, 80, 80)
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'))
    const file = new File([blob], 'pasted.png', { type: 'image/png' })
    const dt = new DataTransfer()
    dt.items.add(file)
    document.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }))
  })
  await page.locator('#avatar-crop-dialog[open]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#avatar-crop-dialog').waitFor({ state: 'hidden' })

  // Non-image & >10MB rejection in UI.
  await page.setInputFiles('#profile-file', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') })
  await page.waitForFunction(() => /image file/i.test(document.querySelector('#profile-status')?.textContent ?? ''))
  await page.evaluate(async () => {
    const drop = document.querySelector('#profile-dropzone')
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 5)], 'huge.png', { type: 'image/png' })
    const dt = new DataTransfer()
    dt.items.add(big)
    drop.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
  })
  await page.waitForFunction(() => /10 MB/i.test(document.querySelector('#profile-status')?.textContent ?? ''))

  // Test "use my Google photo" and "remove picture" draft previews (without saving over Alice's uploaded avatar).
  await page.click('#profile-use-google-photo')
  assert.equal(await page.locator('#profile-preview img').getAttribute('src'), googlePhoto)
  await page.click('#profile-remove-photo')
  assert.equal(await page.locator('#profile-preview img').count(), 0)
  assert.equal(await page.locator('#profile-preview .acc-initial').textContent(), 'A')

  await page.keyboard.press('Escape')
  await page.locator('dialog[data-account-settings-overlay]').waitFor({ state: 'detached' })

  const bubbleLoaded = await page.evaluate(async () => {
    const img = document.querySelector('.island-profile-bubble img')
    if (!img) return false
    if (!img.complete) await new Promise((r) => { img.onload = r; img.onerror = r })
    return img.naturalWidth === 512 && img.getAttribute('src')?.startsWith('/api/avatar?uid=alice&v=')
  })
  assert.equal(bubbleLoaded, true, 'island bubble must display uploaded 512px avatar')

  // Leaderboard API returns Alice's uploaded avatar URL (seed after Alice's initial save load, which syncs blank scores).
  await db.doc('sites/main/leaderboards/alice').set({ starlights: 42 })
  const lbRes = await fetch(`${ORIGIN}/api/leaderboard?board=starlights`)
  assert.equal(lbRes.status, 200)
  const lbJson = await lbRes.json()
  assert.equal(lbJson.rows.find((r) => r.displayName === 'Alice')?.avatarURL, aliceUser.avatarURL)

  // Cottage chat displays uploaded avatar in composer and message history.
  await db.collection('sites/main/chatMessages').add({
    text: 'hello with my new picture',
    authorId: 'alice',
    authorName: 'Alice',
    authorAvatarURL: aliceUser.avatarURL,
    createdAt: new Date(),
  })
  await page.goto(`${ORIGIN}/cottage/?skip`)
  await page.waitForSelector('.fs-me img', { state: 'attached', timeout: 25_000 })
  await page.evaluate(() => {
    const toggle = document.querySelector('#fireside-toggle, .fs-tab, [aria-controls="fireside-panel"]')
    if (toggle && document.querySelector('#fireside-panel')?.getBoundingClientRect().width === 0) toggle.click()
  })
  await page.waitForSelector('.fs-msg .fs-avatar img', { state: 'attached', timeout: 15_000 })
  const cottageAvatarOk = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('.fs-me img, .fs-msg .fs-avatar img')]
    if (imgs.length < 2) return false
    await Promise.all(imgs.map((img) => {
      img.loading = 'eager'
      return img.complete && img.naturalWidth > 0 ? null : new Promise((r) => { img.onload = r; img.onerror = r })
    }))
    return imgs.every((img) => img.naturalWidth === 512 && img.getAttribute('src')?.startsWith('/api/avatar?uid=alice&v='))
  })
  assert.equal(cottageAvatarOk, true, 'cottage chat composer & message row must show uploaded avatar')

  // Forum comment displays uploaded avatar (admin passes gate in task 52).
  await db.doc('sites/main/communityPosts/p1').set({
    title: 'Avatar check',
    body: 'Testing uploaded avatars.',
    board: 'general',
    pinned: false,
    imageURL: null,
    authorId: 'alice',
    authorName: 'Alice',
    authorAvatarURL: aliceUser.avatarURL,
    voteCount: 0,
    commentCount: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  })
  await db.doc('sites/main/communityPosts/p1/comments/c1').set({
    postId: 'p1',
    parentId: null,
    authorId: 'alice',
    authorName: 'Alice',
    authorAvatarURL: aliceUser.avatarURL,
    content: 'hi from the forum!',
    createdAt: new Date(),
  })
  await page.goto(`${ORIGIN}/forum/#/t/p1`)
  await login(page, 'boss')
  await page.waitForSelector('.bbs-comment-meta img', { timeout: 20_000 })
  const forumAvatarOk = await page.evaluate(async () => {
    const img = document.querySelector('.bbs-comment-meta img')
    if (!img) return false
    if (!img.complete) await new Promise((r) => { img.onload = r; img.onerror = r })
    return img.naturalWidth === 512 && img.getAttribute('src')?.startsWith('/api/avatar?uid=alice&v=')
  })
  assert.equal(forumAvatarOk, true, 'forum comment must display uploaded avatar')

  // 4. Legacy link avatar continues working & renaming keeps it intact, while changing to a new link fails.
  await page.evaluate(async () => (await import('/src/shared/auth.ts')).signOutAccount())
  await page.goto(`${ORIGIN}/account/`)
  await login(page, 'legacy')
  await page.waitForSelector('#profile-card:not([hidden])')
  assert.equal(await page.locator('#profile-preview img').getAttribute('src'), legacyPhoto)
  await page.fill('#profile-name', 'Legacy Renamed')
  await page.click('#profile-save')
  await page.waitForFunction(() => document.querySelector('#profile-status')?.textContent?.startsWith('Saved'))
  assert.equal((await db.doc('sites/main/users/legacy').get()).data().avatarURL, legacyPhoto)

  // 5. Direct API validation & security tests (auth, cross-uid, bad types, bad chunks, oversized).
  const bobToken = await login(page, 'bob')
  assert.equal((await fetch(`${ORIGIN}/api/avatar`, { method: 'POST', headers: { 'Content-Type': 'image/webp' }, body: storedBytes })).status, 401)
  assert.equal((await fetch(`${ORIGIN}/api/avatar?uid=alice`, { method: 'POST', headers: { Authorization: `Bearer ${bobToken}`, 'Content-Type': 'image/webp' }, body: storedBytes })).status, 403)
  assert.equal((await fetch(`${ORIGIN}/api/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${bobToken}`, 'X-Avatar-Uid': 'alice', 'Content-Type': 'image/webp' }, body: storedBytes })).status, 403)
  assert.equal((await fetch(`${ORIGIN}/api/avatar?uid=alice`, { method: 'DELETE', headers: { Authorization: `Bearer ${bobToken}` } })).status, 403)
  assert.equal((await fetch(`${ORIGIN}/api/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${bobToken}`, 'Content-Type': 'image/svg+xml' }, body: '<svg/>' })).status, 415)
  assert.equal((await fetch(`${ORIGIN}/api/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${bobToken}`, 'Content-Type': 'image/webp' }, body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>') })).status, 415)
  assert.equal((await fetch(`${ORIGIN}/api/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${bobToken}`, 'Content-Type': 'image/webp' }, body: storedBytes.subarray(0, storedBytes.length - 5) })).status, 400)
  assert.equal((await fetch(`${ORIGIN}/api/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${bobToken}`, 'Content-Type': 'image/webp' }, body: Buffer.alloc(120 * 1024 + 1, 0) })).status, 413)
  assert.equal((await fetch(`${ORIGIN}/api/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${bobToken}`, 'Content-Type': 'image/webp' }, body: buildAnimatedWebp() })).status, 415)
  assert.equal((await fetch(`${ORIGIN}/api/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${bobToken}`, 'Content-Type': 'image/webp' }, body: appendChunk(storedBytes, 'EXIF', Buffer.from('gps-secret')) })).status, 400)
  assert.equal((await fetch(`${ORIGIN}/api/avatar?uid=../secret`)).status, 400)

  // 6. Rate limit test (10/day rolling limit, persists across DELETE /api/avatar).
  const limiterToken = await login(page, 'limiter')
  for (let i = 0; i < 10; i++) {
    const r = await fetch(`${ORIGIN}/api/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${limiterToken}`, 'Content-Type': 'image/webp' },
      body: storedBytes,
    })
    assert.equal(r.status, 200, `upload #${i + 1} should succeed`)
  }
  const delRes = await fetch(`${ORIGIN}/api/avatar`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${limiterToken}` },
  })
  assert.equal(delRes.status, 200)
  const overRes = await fetch(`${ORIGIN}/api/avatar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${limiterToken}`, 'Content-Type': 'image/webp' },
    body: storedBytes,
  })
  assert.equal(overRes.status, 429, '11th upload within 24 hours must be rate limited even after DELETE')
  assert.ok(Number(overRes.headers.get('retry-after')) >= 1)

  // 7. Account deletion removes avatar bytes and limit doc.
  const delAccountRes = await fetch(`${ORIGIN}/api/save`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${aliceToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'delete' }),
  })
  assert.equal(delAccountRes.status, 200)
  assert.equal((await fetch(`${ORIGIN}${aliceUser.avatarURL}`)).status, 404)
  assert.equal((await db.doc('sites/main/avatars/alice').get()).exists, false)
  assert.equal((await db.doc('sites/main/avatarLimits/alice').get()).exists, false)

  assert.deepEqual(errors, [])
  assert.deepEqual(consoleErrors, [])
  console.log(`avatar: all checks passed (stored ${aliceAvatarDoc.size} bytes WebP 512×512)`)
} finally {
  await browser.close()
  await server.close()
  await deleteAdminApp(admin)
}
