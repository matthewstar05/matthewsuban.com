import {
  HalfFloatType, LoadingManager, PerspectiveCamera, Raycaster, Scene, Texture, TextureLoader, Timer, Vector2, Vector3,
  WebGLRenderer,
} from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  BloomEffect, BrightnessContrastEffect, EffectComposer, EffectPass, HueSaturationEffect, RenderPass, VignetteEffect,
} from 'postprocessing'
import gsap from 'gsap'
import { G } from './globals'
import { detectQuality, type Quality } from './quality'
import { DayNight } from '../world/DayNight'
import { Sky } from '../world/Sky'
import { Clouds } from '../world/Clouds'
import { Island } from '../world/Island'
import { Water } from '../world/Water'
import { Grass } from '../world/Grass'
import { Foliage } from '../world/Foliage'
import { Flora } from '../world/Flora'
import { LightProbe } from '../world/LightProbe'
import { Particles } from '../world/Particles'
import { WarmGradeEffect } from './WarmGrade'
// Imported rather than served from public/, so Vite gives each file a content hash in its name:
// a re-baked island gets new URLs and long-lived caches never serve a stale one.
import islandUrl from '../assets/island/island.glb?url'
import lightmapDayUrl from '../assets/island/lightmap_day.webp?url'
import lightmapNightUrl from '../assets/island/lightmap_night.webp?url'
import meta from '../assets/island/island-meta.json'

