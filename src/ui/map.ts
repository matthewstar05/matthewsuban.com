// The island map (#/map, task 29): a parchment scroll that unrolls beside the signpost, drawn from the island itself
// (blender/render_map.py). Each place is a link in a list, set where it stands on the map: hover or focus one and it
// wiggles and says where it goes; choose it and the map rolls itself up before the camera flies there.
import mapUrl from '../assets/map/map.webp?url'
import mapData from '../assets/map/places.json'
import { labels } from '../content'
import type { Rect } from '../core/Experience'

type Spot = [number, number]
const spots = mapData.places as unknown as Record<string, Spot>   // written by blender/render_map.py

const ICONS = {
  cottage: '<path d="M3.5 11.5 12 4.5l8.5 7M6 10v9.5h12V10M10 19.5v-5h4v5M15.5 6.6V4h2v4.3"/>',
  workshop: '<path d="M12.6 3.6l7.8 7.8-2.6 2.6-7.8-7.8zM11.4 8.6 4.1 15.9a1.9 1.9 0 0 0 2.7 2.7l7.3-7.3"/>',
  tree: '<path d="M12 21v-6.6M12 14.4c-4.2 0-7-2.3-7-5.6a4.6 4.6 0 0 1 4.3-4.4A4.4 4.4 0 0 1 17 6.2a4 4 0 0 1 2 3.4c0 2.9-3 4.8-7 4.8zM8.8 21h6.4"/>',
  mail: '<path d="M3.5 7h17v11h-17zM3.5 7l8.5 6.5L20.5 7"/>',
  chess: '<path d="M12 3.8a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8zM9.4 10h5.2M10.5 10l-.9 6.2h4.8l-.9-6.2M8.2 16.2h7.6l1 3.3H7.2z"/>',
  game: '<path d="M7 8.5h10a4 4 0 0 1 3.9 4.9l-.6 2.7a2 2 0 0 1-3.5.7L15 14.6H9l-1.8 2.2a2 2 0 0 1-3.5-.7l-.6-2.7A4 4 0 0 1 7 8.5zM8 11v3M6.5 12.5h3M15.6 11.6h.01M17.2 13.4h.01"/>',
}
type Icon = keyof typeof ICONS

/** `side`: where its name goes, so the crowd round the tree (chess table, tree, arcade, cottage) stays legible on a phone */
interface Place { id: string; href: string; icon: Icon; small?: boolean; side?: 'above' | 'left' | 'upleft' }
type Id = keyof typeof labels & keyof typeof spots

// a place is named by its hint ("the cottage"), or by its title, lower-cased, when it has none (the chess board)
const place = (id: Id, href: string, icon: Icon, more: Partial<Place> = {}) =>
  ({ id, href, icon, name: labels[id].hint || labels[id].title.toLowerCase(), title: labels[id].title, spot: spots[id], ...more })
const PLACES = [
  place('about', '#/about', 'cottage', { side: 'left' }),
  place('creative', '#/creative', 'tree', { side: 'above' }),
  place('chess', '#/chess', 'chess', { side: 'above' }),
  place('projects', '#/projects', 'workshop'),
  place('contact', '#/contact', 'mail'),
  // subpages with a place of their own, as they ship (the charms hang too close together on the tree to pin)
  place('games', '#/creative/games', 'game', { small: true, side: 'upleft' }),
]

/** Little inked names for things that aren't places to go: drawn on the parchment, not links. [text, spot, dx, dy] */
const NAMES: [string, Spot, number, number][] = [
  ['the windmill', spots.windmill, 0, 38], ['the pond', spots.pond, 0, -30], ['the pier', spots.pier, 78, 8],
]

