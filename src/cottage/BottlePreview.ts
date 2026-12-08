import { Box3, Color, Group, Mesh, PerspectiveCamera, Scene, Vector3, Vector4, type WebGLRenderer } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Fragrance } from './content'
import type { CabinetBottle } from './Room'

const background = new Color('#30263f')
const turn = Math.PI / 8

/** Reuses the cottage canvas, its lightmaps and the selected bottle's geometry. */
export class BottlePreview {
  private readonly dialog = document.querySelector<HTMLDialogElement>('#bottle-preview')!
  private readonly pane = this.dialog.querySelector<HTMLElement>('.bottle-viewport')!
  private readonly heading = this.dialog.querySelector<HTMLElement>('#bottle-title')!
  private readonly note = this.dialog.querySelector<HTMLElement>('[data-bottle-note]')!
  private readonly source = this.dialog.querySelector<HTMLAnchorElement>('[data-bottle-source]')!
  private readonly scene = new Scene()
  private readonly model = new Group()
  private readonly camera = new PerspectiveCamera(34, 1, 0.03, 20)
  private readonly controls = new OrbitControls(this.camera, this.pane)
  private readonly viewport = new Vector4()
  private readonly scissor = new Vector4()
  private readonly clearColor = new Color()
  private dirty = false
  private opener: HTMLElement | null = null

  constructor(private readonly renderer: WebGLRenderer, private readonly calm: boolean) {
    this.scene.add(this.model)
    Object.assign(this.controls, {
      enabled: false, enablePan: false, minDistance: 3.1, maxDistance: 8,
      minPolarAngle: 0.22, maxPolarAngle: Math.PI - 0.22, dampingFactor: 0.12,
    })
    this.controls.addEventListener('change', () => this.invalidate())
    new ResizeObserver(() => this.invalidate()).observe(this.pane)
    this.dialog.querySelector('[data-bottle-close]')!.addEventListener('click', () => this.close())
    this.dialog.addEventListener('cancel', (event) => {
      event.preventDefault()
      this.close()
    })
    this.dialog.querySelector('[data-bottle-reset]')!.addEventListener('click', () => this.reset())
    for (const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-rotate]')) {
      button.addEventListener('click', () => this.controls.rotateLeft(-Number(button.dataset.rotate) * turn))
    }
    this.pane.addEventListener('keydown', (event) => {
      switch (event.key) {
        case 'ArrowLeft': this.controls.rotateLeft(turn); break
        case 'ArrowRight': this.controls.rotateLeft(-turn); break
        case 'ArrowUp': this.controls.rotateUp(turn); break
        case 'ArrowDown': this.controls.rotateUp(-turn); break
        default: return
      }
      event.preventDefault()
    })
  }

  get active() { return this.dialog.open }

  close() {
    if (!this.active) return
    const opener = this.opener
    this.opener = null
    this.dialog.close()
    this.controls.enabled = false
    this.model.clear()
    opener?.focus({ preventScroll: true })
    // The cabinet was hidden behind the modal. Restore focus after that style has cleared.
    requestAnimationFrame(() => {
      if (!this.active && document.activeElement === document.body) opener?.focus({ preventScroll: true })
    })
  }

  open(bottle: CabinetBottle, fragrance: Fragrance | undefined, opener: HTMLElement) {
    if (this.active) return
    const bounds = new Box3()
    const model = new Group()
    for (const original of bottle.meshes) {
      original.updateWorldMatrix(true, false)
      bounds.expandByObject(original)
      const copy = new Mesh(original.geometry, original.material)
      copy.matrix.copy(original.matrixWorld)
      copy.matrixAutoUpdate = false
      model.add(copy)
    }
    const size = bounds.getSize(new Vector3()).length()
    if (!size) return
    model.scale.setScalar(2.3 / size)
    model.position.copy(bounds.getCenter(new Vector3())).multiplyScalar(-model.scale.x)
    this.model.clear().add(model)

    this.heading.textContent = fragrance?.name ?? bottle.label
    this.note.textContent = fragrance?.note ?? (fragrance ? '' : 'Cabinet sample')
    this.note.hidden = !this.note.textContent
    this.source.hidden = !fragrance?.source
    if (fragrance?.source) this.source.href = fragrance.source
    else this.source.removeAttribute('href')

    this.opener = opener
    this.controls.enabled = true
    this.dialog.showModal()
    this.reset()
  }

  private reset() {
    this.controls.enableDamping = false
    this.controls.update()
    this.camera.position.set(-4.2, 0.85, 1.35)
    this.controls.update()
    this.controls.enableDamping = !this.calm
    this.invalidate()
  }

  invalidate() { this.dirty = true }

  render(dt: number) {
    this.controls.update(dt)
    if (!this.dirty) return
    this.dirty = false
    const box = this.pane.getBoundingClientRect()
    if (box.width < 1 || box.height < 1) return

    this.camera.aspect = box.width / box.height
    this.camera.zoom = Math.min(1, this.camera.aspect / 0.8)
    this.camera.updateProjectionMatrix()

    const renderer = this.renderer
    renderer.getViewport(this.viewport)
    renderer.getScissor(this.scissor)
    renderer.getClearColor(this.clearColor)
    const alpha = renderer.getClearAlpha()
    const scissorTest = renderer.getScissorTest()
    const target = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(null)
      renderer.setScissorTest(false)
      renderer.setClearColor(background, 1)
      renderer.clear()
      renderer.setViewport(box.left, innerHeight - box.bottom, box.width, box.height)
      renderer.render(this.scene, this.camera)
    } finally {
      renderer.setViewport(this.viewport)
      renderer.setScissor(this.scissor)
      renderer.setScissorTest(scissorTest)
      renderer.setClearColor(this.clearColor, alpha)
      renderer.setRenderTarget(target)
    }
  }
}