export interface System { update(t: number, dt: number): void }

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
  /** pointer in NDC (null when it left the canvas) and its last hit on the ground, island-local */
  ndc: Vector2 | null = null
  groundHit: Vector3 | null = null
  /** hotspot under the pointer (closest hit wins, so hills and houses occlude what's behind them) */
  hoverId: string | null = null
  tweening = false
  private ray = new Raycaster()
  private pointerMoved = false
  private pickables: import('three').Object3D[] = []
  private frameNo = 0
  systems: System[] = []
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  private lastInput = performance.now()
  private overviewPos = new Vector3(31, 19, 31)
  private overviewLook = new Vector3(0, 0.5, 0)
  paused = false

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
    addEventListener('pointerdown', () => (this.lastInput = performance.now()))
    addEventListener('wheel', () => (this.lastInput = performance.now()), { passive: true })
    canvas.addEventListener('pointermove', (e) => {
      this.ndc = (this.ndc ?? new Vector2()).set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
      this.pointerMoved = true
    })
    canvas.addEventListener('pointerleave', () => { this.ndc = null; this.pointerMoved = true })
  }

  async load(onProgress: (p: number, label: string) => void) {
    const mgr = new LoadingManager()
    let frac = 0
    mgr.onProgress = (_u, loaded, total) => { frac = loaded / total; onProgress(frac * 0.8, 'gathering the wind') }
    const gltfLoader = new GLTFLoader(mgr).setMeshoptDecoder(MeshoptDecoder)
    const tex = new TextureLoader(mgr)
    const [gltf, day, night] = await Promise.all([
      gltfLoader.loadAsync(islandUrl) as Promise<GLTF>,
      tex.loadAsync(lightmapDayUrl) as Promise<Texture>,
      tex.loadAsync(lightmapNightUrl) as Promise<Texture>,
    ])
    G.uSunDir.value.fromArray(meta.sunDir).normalize()
    G.uMoonDir.value.fromArray(meta.moonDir).normalize()
    this.dayNight.apply()

    this.sky = new Sky()
    this.clouds = new Clouds(this.q.tier)
    this.island = new Island(gltf, day, night, this.renderer.capabilities.getMaxAnisotropy())
    this.scene.add(this.sky.mesh, this.clouds.group, this.island.group)
    this.water = new Water(this.island.water)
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
      grove: this.island.canopies.filter((c) => c.tree === 'grove'),
      pond: pond ? pond.getWorldPosition(new Vector3()).add(new Vector3(0, 0.4, 0)) : undefined,
    })
    this.island.group.add(this.particles.group)
    console.info(`[island] grass ${this.grass.count} clumps · leaves ${this.foliage.leafCount} · limbs ${this.foliage.limbTris} tris`)
    this.pickables = [...this.island.grounds, ...[...this.island.hotspots.values()].flatMap((h) => h.meshes)]
    const ov = this.island.views.get('overview')
    if (ov) { this.overviewPos.copy(ov.pos); this.overviewLook.copy(ov.look) }
    this.setupPost()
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

  /** Fly from below the clouds up to the overview. */
  intro(done?: () => void) {
    const p = this.overviewPos, l = this.overviewLook
    if (this.reducedMotion) {
      this.camera.position.copy(p); this.controls.target.copy(l); this.controls.enabled = true; done?.(); return
    }
    this.openLimits()
    this.tweening = true
    this.camera.position.set(p.x * 1.9, -48, p.z * 1.9)
    this.controls.target.set(0, -14, 0)
    gsap.to(this.camera.position, { x: p.x, y: p.y, z: p.z, duration: 5.2, ease: 'power3.inOut' })
    gsap.to(this.controls.target, {
      x: l.x, y: l.y, z: l.z, duration: 5.2, ease: 'power3.inOut',
      onComplete: () => {
        this.tweening = false
        this.controls.enabled = true
        this.setOrbitLimits(false)
        this.lastInput = performance.now()
        done?.()
      },
    })
  }

  /** Tween the camera to a named view (or back to the overview). */
  flyTo(id: string | null, done?: () => void) {
    this.inView = !!id
    let pos = this.overviewPos, look = this.overviewLook
    if (id) {
      const v = this.island.views.get(id)
      if (!v) return
      pos = v.pos.clone().add(this.island.group.position); look = v.look.clone().add(this.island.group.position)
    }
    const narrow = innerWidth < 760
    if (id && !narrow) {
      // a little more breathing room than the Blender framing, then shift left so the panel doesn't cover the subject
      pos = look.clone().addScaledVector(new Vector3().subVectors(pos, look), 1.3)
      const dir = new Vector3().subVectors(look, pos)
      const right = new Vector3().crossVectors(dir, this.camera.up).normalize()
      const shift = dir.length() * 0.16
      look = look.clone().addScaledVector(right, shift)
      pos = pos.clone().addScaledVector(right, shift)
    }
    if (id && narrow) {
      // phone: back off a little and lift the subject above the bottom sheet
      const dir = new Vector3().subVectors(pos, look)
      pos = look.clone().addScaledVector(dir, 1.35)
      look = look.clone().add(new Vector3(0, -dir.length() * 0.22, 0))
    }
    this.controls.enabled = false
    this.controls.autoRotate = false
    this.tweening = true
    this.openLimits()
    const d = this.reducedMotion ? 0.01 : 2.1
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
    this.renderer.setSize(innerWidth, innerHeight)
    this.composer.setSize(innerWidth, innerHeight)
  }

  /** Raycast the ground (at most once a frame, only when something moved) and ease the push strength. */
  /** One raycast against ground + hotspots; returns the hotspot id under an NDC point (if any). */
  pick(ndc: Vector2) {
    this.ray.setFromCamera(ndc, this.camera)
    const hit = this.ray.intersectObjects(this.pickables, false)[0]
    if (!hit) return { id: null as string | null, ground: null as Vector3 | null, sky: true }
    const id = (hit.object.userData.hotspot as string | undefined) ?? null
    const ground = id ? null : this.island.group.worldToLocal(hit.point.clone())
    return { id, ground, sky: false }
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
        this.hoverId = r.id
      }
    }
    this.island.setHover(this.hoverId)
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
      this.timer.update(now)
      const raw = this.timer.getDelta()
      const dt = Math.min(raw, 1 / 20)
      const t = this.timer.getElapsed()
      this.adapt(raw)
      G.uTime.value = t
      // slow gusts: two incommensurate sines through a soft threshold
      const g = Math.sin(t * 0.13) * 0.6 + Math.sin(t * 0.31 + 1.7) * 0.4
      G.uGust.value = Math.max(0, Math.min(1, (g + 0.15) * 1.1))
      this.dayNight.update()
      if (this.controls.enabled) {
        this.controls.autoRotate = !this.reducedMotion && !this.inView && performance.now() - this.lastInput > 9000
      }
      this.controls.update(dt)
      this.island.update(t, dt)
      this.updatePointer(dt)
      this.grass.update(this.camera, this.island.group.position.y, this.groundHit, dt)
      this.particles.update(this.renderer.getPixelRatio())
      this.clouds.update(dt)
      for (const s of this.systems) s.update(t, dt)
      this.composer.render(dt)
    }
    requestAnimationFrame(loop)
  }
}

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
