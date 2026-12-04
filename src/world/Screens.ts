import { CanvasTexture, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Texture, TextureLoader } from 'three'
import { G } from '../core/globals'
import { creative } from '../content'
import { CrtScreen } from './CrtScreen'
import type { Island } from './Island'

/**
 * The arcade's screen, measured on the loaded cabinet (axes of `Slot_arcade`: x out of the screen, y up,
 * z across). The black frame strips' front faces stand 3 mm (top, bottom) and 7.5 mm (sides) proud of the
 * slot and leave 0.56 x 0.4475 m clear, centred 3.75 mm below it. Their inner bevels catch the bake's glow
 * from the lit box behind the screen and read as a bright rim, so the picture sits in front of them, level
 * with the strips' faces, and overlaps the strips by 1.5-3 mm so no bevel shows from any angle.
 */
const ARCADE = { w: 0.563, h: 0.4535, y: -0.00375, out: 0.009, visibleAspect: 0.56 / 0.4475 }

/**
 * Pictures on the island: the arcade cabinet cycles game screenshots on a little CRT, the polaroids on the
 * tree show Matthew's photos (or little painted landscapes until there are some).
 * `calm` (reduced motion, or the low tier) keeps the CRT still; `setCalm` changes it later (settings).
 */
export function addScreens(island: Island, { calm = false } = {}) {
  const arcade = island.slots.get('arcade')
  const shots = creative.games.list.flatMap((g) => g.screenshots)
  let arcadeCrt: CrtScreen | null = null
  if (arcade && shots.length) {
    const crt = (arcadeCrt = new CrtScreen(ARCADE.visibleAspect, calm))
    const geo = new PlaneGeometry(ARCADE.w, ARCADE.h)
    geo.translate(0, ARCADE.y, 0)
    geo.rotateY(Math.PI / 2)
    geo.translate(ARCADE.out, 0, 0)
    const m = new Mesh(geo, crt.material)
    m.userData.hotspot = 'games'
    arcade.add(m)

    // Load one screenshot at a time and fade to it once it's ready. The picture that was fading out last
    // time is off the screen then, so free its GPU memory (the old loop leaked a texture every 4 s).
    const loader = new TextureLoader()
    let i = 0, busy = false
    const next = () => {
      if (busy || document.hidden) return
      busy = true
      loader.load(shots[i], (t) => {
        t.colorSpace = SRGBColorSpace
        const u = crt.material.uniforms
        const old = u.uA.value as Texture | null
        crt.show(t, 900, () => { busy = false })
        if (old && old !== u.uA.value && old !== u.uB.value) old.dispose()
      }, undefined, () => { busy = false })
      i = (i + 1) % shots.length
    }
    next()
    if (shots.length > 1) setInterval(next, 4200)
  }

  const photos = creative.photography.photos
  for (let i = 0; i < 8; i++) {
    const slot = island.slots.get(`photo_${i}`)
    if (!slot) break
    const tex: Texture = photos.length
      ? new TextureLoader().load(photos[i % photos.length].src, (t) => { t.colorSpace = SRGBColorSpace })
      : paintedLandscape(i)
    const m = new Mesh(new PlaneGeometry(0.31, 0.29), picture(tex))
    m.userData.hotspot = 'photography'
    slot.add(m)
  }
  return { setCalm: (on: boolean) => arcadeCrt?.setCalm(on) }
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
