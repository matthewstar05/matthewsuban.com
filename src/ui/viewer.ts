import './viewer.css'
import type { Photo } from '../content'
import { detectQuality } from '../core/quality'

/**
 * The photo viewer (task 15): one photo full-screen, as a polaroid that fits the picture's real shape, never cropped.
 * Zoom with the wheel, a trackpad pinch, a touch pinch or double-click / double-tap (fit / 2.5x), around the pointer
 * or the fingers; drag to pan (always clamped so the photo fills its window); + - 0 on the keyboard. ← → and swipes
 * move between photos (wrapping). The bigger copy (`large`) loads only once you zoom past 1.5x.
 *
 * It owns no route: `show(i, from)` is called by the router for #/creative/photography/<n>, and `go(i)` / `close()`
 * ask the router to change the URL. Loaded on demand (the island doesn't download it until a photo opens).
 */
export interface ViewerHost {
  /** another photo (the router updates the URL, then calls show) */
  go: (i: number) => void
  /** back to the photography view */
  close: () => void
  /** the button pressed, for the click sound */
  click?: () => void
}

const MAX = 6           // the most you can zoom, relative to fit
const DOUBLE = 2.5      // double-click / double-tap zoom
const LARGE_AT = 1.5    // past this, load the large copy
const AXIS_LOCK = 10    // px before a touch drag chooses an axis
const FLICK_SPEED = 0.5 // px/ms

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export class Viewer {
  readonly el: HTMLElement
  private backdrop: HTMLElement
  private card: HTMLElement
  private win: HTMLElement
  private img: HTMLImageElement
  private caption: HTMLElement
  private note: HTMLElement
  private details: HTMLElement
  private count: HTMLElement
  private status: HTMLElement
  private zoomOut: HTMLButtonElement
  private zoomIn: HTMLButtonElement
  private fitBtn: HTMLButtonElement
  private prevBtn: HTMLButtonElement
  private nextBtn: HTMLButtonElement
  private photos: Photo[]
  private index = -1
  /** where a quick run of ← → presses is heading, before the router has caught up */
  private target = -1
  private lastPointer = 'mouse'
  private s = 1
  private x = 0
  private y = 0
  private large = false
  private returnFocus: HTMLElement | null = null
  private pointers = new Map<number, { x: number; y: number }>()
  private pinch: { d: number; s: number; cx: number; cy: number; x: number; y: number } | null = null
  private drag: {
    x: number; y: number; px: number; py: number; t: number; moved: boolean
    axis: 'x' | 'y' | null; height: number; lastMove: number; speedY: number
  } | null = null
  private swipeAnimations: Animation[] = []
  private dismissing = false
  private lastTap = { t: 0, x: 0, y: 0 }
  private reduce: () => boolean
  private closeOnEscape: boolean

  constructor(photos: Photo[], private host: ViewerHost, opts: { reducedMotion: () => boolean; closeOnEscape?: boolean }) {
    this.photos = photos
    this.reduce = opts.reducedMotion
    this.closeOnEscape = !!opts.closeOnEscape
    const el = document.createElement('div')
    el.className = 'viewer'
    el.hidden = true
    el.tabIndex = -1   // takes the focus on opening, so the keys work at once without a focus ring on the photo
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-modal', 'true')
    el.setAttribute('aria-labelledby', 'viewer-caption')
    el.innerHTML = `
      <div class="viewer-backdrop" data-close></div>
      <figure class="viewer-card">
        <div class="viewer-window" tabindex="0" role="img" aria-roledescription="zoomable photo">
          <img alt="" draggable="false" decoding="async" />
        </div>
        <figcaption>
          <h2 id="viewer-caption" class="viewer-caption"></h2>
          <p class="viewer-note"></p>
        </figcaption>
      </figure>
      <p class="viewer-details"></p>
      <div class="viewer-tools" role="toolbar" aria-label="Photo controls">
        <button type="button" class="viewer-btn" data-act="prev" aria-label="Previous photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
        <span class="viewer-count" aria-hidden="true"></span>
        <button type="button" class="viewer-btn" data-act="next" aria-label="Next photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
        <span class="viewer-sep" aria-hidden="true"></span>
        <button type="button" class="viewer-btn" data-act="out" aria-label="Zoom out"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button>
        <button type="button" class="viewer-btn" data-act="fit" aria-label="Fit the photo">fit</button>
        <button type="button" class="viewer-btn" data-act="in" aria-label="Zoom in"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12"/></svg></button>
      </div>
      <button type="button" class="viewer-btn viewer-close" data-act="close" aria-label="Close the photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <p class="visually-hidden" role="status" aria-live="polite"></p>`
    document.body.append(el)
    this.el = el
    const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T
    this.backdrop = q('.viewer-backdrop')
    this.card = q('.viewer-card')
    this.win = q('.viewer-window')
    this.img = q('.viewer-window img')
    this.caption = q('.viewer-caption')
    this.note = q('.viewer-note')
    this.details = q('.viewer-details')
    this.count = q('.viewer-count')
    this.status = q('[role="status"]')
    this.zoomOut = q('[data-act="out"]')
    this.zoomIn = q('[data-act="in"]')
    this.fitBtn = q('[data-act="fit"]')
    this.prevBtn = q('[data-act="prev"]')
    this.nextBtn = q('[data-act="next"]')
    this.img.addEventListener('load', () => {
      const cur = this.photos[this.index]
      if (!this.isOpen || !cur || !this.img.naturalWidth || !this.img.naturalHeight) return
      if (cur.w === this.img.naturalWidth && cur.h === this.img.naturalHeight) return
      cur.w = this.img.naturalWidth
      cur.h = this.img.naturalHeight
      this.layout()
      this.apply()
    })
    this.wire()
  }

  get isOpen() { return !this.el.hidden }

  setPhotos(photos: Photo[]) { this.photos = photos }

  destroy() {
    this.clearSwipe()
    this.el.remove()
    document.body.classList.remove('viewing')
  }

  /** Open photo `i` (or switch to it). `from`: where it was on screen (its polaroid on the tree, or a thumbnail). */
  show(i: number, from?: DOMRect | null) {
    const p = this.photos[i]
    if (!p) return
    const opening = !this.isOpen
    const switching = !opening && i !== this.index
    if (!opening && !switching) return
    const dir = switching ? (i === (this.index + 1) % this.photos.length ? 1 : -1) : 0
    this.index = i
    this.target = i
    if (opening) {
      this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      this.el.hidden = false
      document.body.classList.add('viewing')
    }
    this.fill(p)
    this.layout()
    this.clearGesture()
    this.reset()
    if (opening) {
      this.el.focus({ preventScroll: true })
      this.animateIn(from ?? null)
    } else if (!this.reduce()) {
      this.card.animate([{ opacity: 0, transform: `translateX(${dir * 40}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' })
    }
    this.say(`Photo ${i + 1} of ${this.photos.length}: ${p.caption ?? ''}. ${p.alt}`)
  }

  /** Close (the router has already left the photo's URL). */
  hide() {
    if (!this.isOpen) return
    const flicked = this.dismissing
    this.clearGesture()
    const done = () => {
      this.el.hidden = true
      this.el.classList.remove('closing')
      document.body.classList.remove('viewing')
      this.img.removeAttribute('src')
      this.index = -1
    }
    const back = this.returnFocus
    this.returnFocus = null
    if (back && document.contains(back) && !back.closest('[inert]')) back.focus({ preventScroll: true })
    if (flicked || this.reduce()) { done(); return }
    this.el.classList.add('closing')
    setTimeout(done, 220)
  }

  // ------------------------------------------------------------------ content

  private fill(p: Photo) {
    this.large = false
    this.img.src = p.src
    this.img.alt = p.alt
    this.win.setAttribute('aria-label', `${p.alt} Use plus and minus to zoom, the arrow keys to move between photos.`)
    this.caption.textContent = p.caption ?? ''
    this.note.textContent = p.note ?? ''
    this.note.hidden = !p.note
    const d = p.details
    const bits = d ? [d.camera, d.aperture, d.shutter && `${d.shutter} s`, d.iso && `ISO ${d.iso}`, d.ev && d.ev !== '+0' && `${d.ev} EV`, d.date && longDate(d.date)].filter(Boolean) as string[] : []
    this.details.innerHTML = bits.map(esc).join(' <span aria-hidden="true">·</span> ')
    this.details.hidden = !bits.length
    this.count.textContent = `${this.index + 1} / ${this.photos.length}`
    const single = this.photos.length <= 1
    this.prevBtn.disabled = single
    this.nextBtn.disabled = single
  }

  /** Size the polaroid to the photo's shape and the screen: the photo as large as fits, the frame around it. */
  private layout() {
    const p = this.photos[this.index]
    if (!p) return
    const narrow = innerWidth < 640
    const toolsH = narrow ? 128 : 116
    const availW = innerWidth - (narrow ? 24 : 96)
    const availH = innerHeight - toolsH - (narrow ? 64 : 80)
    // frame: 5% of the photo's width on the sides and top, 20% at the bottom (room for the caption)
    const side = 0.05, bottom = 0.2
    const aspect = p.w / p.h
    let w = Math.min(availW / (1 + 2 * side), 1600)
    let h = w / aspect
    const fullH = (hh: number, ww: number) => hh + ww * (side + bottom)
    if (fullH(h, w) > availH) { w = availH / (1 / aspect + side + bottom); h = w / aspect }
    this.card.style.setProperty('--w', `${Math.round(w)}px`)
    this.card.style.setProperty('--h', `${Math.round(h)}px`)
  }

  private animateIn(from: DOMRect | null) {
    this.el.classList.remove('closing')
    if (this.reduce()) { this.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 }); return }
    this.backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' })
    const to = this.card.getBoundingClientRect()
    if (from && from.width > 0) {
      const dx = from.left + from.width / 2 - (to.left + to.width / 2)
      const dy = from.top + from.height / 2 - (to.top + to.height / 2)
      const k = Math.max(from.width / to.width, 0.05)
      this.card.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${k}) rotate(-4deg)`, opacity: 0.6 },
        { transform: 'none', opacity: 1 },
      ], { duration: 620, easing: 'cubic-bezier(.2,.75,.25,1)' })
    } else {
      this.card.animate([{ transform: 'translateY(24px) scale(0.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.75,.25,1)' })
    }
    for (const sel of ['.viewer-tools', '.viewer-details', '.viewer-close']) {
      this.el.querySelector(sel)!.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], { duration: 640 })
    }
  }

  // ------------------------------------------------------------------ zoom and pan

  private reset() { this.s = 1; this.x = 0; this.y = 0; this.apply(true) }

  /** Zoom to `s` keeping the window point (px from its centre) under the pointer where it is. */
  private zoomTo(s: number, cx = 0, cy = 0, animate = false) {
    const ns = Math.min(MAX, Math.max(1, s))
    const k = ns / this.s
    this.x = cx - (cx - this.x) * k
    this.y = cy - (cy - this.y) * k
    this.s = ns
    this.apply(animate)
    this.say(ns === 1 ? 'Fitted to the frame' : `Zoomed to ${Math.round(ns * 100)} percent`, true)
  }

  private apply(animate = false) {
    const r = this.win.getBoundingClientRect()
    // clamp: the photo always covers its window
    const mx = (r.width * (this.s - 1)) / 2, my = (r.height * (this.s - 1)) / 2
    this.x = Math.min(mx, Math.max(-mx, this.x))
    this.y = Math.min(my, Math.max(-my, this.y))
    this.img.classList.toggle('glide', animate && !this.reduce())
    this.img.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.s})`
    this.win.classList.toggle('zoomed', this.s > 1.001)
    this.zoomOut.disabled = this.s <= 1.001
    this.fitBtn.disabled = this.s <= 1.001
    this.zoomIn.disabled = this.s >= MAX - 0.001
    if (this.s > LARGE_AT && !this.large) this.loadLarge()
  }

  private loadLarge() {
    const p = this.photos[this.index]
    this.large = true
    if (!p?.large || p.large === p.src) return
    const want = this.index
    const big = new Image()
    big.decoding = 'async'
    big.src = p.large
    big.decode().then(() => { if (this.index === want && this.isOpen) this.img.src = big.src }).catch(() => {})
  }

  /** a point in window coordinates (px from its centre) */
  private local(cx: number, cy: number) {
    const r = this.win.getBoundingClientRect()
    return { x: cx - (r.left + r.width / 2), y: cy - (r.top + r.height / 2) }
  }

  private step(dir: 1 | -1) {
    const n = this.photos.length
    this.target = ((this.target < 0 ? this.index : this.target) + dir + n) % n
    this.host.go(this.target)
  }

  private say(text: string, zoom = false) {
    // zoom levels repeat quickly; only the last one in a burst is read
    clearTimeout((this as any).sayTimer)
    ;(this as any).sayTimer = setTimeout(() => { this.status.textContent = text }, zoom ? 350 : 50)
  }

  private swipeTransform(offset: number) {
    const turn = this.reduce() ? 0 : Math.min(8, offset * 0.025)
    return `translateY(${offset}px) rotate(${turn}deg)`
  }

  private followSwipe(offset: number, height: number) {
    if (!this.el.classList.contains('swiping')) {
      // The finger takes over if the opening flight is still playing.
      for (const el of [this.card, this.backdrop]) el.getAnimations().forEach((a) => a.cancel())
      this.el.classList.add('swiping')
    }
    this.card.style.transform = this.swipeTransform(offset)
    this.backdrop.style.opacity = String(Math.max(0, 1 - offset / (height * 0.75)))
  }

  private settleSwipe(dismiss: boolean) {
    if (this.reduce()) {
      this.clearSwipe()
      if (dismiss) this.host.close()
      return
    }
    this.dismissing = dismiss
    const options: KeyframeAnimationOptions = {
      duration: (dismiss ? 240 : 280) * detectQuality().polaroidSwipeDurationScale,
      easing: dismiss ? 'cubic-bezier(.18,.65,.35,1)' : 'cubic-bezier(.2,.8,.35,1.16)',
      fill: 'forwards',
    }
    const card = this.card.animate([
      { transform: this.card.style.transform },
      { transform: dismiss ? this.swipeTransform(innerHeight + 24) : 'none' },
    ], options)
    this.swipeAnimations = [card, this.backdrop.animate([
      { opacity: Number(this.backdrop.style.opacity) }, { opacity: dismiss ? 0 : 1 },
    ], options)]
    card.onfinish = () => {
      if (dismiss) this.host.close()
      else this.clearSwipe()
    }
  }

  private clearSwipe() {
    for (const a of this.swipeAnimations) { a.onfinish = null; a.cancel() }
    this.swipeAnimations = []
    this.dismissing = false
    this.el.classList.remove('swiping')
    this.card.style.transform = ''
    this.backdrop.style.opacity = ''
  }

  private clearGesture() {
    this.pointers.clear()
    this.drag = null
    this.pinch = null
    this.lastTap.t = 0
    this.clearSwipe()
  }

  // ------------------------------------------------------------------ input

  private wire() {
    const el = this.el, win = this.win
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement
      const act = t.closest<HTMLElement>('[data-act]')?.dataset.act
      if (this.dismissing && act !== 'close') return
      if (act) this.host.click?.()
      if (act === 'prev') this.step(-1)
      else if (act === 'next') this.step(1)
      else if (act === 'in') this.zoomTo(this.s * 1.6, 0, 0, true)
      else if (act === 'out') this.zoomTo(this.s / 1.6, 0, 0, true)
      else if (act === 'fit') this.zoomTo(1, 0, 0, true)
      else if (act === 'close' || t.closest('[data-close]')) this.host.close()
    })
    el.addEventListener('keydown', (e) => {
      if (this.closeOnEscape && e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        this.host.close()
        return
      }
      if (e.key === 'Tab') return this.trap(e)
      if (this.dismissing) return
      if (e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) return
      const pan = 60
      switch (e.key) {
        case '+': case '=': this.zoomTo(this.s * 1.6, 0, 0, true); break
        case '-': case '_': this.zoomTo(this.s / 1.6, 0, 0, true); break
        case '0': this.zoomTo(1, 0, 0, true); break
        case 'ArrowLeft': if (this.s > 1.001) { this.x += pan; this.apply(true) } else this.step(-1); break
        case 'ArrowRight': if (this.s > 1.001) { this.x -= pan; this.apply(true) } else this.step(1); break
        case 'ArrowUp': if (this.s > 1.001) { this.y += pan; this.apply(true) } else return; break
        case 'ArrowDown': if (this.s > 1.001) { this.y -= pan; this.apply(true) } else return; break
        default: return
      }
      e.preventDefault()
      e.stopPropagation()
    })
    win.addEventListener('wheel', (e) => {
      e.preventDefault()
      if (this.dismissing) return
      const p = this.local(e.clientX, e.clientY)
      // a trackpad pinch arrives as a wheel with ctrlKey; plain wheels step more gently
      const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022) * (e.deltaMode === 1 ? 16 : 1))
      this.zoomTo(this.s * k, p.x, p.y)
    }, { passive: false })
    win.addEventListener('dblclick', (e) => {
      // fingers have their own double tap (below); phones also send a dblclick for it, which would undo it
      if (this.dismissing || this.lastPointer !== 'mouse') return
      const p = this.local(e.clientX, e.clientY)
      this.zoomTo(this.s > 1.05 ? 1 : DOUBLE, p.x, p.y, true)
    })
    this.card.addEventListener('pointerdown', (e) => {
      if (this.dismissing || (e.pointerType !== 'touch' && !win.contains(e.target as Node))) return
      this.lastPointer = e.pointerType
      win.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.pointers.size === 2) {
        this.clearSwipe()
        this.lastTap.t = 0
        const [a, b] = [...this.pointers.values()]
        const c = this.local((a.x + b.x) / 2, (a.y + b.y) / 2)
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: this.s, cx: c.x, cy: c.y, x: this.x, y: this.y }
        this.drag = null
      } else if (this.pointers.size === 1) {
        this.clearSwipe()
        this.drag = {
          x: this.x, y: this.y, px: e.clientX, py: e.clientY, t: e.timeStamp, moved: false,
          axis: null, height: this.card.offsetHeight, lastMove: e.timeStamp, speedY: 0,
        }
      }
    })
    win.addEventListener('pointermove', (e) => {
      const previous = this.pointers.get(e.pointerId)
      if (!previous) return
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.pinch && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()]
        const c = this.local((a.x + b.x) / 2, (a.y + b.y) / 2)
        const ns = Math.min(MAX, Math.max(1, this.pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / this.pinch.d))
        const k = ns / this.pinch.s
        // the point that was under the fingers' midpoint stays under it, and follows it
        this.x = c.x - (this.pinch.cx - this.pinch.x) * k
        this.y = c.y - (this.pinch.cy - this.pinch.y) * k
        this.s = ns
        this.apply()
        return
      }
      const d = this.drag
      if (!d) return
      const dx = e.clientX - d.px, dy = e.clientY - d.py
      if (Math.hypot(dx, dy) > 6) d.moved = true
      if (this.s > 1.001) { this.x = d.x + dx; this.y = d.y + dy; this.apply() }
      else if (e.pointerType === 'touch') {
        d.speedY = (e.clientY - previous.y) / Math.max(1, e.timeStamp - d.lastMove)
        d.lastMove = e.timeStamp
        if (!d.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= AXIS_LOCK) {
          d.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
        }
        if (d.axis === 'x') this.card.style.transform = `translateX(${dx * 0.35}px)`
        else if (d.axis === 'y' && (dy > 0 || this.el.classList.contains('swiping'))) this.followSwipe(Math.max(0, dy), d.height)
      } else if (d.moved && e.pointerType !== 'mouse') this.card.style.transform = `translateX(${dx * 0.35}px)`
    })
    const end = (e: PointerEvent) => {
      if (!this.pointers.has(e.pointerId)) return
      this.pointers.delete(e.pointerId)
      if (this.pinch) { if (this.pointers.size < 2) { this.pinch = null; this.drag = null; if (this.s > 1.001) this.say(`Zoomed to ${Math.round(this.s * 100)} percent`, true) } return }
      const d = this.drag
      this.drag = null
      if (!d) return
      const dx = e.clientX - d.px, dy = e.clientY - d.py
      const canceled = e.type !== 'pointerup'
      if (this.el.classList.contains('swiping')) {
        // A tiny nudge or a drag held still before release is not a flick.
        const fast = dy >= 20 && e.timeStamp - d.lastMove < 100 && d.speedY > FLICK_SPEED
        this.settleSwipe(!canceled && (dy > this.card.offsetHeight * 0.25 || fast))
        this.lastTap.t = 0
        return
      }
      this.card.style.transform = ''
      if (canceled) return
      const quick = e.timeStamp - d.t < 600
      const horizontal = e.pointerType === 'touch' ? d.axis === 'x' : Math.abs(dx) > Math.abs(dy) * 1.4
      // a swipe at fit moves between photos
      if (this.s <= 1.001 && quick && horizontal && Math.abs(dx) > 50) { this.step(dx < 0 ? 1 : -1); return }
      if (d.moved || e.pointerType === 'mouse') return
      // a double tap toggles fit / 2.5x at the finger
      const now = performance.now()
      if (now - this.lastTap.t < 320 && Math.hypot(e.clientX - this.lastTap.x, e.clientY - this.lastTap.y) < 30) {
        const p = this.local(e.clientX, e.clientY)
        this.zoomTo(this.s > 1.05 ? 1 : DOUBLE, p.x, p.y, true)
        this.lastTap.t = 0
      } else this.lastTap = { t: now, x: e.clientX, y: e.clientY }
    }
    win.addEventListener('pointerup', end)
    win.addEventListener('pointercancel', end)
    win.addEventListener('lostpointercapture', end)
    addEventListener('resize', () => { if (this.isOpen) { this.layout(); this.apply() } })
  }

  /** Keep Tab inside the dialog. */
  private trap(e: KeyboardEvent) {
    const items = [...this.el.querySelectorAll<HTMLElement>('.viewer-window, button:not([disabled])')]
    const i = items.indexOf(document.activeElement as HTMLElement)
    const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === items.length - 1 ? 0 : i + 1)
    e.preventDefault()
    items[next]?.focus()
  }
}

function longDate(iso: string) {
  const d = new Date(`${iso}T12:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}
