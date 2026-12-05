import { CanvasTexture, Mesh, Object3D, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Texture, TextureLoader } from 'three'
import { G } from '../core/globals'
import { creative, workshop } from '../content'
import { CrtScreen } from './CrtScreen'
import type { Island } from './Island'

/**
 * The arcade's screen, measured on the cabinet (`blender/lib/arcade.py`; axes of `Slot_arcade`: x out of the
 * screen, y up the raked face, z across). The black bezel leaves a 4:3 opening, 0.48 x 0.36 m, centred on
 * the slot; its front stands 20 mm proud and a dark backing sits 3 mm out. The picture sits 8 mm out, inside
 * the opening, and runs 1.5 mm under the bezel on every side so no edge shows from any angle.
 */
const ARCADE = { w: 0.483, h: 0.363, y: 0, out: 0.008, visibleAspect: 4 / 3 }

/**
 * The workshop computer's screen (`blender/lib/workshop_interior.py`, `Slot_workshop`, same axes). The
 * monitor's bezel leaves a 4:3 opening, 0.36 x 0.27 m, centred on the slot; its front stands 17.5 mm out
 * and a dark backing 3 mm out. The picture sits 8 mm out and runs 1.5 mm under the bezel on every side.
 */
const WORKSHOP = { w: 0.363, h: 0.273, y: 0, out: 0.008, visibleAspect: 4 / 3 }

type ScreenSize = typeof ARCADE

/** A CRT on a slot, sized to its opening; `hotspot` makes it part of that place for hover and clicks. */
function crtOn(slot: Object3D, size: ScreenSize, hotspot: string, calm: boolean) {
  const crt = new CrtScreen(size.visibleAspect, calm)
  const geo = new PlaneGeometry(size.w, size.h)
  geo.translate(0, size.y, 0)
  geo.rotateY(Math.PI / 2)
  geo.translate(size.out, 0, 0)
  const m = new Mesh(geo, crt.material)
  m.userData.hotspot = hotspot
  slot.add(m)
  return crt
}

/**
 * Show `urls` on the CRT, one at a time, fading to each once it's loaded (every `ms` when there's more than
 * one). The picture that was fading out last time is off the screen then, so free its GPU memory.
 */
function cycle(crt: CrtScreen, urls: string[], ms = 4200) {
  const loader = new TextureLoader()
  let i = 0, busy = false
  const next = () => {
    if (busy || document.hidden) return
    busy = true
    loader.load(urls[i], (t) => {
      t.colorSpace = SRGBColorSpace
      fit(t, 768)
      const u = crt.material.uniforms
      const old = u.uA.value as Texture | null
      crt.show(t, 900, () => { busy = false })
      if (old && old !== u.uA.value && old !== u.uB.value) old.dispose()
    }, undefined, () => { busy = false })
    i = (i + 1) % urls.length
  }
  // the first picture waits for a quiet moment: it isn't part of the first load (a quarter MB on a phone)
  const start = () => { next(); if (urls.length > 1) setInterval(next, ms) }
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2500 })
  else setTimeout(start, 1000)
}

/**
 * Pictures on the island: the arcade cabinet cycles game screenshots on a little CRT, the workshop computer
 * shows `workshop.screen` on another, and the polaroids on the tree show Matthew's photos (or little painted
 * landscapes until there are some).
 * `calm` (reduced motion, or the low tier) keeps the CRTs still; `setCalm` changes it later (settings).
 */
export function addScreens(island: Island, { calm = false } = {}) {
  const crts: CrtScreen[] = []
  const arcade = island.slots.get('arcade')
  const shots = creative.games.list.flatMap((g) => g.screenshots)
  if (arcade && shots.length) {
    const crt = crtOn(arcade, ARCADE, 'games', calm)
    crts.push(crt)
    cycle(crt, shots)
  }
  const desk = island.slots.get('workshop')
  const screen = ([] as string[]).concat(workshop.screen).filter(Boolean)
  if (desk && screen.length) {
    const crt = crtOn(desk, WORKSHOP, 'projects', calm)
    crts.push(crt)
    cycle(crt, screen, 6000)
  }

  const photos = creative.photography.photos
  for (let i = 0; i < 8; i++) {
    const slot = island.slots.get(`photo_${i}`)
    if (!slot) break
    const tex: Texture = photos.length
      ? new TextureLoader().load(photos[i % photos.length].src, (t) => { t.colorSpace = SRGBColorSpace; fit(t, 512) })
      : paintedLandscape(i)
    const m = new Mesh(new PlaneGeometry(0.31, 0.29), picture(tex))
    m.userData.hotspot = 'photography'
    slot.add(m)
  }
  return { setCalm: (on: boolean) => crts.forEach((c) => c.setCalm(on)) }
}

/**
 * Shrink a loaded picture to at most `max` pixels wide before it goes to the GPU. The screens are half a metre
 * across: a 1600 px screenshot took 8 MB of GPU memory and its upload stalled a frame; 768 px is as sharp up close.
 */
function fit(t: Texture, max: number) {
  const img = t.image as HTMLImageElement | undefined
  if (!img?.width || img.width <= max) return
  const c = document.createElement('canvas')
  c.width = max
  c.height = Math.round((img.height * max) / img.width)
  const g = c.getContext('2d')
  if (!g) return
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, c.width, c.height)
  t.image = c
}

/** Unlit picture that dims at night, like a print under the night light. */
function picture(tex: Texture) {
  return new ShaderMaterial({
    uniforms: {
      uMap: { value: tex }, uNight: G.uNight,
      uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vDist;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uNight;
      uniform vec3 uFogColor; uniform float uFogNear, uFogFar;
      varying vec2 vUv; varying float vDist;
      void main(){
        vec3 c = texture2D(uMap, vUv).rgb * mix(0.92, 0.3, uNight);
        c = mix(c, uFogColor, smoothstep(uFogNear, uFogFar, vDist));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}

/** A tiny pastel landscape in the style of the island: sky, sun, two hill bands, maybe the sea. */
function paintedLandscape(seed: number) {
  const c = document.createElement('canvas')
  c.width = 128; c.height = 120
  const g = c.getContext('2d')!
  const skies = [['#f9c9a8', '#fbe7c6'], ['#a9cbea', '#f4e4d0'], ['#c9b8f0', '#fcd9c4'], ['#8fc3d8', '#e8f1e0'], ['#f4a3a8', '#ffe6b8']]
  const lands = [['#9cc98a', '#7aae62'], ['#b7cf8a', '#86a86a'], ['#a3c9c2', '#6f9f98'], ['#d9c49a', '#a7b97a'], ['#9fbfd6', '#7aa49a']]
  const [s0, s1] = skies[seed % skies.length]
  const [l0, l1] = lands[(seed * 3 + 1) % lands.length]
  const sky = g.createLinearGradient(0, 0, 0, 120)
  sky.addColorStop(0, s0); sky.addColorStop(1, s1)
  g.fillStyle = sky; g.fillRect(0, 0, 128, 120)
  g.fillStyle = 'rgba(255,248,230,0.95)'
  g.beginPath(); g.arc(30 + seed * 17 % 70, 38 + (seed * 11) % 18, 11, 0, Math.PI * 2); g.fill()
  const hill = (y: number, amp: number, col: string, ph: number) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, 120)
    for (let x = 0; x <= 128; x += 8) g.lineTo(x, y - Math.sin(x * 0.05 + ph) * amp - Math.sin(x * 0.11 + ph * 2) * amp * 0.4)
    g.lineTo(128, 120); g.closePath(); g.fill()
  }
  hill(78, 10, l0, seed)
  hill(96, 7, l1, seed + 2)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}
