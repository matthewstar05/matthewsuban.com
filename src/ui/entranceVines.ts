import {
  CatmullRomCurve3, Color, Group, Mesh, MeshBasicMaterial, OrthographicCamera,
  Scene, Shape, ShapeGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from 'three'

/** Draw two vines around the real HTML enter button, following asset-loading progress. */
export function mountEntranceVines(canvas: HTMLCanvasElement, calm: boolean, low: boolean) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: !low, powerPreference: 'low-power' })
  if (!context) return null
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: !low })
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1 : 1.5))
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)

  const scene = new Scene()
  const camera = new OrthographicCamera(-2.5, 2.5, 0.95, -0.95, 0.1, 10)
  camera.position.z = 4
  const root = new Group()
  scene.add(root)
  const material = (hex: number) => new MeshBasicMaterial({ color: new Color(hex) })
  const stemMat = material(0x718657)
  const tipMat = material(0x85925e)
  const greens = [material(0x314b39), material(0x50704b), material(0x827e4c)]
  const accent = material(0xc5ae70)

  const leaf = new Shape()
  leaf.moveTo(0, 0)
  leaf.bezierCurveTo(0.04, 0.18, 0.26, 0.25, 0.38, 0.17)
  leaf.bezierCurveTo(0.29, 0.04, 0.15, -0.07, 0, 0)
  const leafShape = new ShapeGeometry(leaf, low ? 4 : 7)
  const vein = new Shape()
  vein.moveTo(0.015, 0); vein.quadraticCurveTo(0.16, 0.11, 0.33, 0.157)
  vein.quadraticCurveTo(0.16, 0.079, 0.015, 0)
  const veinShape = new ShapeGeometry(vein, 4)
  const paths: Array<{ mesh: Mesh; start: number; end: number; segments: number }> = []
  const leaves: Array<{ group: Group; at: number; size: number }> = []
  const tube = (curve: CatmullRomCurve3, radius: number, mat: MeshBasicMaterial, start: number, end: number, segments: number) => {
    const mesh = new Mesh(new TubeGeometry(curve, segments, radius, low ? 4 : 6), mat)
    root.add(mesh)
    paths.push({ mesh, start, end, segments })
  }
  const makeSide = (side: number) => {
    const points = [[0.46, -0.73], [1.31, -0.58], [1.96, -0.28], [2.06, 0.19], [1.57, 0.54], [0.86, 0.63], [0.35, 0.54]]
    const stem = new CatmullRomCurve3(points.map(([x, y]) => new Vector3(side * x, y, 0)))
    tube(stem, 0.011, stemMat, 0, 0.98, low ? 32 : 54)
    const count = low ? 11 : 17
    for (let i = 0; i < count; i++) {
      const t = 0.12 + (i / count) * 0.87
      const at = stem.getPointAt(t), into = stem.getTangentAt(t)
      const theta = Math.atan2(into.y, into.x) + side * (i % 2 ? 0.82 : -1.06)
      const group = new Group()
      group.position.copy(at).setZ(0.015 + 0.001 * i)
      group.rotation.z = theta
      group.add(new Mesh(leafShape, greens[i % greens.length]))
      const shine = new Mesh(veinShape, i % 4 === 0 ? accent : stemMat)
      shine.position.z = 0.002
      group.add(shine)
      root.add(group)
      leaves.push({ group, at: t * 0.94, size: (0.67 + (i % 4) * 0.12) * (1 - t * 0.34) })
    }
    const junction = stem.getPointAt(0.28)
    const curl = new CatmullRomCurve3([
      junction, new Vector3(side * 2.18, -0.62, 0), new Vector3(side * 2.34, -0.42, 0),
      new Vector3(side * 2.24, -0.36, 0), new Vector3(side * 2.2, -0.43, 0),
    ])
    tube(curl, 0.007, tipMat, 0.29, 0.68, 21)
  }
  makeSide(-1); makeSide(1)

  let target = 0, displayed = 0, raf = 0
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  const draw = () => {
    raf = 0
    displayed = calm || target - displayed < 0.002 ? target : displayed + (target - displayed) * 0.16
    for (const { mesh, start, end, segments } of paths) {
      const indicesPerStep = mesh.geometry.index!.count / segments
      mesh.geometry.setDrawRange(0, Math.floor(clamp((displayed - start) / (end - start)) * segments) * indicesPerStep)
    }
    for (const { group, at, size } of leaves) {
      const growth = clamp((displayed - at) / 0.09)
      group.visible = growth > 0
      group.scale.setScalar(size * growth)
    }
    renderer.render(scene, camera)
    if (target > displayed) raf = requestAnimationFrame(draw)
  }
  const resize = new ResizeObserver(() => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    if (!raf) raf = requestAnimationFrame(draw)
  })
  resize.observe(canvas)
  return {
    setProgress(progress: number) {
      target = Math.max(progress, target)
      if (!raf) raf = requestAnimationFrame(draw)
    },
    dispose() {
      resize.disconnect()
      cancelAnimationFrame(raf)
      for (const { mesh } of paths) mesh.geometry.dispose()
      leafShape.dispose(); veinShape.dispose()
      for (const m of [stemMat, tipMat, accent, ...greens]) m.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
