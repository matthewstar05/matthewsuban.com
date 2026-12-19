import './photoWall.css'
import { creative, type Photo } from '../content'
import { detectQuality } from '../core/quality'
import { loadAllPublishedPhotos, sameOrigin } from './photoSync'

/**
 * Full-screen wall of floating polaroids (task 96, `#/creative/photography/all`).
 * Displays the entire photography collection as gently tilted, floating polaroid prints in a packed
 * masonry layout that reflows smoothly with FLIP animations when the viewport resizes or images load.
 * Loaded on demand so the island's first load stays untouched.
 */

export interface PhotoWallHost {
  /** Open photo `i` (0-based into `wall.photos`) in the viewer, returning to the wall on close. */
  openPhoto: (index: number, from: DOMRect | null) => void
  /** Close the wall and return to the photography view. */
  close: () => void
  /** Sound hook for button presses. */
  click?: () => void
  /** Returns true while another overlay (such as the viewer) sits on top of the wall. */
  isBlocked?: () => boolean
  /** Called whenever the wall's photo array updates (e.g., after Firestore loads). */
  onPhotosChange?: (photos: Photo[]) => void
}

export interface PlacedPhoto {
  index: number
  x: number
  y: number
  w: number
  h: number
  imgW: number
  imgH: number
  ratio: number
  pad: number
  bottomPad: number
  tilt: number
}

export interface WallLayout {
  cols: number
  colWidth: number
  width: number
  totalHeight: number
  items: PlacedPhoto[]
}

export interface LayoutPhotoInput {
  key: string
  ratio: number
  caption?: string
  note?: string
  captionHeight?: number
}

const VIRTUAL_THRESHOLD = 60
const AXIS_LOCK = 10
const FLICK_SPEED = 0.5
const MAX_CONTENT_WIDTH = 1480

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Deterministic hash in [0, 1) so tilts and float offsets stay stable across resizes and reflows. */
function hash01(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 10000) / 10000
}

function estimateCaptionHeight(item: LayoutPhotoInput, colWidth: number, phone: boolean): number {
  if (item.captionHeight !== undefined) return item.captionHeight
  if (!item.caption && !item.note) return Math.round(phone ? 12 : 18)
  const charsPerLine = Math.max(14, Math.floor((colWidth - (phone ? 16 : 24)) / (phone ? 6.6 : 7.4)))
  const capLines = item.caption ? Math.max(1, Math.ceil(item.caption.length / charsPerLine)) : 0
  const noteLines = item.note ? Math.max(1, Math.ceil(item.note.length / (charsPerLine * 1.12))) : 0
  const topGap = phone ? 6.5 : 8.5
  const lineH = phone ? 15 : 17.5
  const noteH = phone ? 13.5 : 15.5
  const bottomPad = phone ? 10 : 15
  return Math.ceil(topGap + capLines * lineH + (noteLines ? 2 + noteLines * noteH : 0) + bottomPad)
}

