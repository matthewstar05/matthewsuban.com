#!/usr/bin/env node
/**
 * Stress & regression test for entering the cottage (task 83).
 *
 * Tests every entry path into /cottage/ across motion preferences, cache states,
 * CPU throttling (x1, x4, x6), slow network, desktop and phone viewports.
 * Records rendered/presented door-swing frames on the island and long tasks,
 * rAF stalls, first-frame time, and veil duration on the cottage.
 *
 * Usage:
 *   node scripts/test-cottage-entry.mjs                 # verify suite (50+ entries on dist/ preview + dev for walk)
 *   node scripts/test-cottage-entry.mjs --mode repro    # targeted reproduction matrix (fast, saves JSON)
 *   node scripts/test-cottage-entry.mjs --mode verify   # 50+ entry gate across all paths + x4 CPU perf check
 *   node scripts/test-cottage-entry.mjs --mode stress   # heavy matrix (20 runs per core path, long)
 *   node scripts/test-cottage-entry.mjs --runs N        # override repeats per case
 *   node scripts/test-cottage-entry.mjs --label name    # output folder in qa/83/<name>
 *   node scripts/test-cottage-entry.mjs --no-build      # reuse existing dist/
 *   node scripts/test-cottage-entry.mjs --headed        # show Chrome
 *   node scripts/test-cottage-entry.mjs --trace         # save CDP perf trace JSON for cottage load
 *   node scripts/test-cottage-entry.mjs --filmstrip     # save door-swing filmstrip JPEGs
 */
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createServer as createNetServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer as createViteServer } from 'vite'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(ROOT, 'dist')
const argv = process.argv.slice(2)
const flag = (name) => argv.includes(`--${name}`)
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback
}

const mode = opt('mode', 'verify')
const label = opt('label', `${mode}-${new Date().toISOString().replace(/[:.]/g, '-')}`)
const outDir = join(ROOT, 'qa', '83', label)
const runsOverride = opt('runs', null) ? Number(opt('runs', null)) : null
const headed = flag('headed')
const doTrace = flag('trace')
const doFilmstrip = flag('filmstrip')
const allowExternal = flag('allow-external')

mkdirSync(outDir, { recursive: true })

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createNetServer()
    s.once('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })
}

async function startPreview() {
  if (!flag('no-build') || !existsSync(join(DIST, 'index.html'))) {
    console.log('building dist/…')
    execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] })
  }
  const port = await freePort()
  const viteBin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  const child = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'],
    { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] },
  )
  let stderr = ''
  child.stderr.on('data', (d) => (stderr += d))
  const origin = `http://127.0.0.1:${port}`
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin)).ok) return { origin, close: () => child.kill() }
    } catch { /* waiting */ }
    await new Promise((r) => setTimeout(r, 150))
  }
  child.kill()
  throw new Error(`vite preview failed to start: ${stderr}`)
}

async function startDev() {
  const server = await createViteServer({
    server: { host: '127.0.0.1', port: 0 },
    logLevel: 'error',
  })
  await server.listen()
  const addr = server.httpServer.address()
  assert(addr && typeof addr === 'object', 'Vite dev did not bind port')
  return { origin: `http://127.0.0.1:${addr.port}`, close: () => server.close() }
}

const VIEWPORTS = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, isMobile: false, hasTouch: false },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
}

