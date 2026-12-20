import {
  ACESFilmicToneMapping, AmbientLight, BackSide, Box3, CanvasTexture, Color, CylinderGeometry, DirectionalLight,
  Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, type Texture, type ToneMapping, Vector3, Vector4, type WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  buildHeroBottle, HERO_BOTTLE_IDS, HERO_BOTTLES, isHeroBottle, type HeroBottleHandle, type HeroBottleId,
} from './bottleHeroes'
import type { Fragrance } from './fragrances'
import type { CabinetBottle } from './Room'

const TURN = Math.PI / 8
const TARGET_Y = 1.06

export interface PreviewStats {
  bottleId: number
  mode: 'new' | 'current'
  quality: 'high' | 'low'
  lighting: 'day' | 'night'
  triangles: number
  drawCalls: number
  renderMs: number
  avgRenderMs: number
  p95RenderMs: number
  gpuMs: number | null
  samples: number
}

interface PreviewOpenOptions {
  bottle: CabinetBottle
  fragrance: Fragrance | undefined
  opener: HTMLElement
  isNight: boolean
  low: boolean
  getCabinetBottle: (id: number) => CabinetBottle | undefined
  getFragrance: (id: number) => Fragrance | undefined
  onSelectBottle?: (id: number) => void
}

/**
 * High-detail lazy-loaded close-up preview dialog.
 * Renders the three prototype hero bottles with `MeshPhysicalMaterial` transmission, thickness maps,
 * dispersion, opaque optical liquid volumes, procedural softbox PMREM environments, and a wooden
 * shelf plinth whose edge warps visibly through corners and bases as the bottle turns.
 */
export class BottlePreview {
  private readonly dialog = document.querySelector<HTMLDialogElement>('#bottle-preview')!
  private readonly pane = this.dialog.querySelector<HTMLElement>('.bottle-viewport')!
  private readonly heading = this.dialog.querySelector<HTMLElement>('#bottle-title')!
  private readonly metaEl = this.dialog.querySelector<HTMLElement>('[data-bottle-meta]')!
  private readonly note = this.dialog.querySelector<HTMLElement>('[data-bottle-note]')!
  private readonly readout = this.dialog.querySelector<HTMLElement>('[data-bottle-stats]')!
  private readonly source = this.dialog.querySelector<HTMLAnchorElement>('[data-bottle-source]')!
  private readonly switcher = this.dialog.querySelector<HTMLElement>('[data-bottle-switcher]')!
  private readonly modeBtn = this.dialog.querySelector<HTMLButtonElement>('[data-bottle-mode]')!
  private readonly qualityBtn = this.dialog.querySelector<HTMLButtonElement>('[data-bottle-quality]')!
  private readonly lightBtn = this.dialog.querySelector<HTMLButtonElement>('[data-bottle-light]')!
  private readonly spinBtn = this.dialog.querySelector<HTMLButtonElement>('[data-bottle-spin]')!
  private readonly announceEl = this.dialog.querySelector<HTMLElement>('[data-bottle-announce]')!

  private readonly scene = new Scene()
  private readonly turntable = new Group()
  private readonly heroMount = new Group()
  private readonly currentMount = new Group()
  private readonly camera = new PerspectiveCamera(32, 1, 0.05, 45)
  private readonly controls = new OrbitControls(this.camera, this.pane)

  private readonly viewport = new Vector4()
  private readonly scissor = new Vector4()
  private readonly clearColor = new Color()
  private readonly dayEnv: Texture
  private readonly nightEnv: Texture
  private readonly keyLight = new DirectionalLight('#fff4e8', 2.1)
  private readonly fillLight = new DirectionalLight('#dce8ff', 0.9)
  private readonly rimLight = new DirectionalLight('#fff6eb', 1.45)
  private readonly ambient = new AmbientLight('#fff8f0', 0.25)
  private readonly backdropMat: ShaderMaterial
  private readonly shelfWallMat: MeshStandardMaterial
  private readonly shelfTrimMat: MeshStandardMaterial
  private readonly shelfLowMat: MeshStandardMaterial
  private readonly plinthMat: MeshPhysicalMaterial
  private readonly woodTex: CanvasTexture

