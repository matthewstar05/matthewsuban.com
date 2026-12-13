import {
  BufferAttribute, BufferGeometry, CanvasTexture, Group, Matrix4, Mesh, Object3D, PlaneGeometry, ShaderMaterial, SRGBColorSpace,
  Texture, TextureLoader, Vector3,
} from 'three'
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
 * The arcade's attract screen (task 78): its title, a frame for each minigame and the visitor's bests, drawn on
 * canvases by a module loaded at a quiet moment, taking turns like the workshop's pictures.
 */
function attract(crt: CrtScreen, ms = 3600) {
  const start = () => void import('./arcadeAttract').then(({ attractFrames }) => {
    const textures = attractFrames().map((c) => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t })
    let i = 0, busy = false
    const next = () => {
      if (busy || document.hidden) return
      busy = true
      crt.show(textures[i], 900, () => { busy = false })
      i = (i + 1) % textures.length
    }
    next()
    if (textures.length > 1) setInterval(next, ms)
  }).catch(() => { /* the cabinet's screen just stays dark */ })
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 3000 })
  else setTimeout(start, 1200)
}

/**
 * Pictures on the island: the arcade cabinet plays its attract screen on a little CRT, the workshop computer
 * shows `workshop.screen` on another, and the polaroids on the tree show Matthew's photos (or little painted
 * landscapes until there are some).
 * `calm` (reduced motion, or the low tier) keeps the CRTs still; `setCalm` changes it later (settings).
 */
export function addScreens(island: Island, { calm = false } = {}) {
  const crts: CrtScreen[] = []
  const arcade = island.slots.get('arcade')
  if (arcade) {
    const crt = crtOn(arcade, ARCADE, 'games', calm)
    crts.push(crt)
    attract(crt)
  }
  const desk = island.slots.get('workshop')
  const screen = ([] as string[]).concat(workshop.screen).filter(Boolean)
  if (desk && screen.length) {
    const crt = crtOn(desk, WORKSHOP, 'projects', calm)
    crts.push(crt)
    cycle(crt, screen, 6000)
  }

  const polaroids = addPolaroids(island)
  return { setCalm: (on: boolean) => crts.forEach((c) => c.setCalm(on)), polaroids }
}

/** Square picture area of each tree polaroid on `Slot_photo_<n>` (center-cropped `cover`, never stretched). */
const PHOTO = { w: 0.32, h: 0.32 }
/**
 * What belongs to one polaroid, in its slot's frame: the card, its picture area, corners and tape (not its peg,
 * which stays on the string). Measured on `blender/lib/props.py` `charms()`: the card is 0.42 x 0.5 m and hangs
 * from 0.21 above the slot; the peg starts at 0.17 and its centre is 0.23 up.
 */
const CARD = { x: 0.24, yMin: -0.32, yMax: 0.2, z: 0.08 }

/**
 * The polaroids on the tree, each its own thing (task 14): one per photo in `creative.photography.photos`
 * (painted landscapes until there are some). Each polaroid is cut out of the baked garland at load, keeping its
 * baked light, and gets its own hotspot `photo:<n>` that also lights up with the whole charm ('photography').
 * `update` lifts the polaroid under the pointer toward you.
 */
