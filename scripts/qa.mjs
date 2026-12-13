#!/usr/bin/env node
/**
 * QA harness: photographs every view of the site and measures how fast it runs, so a change can be
 * judged from before/after pictures and numbers.
 *
 *   npm run qa                                  build, shoot everything; the run is named after the commit
 *   npm run qa -- --label before                name the run
 *   npm run qa -- --views about,contact         only these views (see VIEWS below)
 *   npm run qa -- --no-build                    reuse dist/ as it is
 *   npm run qa -- --dev http://localhost:5173   shoot a running dev server instead (no build, no size report)
 *   npm run qa -- --no-perf | --perf-only       skip, or only run, the performance pass
 *   npm run qa -- --compare before after        write qa/compare.html for two earlier runs
 *   npm run qa -- --headed                      show the browser while it works
 *
 * Output: qa/<label>/*.jpg, perf.json and index.html (a contact sheet). Limits live in qa/budget.json.
 * Drives the installed Google Chrome through Playwright; headless Chrome on macOS renders with the real GPU.
 */
import { chromium } from 'playwright'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { extname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const QA = join(ROOT, 'qa')
const DIST = join(ROOT, 'dist')

const VIEWS = {
  overview: '#/', about: '#/about', projects: '#/projects', contact: '#/contact', creative: '#/creative',
  photography: '#/creative/photography', games: '#/creative/games', video: '#/creative/video',
  studio: '#/creative/studio', chess: '#/chess', fishing: '#/fishing', map: '#/map', simple: '#/simple',
}
const VIEWPORTS = {
  // a Retina laptop, saved at CSS size; a phone (touch + small screen puts the app on its low tier); the same
  // phone on its side, where the panel is on the right and there is little height
  desktop: { context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, scale: 'css' },
  phone: { context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, scale: 'device' },
  landscape: { context: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, scale: 'css' },
}
const TIMES = ['day', 'night']
const PERF_SCENES = ['overview', 'photography', 'fishing']
const SAMPLE_MS = 6000

// ------------------------------------------------------------------ arguments
const argv = process.argv.slice(2)
const flag = (name) => argv.includes(`--${name}`)
const value = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const devUrl = value('dev')
const views = value('views') ? value('views').split(',').map((v) => v.trim()) : Object.keys(VIEWS)
const doShots = !flag('perf-only')
const doPerf = !flag('no-perf')
const started = Date.now()
const problems = []
let label = ''
let out = ''
let browser = null

// ------------------------------------------------------------------ run (called at the bottom, once every constant exists)
async function main() {
  if (flag('compare')) {
    const i = argv.indexOf('--compare')
    const [a, b] = [argv[i + 1], argv[i + 2]]
    if (!a || !b) fail('usage: npm run qa -- --compare <labelA> <labelB>')
    for (const l of [a, b]) if (!existsSync(join(QA, l, 'perf.json'))) fail(`no run named "${l}" in qa/`)
    writeFileSync(join(QA, 'compare.html'), compareHtml(a, b))
    console.log(`qa/compare.html: ${a} vs ${b}`)
    return
  }
  for (const v of views) if (!VIEWS[v]) fail(`unknown view "${v}"; choose from ${Object.keys(VIEWS).join(', ')}`)
  label = (value('label') ?? defaultLabel()).replace(/[^\w.-]/g, '-')
  out = join(QA, label)
  mkdirSync(out, { recursive: true })

  let server = null
  try {
    let base = devUrl?.replace(/\/$/, '')
    if (!base) {
      if (!flag('no-build')) {
        console.log('building…')
        execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] })
      }
      ;({ server, base } = await startPreview())
    }
    browser = await chromium.launch({ channel: 'chrome', headless: !flag('headed') })
    const gpu = await gpuName(browser)
    console.log(`${base} · ${gpu}`)
    if (/swiftshader|llvmpipe|software/i.test(gpu)) {
      problems.push(`GPU is software-rendered (${gpu}): frame times are meaningless; try --headed`)
    }

    const shots = []
    if (doShots) {
      const sets = Object.keys(VIEWPORTS).flatMap((vp) => TIMES.map((time) => ({ vp, time })))
      const results = await Promise.all(sets.map(({ vp, time }) => shootSet(base, vp, time)))
      shots.push(...results.flat())
      console.log(`${shots.length} screenshots`)
    }

    // measured alone, after the screenshots, so nothing else competes for the GPU
    const perf = doPerf ? await measure(base) : null
    const sizes = devUrl ? null : distSizes()
    // re-running only one half (--perf-only / --no-perf) keeps the other half of an earlier run with this label
    const earlier = existsSync(join(out, 'perf.json')) ? JSON.parse(readFileSync(join(out, 'perf.json'), 'utf8')) : null
    const report = {
      label, commit: git(['rev-parse', '--short', 'HEAD']), dirty: isDirty(), date: new Date().toISOString(), gpu,
      perf: doPerf ? perf : earlier?.perf ?? null,
      sizes,
      shots: doShots ? shots : earlier?.shots ?? [],
      problems,
    }
    report.budget = checkBudget(report)
    writeFileSync(join(out, 'perf.json'), JSON.stringify(report, null, 2))
    writeFileSync(join(out, 'index.html'), sheetHtml(report))
    printSummary(report)
    if (problems.length || report.budget.some((b) => b.ok === false)) process.exitCode = 1
  } finally {
    await browser?.close()
    server?.kill()
  }
}

