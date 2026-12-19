import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'
import { preview } from 'vite'

const ROOT = path.resolve(import.meta.dirname, '..')
const SHOT_DIR = path.join(ROOT, 'roadmap', 'img')
const SHOTS = process.argv.includes('--shots')
const LIVE_CHECK = process.argv.includes('--live')

const SEED_ITEMS = [
  { id: '4Yy93liFNV2sKMujdqZk', title: 'Sequoia National Park', note: 'Moro Rock! (not Morro Rock)', ratio: 1600 / 1067, src: '/photos/sequoia-1600.jpg', thumb: '/photos/sequoia-640.jpg' },
  { id: 'iiOb5Jkrkzxy9kR4uIPV', title: 'Big Sur', note: 'PC: Will Toll', ratio: 1067 / 1600, src: '/photos/big-sur-1600.jpg', thumb: '/photos/big-sur-640.jpg' },
  { id: 'p0xvEt6nV6Robv23r3jT', title: 'Montaña De Oro', note: 'Shafiq Amat', ratio: 1067 / 1600, src: '/photos/montana-de-oro-1600.jpg', thumb: '/photos/montana-de-oro-640.jpg' },
  { id: '1lt6KFdOSMCJA39pzgjD', title: 'Joshua Tree National Park', note: 'Theta Tau Winter 2026 Retreat :>', ratio: 1600 / 1067, src: '/photos/joshua-tree-1600.jpg', thumb: '/photos/joshua-tree-640.jpg' },
  { id: 'PjTBjt7hZs7KGkpnnE7U', title: 'Morro Rock', note: 'PC: Caden Upson', ratio: 1600 / 1066, src: '/photos/morro-rock-1600.jpg', thumb: '/photos/morro-rock-640.jpg' },
]

const UPLOAD_URL = 'https://firebasestorage.googleapis.com/v0/b/msweb-29031.firebasestorage.app/o/images%2Fphotography%2Fupload.jpg?alt=media'
const UPLOAD_BYTES = fs.readFileSync(path.join(ROOT, 'public/photos/morro-rock-640.jpg'))
/** Serves the upload the way Firebase Storage does: the picture, without Access-Control-Allow-Origin. */
async function serveUpload(route) {
  await route.fulfill({ status: 200, contentType: 'image/jpeg', body: UPLOAD_BYTES })
}

function makeDoc(id, order, title, note, imageURL, thumbURL, aspectRatio) {
  return {
    name: `projects/msweb-29031/databases/(default)/documents/sites/main/photography/${id}`,
    fields: {
      order: { integerValue: String(order) },
      title: { stringValue: title },
      description: { stringValue: note },
      alt: { stringValue: title },
      imageURL: { stringValue: imageURL },
      ...(thumbURL ? { thumbURL: { stringValue: thumbURL } } : {}),
      aspectRatio: { doubleValue: aspectRatio },
    },
  }
}

function makeRichCatalog(count = 12) {
  const extra = [
    ['extra-6', 'Golden Coast', 'Evening film scan', '/photos/morro-rock-1600.jpg', '/photos/morro-rock-640.jpg', 1.5],
    ['extra-7', 'Ridge Trail', 'Coastal fog rolling in', '/photos/big-sur-1600.jpg', '/photos/big-sur-640.jpg', 1067 / 1600],
    ['extra-8', 'Sierra Haze', 'Morning hike', '/photos/sequoia-1600.jpg', '/photos/sequoia-640.jpg', 1.5],
    ['extra-9', 'Desert Light', 'Late afternoon ride', '/photos/joshua-tree-1600.jpg', '/photos/joshua-tree-640.jpg', 1.5],
    ['extra-10', 'Sea Stack', 'Low tide at dusk', '/photos/montana-de-oro-1600.jpg', '/photos/montana-de-oro-640.jpg', 1067 / 1600],
    ['extra-11', 'High Pines', 'Overlook frame', '/photos/sequoia-1600.jpg', '/photos/sequoia-640.jpg', 1.5],
    // an upload: Firebase Storage, no thumbnail, and no CORS headers (a crossorigin request for it is refused)
    ['extra-12', 'Tide Pool Walk', 'Central Coast roll', UPLOAD_URL, '', 1.5],
  ]
  const docs = SEED_ITEMS.map((s, i) => makeDoc(s.id, i, s.title, s.note, s.src, s.thumb, s.ratio))
  for (let i = 5; i < count; i++) {
    const e = extra[(i - 5) % extra.length]
    const id = i < 12 ? e[0] : `wall-item-${i + 1}`
    docs.push(makeDoc(id, i, i < 12 ? e[1] : `Film Frame ${i + 1}`, e[2], e[3], e[4], e[5]))
  }
  return docs
}