const NETWORKS = {
  fast: null,
  slow3g: { offline: false, latency: 300, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
  fast3g: { offline: false, latency: 120, downloadThroughput: (4 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 },
}

function buildCases() {
  if (mode === 'repro') {
    const r = runsOverride ?? 1
    return [
      { path: 'door-overview', device: 'desktop', motion: 'no-preference', cache: 'cold', cpu: 1, net: 'fast', runs: r },
      { path: 'door-about', device: 'desktop', motion: 'no-preference', cache: 'cold', cpu: 1, net: 'fast', runs: r },
      { path: 'door-about', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'door-about', device: 'desktop', motion: 'reduce', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'door-about', device: 'phone', motion: 'no-preference', cache: 'cold', cpu: 4, net: 'fast3g', runs: r },
      { path: 'door-about', device: 'desktop', motion: 'no-preference', cache: 'cold', cpu: 6, net: 'slow3g', runs: r },
      { path: 'menu-overview', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'menu-projects', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'map-then-door', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'midflight-about', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'double-click', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'rapid-repeat', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'return-closing-door', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 1, net: 'fast', runs: r },
      { path: 'walk-e', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r, dev: true },
      { path: 'walk-touch', device: 'phone', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r, dev: true },
      { path: 'door-about-no-throttle', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 1, net: 'fast', runs: r, aliasPath: 'door-about' },
      { path: 'door-about-cold-x4', device: 'desktop', motion: 'no-preference', cache: 'cold', cpu: 4, net: 'fast', runs: r, aliasPath: 'door-about' },
    ]
  }
  if (mode === 'stress') {
    const r = runsOverride ?? 20
    return [
      { path: 'door-overview', device: 'desktop', motion: 'no-preference', cache: 'cold', cpu: 4, net: 'fast', runs: r },
      { path: 'door-about', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'door-about', device: 'desktop', motion: 'reduce', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'door-about', device: 'phone', motion: 'no-preference', cache: 'warm', cpu: 6, net: 'fast3g', runs: r },
      { path: 'menu-overview', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'map-then-door', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'midflight-about', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'double-click', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'rapid-repeat', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'return-closing-door', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r },
      { path: 'walk-e', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r, dev: true },
      { path: 'walk-touch', device: 'phone', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: r, dev: true },
    ]
  }
  // verify: 52 entries across all required paths, desktop & phone, day/night, normal & reduced motion, cold & warm cache, CPU x1/x4/x6, slow net
  const specs = [
    { path: 'door-overview', device: 'desktop', motion: 'no-preference', cache: 'cold', cpu: 1, net: 'fast', runs: 3 },
    { path: 'door-overview', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 3 },
    { path: 'door-about', device: 'desktop', motion: 'no-preference', cache: 'cold', cpu: 1, net: 'fast', runs: 3 },
    { path: 'door-about', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 4 },
    { path: 'door-about', device: 'desktop', motion: 'reduce', cache: 'warm', cpu: 4, net: 'fast', runs: 3 },
    { path: 'door-about', device: 'desktop', motion: 'no-preference', cache: 'cold', cpu: 6, net: 'slow3g', runs: 2 },
    { path: 'door-about', device: 'phone', motion: 'no-preference', cache: 'cold', cpu: 4, net: 'fast3g', runs: 3 },
    { path: 'door-about', device: 'phone', motion: 'reduce', cache: 'warm', cpu: 4, net: 'fast', runs: 2 },
    { path: 'door-about-day', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 2, aliasPath: 'door-about', time: 'day' },
    { path: 'chip-about', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 3 },
    { path: 'chip-about', device: 'phone', motion: 'reduce', cache: 'warm', cpu: 4, net: 'fast', runs: 2 },
    { path: 'menu-overview', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 3 },
    { path: 'menu-projects', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 3 },
    { path: 'menu-overview', device: 'phone', motion: 'reduce', cache: 'warm', cpu: 4, net: 'fast', runs: 2 },
    { path: 'map-then-door', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 3 },
    { path: 'midflight-about', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 3 },
    { path: 'midflight-about', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 6, net: 'fast', runs: 2 },
    { path: 'double-click', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 3 },
    { path: 'rapid-repeat', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 2 },
    { path: 'return-closing-door', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 2 },
    { path: 'walk-e', device: 'desktop', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 2, dev: true },
    { path: 'walk-touch', device: 'phone', motion: 'no-preference', cache: 'warm', cpu: 4, net: 'fast', runs: 2, dev: true },
  ]
  if (runsOverride !== null) return specs.map((s) => ({ ...s, runs: runsOverride }))
  return specs
}

const INIT_SCRIPT = `
(() => {
  const isCottage = location.pathname.startsWith('/cottage');
  if (isCottage) {
    const startWall = performance.now();
    const rec = window.__cottagePerf = {
      startWall,
      longTasks: [],
      rafGaps: [],
      rafGapsDuringVeil: [],
      rafGapsAfterVeil: [],
      firstRenderAt: null,
      veilGoneClassAt: null,
      veilHiddenAt: null,
      readyAt: null,
      contextLost: false,
      errors: [],
    };
    try {
      const po = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          rec.longTasks.push({ start: Math.round(e.startTime), duration: Math.round(e.duration), name: e.name });
        }
      });
      po.observe({ type: 'longtask', buffered: true });
    } catch {}
    let lastRaf = 0;
    const tick = (now) => {
      if (lastRaf) {
        const gap = now - lastRaf;
        rec.rafGaps.push({ at: Math.round(now), gap: Math.round(gap * 10) / 10 });
        if (rec.veilHiddenAt === null) rec.rafGapsDuringVeil.push(gap);
        else rec.rafGapsAfterVeil.push(gap);
      }
      lastRaf = now;
      const veil = document.querySelector('#veil');
      if (veil && rec.veilGoneClassAt === null && veil.classList.contains('gone')) {
        rec.veilGoneClassAt = Math.round(now);
      }
      if (veil && rec.veilHiddenAt === null) {
        const st = getComputedStyle(veil);
        if (parseFloat(st.opacity) < 0.05 || st.visibility === 'hidden') {
          rec.veilHiddenAt = Math.round(now);
        }
      }
      if (rec.readyAt === null && document.body?.classList.contains('ready')) {
        rec.readyAt = Math.round(now);
      }
      if (now < 45000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    addEventListener('DOMContentLoaded', () => {
      const c = document.querySelector('#room');
      c?.addEventListener('webglcontextlost', () => { rec.contextLost = true; });
    });
    // Patch composer.render as soon as window.cottage appears
    const check = setInterval(() => {
      const c = window.cottage;
      if (!c) return;
      clearInterval(check);
      if (rec.firstRenderAt === null && document.body?.classList.contains('ready')) {
        rec.firstRenderAt = Math.round(performance.now());
      }
    }, 10);
  }
})();
`

const INSTALL_DOOR_PROBE = (isClosingStart = false) => {
  const exp = window.exp
  if (!exp?.island?.doorPivot || window.__doorProbeInstalled) return
  window.__doorProbeInstalled = true
  const pivot = exp.island.doorPivot
  const closedY = isClosingStart ? 0 : pivot.rotation.y
  const fade = document.querySelector('#door-fade')
  const frames = []
  const origRender = exp.composer.render.bind(exp.composer)
  const sample = (t, presented = false) => {
    const angle = pivot.rotation.y - closedY
    const fadeOpacity = fade ? parseFloat(getComputedStyle(fade).opacity) : 0
    const fadeOpen = !!fade?.classList.contains('open')
    frames.push({
      t: Math.round(t * 10) / 10,
      angle: Math.round(angle * 1000) / 1000,
      deg: Math.round((angle * 180) / Math.PI * 10) / 10,
      fadeOpen,
      fadeOpacity: Math.round(fadeOpacity * 1000) / 1000,
      tweening: exp.tweening,
      presented,
      camX: Math.round(exp.camera.position.x * 100) / 100,
      camY: Math.round(exp.camera.position.y * 100) / 100,
      camZ: Math.round(exp.camera.position.z * 100) / 100,
    })
    try { sessionStorage.setItem('qa-door-frames', JSON.stringify(frames)) } catch {}
  }
  window.__doorFrames = frames
  exp.composer.render = (dt) => {
    origRender(dt)
    const angle = pivot.rotation.y - closedY
    if (angle > 0.02 || fade?.classList.contains('open') || frames.length > 0) {
      const idx = frames.length
      sample(performance.now(), false)
      // Two rAFs after render guarantees the rendered frame reached the compositor presentation cycle.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (frames[idx]) {
          frames[idx].presented = true
          try { sessionStorage.setItem('qa-door-frames', JSON.stringify(frames)) } catch {}
        }
      }))
    }
  }
}

