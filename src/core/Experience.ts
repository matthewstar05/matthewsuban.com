import {
  HalfFloatType, ImageBitmapLoader, ImageLoader, LoadingManager, MathUtils, type Mesh, type Object3D, PerspectiveCamera, Raycaster, Scene, Texture, Timer,
  Vector2, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  BloomEffect, BrightnessContrastEffect, EffectComposer, EffectPass, HueSaturationEffect, RenderPass, VignetteEffect,
} from 'postprocessing'
import gsap from 'gsap'
import { G } from './globals'
import { prefersReducedMotion, settings } from './settings'
import { detectQuality, type Quality } from './quality'
import { DayNight } from '../world/DayNight'
import { Sky } from '../world/Sky'
import { Clouds } from '../world/Clouds'
import { fastPick } from './FastPick'
import { Island } from '../world/Island'
import { Water } from '../world/Water'
import { Grass } from '../world/Grass'
import { Foliage } from '../world/Foliage'
import { Flora } from '../world/Flora'
import { LightProbe } from '../world/LightProbe'
import { Particles } from '../world/Particles'
import { Whirl } from '../world/Whirl'
import { WarmGradeEffect } from './WarmGrade'
import { CameraGuard } from './CameraGuard'
// Imported rather than served from public/, so Vite gives each file a content hash in its name:
// a re-baked island gets new URLs and long-lived caches never serve a stale one.
import islandUrl from '../assets/island/island.glb?url'
import lightmapDayUrl from '../assets/island/lightmap_day.webp?url'
import lightmapNightUrl from '../assets/island/lightmap_night.webp?url'
import lightmapDay2kUrl from '../assets/island/lightmap_day_2k.webp?url'
import lightmapNight2kUrl from '../assets/island/lightmap_night_2k.webp?url'
import meta from '../assets/island/island-meta.json'

// Pictures for the GPU are decoded off the main thread as ImageBitmaps (an <img> decodes during its first upload,
// inside a frame: 250 ms for a 4096² light map, 100 with a bitmap). Where three's GLTFLoader doesn't trust them
// (Safari before 17, Firefox before 98: their createImageBitmap options are broken) an <img> it is.
const ua = navigator.userAgent
const safari = /^((?!chrome|android).)*safari/i.test(ua) ? Number(ua.match(/Version\/(\d+)/)?.[1] ?? 0) : Infinity
const firefox = ua.includes('Firefox') ? Number(ua.match(/Firefox\/(\d+)/)?.[1] ?? 0) : Infinity
const bitmapsWork = typeof createImageBitmap !== 'undefined' && safari >= 17 && firefox >= 98
function loadPicture(url: string, manager?: LoadingManager): Promise<ImageBitmap | HTMLImageElement> {
  return bitmapsWork
    ? new ImageBitmapLoader(manager).setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).loadAsync(url)
    : new ImageLoader(manager).loadAsync(url)
}
/** Once a texture is on the GPU its decoded bitmap is let go (64 MB of memory for each 4096² light map otherwise). */
function freeOnUpload(t: Texture) {
  const img = t.image as ImageBitmap | HTMLImageElement
  if (!('close' in img)) return
  t.onUpdate = () => { img.close(); t.onUpdate = null }
}

export interface System { update(t: number, dt: number): void }

/** A rectangle of the screen in CSS pixels. */
export interface Rect { x: number; y: number; w: number; h: number }

const GROVE_HOTSPOTS = new Set(['photography', 'games', 'video', 'studio', 'guitar', 'viola'])