function addPolaroids(island: Island) {
  const photos = creative.photography.photos
  const charm = island.hotspots.get('photography')
  island.group.updateMatrixWorld(true)
  const lifts: { group: Group; amount: number; pivot: Vector3; out: Vector3; id: string }[] = []
  const meshes: Mesh[] = []
  const planes: { plane: Mesh; uvAttr: BufferAttribute; baseUv: Float32Array; loadedUrl: string; tex: Texture | null }[] = []
  const loader = new TextureLoader()
  // the slots run from the right-hand branch to the left as you face the tree: the first photo goes on the left
  const slots: Object3D[] = []
  for (let k = 0; island.slots.has(`photo_${k}`); k++) slots.unshift(island.slots.get(`photo_${k}`)!)
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]
    const p = photos[i]
    const plane = new Mesh(new PlaneGeometry(PHOTO.w, PHOTO.h), picture(paintedLandscape(i)))
    const uvAttr = plane.geometry.getAttribute('uv') as BufferAttribute
    const baseUv = new Float32Array(uvAttr.array as Float32Array)
    coverPolaroid(uvAttr, baseUv, 128, 120)
    plane.userData.hotspot = 'photography'
    if (!p || !charm) { slot.add(plane); continue }   // a painted stand-in stays part of the charm

    const id = `photo:${i}`
    const space = charm.meshes[0].parent!
    const toSpace = new Matrix4().copy(space.matrixWorld).invert()
    const group = new Group()
    space.add(group)
    const parts: Mesh[] = [], materials: ShaderMaterial[] = []
    for (const m of charm.meshes) {
      if (m.name.endsWith('_Glow')) continue
      const toSlot = new Matrix4().copy(slot.matrixWorld).invert().multiply(m.matrixWorld)
      const cut = carve(m.geometry, (c) => {
        c.applyMatrix4(toSlot)
        return Math.abs(c.x) < CARD.x && c.y > CARD.yMin && c.y < CARD.yMax && Math.abs(c.z) < CARD.z
      })
      if (!cut) continue
      m.geometry = cut.rest
      // its own copy of the baked material (sharing everything but the hover), so it lights up alone
      const base = m.material as ShaderMaterial
      const mat = base.clone()
      for (const [k, u] of Object.entries(base.uniforms)) if (k !== 'uHover') mat.uniforms[k] = u
      mat.uniforms.uHover = { value: 0 }
      const part = new Mesh(cut.taken, mat)
      new Matrix4().copy(toSpace).multiply(m.matrixWorld).decompose(part.position, part.quaternion, part.scale)
      part.userData.hotspot = id
      group.add(part)
      parts.push(part)
      materials.push(mat)
    }
    // the picture, on a stand-in for the slot inside the same group, so it lifts with its card
    const holder = new Object3D()
    new Matrix4().copy(toSpace).multiply(slot.matrixWorld).decompose(holder.position, holder.quaternion, holder.scale)
    holder.updateMatrix()
    group.add(holder)
    holder.add(plane)
    plane.userData.hotspot = id
    const slotEntry = { plane, uvAttr, baseUv, loadedUrl: p.thumb ?? p.src, tex: null as Texture | null }
    planes.push(slotEntry)
    loader.load(slotEntry.loadedUrl, (t) => {
      t.colorSpace = SRGBColorSpace
      const img = t.image as HTMLImageElement | undefined
      if (img?.width && img?.height) coverPolaroid(uvAttr, baseUv, img.width, img.height)
      fit(t, 512)
      slotEntry.tex = t
      ;(plane.material as ShaderMaterial).uniforms.uMap.value = t
    })
    parts.push(plane)
    materials.push(plane.material as ShaderMaterial)
    const center = island.group.worldToLocal(slot.getWorldPosition(new Vector3()))
    island.hotspots.set(id, { id, meshes: parts, materials, center, group: 'photography' })
    meshes.push(...parts)
    // lift toward you along the slot's "out", growing about the card's middle (in the group's space)
    lifts.push({
      group, amount: 0, id,
      pivot: new Vector3(0, -0.04, 0).applyMatrix4(holder.matrix),
      out: new Vector3(0, 0, 1).transformDirection(holder.matrix),
    })
  }
  return {
    /** what the pointer can pick: every polaroid's card and picture */
    meshes,
    update(hoverId: string | null, dt: number) {
      for (const l of lifts) {
        l.amount += ((hoverId === l.id ? 1 : 0) - l.amount) * Math.min(1, dt * 10)
        const s = 1 + 0.06 * l.amount
        l.group.scale.setScalar(s)
        l.group.position.copy(l.pivot).multiplyScalar(1 - s).addScaledVector(l.out, 0.04 * l.amount)
      }
    },
    refresh() {
      const list = creative.photography.photos
      planes.forEach((slotEntry, i) => {
        const nextUrl = list[i]?.thumb ?? list[i]?.src
        if (!nextUrl || nextUrl === slotEntry.loadedUrl || nextUrl.includes('firebasestorage.googleapis.com')) return
        slotEntry.loadedUrl = nextUrl
        loader.load(nextUrl, (t) => {
          t.colorSpace = SRGBColorSpace
          const img = t.image as HTMLImageElement | undefined
          if (img?.width && img?.height) coverPolaroid(slotEntry.uvAttr, slotEntry.baseUv, img.width, img.height)
          fit(t, 512)
          slotEntry.tex?.dispose()
          slotEntry.tex = t
          ;(slotEntry.plane.material as ShaderMaterial).uniforms.uMap.value = t
        })
      })
    },
  }
}