function makeSvgCatalog(count = 90) {
  const palette = ['#d88c72', '#7ba9a8', '#8faf7e', '#b59bc4', '#dfc287', '#7f9cc4']
  return Array.from({ length: count }, (_, i) => {
    const portrait = i % 3 === 1
    const square = i % 5 === 0
    const ratio = square ? 1 : portrait ? 0.67 : 1.5
    const color = encodeURIComponent(palette[i % palette.length])
    const w = 160
    const h = Math.round(w / ratio)
    const svg = `/wall-svg/${i + 1}-${w}x${h}.svg?c=${color}`
    return makeDoc(`svg-${i + 1}`, i, `Roll Photo ${i + 1}`, `Test frame ${i + 1}`, svg, svg, ratio)
  })
}

async function attachSvgRoute(page) {
  await page.route('**/wall-svg/**', async (route) => {
    const url = new URL(route.request().url())
    const m = /(?:^|\/|-)(?:late-)?(\d+)-(\d+)x(\d+)\.svg/.exec(url.pathname)
    const label = m ? m[1] : '1'
    const w = m ? Number(m[2]) : 160
    const h = m ? Number(m[3]) : 120
    const color = url.searchParams.get('c') || '#8faf7e'
    if (url.pathname.includes('/late-')) {
      await new Promise((r) => setTimeout(r, 220))
    }
    await route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${color}"/><text x="50%" y="50%" font-family="sans-serif" font-size="24" fill="#fff" text-anchor="middle" dominant-baseline="central">#${label}</text></svg>`,
    })
  })
}

function attachConsoleWatch(page, label) {
  const issues = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      issues.push(`${label} console.${msg.type()}: ${msg.text()}`)
    }
  })
  page.on('pageerror', (err) => issues.push(`${label} pageerror: ${err.message}`))
  return issues
}

async function sendTouch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, radiusX: 4, radiusY: 4, force: 1, id: p.id ?? i })),
  })
}

async function waitForWallSettled(page) {
  await page.locator('.photo-wall:not([hidden]) .pw-card').first().waitFor()
  await page.waitForFunction(() => [...document.querySelectorAll('.pw-card')].every((c) => c.getAnimations().length === 0))
  await page.evaluate(() => Promise.all([...document.querySelectorAll('.pw-img-box img')].map((img) => {
    if (img.complete && img.naturalWidth > 0) return Promise.resolve()
    return new Promise((res) => { img.addEventListener('load', res, { once: true }); img.addEventListener('error', res, { once: true }) })
  })))
  await page.waitForTimeout(120)
}

async function checkLayoutGeometry(page, label) {
  return page.evaluate((ctx) => {
    const scroller = document.querySelector('.pw-scroll')
    const overflowX = scroller.scrollWidth - scroller.clientWidth
    if (overflowX > 1) throw new Error(`${ctx}: horizontal overflow ${overflowX}px`)
    const cards = [...document.querySelectorAll('.pw-card')]
    const rects = cards.map((c) => {
      const m = new DOMMatrixReadOnly(getComputedStyle(c).transform)
      return { idx: Number(c.dataset.photoIndex), x: m.m41, y: m.m42, w: c.offsetWidth, h: c.offsetHeight }
    })
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i], b = rects[j]
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
        if (overlapX > 2 && overlapY > 2) {
          throw new Error(`${ctx}: cards ${a.idx} and ${b.idx} overlap by ${overlapX.toFixed(1)}x${overlapY.toFixed(1)}px`)
        }
      }
    }
    const xs = [...new Set(rects.map((r) => Math.round(r.x / 4) * 4))]
    return { count: rects.length, cols: xs.length, overflowX }
  }, label)
}

async function makeSheet(browser, outPath, title, tiles, width, cols = 2) {
  const page = await browser.newPage({ viewport: { width, height: 100 } })
  const rows = Math.ceil(tiles.length / cols)
  const tileW = Math.floor((width - (cols + 1) * 20) / cols)
  const html = `<!doctype html><html><body style="margin:0;background:#181a24;color:#f4ecd9;font-family:system-ui,-apple-system,sans-serif;padding:18px 20px 24px">
    <h1 style="margin:0 0 14px;font-size:18px;font-weight:600;letter-spacing:.01em">${title}</h1>
    <div style="display:grid;grid-template-columns:repeat(${cols},${tileW}px);gap:18px 20px;align-items:start">
      ${tiles.map((t) => `<figure style="margin:0;background:#232736;border-radius:10px;overflow:hidden;border:1px solid rgba(255,255,255,.1)">
        <img src="data:image/jpeg;base64,${t.b64}" style="display:block;width:100%;height:auto" />
        <figcaption style="padding:8px 10px;font-size:13px;color:#e8e2d5">${t.caption}</figcaption>
      </figure>`).join('')}
    </div>
  </body></html>`
  await page.setContent(html)
  const h = await page.evaluate(() => Math.ceil(document.body.getBoundingClientRect().height))
  await page.setViewportSize({ width, height: Math.max(200, h) })
  await page.waitForTimeout(80)
  await page.screenshot({ path: outPath, type: 'jpeg', quality: 88, fullPage: true })
  await page.close()
  console.log('saved', path.relative(ROOT, outPath), `(${rows}x${cols})`)
}

