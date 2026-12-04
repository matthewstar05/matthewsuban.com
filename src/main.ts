import './styles.css'
import { Vector2, Vector3 } from 'three'
import { Experience } from './core/Experience'
import { G } from './core/globals'
import { Ambient } from './audio/Ambient'
import { creativePanel, section, simplePage } from './ui/panels'
import { labels, type CreativeId, type SectionId } from './content'
import { addScreens } from './world/Screens'

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T

type Route =
  | { kind: 'overview' }
  | { kind: 'section'; id: SectionId }
  | { kind: 'creative'; id: CreativeId }
  | { kind: 'simple' }

const SECTIONS: SectionId[] = ['about', 'projects', 'contact', 'creative']
const CREATIVE: CreativeId[] = ['photography', 'games', 'video', 'studio']
const EXTRA_LABELS: Record<string, { title: string; hint: string }> = {
  windmill: { title: 'the windmill', hint: 'give it a spin' },
}

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if (parts[0] === 'simple') return { kind: 'simple' }
  if (parts[0] === 'creative' && CREATIVE.includes(parts[1] as CreativeId)) return { kind: 'creative', id: parts[1] as CreativeId }
  if (SECTIONS.includes(parts[0] as SectionId)) return { kind: 'section', id: parts[0] as SectionId }
  return { kind: 'overview' }
}
const hrefFor = (id: string) => (CREATIVE.includes(id as CreativeId) ? `#/creative/${id}` : `#/${id}`)

