import { prefersReducedMotion } from '../core/settings'

const SPEED = 28 // px/s gentle autoscroll
const DRAG_THRESHOLD = 6
const FRICTION = 2.8 // 1/s exponential damping when coasting after a drag
const MAX_VELOCITY = 4800 // px/s cap for wild flicks
const MIN_FLICK_SPEED = 45 // px/s threshold to coast on release
const STOP_SPEED = 8 // px/s threshold to stop coasting
const SAMPLE_WINDOW_MS = 90

/**
 * Infinite-looping autoscroll + click-and-drag with inertial velocity for screenshot strips.
 * Clicking without dragging still bubbles up to open the lightbox.
 */
export function mountStrips(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('.strip').forEach(initStrip)
}

function initStrip(strip: HTMLElement) {
  if (strip.dataset.stripReady) return
  strip.dataset.stripReady = '1'

  const originals = [...strip.querySelectorAll<HTMLImageElement>('img')]
  if (!originals.length) return

  let firstClone: HTMLImageElement | null = null
  let pos = 0
  let velocity = 0
  let hovered = false
  let dragging = false
  let programmaticAt = -Infinity
  let resumeAt = 0
  let suppressClick = false
  let activePointer: number | null = null
  let startX = 0
  let startScroll = 0
  let moved = 0
  let samples: { x: number; t: number }[] = []

  const loopWidth = () => (firstClone ? firstClone.offsetLeft - originals[0].offsetLeft : 0)
  const maxScroll = () => Math.max(0, strip.scrollWidth - strip.clientWidth)

  const ensureClones = () => {
    if (firstClone || strip.scrollWidth <= strip.clientWidth + 2) return
    const frag = document.createDocumentFragment()
    for (const img of originals) {
      const clone = img.cloneNode(true) as HTMLImageElement
      clone.alt = ''
      clone.setAttribute('aria-hidden', 'true')
      clone.tabIndex = -1
      if (!firstClone) firstClone = clone
      frag.appendChild(clone)
    }
    strip.appendChild(frag)
  }

  const wrapPos = (x: number) => {
    const loop = loopWidth()
    const max = maxScroll()
    if (loop <= 0 || loop > max) return Math.max(0, Math.min(x, max))
    return ((x % loop) + loop) % loop
  }

  const setScroll = (x: number) => {
    programmaticAt = performance.now()
    strip.scrollLeft = x
    pos = strip.scrollLeft
  }

  const computeReleaseVelocity = (now: number) => {
    const recent = samples.filter((s) => now - s.t <= SAMPLE_WINDOW_MS)
    if (recent.length < 2) return 0
    const first = recent[0]
    const last = recent[recent.length - 1]
    if (now - last.t > SAMPLE_WINDOW_MS) return 0
    const dt = (last.t - first.t) / 1000
    if (dt <= 0.004) return 0
    const v = -(last.x - first.x) / dt
    if (Math.abs(v) < MIN_FLICK_SPEED) return 0
    return Math.max(-MAX_VELOCITY, Math.min(MAX_VELOCITY, v))
  }

  ensureClones()
  for (const img of originals) {
    if (!img.complete) img.addEventListener('load', ensureClones, { once: true })
  }
  const ro = new ResizeObserver(() => ensureClones())
  ro.observe(strip)
  // a closed panel slides off-screen but keeps its content: don't scroll (and force a layout every frame) unseen
  let visible = false
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
  io.observe(strip)

  strip.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'touch') hovered = true
  })
  strip.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'touch') hovered = false
  })
  strip.addEventListener('touchstart', () => {
    velocity = 0
    resumeAt = performance.now() + 1200
  }, { passive: true })
  strip.addEventListener('wheel', () => {
    velocity = 0
    resumeAt = performance.now() + 1000
  }, { passive: true })

  strip.addEventListener('scroll', () => {
    const now = performance.now()
    if (now - programmaticAt < 80) return
    const loop = loopWidth()
    const max = maxScroll()
    pos = strip.scrollLeft
    if (loop > 0 && loop <= max) {
      if (pos < 1) setScroll(pos + loop)
      else if (pos >= max - 1) setScroll(pos - loop)
    }
  }, { passive: true })

  strip.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0) return
    suppressClick = false
    velocity = 0
    activePointer = e.pointerId
    startX = e.clientX
    startScroll = strip.scrollLeft
    pos = startScroll
    moved = 0
    samples = [{ x: e.clientX, t: performance.now() }]
  })

  const onMove = (e: PointerEvent) => {
    if (activePointer === null || e.pointerId !== activePointer) return
    const now = performance.now()
    samples.push({ x: e.clientX, t: now })
    while (samples.length > 2 && now - samples[0].t > SAMPLE_WINDOW_MS) samples.shift()

    const dx = e.clientX - startX
    moved = Math.max(moved, Math.abs(dx))
    if (moved <= DRAG_THRESHOLD) return
    if (!dragging) {
      dragging = true
      strip.classList.add('dragging')
    }
    const loop = loopWidth()
    const max = maxScroll()
    let next = startScroll - dx
    if (loop > 0 && loop <= max) {
      if (next < 2) {
        startScroll += loop
        next += loop
      } else if (next >= max - 2) {
        startScroll -= loop
        next -= loop
      }
    }
    setScroll(next)
  }

  const endDrag = (e: PointerEvent) => {
    if (activePointer === null || e.pointerId !== activePointer) return
    const now = performance.now()
    activePointer = null
    if (dragging) {
      dragging = false
      strip.classList.remove('dragging')
      suppressClick = true
      setTimeout(() => { suppressClick = false }, 0)
      const reduced = document.body.classList.contains('reduce-motion') || prefersReducedMotion()
      velocity = reduced ? 0 : computeReleaseVelocity(now)
      resumeAt = now + 900
    }
    samples = []
  }

  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)

  strip.addEventListener('click', (e) => {
    if (suppressClick) {
      suppressClick = false
      e.preventDefault()
      e.stopPropagation()
    }
  }, true)

  let last = performance.now()
  const tick = (now: number) => {
    if (!strip.isConnected) {
      ro.disconnect()
      io.disconnect()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
      return
    }
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    if ((!visible || strip.closest('.hidden')) && !dragging) {
      velocity = 0
      requestAnimationFrame(tick)
      return
    }
    const lightboxOpen = !document.getElementById('lightbox')?.classList.contains('hidden')
    const reduced = document.body.classList.contains('reduce-motion') || prefersReducedMotion()
    const loop = loopWidth()
    const max = maxScroll()

    if (dragging || lightboxOpen || reduced) {
      if (lightboxOpen || reduced) velocity = 0
      if (!dragging) pos = strip.scrollLeft
    } else if (Math.abs(velocity) > STOP_SPEED && max > 0) {
      pos = wrapPos(pos + velocity * dt)
      programmaticAt = now
      strip.scrollLeft = pos
      velocity *= Math.exp(-FRICTION * dt)
      if (loop <= 0 && (pos <= 0 || pos >= max)) velocity = 0
      if (Math.abs(velocity) <= STOP_SPEED) velocity = 0
      resumeAt = now + 900
    } else if (loop > 0 && !hovered && now >= resumeAt) {
      pos = wrapPos(pos + SPEED * dt)
      programmaticAt = now
      strip.scrollLeft = pos
    } else {
      pos = strip.scrollLeft
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