/** Pure masonry packer: keeps real aspect ratios, avoids tilt collisions, and enforces 2 columns on phones. */
export function packWallLayout(
  items: readonly LayoutPhotoInput[],
  width: number,
  viewportHeight: number,
): WallLayout {
  const safeW = Math.max(240, width)
  const phone = safeW <= 760
  // a little compact: smaller polaroids and tighter gaps, so more of the roll fits on one screen
  const padX = phone ? 12 : Math.min(48, Math.max(24, Math.round(safeW * 0.03)))
  const gapX = phone ? 14 : Math.min(28, Math.max(20, Math.round(safeW * 0.018)))
  const gapY = phone ? 16 : Math.min(26, Math.max(20, Math.round(safeW * 0.017)))
  const topPad = phone ? 14 : 20
  const bottomPad = phone ? 28 : 40

  let cols: number
  if (phone) {
    cols = items.length === 1 ? 1 : 2
  } else {
    const usable = Math.min(safeW - padX * 2, MAX_CONTENT_WIDTH)
    cols = clamp(Math.floor((usable + gapX) / (210 + gapX)), 2, 6)
    if (items.length > 0 && items.length < cols) cols = Math.max(1, items.length)
  }

  const maxGridW = phone ? safeW - padX * 2 : Math.min(safeW - padX * 2, MAX_CONTENT_WIDTH)
  const colWidth = Math.max(110, (maxGridW - (cols - 1) * gapX) / cols)
  const gridW = cols * colWidth + (cols - 1) * gapX
  const startX = (safeW - gridW) / 2

  const staggerPattern = phone ? [0, 10] : [0, 10, 4, 14, 6, 12]
  const colY = Array.from({ length: cols }, (_, c) => topPad + (items.length >= cols ? staggerPattern[c % staggerPattern.length] : 0))
  const pad = Math.max(7, Math.round(colWidth * (phone ? 0.044 : 0.045)))
  const innerW = Math.max(80, colWidth - pad * 2)

  const placed: PlacedPhoto[] = []
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    const ratio = clamp(Number.isFinite(it.ratio) && it.ratio > 0 ? it.ratio : 1.5, 0.35, 3)
    const imgH = Math.round(innerW / ratio)
    const capH = estimateCaptionHeight(it, colWidth, phone)
    const totalCardH = pad + imgH + capH

    // Place the first row left-to-right to preserve curated order, then pack into the shortest column
    let bestCol = 0
    if (i < cols) {
      bestCol = i
    } else {
      for (let c = 1; c < cols; c++) {
        if (colY[c] < colY[bestCol]) bestCol = c
      }
    }

    const r = hash01(`${it.key}:${i}`)
    const maxTilt = phone ? 1.8 : (ratio < 0.85 ? 2 : 2.8)
    // Spread signs gently so adjacent cards lean differently
    const sign = ((i + bestCol) % 2 === 0 ? -1 : 1)
    const mag = 0.35 + r * 0.65
    const tilt = Number((sign * mag * maxTilt).toFixed(2))

    placed.push({
      index: i,
      x: Math.round((startX + bestCol * (colWidth + gapX)) * 10) / 10,
      y: Math.round(colY[bestCol] * 10) / 10,
      w: Math.round(colWidth * 10) / 10,
      h: Math.round(totalCardH * 10) / 10,
      imgW: Math.round(innerW),
      imgH,
      ratio,
      pad,
      bottomPad: Math.max(10, phone ? 10 : 14),
      tilt,
    })
    colY[bestCol] += totalCardH + gapY
  }

  const maxColY = colY.length ? Math.max(...colY) - gapY : 0
  // a short roll starts just under the header instead of floating mid-screen; the canvas still fills the view
  const totalHeight = Math.max(0, Math.ceil(maxColY + bottomPad), items.length ? Math.max(0, viewportHeight) : 0)

  return { cols, colWidth, width: safeW, totalHeight, items: placed }
}

