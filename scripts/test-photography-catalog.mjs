import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const address = server.httpServer.address()
assert.ok(address && typeof address === 'object')
const base = `http://127.0.0.1:${address.port}`
let browser

const galleryTitles = (page) => page.locator('.masonry figcaption').allTextContents()
const treePhotoUrls = (page) => page.evaluate(() => Array.from({ length: 5 }, (_, i) => {
  const hotspot = window.exp.island.hotspots.get(`photo:${i}`)
  const mesh = hotspot.meshes.find((part) => part.material?.uniforms?.uMap)
  return mesh?.material.uniforms.uMap.value.image?.src ?? ''
}))

function docs() {
  const entries = [
    ['c', 3, 'Third', 'third'],
    ['a', 1, 'First', 'first'],
    ['e', 5, 'Fifth', 'fifth'],
    ['b', 2, 'Second', 'second'],
    ['d', 4, 'Fourth', 'fourth'],
  ]
  return { documents: entries.map(([id, order, title, slug]) => ({
    name: `projects/msweb-29031/databases/(default)/documents/sites/main/photography/${id}`,
    fields: {
      order: { integerValue: String(order) },
      title: { stringValue: title },
      alt: { stringValue: title },
      imageURL: { stringValue: `/photo-fixture/${slug}.svg` },
      thumbURL: { stringValue: `/photo-fixture/${slug}.svg` },
      aspectRatio: { doubleValue: 1 },
    },
  })) }
}

async function enterPhotography(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${base}/?skip&q=low#/`)
  await page.locator('.hud-nav a[href="#/creative"]').click()
  await page.locator('.sticker[data-sticker="photography"]').click()
  await page.locator('#panel.open .masonry img').first().waitFor()
  await page.waitForFunction(() => document.querySelectorAll('#panel.open .masonry img').length === 5)
}

try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })

  const live = await browser.newPage()
  await live.route('https://firestore.googleapis.com/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300))
    await route.fulfill({ json: docs() })
  })
  await live.route('**/photo-fixture/**', async (route) => {
    const first = route.request().url().includes('first')
    // The catalog can arrive in time even if a single thumbnail misses the boot deadline.
    if (first) await new Promise((resolve) => setTimeout(resolve, 750))
    const color = first ? '#f00' : '#0a0'
    const height = first ? 96 : 64
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="${height}"><rect width="64" height="${height}" fill="${color}"/></svg>` })
  })
  await enterPhotography(live)
  await live.waitForFunction(() => Array.from({ length: 5 }, (_, i) => {
    const hotspot = window.exp.island.hotspots.get(`photo:${i}`)
    const mesh = hotspot?.meshes.find((part) => part.material?.uniforms?.uMap)
    return mesh?.material.uniforms.uMap.value.image?.src?.includes('/photo-fixture/')
  }).every(Boolean))

  const expectedTitles = ['First', 'Second', 'Third', 'Fourth', 'Fifth']
  const expectedUrls = expectedTitles.map((title) => `${base}/photo-fixture/${title.toLowerCase()}.svg`)
  assert.deepEqual(await galleryTitles(live), expectedTitles)
  assert.deepEqual(await live.locator('.masonry img').evaluateAll((images) => images.map((image) => image.currentSrc)), expectedUrls)
  assert.deepEqual(await treePhotoUrls(live), expectedUrls, 'tree slots use the same ordered thumbnail URLs as the gallery')
  const firstImage = await live.locator('.masonry img').first().evaluate(async (image) => {
    await image.decode()
    return { natural: [image.naturalWidth, image.naturalHeight], frame: [image.clientWidth, image.clientHeight] }
  })
  assert.deepEqual(firstImage.natural, [64, 96])
  assert.equal(firstImage.frame[0], firstImage.frame[1], 'a late portrait thumbnail fits the reserved square without moving the columns')

  await live.evaluate(() => { window.photoNodesBefore = [...document.querySelectorAll('.masonry img')] })
  const settledState = JSON.stringify({ titles: await galleryTitles(live), urls: await treePhotoUrls(live) })
  await live.waitForTimeout(700)
  assert.equal(JSON.stringify({ titles: await galleryTitles(live), urls: await treePhotoUrls(live) }), settledState, 'gallery and tree remain stable after navigation')
  assert.equal(await live.evaluate(() => window.photoNodesBefore.every((image, i) => image === document.querySelectorAll('.masonry img')[i])), true, 'gallery images are not replaced after opening')

  const fallback = await browser.newPage()
  await fallback.route('https://firestore.googleapis.com/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1300))
    try { await route.fulfill({ json: docs() }) } catch { /* the bounded catalog request has already been aborted */ }
  })
  await enterPhotography(fallback)
  assert.deepEqual(await galleryTitles(fallback), [
    'Sequoia National Park Moro Rock! (not Morro Rock)',
    'Morro Rock PC: Caden Upson',
    'Big Sur PC: Will Toll',
    'Joshua Tree National Park Theta Tau Winter 2026 Retreat :>',
    'Montaña De Oro Shafiq Amat',
  ], 'slow Firestore falls back to the local seed catalog')

  console.log('Photography catalog browser regression passed')
} finally {
  await browser?.close()
  await server.close()
}
