// Task 87: built cottage, with local shelf, Goodreads, cover and radio fixtures.
// Run after VITE_FIREBASE_API_KEY= VITE_FIREBASE_PROJECT_ID=demo-cottage-books npx vite build --outDir qa/87-fixture-dist.
// Then run node scripts/test-bookshelf-preload.mjs.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium } from 'playwright'

const before = process.argv.includes('--before')
const output = before ? 'qa/87-before' : 'qa/87-after'
const books = [
  { id: 'harbor', title: 'The Lantern Harbor', author: 'Avery Finch', status: 'reading', progress: 'Chapter 4', rating: 4.5, genres: ['Literary Fiction', 'Coming of Age'] },
  { id: 'orchard', title: 'The Winter Orchard', author: 'Rowan Dale', status: 'reading' },
  { id: 'tides', title: 'A Map of the Tides', author: 'Robin Vale', status: 'planned' },
  { id: 'clouds', title: 'A Room for Clouds', author: 'Cam Ellis', status: 'read' },
].map((book, i) => ({ ...book, goodreadsUrl: `https://www.goodreads.com/book/show/${868001 + i}` }))
const colors = ['#365a67', '#745847', '#4d535e', '#465d4b']
const genres = ['Fiction', 'Adventure', 'Family', 'Literary Fiction', 'Contemporary']
const value = (v) => typeof v === 'number' ? { doubleValue: v } : Array.isArray(v)
  ? { arrayValue: { values: v.map(value) } } : { stringValue: v }
const fields = { items: { arrayValue: { values: books.map((book) => ({ mapValue: { fields: Object.fromEntries(Object.entries(book).map(([key, item]) => [key, value(item)])) } })) } } }
const app = await preview({ preview: { host: '127.0.0.1', port: before ? 4889 : 4890, strictPort: true },
  build: { outDir: before ? 'qa/87-before/source/dist' : 'qa/87-fixture-dist' }, logLevel: 'error' })
const origin = app.resolvedUrls.local[0].replace(/\/$/, '')
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
const problems = []
const trace = []

