/**
 * Instagram-style circular profile picture crop editor (task 110).
 * Mounted as a nested modal <dialog> inside the account overlay or /account/.
 */
import { accountOverlayWords } from '../content'
import {
  AVATAR_ZOOM_MAX,
  AVATAR_ZOOM_MIN,
  clampCrop,
  clampZoom,
  cropSourceRect,
  drawCropToCanvas,
  exportAvatarWebp,
  zoomCropAround,
  type CropState,
  type DecodedAvatarImage,
} from './avatarCrop'

const words = accountOverlayWords.avatar
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Fraction of the square stage covered by the circular cutout (leaves dimmed context outside). */
const CIRCLE_RATIO = 0.82

export interface AvatarEditorOptions {
  onUpload: (blob: Blob) => Promise<string>
  onSaved: (avatarURL: string) => void
  onPickAnother: () => void
  getReturnFocus?: () => HTMLElement | null
}

export interface AvatarEditorController {
  readonly element: HTMLDialogElement
  open: (image: DecodedAvatarImage) => void
  close: () => void
  destroy: () => void
}

export function createAvatarEditor(opts: AvatarEditorOptions): AvatarEditorController {
  const dialog = document.createElement('dialog')
  dialog.className = 'acc-dialog av-dialog'
  dialog.id = 'avatar-crop-dialog'
  dialog.setAttribute('aria-labelledby', 'av-dialog-title')
  dialog.innerHTML = `
    <div class="av-shell">
      <div class="acc-dialog-head">
        <h3 id="av-dialog-title">${esc(words.editorTitle)}</h3>
        <button type="button" class="acc-close" data-av-close aria-label="${esc(words.close)}">×</button>
      </div>
      <div class="av-stage-wrap">
        <div class="av-stage" data-av-stage>
          <canvas
            class="av-canvas"
            tabindex="0"
            role="group"
            aria-label="${esc(words.cropLabel)}"
            aria-describedby="av-crop-hint"
          ></canvas>
          <div class="av-mask" aria-hidden="true"></div>
        </div>
        <p id="av-crop-hint" class="av-hint">${esc(words.cropHint)}</p>
      </div>
      <div class="av-zoom-row">
        <button type="button" class="acc-mini av-zoom-btn" data-av-zoom-step="-0.2" aria-label="${esc(words.zoomOut)}">−</button>
        <input
          type="range"
          id="av-zoom"
          min="${AVATAR_ZOOM_MIN}"
          max="${AVATAR_ZOOM_MAX}"
          step="0.01"
          value="1"
          aria-label="${esc(words.zoomLabel)}"
        />
        <button type="button" class="acc-mini av-zoom-btn" data-av-zoom-step="0.2" aria-label="${esc(words.zoomIn)}">+</button>
        <span class="av-zoom-val" data-av-zoom-val>1.0×</span>
        <button type="button" class="acc-mini" data-av-reset>${esc(words.reset)}</button>
      </div>
      <div class="av-previews" role="group" aria-label="${esc(words.previewLabel)}">
        <span class="av-preview-title">${esc(words.previewLabel)}</span>
        <figure class="av-preview-item">
          <canvas width="128" height="128" style="width:64px;height:64px" data-av-preview="64" aria-hidden="true"></canvas>
          <figcaption>${esc(words.previewSizes.profile)}</figcaption>
        </figure>
        <figure class="av-preview-item">
          <canvas width="88" height="88" style="width:44px;height:44px" data-av-preview="44" aria-hidden="true"></canvas>
          <figcaption>${esc(words.previewSizes.island)}</figcaption>
        </figure>
        <figure class="av-preview-item">
          <canvas width="56" height="56" style="width:28px;height:28px" data-av-preview="28" aria-hidden="true"></canvas>
          <figcaption>${esc(words.previewSizes.chat)}</figcaption>
        </figure>
      </div>
      <div class="acc-status av-status" role="status" aria-live="polite" data-av-status></div>
      <div class="acc-form-actions av-actions">
        <button type="button" class="acc-btn soft" data-av-another>${esc(words.chooseAnother)}</button>
        <button type="button" class="acc-btn soft" data-av-cancel>${esc(words.cancel)}</button>
        <button type="button" class="acc-btn" data-av-save>${esc(words.save)}</button>
      </div>
    </div>
  `

  const stage = dialog.querySelector<HTMLElement>('[data-av-stage]')!
  const canvas = dialog.querySelector<HTMLCanvasElement>('.av-canvas')!
  const zoomInput = dialog.querySelector<HTMLInputElement>('#av-zoom')!
  const zoomVal = dialog.querySelector<HTMLElement>('[data-av-zoom-val]')!
  const statusEl = dialog.querySelector<HTMLElement>('[data-av-status]')!
  const saveBtn = dialog.querySelector<HTMLButtonElement>('[data-av-save]')!
  const cancelBtn = dialog.querySelector<HTMLButtonElement>('[data-av-cancel]')!
  const anotherBtn = dialog.querySelector<HTMLButtonElement>('[data-av-another]')!
  const closeBtn = dialog.querySelector<HTMLButtonElement>('[data-av-close]')!
  const resetBtn = dialog.querySelector<HTMLButtonElement>('[data-av-reset]')!
  const zoomStepButtons = [...dialog.querySelectorAll<HTMLButtonElement>('[data-av-zoom-step]')]
  const previewCanvases = [...dialog.querySelectorAll<HTMLCanvasElement>('[data-av-preview]')]

  let currentImage: DecodedAvatarImage | null = null
  let crop: CropState = { zoom: 1, panX: 0, panY: 0 }
  let busy = false
  let destroyed = false
  let circleCssSize = 230
  let stageCssSize = 280
  let pendingRaf = 0

  const pointers = new Map<number, { x: number; y: number }>()
  let pinchStartDist = 0
  let pinchStartZoom = 1
  let pinchLastMid = { x: 0, y: 0 }

  const setBusy = (next: boolean) => {
    busy = next
    saveBtn.disabled = next || !currentImage
    cancelBtn.disabled = next
    anotherBtn.disabled = next
    closeBtn.disabled = next
    resetBtn.disabled = next
    zoomInput.disabled = next
    for (const btn of zoomStepButtons) btn.disabled = next
    if (next) saveBtn.textContent = words.saving
    else saveBtn.textContent = words.save
  }

  const measureStage = () => {
    const rect = stage.getBoundingClientRect()
    const size = Math.max(180, Math.round(rect.width || 280))
    stageCssSize = size
    circleCssSize = size * CIRCLE_RATIO
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const target = Math.round(size * dpr)
    if (canvas.width !== target || canvas.height !== target) {
      canvas.width = target
      canvas.height = target
    }
  }

  const renderNow = () => {
    pendingRaf = 0
    if (!currentImage || destroyed) return
    measureStage()
    crop = clampCrop(currentImage.width, currentImage.height, crop)
    zoomInput.value = crop.zoom.toFixed(2)
    zoomVal.textContent = `${crop.zoom.toFixed(1)}×`

    const ctx = canvas.getContext('2d')
    if (ctx) {
      const dpr = canvas.width / Math.max(1, stageCssSize)
      ctx.save()
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, stageCssSize, stageCssSize)
      const rect = cropSourceRect(currentImage.width, currentImage.height, crop)
      const scale = circleCssSize / rect.sw
      const circleLeft = (stageCssSize - circleCssSize) / 2
      const dx = circleLeft - rect.sx * scale
      const dy = circleLeft - rect.sy * scale
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(
        currentImage.source,
        dx,
        dy,
        currentImage.width * scale,
        currentImage.height * scale,
      )
      ctx.restore()
    }

    for (const preview of previewCanvases) {
      drawCropToCanvas(currentImage.source, currentImage.width, currentImage.height, crop, preview)
    }
  }

  const scheduleRender = () => {
    if (pendingRaf || destroyed) return
    pendingRaf = requestAnimationFrame(renderNow)
  }

  const applyZoom = (nextZoom: number, anchorX = 0, anchorY = 0, immediate = false) => {
    if (!currentImage) return
    crop = zoomCropAround(currentImage.width, currentImage.height, crop, nextZoom, anchorX, anchorY)
    if (immediate) renderNow()
    else scheduleRender()
  }

  const disposeImage = () => {
    if (currentImage) {
      currentImage.dispose()
      currentImage = null
    }
    pointers.clear()
    pinchStartDist = 0
  }

  const twoPoints = () => {
    const vals = [...pointers.values()]
    if (vals.length < 2) return null
    const a = vals[0]!
    const b = vals[1]!
    return {
      dist: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (busy || !currentImage) return
    e.preventDefault()
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pair = twoPoints()
    if (pair) {
      pinchStartDist = pair.dist
      pinchStartZoom = crop.zoom
      pinchLastMid = pair.mid
    }
  })

  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId)
    if (!prev || busy || !currentImage) return
    const next = { x: e.clientX, y: e.clientY }
    pointers.set(e.pointerId, next)

    if (pointers.size >= 2) {
      const pair = twoPoints()
      if (!pair || pinchStartDist <= 0) return
      const stageRect = stage.getBoundingClientRect()
      const cx = stageRect.left + stageRect.width / 2
      const cy = stageRect.top + stageRect.height / 2
      const anchorX = (pair.mid.x - cx) / Math.max(1, circleCssSize)
      const anchorY = (pair.mid.y - cy) / Math.max(1, circleCssSize)
      const shifted: CropState = {
        zoom: crop.zoom,
        panX: crop.panX + (pair.mid.x - pinchLastMid.x) / Math.max(1, circleCssSize),
        panY: crop.panY + (pair.mid.y - pinchLastMid.y) / Math.max(1, circleCssSize),
      }
      pinchLastMid = pair.mid
      crop = zoomCropAround(
        currentImage.width,
        currentImage.height,
        shifted,
        pinchStartZoom * (pair.dist / pinchStartDist),
        anchorX,
        anchorY,
      )
      scheduleRender()
      return
    }

    const dx = next.x - prev.x
    const dy = next.y - prev.y
    crop = clampCrop(currentImage.width, currentImage.height, {
      zoom: crop.zoom,
      panX: crop.panX + dx / Math.max(1, circleCssSize),
      panY: crop.panY + dy / Math.max(1, circleCssSize),
    })
    scheduleRender()
  })

  const endPointer = (e: PointerEvent) => {
    pointers.delete(e.pointerId)
    if (pointers.size < 2) pinchStartDist = 0
  }
  canvas.addEventListener('pointerup', endPointer)
  canvas.addEventListener('pointercancel', endPointer)

  canvas.addEventListener('wheel', (e) => {
    if (busy || !currentImage) return
    e.preventDefault()
    const stageRect = stage.getBoundingClientRect()
    const cx = stageRect.left + stageRect.width / 2
    const cy = stageRect.top + stageRect.height / 2
    const anchorX = (e.clientX - cx) / Math.max(1, circleCssSize)
    const anchorY = (e.clientY - cy) / Math.max(1, circleCssSize)
    const delta = Math.max(-240, Math.min(240, e.deltaY))
    const nextZoom = clampZoom(crop.zoom * Math.exp(-delta * 0.0022))
    applyZoom(nextZoom, anchorX, anchorY)
  }, { passive: false })

  canvas.addEventListener('keydown', (e) => {
    if (busy || !currentImage) return
    const panStep = e.shiftKey ? 0.08 : 0.03
    const zoomStep = e.shiftKey ? 0.3 : 0.15
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault()
        crop = clampCrop(currentImage.width, currentImage.height, { ...crop, panX: crop.panX - panStep })
        scheduleRender()
        break
      case 'ArrowRight':
        e.preventDefault()
        crop = clampCrop(currentImage.width, currentImage.height, { ...crop, panX: crop.panX + panStep })
        scheduleRender()
        break
      case 'ArrowUp':
        e.preventDefault()
        crop = clampCrop(currentImage.width, currentImage.height, { ...crop, panY: crop.panY - panStep })
        scheduleRender()
        break
      case 'ArrowDown':
        e.preventDefault()
        crop = clampCrop(currentImage.width, currentImage.height, { ...crop, panY: crop.panY + panStep })
        scheduleRender()
        break
      case '+':
      case '=':
        e.preventDefault()
        applyZoom(crop.zoom + zoomStep, 0, 0, true)
        break
      case '-':
      case '_':
        e.preventDefault()
        applyZoom(crop.zoom - zoomStep, 0, 0, true)
        break
      case '0':
        e.preventDefault()
        crop = { zoom: 1, panX: 0, panY: 0 }
        renderNow()
        break
    }
  })

  zoomInput.addEventListener('input', () => {
    if (busy || !currentImage) return
    applyZoom(Number(zoomInput.value), 0, 0, true)
  })
  for (const btn of zoomStepButtons) {
    btn.addEventListener('click', () => {
      if (busy || !currentImage) return
      applyZoom(crop.zoom + Number(btn.dataset.avZoomStep ?? 0), 0, 0, true)
    })
  }
  resetBtn.addEventListener('click', () => {
    if (busy || !currentImage) return
    crop = { zoom: 1, panX: 0, panY: 0 }
    renderNow()
  })

  const closeDialog = () => {
    if (busy) return
    if (dialog.open) dialog.close()
  }
  closeBtn.addEventListener('click', closeDialog)
  cancelBtn.addEventListener('click', closeDialog)
  anotherBtn.addEventListener('click', () => {
    if (busy) return
    opts.onPickAnother()
  })

  saveBtn.addEventListener('click', async () => {
    if (busy || !currentImage) return
    setBusy(true)
    statusEl.textContent = words.saving
    try {
      const blob = await exportAvatarWebp(currentImage, crop)
      if (destroyed) return
      const avatarURL = await opts.onUpload(blob)
      if (destroyed) return
      opts.onSaved(avatarURL)
      setBusy(false)
      if (dialog.open) dialog.close()
    } catch (err) {
      if (destroyed) return
      statusEl.textContent = err instanceof Error ? err.message : 'Could not save your picture.'
      setBusy(false)
    }
  })

  dialog.addEventListener('cancel', (e) => {
    e.stopPropagation()
    if (busy) e.preventDefault()
  })

  dialog.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return
    const focusables = [...dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )].filter((el) => el.offsetParent !== null)
    if (!focusables.length) return
    const first = focusables[0]!
    const last = focusables[focusables.length - 1]!
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  })

  dialog.addEventListener('close', () => {
    if (pendingRaf) { cancelAnimationFrame(pendingRaf); pendingRaf = 0 }
    disposeImage()
    statusEl.textContent = ''
    setBusy(false)
    opts.getReturnFocus?.()?.focus({ preventScroll: true })
  })

  const onResize = () => {
    if (dialog.open && currentImage) scheduleRender()
  }
  window.addEventListener('resize', onResize)

  return {
    element: dialog,
    open(image: DecodedAvatarImage) {
      disposeImage()
      currentImage = image
      crop = { zoom: 1, panX: 0, panY: 0 }
      statusEl.textContent = ''
      setBusy(false)
      if (!dialog.open) dialog.showModal()
      renderNow()
      canvas.focus({ preventScroll: true })
    },
    close() {
      if (dialog.open) dialog.close()
    },
    destroy() {
      destroyed = true
      if (pendingRaf) { cancelAnimationFrame(pendingRaf); pendingRaf = 0 }
      window.removeEventListener('resize', onResize)
      disposeImage()
      dialog.remove()
    },
  }
}
