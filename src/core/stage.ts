import { type Camera, HalfFloatType, ImageBitmapLoader, ImageLoader, type LoadingManager, type Texture, WebGLRenderer } from 'three'
import { BloomEffect, BrightnessContrastEffect, EffectComposer, EffectPass, HueSaturationEffect, VignetteEffect } from 'postprocessing'
import type { Quality } from './quality'
import { WarmGradeEffect } from './WarmGrade'

/*
 * What every page that draws a scene shares (the island, and the cottage's room, task 37): the renderer, the
 * post-processing chain and its finishing grade, the pixel budget, and how pictures reach the GPU.
 */

/**
 * The renderer on `canvas`. three r187 always requests an alpha canvas; grass and leaf edges write alpha < 1, which
 * let the page's background show through as a pale veil. Hand three an opaque context instead.
 */
export function createRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance',
  })
  if (!context) throw new Error('WebGL 2 is unavailable')
  return new WebGLRenderer({ canvas, context, antialias: false, powerPreference: 'high-performance', stencil: false })
}

/** Highest pixel ratio allowed right now: the tier's cap, and no more than the tier's pixel budget. */
export function pixelRatioCap(q: Quality) {
  return Math.max(0.6, Math.min(q.dpr, Math.sqrt(q.maxPixels / (innerWidth * innerHeight))))
}

/** The composer (half-float buffers, MSAA by tier). On dense (Retina) buffers 2x MSAA is indistinguishable from 4x and half the cost. */
export function createComposer(renderer: WebGLRenderer, q: Quality, dpr: number) {
  const msaa = dpr >= 1.4 ? Math.min(2, q.msaa) : q.msaa
  return new EffectComposer(renderer, { frameBufferType: HalfFloatType, multisampling: msaa })
}

/** Bloom, the warm grade, a touch of saturation and softer contrast, and a vignette: the look both pages finish with. */
export function finishingPass(camera: Camera, q: Quality, bloom: { threshold?: number; intensity?: number } = {}) {
  const effects = [] as any[]
  if (q.bloom) {
    effects.push(new BloomEffect({
      mipmapBlur: true, luminanceThreshold: bloom.threshold ?? 0.86, luminanceSmoothing: 0.22, intensity: bloom.intensity ?? 0.85, radius: 0.72,
    }))
  }
  effects.push(new WarmGradeEffect())
  effects.push(new HueSaturationEffect({ saturation: 0.04 }))
  effects.push(new BrightnessContrastEffect({ contrast: -0.03 }))
  effects.push(new VignetteEffect({ offset: 0.32, darkness: 0.42 }))
  return new EffectPass(camera, ...effects)
}

// Pictures for the GPU are decoded off the main thread as ImageBitmaps (an <img> decodes during its first upload,
// inside a frame: 250 ms for a 4096² light map, 100 with a bitmap). Where three's GLTFLoader doesn't trust them
// (Safari before 17, Firefox before 98: their createImageBitmap options are broken) an <img> it is.
const ua = navigator.userAgent
const safari = /^((?!chrome|android).)*safari/i.test(ua) ? Number(ua.match(/Version\/(\d+)/)?.[1] ?? 0) : Infinity
const firefox = ua.includes('Firefox') ? Number(ua.match(/Firefox\/(\d+)/)?.[1] ?? 0) : Infinity
const bitmapsWork = typeof createImageBitmap !== 'undefined' && safari >= 17 && firefox >= 98
export function loadPicture(url: string, manager?: LoadingManager): Promise<ImageBitmap | HTMLImageElement> {
  return bitmapsWork
    ? new ImageBitmapLoader(manager).setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).loadAsync(url)
    : new ImageLoader(manager).loadAsync(url)
}
/** Once a texture is on the GPU its decoded bitmap is let go (64 MB of memory for each 4096² light map otherwise). */
export function freeOnUpload(t: Texture) {
  const img = t.image as ImageBitmap | HTMLImageElement
  if (!('close' in img)) return
  t.onUpdate = () => { img.close(); t.onUpdate = null }
}