/** Split a non-indexed geometry: the connected pieces whose centre passes `keep` (given a scratch copy) go to `taken`. */
function carve(g: BufferGeometry, keep: (center: Vector3) => boolean) {
  const pos = g.getAttribute('position')
  const n = pos.count
  if (g.index || n % 3) return null
  // weld by position, then group triangles into connected pieces (each box, tube or extrusion is one)
  const parent = new Int32Array(n).map((_, i) => i)
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i] } return i }
  const seen = new Map<string, number>()
  for (let v = 0; v < n; v++) {
    const k = `${pos.getX(v).toFixed(4)},${pos.getY(v).toFixed(4)},${pos.getZ(v).toFixed(4)}`
    const w = seen.get(k)
    if (w === undefined) seen.set(k, v); else parent[find(v)] = find(w)
    if (v % 3) parent[find(v)] = find(v - (v % 3))
  }
  const sums = new Map<number, { c: Vector3; k: number }>()
  const tmp = new Vector3()
  for (let v = 0; v < n; v++) {
    const r = find(v)
    const e = sums.get(r) ?? { c: new Vector3(), k: 0 }
    e.c.add(tmp.fromBufferAttribute(pos, v)); e.k++
    sums.set(r, e)
  }
  const chosen = new Set<number>()
  for (const [r, e] of sums) if (keep(e.c.divideScalar(e.k).clone())) chosen.add(r)
  if (!chosen.size) return null
  const takenTris: number[] = [], restTris: number[] = []
  for (let t = 0; t < n / 3; t++) (chosen.has(find(t * 3)) ? takenTris : restTris).push(t)
  const pick = (tris: number[]) => {
    const out = new BufferGeometry()
    for (const [name, a] of Object.entries(g.attributes)) {
      const size = a.itemSize, arr = new Float32Array(tris.length * 3 * size)
      let o = 0
      for (const t of tris) for (let v = t * 3; v < t * 3 + 3; v++) for (let c = 0; c < size; c++) arr[o++] = a.getComponent(v, c)
      out.setAttribute(name, new BufferAttribute(arr, size))
    }
    out.computeBoundingSphere()
    return out
  }
  return { taken: pick(takenTris), rest: pick(restTris) }
}

/** Center-crop (`cover`) a picture into the square `PHOTO.w x PHOTO.h` frame without compounding distortion across reloads. */
function coverPolaroid(uv: BufferAttribute, baseUv: Float32Array, w: number, h: number) {
  if (!w || !h) return
  const aspect = w / h
  const box = PHOTO.w / PHOTO.h
  const sx = aspect > box ? box / aspect : 1
  const sy = aspect > box ? 1 : aspect / box
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, 0.5 + (baseUv[i * 2] - 0.5) * sx, 0.5 + (baseUv[i * 2 + 1] - 0.5) * sy)
  }
  uv.needsUpdate = true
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

/** Unlit picture gently lit by the polaroid fairy lights at night and twilight. */
function picture(tex: Texture) {
  return new ShaderMaterial({
    uniforms: {
      uMap: { value: tex }, uNight: G.uNight, uGlowLevel: G.uGlowLevel, uHover: { value: 0 },
      uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vDist;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uNight, uGlowLevel, uHover;
      uniform vec3 uFogColor; uniform float uFogNear, uFogFar;
      varying vec2 vUv; varying float vDist;
      void main(){
        vec3 warmFill = mix(vec3(1.0), vec3(1.05, 0.97, 0.87), clamp(uGlowLevel, 0.0, 1.0) * 0.45);
        vec3 c = texture2D(uMap, vUv).rgb * mix(0.96, 0.76, uNight) * warmFill * (1.0 + 0.16 * uHover);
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