// ------------------------------------------------------------------ screenshots
async function shootSet(base, vp, time) {
  const context = await browser.newContext(VIEWPORTS[vp].context)
  const page = await context.newPage()
  watch(page, `${vp}/${time}`)
  const taken = []
  const island = views.filter((v) => v !== 'simple')
  try {
    await page.goto(`${base}/?skip&time=${time}`)
    await waitForIntro(page)
    for (const view of island) {
      if (view !== 'overview' || taken.length) await route(page, VIEWS[view])
      await settle(page, view)
      await holdStill(page)
      taken.push(await shot(page, vp, time, view))
    }
    if (views.includes('simple') && time === 'day') {
      await route(page, VIEWS.simple)
      await page.waitForTimeout(600)
      taken.push(await shot(page, vp, time, 'simple', true))
    }
  } catch (e) {
    problems.push(`[${vp}/${time}] stopped early: ${e.message.split('\n')[0]}`)
  } finally {
    await context.close()
  }
  return taken
}

async function shot(page, vp, time, view, fullPage = false) {
  const file = `${vp}-${time}-${view}.jpg`
  await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 88, scale: VIEWPORTS[vp].scale, fullPage })
  return { file, vp, time, view }
}

/** Change the route and resolve once the app has handled it (main.ts listens first, so this runs after). */
function route(page, hash) {
  return page.evaluate((h) => new Promise((done) => {
    if (location.hash === h || (h === '#/' && !location.hash)) return done()
    addEventListener('hashchange', () => done(), { once: true })
    location.hash = h
  }), hash)
}

/**
 * Stop the island's bob (±0.22 m) and tilt for the shot, as a close-up already does: otherwise every compare shows
 * the whole island a few pixels up or down. The next route lets it float again.
 */
async function holdStill(page) {
  await page.evaluate(() => new Promise((done) => {
    window.exp.island.settle(true, true)
    requestAnimationFrame(() => requestAnimationFrame(done))
  }))
}

function waitForIntro(page) {
  return page.waitForFunction(() => {
    const exp = window.exp
    return exp && document.querySelector('#loader')?.classList.contains('gone') && !exp.tweening
      && !document.querySelector('#hud')?.classList.contains('hidden')
  }, undefined, { timeout: 45000, polling: 100 })
}

/** Camera tween finished, the panel (or the island map, the chess game, the arcade's deck, the fishing dock) open or shut, its
 *  slide-in done and its images and fonts loaded. */
async function settle(page, view) {
  const want = view === 'overview' || view === 'fishing' ? 'none' : view === 'map' ? 'map' : view === 'chess' ? 'chess' : 'panel'
  await page.waitForFunction(([want, view]) => {
    const exp = window.exp, panel = document.querySelector('#panel'), map = document.querySelector('#map')
    return exp && !exp.tweening && panel.classList.contains('open') === (want === 'panel')
      && !!map?.classList.contains('shown') === (want === 'map')
      && !!document.querySelector('.chess')?.classList.contains('open') === (want === 'chess')
      // (the arcade is the admin's for now: a visitor, as here, gets its "coming soon" panel and no deck)
      && !document.querySelector('.arcade')?.classList.contains('open')
      && (view !== 'fishing' || document.querySelector('.fishing-ui')?.hidden === false)
  }, [want, view], { timeout: 20000, polling: 100 })
  await page.waitForTimeout(want === 'none' ? 500 : 1000)
  await page.evaluate(() => Promise.race([
    Promise.all([
      document.fonts.ready,
      ...[...document.querySelectorAll('#panel img, #map img')].filter((i) => !i.complete && i.loading !== 'lazy')
        .map((i) => new Promise((r) => { i.addEventListener('load', r); i.addEventListener('error', r) })),
    ]),
    new Promise((r) => setTimeout(r, 5000)),
  ]))
}