export class Experience {
  canvas: HTMLCanvasElement
  q: Quality
  renderer: WebGLRenderer
  scene = new Scene()
  camera: PerspectiveCamera
  controls: OrbitControls
  composer: EffectComposer
  timer = new Timer()
  private dpr: number
  private fpsAcc = 0
  private fpsFrames = 0
  dayNight = new DayNight()
  sky!: Sky
  clouds!: Clouds
  island!: Island
  grass!: Grass
  foliage!: Foliage
  flora!: Flora
  water!: Water
  particles!: Particles
  whirl!: Whirl
  /** pointer in NDC (null when it left the canvas) and its last hit on the ground, island-local */
  ndc: Vector2 | null = null
  groundHit: Vector3 | null = null
  /** hotspot under the pointer (closest hit wins, so hills and houses occlude what's behind them) */
  hoverId: string | null = null
  tweening = false
  /** keeps the overview camera out of the island's hills, trees and roofs */
  private guard?: CameraGuard
  private ray = new Raycaster()
  private pointerMoved = false
  private pickables: import('three').Object3D[] = []
  private viewId: string | null = null
  private overviewHotspots: string[] = []
  private groveHotspots: string[] = []
  private frameNo = 0
  systems: System[] = []
  reducedMotion = prefersReducedMotion()   // the visitor's setting, else their system's
  private introTweens: gsap.core.Tween[] = []
  private lastInput = performance.now()
  private lastStir = 0       // mouse moves over the island and key presses: activity that isn't "input" to auto-rotate
  private lastDraw = 0
  /**
   * Render a close-up at 30 fps once nobody has touched anything for two seconds (see start()). Anything that plays in
   * a view without pointer input (walk mode, a game) turns this off while it runs; so does QA's frame-time pass.
   */
  idleCap = true
  private overviewPos = new Vector3(31, 19, 31)
  private overviewLook = new Vector3(0, 0.5, 0)
  paused = false
  /** set by the last pointer: touch uses the discovery glow without pointer hover or labels */
  private touch = false
  /** where on screen (CSS px from centre) the camera's aim point appears; a lens shift, see applyLens() */
  private lens = { x: 0, y: 0 }
  private lensApplied = { x: 0, y: 0 }
  /** the island's solid parts (model + tree leaves) for keeping close-up cameras out of walls and canopies */
  private solids: Object3D[] = []
  /** the last 1.5 s frame-rate sample, and whether resolution was already as low as it goes (read and clear) */
  fpsWindow: { fps: number; atFloor: boolean } | null = null
  /** called when the browser takes the GPU away (memory pressure on phones) */
  onContextLost?: () => void

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.q = detectQuality()
    // three r187 always requests an alpha canvas; grass and leaf edges write alpha < 1, which let the page's
    // background show through as a pale veil. Hand three an opaque context instead.
    const context = canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance',
    })!
    this.renderer = new WebGLRenderer({ canvas, context, antialias: false, powerPreference: 'high-performance', stencil: false })
    this.dpr = this.dprMax()
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(innerWidth, innerHeight)
    this.camera = new PerspectiveCamera(32, innerWidth / innerHeight, 0.6, 1400)
    this.camera.position.set(60, -20, 60)
    this.controls = new OrbitControls(this.camera, canvas)
    Object.assign(this.controls, {
      enablePan: false, enableDamping: true, dampingFactor: 0.06, rotateSpeed: 0.45, zoomSpeed: 0.6,
      minDistance: 14, maxDistance: 78, minPolarAngle: 0.32, maxPolarAngle: 1.45, autoRotateSpeed: 0.22,
    })
    this.controls.target.copy(this.overviewLook)
    this.controls.enabled = false
    this.controls.addEventListener('start', () => { this.lastInput = performance.now(); document.body.classList.add('grabbing') })
    this.controls.addEventListener('end', () => document.body.classList.remove('grabbing'))

    // on dense (Retina) buffers 2x MSAA is indistinguishable from 4x and half the cost
    const msaa = this.dpr >= 1.4 ? Math.min(2, this.q.msaa) : this.q.msaa
    this.composer = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType, multisampling: msaa })
    this.composer.addPass(new RenderPass(this.scene, this.camera))

    addEventListener('resize', () => this.resize())
    addEventListener('pointerdown', (e) => { this.lastInput = performance.now(); this.touch = e.pointerType === 'touch' })
    addEventListener('wheel', () => (this.lastInput = performance.now()), { passive: true })
    canvas.addEventListener('pointermove', (e) => {
      this.touch = e.pointerType === 'touch'
      this.ndc = (this.ndc ?? new Vector2()).set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
      this.pointerMoved = true
      this.lastStir = performance.now()
    })
    addEventListener('keydown', () => (this.lastStir = performance.now()))
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.paused = true; this.onContextLost?.() })
    canvas.addEventListener('pointerleave', () => { this.ndc = null; this.pointerMoved = true })
  }

  async load(onProgress: (p: number, label: string) => void) {
    const mgr = new LoadingManager()
    let frac = 0
    mgr.onProgress = (_u, loaded, total) => { frac = loaded / total; onProgress(frac * 0.8, 'gathering the wind') }
    const gltfLoader = new GLTFLoader(mgr).setMeshoptDecoder(MeshoptDecoder)
    // the low tier gets the light maps at 2048²: a quarter of the GPU memory (22 MB each rather than 89), half the download
    const [dayUrl, nightUrl] = this.q.tier === 'low' ? [lightmapDay2kUrl, lightmapNight2kUrl] : [lightmapDayUrl, lightmapNightUrl]
    const lightmap = (url: string, manager?: LoadingManager) => loadPicture(url, manager).then((img) => {
      const t = new Texture(img)
      t.needsUpdate = true
      freeOnUpload(t)
      return t
    })
    // a visit that starts by day doesn't need the night map until dusk (or the switch): it isn't part of the first load
    const lateNight = this.dayNight.night === 0
    const [gltf, day, night] = await Promise.all([
      gltfLoader.loadAsync(islandUrl) as Promise<GLTF>,
      lightmap(dayUrl, mgr),
      lateNight ? new Texture() : lightmap(nightUrl, mgr),
    ])
    if (lateNight) {
      // fetched in a quiet moment once the intro has flown in (a phone's first load is ~1 MB lighter for it, and it doesn't
      // compete with a first section's pictures) or at the switch, whichever comes first; and put on the GPU only when
      // night comes: a daytime visit never needs those 89 MB (22 on the low tier), and the upload (~100 ms at 4096²)
      // stalls whatever frame it lands in
      let img: ImageBitmap | HTMLImageElement | null = null, wanted = false, asked = false
      const upload = () => {
        if (!img || !wanted || night.image) return
        night.image = img
        freeOnUpload(night)
        night.needsUpdate = true
        this.renderer.initTexture(night)
      }
      const fetchNight = () => {
        if (asked) return
        asked = true
        loadPicture(nightUrl).then((i) => { img = i; upload() }).catch((e) => console.warn('[island] night light map', e))
      }
      const whenQuiet = () => {
        if (asked) return
        if (this.tweening) { setTimeout(whenQuiet, 1000); return }
        if ('requestIdleCallback' in window) requestIdleCallback(fetchNight, { timeout: 3000 }); else fetchNight()
      }
      setTimeout(whenQuiet, 4000)
      this.dayNight.listeners.push((n) => { if (n) { wanted = true; fetchNight(); upload() } })
    }
    G.uSunDir.value.fromArray(meta.sunDir).normalize()
    G.uMoonDir.value.fromArray(meta.moonDir).normalize()
    this.dayNight.apply()

    this.sky = new Sky()
    this.clouds = new Clouds(this.q.tier, this.renderer)
    this.island = new Island(gltf, day, night, this.renderer.capabilities.getMaxAnisotropy())
    this.scene.add(this.sky.mesh, this.clouds.group, this.island.group)
    this.water = new Water(this.island.water)
    this.guard = new CameraGuard(this.island.group, [...this.island.canopies, ...this.island.bushes])
    onProgress(0.84, 'planting the meadow')
    await frame()
    const lm = this.island.lightmaps
    const probe = new LightProbe(lm.day)
    this.grass = new Grass(this.island.grounds, lm.day, lm.night, this.q.grassClumps, this.q.grassCards, probe)
    this.island.group.add(this.grass.group)
    onProgress(0.9, 'growing the trees')
    await frame()
    this.foliage = new Foliage(this.island.canopies, this.island.anchors, this.island.bushes, this.q.leafScale)
    this.island.group.add(this.foliage.group)
    onProgress(0.95, 'scattering wildflowers')
    await frame()
    const pond = this.island.water.find((m) => Number(m.userData.flow ?? 0) === 0)
    this.flora = new Flora(this.island.grounds, this.island.beds, pond, lm.day, lm.night, this.q.leafScale, probe)
    this.island.group.add(this.flora.group)
    this.particles = new Particles({
      lanterns: this.island.lanterns, smoke: this.island.smoke, scale: this.q.leafScale,
      grounds: this.island.grounds, space: this.island.group, reducedMotion: this.reducedMotion,
      grove: this.island.canopies.filter((c) => c.tree === 'grove'),
      pond: pond ? pond.getWorldPosition(new Vector3()).add(new Vector3(0, 0.4, 0)) : undefined,
    })
    this.island.group.add(this.particles.group)
    this.whirl = new Whirl(this.island, this.q.tier === 'low')
    console.info(`[island] grass ${this.grass.count} clumps · leaves ${this.foliage.leafCount} · limbs ${this.foliage.limbTris} tris`)
    this.pickables = [...this.island.grounds, ...[...this.island.hotspots.values()].flatMap((h) => h.meshes)]
    // the big ones (cottage, ground, workshop, tree, windmill, chess pieces) get a spatial index for hover picks
    for (const o of this.pickables) {
      const m = o as Mesh, g = m.isMesh ? m.geometry : null
      if (g && (g.index ? g.index.count : g.getAttribute('position').count) / 3 > 2000) fastPick(m)
    }
    for (const id of this.island.hotspots.keys()) {
      (GROVE_HOTSPOTS.has(id) ? this.groveHotspots : this.overviewHotspots).push(id)
    }
    this.solids = [gltf.scene, this.foliage.group]
    const ov = this.island.views.get('overview')
    if (ov) { this.overviewPos.copy(ov.pos); this.overviewLook.copy(ov.look) }
    this.setupPost()
    onProgress(0.98, 'lighting the lanterns')
    // put the light maps on the GPU behind the loader (~100 ms each at 4096²), not in the first frame (the probe and the
    // grass have read the day map's pixels by now, and the decoded copies are let go once they're uploaded)
    this.renderer.initTexture(day)
    if (!lateNight) this.renderer.initTexture(night)
    // and compile every material's shaders now (in parallel, where the browser can), not in the first frames on the
    // island. The scene draws into the composer's buffer, not the screen, so compile with that bound: its variants
    // (no tone mapping, linear output) are the ones used
    const target = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(this.composer.inputBuffer)
    const compiled = this.renderer.compileAsync(this.scene, this.camera)
    this.renderer.setRenderTarget(target)
    await compiled
    // then one frame behind the loader, which pays whatever the first frame still would: the post-processing passes'
    // shaders (not in the scene, so compileAsync can't see them), their buffers, and the smaller textures
    this.resize()
    this.composer.render(0)
    return { gltf }
  }

  private setupPost() {
    const effects = [] as any[]
    if (this.q.bloom) effects.push(new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.86, luminanceSmoothing: 0.22, intensity: 0.85, radius: 0.72 }))
    effects.push(new WarmGradeEffect())
    effects.push(new HueSaturationEffect({ saturation: 0.04 }))
    effects.push(new BrightnessContrastEffect({ contrast: -0.03 }))
    effects.push(new VignetteEffect({ offset: 0.32, darkness: 0.42 }))
    this.composer.addPass(new EffectPass(this.camera, ...effects))
  }

  add(s: System) { this.systems.push(s); return s }

  /** Fly from below the clouds up to the overview, or appear there (`play` false: reduced motion, or the intro is off). */
  intro(done?: () => void, play = !this.reducedMotion) {
    const p = this.overviewPos, l = this.overviewLook
    if (!play) {
      this.camera.position.copy(p); this.controls.target.copy(l); this.controls.enabled = true; done?.(); return
    }
    this.openLimits()
    this.tweening = true
    this.camera.position.set(p.x * 1.9, -48, p.z * 1.9)
    this.controls.target.set(0, -14, 0)
    this.introTweens = [
      gsap.to(this.camera.position, { x: p.x, y: p.y, z: p.z, duration: 5.2, ease: 'power3.inOut' }),
      gsap.to(this.controls.target, {
        x: l.x, y: l.y, z: l.z, duration: 5.2, ease: 'power3.inOut',
        onComplete: () => {
          this.introTweens = []
          this.tweening = false
          this.controls.enabled = true
          this.setOrbitLimits(false)
          this.lastInput = performance.now()
          done?.()
        },
      }),
    ]
  }

  /** Jump to the end of the intro flight, if it's playing (a tap or key press during it). */
  skipIntro() {
    const tweens = this.introTweens
    this.introTweens = []
    tweens.forEach((t) => t.progress(1))
  }

  /**
   * Tween the camera to a named view (or back to the overview). `frame` is the part of the screen left
   * uncovered by the UI on small screens; the subject is fitted into it. Without one, the desktop
   * framing applies (subject shifted left of the side panel).
   */
  flyTo(id: string | null, done?: () => void, frame?: Rect) {
    let pos = this.overviewPos, look = this.overviewLook
    if (id) {
      const v = this.island.views.get(id)
      if (!v) return
      // the island settles while the camera flies in, so aim at where the view will be once it's still
      pos = v.pos.clone(); look = v.look.clone()
    }
    this.viewId = id
    this.hoverId = null
    this.pointerMoved = true
    this.inView = !!id
    this.island.settle(!!id, this.reducedMotion)
    let lensX = 0, lensY = 0
    if (id && frame) {
      pos = this.fitInto(pos, look, frame)
      lensX = frame.x + frame.w / 2 - innerWidth / 2
      lensY = frame.y + frame.h / 2 - innerHeight / 2
    } else if (id) {
      // a little more breathing room than the Blender framing, then shift left so the panel doesn't cover the subject
      pos = look.clone().addScaledVector(new Vector3().subVectors(pos, look), 1.3)
      const dir = new Vector3().subVectors(look, pos)
      const right = new Vector3().crossVectors(dir, this.camera.up).normalize()
      const shift = dir.length() * 0.16
      look = look.clone().addScaledVector(right, shift)
      pos = pos.clone().addScaledVector(right, shift)
    }
    this.controls.enabled = false
    this.controls.autoRotate = false
    this.tweening = true
    this.openLimits()
    const d = this.reducedMotion ? 0.01 : 2.1
    gsap.to(this.lens, { x: lensX, y: lensY, duration: d, ease: 'power2.inOut', overwrite: true })
    gsap.to(this.camera.position, { x: pos.x, y: pos.y, z: pos.z, duration: d, ease: 'power2.inOut', overwrite: true })
    gsap.to(this.controls.target, {
      x: look.x, y: look.y, z: look.z, duration: d, ease: 'power2.inOut', overwrite: true,
      onComplete: () => {
        // OrbitControls reports cached angles until it reads the final camera pose.
        this.camera.position.copy(pos)
        this.controls.target.copy(look)
        this.controls.update()
        this.tweening = false
        // close-ups can still be looked around, just a little
        this.controls.enabled = true
        this.lastInput = performance.now()
        this.setOrbitLimits(!!id)
        done?.()
      },
    })
  }

  /**
   * Where to put the camera so a view's subject fits inside `frame`. The desktop view shows about 0.39 of
   * the authored distance either side of the subject and 0.37 above and below it (after its 1.3x back-off,
   * in the area left of the panel). A phone shows a bit less context than that (FIT) at the same subject
   * size relative to the frame. Backing off that far can put the camera inside a trunk or a canopy, so
   * a few tilted-up and swung-sideways directions are tried and the first clear one wins.
   */
  private fitInto(pos: Vector3, look: Vector3, frame: Rect) {
    const FIT = 0.72
    const base = new Vector3().subVectors(pos, look)
    const d0 = base.length()
    base.divideScalar(d0)
    const tanV = Math.tan(MathUtils.degToRad(this.camera.fov / 2))
    const halfW = tanV * this.camera.aspect * (frame.w / innerWidth)
    const halfH = tanV * (frame.h / innerHeight)
    const want = MathUtils.clamp(d0 * FIT * Math.max(0.39 / halfW, 0.37 / halfH), d0 * 1.1, d0 * 3.2)
    // the authored direction first, then tilted up (over walls and roofs), then swung a little to each side
    const up = new Vector3(0, 1, 0)
    let best = { dir: base, d: 0 }
    for (const [tilt, swing] of [[0, 0], [0.18, 0], [0.36, 0], [0, 0.3], [0, -0.3], [0.18, 0.3], [0.18, -0.3], [0.55, 0]]) {
      const dir = base.clone().applyAxisAngle(up, swing)
      const side = new Vector3().crossVectors(dir, up).normalize()
      dir.applyAxisAngle(side, tilt)
      if (dir.y > 0.92) continue
      // anything nearer than the authored distance is the subject itself (the desktop camera sees past it)
      this.ray.set(look, dir)
      this.ray.near = d0
      this.ray.far = want + 0.5
      const hit = this.ray.intersectObjects(this.solids, true)[0]
      const clear = hit ? hit.distance - 0.5 : want
      if (clear >= want) { best = { dir, d: want }; break }
      if (clear > best.d) best = { dir, d: clear }
    }
    this.ray.near = 0
    this.ray.far = Infinity
    return look.clone().addScaledVector(best.dir, Math.max(d0, best.d))
  }

  /** Shift the projection so the aim point lands where `lens` says (the middle of the uncovered area). */
  private applyLens() {
    const { x, y } = this.lens
    if (x === this.lensApplied.x && y === this.lensApplied.y) return
    this.lensApplied = { x, y }
    const W = innerWidth, H = innerHeight
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) this.camera.clearViewOffset()
    else this.camera.setViewOffset(W, H, -x, -y, W, H)
  }

  /** OrbitControls clamps in update() even while disabled, so tweens run with the limits off. */
  private openLimits() {
    Object.assign(this.controls, {
      minDistance: 0, maxDistance: Infinity, minPolarAngle: 0, maxPolarAngle: Math.PI,
      minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity,
    })
  }

  private setOrbitLimits(close: boolean) {
    const c = this.controls
    if (close) {
      const d = this.camera.position.distanceTo(c.target)
      c.minDistance = d * 0.7; c.maxDistance = d * 1.25
      const az = c.getAzimuthalAngle(), po = c.getPolarAngle()
      c.minAzimuthAngle = az - 0.35; c.maxAzimuthAngle = az + 0.35
      c.minPolarAngle = Math.min(po, Math.max(0.2, po - 0.25))
      c.maxPolarAngle = Math.max(po, Math.min(1.5, po + 0.2))
    } else {
      c.minDistance = 14; c.maxDistance = 78
      c.minAzimuthAngle = -Infinity; c.maxAzimuthAngle = Infinity
      c.minPolarAngle = 0.32; c.maxPolarAngle = 1.45
    }
  }

  /** The near plane follows the camera's distance to what it looks at: 0.6 m from the overview (14 m and more), closer
   *  in a close-up, so a table or an instrument the visitor zooms in on isn't sliced open by it. Depth precision stays
   *  ample: at 0.15 m it still resolves well under a millimetre across the island. */
  private fitNear() {
    const n = Math.min(0.6, Math.max(0.08, this.camera.position.distanceTo(this.controls.target) * 0.2))
    if (Math.abs(n - this.camera.near) > 1e-3) {
      this.camera.near = n
      this.camera.updateProjectionMatrix()
    }
  }

  /** true when the camera is parked at a section (no idle auto-rotate there) */
  inView = false

  /** highest pixel ratio allowed right now: the tier's cap, and no more than the tier's pixel budget */
  private dprMax() {
    return Math.max(0.6, Math.min(this.q.dpr, Math.sqrt(this.q.maxPixels / (innerWidth * innerHeight))))
  }

  resize() {
    this.dpr = Math.min(this.dpr, this.dprMax())
    this.renderer.setPixelRatio(this.dpr)
    this.camera.aspect = innerWidth / innerHeight
    this.camera.fov = innerWidth / innerHeight < 0.8 ? 44 : 32
    this.camera.updateProjectionMatrix()
    this.lensApplied = { x: NaN, y: NaN }
    this.renderer.setSize(innerWidth, innerHeight)
    this.composer.setSize(innerWidth, innerHeight)
  }

  /** The selected object still occludes other hits, while its own hit does not offer another action. */
  pick(ndc: Vector2) {
    this.ray.setFromCamera(ndc, this.camera)
    const hit = this.ray.intersectObjects(this.pickables, false)[0]
    if (!hit) return { id: null, ground: null, sky: true, selected: false }
    const id = (hit.object.userData.hotspot as string | undefined) ?? null
    const ground = id ? null : this.island.group.worldToLocal(hit.point.clone())
    const selected = id !== null && id === this.viewId
    return { id: selected ? null : id, ground, sky: false, selected }
  }

  private updatePointer(dt: number) {
    this.frameNo++
    // the camera moves under a still pointer too (tweens, auto-rotate, damping): re-pick every few frames
    if (this.pointerMoved || this.frameNo % 3 === 0) {
      this.pointerMoved = false
      this.groundHit = null
      this.hoverId = null
      if (this.ndc && !this.tweening) {
        const r = this.pick(this.ndc)
        this.groundHit = r.ground
        this.hoverId = this.touch ? null : r.id
      }
    }
    const candidates = this.viewId === 'creative' ? this.groveHotspots : this.viewId === null ? this.overviewHotspots : null
    // Give one place a brief, gentle lift at a time. These cues never open a label or play a sound.
    const idle = (performance.now() - this.lastInput) / 1000 - 1.2
    const phase = idle % 3.4
    const showCue = candidates?.length && settings.hints && !this.reducedMotion &&
      this.controls.enabled && !this.hoverId && idle >= 0 && phase < 1.6
    const cue = showCue && candidates ? candidates[Math.floor(idle / 3.4) % candidates.length] : null
    const strength = cue ? 0.22 * Math.sin(Math.PI * phase / 1.6) ** 2 : 0
    this.island.setHover(this.hoverId, cue, strength)
    const target = this.groundHit ? 1 : 0
    G.uPointerStrength.value += (target - G.uPointerStrength.value) * Math.min(1, dt * 2.5)
    // glide the push centre after the cursor instead of snapping to it
    if (this.groundHit) G.uPointer.value.lerp(this.groundHit, G.uPointerStrength.value < 0.05 ? 1 : Math.min(1, dt * 9))
  }

  /** Adaptive resolution: trade pixels for frame rate, then creep back up when there's headroom. */
  private adapt(rawDt: number) {
    this.fpsAcc += rawDt
    this.fpsFrames++
    if (this.fpsAcc < 1.5) return
    const fps = this.fpsFrames / this.fpsAcc
    this.fpsAcc = 0
    this.fpsFrames = 0
    const min = this.q.tier === 'low' ? 0.75 : 1.0
    this.fpsWindow = { fps, atFloor: this.dpr <= min + 0.01 }
    let next = this.dpr
    if (fps < 50) next = Math.max(min, this.dpr - (fps < 35 ? 0.25 : 0.12))
    else if (fps > 58.5 && this.dpr < this.dprMax()) next = Math.min(this.dprMax(), this.dpr + 0.08)
    if (Math.abs(next - this.dpr) > 0.01) {
      this.dpr = next
      this.renderer.setPixelRatio(next)
      this.composer.setSize(innerWidth, innerHeight)
    }
  }

  start() {
    this.resize()
    const loop = (now: number) => {
      requestAnimationFrame(loop)
      if (this.paused || document.hidden) return
      // in a close-up nobody has touched for two seconds, the island behind the panel needs only 30 frames a second:
      // half the GPU work (and battery) while someone reads. Those slower frames stay out of the resolution adapter
      const resting = this.idleCap && this.inView && !this.tweening && now - Math.max(this.lastInput, this.lastStir) > 2000
      if (resting && now - this.lastDraw < 1000 / 30 - 4) return
      this.lastDraw = now
      this.timer.update(now)
      const raw = this.timer.getDelta()
      const dt = Math.min(raw, 1 / 20)
      const t = this.timer.getElapsed()
      if (resting) { this.fpsAcc = 0; this.fpsFrames = 0 } else this.adapt(raw)
      G.uTime.value = t
      // slow gusts: two incommensurate sines through a soft threshold
      const g = Math.sin(t * 0.13) * 0.6 + Math.sin(t * 0.31 + 1.7) * 0.4
      G.uGust.value = Math.max(0, Math.min(1, (g + 0.15) * 1.1))
      this.dayNight.update()
      if (this.controls.enabled) {
        this.controls.autoRotate = !this.reducedMotion && !this.inView && performance.now() - this.lastInput > 9000
      }
      this.controls.update(dt)
      if (this.guard && this.controls.enabled && !this.inView && !this.tweening) {
        this.guard.apply(this.camera.position, this.controls.target, this.island.group.position.y, this.controls.maxDistance)
      }
      this.applyLens()
      this.fitNear()
      this.island.update(t, dt)
      this.updatePointer(dt)
      this.grass.update(this.camera, this.island.group.position.y, this.groundHit, dt)
      this.particles.update(this.renderer.getPixelRatio(), t, this.reducedMotion)
      this.whirl.update(this.renderer.getPixelRatio(), dt)
      this.clouds.update(dt, this.camera)
      for (const s of this.systems) s.update(t, dt)
      this.composer.render(dt)
    }
    requestAnimationFrame(loop)
  }
}

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