async function run() {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: false }, logLevel: 'error' })
  const addr = server.httpServer.address()
  assert.ok(addr && typeof addr === 'object')
  const base = `http://127.0.0.1:${addr.port}`
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  // every context the test opens can fetch the fake upload
  const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options) => {
    const context = await newContext(options)
    await context.route('https://firebasestorage.googleapis.com/**', serveUpload)
    return context
  }
  const issues = []

  try {
    // 1. First load isolation: opening the island must NOT load photoWall or request pageSize=100
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await ctx.newPage()
      issues.push(...attachConsoleWatch(page, 'first-load'))
      const requests = []
      page.on('request', (req) => requests.push(req.url()))
      await page.route('https://firestore.googleapis.com/**', (route) => {
        const url = route.request().url()
        if (url.includes('pageSize=100')) return route.fulfill({ json: { documents: makeRichCatalog(12) } })
        return route.fulfill({ json: { documents: makeRichCatalog(5) } })
      })
      await page.goto(`${base}/?skip&q=low&time=day#/`)
      await page.waitForSelector('#hud:not(.hidden)')
      await page.waitForTimeout(600)
      assert.equal(requests.some((u) => u.includes('photoWall')), false, 'photoWall chunk must not load on island first load')
      assert.equal(requests.some((u) => u.includes('pageSize=100')), false, 'full catalog must not fetch on island first load')
      await ctx.close()
      console.log('PASS first-load isolation')
    }

    // 2. Desktop button placement, rich 12-photo wall, resize FLIP reflow strip, viewer round-trip, Back, Escape, Tab trap
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
      const page = await ctx.newPage()
      issues.push(...attachConsoleWatch(page, 'desktop'))
      await page.route('https://firestore.googleapis.com/**', (route) => {
        const url = route.request().url()
        if (url.includes('pageSize=100')) return route.fulfill({ json: { documents: makeRichCatalog(12) } })
        return route.fulfill({ json: { documents: makeRichCatalog(5) } })
      })
      await page.goto(`${base}/?skip&q=high&time=day#/creative/photography`)
      await page.locator('#panel.open [data-open-wall]').waitFor()
      await page.waitForTimeout(1000)

      // Check expand button placement: directly to the left of "← back to the grove", chip soft, no overlap with ×
      const btnMetrics = await page.evaluate(() => {
        const expand = document.querySelector('#panel [data-open-wall]').getBoundingClientRect()
        const back = document.querySelector('#panel .grove-back').getBoundingClientRect()
        const close = document.querySelector('#panel .panel-close').getBoundingClientRect()
        const expandCls = document.querySelector('#panel [data-open-wall]').className
        return {
          expandRight: expand.right,
          backLeft: back.left,
          expandCenterY: (expand.top + expand.bottom) / 2,
          backCenterY: (back.top + back.bottom) / 2,
          closeLeft: close.left,
          backRight: back.right,
          expandCls,
        }
      })
      assert.ok(btnMetrics.expandCls.includes('chip') && btnMetrics.expandCls.includes('soft'), 'expand button uses chip soft style')
      assert.ok(btnMetrics.expandRight <= btnMetrics.backLeft + 1, 'expand button sits to the left of back to the grove')
      assert.ok(Math.abs(btnMetrics.expandCenterY - btnMetrics.backCenterY) < 4, 'buttons align on one row at desktop')
      assert.ok(btnMetrics.backRight <= btnMetrics.closeLeft + 1, 'crumbs clear the panel close button')

      const desktopPanelDay = SHOTS ? (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') : null

      // Open the wall by clicking the expand button
      await page.locator('#panel [data-open-wall]').click()
      await waitForWallSettled(page)
      assert.equal(new URL(page.url()).hash, '#/creative/photography/all')
      assert.equal(await page.evaluate(() => document.body.classList.contains('wall-open')), true)
      assert.equal(await page.evaluate(() => document.getElementById('hud').inert), true)
      assert.equal(await page.evaluate(() => document.getElementById('panel').inert), true)
      await page.waitForTimeout(850)
      assert.equal(await page.evaluate(() => window.exp.paused), true, 'island pauses behind the open wall')

      // Check srcset + sizes + lazy loading on seed photos
      const imgMeta = await page.locator('.pw-card img').first().evaluate((img) => ({
        srcset: img.getAttribute('srcset') || '',
        sizes: img.getAttribute('sizes') || '',
        loading: img.getAttribute('loading'),
      }))
      assert.ok(imgMeta.srcset.includes('640w') && imgMeta.srcset.includes('1600w'), `expected responsive srcset, got: ${imgMeta.srcset}`)
      assert.ok(imgMeta.sizes.length > 0, 'sizes attribute present')
      assert.equal(imgMeta.loading, 'lazy', 'lazy loading enabled')

      const geom1440 = await checkLayoutGeometry(page, '1440x900')
      assert.equal(geom1440.count, 12)
      assert.equal(geom1440.cols, 5, `expected 5 columns at 1440px, got ${geom1440.cols}`)
      // the upload (not one of the five bundled photos) shows: it's asked for without CORS
      await page.waitForFunction(() => {
        const img = document.querySelector('.pw-card img[alt="Tide Pool Walk"]')
        return img?.complete && img.naturalWidth > 0
      }, null, { timeout: 8000 })
      assert.equal(await page.locator('.pw-card img[alt="Tide Pool Walk"]').getAttribute('crossorigin'), null, 'an uploaded photo loads without CORS')
      const wallDay1440 = SHOTS ? (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') : null

      // Capture idle float verification (check running CSS animation on high tier)
      const floatAnim = await page.locator('.pw-float').first().evaluate((el) => getComputedStyle(el).animationName)
      assert.equal(floatAnim, 'pw-float', 'idle float animation runs on desktop high tier')

      // Tab focus trap inside wall
      await page.locator('.pw-close').focus()
      await page.keyboard.press('Tab')
      assert.equal(await page.evaluate(() => !!document.activeElement?.closest('.photo-wall')), true, 'Tab stays in wall')
      await page.keyboard.press('Shift+Tab')
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('pw-close')), true, 'Shift+Tab wraps back to close')

      // Resize FLIP reflow animation + frame strip (1440 -> 980 -> 640)
      const reflowTiles = []
      if (SHOTS) reflowTiles.push({ b64: wallDay1440, caption: '1. 1440×900 · 4 columns (before resize)' })

      await page.setViewportSize({ width: 980, height: 860 })
      await page.waitForTimeout(140)
      const animsAt980 = await page.evaluate(() => [...document.querySelectorAll('.pw-card')].filter((c) => c.getAnimations().length > 0).length)
      assert.ok(animsAt980 > 0, 'cards animate with FLIP on resize to 980px')
      if (SHOTS) reflowTiles.push({ b64: (await page.screenshot({ type: 'jpeg', quality: 86 })).toString('base64'), caption: `2. Mid-glide → 980×860 (${animsAt980} cards animating)` })
      await page.waitForTimeout(550)
      const geom980 = await checkLayoutGeometry(page, '980x860')
      assert.equal(geom980.cols, 4, `expected 4 columns at 980px, got ${geom980.cols}`)
      if (SHOTS) reflowTiles.push({ b64: (await page.screenshot({ type: 'jpeg', quality: 86 })).toString('base64'), caption: "3. Settled · 980×860 · 4 columns" })

      await page.setViewportSize({ width: 640, height: 860 })
      await page.waitForTimeout(140)
      const animsAt640 = await page.evaluate(() => [...document.querySelectorAll('.pw-card')].filter((c) => c.getAnimations().length > 0).length)
      assert.ok(animsAt640 > 0, 'cards animate with FLIP on resize to 640px')
      if (SHOTS) reflowTiles.push({ b64: (await page.screenshot({ type: 'jpeg', quality: 86 })).toString('base64'), caption: `4. Mid-glide → 640×860 (${animsAt640} cards animating)` })
      await page.waitForTimeout(550)
      const geom640 = await checkLayoutGeometry(page, '640x860')
      assert.equal(geom640.cols, 2, `expected 2 columns at 640px, got ${geom640.cols}`)
      if (SHOTS) reflowTiles.push({ b64: (await page.screenshot({ type: 'jpeg', quality: 86 })).toString('base64'), caption: '5. Settled · 640×860 · 2 columns' })

      // Check ultrawide 1920px -> 6 columns (the compact wall)
      await page.setViewportSize({ width: 1920, height: 1080 })
      await page.waitForTimeout(650)
      const geom1920 = await checkLayoutGeometry(page, '1920x1080')
      assert.equal(geom1920.cols, 6, `expected 6 columns at 1920px, got ${geom1920.cols}`)
      if (SHOTS) reflowTiles.push({ b64: (await page.screenshot({ type: 'jpeg', quality: 86 })).toString('base64'), caption: '6. Expanded · 1920×1080 · 6 columns' })

      // Back to 1440x900 for viewer round-trip
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.waitForTimeout(650)

      // Open photo #2, then use browser Back to close viewer, Back again to close wall
      await page.locator('.pw-card[data-photo-index="1"]').click()
      await page.locator('.viewer:not([hidden])').waitFor()
      assert.equal(new URL(page.url()).hash, '#/creative/photography/all/2')
      await page.goBack()
      await page.locator('.viewer[hidden]').waitFor({ state: 'attached' })
      assert.equal(new URL(page.url()).hash, '#/creative/photography/all')
      assert.equal(await page.evaluate(() => !document.querySelector('.photo-wall').hidden), true)
      await page.goBack()
      await page.locator('.photo-wall[hidden]').waitFor({ state: 'attached' })
      assert.equal(new URL(page.url()).hash, '#/creative/photography')
      assert.equal(await page.evaluate(() => document.getElementById('panel').inert), false, 'panel restored after wall closes')
      assert.equal(await page.evaluate(() => window.exp.paused), false, 'island resumes after wall closes')

      // Reopen wall and open photo #6 (beyond the tree's 5!)
      await page.locator('#panel [data-open-wall]').click()
      await waitForWallSettled(page)
      await page.locator('.pw-card[data-photo-index="5"]').click()
      await page.locator('.viewer:not([hidden])').waitFor()
      await page.waitForTimeout(800)
      assert.equal(new URL(page.url()).hash, '#/creative/photography/all/6')
      assert.equal(await page.locator('.viewer-count').textContent(), '6 / 12')
      assert.equal(await page.evaluate(() => document.querySelector('.photo-wall').inert), true, 'wall is inert behind viewer')
      assert.equal(await page.evaluate(() => window.exp.paused), true, 'island stays paused while viewer is open')
      const viewerFromWall = SHOTS ? (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') : null

      // ArrowRight -> 7 / 12, then Escape returns to wall with focus on photo #7
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(250)
      assert.equal(new URL(page.url()).hash, '#/creative/photography/all/7')
      assert.equal(await page.locator('.viewer-count').textContent(), '7 / 12')
      await page.keyboard.press('Escape')
      await page.locator('.viewer[hidden]').waitFor({ state: 'attached' })
      await page.waitForTimeout(150)
      assert.equal(new URL(page.url()).hash, '#/creative/photography/all')
      assert.equal(await page.evaluate(() => document.querySelector('.photo-wall').inert), false, 'wall becomes interactive again')
      assert.equal(await page.evaluate(() => window.exp.paused), true, 'island remains paused while wall stays open')
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-photo-index')), '6', 'focus moves to last viewed polaroid')

      // Close with Escape, then reopen and close with ×
      await page.keyboard.press('Escape')
      await page.locator('.photo-wall[hidden]').waitFor({ state: 'attached' })
      assert.equal(new URL(page.url()).hash, '#/creative/photography')

      await page.locator('#panel [data-open-wall]').click()
      await waitForWallSettled(page)
      await page.locator('.pw-close').click()
      await page.locator('.photo-wall[hidden]').waitFor({ state: 'attached' })
      assert.equal(new URL(page.url()).hash, '#/creative/photography')

      // Night mode screenshots
      await page.goto(`${base}/?skip&q=high&time=night#/creative/photography`)
      await page.locator('#panel.open [data-open-wall]').waitFor()
      await page.waitForTimeout(1000)
      const desktopPanelNight = SHOTS ? (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') : null
      await page.locator('#panel [data-open-wall]').click()
      await waitForWallSettled(page)
      await page.waitForTimeout(850)
      const wallNight1440 = SHOTS ? (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') : null

      if (SHOTS) {
        await makeSheet(browser, path.join(SHOT_DIR, '96-wall-desktop-day-night.jpg'), 'Task 96 · Full-screen photo wall (desktop 1440×900, 12 mocked photos)', [
          { b64: wallDay1440, caption: 'Day · 4-column floating polaroids' },
          { b64: wallNight1440, caption: 'Night · moonlit glass chrome, warm prints' },
        ], 1440, 2)
        await makeSheet(browser, path.join(SHOT_DIR, '96-wall-reflow-strip.jpg'), 'Task 96 · FLIP layout reflow across window resizes', reflowTiles, 1500, 3)
        await makeSheet(browser, path.join(SHOT_DIR, '96-wall-button-and-viewer.jpg'), 'Task 96 · Expand button & viewer round-trip', [
          { b64: desktopPanelDay, caption: 'Day · "all photos" left of "← back to the grove"' },
          { b64: desktopPanelNight, caption: 'Night · same chip style beside back button' },
          { b64: viewerFromWall, caption: 'Photo #6 opened from wall (6 / 12, Esc/Back returns)' },
        ], 1500, 3)
      }
      await ctx.close()
      console.log('PASS desktop layout, FLIP reflow, viewer round-trip, Back, Escape, Tab trap')
    }

    // 3. Cold deep-link to #/creative/photography/all/6
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
      const page = await ctx.newPage()
      issues.push(...attachConsoleWatch(page, 'deeplink'))
      await page.route('https://firestore.googleapis.com/**', (route) => {
        const url = route.request().url()
        if (url.includes('pageSize=100')) return route.fulfill({ json: { documents: makeRichCatalog(8) } })
        return route.fulfill({ json: { documents: makeRichCatalog(5) } })
      })
      await page.goto(`${base}/?skip&q=low&time=day#/creative/photography/all/6`)
      await page.locator('.viewer:not([hidden])').waitFor()
      await page.waitForTimeout(300)
      assert.equal(await page.locator('.viewer-count').textContent(), '6 / 8')
      assert.equal(await page.evaluate(() => document.getElementById('panel').inert), true, 'panel stays inert on deep-link wall+viewer')
      await page.keyboard.press('Escape')
      await page.locator('.viewer[hidden]').waitFor({ state: 'attached' })
      assert.equal(new URL(page.url()).hash, '#/creative/photography/all')
      await page.waitForTimeout(200)
      await page.keyboard.press('Escape')
      await page.locator('.photo-wall[hidden]').waitFor({ state: 'attached' })
      assert.equal(new URL(page.url()).hash, '#/creative/photography')
      assert.equal(await page.evaluate(() => document.getElementById('panel').inert), false)
      await ctx.close()
      console.log('PASS cold deep-link to #/creative/photography/all/6')
    }

    // 4. Late aspect-ratio image load triggers reflow + reduced motion + low tier checks
    {
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } })
      const page = await ctx.newPage()
      issues.push(...attachConsoleWatch(page, 'late-ratio'))
      await attachSvgRoute(page)
      const docs = [
        makeDoc('late-1', 0, 'Late Portrait', 'Declared 1.5, actual 0.5', '/wall-svg/late-1-80x160.svg?c=%23d88c72', '', 1.5),
        makeDoc('s-2', 1, 'Second', 'Normal', '/wall-svg/2-160x120.svg?c=%237ba9a8', '', 160 / 120),
        makeDoc('s-3', 2, 'Third', 'Normal', '/wall-svg/3-160x120.svg?c=%238faf7e', '', 160 / 120),
        makeDoc('s-4', 3, 'Fourth', 'Normal', '/wall-svg/4-160x120.svg?c=%23b59bc4', '', 160 / 120),
      ]
      await page.route('https://firestore.googleapis.com/**', (route) => route.fulfill({ json: { documents: docs } }))
      await page.goto(`${base}/?skip&q=low&time=day#/creative/photography/all`)
      await page.locator('.photo-wall:not([hidden]) .pw-card').first().waitFor()
      assert.equal(await page.locator('.photo-wall').getAttribute('data-tier'), 'low')
      assert.equal(await page.locator('.pw-float').first().evaluate((el) => getComputedStyle(el).animationName), 'none', 'low tier turns off idle float')
      await page.waitForFunction(() => document.querySelector('.pw-count')?.textContent === '4 photos')
      await page.waitForFunction(() => {
        const img = document.querySelector('.pw-card[data-photo-index="0"] img')
        return img && img.complete && img.naturalWidth > 0
      })
      await page.waitForTimeout(650)
      const ratioInfo = await page.locator('.pw-card[data-photo-index="0"] .pw-img-box').evaluate((el) => {
        const card = el.closest('.pw-card')
        const img = el.querySelector('img')
        return {
          cssRatio: Number(getComputedStyle(card).getPropertyValue('--pw-ratio')),
          boxRatio: el.offsetWidth / el.offsetHeight,
          nat: [img.naturalWidth, img.naturalHeight],
        }
      })
      assert.ok(Math.abs(ratioInfo.cssRatio - 0.5) < 0.03, `expected late image --pw-ratio 0.5, got ${JSON.stringify(ratioInfo)}`)
      assert.ok(Math.abs(ratioInfo.boxRatio - 0.5) < 0.05, `expected late image box ratio 0.5, got ${JSON.stringify(ratioInfo)}`)
      await ctx.close()

      const rctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' })
      const rpage = await rctx.newPage()
      issues.push(...attachConsoleWatch(rpage, 'reduced-motion'))
      await rpage.route('https://firestore.googleapis.com/**', (route) => route.fulfill({ json: { documents: makeRichCatalog(8) } }))
      await rpage.goto(`${base}/?skip&q=high&time=day#/creative/photography/all`)
      await waitForWallSettled(rpage)
      assert.equal(await rpage.locator('.pw-float').first().evaluate((el) => getComputedStyle(el).animationName), 'none', 'reduced motion holds polaroids still')
      await rpage.setViewportSize({ width: 700, height: 800 })
      await rpage.waitForTimeout(100)
      const anims = await rpage.evaluate(() => [...document.querySelectorAll('.pw-card')].filter((c) => c.getAnimations().length > 0).length)
      assert.equal(anims, 0, 'reduced motion skips FLIP animation on resize')
      await rctx.close()
      console.log('PASS late aspect-ratio reflow, low tier, and reduced motion')
    }

    // 5. Virtualization + Firestore pagination (> 60 photos: 90 across 2 pages)
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await ctx.newPage()
      issues.push(...attachConsoleWatch(page, 'virtualization'))
      await attachSvgRoute(page)
      const all90 = makeSvgCatalog(90)
      await page.route('https://firestore.googleapis.com/**', (route) => {
        const url = new URL(route.request().url())
        if (!url.searchParams.has('pageSize') || url.searchParams.get('pageSize') === '10') {
          return route.fulfill({ json: { documents: all90.slice(0, 5) } })
        }
        if (url.searchParams.get('pageToken') === 'page2') {
          return route.fulfill({ json: { documents: all90.slice(50) } })
        }
        return route.fulfill({ json: { documents: all90.slice(0, 50), nextPageToken: 'page2' } })
      })
      await page.goto(`${base}/?skip&q=low&time=day#/creative/photography/all`)
      await page.waitForFunction(() => document.querySelector('.pw-count')?.textContent === '90 photos')
      await page.waitForTimeout(200)
      const topRendered = await page.locator('.pw-card').count()
      assert.ok(topRendered > 0 && topRendered < 60, `expected virtualized top slice (< 60 of 90), got ${topRendered}`)
      await page.evaluate(() => {
        const s = document.querySelector('.pw-scroll')
        s.scrollTop = s.scrollHeight
      })
      await page.waitForTimeout(250)
      const bottomIndices = await page.locator('.pw-card').evaluateAll((els) => els.map((e) => Number(e.dataset.photoIndex)))
      assert.ok(bottomIndices.includes(89), 'scrolling to bottom renders last photo (#90)')
      assert.equal(bottomIndices.includes(0), false, 'top photo (#1) is unmounted at bottom')
      const bottomRendered = bottomIndices.length
      assert.ok(bottomRendered < 60, `expected virtualized bottom slice (< 60 of 90), got ${bottomRendered}`)
      await ctx.close()
      console.log(`PASS virtualization & pagination (90 photos: ${topRendered} top / ${bottomRendered} bottom mounted)`)
    }

    // 6. Phone 2 columns, 320px button fit, and CDP swipe-down gesture
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
      const page = await ctx.newPage()
      const cdp = await ctx.newCDPSession(page)
      issues.push(...attachConsoleWatch(page, 'phone'))
      await page.route('https://firestore.googleapis.com/**', (route) => {
        const url = route.request().url()
        if (url.includes('pageSize=100')) return route.fulfill({ json: { documents: makeRichCatalog(12) } })
        return route.fulfill({ json: { documents: makeRichCatalog(5) } })
      })

      await page.goto(`${base}/?skip&q=low&time=day#/creative/photography`)
      await page.locator('#panel.open [data-open-wall]').waitFor()
      await page.waitForTimeout(700)
      const phoneBtnOk = await page.evaluate(() => {
        const a = document.querySelector('#panel [data-open-wall]').getBoundingClientRect()
        const b = document.querySelector('#panel .grove-back').getBoundingClientRect()
        const c = document.querySelector('#panel .panel-close').getBoundingClientRect()
        return { leftOf: a.right <= b.left + 1, clearClose: b.right <= c.left + 2, sameRow: Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < 6 }
      })
      assert.equal(phoneBtnOk.leftOf, true, 'phone: expand button left of back to the grove')
      assert.equal(phoneBtnOk.clearClose, true, 'phone: crumbs clear panel close button')
      const phonePanelDay = SHOTS ? (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') : null

      // Open wall at 390px -> strictly 2 columns
      await page.locator('#panel [data-open-wall]').click()
      await waitForWallSettled(page)
      const phoneGeom = await checkLayoutGeometry(page, '390x844')
      assert.equal(phoneGeom.cols, 2, `expected 2 columns on phone, got ${phoneGeom.cols}`)
      const phoneWallDay = SHOTS ? (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') : null

      // Scroll down first, then drag downward -> should scroll up, NOT close!
      await page.evaluate(() => { document.querySelector('.pw-scroll').scrollTop = 260 })
      await page.waitForTimeout(80)
      await sendTouch(cdp, 'touchStart', [{ x: 195, y: 260 }])
      for (const y of [280, 340, 440, 560]) {
        await sendTouch(cdp, 'touchMove', [{ x: 195, y }])
        await page.waitForTimeout(16)
      }
      await sendTouch(cdp, 'touchEnd', [])
      await page.waitForTimeout(260)
      assert.equal(new URL(page.url()).hash, '#/creative/photography/all', 'scrolled pull-down does not close wall')

      // Reset to top: short pull (90px) springs back
      await page.evaluate(() => { document.querySelector('.pw-scroll').scrollTop = 0 })
      await page.waitForTimeout(80)
      await sendTouch(cdp, 'touchStart', [{ x: 195, y: 220 }])
      await sendTouch(cdp, 'touchMove', [{ x: 195, y: 235 }])
      await sendTouch(cdp, 'touchMove', [{ x: 195, y: 310 }])
      await page.waitForTimeout(140)
      await sendTouch(cdp, 'touchEnd', [])
      await page.waitForTimeout(320)
      assert.equal(new URL(page.url()).hash, '#/creative/photography/all', 'short pull springs back')

      // Mid-swipe screenshot + long pull closes wall
      await sendTouch(cdp, 'touchStart', [{ x: 195, y: 200 }])
      for (const y of [215, 280, 360]) {
        await sendTouch(cdp, 'touchMove', [{ x: 195, y }])
        await page.waitForTimeout(18)
      }
      const phoneMidSwipe = SHOTS ? (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') : null
      for (const y of [450, 540]) {
        await sendTouch(cdp, 'touchMove', [{ x: 195, y }])
        await page.waitForTimeout(16)
      }
      await sendTouch(cdp, 'touchEnd', [])
      await page.locator('.photo-wall[hidden]').waitFor({ state: 'attached' })
      assert.equal(new URL(page.url()).hash, '#/creative/photography', 'long swipe-down closes wall on phone')

      // Night phone wall screenshot
      await page.goto(`${base}/?skip&q=low&time=night#/creative/photography/all`)
      await waitForWallSettled(page)
      const phoneWallNight = SHOTS ? (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') : null

      // Narrow 320px phone check (no overlap / overflow)
      await page.setViewportSize({ width: 320, height: 568 })
      await page.waitForTimeout(450)
      const g320 = await checkLayoutGeometry(page, '320x568')
      assert.equal(g320.cols, 2)

      if (SHOTS) {
        await makeSheet(browser, path.join(SHOT_DIR, '96-wall-phone-day-night.jpg'), 'Task 96 · Phone wall (390×844, 2 columns, swipe down to close)', [
          { b64: phonePanelDay, caption: 'Day · panel crumbs with "all photos"' },
          { b64: phoneWallDay, caption: 'Day · 2-column floating polaroids' },
          { b64: phoneMidSwipe, caption: 'Day · mid swipe-down to close' },
          { b64: phoneWallNight, caption: 'Night · 2-column wall with moonlit chrome' },
        ], 1000, 4)
      }
      await ctx.close()
      console.log('PASS phone 2-col, 320px fit, and scroll-safe swipe-down')
    }

    // 7. Optional read-only check against live public Firestore photography collection (6 photos)
    if (LIVE_CHECK) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await ctx.newPage()
      issues.push(...attachConsoleWatch(page, 'live'))
      await page.goto(`${base}/?skip&q=low&time=day#/creative/photography/all`)
      await page.waitForFunction(() => {
        const text = document.querySelector('.pw-count')?.textContent || ''
        return /^\d+ photos?$/.test(text) && !text.startsWith('0 ')
      }, null, { timeout: 10000 })
      const liveCount = await page.locator('.pw-count').textContent()
      const liveCards = await page.locator('.pw-card').count()
      await page.waitForTimeout(400)
      const liveGeom = await checkLayoutGeometry(page, 'live-1440')
      const liveBroken = await page.evaluate(() => [...document.querySelectorAll('.pw-img-box img')].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src))
      assert.deepEqual(liveBroken, [], `broken live images: ${liveBroken.join(', ')}`)
      console.log(`PASS live Firestore check (${liveCount}, ${liveCards} cards, ${liveGeom.cols} cols)`)
      await ctx.close()
    }

    assert.deepEqual(issues, [], `Console/page issues:\n${issues.join('\n')}`)
    console.log('ALL photo wall checks passed with 0 console issues!')
  } finally {
    await browser.close()
    await server.close()
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
