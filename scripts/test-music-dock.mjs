#!/usr/bin/env node
/** Run against a local production preview: node scripts/test-music-dock.mjs --url http://127.0.0.1:4173 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const urlIndex = process.argv.indexOf('--url')
const base = urlIndex === -1 ? undefined : process.argv[urlIndex + 1]
assert(base, 'pass --url with a running built preview')
const tracks = JSON.parse(readFileSync(new URL('../src/music/playlist.json', import.meta.url))).tracks
const cottageContent = readFileSync(new URL('../src/cottage/content.ts', import.meta.url), 'utf8')
const stations = [...cottageContent.matchAll(/\{ id: '([^']+)', title: '([^']+)',[^}]*live: true \}/g)]
  .map(([, id, title]) => ({ id, title }))
assert(stations.length > 0, 'read the live stations from cottage content')

async function readyDock(page) {
  const dock = page.getByRole('region', { name: /^(music player|cottage radio)$/ })
  await dock.waitFor()
  await page.waitForFunction(() => {
    const style = getComputedStyle(document.querySelector('.music-dock'))
    return style.opacity === '1' && style.transform === 'none'
  })
  return dock
}

async function testIsland(page, phone) {
  await page.goto(`${base}/?time=day`)
  await page.locator('#enter').click()
  const dock = await readyDock(page)
  const seek = dock.getByRole('slider', { name: 'song position' })
  const bounds = await dock.boundingBox()
  const visited = new Set()
  const next = dock.getByRole('button', { name: 'next song' })
  for (let i = 0; i < tracks.length; i++) {
    await page.waitForFunction(files => files.includes(window.testAudio.getAttribute('src'))
      && !window.testAudio.paused && !document.querySelector('.md-progress').disabled,
    tracks.filter(track => !visited.has(track.file)).map(track => track.file))
    const file = await page.evaluate(() => window.testAudio.getAttribute('src'))
    const track = tracks.find(track => track.file === file)
    visited.add(file)
    assert.equal(await dock.locator('.md-title-text').textContent(), track.title)
    assert.deepEqual(await dock.boundingBox(), bounds, track.title)
    if (i < tracks.length - 1) await next.click()
  }
  assert.equal(visited.size, tracks.length)
  await dock.getByRole('button', { name: 'pause' }).click()
  await page.waitForFunction(() => window.testAudio.paused)
  const duration = await seek.evaluate(input => Number(input.max))
  const bar = await seek.boundingBox()
  assert(bar.height >= 24)
  const x = f => bar.x + bar.width * f
  const y = bar.y + bar.height / 2
  const at = async (seconds, tolerance = 0.1) => {
    await page.waitForFunction(([expected, range]) => {
      const slider = document.querySelector('.md-progress')
      return Math.abs(window.testAudio.currentTime - expected) <= range
        && Math.abs(slider.valueAsNumber - expected) <= range + 0.25
    }, [seconds, tolerance], { timeout: 4000 })
  }

  if (phone) await page.touchscreen.tap(x(0.35), y)
  else await page.mouse.click(x(0.35), y)
  await at(duration * 0.35, 4)
  if (phone) {
    const chrome = await page.context().newCDPSession(page)
    await chrome.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x(0.35), y }] })
    await chrome.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x(0.68), y }] })
    await chrome.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await chrome.detach()
  } else {
    await page.mouse.move(x(0.35), y)
    await page.mouse.down()
    await page.mouse.move(x(0.68), y, { steps: 12 })
    // like Spotify: while the bar is held it previews the spot (fill and time) and the song keeps playing from where it was
    const held = await page.evaluate(() => ({
      audio: window.testAudio.currentTime,
      slider: document.querySelector('.md-progress').valueAsNumber,
      scrubbing: document.querySelector('.music-dock').classList.contains('md-scrubbing'),
    }))
    assert(held.scrubbing, 'the dock marks the bar as held')
    assert(Math.abs(held.slider - duration * 0.68) <= 4, `the bar follows the pointer (${held.slider})`)
    assert(Math.abs(held.audio - duration * 0.35) <= 4, `the song waits for the release (${held.audio})`)
    await page.mouse.up()
  }
  await at(duration * 0.68, 4)

  // the seek bar is the dock's bottom row, so it comes after the controls in reading (and Tab) order
  await dock.getByRole('button', { name: 'next song' }).focus()
  for (let i = 0; i < 4 && !(await seek.evaluate(input => input === document.activeElement)); i++) await page.keyboard.press('Tab')
  assert(await seek.evaluate(input => input === document.activeElement && input.matches(':focus-visible')), 'Tab reaches the seek bar after the controls')
  await page.keyboard.press('Home')
  await at(0)
  for (const [key, seconds] of [['ArrowRight', 5], ['ArrowUp', 10], ['ArrowLeft', 5], ['ArrowDown', 0]]) {
    await page.keyboard.press(key)
    await at(seconds)
  }
  await page.keyboard.press('End')
  await at(duration)
  const label = await seek.getAttribute('aria-valuetext')
  assert.match(label, /^\d+:\d{2} of \d+:\d{2}$/)
  const [elapsed, total] = label.split(' of ')
  assert.equal(elapsed, total)
  assert.equal(await dock.locator('.md-elapsed').textContent(), elapsed)
  assert.equal(await dock.locator('.md-total').textContent(), total)
  await page.keyboard.press('Home')
  if (phone) {
    const volume = dock.getByRole('button', { name: 'music volume' })
    await volume.click()
    await dock.getByRole('slider', { name: 'music volume' }).focus()
    await page.keyboard.press('Escape')
    assert.equal(await volume.getAttribute('aria-expanded'), 'false')
    assert(await volume.evaluate(button => button === document.activeElement))
  }
  assert.deepEqual(await dock.boundingBox(), bounds)
}

async function testCottage(page) {
  await page.clock.setFixedTime(new Date(2026, 11, 19))
  await page.goto(`${base}/cottage/`)
  const dock = await readyDock(page)
  const bounds = await dock.boundingBox()
  for (const [index, { id, title }] of stations.entries()) {
    if (index > 0) await dock.getByRole('button', { name: 'next station' }).click()
    await page.waitForFunction(expected => window.testStation === expected, id)
    assert.equal(await dock.locator('.md-title-text').textContent(), title)
    assert(await dock.getByText('LIVE', { exact: true }).isVisible())
    assert.equal(await dock.getByRole('slider', { name: 'song position' }).count(), 0)
    assert.deepEqual(await dock.boundingBox(), bounds, title)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const animation = await dock.locator('.md-live').evaluate(badge => getComputedStyle(badge, '::before').animationName)
  assert.equal(animation, 'none')
}

const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const [width, height] of [[1440, 900], [390, 844], [320, 700]]) {
    const phone = width < 600
    const page = await browser.newPage({ viewport: { width, height }, isMobile: phone, hasTouch: phone })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (['warning', 'error'].includes(message.type())) errors.push(message.text())
    })
    await page.addInitScript(() => {
      window.Audio = class extends Audio {
        constructor(...args) {
          super(...args)
          window.testAudio ??= this
        }
      }
      window.YT = { Player: class {
        constructor(frame, { events }) {
          this.events = events
          window.testStation = new URL(frame.src).pathname.split('/').pop()
          queueMicrotask(() => events.onReady({ target: this }))
        }
        playVideo() { this.events.onStateChange({ data: 1 }) }
        pauseVideo() { this.events.onStateChange({ data: 2 }) }
        loadVideoById(id) { window.testStation = id; this.playVideo() }
        cueVideoById(id) { window.testStation = id }
        setVolume() {}
        mute() {}
        unMute() {}
        destroy() {}
      } }
    })
    await page.route('https://www.youtube-nocookie.com/embed/**', route => route.fulfill({
      contentType: 'text/html', body: '<!doctype html><title>Radio fixture</title>',
    }))
    await testIsland(page, phone)
    await testCottage(page)
    assert.deepEqual(errors, [], `${width}px browser console`)
    console.log(`${width}px: ${tracks.length} songs, ${stations.length} stations, seek and accessible controls passed`)
    await page.close()
  }
} finally {
  await browser.close()
}
