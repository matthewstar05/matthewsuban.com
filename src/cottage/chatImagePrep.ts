/**
 * Browser-side image preparation for fireside chat attachments (task 114).
 * Sniffs magic bytes, keeps GIFs <= 1 MB animated, otherwise decodes (respecting EXIF orientation),
 * resizes to <= 1600 px on the long edge, strips metadata via canvas re-encode to WebP (~q 0.82,
 * aiming at <= 600 KB), and samples an average placeholder hex color.
 */
import {
  CHAT_DEFAULT_PLACEHOLDER_COLOR,
  CHAT_GIF_ANIMATED_MAX_BYTES,
  CHAT_IMAGE_GIF_MAX_DIM,
  CHAT_IMAGE_MAX_DIM,
  CHAT_IMAGE_MAX_SOURCE_BYTES,
  CHAT_IMAGE_MAX_UPLOAD_BYTES,
  CHAT_IMAGE_TARGET_BYTES,
  CHAT_IMAGE_WEBP_QUALITY,
} from '../shared/chatImage'
import { fireside as words } from './content'

export type SniffedImageKind = 'jpeg' | 'png' | 'webp' | 'gif'

export interface PreparedChatImage {
  blob: Blob
  contentType: 'image/webp' | 'image/gif'
  w: number
  h: number
  color: string
  keptAnimatedGif: boolean
  convertedBigGif: boolean
}

const WEBP_QUALITIES = [CHAT_IMAGE_WEBP_QUALITY, 0.74, 0.66, 0.58, 0.5, 0.42, 0.34, 0.26]

export function sniffImageKind(head: Uint8Array): SniffedImageKind | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg'
  if (
    head.length >= 8 &&
    head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47 &&
    head[4] === 0x0d && head[5] === 0x0a && head[6] === 0x1a && head[7] === 0x0a
  ) return 'png'
  if (
    head.length >= 12 &&
    head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 &&
    head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50
  ) return 'webp'
  if (
    head.length >= 6 &&
    head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x38 &&
    (head[4] === 0x37 || head[4] === 0x39) && head[5] === 0x61
  ) return 'gif'
  return null
}

function toHex(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
}

function sampleAverageColor(source: CanvasImageSource, w: number, h: number): string {
  try {
    const c = document.createElement('canvas')
    c.width = 8
    c.height = 8
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return CHAT_DEFAULT_PLACEHOLDER_COLOR
    // Paint warm cream underneath transparent images so the placeholder harmonizes with the bubble.
    ctx.fillStyle = CHAT_DEFAULT_PLACEHOLDER_COLOR
    ctx.fillRect(0, 0, 8, 8)
    ctx.drawImage(source, 0, 0, w, h, 0, 0, 8, 8)
    const { data } = ctx.getImageData(0, 0, 8, 8)
    let r = 0, g = 0, b = 0, count = 0
    for (let i = 0; i < data.length; i += 4) {
      r += data[i]!
      g += data[i + 1]!
      b += data[i + 2]!
      count++
    }
    if (!count) return CHAT_DEFAULT_PLACEHOLDER_COLOR
    return `#${toHex(r / count)}${toHex(g / count)}${toHex(b / count)}`
  } catch {
    return CHAT_DEFAULT_PLACEHOLDER_COLOR
  }
}

interface DecodedImage {
  source: CanvasImageSource
  w: number
  h: number
  dispose: () => void
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, w: bitmap.width, h: bitmap.height, dispose: () => bitmap.close() }
    } catch {
      // Fallback for browsers that reject options or certain encoded formats.
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve({
        source: img,
        w: img.naturalWidth,
        h: img.naturalHeight,
        dispose: () => { img.src = '' },
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(words.badDecode))
    }
    img.src = url
  })
}

