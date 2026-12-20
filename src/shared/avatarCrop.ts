/**
 * Pure circle-crop geometry plus browser image decoding & 512×512 WebP export (task 110).
 * Keeps normalized pan/zoom math independent of viewport size so live previews and the
 * exported 512×512 WebP match pixel-for-pixel.
 */
import { AVATAR_MAX_SOURCE_BYTES, AVATAR_SIZE_PX, AVATAR_TARGET_BYTES } from './avatarUrl'

export const AVATAR_ZOOM_MIN = 1
export const AVATAR_ZOOM_MAX = 4
const MAX_DECODED_SIDE = 2048

export interface CropState {
  zoom: number
  /** Image center offset from circle center, measured in circle diameters. */
  panX: number
  panY: number
}

export interface CropSourceRect {
  sx: number
  sy: number
  sw: number
  sh: number
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return AVATAR_ZOOM_MIN
  return Math.max(AVATAR_ZOOM_MIN, Math.min(AVATAR_ZOOM_MAX, zoom))
}

export function maxPan(imageW: number, imageH: number, zoom: number): { x: number; y: number } {
  const minSide = Math.max(1, Math.min(imageW, imageH))
  const z = clampZoom(zoom)
  return {
    x: Math.max(0, ((imageW / minSide) * z - 1) / 2),
    y: Math.max(0, ((imageH / minSide) * z - 1) / 2),
  }
}

export function clampCrop(imageW: number, imageH: number, state: CropState): CropState {
  const zoom = clampZoom(state.zoom)
  const limit = maxPan(imageW, imageH, zoom)
  const panX = Number.isFinite(state.panX) ? Math.max(-limit.x, Math.min(limit.x, state.panX)) : 0
  const panY = Number.isFinite(state.panY) ? Math.max(-limit.y, Math.min(limit.y, state.panY)) : 0
  return { zoom, panX, panY }
}

export function zoomCropAround(
  imageW: number,
  imageH: number,
  state: CropState,
  nextZoom: number,
  anchorX = 0,
  anchorY = 0,
): CropState {
  const prev = clampCrop(imageW, imageH, state)
  const zoom = clampZoom(nextZoom)
  const ratio = zoom / prev.zoom
  return clampCrop(imageW, imageH, {
    zoom,
    panX: anchorX - (anchorX - prev.panX) * ratio,
    panY: anchorY - (anchorY - prev.panY) * ratio,
  })
}

export function cropSourceRect(imageW: number, imageH: number, state: CropState): CropSourceRect {
  const { zoom, panX, panY } = clampCrop(imageW, imageH, state)
  const minSide = Math.max(1, Math.min(imageW, imageH))
  const size = minSide / zoom
  const sx = Math.max(0, Math.min(imageW - size, (imageW - size) / 2 - panX * size))
  const sy = Math.max(0, Math.min(imageH - size, (imageH - size) / 2 - panY * size))
  return { sx, sy, sw: size, sh: size }
}

export function drawCropToCanvas(
  source: CanvasImageSource,
  imageW: number,
  imageH: number,
  state: CropState,
  canvas: HTMLCanvasElement,
): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const rect = cropSourceRect(imageW, imageH, state)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, canvas.width, canvas.height)
}

export interface DecodedAvatarImage {
  source: CanvasImageSource
  width: number
  height: number
  dispose: () => void
}

/** Decode any browser-supported image (JPG, PNG, WebP, HEIC where supported) respecting EXIF orientation. */
export async function decodeAvatarFile(file: File): Promise<DecodedAvatarImage> {
  if (file.size <= 0) throw new Error('That file appears to be empty.')
  if (file.size > AVATAR_MAX_SOURCE_BYTES) throw new Error('Please choose a picture that is 10 MB or smaller.')
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, WebP, or HEIC).')
  }

  let raw: CanvasImageSource
  let rawW = 0
  let rawH = 0
  let rawDispose = () => {}

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      raw = bitmap
      rawW = bitmap.width
      rawH = bitmap.height
      rawDispose = () => bitmap.close()
    } catch {
      const fallback = await decodeViaImageElement(file)
      raw = fallback.source
      rawW = fallback.width
      rawH = fallback.height
      rawDispose = fallback.dispose
    }
  } else {
    const fallback = await decodeViaImageElement(file)
    raw = fallback.source
    rawW = fallback.width
    rawH = fallback.height
    rawDispose = fallback.dispose
  }

  if (rawW < 1 || rawH < 1) {
    rawDispose()
    throw new Error('This browser could not read that image. Try a JPG, PNG, or WebP.')
  }

  // Cap huge camera photos to 2048px on the long side so mobile dragging/zooming stays responsive.
  const maxSide = Math.max(rawW, rawH)
  if (maxSide > MAX_DECODED_SIDE) {
    const scale = MAX_DECODED_SIDE / maxSide
    const w = Math.max(1, Math.round(rawW * scale))
    const h = Math.max(1, Math.round(rawH * scale))
    const work = document.createElement('canvas')
    work.width = w
    work.height = h
    const ctx = work.getContext('2d')
    if (ctx) {
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(raw, 0, 0, w, h)
      rawDispose()
      return { source: work, width: w, height: h, dispose: () => { work.width = 0; work.height = 0 } }
    }
  }

  return { source: raw, width: rawW, height: rawH, dispose: rawDispose }
}

function decodeViaImageElement(file: File): Promise<DecodedAvatarImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        dispose: () => { img.src = '' },
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('This browser could not open that image. Try a JPG, PNG, or WebP.'))
    }
    img.src = url
  })
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/webp', quality))
}

/** Exports the cropped square as a 512×512 WebP aimed at <= 60 KB, stripping all metadata. */
export async function exportAvatarWebp(
  image: DecodedAvatarImage,
  crop: CropState,
  targetBytes = AVATAR_TARGET_BYTES,
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE_PX
  canvas.height = AVATAR_SIZE_PX
  drawCropToCanvas(image.source, image.width, image.height, crop, canvas)

  const qualities = [0.86, 0.78, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3, 0.22]
  let smallest: Blob | null = null
  for (const quality of qualities) {
    const blob = await canvasToWebp(canvas, quality)
    if (!blob || blob.type !== 'image/webp') {
      throw new Error('This browser cannot save WebP pictures yet. Try Chrome, Firefox, or a newer Safari.')
    }
    if (!smallest || blob.size < smallest.size) smallest = blob
    if (blob.size <= targetBytes) return blob
  }
  return smallest!
}
