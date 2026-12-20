// The island map (#/map, task 29): a hanging scroll that unrolls beside the signpost, the island painted on it in ink
// and light colour after Fu Baoshi (mapArt.ts, from the island's own layout, blender/render_map.py). The places you
// can go are drawn on it as themselves (the cottage, the wishing tree, the workshop...) and each drawing is the link:
// hover or focus one and it lifts and says where it goes; choose it and the map rolls itself up before the camera
// flies there. The Arcade stands on its own beside the wishing tree (task 78), with its own name.
import { arcadeHint, labels, mapLabels } from '../content'
import { copyAttr, escCopy, isCopyOverridden, markCopyEl, stripCopyMarkdown } from '../shared/copyOverrides'
import type { Rect } from '../core/Experience'
import type { MapPlace } from './mapArt'
import paintingUrl from '../assets/map/painting.webp?url'

type Id = keyof typeof labels
type At = [number, number]
const place = (
  id: Id, href: string, name: string, nameKey: string, art: MapPlace['art'], hit: number, label: At,
  small?: At, sub?: string, subKey = `labels.${id}.title`, icon?: MapPlace['icon'],
): MapPlace => {
  const s = sub ?? labels[id].title
  const plainName = stripCopyMarkdown(name)
  const plainSub = stripCopyMarkdown(s)
  const plainTitle = stripCopyMarkdown(labels[id].title)
  return { id, href, name, nameKey, sub: s, subKey, aria: `${plainName}, ${plainName === plainTitle ? plainSub : plainTitle}`, art, label, small, hit, icon }
}
const mapPlaces = (admin: boolean): MapPlace[] => [
  place('about', '#/about', mapLabels.places.about.name, 'mapLabels.places.about.name', 'cottage', 48, [0, 26], [-48, -16]),
  place('creative', '#/creative', mapLabels.places.creative.name, 'mapLabels.places.creative.name', 'tree', 56, [-14, 26], [10, 26], undefined, 'labels.creative.title', 'creative'),
  place('games', '#/creative/games', mapLabels.places.games.name, 'mapLabels.places.games.name', 'arcade', 24, [-8, -60], [-18, -60], arcadeHint(admin), 'labels.games.hint', 'games'),
  place('chess', '#/chess', mapLabels.places.chess.name, 'mapLabels.places.chess.name', 'chess', 32, [0, -58], undefined, mapLabels.places.chess.sub, 'mapLabels.places.chess.sub'),
  place('projects', '#/projects', mapLabels.places.projects.name, 'mapLabels.places.projects.name', 'workshop', 46, [0, 26]),
  place('contact', '#/contact', mapLabels.places.contact.name, 'mapLabels.places.contact.name', 'mailbox', 26, [26, -16]),
]
/** Below this width (CSS px) the sheet uses the small label layout. */
const SMALL = 520

const FONT = 'https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,500;1,400&display=swap'
function loadFont(onReady: () => void) {
  const ready = () => { void document.fonts.load('500 14px "EB Garamond"').then(onReady).catch(() => {}) }
  const existing = document.querySelector<HTMLLinkElement>(`link[href="${FONT}"]`)
  if (existing) { ready(); return }
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: FONT, media: 'print' })
  link.addEventListener('load', () => { link.media = 'all'; ready() }, { once: true })
  document.head.append(link)
}

// the sheet unrolls from its middle; the 40 px either side leave room for its shadow
const SHUT = 'inset(50% -40px 50% -40px)', OPEN = 'inset(-40px -40px -40px -40px)'
const reduced = () => document.body.classList.contains('reduce-motion')

export class IslandMap {
  readonly el: HTMLElement
  private scroll: HTMLElement
  private sheet: HTMLElement
  private title: HTMLElement
  private rollers: HTMLElement[]
  private drawing: HTMLElement
  private places: SVGAElement[] = []
  private tags: SVGAElement[] = []
  private arcadeAdmin = false
  private state: 'closed' | 'open' | 'closing' = 'closed'
  private closing: Promise<void> | null = null
  private anims: Animation[] = []

