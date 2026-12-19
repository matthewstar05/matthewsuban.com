import { Group, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import type { RodId } from '../shared/economy'
import { makeBobber, makeRod, type BobberAssembly, type RodAssembly } from './rod'

interface PreviewEntry {
  scene: Scene
  pivot: Group
  rod: RodAssembly
  bobber: BobberAssembly
}

interface TargetCanvas {
  canvas: HTMLCanvasElement
  id: RodId
  compact: boolean
}

/**
 * Single lazy offscreen WebGLRenderer that renders spinning 3D previews (or static thumbnails on
 * low tier / reduced motion) for all five rods and their matching bobbers without creating multiple
 * WebGL contexts.
 */
class RodPreviewRenderer {
  private renderer: WebGLRenderer | null = null
  private camera = new PerspectiveCamera(30, 180 / 128, 0.1, 10)
  private entries = new Map<RodId, PreviewEntry>()
  private targets: TargetCanvas[] = []
  private raf = 0
  private low = false
  private failed = false
  private glow = 0
  private night = 0
  private reduced = false
  private startAt = 0

  private ensureRenderer(low: boolean): WebGLRenderer | null {
    if (this.failed) return null
    if (this.renderer) return this.renderer
    try {
      const canvas = document.createElement('canvas')
      this.renderer = new WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !low,
        powerPreference: 'low-power',
      })
      this.renderer.setClearColor(0x000000, 0)
      this.renderer.setPixelRatio(1)
      this.camera.position.set(0, 0.02, 2.32)
      this.camera.lookAt(0, 0.02, 0)
      return this.renderer
    } catch {
      this.failed = true
      return null
    }
  }

  private getEntry(id: RodId, low: boolean): PreviewEntry {
    const cached = this.entries.get(id)
    if (cached) return cached
    const scene = new Scene()
    const pivot = new Group()
    const rod = makeRod(id, low)
    rod.group.position.set(-0.24, -0.45, 0)
    rod.group.rotation.set(0, 0.35, -0.42)
    const bobber = makeBobber(id, low)
    bobber.group.scale.setScalar(2.85)
    bobber.group.position.set(0.42, -0.14, 0.12)
    pivot.add(rod.group, bobber.group)
    scene.add(pivot)
    const entry = { scene, pivot, rod, bobber }
    this.entries.set(id, entry)
    return entry
  }

  sync(root: HTMLElement, opts: { low: boolean; reducedMotion: boolean; night: boolean; sunset?: boolean }) {
    this.stop()
    this.low = opts.low
    this.reduced = opts.reducedMotion
    this.night = opts.night ? 1 : opts.sunset ? 0.54 : 0
    this.glow = opts.night ? 1 : opts.sunset ? 0.95 : 0

    const canvases = [...root.querySelectorAll<HTMLCanvasElement>('canvas[data-rod-preview]')]
    if (!canvases.length) {
      this.targets = []
      return
    }
    const renderer = this.ensureRenderer(opts.low)
    if (!renderer) return
    this.targets = canvases.map((canvas) => ({
      canvas,
      id: (canvas.dataset.rodPreview as RodId) || 'starter',
      compact: canvas.dataset.compact === 'true',
    }))
    this.startAt = performance.now()
    this.drawFrame(0.32, 0)

    const shouldSpin = !opts.low && !opts.reducedMotion && !document.hidden
    if (shouldSpin) this.loop()
  }

  private drawFrame(angle: number, elapsed: number) {
    const renderer = this.renderer
    if (!renderer || !this.targets.length) return
    for (const { canvas, id, compact } of this.targets) {
      if (!canvas.isConnected) continue
      const w = canvas.width
      const h = canvas.height
      if (!w || !h) continue
      const entry = this.getEntry(id, this.low)
      this.camera.aspect = w / h
      this.camera.position.set(0, compact ? 0.04 : 0.03, compact ? 1.98 : 2.04)
      this.camera.updateProjectionMatrix()

      entry.pivot.rotation.y = angle
      entry.bobber.group.rotation.y = -angle * 1.4
      entry.bobber.group.position.y = -0.14 + (this.reduced ? 0 : Math.sin(elapsed * 2.1) * 0.04)
      entry.rod.setLighting(this.glow, this.night, elapsed, this.reduced)
      entry.bobber.setLighting(this.glow, this.night, elapsed, this.reduced)

      renderer.setSize(w, h, false)
      renderer.render(entry.scene, this.camera)
      const ctx = canvas.getContext('2d')
      if (!ctx) continue
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(renderer.domElement, 0, 0, w, h)
    }
  }

  private loop = () => {
    if (document.hidden || !this.targets.some((t) => t.canvas.isConnected)) {
      this.stop()
      return
    }
    const elapsed = (performance.now() - this.startAt) / 1000
    this.drawFrame(0.32 + elapsed * 0.65, elapsed)
    this.raf = requestAnimationFrame(this.loop)
  }

  stop() {
    if (this.raf) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    }
  }

  dispose() {
    this.stop()
    this.targets = []
    for (const entry of this.entries.values()) {
      entry.rod.dispose()
      entry.bobber.dispose()
    }
    this.entries.clear()
    this.renderer?.dispose()
    this.renderer = null
  }
}

export const rodPreviews = new RodPreviewRenderer()