function watch(page, tag) {
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return
    // ?skip presses "enter" from script, so Chrome refuses to start audio; a real visitor's click does not
    if (/AudioContext was not allowed to start/.test(m.text())) return
    problems.push(`[${tag}] console.${m.type()}: ${m.text()}`)
  })
  page.on('pageerror', (e) => problems.push(`[${tag}] uncaught: ${e.message}`))
  page.on('requestfailed', (r) => {
    const why = r.failure()?.errorText ?? ''
    // aborted = the page dropped it on purpose (panel re-render, lightbox reset)
    if (!/ERR_ABORTED/.test(why)) problems.push(`[${tag}] request failed: ${r.url()} ${why}`)
  })
}

// ------------------------------------------------------------------ performance
async function measure(base) {
  // a separate Chrome without vsync or the 60 fps cap: frame times then show the real GPU cost, not the display rate
  const uncapped = await chromium.launch({
    channel: 'chrome', headless: !flag('headed'), args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'],
  })
  try { return await measureIn(uncapped, base) } finally { await uncapped.close() }
}

async function measureIn(b, base) {
  const context = await b.newContext(VIEWPORTS.desktop.context)
  const page = await context.newPage()
  watch(page, 'perf')
  const requested = new Set()
  page.on('requestfinished', (r) => requested.add(r.url()))
  const t0 = Date.now()
  await page.goto(`${base}/?skip&time=day`)
  await page.waitForFunction(() => document.querySelector('#loader')?.classList.contains('gone'), undefined, { timeout: 45000 })
  const readyMs = Date.now() - t0
  await waitForIntro(page)
  // frame times measure the GPU's cost, so close-ups render every frame here, not at their resting 30 fps
  await page.evaluate(() => { window.exp.idleCap = false })
  const atIntroEnd = [...requested]   // what a first visit downloads, before any section is opened
  const scenes = {}
  for (const view of PERF_SCENES) {
    await route(page, VIEWS[view])
    await settle(page, view)
    scenes[view] = await page.evaluate(sample, SAMPLE_MS)
  }
  await context.close()
  return { readyMs, scenes, firstLoad: devUrl ? null : firstLoad(atIntroEnd, base) }
}

/** Runs in the page: frame intervals plus per-frame renderer stats, summed over every pass of the composer. */
async function sample(ms) {
  const exp = window.exp, r = exp.renderer, c = exp.composer
  const frames = [], inRender = [], calls = [], tris = []
  const render = c.render
  r.info.autoReset = false
  c.render = function (dt) {
    r.info.reset()
    const t = performance.now()
    render.call(this, dt)
    inRender.push(performance.now() - t)
    calls.push(r.info.render.calls)
    tris.push(r.info.render.triangles)
  }
  await new Promise((done) => {
    const end = performance.now() + ms
    let last = 0
    const tick = (now) => {
      if (last) frames.push(now - last)
      last = now
      if (now < end) requestAnimationFrame(tick); else done()
    }
    requestAnimationFrame(tick)
  })
  delete c.render
  r.info.autoReset = true
  const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0 }
  const r1 = (x) => Math.round(x * 10) / 10
  return {
    fps: r1(frames.length / (ms / 1000)),
    frameMedianMs: r1(pct(frames, 0.5)),
    frameP95Ms: r1(pct(frames, 0.95)),
    renderMedianMs: r1(pct(inRender, 0.5)),   // time inside composer.render, GPU waits included
    renderP95Ms: r1(pct(inRender, 0.95)),
    drawCalls: pct(calls, 0.5),
    drawCallsMax: Math.max(0, ...calls),
    triangles: pct(tris, 0.5),
    programs: r.info.programs?.length ?? 0,
    textures: r.info.memory.textures,
    geometries: r.info.memory.geometries,
    pixelRatio: r1(r.getPixelRatio() * 100) / 100,
    tier: exp.q.tier,
    heapMB: performance.memory ? r1(performance.memory.usedJSHeapSize / 1048576) : null,
  }
}