function summarizeDoorFrames(rawFrames, isClosingStart = false) {
  let frames = rawFrames || []
  if (isClosingStart && frames.length) {
    // Skip the brief finish-shutting frames when clicking a closing door on return from the cottage.
    const shutIdx = frames.findIndex((f) => f.angle <= 0.05)
    if (shutIdx >= 0) frames = frames.slice(shutIdx)
  }
  if (!frames?.length) {
    return { total: 0, visibleSwingFrames: 0, presentedSwingFrames: 0, maxVisibleDeg: 0, minStartDeg: null, visibleDurationMs: 0, firstVisibleDeg: null, ok: false, reason: 'no frames recorded' }
  }
  const visible = frames.filter((f) => f.angle > 0.08 && f.fadeOpacity < 0.85)
  const mid = frames.filter((f) => f.angle > 0.15 && f.angle < 1.65 && f.fadeOpacity < 0.5)
  const openShown = frames.filter((f) => f.angle >= 1.65 && f.fadeOpacity < 0.9)
  const presentedMid = mid.filter((f) => f.presented)
  const presentedOpen = openShown.filter((f) => f.presented)
  const maxVisibleDeg = visible.length ? Math.max(...visible.map((f) => f.deg)) : 0
  const firstSwing = frames.find((f) => f.angle > 0.02)
  const firstVisibleDeg = visible.length ? visible[0].deg : null
  const visibleDurationMs = visible.length >= 2 ? Math.round(visible[visible.length - 1].t - visible[0].t) : 0
  let backwards = 0
  for (let i = 1; i < visible.length; i++) {
    if (visible[i].angle + 0.02 < visible[i - 1].angle) backwards++
  }
  const startedAlreadyOpen = firstSwing ? firstSwing.angle > 0.2 : false
  let reason = ''
  if (startedAlreadyOpen) reason = `started already open (${firstSwing.deg}°)`
  else if (mid.length < 3) reason = `only ${mid.length} mid-swing visible frames`
  else if (openShown.length < 1) reason = `never showed open door before fade (max ${maxVisibleDeg}°)`
  else if (presentedOpen.length < 1) reason = `open door rendered but not presented before nav`
  else if (backwards > 0) reason = `angle jumped backwards ${backwards}x`
  return {
    total: frames.length,
    visibleSwingFrames: mid.length,
    presentedSwingFrames: presentedMid.length,
    openShownFrames: openShown.length,
    presentedOpenFrames: presentedOpen.length,
    maxVisibleDeg,
    firstSwingDeg: firstSwing?.deg ?? null,
    firstVisibleDeg,
    visibleDurationMs,
    backwards,
    startedAlreadyOpen,
    ok: !reason,
    reason: reason || 'ok',
  }
}

