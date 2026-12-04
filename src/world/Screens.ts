import { CanvasTexture, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Texture, TextureLoader } from 'three'
import { G } from '../core/globals'
import { creative } from '../content'
import type { Island } from './Island'

/**
 * Pictures on the island: the arcade cabinet cycles game screenshots, the polaroids on the tree show
 * Matthew's photos (or little painted landscapes until there are some).
 */
export function addScreens(island: Island) {
  const arcade = island.slots.get('arcade')
  const shots = creative.games.list.flatMap((g) => g.screenshots)
  if (arcade && shots.length) {
    const loader = new TextureLoader()
    const load = (src: string) => loader.load(src, (t) => { t.colorSpace = SRGBColorSpace })
    const mat = picture(load(shots[0]), 1.0)
    mat.uniforms.uB = { value: mat.uniforms.uA.value }
    mat.uniforms.uMix = { value: 0 }
    const geo = new PlaneGeometry(0.54, 0.42)
    geo.rotateY(Math.PI / 2)
    const m = new Mesh(geo, mat)
    m.userData.hotspot = 'games'
    arcade.add(m)
    let i = 0
    setInterval(() => {
      if (document.hidden) return
      i = (i + 1) % shots.length
      mat.uniforms.uA.value = mat.uniforms.uB.value
      mat.uniforms.uB.value = load(shots[i])
      mat.uniforms.uMix.value = 0
      const t0 = performance.now()
      const fade = () => {
        const k = Math.min(1, (performance.now() - t0) / 900)
        mat.uniforms.uMix.value = k
        if (k < 1) requestAnimationFrame(fade)
      }
      requestAnimationFrame(fade)
    }, 4200)
  }

  const photos = creative.photography.photos
  for (let i = 0; i < 8; i++) {
    const slot = island.slots.get(`photo_${i}`)
    if (!slot) break
    const tex: Texture = photos.length
      ? new TextureLoader().load(photos[i % photos.length].src, (t) => { t.colorSpace = SRGBColorSpace })
      : paintedLandscape(i)
    const m = new Mesh(new PlaneGeometry(0.31, 0.29), picture(tex, 0.0))
    m.userData.hotspot = 'photography'
    slot.add(m)
  }
}

/** Unlit picture that dims at night (screens keep a little glow). */
function picture(tex: Texture, glow: number) {
  return new ShaderMaterial({
    uniforms: {
      uA: { value: tex }, uB: { value: tex }, uMix: { value: 0 }, uNight: G.uNight, uGlow: { value: glow },
      uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vDist;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uA, uB; uniform float uMix, uNight, uGlow;
      uniform vec3 uFogColor; uniform float uFogNear, uFogFar;
      varying vec2 vUv; varying float vDist;
      void main(){
        vec3 c = mix(texture2D(uA, vUv).rgb, texture2D(uB, vUv).rgb, uMix);
        // scanline shimmer on the arcade screen only
        c *= 1.0 - uGlow * 0.06 * step(0.5, fract(vUv.y * 90.0));
        c *= mix(0.92, mix(0.3, 1.25, uGlow), uNight);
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