function inferDescriptorWidth(url: string, ratio: number, fallbackLong?: number): number | undefined {
  const match = /-(\d+)\.(?:jpe?g|webp|png)(?:$|[?#])/i.exec(url)
  const longSide = match ? Number(match[1]) : fallbackLong
  if (!longSide || !Number.isFinite(longSide) || longSide <= 0) return undefined
  return ratio >= 1 ? longSide : Math.max(1, Math.round(longSide * ratio))
}

/** Build an accurate `srcset` from distinct size variants when their pixel widths are known. */
export function photoSrcset(p: Photo): string {
  const ratio = p.w > 0 && p.h > 0 ? p.w / p.h : 1.5
  const byWidth = new Map<number, string>()
  const add = (url: string | undefined, width: number | undefined) => {
    if (!url || !width || !Number.isFinite(width) || width <= 0) return
    if (![...byWidth.values()].includes(url)) byWidth.set(Math.round(width), url)
  }
  if (p.thumb && p.thumb !== p.src) {
    add(p.thumb, p.thumbW ?? inferDescriptorWidth(p.thumb, ratio))
  }
  if (p.src && p.w > 0) add(p.src, p.w)
  if (p.large && p.large !== p.src) {
    add(p.large, p.largeW ?? inferDescriptorWidth(p.large, ratio))
  }
  if (byWidth.size < 2) return ''
  return [...byWidth.entries()].sort((a, b) => a[0] - b[0]).map(([w, u]) => `${u} ${w}w`).join(', ')
}

const SIZES_ATTR = '(max-width: 760px) 46vw, (max-width: 1149px) 30vw, 260px'

export class PhotoWall {
  readonly el: HTMLElement
  private backdrop: HTMLElement
  private sheet: HTMLElement
  private scroller: HTMLElement
  private canvas: HTMLElement
  private countEl: HTMLElement
  private closeBtn: HTMLButtonElement
  private emptyEl: HTMLElement
  private reduce: () => boolean
  private photos: Photo[] = []
  private ratios: number[] = []
  private captionHeights = new Map<string, number>()
  private layoutData: WallLayout | null = null
  private placedPrev = new Map<number, PlacedPhoto>()
  private cardEls = new Map<number, HTMLButtonElement>()
  private animations = new Map<number, Animation>()
  private swipeAnimations: Animation[] = []
  private returnFocus: HTMLElement | null = null
  private focusedIndex: number | null = null
  private fetchController: AbortController | null = null
  private loadPromise: Promise<Photo[]> | null = null
  private loadedRemote = false
  private resizeTimer = 0
  private reflowTimer = 0
  private scrollRaf = 0
  private closeTimer = 0
  private dismissing = false
  private swipe: {
    id: number
    startX: number
    startY: number
    lastY: number
    lastMove: number
    speedY: number
    axis: 'x' | 'y' | null
    startedOnHeader: boolean
    active: boolean
    offset: number
  } | null = null
  private onResizeBound: () => void
  private onScrollBound: () => void
  private onKeyBound: (e: KeyboardEvent) => void

  constructor(private host: PhotoWallHost, opts: { reducedMotion: () => boolean }) {
    this.reduce = opts.reducedMotion
    const W = creative.photography.wall
    const el = document.createElement('div')
    el.className = 'photo-wall'
    el.hidden = true
    el.tabIndex = -1
    el.dataset.tier = detectQuality().tier
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-modal', 'true')
    el.setAttribute('aria-labelledby', 'pw-title')
    el.innerHTML = `
      <div class="pw-backdrop" data-pw-close></div>
      <div class="pw-sheet">
        <header class="pw-header">
          <span class="pw-handle" aria-hidden="true"></span>
          <div class="pw-bar">
            <h2 id="pw-title" class="pw-title">${esc(W.title)}</h2>
            <span class="pw-count" role="status" aria-live="polite"></span>
          </div>
          <button type="button" class="pw-close" data-pw-close aria-label="${esc(W.close)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
        </header>
        <div class="pw-scroll">
          <div class="pw-canvas" role="list" aria-label="${esc(W.title)}"></div>
        </div>
      </div>`
    document.body.append(el)
    this.el = el
    this.backdrop = el.querySelector('.pw-backdrop')!
    this.sheet = el.querySelector('.pw-sheet')!
    this.scroller = el.querySelector('.pw-scroll')!
    this.canvas = el.querySelector('.pw-canvas')!
    this.countEl = el.querySelector('.pw-count')!
    this.closeBtn = el.querySelector('.pw-close')!
    this.emptyEl = document.createElement('p')
    this.emptyEl.className = 'pw-empty'
    this.emptyEl.textContent = W.empty

    this.setPhotos(creative.photography.photos, false)

    this.onResizeBound = () => {
      if (!this.isOpen) return
      clearTimeout(this.resizeTimer)
      this.resizeTimer = window.setTimeout(() => {
        if (!this.isOpen) return
        this.captionHeights.clear()
        this.reflow(true)
      }, 40)
    }
    this.onScrollBound = () => {
      if (!this.isOpen || this.photos.length <= VIRTUAL_THRESHOLD || this.scrollRaf) return
      this.scrollRaf = requestAnimationFrame(() => {
        this.scrollRaf = 0
        if (this.isOpen) this.syncVirtualWindow(false)
      })
    }
    this.onKeyBound = (e) => {
      if (!this.isOpen || this.host.isBlocked?.()) return
      if (e.key === 'Tab') this.trapFocus(e)
    }

    this.wire()
  }

  get isOpen() { return !this.el.hidden }
  get currentPhotos(): Photo[] { return this.photos }
  get count() { return this.photos.length }
  get ready(): Promise<Photo[]> { return this.loadPromise ?? Promise.resolve(this.photos) }

  setInert(on: boolean) { this.el.inert = on }

  /** Refresh the tier attribute if settings change. */
  syncQuality() {
    this.el.dataset.tier = detectQuality().tier
  }

  open(opts?: { fetch?: boolean }): Promise<Photo[]> {
    clearTimeout(this.closeTimer)
    this.el.classList.remove('closing')
    const opening = !this.isOpen
    if (opening) {
      this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      this.syncQuality()
      this.el.hidden = false
      document.body.classList.add('wall-open')
      this.setPhotos(this.loadedRemote ? this.photos : creative.photography.photos, false)
      this.scroller.scrollTop = 0
      this.reflow(false)
      if (!this.reduce()) {
        this.backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' })
        this.sheet.animate([{ opacity: 0, transform: 'translateY(14px) scale(0.985)' }, { opacity: 1, transform: 'none' }], {
          duration: 300,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        })
      }
      this.el.focus({ preventScroll: true })
    }
    if (opts?.fetch === false) return Promise.resolve(this.photos)
    if (!this.loadPromise) {
      this.fetchController?.abort()
      const ctrl = new AbortController()
      this.fetchController = ctrl
      if (!this.loadedRemote) this.countEl.textContent = creative.photography.wall.loading
      const promise = loadAllPublishedPhotos(ctrl.signal).then((all) => {
        if (ctrl.signal.aborted) return this.photos
        this.loadedRemote = true
        this.setPhotos(all, this.isOpen)
        this.host.onPhotosChange?.(this.photos)
        return this.photos
      }).finally(() => {
        if (this.fetchController === ctrl) this.fetchController = null
        if (this.loadPromise === promise) this.loadPromise = null
      })
      this.loadPromise = promise
    }
    return this.loadPromise
  }

  hide() {
    if (!this.isOpen) return
    const flicked = this.dismissing
    this.clearSwipe()
    this.el.inert = false
    const finish = () => {
      this.el.hidden = true
      this.el.classList.remove('closing')
      document.body.classList.remove('wall-open')
      this.cancelLayoutAnimations()
      this.fetchController?.abort()
      this.fetchController = null
      this.loadPromise = null
    }
    const back = this.returnFocus
    this.returnFocus = null
    if (back && document.contains(back) && !back.closest('[inert]')) {
      back.focus({ preventScroll: true })
    }
    if (flicked || this.reduce()) {
      finish()
      return
    }
    this.el.classList.add('closing')
    clearTimeout(this.closeTimer)
    this.closeTimer = window.setTimeout(finish, 220)
  }

  /** Replace the full catalog shown on the wall, gliding existing polaroids to their new slots. */
  setPhotos(next: readonly Photo[], animate = true) {
    const same = next.length === this.photos.length && next.every((p, i) => {
      const q = this.photos[i]
      return p.source === q.source && p.src === q.src && p.thumb === q.thumb && p.caption === q.caption && p.note === q.note
    })
    if (same && this.layoutData) {
      this.updateCount()
      return
    }
    this.photos = next.map((p) => ({ ...p }))
    this.ratios = this.photos.map((p) => (p.w > 0 && p.h > 0 ? p.w / p.h : 1.5))
    this.captionHeights.clear()
    this.placedPrev.clear()
    this.focusedIndex = null
    this.cancelLayoutAnimations()
    for (const el of this.cardEls.values()) el.remove()
    this.cardEls.clear()
    this.updateCount()
    if (this.isOpen) this.reflow(animate)
  }

  /** Ensure photo `i` is mounted, scrolled into view if needed, and focused. */
  focusPhoto(i: number) {
    if (!this.isOpen || i < 0 || i >= this.photos.length) return
    this.focusedIndex = i
    const p = this.layoutData?.items[i]
    if (p) {
      const top = this.scroller.scrollTop
      const vh = this.scroller.clientHeight || innerHeight
      if (p.y < top + 24 || p.y + p.h > top + vh - 24) {
        this.scroller.scrollTop = Math.max(0, p.y - vh * 0.25)
      }
      this.syncVirtualWindow(false)
    }
    const card = this.cardEls.get(i)
    card?.focus({ preventScroll: true })
  }

  destroy() {
    clearTimeout(this.resizeTimer)
    clearTimeout(this.reflowTimer)
    clearTimeout(this.closeTimer)
    cancelAnimationFrame(this.scrollRaf)
    this.fetchController?.abort()
    this.cancelLayoutAnimations()
    this.clearSwipe()
    removeEventListener('resize', this.onResizeBound)
    this.scroller.removeEventListener('scroll', this.onScrollBound)
    this.el.removeEventListener('keydown', this.onKeyBound)
    this.el.remove()
    document.body.classList.remove('wall-open')
  }

  // ------------------------------------------------------------------ layout & FLIP

  private updateCount() {
    this.countEl.textContent = creative.photography.wall.count(this.photos.length)
  }

  private getLayoutInputs(colWidthGuess: number): LayoutPhotoInput[] {
    const bucket = Math.round(colWidthGuess / 16)
    return this.photos.map((p, i) => {
      const key = p.source ?? `${p.src}:${i}`
      return {
        key,
        ratio: this.ratios[i] ?? 1.5,
        caption: p.caption,
        note: p.note,
        captionHeight: this.captionHeights.get(`${key}:${bucket}`),
      }
    })
  }

  private scheduleReflow(animate = true) {
    clearTimeout(this.reflowTimer)
    this.reflowTimer = window.setTimeout(() => {
      this.reflowTimer = 0
      if (this.isOpen) this.reflow(animate)
    }, 45)
  }

  reflow(animate = true) {
    const width = this.scroller.clientWidth || innerWidth
    const vh = this.scroller.clientHeight || innerHeight
    const prevMap = new Map<number, { x: number; y: number; w: number }>()
    if (animate && !this.reduce()) {
      for (const [idx, card] of this.cardEls) {
        const prev = this.placedPrev.get(idx)
        const mat = getComputedStyle(card).transform
        if (mat && mat !== 'none') {
          const m = new DOMMatrixReadOnly(mat)
          prevMap.set(idx, {
            x: m.m41,
            y: m.m42,
            w: (prev?.w ?? card.offsetWidth) * Math.hypot(m.a, m.b),
          })
        } else if (prev) {
          prevMap.set(idx, { x: prev.x, y: prev.y, w: prev.w })
        }
      }
    }

    const roughCol = width <= 760 ? width / 2 : width / 4
    const next = packWallLayout(this.getLayoutInputs(roughCol), width, vh)
    this.layoutData = next
    this.canvas.style.height = `${next.totalHeight}px`
    if (!this.photos.length) {
      if (!this.emptyEl.parentElement) this.canvas.append(this.emptyEl)
      return
    }
    this.emptyEl.remove()

    this.syncVirtualWindow(animate && !this.reduce(), prevMap)

    // Measure actual caption heights once mounted and refine if any line wrapped unexpectedly.
    const bucket = Math.round(roughCol / 16)
    let changed = false
    for (const [idx, card] of this.cardEls) {
      const cap = card.querySelector<HTMLElement>('.pw-caption')
      const key = `${this.photos[idx].source ?? `${this.photos[idx].src}:${idx}`}:${bucket}`
      const bottomPad = next.items[idx]?.bottomPad ?? 12
      const measured = cap ? Math.ceil(cap.getBoundingClientRect().height + (parseFloat(getComputedStyle(cap).marginTop) || 0) + bottomPad) : bottomPad
      const prev = this.captionHeights.get(key)
      if (prev === undefined || Math.abs(prev - measured) > 3) {
        this.captionHeights.set(key, measured)
        changed = true
      }
    }
    if (changed && !this.reflowTimer) {
      const refined = packWallLayout(this.getLayoutInputs(roughCol), width, vh)
      this.layoutData = refined
      this.canvas.style.height = `${refined.totalHeight}px`
      this.syncVirtualWindow(false)
    }

    this.placedPrev.clear()
    for (const item of this.layoutData.items) this.placedPrev.set(item.index, item)
  }

  private syncVirtualWindow(animate: boolean, prevMap?: Map<number, { x: number; y: number; w: number }>) {
    const layout = this.layoutData
    if (!layout) return
    const virtual = this.photos.length > VIRTUAL_THRESHOLD
    const scrollTop = this.scroller.scrollTop
    const vh = this.scroller.clientHeight || innerHeight
    const overscan = Math.max(500, vh * 0.85)
    const minY = scrollTop - overscan
    const maxY = scrollTop + vh + overscan
    const shouldRender = new Set<number>()
    for (const item of layout.items) {
      if (!virtual || (item.y + item.h >= minY && item.y <= maxY) || item.index === this.focusedIndex) {
        shouldRender.add(item.index)
      }
    }

    for (const [idx, el] of this.cardEls) {
      if (!shouldRender.has(idx)) {
        this.animations.get(idx)?.cancel()
        this.animations.delete(idx)
        el.remove()
        this.cardEls.delete(idx)
      }
    }

    const dur = detectQuality().tier === 'low' ? 280 : 480
    const easing = 'cubic-bezier(0.22, 1, 0.36, 1)'
    const phone = layout.width <= 760

    for (const idx of shouldRender) {
      const item = layout.items[idx]
      let card = this.cardEls.get(idx)
      const isNew = !card
      if (!card) {
        card = this.buildCard(idx, phone)
        this.cardEls.set(idx, card)
        this.canvas.append(card)
      }
      this.applyCardGeometry(card, item)
      const old = prevMap?.get(idx)
      if (!animate) continue
      this.animations.get(idx)?.cancel()
      if (old && (Math.abs(old.x - item.x) > 1 || Math.abs(old.y - item.y) > 1 || Math.abs(old.w - item.w) > 1)) {
        const s = clamp(old.w / item.w, 0.35, 2.5)
        const anim = card.animate([
          { transform: `translate3d(${old.x}px, ${old.y}px, 0) scale(${s})` },
          { transform: `translate3d(${item.x}px, ${item.y}px, 0) scale(1)` },
        ], { duration: dur, easing })
        this.animations.set(idx, anim)
        anim.onfinish = () => { if (this.animations.get(idx) === anim) this.animations.delete(idx) }
      } else if (isNew && prevMap && prevMap.size > 0) {
        const anim = card.animate([
          { opacity: 0, transform: `translate3d(${item.x}px, ${item.y + 18}px, 0) scale(0.92)` },
          { opacity: 1, transform: `translate3d(${item.x}px, ${item.y}px, 0) scale(1)` },
        ], { duration: dur * 0.85, easing })
        this.animations.set(idx, anim)
        anim.onfinish = () => { if (this.animations.get(idx) === anim) this.animations.delete(idx) }
      }
    }
  }

  private buildCard(index: number, phone: boolean): HTMLButtonElement {
    const p = this.photos[index]
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'pw-card'
    btn.dataset.photoIndex = String(index)
    btn.setAttribute('role', 'listitem')
    const title = [p.caption, p.note].filter(Boolean).join(', ') || p.alt || `Photo ${index + 1}`
    btn.setAttribute('aria-label', creative.photography.wall.openPhoto(title, index, this.photos.length))

    const seedKey = `${p.source ?? p.src}:${index}`
    const r1 = hash01(`${seedKey}:dur`)
    const r2 = hash01(`${seedKey}:delay`)
    const r3 = hash01(`${seedKey}:amp`)
    const dur = (5.8 + r1 * 2.8).toFixed(2)
    const delay = (-(r2 * 7.5)).toFixed(2)
    const amp = (phone ? 2 + r3 * 1.4 : 3.2 + r3 * 2.2).toFixed(2)
    const rot = ((r1 > 0.5 ? 1 : -1) * (phone ? 0.35 : 0.5 + r3 * 0.35)).toFixed(2)
    btn.style.setProperty('--pw-dur', `${dur}s`)
    btn.style.setProperty('--pw-delay', `${delay}s`)
    btn.style.setProperty('--pw-amp', `${amp}px`)
    btn.style.setProperty('--pw-rot', `${rot}deg`)

    const srcset = photoSrcset(p)
    const srcAttr = p.thumb ?? p.src
    const capHtml = (p.caption || p.note)
      ? `<span class="pw-caption">${p.caption ? esc(p.caption) : ''}${p.note ? `<span class="pw-note">${esc(p.note)}</span>` : ''}</span>`
      : ''
    btn.innerHTML = `<span class="pw-float"><span class="pw-frame"><span class="pw-img-box"><img src="${esc(srcAttr)}"${srcset ? ` srcset="${esc(srcset)}" sizes="${SIZES_ATTR}"` : ''} alt="${esc(p.alt)}" width="${p.w}" height="${p.h}" loading="lazy" decoding="async"${sameOrigin(srcAttr) ? ' crossorigin="anonymous"' : ''} draggable="false" /></span>${capHtml}</span></span>`

    const img = btn.querySelector('img')!
    const markLoaded = () => {
      img.dataset.loaded = 'true'
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        const nat = clamp(img.naturalWidth / img.naturalHeight, 0.35, 3)
        const cur = this.ratios[index] ?? nat
        if (Math.abs(nat - cur) / cur > 0.025) {
          this.ratios[index] = nat
          p.w = img.naturalWidth
          p.h = img.naturalHeight
          this.scheduleReflow(true)
        }
      }
    }
    if (img.complete && img.naturalWidth > 0) markLoaded()
    else {
      img.addEventListener('load', markLoaded, { once: true })
      img.addEventListener('error', () => { img.dataset.loaded = 'true' }, { once: true })
    }
    btn.addEventListener('focus', () => { this.focusedIndex = index })
    return btn
  }

  private applyCardGeometry(card: HTMLElement, item: PlacedPhoto) {
    card.style.width = `${item.w}px`
    card.style.transform = `translate3d(${item.x}px, ${item.y}px, 0)`
    card.style.setProperty('--pw-pad', `${item.pad}px`)
    card.style.setProperty('--pw-bottom', `${item.bottomPad}px`)
    card.style.setProperty('--pw-tilt', `${item.tilt}deg`)
    card.style.setProperty('--pw-ratio', String(item.ratio))
  }

  private cancelLayoutAnimations() {
    for (const anim of this.animations.values()) anim.cancel()
    this.animations.clear()
  }

  // ------------------------------------------------------------------ swipe-down to close (phones)

  private clearSwipe() {
    for (const anim of this.swipeAnimations) {
      anim.onfinish = null
      anim.cancel()
    }
    this.swipeAnimations = []
    this.swipe = null
    this.dismissing = false
    this.sheet.style.transform = ''
    this.backdrop.style.opacity = ''
  }

  private applySwipeVisual(offset: number) {
    const h = Math.max(300, this.el.clientHeight || innerHeight)
    const scale = this.reduce() ? 1 : 1 - Math.min(0.055, offset / (h * 12))
    this.sheet.style.transform = `translate3d(0, ${offset}px, 0) scale(${scale})`
    this.backdrop.style.opacity = String(Math.max(0, 1 - offset / (h * 0.72)))
  }

  private settleSwipe(dismiss: boolean) {
    if (this.reduce()) {
      this.clearSwipe()
      if (dismiss) this.host.close()
      return
    }
    this.dismissing = dismiss
    const scale = detectQuality().polaroidSwipeDurationScale
    const options: KeyframeAnimationOptions = {
      duration: (dismiss ? 240 : 280) * scale,
      easing: dismiss ? 'cubic-bezier(0.18, 0.65, 0.35, 1)' : 'cubic-bezier(0.2, 0.8, 0.35, 1.15)',
      fill: 'forwards',
    }
    const endTransform = dismiss ? `translate3d(0, ${innerHeight + 24}px, 0) scale(0.95)` : 'none'
    const sheetAnim = this.sheet.animate([
      { transform: this.sheet.style.transform || 'none' },
      { transform: endTransform },
    ], options)
    const bgAnim = this.backdrop.animate([
      { opacity: Number(this.backdrop.style.opacity || 1) },
      { opacity: dismiss ? 0 : 1 },
    ], options)
    this.swipeAnimations = [sheetAnim, bgAnim]
    sheetAnim.onfinish = () => {
      if (dismiss) this.host.close()
      else this.clearSwipe()
    }
  }

  // ------------------------------------------------------------------ input & focus

  private wire() {
    addEventListener('resize', this.onResizeBound)
    this.scroller.addEventListener('scroll', this.onScrollBound, { passive: true })
    this.el.addEventListener('keydown', this.onKeyBound)

    this.el.addEventListener('click', (e) => {
      if (this.dismissing) return
      const target = e.target as HTMLElement
      if (target.closest('[data-pw-close]')) {
        this.host.click?.()
        this.host.close()
        return
      }
      // Clicking the dimmed space around polaroids closes the wall, like the viewer.
      if (target === this.canvas || target === this.scroller) {
        this.host.close()
        return
      }
      const card = target.closest<HTMLButtonElement>('.pw-card')
      if (card) {
        const idx = Number(card.dataset.photoIndex)
        if (Number.isInteger(idx) && idx >= 0 && idx < this.photos.length) {
          this.focusedIndex = idx
          this.host.click?.()
          const frame = card.querySelector<HTMLElement>('.pw-frame') ?? card
          this.host.openPhoto(idx, frame.getBoundingClientRect())
        }
      }
    })

    // Scroll-safe touch pull-down from top (mirrors task 89 thresholds).
    this.el.addEventListener('touchstart', (e) => {
      if (this.dismissing || this.host.isBlocked?.() || e.touches.length !== 1) {
        if (this.swipe?.active) this.settleSwipe(false)
        this.swipe = null
        return
      }
      const t = e.touches[0]
      const startedOnHeader = Boolean((e.target as HTMLElement | null)?.closest('.pw-header'))
      if (!startedOnHeader && this.scroller.scrollTop > 1) {
        this.swipe = null
        return
      }
      this.swipe = {
        id: t.identifier,
        startX: t.clientX,
        startY: t.clientY,
        lastY: t.clientY,
        lastMove: e.timeStamp,
        speedY: 0,
        axis: null,
        startedOnHeader,
        active: false,
        offset: 0,
      }
    }, { passive: true })

    this.el.addEventListener('touchmove', (e) => {
      const sw = this.swipe
      if (!sw || this.dismissing || this.host.isBlocked?.()) return
      if (e.touches.length > 1) {
        if (sw.active) this.settleSwipe(false)
        this.swipe = null
        return
      }
      const t = [...e.touches].find((touch) => touch.identifier === sw.id)
      if (!t) return
      const dx = t.clientX - sw.startX
      const dy = t.clientY - sw.startY
      if (!sw.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= AXIS_LOCK) {
        sw.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      }
      if (sw.axis !== 'y') return
      if (!sw.active && (dy <= 0 || (!sw.startedOnHeader && this.scroller.scrollTop > 1))) {
        this.swipe = null
        return
      }
      e.preventDefault()
      sw.active = true
      sw.speedY = (t.clientY - sw.lastY) / Math.max(1, e.timeStamp - sw.lastMove)
      sw.lastY = t.clientY
      sw.lastMove = e.timeStamp
      sw.offset = Math.max(0, dy)
      this.applySwipeVisual(sw.offset)
    }, { passive: false })

    const endTouch = (e: TouchEvent) => {
      const sw = this.swipe
      if (!sw) return
      const finished = [...e.changedTouches].some((touch) => touch.identifier === sw.id)
      if (!finished) return
      this.swipe = null
      if (!sw.active) return
      const canceled = e.type === 'touchcancel'
      const threshold = Math.min(210, (this.el.clientHeight || innerHeight) * 0.25)
      const fast = sw.offset >= 20 && e.timeStamp - sw.lastMove < 100 && sw.speedY > FLICK_SPEED
      this.settleSwipe(!canceled && (sw.offset > threshold || fast))
    }
    this.el.addEventListener('touchend', endTouch, { passive: true })
    this.el.addEventListener('touchcancel', endTouch, { passive: true })
  }

  private trapFocus(e: KeyboardEvent) {
    const cards = [...this.cardEls.entries()].sort((a, b) => a[0] - b[0]).map(([, el]) => el)
    const items: HTMLElement[] = [this.closeBtn, ...cards]
    const active = document.activeElement as HTMLElement
    const idx = items.indexOf(active)
    const next = e.shiftKey
      ? (idx <= 0 ? items.length - 1 : idx - 1)
      : (idx === items.length - 1 ? 0 : idx + 1)
    e.preventDefault()
    items[next]?.focus()
  }
}