  private heroHandle: HeroBottleHandle | null = null
  private currentBottleId = 0
  private mode: 'new' | 'current' = 'new'
  private low = false
  private isNight = false
  private spinning = false
  private dragging = false
  private dirty = false
  private opener: HTMLElement | null = null
  private lookupBottle: ((id: number) => CabinetBottle | undefined) | null = null
  private lookupFragrance: ((id: number) => Fragrance | undefined) | null = null
  private onSelectBottle: ((id: number) => void) | undefined

  // Frame-time telemetry
  private renderSamples: number[] = []
  private lastRenderMs = 0
  private lastGpuMs: number | null = null
  private timerExt: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null
  private pendingQueries: WebGLQuery[] = []
  private lastStatsText = ''

  constructor(private readonly renderer: WebGLRenderer, private readonly calm: boolean) {
    this.spinning = !calm

    // Build day and night softbox environments once via PMREMGenerator
    const pmrem = new PMREMGenerator(renderer)
    pmrem.compileEquirectangularShader()
    this.dayEnv = buildStudioEnvironment(pmrem, false)
    this.nightEnv = buildStudioEnvironment(pmrem, true)
    pmrem.dispose()

    // Check optional WebGL2 GPU timer extension for honest GPU frame timings
    const gl = renderer.getContext()
    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      this.timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2') as typeof this.timerExt
    }

    // Studio/cottage backdrop dome + shelf edge line behind bottle (so corner refraction warping reads cleanly!)
    this.backdropMat = makeBackdropMaterial()
    const dome = new Mesh(new SphereGeometry(18, 32, 24), this.backdropMat)
    dome.name = 'preview_backdrop'
    this.scene.add(dome)

    // Refined apothecary wood wainscot & slim brass/walnut molding behind bottle so corner warping reads cleanly
    this.woodTex = makeWalnutTexture()
    this.shelfWallMat = new MeshStandardMaterial({ color: '#4c382c', roughness: 0.78, metalness: 0.05 })
    const backWall = new Mesh(new PlaneGeometry(22, 1.35), this.shelfWallMat)
    backWall.position.set(0, 0.25, -2.42)
    this.shelfTrimMat = new MeshStandardMaterial({ color: '#c4aa8b', roughness: 0.42, metalness: 0.18 })
    const backRail = new Mesh(new PlaneGeometry(22, 0.075), this.shelfTrimMat)
    backRail.position.set(0, 0.68, -2.4)
    this.shelfLowMat = new MeshStandardMaterial({ color: '#a08468', roughness: 0.48, metalness: 0.12 })
    const backRail2 = new Mesh(new PlaneGeometry(22, 0.042), this.shelfLowMat)
    backRail2.position.set(0, 0.49, -2.4)
    this.scene.add(backWall, backRail, backRail2)