async function projectDoorPoint(page) {
  return page.evaluate(() => {
    const exp = window.exp
    const dw = exp.island.doorway()
    if (!dw) return null
    exp.camera.updateMatrixWorld()
    const p = dw.center.clone().project(exp.camera)
    if (p.z > 1 || Math.abs(p.x) > 0.98 || Math.abs(p.y) > 0.98) return null
    const hit = exp.pick(p)
    const x = (p.x + 1) * innerWidth / 2
    const y = (1 - p.y) * innerHeight / 2
    const topEl = document.elementFromPoint(x, y)
    return { x, y, hitId: hit.id, z: p.z, topEl: topEl?.id || topEl?.tagName || null }
  })
}

async function waitForIslandReady(page, { allowTweening = false } = {}) {
  await page.locator('#menu-btn').waitFor({ timeout: 60000 })
  await page.waitForFunction(
    (allow) => window.exp?.island?.doorway() && (allow || !window.exp.tweening) && document.querySelector('#loader')?.classList.contains('gone'),
    allowTweening,
    { timeout: 60000 },
  )
}

async function performEntry(page, spec, origin) {
  const path = spec.aliasPath ?? spec.path
  const isWalk = path === 'walk-e' || path === 'walk-touch'
  const timeParam = spec.time ? `&time=${spec.time}` : ''
  const query = `?skip${isWalk ? '&forumAdmin' : ''}${timeParam}`
  const startUrl =
    path === 'door-overview' || path === 'menu-overview' || path === 'map-then-door' || path === 'midflight-about' || isWalk
      ? `${origin}/${query}`
      : path === 'menu-projects'
        ? `${origin}/${query}#/projects`
        : path === 'return-closing-door'
          ? `${origin}/?from=cottage${timeParam}#/about`
          : `${origin}/${query}#/about`

  if (path === 'return-closing-door') {
    await page.goto(startUrl, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.exp?.island?.doorPivot && document.querySelector('#hud')?.inert === false, null, { timeout: 60000 })
    // Wait until the door is visibly still closing and the leaf covers the doorway center
    await page.waitForFunction(() => {
      const p = window.exp?.island?.doorPivot
      return p && Math.abs(p.rotation.y) > 0.15 && Math.abs(p.rotation.y) < 0.85 && !document.querySelector('#door-fade')?.classList.contains('open')
    }, null, { timeout: 15000 })
    await page.evaluate(INSTALL_DOOR_PROBE, true)
    const hit = await page.evaluate(() => {
      const exp = window.exp
      const h = exp.island.hotspots.get('door')
      const m = h?.meshes[0]
      if (!m) return null
      m.geometry.computeBoundingBox()
      const c = m.geometry.boundingBox.getCenter(m.position.clone())
      m.localToWorld(c)
      exp.camera.updateMatrixWorld()
      const p = c.project(exp.camera)
      return { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2, hitId: exp.pick(p).id }
    })
    if (hit && hit.hitId === 'door') {
      await page.mouse.click(hit.x, hit.y)
      return { note: 'clicked-closing-leaf' }
    }
    await page.locator('#panel [data-enter-cottage]').click()
    return { note: 'clicked-chip-during-close' }
  }

  await page.goto(startUrl, { waitUntil: 'domcontentloaded' })
  await waitForIslandReady(page)

  if (path === 'door-about' || path === 'chip-about' || path === 'double-click' || path === 'rapid-repeat') {
    await page.waitForTimeout(300)
  }

  if (path === 'door-overview') {
    // From overview, Cottage_Door has group='about' (click flies to About view), then clicking the door enters.
    let pt = await projectDoorPoint(page)
    if (!pt || !['door', 'about'].includes(pt.hitId)) {
      pt = await page.evaluate(() => {
        const exp = window.exp
        const dw = exp.island.doorway()
        const pos = dw.center.clone().addScaledVector(dw.outward, 14.5).add(dw.center.clone().set(0, 4.5, 0))
        exp.setPose(pos, dw.center, 0, 0, false)
        exp.camera.updateMatrixWorld()
        const p = dw.center.clone().project(exp.camera)
        const hit = exp.pick(p)
        return { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2, hitId: hit.id, moved: true }
      })
    }
    assert(pt && ['door', 'about'].includes(pt.hitId), `door-overview: cottage not pickable (${JSON.stringify(pt)})`)
    await page.mouse.click(pt.x, pt.y)
    await page.waitForFunction(() => location.hash === '#/about' && window.exp && !window.exp.tweening, null, { timeout: 20000 })
    await page.evaluate(INSTALL_DOOR_PROBE)
    const pt2 = await projectDoorPoint(page)
    assert(pt2 && pt2.hitId === 'door', `door-overview after About: door not pickable (${JSON.stringify(pt2)})`)
    await page.mouse.click(pt2.x, pt2.y)
    return { note: pt.moved ? 'orbited-overview->about->door' : 'overview->about->door' }
  }

  await page.evaluate(INSTALL_DOOR_PROBE)

  if (path === 'door-about') {
    const pt = await projectDoorPoint(page)
    assert(pt && pt.hitId === 'door', `door-about: door not pickable (${JSON.stringify(pt)})`)
    if (spec.device === 'phone') await page.touchscreen.tap(pt.x, pt.y)
    else await page.mouse.click(pt.x, pt.y)
    return {}
  }

  if (path === 'chip-about') {
    const chip = page.locator('#panel [data-enter-cottage]')
    await chip.waitFor({ state: 'visible', timeout: 15000 })
    if (spec.device === 'phone') await chip.tap()
    else await chip.click()
    return {}
  }

  if (path === 'menu-overview' || path === 'menu-projects') {
    await page.locator('#menu-btn').click()
    await page.locator('#menu-enter-cottage').click()
    return {}
  }

  if (path === 'map-then-door') {
    await page.evaluate(() => { location.hash = '#/map' })
    const cottageLink = page.locator('a.mp[data-place="about"]')
    await cottageLink.waitFor({ state: 'visible', timeout: 15000 })
    await page.waitForTimeout(1600)
    await cottageLink.click({ force: true })
    await page.waitForFunction(() => location.hash === '#/about' && window.exp && !window.exp.tweening, null, { timeout: 20000 })
    const pt = await projectDoorPoint(page)
    if (pt && pt.hitId === 'door') {
      if (spec.device === 'phone') await page.touchscreen.tap(pt.x, pt.y)
      else await page.mouse.click(pt.x, pt.y)
    } else {
      await page.locator('#panel [data-enter-cottage]').click()
    }
    return { note: pt?.hitId === 'door' ? 'map->door' : 'map->chip' }
  }

  if (path === 'midflight-about') {
    await page.evaluate(() => { location.hash = '#/about' })
    // Wait until the camera flight is visibly underway and the door projects into the viewport
    await page.waitForFunction(() => {
      const exp = window.exp
      if (!exp?.tweening) return false
      const dw = exp.island.doorway()
      if (!dw) return false
      const p = dw.center.clone().project(exp.camera)
      if (p.z > 1 || Math.abs(p.x) > 0.9 || Math.abs(p.y) > 0.9) return false
      return exp.pick(p).id === 'door'
    }, null, { timeout: 10000 })
    const pt = await projectDoorPoint(page)
    assert(pt && pt.hitId === 'door', `midflight-about: door disappeared (${JSON.stringify(pt)})`)
    await page.mouse.click(pt.x, pt.y)
    return { note: 'clicked-midflight' }
  }

  if (path === 'double-click') {
    const pt = await projectDoorPoint(page)
    assert(pt && pt.hitId === 'door', `double-click: door not pickable (${JSON.stringify(pt)})`)
    await page.mouse.dblclick(pt.x, pt.y, { delay: 40 })
    await page.waitForTimeout(80)
    await page.mouse.click(pt.x, pt.y)
    return {}
  }

  if (path === 'rapid-repeat') {
    const chip = page.locator('#panel [data-enter-cottage]')
    await chip.waitFor({ state: 'visible', timeout: 15000 })
    await page.evaluate(() => {
      const btn = document.querySelector('#panel [data-enter-cottage]')
      for (let i = 0; i < 6; i++) btn.click()
    })
    return {}
  }

  if (path === 'walk-e' || path === 'walk-touch') {
    await page.waitForFunction(() => document.querySelector('#toggle-walk')?.getAttribute('aria-disabled') === 'false', null, { timeout: 30000 })
    await page.locator('#menu-btn').click()
    await page.locator('#toggle-walk').click()
    await page.waitForFunction(() => window.walk?.active, null, { timeout: 60000 })
    await page.evaluate(() => {
      const island = window.exp.island
      const dw = island.doorway()
      const start = dw.center.clone().addScaledVector(dw.outward, 2.0)
      island.group.worldToLocal(start)
      window.walk.warp(start.x, start.z)
      const door = island.group.worldToLocal(dw.center.clone())
      window.walk.camYaw = Math.atan2(-(door.x - start.x), -(door.z - start.z))
    })
    if (path === 'walk-touch') {
      const pad = page.locator('#walk-pad')
      const rect = await pad.boundingBox()
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
      await page.mouse.down()
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height * 0.1)
      await page.waitForTimeout(260)
      await page.mouse.up()
    } else {
      await page.keyboard.down('w')
      await page.waitForTimeout(260)
      await page.keyboard.up('w')
    }
    await page.waitForFunction(() => window.walk?.state().near === 'door', null, { timeout: 10000 })
    await page.evaluate(INSTALL_DOOR_PROBE)
    if (path === 'walk-touch') await page.locator('[data-walk-act]').tap()
    else await page.keyboard.press('e')
    return {}
  }

  throw new Error(`Unknown path: ${path}`)
}