async function gpuName(b) {
  const page = await b.newPage()
  const name = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return 'no WebGL2'
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  })
  await page.close()
  return name
}

// ------------------------------------------------------------------ sizes
const TEXT = new Set(['.js', '.css', '.html', '.json', '.svg', '.mjs'])

function fileSizes(path) {
  const raw = statSync(path).size
  const gz = TEXT.has(extname(path)) ? gzipSync(readFileSync(path), { level: 9 }).length : raw
  return { raw, gz }
}

/** What a first visit downloads, from the files the page asked the preview server for (gzip for text). */
function firstLoad(urls, base) {
  let raw = 0, transfer = 0, files = 0
  const external = []
  for (const u of urls) {
    if (!u.startsWith(base)) { external.push(new URL(u).host); continue }
    const p = join(DIST, decodeURIComponent(new URL(u).pathname))
    const f = existsSync(p) && statSync(p).isFile() ? p : existsSync(join(p, 'index.html')) ? join(p, 'index.html') : null
    if (!f) continue
    const s = fileSizes(f)
    raw += s.raw; transfer += s.gz; files++
  }
  return { files, rawMB: mb(raw), transferMB: mb(transfer), externalHosts: [...new Set(external)] }
}

/**
 * The island's own code: the scripts and styles dist/index.html loads, and every chunk they import, now or later
 * (the map, the stats overlay). Other pages' code (the cottage) is left out: the island never loads it.
 */
function islandFiles() {
  const assets = join(DIST, 'assets')
  const seen = new Set()
  const queue = [...readFileSync(join(DIST, 'index.html'), 'utf8').matchAll(/assets\/([\w.-]+\.(?:js|css))/g)].map((m) => m[1])
  while (queue.length) {
    const name = queue.pop()
    if (seen.has(name) || !existsSync(join(assets, name))) continue
    seen.add(name)
    if (name.endsWith('.js')) for (const m of readFileSync(join(assets, name), 'utf8').matchAll(/([\w-]+-[\w-]{8}\.(?:js|css))/g)) queue.push(m[1])
  }
  return new Set([...seen].map((n) => join(assets, n)))
}

function distSizes() {
  const standalone = join(DIST, 'play') + sep
  const island = islandFiles()
  const by = { js: { raw: 0, gz: 0 }, css: { raw: 0, gz: 0 }, models: 0, images: 0, other: 0, games: 0, total: 0 }
  for (const f of walk(DIST)) {
    if (f.startsWith(standalone)) {
      const bytes = statSync(f).size
      by.games += bytes
      by.total += bytes
      continue
    }
    const ext = extname(f), s = fileSizes(f)
    by.total += s.raw
    if (ext === '.js' || ext === '.css') {
      if (!island.has(f)) { by.other += s.raw; continue }
      const k = ext === '.js' ? by.js : by.css
      k.raw += s.raw; k.gz += s.gz
    }
    else if (ext === '.glb' || ext === '.gltf' || ext === '.bin') by.models += s.raw
    else if (['.webp', '.jpg', '.jpeg', '.png', '.ktx2', '.avif'].includes(ext)) by.images += s.raw
    else by.other += s.raw
  }
  return {
    jsKB: kb(by.js.raw), jsGzipKB: kb(by.js.gz), cssKB: kb(by.css.raw), cssGzipKB: kb(by.css.gz),
    modelsMB: mb(by.models), imagesMB: mb(by.images), otherMB: mb(by.other), gamesMB: mb(by.games), distMB: mb(by.total),
  }
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)])
}
const kb = (b) => Math.round(b / 102.4) / 10
const mb = (b) => Math.round(b / 10485.76) / 100

// ------------------------------------------------------------------ budget
function checkBudget(report) {
  const path = join(QA, 'budget.json')
  if (!existsSync(path)) return []
  const budget = JSON.parse(readFileSync(path, 'utf8')).limits
  const scenes = Object.values(report.perf?.scenes ?? {})
  const worst = (k) => scenes.length ? Math.max(...scenes.map((s) => s[k])) : null
  const actual = {
    frameP95Ms: worst('frameP95Ms'),
    drawCalls: worst('drawCalls'),
    triangles: worst('triangles'),
    jsGzipKB: report.sizes?.jsGzipKB ?? null,
    firstLoadTransferMB: report.perf?.firstLoad?.transferMB ?? null,
    readyMs: report.perf?.readyMs ?? null,
    consoleProblems: report.problems.length,
  }
  return Object.entries(budget).map(([metric, max]) => {
    const v = actual[metric]
    return { metric, value: v, max, ok: v == null ? null : v <= max }
  })
}