  constructor(private on: { choose: (href: string) => void; close: () => void; hover: () => void }) {
    const el = document.createElement('section')
    el.id = 'map'
    el.className = 'map'
    el.hidden = true
    el.setAttribute('aria-labelledby', 'map-title')
    el.innerHTML = `
      <div class="map-backdrop"></div>
      <div class="map-scroll">
        <div class="map-roller top" aria-hidden="true"></div>
        <div class="map-sheet">
          <h2 id="map-title" class="map-title" tabindex="-1" ${copyAttr('mapLabels.title')}>${escCopy(mapLabels.title)}</h2>
          <div class="map-drawing"></div>
          <p class="map-sublinks" style="margin:0.4rem 0 0;text-align:center;font-size:0.85rem"><a href="/forum/" ${copyAttr('mapLabels.forumLink')}>${escCopy(mapLabels.forumLink)}</a></p>
        </div>
        <div class="map-roller bottom" aria-hidden="true"></div>
        <button class="map-close icon-btn" aria-label="Close the map">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>`
    document.body.appendChild(el)
    this.el = el
    this.scroll = el.querySelector('.map-scroll')!
    this.sheet = el.querySelector('.map-sheet')!
    this.title = el.querySelector('.map-title')!
    this.rollers = [...el.querySelectorAll<HTMLElement>('.map-roller')]
    this.drawing = el.querySelector('.map-drawing')!

    el.querySelector('.map-backdrop')!.addEventListener('click', () => this.on.close())
    el.querySelector('.map-close')!.addEventListener('click', () => this.on.close())
    addEventListener('resize', () => { if (this.state === 'open') this.fit() })
  }

  setArcadeAdmin(admin: boolean) {
    this.arcadeAdmin = admin
    const hint = arcadeHint(admin)
    this.drawing.querySelector('.mp[data-place="games"]')?.setAttribute('aria-label', `${stripCopyMarkdown(mapLabels.places.games.name)}, ${stripCopyMarkdown(hint)}`)
    for (const sub of this.drawing.querySelectorAll('.mp-tag[data-place="games"] .mp-sub')) sub.textContent = stripCopyMarkdown(hint).toLowerCase()
    this.fitLabels()
  }

  refreshCopy() {
    this.title.textContent = stripCopyMarkdown(mapLabels.title)
    markCopyEl(this.title, 'mapLabels.title')
    const forumLink = this.el.querySelector<HTMLAnchorElement>('.map-sublinks a')
    if (forumLink) {
      forumLink.textContent = stripCopyMarkdown(mapLabels.forumLink)
      markCopyEl(forumLink, 'mapLabels.forumLink')
    }
    const colophon = this.drawing.querySelector('.mp-colophon')
    if (colophon) colophon.textContent = stripCopyMarkdown(mapLabels.title)
    for (const p of mapPlaces(this.arcadeAdmin)) {
      this.drawing.querySelector(`.mp[data-place="${p.id}"]`)?.setAttribute('aria-label', p.aria)
      for (const nameEl of this.drawing.querySelectorAll(`.mp-tag[data-place="${p.id}"] .mp-label-text`)) {
        nameEl.textContent = stripCopyMarkdown(p.name).toUpperCase()
        if (p.nameKey) {
          if (isCopyOverridden(p.nameKey)) nameEl.setAttribute('data-copy-edited', '1')
          else nameEl.removeAttribute('data-copy-edited')
        }
      }
      for (const subEl of this.drawing.querySelectorAll(`.mp-tag[data-place="${p.id}"] .mp-sub`)) {
        subEl.textContent = stripCopyMarkdown(p.sub).toLowerCase()
        if (p.subKey) {
          if (isCopyOverridden(p.subKey)) subEl.setAttribute('data-copy-edited', '1')
          else subEl.removeAttribute('data-copy-edited')
        }
      }
    }
    this.fitLabels()
  }