async function runSingle(browser, spec, runIdx, origin, saveFilmstrip, saveTrace) {
  const vp = VIEWPORTS[spec.device]
  const context = await browser.newContext({
    viewport: vp.viewport,
    deviceScaleFactor: vp.deviceScaleFactor,
    isMobile: vp.isMobile,
    hasTouch: vp.hasTouch,
    reducedMotion: spec.motion,
  })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)

  // Warm cache: pre-load island and cottage once before measuring
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin || allowExternal) return route.continue()
    return route.fulfill({ status: 204, body: '' })
  })

  if (spec.cache === 'cold') {
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  }

  await page.addInitScript(INIT_SCRIPT)

  const errors = []
  const blockedNoise = []
  const warnings = []
  let cottageNavRequests = 0
  let filmstripFrames = []

  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    const txt = m.text()
    if (/AudioContext was not allowed to start/.test(txt)) return
    if (!allowExternal && /@firebase\/firestore.*Could not reach Cloud Firestore backend|WebChannelConnection RPC 'Listen' stream/.test(txt)) {
      blockedNoise.push(txt)
      return
    }
    if (m.type() === 'error') errors.push(`console.error: ${txt}`)
    else if (m.type() === 'warning') warnings.push(`console.warn: ${txt}`)
  })
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (req.isNavigationRequest() && url.origin === origin && url.pathname === '/cottage/') {
      cottageNavRequests++
    }
  })

  if (spec.cache === 'warm') {
    // Visit island and cottage once unthrottled to populate browser HTTP cache
    await page.goto(`${origin}/?skip#/about`, { waitUntil: 'domcontentloaded' })
    await waitForIslandReady(page)
    await page.goto(`${origin}/cottage/?from=door`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('body.ready #room', { timeout: 45000 })
    await page.waitForTimeout(300)
  }
  cottageNavRequests = 0

  if (spec.cpu > 1) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: spec.cpu })
  }
  if (NETWORKS[spec.net]) {
    await cdp.send('Network.emulateNetworkConditions', NETWORKS[spec.net])
  }

  let tracing = false
  let screencasting = false
  if (saveFilmstrip) {
    screencasting = true
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 65, maxWidth: 640, maxHeight: 400, everyNthFrame: 1 })
    cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
      if (screencasting) filmstripFrames.push({ ts: metadata.timestamp, data })
      try { await cdp.send('Page.screencastFrameAck', { sessionId }) } catch {}
    })
  }

  const tag = `${spec.path}-${spec.device}-${spec.motion}-${spec.cache}-cpu${spec.cpu}-${spec.net}-r${runIdx}`
  try {
    const entryMeta = await performEntry(page, spec, origin)

    if (saveTrace) {
      await cdp.send('Tracing.start', {
        categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing'].join(','),
      })
      tracing = true
    }

    const navStart = Date.now()
    await page.waitForURL((u) => u.pathname === '/cottage/', { timeout: 25000 })
    const navArrivalMs = Date.now() - navStart
    if (screencasting) {
      screencasting = false
      await cdp.send('Page.stopScreencast')
      const fDir = join(outDir, `frames-${tag}`)
      mkdirSync(fDir, { recursive: true })
      const maxKeep = 48
      const keep = filmstripFrames.length <= maxKeep
        ? filmstripFrames
        : Array.from({ length: maxKeep }, (_, i) => filmstripFrames[Math.floor((i * (filmstripFrames.length - 1)) / (maxKeep - 1))])
      keep.forEach((f, i) => {
        writeFileSync(join(fDir, `${String(i).padStart(2, '0')}.jpg`), Buffer.from(f.data, 'base64'))
      })
    }
    const doorFrames = await page.evaluate(() => {
      try { return JSON.parse(sessionStorage.getItem('qa-door-frames') || '[]') } catch { return [] }
    })
    const doorSummary = summarizeDoorFrames(doorFrames, spec.path === 'return-closing-door')

    await page.waitForSelector('body.ready #room', { timeout: 45000 })
    // Wait until veil is hidden + 3.5 s so loadTree, fillInMaps, fireside, and ensureCabinet settle
    await page.waitForFunction(() => {
      const v = document.querySelector('#veil')
      return v && (parseFloat(getComputedStyle(v).opacity) < 0.05 || getComputedStyle(v).visibility === 'hidden')
    }, null, { timeout: 45000 })
    await page.waitForTimeout(3500)

    let traceEvents = null
    if (tracing) {
      traceEvents = await new Promise((resolve) => {
        const chunks = []
        cdp.on('Tracing.dataCollected', (e) => chunks.push(...e.value))
        cdp.once('Tracing.tracingComplete', () => resolve(chunks))
        void cdp.send('Tracing.end')
      })
      writeFileSync(join(outDir, `trace-${tag}.json`), JSON.stringify(traceEvents))
    }

    const cottage = await page.evaluate(() => {
      const rec = window.__cottagePerf || {}
      const maxArr = (arr) => arr?.length ? Math.round(Math.max(...arr) * 10) / 10 : 0
      const longestTask = rec.longTasks?.length ? Math.max(...rec.longTasks.map((t) => t.duration)) : 0
      const nav = performance.getEntriesByType('navigation')[0]
      const resources = performance.getEntriesByType('resource').map((r) => ({
        name: r.name.replace(location.origin, ''),
        type: r.initiatorType,
        size: r.transferSize,
        start: Math.round(r.startTime),
        dur: Math.round(r.duration),
      }))
      return {
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        firstRenderAt: rec.firstRenderAt,
        veilGoneClassAt: rec.veilGoneClassAt,
        veilHiddenAt: rec.veilHiddenAt,
        readyAt: rec.readyAt,
        longestTaskMs: Math.round(longestTask),
        longTaskCount: rec.longTasks?.length ?? 0,
        longTasks: rec.longTasks ?? [],
        maxRafGapMs: maxArr(rec.rafGaps?.map((g) => g.gap)),
        maxRafGapDuringVeilMs: maxArr(rec.rafGapsDuringVeil),
        maxRafGapAfterVeilMs: maxArr(rec.rafGapsAfterVeil),
        contextLost: !!rec.contextLost,
        mapsDone: !!window.cottage?.mapsDone,
        hasTree: !!window.cottage?.tree,
        resources,
      }
    })

    const ok = doorSummary.ok && cottageNavRequests === 1 && !cottage.contextLost && errors.length === 0
    return {
      tag,
      spec,
      entryMeta,
      ok,
      cottageNavRequests,
      navArrivalMs,
      door: doorSummary,
      cottage,
      errors,
      warnings,
      blockedNoiseCount: blockedNoise.length,
    }
  } catch (err) {
    const diag = await page.evaluate(() => ({
      url: location.href,
      tweening: window.exp?.tweening ?? null,
      hudInert: document.querySelector('#hud')?.inert ?? null,
      panelOpen: document.querySelector('#panel')?.classList.contains('open') ?? null,
      frames: JSON.parse(sessionStorage.getItem('qa-door-frames') || '[]').length,
    })).catch(() => null)
    return {
      tag,
      spec,
      ok: false,
      cottageNavRequests,
      error: String(err),
      diag,
      door: { ok: false, reason: String(err) },
      cottage: null,
      errors,
      warnings,
    }
  } finally {
    await context.close()
  }
}