    // Grounded walnut wooden apothecary plinth (y top = 0)
    this.plinthMat = new MeshPhysicalMaterial({
      map: this.woodTex,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.25,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.85,
    })
    const plinth = new Mesh(new CylinderGeometry(1.92, 2.02, 0.18, 64), this.plinthMat)
    plinth.position.y = -0.09
    const trim = new Mesh(
      new CylinderGeometry(1.935, 1.935, 0.014, 64),
      new MeshStandardMaterial({ color: '#b7915c', metalness: 0.88, roughness: 0.28 }),
    )
    trim.position.y = -0.008
    const tablePlane = new Mesh(
      new PlaneGeometry(26, 26).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ color: '#2b221e', roughness: 0.82, metalness: 0.02 }),
    )
    tablePlane.position.y = -0.182
    this.scene.add(plinth, trim, tablePlane)

    // Lights aligned with the procedural softbox PMREM
    this.keyLight.position.set(-4.2, 4.6, 5.2)
    this.fillLight.position.set(4.5, 2.4, 3.6)
    this.rimLight.position.set(3.6, 4.2, -5.0)
    this.scene.add(this.keyLight, this.fillLight, this.rimLight, this.ambient)

    this.turntable.add(this.heroMount, this.currentMount)
    this.scene.add(this.turntable)

    Object.assign(this.controls, {
      enabled: false, enablePan: false, minDistance: 3.1, maxDistance: 9.2,
      minPolarAngle: 0.18, maxPolarAngle: Math.PI * 0.495, dampingFactor: 0.1,
    })
    this.controls.target.set(0, TARGET_Y, 0)
    this.controls.addEventListener('change', () => this.invalidate())
    this.controls.addEventListener('start', () => { this.dragging = true })
    this.controls.addEventListener('end', () => { this.dragging = false })
    new ResizeObserver(() => this.invalidate()).observe(this.pane)

    // Wire UI controls
    this.dialog.querySelector('[data-bottle-close]')!.addEventListener('click', () => this.close())
    this.dialog.addEventListener('cancel', (event) => {
      event.preventDefault()
      this.close()
    })
    this.dialog.querySelector('[data-bottle-reset]')!.addEventListener('click', () => {
      this.turntable.rotation.y = 0
      this.reset()
    })
    for (const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-rotate]')) {
      button.addEventListener('click', () => {
        this.controls.rotateLeft(-Number(button.dataset.rotate) * TURN)
        this.invalidate()
      })
    }
    this.modeBtn.addEventListener('click', () => {
      if (!isHeroBottle(this.currentBottleId)) return
      this.setMode(this.mode === 'new' ? 'current' : 'new')
    })
    this.qualityBtn.addEventListener('click', () => this.setQuality(!this.low))
    this.lightBtn.addEventListener('click', () => this.setLighting(!this.isNight))
    this.spinBtn.addEventListener('click', () => this.setSpinning(!this.spinning))

    // Populate quick prototype switcher pills
    this.switcher.innerHTML = HERO_BOTTLE_IDS.map((id) => {
      const m = HERO_BOTTLES[id]
      return `<button type="button" class="bottle-chip" data-hero-id="${id}" aria-pressed="false">
        <i style="--swatch:${m.accent}" aria-hidden="true"></i>${m.shortName.toLowerCase()}
      </button>`
    }).join('')
    this.switcher.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-hero-id]')
      if (!btn) return
      const id = Number(btn.dataset.heroId) as HeroBottleId
      this.showBottle(id)
    })

    this.pane.addEventListener('keydown', (event) => {
      switch (event.key) {
        case 'ArrowLeft': this.controls.rotateLeft(TURN); break
        case 'ArrowRight': this.controls.rotateLeft(-TURN); break
        case 'ArrowUp': this.controls.rotateUp(TURN); break
        case 'ArrowDown': this.controls.rotateUp(-TURN); break
        default: return
      }
      event.preventDefault()
      this.invalidate()
    })
  }

  get active() { return this.dialog.open }

  close() {
    if (!this.active) return
    const opener = this.opener
    this.opener = null
    this.dialog.close()
    this.controls.enabled = false
    this.clearHero()
    this.currentMount.clear()
    this.renderSamples = []
    this.pendingQueries = []
    const target = opener?.isConnected
      ? opener
      : document.querySelector<HTMLElement>('.fragrance-detail [data-preview-bottle]')
    target?.focus({ preventScroll: true })
    requestAnimationFrame(() => {
      if (!this.active && document.activeElement === document.body) {
        document.querySelector<HTMLElement>('.fragrance-detail [data-preview-bottle]')?.focus({ preventScroll: true })
      }
    })
  }

  open(opts: PreviewOpenOptions) {
    this.lookupBottle = opts.getCabinetBottle
    this.lookupFragrance = opts.getFragrance
    this.onSelectBottle = opts.onSelectBottle
    this.low = opts.low
    this.isNight = opts.isNight
    this.spinning = !this.calm
    this.opener = opts.opener

    this.applyLighting()
    const numericId = Number(opts.bottle.slot)
    this.showBottle(numericId, opts.bottle, opts.fragrance)
    this.syncButtons()

    if (!this.active) {
      this.controls.enabled = true
      this.dialog.showModal()
      this.reset()
    } else {
      this.invalidate()
    }
  }

  showBottle(id: number, explicitBottle?: CabinetBottle, explicitFragrance?: Fragrance) {
    const bottle = explicitBottle ?? this.lookupBottle?.(id)
    const fragrance = explicitFragrance ?? this.lookupFragrance?.(id)
    if (!bottle) return

    this.currentBottleId = id
    this.turntable.rotation.y = 0
    this.renderSamples = []
    this.buildCurrentMesh(bottle)

    if (isHeroBottle(id)) {
      this.mode = 'new'
      this.rebuildHero(id)
    } else {
      this.clearHero()
      this.mode = 'current'
    }
    this.syncVisibility()
    this.syncHeading(bottle, fragrance)
    this.syncButtons()
    this.onSelectBottle?.(id)
    this.invalidate()
    this.announce(`Showing ${fragrance?.name ?? bottle.label} (${this.mode === 'new' ? 'new glass prototype' : 'current cabinet model'})`)
  }

  setMode(mode: 'new' | 'current') {
    if (mode === 'new' && !isHeroBottle(this.currentBottleId)) return
    this.mode = mode
    this.renderSamples = []
    this.syncVisibility()
    this.syncButtons()
    const bottle = this.lookupBottle?.(this.currentBottleId)
    const fragrance = this.lookupFragrance?.(this.currentBottleId)
    if (bottle) this.syncHeading(bottle, fragrance)
    this.invalidate()
    this.announce(mode === 'new' ? 'New glass prototype' : 'Current cabinet model')
  }

  setQuality(low: boolean) {
    if (this.low === low) return
    this.low = low
    this.renderSamples = []
    if (isHeroBottle(this.currentBottleId)) this.rebuildHero(this.currentBottleId)
    this.syncButtons()
    this.invalidate()
    this.announce(low ? 'Low quality fallback' : 'High quality glass')
  }

  setLighting(isNight: boolean) {
    this.isNight = isNight
    this.applyLighting()
    this.heroHandle?.setNight(isNight)
    this.syncButtons()
    this.invalidate()
  }

  setSpinning(on: boolean) {
    this.spinning = on
    this.syncButtons()
    this.invalidate()
  }

  setAngle(radY: number, polar?: number, distance?: number) {
    this.spinning = false
    this.turntable.rotation.y = radY
    if (polar !== undefined || distance !== undefined) {
      const offset = this.camera.position.clone().sub(this.controls.target)
      const dist = distance ?? offset.length()
      const p = polar ?? Math.acos(Math.max(-1, Math.min(1, offset.y / (offset.length() || 1))))
      const az = Math.atan2(offset.x, offset.z)
      this.camera.position.set(
        Math.sin(p) * Math.sin(az) * dist,
        TARGET_Y + Math.cos(p) * dist,
        Math.sin(p) * Math.cos(az) * dist,
      )
      this.controls.update()
    }
    this.syncButtons()
    this.invalidate()
  }

  private clearHero() {
    this.heroMount.clear()
    this.heroHandle?.dispose()
    this.heroHandle = null
  }

  private rebuildHero(id: HeroBottleId) {
    this.clearHero()
    this.heroHandle = buildHeroBottle(id, { low: this.low, isNight: this.isNight })
    this.heroMount.add(this.heroHandle.group)
  }

  private buildCurrentMesh(bottle: CabinetBottle) {
    this.currentMount.clear()
    const bounds = new Box3()
    const temp = new Group()
    for (const original of bottle.meshes) {
      original.updateWorldMatrix(true, false)
      bounds.expandByObject(original)
      const copy = new Mesh(original.geometry, original.material)
      copy.matrix.copy(original.matrixWorld)
      copy.matrixAutoUpdate = false
      temp.add(copy)
    }
    const size = bounds.getSize(new Vector3())
    if (size.y < 0.0001) return
    // Normalize current bottle to sit flush on y = 0 facing the camera (+Z) matching hero height
    const scale = 2.15 / size.y
    const center = bounds.getCenter(new Vector3())
    temp.scale.setScalar(scale)
    temp.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale)
    const pivot = new Group()
    pivot.rotation.y = -Math.PI / 2
    pivot.add(temp)
    this.currentMount.add(pivot)
  }

  private applyLighting() {
    this.dialog.dataset.mood = this.isNight ? 'night' : 'day'
    this.scene.environment = this.isNight ? this.nightEnv : this.dayEnv
    this.scene.environmentIntensity = this.isNight ? 1.15 : 1.25
    this.backdropMat.uniforms.uNight.value = this.isNight ? 1 : 0
    this.shelfWallMat.color.set(this.isNight ? '#281d18' : '#6c5a4c')
    this.shelfTrimMat.color.set(this.isNight ? '#8c725a' : '#cbb49a')
    this.shelfLowMat.color.set(this.isNight ? '#685240' : '#a89078')
    this.plinthMat.color.set(this.isNight ? '#a38974' : '#cbb8a4')
    if (this.isNight) {
      this.keyLight.color.set('#ffdbb2'); this.keyLight.intensity = 2.1
      this.fillLight.color.set('#7fa5e6'); this.fillLight.intensity = 0.62
      this.rimLight.color.set('#9ec4ff'); this.rimLight.intensity = 1.65
      this.ambient.color.set('#2b2139'); this.ambient.intensity = 0.28
    } else {
      this.keyLight.color.set('#fff8ef'); this.keyLight.intensity = 2.4
      this.fillLight.color.set('#d5e6fa'); this.fillLight.intensity = 0.9
      this.rimLight.color.set('#ffffff'); this.rimLight.intensity = 1.75
      this.ambient.color.set('#e4e7ed'); this.ambient.intensity = 0.34
    }
  }

  private syncVisibility() {
    const showHero = this.mode === 'new' && !!this.heroHandle
    this.heroMount.visible = showHero
    this.currentMount.visible = !showHero
  }

  private syncHeading(bottle: CabinetBottle, fragrance: Fragrance | undefined) {
    const hero = isHeroBottle(this.currentBottleId) ? HERO_BOTTLES[this.currentBottleId] : null
    this.heading.textContent = hero ? `${hero.house} · ${hero.shortName}` : (fragrance?.name ?? bottle.label)
    if (hero) {
      this.metaEl.textContent = this.mode === 'new'
        ? `prototype · ${hero.ml} · ${hero.challenge}`
        : `current cabinet shader · ${hero.ml}`
      this.metaEl.hidden = false
      this.note.textContent = hero.photoNote
      this.note.hidden = false
      this.source.hidden = false
      this.source.href = hero.referenceUrl
    } else {
      this.metaEl.textContent = 'current cabinet bottle (prototype covers 3 showcase bottles)'
      this.metaEl.hidden = false
      this.note.textContent = fragrance ? `${fragrance.house} · ${fragrance.details?.concentration ?? ''}`.replace(/ · $/, '') : ''
      this.note.hidden = !this.note.textContent
      this.source.hidden = !fragrance?.fragranticaUrl
      if (fragrance?.fragranticaUrl) this.source.href = fragrance.fragranticaUrl
      else this.source.removeAttribute('href')
    }
  }

  private syncButtons() {
    const hero = isHeroBottle(this.currentBottleId)
    this.modeBtn.disabled = !hero
    this.modeBtn.textContent = this.mode === 'new' ? 'view: new glass' : 'view: current'
    this.modeBtn.setAttribute('aria-pressed', String(this.mode === 'new'))
    this.qualityBtn.textContent = this.low ? 'quality: low' : 'quality: high'
    this.qualityBtn.setAttribute('aria-pressed', String(!this.low))
    this.lightBtn.textContent = this.isNight ? 'light: night' : 'light: day'
    this.lightBtn.setAttribute('aria-pressed', String(this.isNight))
    this.spinBtn.textContent = this.spinning ? 'turn: on' : 'turn: off'
    this.spinBtn.setAttribute('aria-pressed', String(this.spinning))
    for (const btn of this.switcher.querySelectorAll<HTMLButtonElement>('[data-hero-id]')) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.heroId) === this.currentBottleId))
    }
  }

  private announce(text: string) {
    this.announceEl.textContent = ''
    requestAnimationFrame(() => { this.announceEl.textContent = text })
  }

  private reset() {
    this.controls.enableDamping = false
    this.controls.target.set(0, TARGET_Y + 0.05, 0)
    // Classic 3/4 luxury fragrance product hero angle with clean breathing room around cap & plinth
    this.camera.position.set(1.38, 1.54, 6.45)
    this.controls.update()
    this.controls.enableDamping = !this.calm
    this.invalidate()
  }

  invalidate() { this.dirty = true }

  stats(): PreviewStats {
    const activeRoot = this.mode === 'new' && this.heroHandle ? this.heroHandle.group : this.currentMount
    let triangles = 0
    let drawCalls = 0
    activeRoot.traverse((obj) => {
      if ((obj as Mesh).isMesh && obj.visible) {
        drawCalls++
        const g = (obj as Mesh).geometry
        const count = g.index ? g.index.count : (g.attributes.position?.count ?? 0)
        triangles += Math.floor(count / 3)
      }
    })
    const sorted = [...this.renderSamples].sort((a, b) => a - b)
    const avg = sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0
    const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0
    return {
      bottleId: this.currentBottleId,
      mode: this.mode,
      quality: this.low ? 'low' : 'high',
      lighting: this.isNight ? 'night' : 'day',
      triangles,
      drawCalls,
      renderMs: this.lastRenderMs,
      avgRenderMs: avg,
      p95RenderMs: p95,
      gpuMs: this.lastGpuMs,
      samples: this.renderSamples.length,
    }
  }

  render(dt: number) {
    if (!this.active) return
    if (this.spinning && !this.dragging && !this.calm) {
      this.turntable.rotation.y += dt * 0.48
      this.dirty = true
    }
    this.controls.update(dt)
    this.pollGpuQueries()
    if (!this.dirty) return
    this.dirty = false

    const box = this.pane.getBoundingClientRect()
    if (box.width < 1 || box.height < 1) return

    // Render full-canvas with view offset so `transmissionRenderTarget` maps 1:1 with screen pixels
    const cw = innerWidth
    const ch = innerHeight
    this.camera.aspect = cw / ch
    const viewScale = Math.max(0.55, Math.min(1.05, box.height / ch))
    const offsetX = cw * 0.5 - (box.left + box.width * 0.5)
    const offsetY = ch * 0.5 - (box.top + box.height * 0.5)
    this.camera.zoom = Math.min(0.95, viewScale * 1.15 * Math.min(1, box.width / Math.max(1, box.height * 0.76)))
    this.camera.setViewOffset(cw, ch, offsetX, offsetY, cw, ch)
    this.camera.updateProjectionMatrix()

    const renderer = this.renderer
    const prevTone: ToneMapping = renderer.toneMapping
    const prevExposure = renderer.toneMappingExposure
    const prevAutoClear = renderer.autoClear
    const prevScissorTest = renderer.getScissorTest()
    const prevTarget = renderer.getRenderTarget()
    const prevAlpha = renderer.getClearAlpha()
    renderer.getViewport(this.viewport)
    renderer.getScissor(this.scissor)
    renderer.getClearColor(this.clearColor)

    const t0 = performance.now()
    const gl = renderer.getContext() as WebGL2RenderingContext
    let query: WebGLQuery | null = null
    if (this.timerExt && this.pendingQueries.length < 4 && typeof gl.createQuery === 'function') {
      query = gl.createQuery()
      if (query) gl.beginQuery(this.timerExt.TIME_ELAPSED_EXT, query)
    }

    try {
      renderer.setRenderTarget(null)
      renderer.setScissorTest(false)
      renderer.setViewport(0, 0, cw, ch)
      renderer.autoClear = true
      renderer.toneMapping = ACESFilmicToneMapping
      renderer.toneMappingExposure = this.isNight ? 1.06 : 1.02
      renderer.setClearColor(this.isNight ? '#1b1526' : '#c6cbd3', 1)
      renderer.clear(true, true, false)
      renderer.render(this.scene, this.camera)
    } finally {
      if (query && this.timerExt) {
        gl.endQuery(this.timerExt.TIME_ELAPSED_EXT)
        this.pendingQueries.push(query)
      }
      renderer.toneMapping = prevTone
      renderer.toneMappingExposure = prevExposure
      renderer.autoClear = prevAutoClear
      renderer.setViewport(this.viewport)
      renderer.setScissor(this.scissor)
      renderer.setScissorTest(prevScissorTest)
      renderer.setClearColor(this.clearColor, prevAlpha)
      renderer.setRenderTarget(prevTarget)
      this.camera.clearViewOffset()
    }

    const elapsed = performance.now() - t0
    this.lastRenderMs = elapsed
    this.renderSamples.push(elapsed)
    if (this.renderSamples.length > 60) this.renderSamples.shift()

    const s = this.stats()
    const label = `${s.triangles.toLocaleString()} tris · ${s.drawCalls} calls · ${s.quality}`
      + (s.gpuMs !== null ? ` · gpu ${s.gpuMs.toFixed(2)} ms` : ` · ${s.avgRenderMs.toFixed(2)} ms cpu`)
    if (label !== this.lastStatsText) {
      this.lastStatsText = label
      this.readout.textContent = label
    }
  }

  private pollGpuQueries() {
    if (!this.timerExt || !this.pendingQueries.length) return
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    while (this.pendingQueries.length) {
      const q = this.pendingQueries[0]
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break
      const disjoint = gl.getParameter(this.timerExt.GPU_DISJOINT_EXT)
      if (!disjoint) {
        const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number
        this.lastGpuMs = ns / 1e6
      }
      gl.deleteQuery(q)
      this.pendingQueries.shift()
    }
  }

  dispose() {
    this.clearHero()
    this.currentMount.clear()
    this.dayEnv.dispose()
    this.nightEnv.dispose()
    this.woodTex.dispose()
    this.backdropMat.dispose()
    this.shelfWallMat.dispose()
    this.shelfTrimMat.dispose()
    this.shelfLowMat.dispose()
    this.plinthMat.dispose()
  }
}