function fitDimensions(w: number, h: number, maxDim: number): { w: number; h: number } {
  const longest = Math.max(w, h)
  if (longest <= maxDim) return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) }
  const scale = maxDim / longest
  return {
    w: Math.max(1, Math.round(w * scale)),
    h: Math.max(1, Math.round(h * scale)),
  }
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/webp', quality))
}

function readGifDimensions(head: Uint8Array): { w: number; h: number } | null {
  if (head.length < 10) return null
  const w = head[6]! | (head[7]! << 8)
  const h = head[8]! | (head[9]! << 8)
  return w > 0 && h > 0 ? { w, h } : null
}

/** Validate and shrink an attached image before upload. */
export async function prepareChatImage(file: File): Promise<PreparedChatImage> {
  if (file.size <= 0) throw new Error(words.badDecode)
  if (file.size > CHAT_IMAGE_MAX_SOURCE_BYTES) throw new Error(words.tooLarge)

  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const kind = sniffImageKind(head)
  if (!kind) throw new Error(words.badType)

  if (kind === 'gif' && file.size <= CHAT_GIF_ANIMATED_MAX_BYTES) {
    const dims = readGifDimensions(head)
    if (!dims || dims.w > CHAT_IMAGE_GIF_MAX_DIM || dims.h > CHAT_IMAGE_GIF_MAX_DIM) {
      throw new Error(words.badDecode)
    }
    // Verify the file ends with the GIF trailer and actually decodes in the browser.
    const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 1), file.size).arrayBuffer())
    if (tail[0] !== 0x3b) throw new Error(words.badDecode)
    const decoded = await decodeImage(file)
    try {
      const color = sampleAverageColor(decoded.source, decoded.w, decoded.h)
      return {
        blob: new Blob([file], { type: 'image/gif' }),
        contentType: 'image/gif',
        w: dims.w,
        h: dims.h,
        color,
        keptAnimatedGif: true,
        convertedBigGif: false,
      }
    } finally {
      decoded.dispose()
    }
  }

  const decoded = await decodeImage(file)
  try {
    if (decoded.w < 1 || decoded.h < 1) throw new Error(words.badDecode)
    const color = sampleAverageColor(decoded.source, decoded.w, decoded.h)

    let maxDim = CHAT_IMAGE_MAX_DIM
    let best: { blob: Blob; w: number; h: number } | null = null

    for (let attempt = 0; attempt < 3; attempt++) {
      const target = fitDimensions(decoded.w, decoded.h, maxDim)
      const canvas = document.createElement('canvas')
      canvas.width = target.w
      canvas.height = target.h
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error(words.badDecode)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(decoded.source, 0, 0, target.w, target.h)

      for (const quality of WEBP_QUALITIES) {
        const blob = await canvasToWebp(canvas, quality)
        if (!blob || blob.type !== 'image/webp') {
          throw new Error(words.badDecode)
        }
        if (!best || blob.size < best.blob.size) {
          best = { blob, w: target.w, h: target.h }
        }
        if (blob.size <= CHAT_IMAGE_TARGET_BYTES) {
          canvas.width = 0
          canvas.height = 0
          return {
            blob,
            contentType: 'image/webp',
            w: target.w,
            h: target.h,
            color,
            keptAnimatedGif: false,
            convertedBigGif: kind === 'gif',
          }
        }
      }

      canvas.width = 0
      canvas.height = 0
      if (best && best.blob.size <= CHAT_IMAGE_MAX_UPLOAD_BYTES) break
      maxDim = Math.max(400, Math.round(maxDim * 0.78))
    }

    if (!best || best.blob.size > CHAT_IMAGE_MAX_UPLOAD_BYTES) {
      throw new Error(words.tooLarge)
    }

    return {
      blob: best.blob,
      contentType: 'image/webp',
      w: best.w,
      h: best.h,
      color,
      keptAnimatedGif: false,
      convertedBigGif: kind === 'gif',
    }
  } finally {
    decoded.dispose()
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = Math.round(bytes / 1024)
  return kb >= 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${kb} KB`
}
