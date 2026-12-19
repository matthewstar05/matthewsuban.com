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

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/**
 * Upload a large ImageBitmap texture (2K/4K light maps) in horizontal strips across animation frames
 * so `texImage2D` never causes a single 100–190 ms main-thread/GPU stall after arrival.
 * Falls back to `renderer.initTexture` when `createImageBitmap` cropping or WebGL 2 isn't applicable.
 */
export async function uploadTextureChunked(renderer: WebGLRenderer, t: Texture, stripHeight = 512) {
  const img = t.image as ImageBitmap | HTMLImageElement | null
  const gl = renderer.getContext()
  const isBmp = typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap
  if (!isBmp || t.flipY || !(gl instanceof WebGL2RenderingContext) || img.height <= stripHeight || img.width < 1024) {
    renderer.initTexture(t)
    return
  }
  const width = img.width
  const height = img.height
  const levels = Math.floor(Math.log2(Math.max(width, height))) + 1
  const internalFormat = t.colorSpace === 'srgb' ? gl.SRGB8_ALPHA8 : gl.RGBA8
  const glTex = gl.createTexture()
  if (!glTex) {
    renderer.initTexture(t)
    return
  }

  const prevActive = gl.getParameter(gl.ACTIVE_TEXTURE) as number
  const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null
  const prevFlip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean
  const prevPremult = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) as boolean
  const restore = () => {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, prevFlip)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, prevPremult)
    gl.activeTexture(prevActive)
    gl.bindTexture(gl.TEXTURE_2D, prevTex)
  }

  try {
    gl.bindTexture(gl.TEXTURE_2D, glTex)
    gl.texStorage2D(gl.TEXTURE_2D, levels, internalFormat, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    const anisoExt = renderer.extensions.get('EXT_texture_filter_anisotropic') as { TEXTURE_MAX_ANISOTROPY_EXT: number } | null
    if (anisoExt && t.anisotropy > 1) {
      gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(t.anisotropy, renderer.capabilities.getMaxAnisotropy()))
    }
    restore()

    for (let y = 0; y < height; y += stripHeight) {
      const h = Math.min(stripHeight, height - y)
      const sub = await createImageBitmap(img, 0, y, width, h)
      const activeNow = gl.getParameter(gl.ACTIVE_TEXTURE) as number
      const texNow = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null
      const flipNow = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean
      const premultNow = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) as boolean
      gl.bindTexture(gl.TEXTURE_2D, glTex)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, sub)
      sub.close()
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipNow)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultNow)
      gl.activeTexture(activeNow)
      gl.bindTexture(gl.TEXTURE_2D, texNow)
      await nextFrame()
    }

    const activeEnd = gl.getParameter(gl.ACTIVE_TEXTURE) as number
    const texEnd = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null
    gl.bindTexture(gl.TEXTURE_2D, glTex)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.activeTexture(activeEnd)
    gl.bindTexture(gl.TEXTURE_2D, texEnd)

    const extTex = t as Texture & { isExternalTexture?: boolean; sourceTexture?: WebGLTexture | null }
    extTex.isExternalTexture = true
    extTex.sourceTexture = glTex
    t.onUpdate = null
    t.addEventListener('dispose', () => {
      gl.deleteTexture(glTex)
    })
    img.close()
  } catch {
    gl.deleteTexture(glTex)
    restore()
    renderer.initTexture(t)
  }
}