// ------------------------------------------------------------------ report
function printSummary(report) {
  const secs = Math.round((Date.now() - started) / 1000)
  console.log(`\nqa/${report.label}/  (${report.shots.length} shots, ${secs}s)`)
  for (const [view, s] of Object.entries(report.perf?.scenes ?? {})) {
    console.log(`  ${view.padEnd(12)} ${s.fps} fps · p95 ${s.frameP95Ms} ms · render ${s.renderMedianMs} ms · ${s.drawCalls} calls · ${(s.triangles / 1000).toFixed(0)}k tris · dpr ${s.pixelRatio} · ${s.tier}`)
  }
  if (report.perf?.firstLoad) console.log(`  first load   ${report.perf.firstLoad.transferMB} MB over the wire (${report.perf.firstLoad.files} files), ready in ${report.perf.readyMs} ms`)
  if (report.sizes) console.log(`  bundle       JS ${report.sizes.jsKB} KB (${report.sizes.jsGzipKB} KB gzip) · CSS ${report.sizes.cssGzipKB} KB gzip · dist ${report.sizes.distMB} MB (games ${report.sizes.gamesMB} MB)`)
  if (report.budget.length) {
    console.log('  budget')
    for (const b of report.budget) console.log(`    ${b.ok === null ? '·' : b.ok ? '✅' : '⚠️ '} ${b.metric.padEnd(20)} ${String(b.value ?? '–').padStart(8)}  (max ${b.max})`)
  }
  if (report.problems.length) {
    console.log(`  ${report.problems.length} problem(s):`)
    for (const p of report.problems.slice(0, 20)) console.log(`    ${p}`)
  }
  const prev = previousRun(report.label)
  console.log(`\nopen qa/${report.label}/index.html${prev ? `  ·  compare: npm run qa -- --compare ${prev} ${report.label}` : ''}`)
}

function previousRun(current) {
  if (!existsSync(QA)) return null
  const runs = readdirSync(QA, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== current && existsSync(join(QA, d.name, 'perf.json')))
    .map((d) => ({ name: d.name, t: statSync(join(QA, d.name, 'perf.json')).mtimeMs }))
    .sort((a, b) => b.t - a.t)
  return runs[0]?.name ?? null
}

const STYLE = `body{font:14px/1.4 system-ui,sans-serif;margin:24px;background:#f6f3ee;color:#2d2a33}
h1{font-size:20px}h2{font-size:15px;margin:28px 0 8px}table{border-collapse:collapse;margin:8px 0}
td,th{padding:3px 10px;border-bottom:1px solid #ddd;text-align:right}td:first-child,th:first-child{text-align:left}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px}
figure{margin:0}img{width:100%;border-radius:6px;box-shadow:0 2px 8px #0002;background:#ddd}
figcaption{font-size:12px;color:#666}.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.phone img{max-width:260px}.bad{color:#b3261e}.good{color:#1e7b34}.missing{padding:40px;text-align:center;color:#999;background:#eee;border-radius:6px}`

function perfTable(reports) {
  const rows = []
  const scenes = [...new Set(reports.flatMap((r) => Object.keys(r.perf?.scenes ?? {})))]
  const keys = ['fps', 'frameP95Ms', 'renderMedianMs', 'drawCalls', 'triangles', 'programs', 'pixelRatio']
  for (const s of scenes) for (const k of keys) rows.push([`${s} · ${k}`, ...reports.map((r) => r.perf?.scenes?.[s]?.[k])])
  rows.push(['first load MB (gzip)', ...reports.map((r) => r.perf?.firstLoad?.transferMB)])
  rows.push(['ready ms', ...reports.map((r) => r.perf?.readyMs)])
  for (const k of ['jsGzipKB', 'cssGzipKB', 'modelsMB', 'imagesMB', 'gamesMB', 'distMB']) rows.push([k, ...reports.map((r) => r.sizes?.[k])])
  rows.push(['console problems', ...reports.map((r) => r.problems.length)])
  const head = `<tr><th>metric</th>${reports.map((r) => `<th>${esc(r.label)}</th>`).join('')}${reports.length === 2 ? '<th>change</th>' : ''}</tr>`
  const body = rows.map(([name, ...vals]) => {
    let delta = ''
    if (reports.length === 2 && typeof vals[0] === 'number' && typeof vals[1] === 'number' && vals[0] !== vals[1]) {
      const d = Math.round((vals[1] - vals[0]) * 100) / 100
      delta = `${d > 0 ? '+' : ''}${d}`
    }
    return `<tr><td>${esc(name)}</td>${vals.map((v) => `<td>${v ?? '–'}</td>`).join('')}${reports.length === 2 ? `<td>${delta}</td>` : ''}</tr>`
  }).join('')
  return `<table>${head}${body}</table>`
}

