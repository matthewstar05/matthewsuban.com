/**
 * Mobile bottom-sheet swipe-down gesture shared by the fireside chat and the cottage's right panel (task 113).
 *
 * Works when dragging down on the sheet header/handle, or on its scrollable body while scrolled to the very top.
 * Respects interactive controls, supports release momentum, shows a subtle shared backdrop scrim so tapping outside
 * closes whichever sheet is open, and snaps cleanly under reduced motion.
 */
export interface SheetSwipeOptions {
  panel: HTMLElement
  isMobile: () => boolean
  isOpen: () => boolean
  onClose: () => void
  /** Extra selector for controls that should never initiate a sheet drag. */
  ignore?: string
  /** Optional scroll containers where downward pull starts only at `scrollTop <= 1`. */
  getScrollers: () => HTMLElement[]
  /** Optional header/handle elements where downward pull works immediately. */
  getHandles: () => HTMLElement[]
  /** Called with 0 (closed) .. 1 (fully open) while dragging so a backdrop scrim can follow. */
  onProgress?: (openAmount: number) => void
}

const DEFAULT_IGNORE = 'button, a, input, textarea, select, label, [role="slider"], [data-drag-handle], .rp-no-swipe'
const DRAG_THRESHOLD = 8
const CLOSE_RATIO = 0.25
const CLOSE_DISTANCE_CAP = 120
const CLOSE_VELOCITY = 0.45 // px / ms

/** Shared soft mobile backdrop scrim behind whichever sheet is open (tap outside to close). */
let scrimEl: HTMLButtonElement | null = null
let activeScrimClose: (() => void) | null = null

export function setMobileSheetScrim(open: boolean, closeHandler?: () => void, opacity = 1) {
  if (!scrimEl) {
    scrimEl = document.createElement('button')
    scrimEl.type = 'button'
    scrimEl.className = 'cottage-sheet-scrim'
    scrimEl.setAttribute('aria-label', 'close open panel')
    scrimEl.tabIndex = -1
    scrimEl.addEventListener('click', () => activeScrimClose?.())
    document.body.append(scrimEl)
  }
  if (open && closeHandler) activeScrimClose = closeHandler
  else if (!open && (!closeHandler || activeScrimClose === closeHandler)) activeScrimClose = null
  scrimEl.classList.toggle('is-open', open)
  scrimEl.style.setProperty('--scrim-alpha', open ? String(Math.max(0, Math.min(1, opacity))) : '0')
  scrimEl.inert = !open
}