async function main() {
  const cases = buildCases()
  const totalRuns = cases.reduce((acc, c) => acc + c.runs, 0)
  const needsPreview = cases.some((c) => !c.dev)
  const needsDev = cases.some((c) => c.dev)

  const preview = needsPreview ? await startPreview() : null
  const dev = needsDev ? await startDev() : null
  let browser = null
  const results = []

  try {
    let runCounter = 0
    for (const spec of cases) {
      const origin = spec.dev ? dev.origin : preview.origin
      for (let r = 1; r <= spec.runs; r++) {
        // Recycle Chrome every 4 runs to avoid SwiftShader/GPU context exhaustion.
        if (!browser || runCounter % 4 === 0) {
          await browser?.close()
          browser = await chromium.launch({
            channel: 'chrome',
            headless: !headed,
          })
        }
        runCounter++
        const saveFilm = doFilmstrip && r === 1
        const saveTr = doTrace && r === 1 && spec.path === 'door-about' && spec.cpu === 4
        const res = await runSingle(browser, spec, r, origin, saveFilm, saveTr)
        results.push(res)
        const dStr = res.door
          ? `door=${res.door.ok ? 'OK' : 'FAIL'}(mid=${res.door.visibleSwingFrames},presOpen=${res.door.presentedOpenFrames},max=${res.door.maxVisibleDeg}°,vis=${res.door.visibleDurationMs}ms${res.door.ok ? '' : ' ' + res.door.reason})`
          : 'door=?'
        const cStr = res.cottage
          ? `cottage(ready=${res.cottage.readyAt}ms,veil=${res.cottage.veilHiddenAt}ms,maxTask=${res.cottage.longestTaskMs}ms,maxGapVeil=${res.cottage.maxRafGapDuringVeilMs}ms,maxGapAfter=${res.cottage.maxRafGapAfterVeilMs}ms)`
          : `cottage=FAIL(${res.error})`
        const eStr = res.errors.length ? ` errs=${res.errors.length}` : ''
        console.log(`[${String(runCounter).padStart(2)}/${totalRuns}] ${res.ok ? 'PASS' : 'FAIL'} ${res.tag} · ${dStr} · ${cStr}${eStr}`)
      }
    }

    const passedDoor = results.filter((r) => r.door?.ok).length
    const passedAll = results.filter((r) => r.ok).length
    const x4 = results.filter((r) => r.spec.cpu === 4 && r.cottage)
    const maxTaskX4 = x4.length ? Math.max(...x4.map((r) => r.cottage.longestTaskMs)) : null
    const medianReadyX4 = x4.length ? [...x4.map((r) => r.cottage.readyAt ?? 0)].sort((a, b) => a - b)[Math.floor(x4.length / 2)] : null
    const medianVeilX4 = x4.length ? [...x4.map((r) => r.cottage.veilHiddenAt ?? 0)].sort((a, b) => a - b)[Math.floor(x4.length / 2)] : null
    const maxGapVeilX4 = x4.length ? Math.max(...x4.map((r) => r.cottage.maxRafGapDuringVeilMs)) : null
    const maxGapAfterX4 = x4.length ? Math.max(...x4.map((r) => r.cottage.maxRafGapAfterVeilMs)) : null

    const summary = {
      label,
      mode,
      date: new Date().toISOString(),
      totalRuns: results.length,
      passedDoor,
      passedAll,
      failedRuns: results.filter((r) => !r.ok).map((r) => ({ tag: r.tag, reason: r.door?.reason, errors: r.errors })),
      x4Stats: {
        samples: x4.length,
        maxLongestTaskMs: maxTaskX4,
        medianReadyMs: medianReadyX4,
        medianVeilHiddenMs: medianVeilX4,
        maxRafGapDuringVeilMs: maxGapVeilX4,
        maxRafGapAfterVeilMs: maxGapAfterX4,
      },
      results,
    }
    writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 2))
    console.log('\n--- SUMMARY ---')
    console.log(`Door swings passed: ${passedDoor}/${results.length}`)
    console.log(`Overall passed:     ${passedAll}/${results.length}`)
    console.log(`x4 CPU cottage:     samples=${x4.length} · maxTask=${maxTaskX4}ms · medianReady=${medianReadyX4}ms · medianVeil=${medianVeilX4}ms · maxGapVeil=${maxGapVeilX4}ms · maxGapAfter=${maxGapAfterX4}ms`)
    console.log(`Saved: ${join(outDir, 'summary.json')}`)

    if (mode === 'verify' && passedAll !== results.length) {
      process.exitCode = 1
    }
  } finally {
    await browser?.close()
    await preview?.close()
    await dev?.close()
  }
}

await main()
