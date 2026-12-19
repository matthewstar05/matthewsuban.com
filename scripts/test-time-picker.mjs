#!/usr/bin/env node
/**
 * Playwright verification for task 93 (#toggle-time expanding 4-phase selector).
 * Run against a built preview: node scripts/test-time-picker.mjs --url http://127.0.0.1:4173
 */
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const argv = process.argv.slice(2)
const value = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined }
const base = value('url')?.replace(/\/$/, '')
const shotsDir = value('shots')
assert(base, 'pass --url with a running built preview')
if (shotsDir) mkdirSync(shotsDir, { recursive: true })

const PHASES = ['sunrise', 'day', 'sunset', 'night']
const LABELS = { sunrise: 'sunrise', day: 'daytime', sunset: 'sunset', night: 'night' }

function parseRgb(str) {
  const m = str.match(/rgba?\((\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?)(?:,\s*(\d+(?:\.\d+)?))?\)/)
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])]
}
function composite(fg, bg) {
  const a = fg[3]
  return [
    fg[0] * a + bg[0] * (1 - a),
    fg[1] * a + bg[1] * (1 - a),
    fg[2] * a + bg[2] * (1 - a),
    1,
  ]
}
function lum([r, g, b]) {
  const f = (c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
function contrast(c1, c2) {
  const l1 = lum(c1), l2 = lum(c2)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

async function enterIsland(page, path) {
  await page.goto(`${base}${path}`)
  const enter = page.locator('#enter')
  await enter.waitFor({ state: 'visible', timeout: 30000 })
  await page.waitForFunction(() => !document.querySelector('#enter')?.disabled, { timeout: 30000 })
  await enter.click()
  await page.waitForFunction(() => !document.querySelector('#hud')?.classList.contains('hidden'), { timeout: 15000 })
  await page.waitForTimeout(450)
}

async function checkLayoutNoOverlap(page, tag) {
  const info = await page.evaluate(() => {
    const vw = window.innerWidth, vh = window.innerHeight
    const pill = document.querySelector('#time-choices')
    const brand = document.querySelector('#hud .brand')?.getBoundingClientRect()
    const tools = document.querySelector('.hud-tools')?.getBoundingClientRect()
    const chips = [...document.querySelectorAll('.tp-chip')].map((el) => {
      const r = el.getBoundingClientRect()
      return { phase: el.dataset.phase, left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
    })
    const p = pill.getBoundingClientRect()
    return {
      vw, vh, dir: pill.dataset.dir,
      pill: { left: p.left, top: p.top, right: p.right, bottom: p.bottom, width: p.width, height: p.height },
      brand: brand ? { left: brand.left, top: brand.top, right: brand.right, bottom: brand.bottom } : null,
      tools: tools ? { left: tools.left, top: tools.top, right: tools.right, bottom: tools.bottom } : null,
      chips,
    }
  })
  assert(info.pill.left >= 0 && info.pill.top >= 0 && info.pill.right <= info.vw + 1 && info.pill.bottom <= info.vh + 1,
    `${tag}: pill clipped outside viewport ${JSON.stringify(info.pill)} vs ${info.vw}x${info.vh}`)
  const overlaps = (a, b) => a && b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1
  assert(!overlaps(info.pill, info.brand), `${tag}: pill overlaps .brand ${JSON.stringify(info.pill)} vs ${JSON.stringify(info.brand)}`)
  assert(!overlaps(info.pill, info.tools), `${tag}: pill overlaps .hud-tools ${JSON.stringify(info.pill)} vs ${JSON.stringify(info.tools)}`)
  return info
}

async function checkChipContrast(page, tag) {
  const styles = await page.evaluate(() => {
    const bgEl = document.querySelector('.tp-bg')
    const pillBg = getComputedStyle(bgEl).backgroundColor
    const isNight = document.body.classList.contains('night')
    const chips = [...document.querySelectorAll('.tp-chip')].map((el) => {
      const s = getComputedStyle(el)
      return { phase: el.dataset.phase, color: s.color, backgroundColor: s.backgroundColor, backgroundImage: s.backgroundImage }
    })
    return { pillBg, isNight, chips }
  })
  const baseCanvas = styles.isNight ? [34, 36, 82, 1] : [169, 203, 234, 1]
  const pillRgba = parseRgb(styles.pillBg)
  const pillComp = composite(pillRgba, baseCanvas)
  for (const chip of styles.chips) {
    const ink = parseRgb(chip.color)
    let bgs = []
    if (chip.backgroundImage && chip.backgroundImage.includes('gradient')) {
      const matches = chip.backgroundImage.match(/rgba?\([^)]+\)/g) ?? []
      bgs = matches.map((m) => composite(parseRgb(m), pillComp))
    } else {
      const rgba = parseRgb(chip.backgroundColor)
      if (rgba) bgs = [composite(rgba, pillComp)]
    }
    assert(bgs.length > 0, `${tag} ${chip.phase}: no readable background`)
    for (const bg of bgs) {
      const ratio = contrast(ink, bg)
      assert(ratio >= 4.5, `${tag} ${chip.phase}: contrast ${ratio.toFixed(2)} < 4.5`)
    }
  }
}

function attachConsoleCheck(page, errors) {
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`)
    else if (msg.type() === 'warning' && !/THREE\.|GroupMarker|software/i.test(msg.text())) {
      errors.push(`console.warn: ${msg.text()}`)
    }
  })
}

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const errors = []
  try {
    // ------------------------------------------------------------------ 1. Desktop: keyboard, choices, settings sync, idle fold, outside click, reduced motion
    const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
    const page = await desktopCtx.newPage()
    attachConsoleCheck(page, errors)
    await page.clock.setFixedTime(new Date(2026, 11, 19, 12, 0, 0))
    await enterIsland(page, '/')

    // Default clock mode at noon -> daytime with auto dot
    const btn = page.locator('#toggle-time')
    const pill = page.locator('#time-choices')
    assert.equal(await page.evaluate(() => document.body.dataset.phase), 'day')
    assert.match(await btn.getAttribute('aria-label'), /daytime.*following clock/i)

    // Keyboard reachability via Tab -> #toggle-time shows focus-visible ring
    await page.locator('#hud .brand').focus()
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'toggle-time', 'Tab from brand should reach #toggle-time')
    assert(await btn.evaluate((el) => el.matches(':focus-visible')), 'desktop #toggle-time should show focus-visible ring')
    await page.keyboard.press('Enter')
    await pill.waitFor({ state: 'visible' })
    await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    await page.waitForTimeout(380)

    const initialLayout = await checkLayoutNoOverlap(page, 'desktop')
    assert.equal(initialLayout.dir, 'right', 'desktop should open rightward')
    await checkChipContrast(page, 'desktop-day')

    assert.equal(await btn.getAttribute('aria-expanded'), 'true')
    // following the clock, "system" is chosen and the phase it shows now wears the dot
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-choice')), 'clock')
    assert.equal(await page.locator('.tp-chip[data-choice="clock"]').getAttribute('aria-checked'), 'true')
    assert.equal(await page.locator('.tp-chip[data-phase="day"]').getAttribute('aria-checked'), 'false')
    assert.equal(await page.locator('.tp-chip[data-phase="day"]').getAttribute('data-auto'), 'true')

    if (shotsDir) await page.screenshot({ path: join(shotsDir, 'desktop-clock-auto.jpg'), type: 'jpeg', quality: 88, scale: 'css' })

    // Focus inside pauses the 3s fold
    await page.mouse.move(1000, 500)
    await page.waitForTimeout(3400)
    assert.equal(await btn.getAttribute('aria-expanded'), 'true', 'focus inside pill should pause idle fold')

    // Arrow keys move focus without applying a choice yet (wrapping included): system, sunrise, day, sunset, night
    const focused = () => page.evaluate(() => document.activeElement?.getAttribute('data-choice'))
    await page.keyboard.press('ArrowRight')
    assert.equal(await focused(), 'sunrise')
    assert.equal(await page.evaluate(() => document.body.dataset.phase), 'day', 'ArrowRight should move, not pick')
    await page.keyboard.press('ArrowDown')
    assert.equal(await focused(), 'day')
    await page.keyboard.press('End')
    assert.equal(await focused(), 'night')
    await page.keyboard.press('ArrowRight')
    assert.equal(await focused(), 'clock')
    await page.keyboard.press('ArrowLeft')
    assert.equal(await focused(), 'night')
    await page.keyboard.press('Home')
    assert.equal(await focused(), 'clock')

    // Escape closes without changing phase and returns focus to bubble
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
    assert.equal(await btn.getAttribute('aria-expanded'), 'false')
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'toggle-time')
    assert.equal(await page.evaluate(() => document.body.dataset.phase), 'day')

    // Enter opens on system, ArrowRight ×3 moves to sunset, Enter picks immediately and refocuses bubble
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
    assert.equal(await page.evaluate(() => document.body.dataset.phase), 'sunset')
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('island-settings-v1') || '{}').time), 'sunset')
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'toggle-time')
    assert.match(await btn.getAttribute('aria-label'), /Time of day: sunset$/i)

    // Tabbing out of pill starts the 3s idle fold
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    await page.mouse.move(1000, 500)
    await page.keyboard.press('Tab')
    await page.waitForTimeout(2300)
    assert.equal(await btn.getAttribute('aria-expanded'), 'true', 'should still be open before 3s after Tab out')
    await page.waitForTimeout(1200)
    assert.equal(await btn.getAttribute('aria-expanded'), 'false', 'should fold closed after 3s with no hover or focus')
    await page.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)

    // Pointer hover pauses 3s fold; leaving folds after 3s
    await btn.click()
    await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    await page.waitForTimeout(3300)
    assert.equal(await btn.getAttribute('aria-expanded'), 'true', 'mouse hovering pill should pause idle fold')
    await page.mouse.move(1000, 500)
    await page.waitForTimeout(2300)
    assert.equal(await btn.getAttribute('aria-expanded'), 'true', 'should remain open at 2.3s after pointer leave')
    await page.waitForTimeout(1200)
    assert.equal(await btn.getAttribute('aria-expanded'), 'false', 'should close by 3.5s after pointer leave')

    // Click outside on canvas closes and returns focus to bubble
    await btn.focus()
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    await page.mouse.click(960, 540)
    await page.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
    assert.equal(await btn.getAttribute('aria-expanded'), 'false')
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'toggle-time')

    // Click outside on menu button closes picker and does not steal focus from menu
    await btn.click()
    await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    await page.locator('#menu-btn').click()
    await page.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
    assert.equal(await page.locator('#menu').isVisible(), true)
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'toggle-time')
    // Opening time picker closes menu
    await btn.click()
    await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    assert.equal(await page.locator('#menu').isHidden(), true)
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)

    // Also remove the duplicate screenshot block inside the loop above — keep checking selection cleanly
    for (const phase of PHASES) {
      await btn.click()
      await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
      await page.waitForTimeout(360)
      await page.locator(`.tp-chip[data-phase="${phase}"]`).click()
      await page.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
      assert.equal(await page.evaluate(() => document.body.dataset.phase), phase)
      assert.equal(await page.evaluate(() => document.body.classList.contains('night')), phase === 'night')
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('island-settings-v1') || '{}').time), phase)
      assert.equal(await btn.getAttribute('aria-label'), `Time of day: ${LABELS[phase]}`)
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'toggle-time')
      assert.equal(await page.locator(`.tp-chip[data-phase="${phase}"]`).getAttribute('aria-checked'), 'true')
      assert.equal(await page.locator(`.tp-chip[data-phase="${phase}"]`).getAttribute('data-auto'), 'false')
    }

    // "system" goes back to following the clock (noon here): daytime, with the dot on it
    await btn.click()
    await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    await page.waitForTimeout(360)
    await page.locator('.tp-chip[data-choice="clock"]').click()
    await page.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('island-settings-v1') || '{}').time), 'clock')
    assert.equal(await page.evaluate(() => document.body.dataset.phase), 'day')
    assert.match(await btn.getAttribute('aria-label'), /daytime.*following clock/i)
    assert.equal(await page.locator('.tp-chip[data-choice="clock"]').getAttribute('aria-checked'), 'true')
    assert.equal(await page.locator('.tp-chip[data-phase="day"]').getAttribute('data-auto'), 'true')

    // Real-clock desktop screenshots of the 3D sky in each phase (page.clock.setFixedTime freezes GSAP)
    if (shotsDir) {
      const realCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
      const rp = await realCtx.newPage()
      attachConsoleCheck(rp, errors)
      for (const phase of PHASES) {
        await enterIsland(rp, `/?time=${phase}`)
        await rp.locator('#toggle-time').click()
        await rp.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
        await rp.waitForTimeout(420)
        await checkChipContrast(rp, `desktop-real-${phase}`)
        await rp.screenshot({ path: join(shotsDir, `desktop-open-${phase}.jpg`), type: 'jpeg', quality: 88, scale: 'css' })
      }
      // Verify live crossfade on the 3D canvas after picking night from day
      await enterIsland(rp, '/?time=day')
      const dayBg = await rp.evaluate(() => getComputedStyle(document.body).backgroundColor)
      await rp.locator('#toggle-time').click()
      await rp.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
      await rp.locator('.tp-chip[data-phase="night"]').click()
      await rp.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
      await rp.waitForTimeout(500)
      const nightBg = await rp.evaluate(() => getComputedStyle(document.body).backgroundColor)
      assert.notEqual(dayBg, nightBg, 'picking night should change theme background immediately')
      await realCtx.close()
    }

    // Settings panel stays synced both ways
    await page.goto(`${base}/#/settings`)
    await page.locator('#settings-form').waitFor({ state: 'visible' })
    assert.equal(await page.locator(`#settings-form [name="time"][value="clock"]`).isChecked(), true, "the last choice (system) shows in settings")
    await btn.click()
    await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    await page.locator('.tp-chip[data-phase="sunrise"]').click()
    await page.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
    assert.equal(await page.locator('#settings-form [name="time"][value="sunrise"]').isChecked(), true)
    await page.locator('#settings-form [name="time"][value="clock"]').check()
    assert.equal(await page.evaluate(() => document.body.dataset.phase), 'day')
    assert.match(await btn.getAttribute('aria-label'), /daytime.*following clock/i)
    await page.goto(`${base}/#/`)
    await page.waitForTimeout(300)

    // Animation frame strip captures (open and close morph, deterministic via Web Animations API)
    if (shotsDir) {
      await page.locator('#time-picker').scrollIntoViewIfNeeded()
      await page.evaluate(() => document.body.classList.remove('reduce-motion'))
      await page.mouse.move(1000, 500)
      await page.waitForTimeout(100)
      const clip = await page.evaluate(() => {
        const b = document.querySelector('#toggle-time').getBoundingClientRect()
        return { x: Math.max(0, b.left - 14), y: Math.max(0, b.top - 14), width: 420, height: 70 }
      })
      const openTimes = [0, 45, 95, 150, 210, 290, 360]
      const openCount = await page.evaluate(() => {
        document.querySelector('#toggle-time').click()
        const pill = document.querySelector('#time-choices')
        void getComputedStyle(pill.querySelector('.tp-bg')).transform
        const anims = document.querySelector('#time-picker').getAnimations({ subtree: true })
        for (const a of anims) { a.pause(); a.currentTime = 0 }
        return anims.length
      })
      assert(openCount >= 4, `expected open animations, got ${openCount}`)
      for (const [i, t] of openTimes.entries()) {
        await page.evaluate((ms) => {
          for (const a of document.querySelector('#time-picker').getAnimations({ subtree: true })) {
            a.currentTime = ms
          }
        }, t)
        await page.screenshot({ path: join(shotsDir, `anim-open-${i}-${t}ms.png`), clip })
      }
      await page.evaluate(() => {
        for (const a of document.querySelector('#time-picker').getAnimations({ subtree: true })) a.finish()
      })
      await page.waitForTimeout(120)
      const closeTimes = [0, 45, 95, 145, 200, 270]
      const closeCount = await page.evaluate(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        const pill = document.querySelector('#time-choices')
        void getComputedStyle(pill.querySelector('.tp-bg')).transform
        const anims = document.querySelector('#time-picker').getAnimations({ subtree: true })
        for (const a of anims) { a.pause(); a.currentTime = 0 }
        return anims.length
      })
      assert(closeCount >= 4, `expected close animations, got ${closeCount}`)
      for (const [i, t] of closeTimes.entries()) {
        await page.evaluate((ms) => {
          for (const a of document.querySelector('#time-picker').getAnimations({ subtree: true })) {
            a.currentTime = ms
          }
        }, t)
        await page.screenshot({ path: join(shotsDir, `anim-close-${i}-${t}ms.png`), clip })
      }
      await page.evaluate(() => {
        for (const a of document.querySelector('#time-picker').getAnimations({ subtree: true })) a.finish()
      })
      await page.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
    }

    // Reduced motion: opacity fade only, transform === 'none'
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await enterIsland(page, '/?time=day')
    assert.equal(await page.evaluate(() => document.body.classList.contains('reduce-motion')), true)
    await btn.click()
    await page.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    const rm = await page.evaluate(() => ({
      pillTransition: getComputedStyle(document.querySelector('#time-choices')).transitionProperty,
      bgTransform: getComputedStyle(document.querySelector('.tp-bg')).transform,
      chipTransform: getComputedStyle(document.querySelector('.tp-chip')).transform,
    }))
    assert.match(rm.pillTransition, /opacity/)
    assert.equal(rm.bgTransform, 'none')
    assert.equal(rm.chipTransform, 'none')
    await page.keyboard.press('Escape')
    await desktopCtx.close()

    // ------------------------------------------------------------------ 2. Clock auto dot across all 4 hours
    for (const [hour, expected] of [[7, 'sunrise'], [12, 'day'], [17, 'sunset'], [22, 'night']]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
      const p = await ctx.newPage()
      attachConsoleCheck(p, errors)
      await p.clock.setFixedTime(new Date(2026, 11, 19, hour, 0, 0))
      await enterIsland(p, '/')
      await p.locator('#toggle-time').focus()
      await p.keyboard.press('Enter')
      await p.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
      assert.equal(await p.evaluate(() => document.body.dataset.phase), expected, `clock hour ${hour}`)
      assert.equal(await p.locator(`.tp-chip[data-phase="${expected}"]`).getAttribute('data-auto'), 'true')
      assert.equal(await p.locator('.tp-chip[data-auto="true"]').count(), 1)
      await ctx.close()
    }

    // ------------------------------------------------------------------ 3. Phone portrait (direction, 44px targets, 3s touch fold, screenshots)
    const phoneCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    })
    const phone = await phoneCtx.newPage()
    attachConsoleCheck(phone, errors)
    await phone.clock.setFixedTime(new Date(2026, 11, 19, 12, 0, 0))
    await enterIsland(phone, '/')
    const pBtn = phone.locator('#toggle-time')
    await pBtn.tap()
    await phone.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    await phone.waitForTimeout(380)
    const pLayout = await checkLayoutNoOverlap(phone, 'phone-390')
    assert.equal(pLayout.dir, 'down', 'portrait phone should open downward')
    for (const c of pLayout.chips) {
      assert(c.height >= 44, `phone chip ${c.phase} height ${c.height} < 44`)
      assert(c.width >= 44, `phone chip ${c.phase} width ${c.width} < 44`)
    }
    // Check phone toggle button stays visible when detached below the top bar
    assert(await pBtn.evaluate((el) => Number(getComputedStyle(el).opacity) > 0.9), 'phone #toggle-time stays visible while detached pill is open')
    // Touch tap should auto-fold after 3s with no hover
    await phone.waitForTimeout(2100)
    assert.equal(await pBtn.getAttribute('aria-expanded'), 'true', 'phone should remain open before 3s')
    await phone.waitForTimeout(1300)
    assert.equal(await pBtn.getAttribute('aria-expanded'), 'false', 'phone should fold closed after 3s')
    await phone.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)

    // Screenshots of phone open in all 4 phase themes (fresh real-clock context)
    if (shotsDir) {
      const pRealCtx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      })
      const pr = await pRealCtx.newPage()
      attachConsoleCheck(pr, errors)
      for (const phase of PHASES) {
        await enterIsland(pr, `/?time=${phase}`)
        await pr.locator('#toggle-time').tap()
        await pr.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
        await pr.waitForTimeout(420)
        await checkLayoutNoOverlap(pr, `phone-${phase}`)
        await checkChipContrast(pr, `phone-${phase}`)
        await pr.screenshot({ path: join(shotsDir, `phone-open-${phase}.jpg`), type: 'jpeg', quality: 86, scale: 'css' })
        await pr.tap('#scene', { position: { x: 300, y: 500 } })
        await pr.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
      }
      await pRealCtx.close()
    }
    await phoneCtx.close()

    // ------------------------------------------------------------------ 4. Phone landscape & tiny 320px portrait
    const landCtx = await browser.newContext({
      viewport: { width: 844, height: 390 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    })
    const land = await landCtx.newPage()
    attachConsoleCheck(land, errors)
    await enterIsland(land, '/?time=day')
    await land.locator('#toggle-time').tap()
    await land.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    await land.waitForTimeout(400)
    const lLayout = await checkLayoutNoOverlap(land, 'landscape-844')
    for (const c of lLayout.chips) assert(c.height >= 44, `landscape chip ${c.phase} height ${c.height} < 44`)
    if (shotsDir) {
      await land.screenshot({ path: join(shotsDir, 'landscape-open-day.jpg'), type: 'jpeg', quality: 86, scale: 'css' })
      await land.locator('.tp-chip[data-phase="night"]').tap()
      await land.waitForFunction(() => document.querySelector('#time-choices')?.hidden === true)
      await land.waitForTimeout(4200)
      await land.locator('#toggle-time').tap()
      await land.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
      await land.waitForTimeout(400)
      await land.screenshot({ path: join(shotsDir, 'landscape-open-night.jpg'), type: 'jpeg', quality: 86, scale: 'css' })
    }
    await landCtx.close()

    const tinyCtx = await browser.newContext({
      viewport: { width: 320, height: 568 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    })
    const tiny = await tinyCtx.newPage()
    attachConsoleCheck(tiny, errors)
    await enterIsland(tiny, '/?time=day')
    await tiny.locator('#toggle-time').tap()
    await tiny.waitForFunction(() => document.querySelector('#time-choices')?.dataset.state === 'open')
    await tiny.waitForTimeout(400)
    const tLayout = await checkLayoutNoOverlap(tiny, 'phone-320')
    assert.equal(tLayout.dir, 'down')
    await tinyCtx.close()

    assert.equal(errors.length, 0, `console/page errors:\n${errors.join('\n')}`)
    console.log('PASS: task 93 time picker checks passed with 0 console problems')
  } finally {
    await browser.close()
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