export function attachSheetSwipe(opts: SheetSwipeOptions): () => void {
  const { panel, isMobile, isOpen, onClose, getScrollers, getHandles, onProgress } = opts
  const ignoreSelector = opts.ignore ? `${DEFAULT_IGNORE}, ${opts.ignore}` : DEFAULT_IGNORE
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

  let pointerId: number | null = null
  let tracking = false
  let dragging = false
  let fromScroller: HTMLElement | null = null
  let startX = 0
  let startY = 0
  let lastY = 0
  let samples: { t: number; y: number }[] = []

  const canStartAt = (target: EventTarget | null): { ok: boolean; scroller: HTMLElement | null } => {
    if (!isMobile() || !isOpen() || !(target instanceof Element)) return { ok: false, scroller: null }
    if (target.closest(ignoreSelector)) return { ok: false, scroller: null }
    if (getHandles().some((h) => h.contains(target))) return { ok: true, scroller: null }
    const scroller = getScrollers().find((s) => s.contains(target)) ?? null
    if (scroller && scroller.scrollTop <= 1) return { ok: true, scroller }
    // Allow starting on the top grab-handle area of the panel itself (e.g. ::before bar or border)
    const rect = panel.getBoundingClientRect()
    const inTopBand = target === panel
    return { ok: inTopBand || rect.height <= 0, scroller: null }
  }

  const recordSample = (y: number, now: number) => {
    samples.push({ t: now, y })
    const cutoff = now - 140
    while (samples.length > 2 && samples[0].t < cutoff) samples.shift()
  }

  const releaseVelocity = (): number => {
    if (samples.length < 2) return 0
    const first = samples[0], last = samples[samples.length - 1]
    const dt = last.t - first.t
    return dt > 0 ? (last.y - first.y) / dt : 0
  }

  const beginDragVisual = () => {
    dragging = true
    panel.classList.add('sheet-dragging')
    if (pointerId !== null) {
      try { panel.setPointerCapture(pointerId) } catch { /* synthetic events may lack capture */ }
    }
  }

  const updateDragVisual = (dy: number) => {
    lastY = dy
    const offset = dy >= 0 ? dy : -Math.min(18, Math.pow(-dy, 0.7))
    panel.style.transform = `translateY(${offset.toFixed(1)}px)`
    const h = Math.max(1, panel.getBoundingClientRect().height)
    onProgress?.(Math.max(0, Math.min(1, 1 - Math.max(0, dy) / h)))
  }

  const resetTracking = () => {
    if (pointerId !== null) {
      try { panel.releasePointerCapture(pointerId) } catch { /* not captured */ }
    }
    pointerId = null
    tracking = false
    dragging = false
    fromScroller = null
    samples = []
  }

  const finishDrag = (cancelled: boolean) => {
    if (!tracking) return
    const wasDragging = dragging
    const dy = lastY
    const vy = releaseVelocity()
    const height = Math.max(1, panel.getBoundingClientRect().height)
    resetTracking()
    if (!wasDragging) return
    const threshold = Math.min(CLOSE_DISTANCE_CAP, height * CLOSE_RATIO)
    const shouldClose = !cancelled && (dy > threshold || (vy > CLOSE_VELOCITY && dy > 24))
    // Keep release offset for one style flush so the CSS transition starts from where the finger let go.
    if (!reducedMotion.matches) void panel.offsetHeight
    panel.classList.remove('sheet-dragging')
    panel.style.transform = ''
    if (shouldClose) {
      onClose()
    } else {
      onProgress?.(1)
    }
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    if (pointerId !== null) return
    const { ok, scroller } = canStartAt(e.target)
    if (!ok) return
    pointerId = e.pointerId
    tracking = true
    dragging = false
    fromScroller = scroller
    startX = e.clientX
    startY = e.clientY
    lastY = 0
    samples = [{ t: e.timeStamp || performance.now(), y: e.clientY }]
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!tracking || e.pointerId !== pointerId) return
    const dx = e.clientX - startX
    const dy = e.clientY - startY
    if (!dragging) {
      if (fromScroller && (fromScroller.scrollTop > 1 || dy < -4)) {
        resetTracking()
        return
      }
      if (Math.abs(dx) > DRAG_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
        resetTracking()
        return
      }
      if (dy <= DRAG_THRESHOLD || Math.abs(dy) <= Math.abs(dx) * 1.05) return
      beginDragVisual()
    }
    recordSample(e.clientY, e.timeStamp || performance.now())
    updateDragVisual(dy)
  }

  const onPointerUp = (e: PointerEvent) => {
    if (!tracking || e.pointerId !== pointerId) return
    if (dragging) {
      recordSample(e.clientY, e.timeStamp || performance.now())
      lastY = e.clientY - startY
    }
    finishDrag(false)
  }

  const onPointerCancel = (e: PointerEvent) => {
    if (!tracking || e.pointerId !== pointerId) return
    finishDrag(true)
  }

  // Prevent native pull-to-refresh / overscroll from cancelling a downward drag when scrolled to top.
  let touchStartX = 0
  let touchStartY = 0
  let touchFromScroller: HTMLElement | null = null
  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return
    const { ok, scroller } = canStartAt(e.target)
    if (!ok) { touchFromScroller = null; return }
    touchStartX = e.touches[0].clientX
    touchStartY = e.touches[0].clientY
    touchFromScroller = scroller
  }
  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length !== 1) return
    if (dragging) {
      if (e.cancelable) e.preventDefault()
      return
    }
    if (!touchFromScroller || touchFromScroller.scrollTop > 1) return
    const dx = e.touches[0].clientX - touchStartX
    const dy = e.touches[0].clientY - touchStartY
    if (dy > 6 && Math.abs(dy) > Math.abs(dx)) {
      if (e.cancelable) e.preventDefault()
    }
  }
  const onTouchEnd = () => { touchFromScroller = null }

  panel.addEventListener('pointerdown', onPointerDown)
  panel.addEventListener('pointermove', onPointerMove)
  panel.addEventListener('pointerup', onPointerUp)
  panel.addEventListener('pointercancel', onPointerCancel)
  panel.addEventListener('touchstart', onTouchStart, { passive: true })
  panel.addEventListener('touchmove', onTouchMove, { passive: false })
  panel.addEventListener('touchend', onTouchEnd, { passive: true })
  panel.addEventListener('touchcancel', onTouchEnd, { passive: true })

  return () => {
    resetTracking()
    panel.classList.remove('sheet-dragging')
    panel.style.transform = ''
    panel.removeEventListener('pointerdown', onPointerDown)
    panel.removeEventListener('pointermove', onPointerMove)
    panel.removeEventListener('pointerup', onPointerUp)
    panel.removeEventListener('pointercancel', onPointerCancel)
    panel.removeEventListener('touchstart', onTouchStart)
    panel.removeEventListener('touchmove', onTouchMove)
    panel.removeEventListener('touchend', onTouchEnd)
    panel.removeEventListener('touchcancel', onTouchEnd)
  }
}