const svg = (body: string, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`
const pct = (v: number) => `${(v * 100).toFixed(2)}%`
// the sheet unrolls from its middle; the 40 px either side leave room for its shadow
const SHUT = 'inset(50% -40px 50% -40px)', OPEN = 'inset(-40px -40px -40px -40px)'
const reduced = () => document.body.classList.contains('reduce-motion')

/** A compass rose with north up and to the right: the map's up is the overview camera's view, Blender's +y is 45° off. */
function compass() {
  const pts = (r1: number, r2: number, n: number, a0: number) => Array.from({ length: n }, (_, k) => {
    const a = a0 + (k * Math.PI * 2) / n
    return [Math.sin(a) * r1, -Math.cos(a) * r1, Math.sin(a + Math.PI / n) * r2, -Math.cos(a + Math.PI / n) * r2]
  })
  const big = pts(58, 13, 4, 0).map(([x, y, x2, y2], k) =>
    `<path d="M0 0L${x.toFixed(1)} ${y.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}Z" class="${k % 2 ? 'ink' : 'wash'}"/>` +
    `<path d="M0 0L${x.toFixed(1)} ${y.toFixed(1)}L${(-y2).toFixed(1)} ${x2.toFixed(1)}Z" class="${k % 2 ? 'wash' : 'ink'}"/>`).join('')
  const small = pts(34, 8, 4, Math.PI / 4).map(([x, y, x2, y2]) =>
    `<path d="M0 0L${x.toFixed(1)} ${y.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}Z" class="wash"/>`).join('')
  return `<g class="map-compass" transform="translate(872 868) rotate(${mapData.up_deg})">
    <circle r="44" class="ring"/><circle r="40" class="ring thin"/>${small}${big}
    <text y="-66" class="map-n">N</text></g>`
}

export class IslandMap {
  readonly el: HTMLElement
  private scroll: HTMLElement
  private sheet: HTMLElement
  private title: HTMLElement
  private rollers: HTMLElement[]
  private places: HTMLAnchorElement[]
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
          <img class="map-art" src="" alt="" width="${mapData.size}" height="${mapData.size}" decoding="async">
          <svg class="map-ink" viewBox="0 0 1000 1000" aria-hidden="true">
            <path class="map-ribbon" d="M285 52h430l-22 30 22 30H285l22-30z"/>
            <path class="map-ribbon-fold" d="M285 52l-40 14 22 22-22 22 40-8M715 52l40 14-22 22 22 22-40-8"/>
            ${NAMES.map(([t, [x, y], dx, dy]) => `<text class="map-name-ink" x="${(x * 1000 + dx).toFixed(0)}" y="${(y * 1000 + dy).toFixed(0)}">${t}</text>`).join('')}
            <g transform="translate(${(spots.map[0] * 1000).toFixed(0)} ${(spots.map[1] * 1000).toFixed(0)})" class="map-here">
              <path d="M-9 -9L9 9M9 -9L-9 9"/><text y="34">you are here</text></g>
            ${compass()}
          </svg>
          <h2 id="map-title" class="map-title" tabindex="-1">Matthew's Island</h2>
          <ul class="map-places" aria-label="Places on the island">
            ${PLACES.map((p) => `
            <li class="map-place${p.small ? ' small' : ''}${p.side ? ` ${p.side}` : ''}" style="left:${pct(p.spot[0])};top:${pct(p.spot[1])}">
              <a href="${p.href}" data-place="${p.id}" aria-label="${p.name.toLowerCase() === p.title.toLowerCase() ? p.title : `${p.name}, ${p.title}`}">
                <span class="map-badge">${svg(ICONS[p.icon])}</span>
                <span class="map-label">${p.name}</span>
                <span class="map-tip" aria-hidden="true">${p.title}</span>
              </a>
            </li>`).join('')}
          </ul>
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
    this.places = [...el.querySelectorAll<HTMLAnchorElement>('.map-place a')]

    el.querySelector('.map-backdrop')!.addEventListener('click', () => this.on.close())
    el.querySelector('.map-close')!.addEventListener('click', () => this.on.close())
    for (const a of this.places) {
      a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.on.hover() })
      a.addEventListener('click', (e) => {
        e.preventDefault()
        if (this.state !== 'open') return
        this.close(a).then(() => this.on.choose(a.getAttribute('href')!))
      })
    }
  }

  get isOpen() { return this.state === 'open' }

  /** Lay it out (still rolled up), so the camera can frame the signpost in the space it leaves. */
  prepare() {
    if (this.state === 'closing') this.finish()
    const img = this.el.querySelector<HTMLImageElement>('.map-art')!
    if (!img.getAttribute('src')) img.src = mapUrl      // the map loads the first time it's opened
    this.el.hidden = false
    this.el.classList.remove('shown')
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
    this.prepare()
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
      this.places.forEach((a, k) => this.play(a.parentElement!, [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(0.5)' }, { opacity: 1, transform: 'translate(-50%, -50%)' },
      ], { duration: 420, delay: 640 + k * 70, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }))
    }
    // a screen reader hears the map's name, and Tab goes on to its places
    this.title.focus({ preventScroll: true })
  }

  /** Roll it up (after a little flourish on the chosen place, if any) and hide it. */
  close(chosen?: HTMLElement): Promise<void> {
    if (this.state === 'closed') return Promise.resolve()
    if (this.closing) return this.closing
    this.state = 'closing'
    this.stop()
    if (this.el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    const ease = 'cubic-bezier(0.55, 0, 0.75, 0.2)'
    let lead = 0
    if (chosen && !reduced()) {
      lead = 380
      this.play(chosen.querySelector('.map-badge')!, [
        { transform: 'scale(1)' }, { transform: 'scale(1.35) rotate(-8deg)', offset: 0.45 }, { transform: 'scale(1.2)' },
      ], { duration: 380, easing: 'ease-out' })
      for (const a of this.places) if (a !== chosen) this.play(a, [{ opacity: 1 }, { opacity: 0.25 }], { duration: 300 })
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