async function boot() {
  const audio = new Ambient()
  document.body.classList.toggle('muted', audio.muted)

  // no WebGL: go straight to the simple page
  const probe = document.createElement('canvas')
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) {
    showSimple(true)
    $('#loader').classList.add('gone')
    return
  }

  const canvas = $<HTMLCanvasElement>('#scene')
  const exp = new Experience(canvas)
  ;(window as any).exp = exp
  const fill = $('#loader-fill'), pct = $('#loader-pct'), text = $('#loader-text')
  await exp.load((p, label) => {
    fill.style.width = `${Math.round(p * 100)}%`
    pct.textContent = String(Math.round(p * 100))
    text.textContent = label
  })
  addScreens(exp.island)
  fill.style.width = '100%'; pct.textContent = '100'; text.textContent = 'ready'
  exp.start()

  // ------------------------------------------------------------------ panel + routing
  const panel = $('#panel'), body = $('#panel-body'), back = $('#back'), hint = $('#hint')
  let entered = false
  let current: Route = { kind: 'overview' }
  let openTimer = 0

  const openPanel = (html: string, delay: number) => {
    clearTimeout(openTimer)
    openTimer = window.setTimeout(() => {
      body.innerHTML = html
      ;(panel.querySelector('.panel-scroll') as HTMLElement).scrollTop = 0
      panel.inert = false
      panel.classList.add('open')
      panel.setAttribute('aria-hidden', 'false')
      panel.setAttribute('aria-labelledby', 'panel-title')
      panel.focus({ preventScroll: true })
      audio.open()
    }, delay)
  }
  const closePanel = () => {
    clearTimeout(openTimer)
    if (panel.classList.contains('open')) audio.close()
    if (panel.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    panel.classList.remove('open')
    panel.setAttribute('aria-hidden', 'true')
    panel.inert = true
  }

  function apply(r: Route) {
    const prev = current
    current = r
    if (r.kind === 'simple') { showSimple(true); exp.paused = true; return }
    if (prev.kind === 'simple') { showSimple(false); exp.paused = false }
    if (!entered) return
    document.querySelectorAll('.hud-nav a').forEach((a) => {
      const on = r.kind !== 'overview' && (a.getAttribute('href') === `#/${r.kind === 'creative' ? 'creative' : r.id}`)
      a.toggleAttribute('aria-current', on)
    })
    if (r.kind === 'overview') {
      closePanel()
      back.classList.add('hidden')
      exp.flyTo(null)
      return
    }
    hint.classList.add('hidden')
    back.classList.remove('hidden')
    const same = prev.kind === r.kind && (prev as any).id === r.id
    exp.flyTo(r.id)
    const html = r.kind === 'section' ? section(r.id) : creativePanel(r.id)
    if (same && panel.classList.contains('open')) return
    // let the camera get most of the way there before the panel slides in
    const wasOpen = panel.classList.contains('open')
    if (wasOpen) { closePanel(); openPanel(html, 650) } else openPanel(html, exp.reducedMotion ? 0 : 900)
  }

  const go = (hash: string) => { if (location.hash !== hash) location.hash = hash; else apply(parse(hash)) }
  const up = () => {
    if (current.kind === 'creative') go('#/creative')
    else if (current.kind !== 'overview') go('#/')
  }
  addEventListener('hashchange', () => apply(parse(location.hash)))
  back.addEventListener('click', up)
  panel.querySelector('.panel-close')!.addEventListener('click', up)
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    if (!$('#lightbox').classList.contains('hidden')) return closeLightbox()
    up()
  })

  // ------------------------------------------------------------------ hover label + clicks on the island
  const label = $('#label'), lTitle = label.querySelector('.label-title')!, lHint = label.querySelector('.label-hint')!
  let lastHover: string | null = null
  const tmp = new Vector3()
  exp.add({
    update: () => {
      const id = entered ? exp.hoverId : null
      document.body.classList.toggle('pointer', !!id)
      if (id !== lastHover) {
        lastHover = id
        if (id) {
          const L = (labels as any)[id] ?? EXTRA_LABELS[id] ?? { title: id, hint: '' }
          lTitle.textContent = L.title
          lHint.textContent = L.hint
          audio.hover()
        }
        label.classList.toggle('show', !!id)
      }
      if (id) {
        const h = exp.island.hotspots.get(id)!
        tmp.copy(h.center).applyMatrix4(exp.island.group.matrixWorld)
        // label sits above the object's top rather than its middle
        tmp.y += 0.6
        tmp.project(exp.camera)
        label.style.left = `${(tmp.x * 0.5 + 0.5) * innerWidth}px`
        label.style.top = `${(-tmp.y * 0.5 + 0.5) * innerHeight}px`
      }
      audio.update(exp.dayNight.night, G.uGust.value)
    },
  })

  let down: { x: number; y: number; t: number } | null = null
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() } })
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !entered) return
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
    const quick = performance.now() - down.t < 450
    down = null
    if (moved > 7 || !quick || exp.tweening) return
    const ndc = new Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
    const hit = exp.pick(ndc)
    if (hit.id === 'windmill') { exp.island.spinBoost = 7; audio.click(); return }
    if (hit.id) {
      audio.click()
      // charms only open their own panel once you are at the tree; from afar the tree comes first
      go(hrefFor(hit.id))
      return
    }
    if (hit.sky && current.kind !== 'overview') up()
  })

  // ------------------------------------------------------------------ panel internals: lightbox, video, tabs
  const lb = $('#lightbox'), lbImg = lb.querySelector('img')!, lbCap = lb.querySelector('.lightbox-caption')!
  function closeLightbox() { lb.classList.add('hidden'); lbImg.src = '' }
  lb.addEventListener('click', closeLightbox)
  document.addEventListener('click', (e) => {
    const el = e.target as HTMLElement
    const img = el.closest<HTMLImageElement>('img[data-lightbox]')
    if (img) {
      lbImg.src = img.currentSrc || img.src
      lbImg.alt = img.alt
      lbCap.textContent = img.dataset.caption ?? ''
      lb.classList.remove('hidden')
      return
    }
    const yt = el.closest<HTMLButtonElement>('button[data-yt]')
    if (yt) {
      const f = document.createElement('iframe')
      f.src = `https://www.youtube-nocookie.com/embed/${yt.dataset.yt}?autoplay=1&rel=0`
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
      f.title = yt.getAttribute('aria-label') ?? 'video'
      yt.replaceWith(f)
      audio.setMuted(true)
      return
    }
    const tab = el.closest<HTMLButtonElement>('[data-tab]')
    if (tab) {
      const root = tab.closest('#panel-body, #simple')!
      root.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === tab)))
      root.querySelectorAll<HTMLElement>('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== tab.dataset.tab))
    }
  })

  // ------------------------------------------------------------------ HUD tools
  const timeBtn = $('#toggle-time'), soundBtn = $('#toggle-sound')
  const syncTime = () => timeBtn.setAttribute('aria-label', exp.dayNight.isNight ? 'Switch to day' : 'Switch to night')
  timeBtn.addEventListener('click', () => { exp.dayNight.toggle(); syncTime(); audio.click() })
  exp.dayNight.listeners.push(syncTime)
  syncTime()
  const syncSound = () => soundBtn.setAttribute('aria-label', audio.muted ? 'Turn sound on' : 'Mute sound')
  soundBtn.addEventListener('click', () => { audio.toggle(); syncSound() })
  syncSound()

  // ------------------------------------------------------------------ enter
  const enter = $<HTMLButtonElement>('#enter')
  enter.disabled = false
  enter.addEventListener('click', () => {
    audio.start()
    $('#loader').classList.add('gone')
    $('#hud').classList.remove('hidden')
    exp.intro(() => {
      entered = true
      const r = parse(location.hash)
      if (r.kind === 'overview') hint.classList.remove('hidden')
      apply(r)
    })
  })
  const r0 = parse(location.hash)
  if (r0.kind === 'simple') apply(r0)
  if (new URLSearchParams(location.search).has('skip')) enter.click()
}

function showSimple(on: boolean) {
  const s = $('#simple')
  if (on && !s.innerHTML) s.innerHTML = simplePage()
  s.classList.toggle('hidden', !on)
  $('#scene').classList.toggle('hidden', on)
  $('#hud').classList.toggle('hidden', on)
  if (on) { $('#loader').classList.add('gone'); window.scrollTo(0, 0) }
}

boot()
