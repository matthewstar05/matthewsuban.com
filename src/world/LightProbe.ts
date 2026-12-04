import type { Texture } from 'three'

/**
 * CPU copy of the day lightmap at reduced size, so scatter code can ask "how lit is the ground here?"
 * and skip spots hidden under props (rocks, the plaza, buildings) instead of growing black grass there.
 */
export class LightProbe {
  private data: Uint8ClampedArray | null = null
  private w = 0
  private h = 0

  constructor(tex: Texture, size = 1024) {
    const img = tex.image as CanvasImageSource & { width: number; height: number }
    if (!img || !img.width) return
    const c = document.createElement('canvas')
    c.width = this.w = Math.min(size, img.width)
    c.height = this.h = Math.min(size, img.height)
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.drawImage(img, 0, 0, this.w, this.h)
    this.data = ctx.getImageData(0, 0, this.w, this.h).data
  }

  /** linear luminance of the baked light at a lightmap UV (glTF convention: v down, flipY off) */
  luma(u: number, v: number): number {
    if (!this.data) return 1
    const x = Math.min(this.w - 1, Math.max(0, Math.floor(u * this.w)))
    const y = Math.min(this.h - 1, Math.max(0, Math.floor(v * this.h)))
    const i = (y * this.w + x) * 4
    const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
    return 0.2126 * lin(this.data[i]) + 0.7152 * lin(this.data[i + 1]) + 0.0722 * lin(this.data[i + 2])
  }

  /** baked light divided by the surface's albedo: ~1 in open sun, near 0 under a prop */
  exposure(u: number, v: number, r: number, g: number, b: number) {
    const a = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return this.luma(u, v) / Math.max(a, 0.03)
  }
}