/**
 * Procedural photography light-box environment (key softbox strip, cool rim kicker,
 * overhead diffuser canopy, warm walnut bounce floor, negative-fill side flags).
 */
function buildStudioEnvironment(pmrem: PMREMGenerator, isNight: boolean): Texture {
  const env = new Scene()
  env.background = new Color(isNight ? '#06050a' : '#14171e')

  const panel = (r: number, g: number, b: number, w: number, h: number, pos: [number, number, number], target: [number, number, number] = [0, 1, 0]) => {
    const col = new Color().setRGB(r, g, b)
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: col, side: 2 }))
    m.position.set(...pos)
    m.lookAt(...target)
    env.add(m)
  }

  if (isNight) {
    // High-contrast warm fireplace/lamp softbox strips + front studio reflections for flat chrome caps
    panel(2.8, 2.2, 1.55, 1.2, 8.6, [-4.8, 1.8, 3.6])
    panel(3.4, 3.0, 2.6, 0.45, 7.6, [-5.4, 1.5, -1.2])
    panel(1.4, 1.95, 2.85, 1.25, 8.2, [5.0, 2.1, -3.2])
    // Alternating vertical light/dark studio strips directly in front of flat chrome surfaces (MFK cap!)
    panel(2.2, 1.9, 1.55, 0.65, 6.2, [-1.45, 1.8, 5.2])
    panel(0.04, 0.03, 0.05, 0.85, 6.4, [-0.15, 1.8, 5.4])
    panel(1.4, 1.65, 2.2, 0.55, 6.2, [0.95, 1.8, 5.2])
    panel(0.03, 0.025, 0.04, 1.1, 6.4, [2.25, 1.8, 5.0])
    // Crisp overhead diffuser for caps & meniscus
    panel(2.3, 2.0, 1.6, 4.0, 4.0, [0, 6.4, 0.4])
    // Warm walnut floor bounce
    panel(0.45, 0.26, 0.14, 9.0, 9.0, [0, -2.5, 0])
    // Strong dark negative-fill flags carve crisp chrome & glass edges
    panel(0.015, 0.012, 0.02, 3.2, 8.5, [4.6, 1.2, 2.4])
    panel(0.01, 0.008, 0.015, 3.0, 8.5, [-1.4, 1.2, -5.2])
  } else {
    // Crisp luxury studio light-box with striped frontal reflection cards for flat mirror chrome!
    panel(3.6, 3.55, 3.45, 1.45, 8.8, [-4.6, 2.0, 3.6])
    panel(3.2, 3.35, 3.6, 0.5, 8.2, [-5.4, 1.8, -1.4])
    panel(2.8, 3.05, 3.4, 1.45, 8.4, [4.9, 2.3, -3.0])
    // Alternating bright white & dark-slate vertical cards reflected in MFK's flat chrome cap
    panel(3.2, 3.2, 3.15, 0.72, 6.5, [-1.5, 1.9, 5.2])
    panel(0.06, 0.065, 0.08, 0.9, 6.6, [-0.15, 1.9, 5.4])
    panel(2.4, 2.5, 2.65, 0.58, 6.5, [1.0, 1.9, 5.2])
    panel(0.04, 0.045, 0.06, 1.15, 6.6, [2.35, 1.9, 5.0])
    // Overhead canopy diffuser
    panel(2.8, 2.8, 2.8, 4.4, 4.4, [0, 6.4, 0.4])
    // Warm walnut shelf bounce
    panel(0.68, 0.52, 0.36, 9.2, 9.2, [0, -2.6, 0])
    // Deep negative fill flags create iconic crisp dark ribbons across chrome caps & clear glass!
    panel(0.03, 0.032, 0.04, 3.4, 8.8, [4.8, 1.2, 2.2])
    panel(0.025, 0.028, 0.035, 3.0, 8.8, [-1.2, 1.2, -5.4])
  }

  const rt = pmrem.fromScene(env, 0.015)
  env.traverse((obj) => {
    if ((obj as Mesh).isMesh) {
      ;(obj as Mesh).geometry.dispose()
      ;((obj as Mesh).material as MeshBasicMaterial).dispose()
    }
  })
  return rt.texture
}

function makeBackdropMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { uNight: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec3 vDir;
      void main() {
        float y = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        float spot = pow(max(0.0, dot(normalize(vDir), normalize(vec3(-0.08, 0.14, -0.98)))), 4.5);
        vec3 dayBase = mix(vec3(0.24, 0.27, 0.32), vec3(0.56, 0.60, 0.66), smoothstep(0.16, 0.85, y));
        dayBase += vec3(0.22, 0.20, 0.18) * spot;
        vec3 nightBase = mix(vec3(0.04, 0.032, 0.068), vec3(0.15, 0.118, 0.215), smoothstep(0.15, 0.86, y));
        nightBase += vec3(0.18, 0.12, 0.08) * spot;
        vec3 col = mix(dayBase, nightBase, uNight);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

function makeWalnutTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512; c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#4e3424'
  ctx.fillRect(0, 0, 512, 512)
  let seed = 4049
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
  for (let y = 0; y < 512; y++) {
    const wave = Math.sin(y * 0.06) * 8 + Math.sin(y * 0.19) * 3
    const tone = Math.round(62 + Math.sin((y + wave) * 0.14) * 14 + (rand() - 0.5) * 8)
    ctx.fillStyle = `rgb(${tone + 18}, ${Math.round(tone * 0.78)}, ${Math.round(tone * 0.54)})`
    ctx.fillRect(0, y, 512, 1)
  }
  // Subtle wood pores
  ctx.fillStyle = 'rgba(20, 10, 4, 0.16)'
  for (let i = 0; i < 400; i++) ctx.fillRect(rand() * 512, rand() * 512, 18 + rand() * 44, 1.2)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  return tex
}