async function fixture(options, connection, holdFirstTwo = false) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options })
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const page = await context.newPage()
  const requests = []
  await page.addInitScript((network) => {
    window.__FIREBASE_EMULATOR_HOST__ = '127.0.0.1'
    if (network) Object.defineProperty(navigator, 'connection', { value: network })
    const decode = HTMLImageElement.prototype.decode
    window.decodedBookCovers = []
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this)
      if (this.src.startsWith('https://i.gr-assets.com/')) window.decodedBookCovers.push(this.src)
    }
  }, connection)
  await context.route('http://127.0.0.1:8080/v1/**', (route) => route.fulfill({ json: route.request().url().includes('mask.fieldPaths=items')
    ? { documents: [{ name: 'projects/demo/databases/(default)/documents/sites/main/config/books', fields }] } : { fields: {} } }))
  await context.route('**/api/goodreads?**', async (route) => {
    const id = new URL(route.request().url()).searchParams.get('id')
    const index = Number(id) - 868001
    if (holdFirstTwo && index < 2) await gate
    return route.fulfill({ json: { id, cover: `https://i.gr-assets.com/books/${id}.jpg`, rating: 4.32, ratings: 481, genres,
      synopsis: `${books[index].title} follows a young cartographer returning to a place she once called home. When she arrives, she finds the maps of her childhood leave out more than they show.` } })
  })
  await context.route('https://i.gr-assets.com/**', (route) => {
    const index = Number(new URL(route.request().url()).pathname.match(/\d+/)[0]) - 868001
    return route.fulfill({ contentType: 'image/svg+xml', headers: { 'cache-control': 'public, max-age=3600' },
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="208" height="312" viewBox="0 0 208 312"><rect width="208" height="312" fill="${colors[index]}"/><rect x="12" y="12" width="184" height="288" fill="none" stroke="#e8c98c" stroke-width="2"/><path d="M20 214 Q64 163 97 221 T188 209 M20 233 Q64 182 97 240 T188 228" fill="none" stroke="#e8c98c" stroke-width="2"/><text text-anchor="middle" x="104" y="100" font-family="serif" font-size="16" fill="#fff1ce">${books[index].title}</text></svg>` })
  })
  await context.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ contentType: 'text/javascript', body: '// radio fixture' }))
  await context.route('https://www.youtube-nocookie.com/embed/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>radio fixture</title>' }))
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(message.text()) })
  page.on('request', (request) => {
    if (/\/api\/goodreads\?|^https:\/\/i\.gr-assets\.com\//.test(request.url())) requests.push(request.url())
  })
  return { page, requests, release, close: () => context.close() }
}

const openShelf = async (page) => {
  await page.evaluate(() => window.cottage.activate('books'))
  const shelf = page.locator('#card')
  await shelf.getByRole('button', { name: books[0].title }).waitFor()
  return shelf
}
const enter = async (page, time = 'day') => {
  await page.goto(`${origin}/cottage/?time=${time}&q=low`)
  await page.locator('body.ready').waitFor()
  assert.equal(await page.locator('body').evaluate((el) => el.classList.contains('night')), time === 'night')
  assert.equal(await page.locator('#card').isVisible(), false)
}
const allDecoded = (page) => page.waitForFunction(() => new Set(window.decodedBookCovers).size === 4)
const bookCover = (scope) => scope.locator('.book-cover img').first()
const verifyImage = (scope) => bookCover(scope).evaluate((img) => img.decode())

try {
  await mkdir(output, { recursive: true })
  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true]]) {
    for (const time of ['day', 'night']) {
      const { page, requests, close } = await fixture({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 3 : 2 })
      try {
        await enter(page, time)
        const ready = Date.now()
        if (!before) {
          await allDecoded(page)
          assert.ok(Date.now() - ready >= 5500, 'preload waits for the room to settle')
          assert.equal(requests.filter((url) => url.includes('/api/goodreads?')).length, books.length)
          assert.equal(requests.filter((url) => url.endsWith('._SX208_.jpg')).length, books.length)
          if (!mobile && time === 'day') await page.waitForTimeout(Math.max(0, 60_000 - (Date.now() - ready)))
        }
        const beforeOpening = [...requests]
        const openedAfterMs = Date.now() - ready
        assert.equal(await page.locator('#card').isVisible(), false, 'books are warmed with the shelf closed')
        const shelf = await openShelf(page)
        await verifyImage(shelf)
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({ path: `${output}/${width}x${height}-${time}-shelf.jpg`, quality: 86, scale: 'css' })
        const book = shelf.locator('.book-page')
        const opener = shelf.getByRole('button', { name: books[0].title, exact: true })
        await opener.press('Enter')
        await verifyImage(book)
        const tags = book.getByRole('list', { name: 'Genres' })
        if (!before) {
          assert.deepEqual(await tags.getByRole('listitem').allTextContents(), books[0].genres)
          assert.match(await book.ariaSnapshot(), /region "The Lantern Harbor"[\s\S]*list "Genres"[\s\S]*Literary Fiction/)
          await page.keyboard.press('Tab')
          assert.ok(await book.getByRole('button', { name: 'Back to the shelf' }).evaluate((el) => el === document.activeElement && getComputedStyle(el).outlineStyle === 'solid'))
        }
        await page.screenshot({ path: `${output}/${width}x${height}-${time}-book.jpg`, quality: 86, scale: 'css' })
        await page.keyboard.press('Escape')
        assert.equal(await book.isVisible(), false)
        assert.ok(await opener.evaluate((el) => el === document.activeElement))
        for (const [tab, item] of [['Planned', books[2]], ['Read', books[3]]]) {
          await shelf.getByRole('tab', { name: tab, exact: true }).click()
          await shelf.getByRole('button', { name: item.title, exact: true }).press('Enter')
          await verifyImage(book)
          if (!before) assert.deepEqual(await tags.getByRole('listitem').allTextContents(), genres)
          await page.keyboard.press('Escape')
        }
        const afterOpening = requests.slice(beforeOpening.length)
        trace.push({ width, height, time, openedAfterMs, beforeOpening, afterOpening })
        if (!before) assert.deepEqual(afterOpening, [], 'opening the shelf, switching tabs and opening books makes zero cover or detail requests')
        console.log(`${width}×${height} ${time}: ${beforeOpening.length} requests before open, ${afterOpening.length} after`)
        if (!before && !mobile && time === 'night') {
          requests.length = 0
          await enter(page, time)
          await allDecoded(page)
          assert.equal(requests.filter((url) => url.includes('/api/goodreads?')).length, 0, 'details survive a revisit')
          await page.evaluate(() => {
            const key = Object.keys(localStorage).find((name) => name.endsWith(':868001'))
            const cached = JSON.parse(localStorage.getItem(key))
            cached.expires = Date.now() - 1
            localStorage.setItem(key, JSON.stringify(cached))
          })
          requests.length = 0
          await enter(page, time)
          await allDecoded(page)
          assert.deepEqual(requests.filter((url) => url.includes('/api/goodreads?')).map((url) => url.split('=').at(-1)), ['868001'], 'only expired details are refreshed')
        }
      } finally { await close() }
    }
  }
  if (!before) {
    const { page, requests, release, close } = await fixture({}, undefined, true)
    try {
      await enter(page)
      await page.waitForRequest('**/api/goodreads?id=868002')
      assert.deepEqual(requests.map((url) => url.split('=').at(-1)), ['868001', '868002'])
      const shelf = await openShelf(page)
      await shelf.getByRole('tab', { name: 'Read', exact: true }).click()
      await shelf.getByRole('button', { name: books[3].title, exact: true }).press('Enter')
      await verifyImage(shelf.locator('.book-page'))
      assert.deepEqual(requests.filter((url) => url.includes('/api/goodreads?')).map((url) => url.split('=').at(-1)), ['868001', '868002', '868004'], 'the selected book jumps ahead of the queued one')
      release()
      await allDecoded(page)
    } finally { release(); await close() }
    for (const network of [{ saveData: true, effectiveType: '4g' }, { effectiveType: '3g' }]) {
      const { page, requests, close } = await fixture({}, network)
      try {
        await enter(page)
        await page.waitForTimeout(9000)
        assert.deepEqual(requests, [], `no idle preload on ${JSON.stringify(network)}`)
        await verifyImage(await openShelf(page))
        assert.equal(requests.some((url) => url.includes('/api/goodreads?')), true, 'opening the shelf still loads books on demand')
      } finally { await close() }
    }
  }
} finally {
  await writeFile(`${output}/network.json`, JSON.stringify(trace, null, 2))
  await browser.close()
  await new Promise((resolve) => app.httpServer.close(resolve))
}
assert.deepEqual(problems, [])
console.log('bookshelf preload browser fixture: ok')