function sheetHtml(r) {
  const groups = Object.keys(VIEWPORTS).map((vp) => {
    const list = r.shots.filter((s) => s.vp === vp)
    if (!list.length) return ''
    return `<h2>${vp}</h2><div class="grid ${vp}">${list.map((s) => `<figure><a href="${esc(s.file)}"><img loading="lazy" src="${esc(s.file)}"></a><figcaption>${esc(s.view)} · ${esc(s.time)}</figcaption></figure>`).join('')}</div>`
  }).join('')
  const budget = r.budget.length ? `<h2>budget</h2><table>${r.budget.map((b) => `<tr><td>${esc(b.metric)}</td><td class="${b.ok === false ? 'bad' : 'good'}">${b.value ?? '–'}</td><td>max ${b.max}</td></tr>`).join('')}</table>` : ''
  const probs = r.problems.length ? `<h2 class="bad">problems</h2><ul>${r.problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''
  return `<!doctype html><meta charset="utf-8"><title>QA ${esc(r.label)}</title><style>${STYLE}</style>
<h1>QA run ${esc(r.label)}</h1><p>${esc(r.commit)}${r.dirty ? ' (uncommitted changes)' : ''} · ${esc(r.date)} · ${esc(r.gpu)}</p>
${perfTable([r])}${budget}${probs}${groups}`
}

function compareHtml(a, b) {
  const [ra, rb] = [a, b].map((l) => JSON.parse(readFileSync(join(QA, l, 'perf.json'), 'utf8')))
  const files = [...new Set([...ra.shots, ...rb.shots].map((s) => s.file))].sort()
  const cell = (l, f) => existsSync(join(QA, l, f))
    ? `<figure><a href="${esc(l)}/${esc(f)}"><img loading="lazy" src="${esc(l)}/${esc(f)}"></a><figcaption>${esc(l)}</figcaption></figure>`
    : `<div class="missing">not in ${esc(l)}</div>`
  const pairs = files.map((f) => `<h2>${esc(f.replace(/\.jpg$/, '').replaceAll('-', ' · '))}</h2><div class="pair ${f.startsWith('phone') ? 'phone' : ''}">${cell(a, f)}${cell(b, f)}</div>`).join('')
  return `<!doctype html><meta charset="utf-8"><title>QA ${esc(a)} vs ${esc(b)}</title><style>${STYLE}</style>
<h1>${esc(a)} → ${esc(b)}</h1>${perfTable([ra, rb])}${pairs}`
}

// ------------------------------------------------------------------ helpers
async function startPreview() {
  if (!existsSync(join(DIST, 'index.html'))) fail('dist/ is empty: run without --no-build')
  const port = await freePort()
  const vite = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  const child = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] })
  let stderr = ''
  child.stderr.on('data', (d) => (stderr += d))
  const base = `http://127.0.0.1:${port}`
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base)).ok) return { server: child, base } } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150))
  }
  child.kill()
  // e.g. Vite refuses a second preview of the same project while another one is running
  fail(`vite preview did not start${stderr ? `:\n${stderr.trim().split('\n').slice(0, 3).join('\n')}` : ''}`)
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.once('error', reject)
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
  })
}

function git(args) {
  try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim() } catch { return '' }
}
function isDirty() { return git(['status', '--porcelain', '--', '.', ':!qa']) !== '' }
function defaultLabel() { return (git(['rev-parse', '--short', 'HEAD']) || 'run') + (isDirty() ? '-dirty' : '') }

function fail(msg) {
  console.error(`qa: ${msg}`)
  process.exit(2)
}

await main()
