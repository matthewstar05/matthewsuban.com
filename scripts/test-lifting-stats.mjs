// Browser verification & screenshots for task 94 (Statistics tab + 30-day vs all-time hexagon).
// Fetches real public read-only pages from matthewsuban.com/api/hevy (never writes anything to production)
// and serves dist/ via vite preview.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const PORT = 4894
const SITE = `http://127.0.0.1:${PORT}`
const OUT_DIR = 'roadmap/img'
const SAVE_SHOTS = process.env.SAVE_SHOTS !== '0'

async function fetchRealPages() {
  const pages = new Map()
  let offset = 0
  while (offset !== null) {
    const res = await fetch(`https://matthewsuban.com/api/hevy?offset=${offset}`, {
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) throw new Error(`public /api/hevy?offset=${offset} returned ${res.status}`)
    const json = await res.json()
    pages.set(offset, json)
    offset = json.nextOffset ?? null
  }
  return pages
}

async function main() {
  if (SAVE_SHOTS) await mkdir(OUT_DIR, { recursive: true })
  const pages = await fetchRealPages()
  const page0 = pages.get(0)
  assert.ok(page0?.workouts?.length, 'expected real Hevy workouts from page 0')
  const totalRealWorkouts = [...pages.values()].reduce((n, p) => n + (p.workouts?.length ?? 0), 0)
  console.log(`Loaded ${pages.size} read-only Hevy archive pages (${totalRealWorkouts} workouts)`)

  const server = await preview({ preview: { host: '127.0.0.1', port: PORT, strictPort: true }, logLevel: 'error' })
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
  const issues = []

  const newPage = async ({ width, height, mobile = false, partial = false }) => {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: mobile,
      hasTouch: mobile,
      deviceScaleFactor: mobile ? 2 : 1,
      reducedMotion: 'reduce',
    })
    const page = await context.newPage()
    page.on('pageerror', (err) => issues.push(`pageerror: ${err.message}`))
    page.on('console', (msg) => {
      if (!['error', 'warning'].includes(msg.type())) return
      const url = msg.location().url
      if (url && !url.startsWith(SITE) && !url.startsWith('http://127.0.0.1:')) return
      const text = msg.text()
      if (text.startsWith('[.WebGL-') && text.includes('GPU stall')) return
      issues.push(`${msg.type()}: ${text}`)
    })
    await page.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: '// stub' }))
    await page.route('https://www.youtube-nocookie.com/embed/**', (r) => r.fulfill({ body: '<title>stub</title>' }))
    await page.route('**/api/hevy*', (route) => {
      const url = new URL(route.request().url())
      const offset = Number(url.searchParams.get('offset') ?? 0)
      if (partial) {
        return route.fulfill({
          json: {
            ...page0,
            archiveAvailable: false,
            nextOffset: null,
          },
        })
      }
      const data = pages.get(offset)
      if (!data) return route.fulfill({ status: 404, json: { error: 'missing page' } })
      return route.fulfill({ json: data })
    })
    return page
  }

  const assertRadarA11y = async (page, expectPartial = false) => {
    const report = await page.evaluate(() => {
      const svg = document.querySelector('.lift-radar-svg')
      if (!svg) return { ok: false, reason: 'missing svg' }
      const role = svg.getAttribute('role')
      const labelledBy = (svg.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean)
      const labelTexts = labelledBy.map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
      const interactiveInsideSvg = svg.querySelectorAll('a, button, [tabindex], input, select, textarea').length
      const rows = [...document.querySelectorAll('.lift-sr-only tbody tr')].map((tr) =>
        [...tr.querySelectorAll('th, td')].map((c) => c.textContent?.trim() ?? ''),
      )
      const tabs = [...document.querySelectorAll('.lift-tabs [role="tab"]')].map((b) => b.textContent?.trim())
      const heading = document.querySelector('[data-panel="muscles"] h3')?.textContent?.trim() ?? ''
      const summary = document.querySelector('.lift-radar-summary')?.textContent?.trim() ?? ''
      const tabStrip = document.querySelector('.lift-tabs')
      const card = document.querySelector('#card.lifting-open') || document.querySelector('#simple')
      const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 1
      const cardOverflow = card ? card.scrollWidth > card.clientWidth + 1 : false
      const overflow = docOverflow || cardOverflow
      const offenders = overflow && card ? [...card.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > card.getBoundingClientRect().right + 1).slice(0, 8).map((el) => `${el.tagName}.${el.className?.toString?.() ?? ''} (${Math.round(el.getBoundingClientRect().right)} > ${Math.round(card.getBoundingClientRect().right)})`) : []
      const tabStripOverflow = tabStrip ? tabStrip.scrollWidth > tabStrip.clientWidth + 1 : false
      const hitCount = document.querySelectorAll('.lift-radar-hit').length
      const minHit = Math.min(...[...document.querySelectorAll('.lift-radar-hit')].map((el) => {
        const r = el.getBoundingClientRect()
        return Math.min(r.width, r.height)
      }))
      return {
        ok: true, role, labelTexts, interactiveInsideSvg, rows, tabs, heading, summary,
        overflow, docOverflow, cardOverflow, offenders, tabStripOverflow, hitCount, minHit,
        svgRect: svg.getBoundingClientRect().toJSON(),
        legend: document.querySelector('.lift-radar-legend')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      }
    })
    assert.equal(report.ok, true, report.reason)
    assert.equal(report.role, 'img')
    assert.equal(report.labelTexts.length, 2)
    assert.ok(report.labelTexts.every(Boolean), 'svg aria-labelledby targets must have text')
    assert.equal(report.interactiveInsideSvg, 0, 'no interactive controls inside role="img" svg')
    assert.equal(report.rows.length, 6, 'visually hidden table must have 6 rows')
    assert.equal(report.hitCount, 6, '6 hit targets for hover/focus/tap')
    assert.ok(report.tabs.includes('Statistics'), `tabs should include Statistics, got ${report.tabs}`)
    assert.ok(!report.tabs.some((t) => /Muscle distribution/i.test(t ?? '')), 'old tab label removed')
    assert.ok(report.summary.length > 0, 'summary must be non-empty')
    assert.equal(report.overflow, false, `no horizontal overflow (doc=${report.docOverflow}, card=${report.cardOverflow}, offenders=${JSON.stringify(report.offenders)})`)
    assert.equal(report.tabStripOverflow, false, 'tab strip should fit without horizontal scroll')
    assert.ok(report.minHit >= 40, `radar hit target too small: ${report.minHit}px`)
    if (expectPartial) {
      assert.match(report.heading, /all time \(since /i)
      assert.match(report.legend, /All time \(since /i)
    } else {
      assert.doesNotMatch(report.heading, /\(since /i)
    }
    return report
  }

  const openCottageStats = async (page, time) => {
    await page.goto(`${SITE}/cottage/?time=${time}&q=low`)
    await page.locator('body.ready').waitFor({ timeout: 60000 })
    await page.waitForFunction(() => !window.cottage?.flying)
    await page.locator('#things [data-thing="lifting"]').press('Enter')
    await page.getByRole('tab', { name: 'Statistics' }).waitFor({ timeout: 15000 })
    await page.getByRole('tab', { name: 'Statistics' }).click()
    await page.locator('.lift-radar-svg').waitFor({ timeout: 15000 })
    await page.waitForFunction(() => !document.querySelector('.lift-radar-note')?.textContent?.includes('loading older workouts'))
    await page.evaluate(() => document.fonts.ready)
    // Wait a frame so fonts/styles settle and any card slide completes.
    await page.waitForTimeout(350)
  }

  try {
    // 1. Desktop DAY — full real data + interaction + Escape test
    const dDay = await newPage({ width: 1440, height: 900 })
    await openCottageStats(dDay, 'day')
    const rDDay = await assertRadarA11y(dDay, false)
    console.log('Desktop day:', rDDay.heading, '|', rDDay.summary, '| minHit:', rDDay.minHit.toFixed(1))

    // Focus via keyboard on Chest hit button
    const chestBtn = dDay.locator('.lift-radar-hit[data-radar-axis="chest"]')
    await chestBtn.focus()
    await dDay.waitForTimeout(80)
    const roText = await dDay.locator('.lift-radar-readout').textContent()
    assert.match(roText ?? '', /Chest/i)
    assert.match(roText ?? '', /Last 30 days/i)
    assert.match(roText ?? '', /%/)
    console.log('Readout on Chest focus:', roText?.replace(/\s+/g, ' ').trim())

    // Save desktop day screenshot with Chest focused/active so reviewer sees the percentage readout live
    await chestBtn.click()
    await dDay.waitForTimeout(100)
    if (SAVE_SHOTS) {
      await dDay.screenshot({ path: `${OUT_DIR}/94-desktop-day.jpg`, type: 'jpeg', quality: 84 })
    }

    // Verify first Escape clears the pinned axis while keeping the lifting card open; second Escape closes the card
    assert.equal(await dDay.locator('.lift-radar[data-pinned="chest"]').count(), 1)
    await dDay.keyboard.press('Escape')
    await dDay.waitForTimeout(120)
    assert.equal(await dDay.locator('.lift-radar[data-pinned]').count(), 0, 'first Escape unpins radar')
    assert.equal(await dDay.locator('#card.lifting-open:not([hidden])').count(), 1, 'card stays open on first Escape')
    await dDay.keyboard.press('Escape')
    await dDay.waitForTimeout(120)
    assert.equal(await dDay.locator('#card.lifting-open:not([hidden])').count(), 0, 'second Escape closes card')
    await dDay.context().close()

    // 2. Desktop NIGHT — full real data (default unpinned view + breakdown)
    const dNight = await newPage({ width: 1440, height: 900 })
    await openCottageStats(dNight, 'night')
    await assertRadarA11y(dNight, false)
    if (SAVE_SHOTS) {
      await dNight.screenshot({ path: `${OUT_DIR}/94-desktop-night.jpg`, type: 'jpeg', quality: 84 })
    }
    await dNight.context().close()

    // 3. Desktop DAY — partial all-time label check
    const dPartial = await newPage({ width: 1440, height: 900, partial: true })
    await openCottageStats(dPartial, 'day')
    const rPartial = await assertRadarA11y(dPartial, true)
    console.log('Partial check:', rPartial.heading, '|', rPartial.legend)
    if (SAVE_SHOTS) {
      await dPartial.screenshot({ path: `${OUT_DIR}/94-desktop-partial.jpg`, type: 'jpeg', quality: 82 })
    }
    await dPartial.context().close()

    // 4. Phone DAY (390×844) — full real data
    const pDay = await newPage({ width: 390, height: 844, mobile: true })
    await openCottageStats(pDay, 'day')
    const rPDay = await assertRadarA11y(pDay, false)
    console.log('Phone day minHit:', rPDay.minHit.toFixed(1), 'tabStripOverflow:', rPDay.tabStripOverflow)
    if (SAVE_SHOTS) {
      await pDay.screenshot({ path: `${OUT_DIR}/94-phone-day.jpg`, type: 'jpeg', quality: 84 })
    }
    await pDay.context().close()

    // 5. Phone NIGHT (390×844) — tap Arms to verify touch pin & readout
    const pNight = await newPage({ width: 390, height: 844, mobile: true })
    await openCottageStats(pNight, 'night')
    await assertRadarA11y(pNight, false)
    await pNight.locator('.lift-radar-hit[data-radar-axis="arms"]').tap()
    await pNight.waitForTimeout(120)
    const armsRo = await pNight.locator('.lift-radar-readout').textContent()
    assert.match(armsRo ?? '', /Arms/i)
    assert.match(armsRo ?? '', /−/)
    console.log('Phone night tap readout:', armsRo?.replace(/\s+/g, ' ').trim())
    if (SAVE_SHOTS) {
      await pNight.screenshot({ path: `${OUT_DIR}/94-phone-night.jpg`, type: 'jpeg', quality: 84 })
    }
    await pNight.context().close()

    // 6. Narrow phone (360×640) overflow check
    const p360 = await newPage({ width: 360, height: 640, mobile: true })
    await openCottageStats(p360, 'day')
    await assertRadarA11y(p360, false)
    await p360.context().close()

    // 7. Simple page NIGHT & DAY (checks body.night .simple .lift-radar dark palette!)
    for (const time of ['day', 'night']) {
      const sPage = await newPage({ width: 1280, height: 800 })
      await sPage.goto(`${SITE}/?time=${time}#/simple`)
      await sPage.locator('#simple-lifting summary').waitFor({ timeout: 15000 })
      if (time === 'night') {
        await sPage.evaluate(() => document.body.classList.add('night'))
      } else {
        await sPage.evaluate(() => document.body.classList.remove('night'))
      }
      await sPage.locator('#simple-lifting summary').click()
      await sPage.getByRole('tab', { name: 'Statistics' }).waitFor({ timeout: 15000 })
      await sPage.getByRole('tab', { name: 'Statistics' }).click()
      await sPage.locator('.lift-radar-svg').waitFor({ timeout: 15000 })
      await sPage.waitForFunction(() => !document.querySelector('.lift-radar-note')?.textContent?.includes('loading older workouts'))
      await sPage.locator('.lift-radar').scrollIntoViewIfNeeded()
      await sPage.waitForTimeout(200)
      await assertRadarA11y(sPage, false)
      if (SAVE_SHOTS) {
        await sPage.screenshot({ path: `${OUT_DIR}/94-simple-${time}.jpg`, type: 'jpeg', quality: 82 })
      }
      await sPage.context().close()
    }

    assert.equal(issues.length, 0, `console/page issues:\n${issues.join('\n')}`)
    console.log('Passed all browser checks (desktop/phone day/night, partial all-time, simple day/night, keyboard/tap/Escape, a11y, 0 console issues).')
  } finally {
    await browser.close()
    await new Promise((resolve) => server.httpServer.close(resolve))
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