  /** Decode the static painting and build interactive landmarks off the first click's critical path. */
  private drawn: Promise<void> | null = null
  private fitLabels = () => {}
  warm(): Promise<void> {
    if (this.drawn) return this.drawn
    const image = new Image()
    image.src = paintingUrl
    this.drawn = Promise.all([import('./mapArt'), image.decode().catch(() => {})]).then(([{ drawMap, fitLabels }]) => {
      this.wire(drawMap(mapPlaces(this.arcadeAdmin), paintingUrl, stripCopyMarkdown(mapLabels.title)))
      this.fitLabels = () => { if (!this.el.hidden) fitLabels(this.drawing) }
      if (!this.el.hidden) this.fit()
      loadFont(this.fitLabels)
    }).catch((e) => { this.drawn = null; console.warn('[map] could not load the drawing', e) })
    return this.drawn
  }

  private wire(svg: string) {
    this.drawing.innerHTML = svg
    this.places = [...this.drawing.querySelectorAll<SVGAElement>('a.mp')]
    for (const a of this.places) {
      // the drawing and its ribbon are two links to one place: pointing at either lights both
      const tag = this.drawing.querySelector<SVGAElement>(`a.mp-tag[data-place="${a.dataset.place}"]`)!
      this.tags.push(tag)
      const lit = (on: boolean) => { a.classList.toggle('hot', on); tag.classList.toggle('hot', on) }
      for (const el of [a, tag]) {
        el.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; lit(true); this.on.hover() })
        el.addEventListener('pointerleave', () => lit(false))
        el.addEventListener('click', (e) => {
          e.preventDefault()
          if (this.state !== 'open') return
          this.close(a).then(() => this.on.choose(a.getAttribute('href')!))
        })
      }
      a.addEventListener('focus', () => { const v = a.matches(':focus-visible'); lit(v); tag.classList.toggle('focus', v) })
      a.addEventListener('blur', () => { lit(false); tag.classList.remove('focus') })
    }
  }

  /** Names keep a readable size however small the sheet is (on a phone they grow, relative to the drawing). */
  private fit() {
    const w = this.scroll.offsetWidth || 600, unit = 1000 / w           // map units to a CSS pixel
    this.sheet.style.setProperty('--fs', Math.min(1.75, Math.max(1, 560 / w)).toFixed(3))
    this.sheet.classList.toggle('small', w < SMALL)
    this.fitLabels()
    // and a finger gets at least a 48 px target on each place
    const finger = matchMedia('(pointer: coarse)').matches ? 24 * unit : 0
    for (const e of this.drawing.querySelectorAll<SVGEllipseElement>('.mp-hit')) {
      // (the arcade's, between the cottage and the tree, grows less: grown fully, it would take taps meant for them)
      const r = Math.max(Number(e.dataset.hit), Math.min(finger, Number(e.dataset.cap ?? Infinity)))
      e.setAttribute('rx', r.toFixed(1)); e.setAttribute('ry', (r * 0.9).toFixed(1))
    }
  }

  get isOpen() { return this.state === 'open' }

  /** Lay it out (still rolled up), so the camera can frame the signpost in the space it leaves. */
  prepare() {
    if (this.state === 'closing') this.finish()
    void this.warm()
    this.el.hidden = false
    this.el.classList.remove('shown')
    this.fit()
  }

  /** The part of the screen the map leaves free, for Experience.flyTo. */
  frame(): Rect {
    const W = innerWidth, H = innerHeight
    const r = this.scroll.getBoundingClientRect()
    const top = (document.querySelector('.brand') as HTMLElement).getBoundingClientRect().bottom + 10
    if (r.left > W * 0.3) return { x: 0, y: top, w: Math.max(160, r.left - 12), h: Math.max(120, H - top - 12) }
    return { x: 0, y: top, w: W, h: Math.max(80, r.top - 8 - top) }
  }

  open() {
    if (this.state === 'open') return
    if (this.el.hidden) this.prepare()
    this.state = 'open'
    this.stop()
    this.el.classList.add('shown')
    const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
    if (reduced()) {
      this.play(this.scroll, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 })
    } else {
      const half = this.sheet.offsetHeight / 2
      this.play(this.scroll, [{ opacity: 0, transform: 'translateY(14px) scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: ease })
      this.play(this.sheet, [{ clipPath: SHUT }, { clipPath: OPEN }], { duration: 900, delay: 180, easing: ease })
      this.play(this.rollers[0], [{ transform: `translateY(${half}px)` }, { transform: 'none' }], { duration: 900, delay: 180, easing: ease })
      this.play(this.rollers[1], [{ transform: `translateY(${-half}px)` }, { transform: 'none' }], { duration: 900, delay: 180, easing: ease })
      // each place pops up out of the paper, and its ribbon after it (as soon as the drawing is here, if it's late)
      const t0 = performance.now()
      const pop = () => {
        if (this.state !== 'open') return
        const late = performance.now() - t0
        this.places.forEach((a, k) => {
          this.play(a.querySelector('.mp-pop')!, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
            { duration: 520, delay: Math.max(0, 640 - late) + k * 70, easing: ease })
          this.play(this.tags[k], [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: Math.max(0, 820 - late) + k * 70 })
        })
      }
      if (this.places.length) pop(); else void this.warm().then(pop)
    }
    // a screen reader hears the map's name, and Tab goes on to its places
    this.title.focus({ preventScroll: true })
  }

  /** Roll it up (after a little flourish on the chosen place, if any) and hide it. */
  close(chosen?: Element): Promise<void> {
    if (this.state === 'closed') return Promise.resolve()
    if (this.closing) return this.closing
    this.state = 'closing'
    this.stop()
    if (this.el.contains(document.activeElement)) (document.activeElement as HTMLElement | SVGElement).blur()
    const ease = 'cubic-bezier(0.55, 0, 0.75, 0.2)'
    let lead = 0
    if (chosen && !reduced()) {
      lead = 380
      this.play(chosen.querySelector('.mp-pop')!, [
        { transform: 'none' }, { transform: 'translateY(-8px) scale(1.1)', offset: 0.5 }, { transform: 'translateY(-6px) scale(1.08)' },
      ], { duration: 380, easing: 'ease-out' })
      this.places.forEach((a, k) => { if (a !== chosen) for (const el of [a, this.tags[k]]) this.play(el, [{ opacity: 1 }, { opacity: 0.25 }], { duration: 300 }) })
    }
    let done: Animation
    if (reduced()) {
      done = this.play(this.scroll, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, delay: lead })
    } else {
      const half = this.sheet.offsetHeight / 2
      const o = { duration: 520, delay: lead, easing: ease }
      this.play(this.sheet, [{ clipPath: OPEN }, { clipPath: SHUT }], o)
      this.play(this.rollers[0], [{ transform: 'none' }, { transform: `translateY(${half}px)` }], o)
      this.play(this.rollers[1], [{ transform: 'none' }, { transform: `translateY(${-half}px)` }], o)
      done = this.play(this.scroll, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(10px) scale(0.94)' }],
        { duration: 220, delay: lead + 470, easing: 'ease-in' })
    }
    this.el.classList.remove('shown')
    // (if it's reopened meanwhile, prepare() has already finished this close)
    this.closing = done.finished.catch(() => undefined).then(() => { if (this.state === 'closing') this.finish() })
    return this.closing
  }

  private finish() {
    this.stop()
    this.state = 'closed'
    this.closing = null
    this.el.hidden = true
    this.el.classList.remove('shown')
  }

  private play(el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions) {
    const a = el.animate(frames, { fill: 'both', ...opts })
    this.anims.push(a)
    return a
  }

  private stop() {
    for (const a of this.anims) a.cancel()
    this.anims = []
  }
}
