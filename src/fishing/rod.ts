import {
  AdditiveBlending,
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { RodId } from '../shared/economy'

export interface RodAssembly {
  id: RodId
  group: Group
  tipOffset: Vector3
  triangles: number
  setLighting: (glow: number, night: number, time?: number, reducedMotion?: boolean) => void
  dispose: () => void
}

export interface BobberAssembly {
  id: RodId
  group: Group
  lineAnchorY: number
  triangles: number
  setLighting: (glow: number, night: number, time?: number, reducedMotion?: boolean) => void
  dispose: () => void
}

interface ColorEntry {
  mat: MeshBasicMaterial
  day: Color
  night: Color
  glow?: Color
  glowScale?: number
  altGlow?: Color
  shimmerSpeed?: number
  shimmerBase?: number
}

interface SpriteEntry {
  mat: SpriteMaterial
  baseOpacity: number
  baseScale: number
  sprite: Sprite
  twinkleSpeed?: number
}

interface BuilderContext {
  parts: Map<MeshBasicMaterial, BufferGeometry[]>
  entries: ColorEntry[]
  sprites: SpriteEntry[]
  disposables: { dispose: () => void }[]
  add: (mat: MeshBasicMaterial, geo: BufferGeometry) => void
  mat: (day: number, night: number, opts?: {
    glow?: number
    glowScale?: number
    altGlow?: number
    shimmerSpeed?: number
    shimmerBase?: number
    opacity?: number
    doubleSide?: boolean
  }) => MeshBasicMaterial
  halo: (hex: number, scale: number, opacity: number, pos: [number, number, number], twinkleSpeed?: number) => Sprite
}

let sharedHaloTex: CanvasTexture | null = null
function getHaloTexture(): CanvasTexture | null {
  if (sharedHaloTex) return sharedHaloTex
  if (typeof document === 'undefined') return null
  const size = 64
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  if (!ctx) return null
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.28, 'rgba(255,255,255,0.6)')
  g.addColorStop(0.65, 'rgba(255,255,255,0.16)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  sharedHaloTex = new CanvasTexture(c)
  return sharedHaloTex
}

function makeContext(): BuilderContext {
  const parts = new Map<MeshBasicMaterial, BufferGeometry[]>()
  const entries: ColorEntry[] = []
  const sprites: SpriteEntry[] = []
  const disposables: { dispose: () => void }[] = []

  const add = (m: MeshBasicMaterial, g: BufferGeometry) => {
    const list = parts.get(m) ?? []
    list.push(g)
    parts.set(m, list)
  }

  const mat: BuilderContext['mat'] = (day, night, opts = {}) => {
    const m = new MeshBasicMaterial({
      color: day,
      ...(opts.opacity !== undefined ? { transparent: true, opacity: opts.opacity } : {}),
      ...(opts.doubleSide ? { side: DoubleSide } : {}),
    })
    entries.push({
      mat: m,
      day: new Color(day),
      night: new Color(night),
      ...(opts.glow !== undefined ? { glow: new Color(opts.glow), glowScale: opts.glowScale ?? 1.15 } : {}),
      ...(opts.altGlow !== undefined ? { altGlow: new Color(opts.altGlow) } : {}),
      shimmerSpeed: opts.shimmerSpeed,
      shimmerBase: opts.shimmerBase,
    })
    disposables.push(m)
    return m
  }

  const halo: BuilderContext['halo'] = (hex, scale, opacity, pos, twinkleSpeed) => {
    const tex = getHaloTexture()
    const m = new SpriteMaterial({
      ...(tex ? { map: tex } : {}),
      color: hex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
    })
    const s = new Sprite(m)
    s.position.set(pos[0], pos[1], pos[2])
    s.scale.setScalar(scale)
    s.visible = false
    sprites.push({ mat: m, baseOpacity: opacity, baseScale: scale, sprite: s, twinkleSpeed })
    disposables.push(m)
    return s
  }

  return { parts, entries, sprites, disposables, add, mat, halo }
}

function mergeSafe(pieces: BufferGeometry[]): BufferGeometry {
  const needsNonIndexed = pieces.some((g) => !g.index) && pieces.some((g) => !!g.index)
  const clean = needsNonIndexed ? pieces.map((g) => (g.index ? g.toNonIndexed() : g)) : pieces
  const merged = mergeGeometries(clean, false)
  if (!merged) throw new Error('Failed to merge rod geometry')
  if (needsNonIndexed) {
    for (let i = 0; i < clean.length; i++) if (clean[i] !== pieces[i]) clean[i].dispose()
  }
  return merged
}

function countTriangles(geo: BufferGeometry): number {
  if (geo.index) return geo.index.count / 3
  const pos = geo.getAttribute('position')
  return pos ? pos.count / 3 : 0
}

function finalize(
  id: RodId,
  ctx: BuilderContext,
): { id: RodId; group: Group; triangles: number; setLighting: RodAssembly['setLighting']; dispose: () => void } {
  const group = new Group()
  let triangles = 0
  for (const [m, pieces] of ctx.parts) {
    const merged = mergeSafe(pieces)
    triangles += countTriangles(merged)
    const mesh = new Mesh(merged, m)
    mesh.frustumCulled = false
    group.add(mesh)
    ctx.disposables.push(merged)
    for (const p of pieces) p.dispose()
  }
  for (const s of ctx.sprites) group.add(s.sprite)

  const tmp = new Color()
  const tmpGlow = new Color()
  const setLighting: RodAssembly['setLighting'] = (glow, night, time = 0, reducedMotion = false) => {
    const g = Math.max(0, Math.min(1, glow))
    const n = Math.max(0, Math.min(1, night))
    for (const e of ctx.entries) {
      tmp.copy(e.day).lerp(e.night, n)
      if (e.glow) {
        tmpGlow.copy(e.glow)
        if (e.altGlow) {
          const wave = reducedMotion ? 0.35 : 0.5 + 0.5 * Math.sin(time * (e.shimmerSpeed ?? 1.8) + (e.shimmerBase ?? 0))
          tmpGlow.lerp(e.altGlow, wave)
        }
        const pulse = e.shimmerSpeed && !e.altGlow && !reducedMotion
          ? 0.92 + 0.1 * Math.sin(time * e.shimmerSpeed + (e.shimmerBase ?? 0))
          : 1
        tmp.lerp(tmpGlow, g * 0.92).multiplyScalar(1 + g * ((e.glowScale ?? 1.15) - 1) * pulse)
      }
      e.mat.color.copy(tmp)
    }
    for (const s of ctx.sprites) {
      const visible = g > 0.04
      s.sprite.visible = visible
      if (!visible) continue
      const tw = s.twinkleSpeed && !reducedMotion ? 0.86 + 0.16 * Math.sin(time * s.twinkleSpeed) : 1
      s.mat.opacity = s.baseOpacity * g * tw
      s.sprite.scale.setScalar(s.baseScale * (0.9 + 0.14 * g * tw))
    }
  }

  setLighting(0, 0, 0, true)

  const dispose = () => {
    for (const d of ctx.disposables) d.dispose()
  }
  group.name = `fishing_${id.replace(':', '_')}`
  return { id, group, triangles: Math.round(triangles), setLighting, dispose }
}

function makeStarShape(outerR: number, innerR: number, points = 5): Shape {
  const s = new Shape()
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points + Math.PI / 2
    const r = i % 2 === 0 ? outerR : innerR
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
}

function makeStarGeo(outerR: number, innerR: number, depth: number, low: boolean): BufferGeometry {
  const shape = makeStarShape(outerR, innerR)
  const g = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: !low,
    bevelThickness: low ? 0 : depth * 0.28,
    bevelSize: low ? 0 : outerR * 0.08,
    bevelSegments: low ? 0 : 1,
    curveSegments: 1,
  })
  g.translate(0, 0, -depth / 2)
  g.computeVertexNormals()
  return g
}

function addClassicShaft(
  ctx: BuilderContext,
  shaftMat: MeshBasicMaterial,
  sides: number,
  taper: [number, number][],
) {
  ctx.add(shaftMat, new LatheGeometry(taper.map(([r, y]) => new Vector2(r, y)), sides))
}

function ringGuide(ctx: BuilderContext, radius: number, tube: number, y: number, z: number, mat: MeshBasicMaterial, sides: number, radialSeg = 5) {
  ctx.add(mat, new TorusGeometry(radius, tube, radialSeg, sides).translate(0, y, z))
}

function band(ctx: BuilderContext, r: number, y: number, h: number, mat: MeshBasicMaterial, sides: number) {
  ctx.add(mat, new CylinderGeometry(r, r, h, sides).translate(0, y, 0))
}

// ------------------------------------------------------------------ the five rods
export function makeRod(id: RodId = 'starter', low = false): RodAssembly {
  const ctx = makeContext()
  const sides = low ? 6 : 12
  const seg = low ? 4 : 6
  const tipOffset = new Vector3(0, 1, 0.015)

  switch (id) {
    case 'starter': {
      // Cloud Catcher: split-cane bamboo, cork grip, sky-blue whipping, brass centerpin reel, pearl tip bead.
      const cane = ctx.mat(0xa07853, 0x5d4c5d)
      const grip = ctx.mat(0xbc9163, 0x715a62)
      const brass = ctx.mat(0xd3a45a, 0xa2836a)
      const sky = ctx.mat(0x7cb2d8, 0x628ec0, { glow: 0x9ed4ff, glowScale: 1.08 })
      const trim = ctx.mat(0x4b3d38, 0x363144)
      const line = ctx.mat(0xeef4f8, 0xa0b4cf)
      const pearl = ctx.mat(0xf7f5ef, 0xcbe3ff, { glow: 0xdff1ff, glowScale: 1.18 })

      addClassicShaft(ctx, cane, sides, [
        [0, 0.13], [0.021, 0.13], [0.018, 0.24], [0.012, 0.48], [0.009, 0.64], [0.005, 0.87], [0.003, 0.99], [0, 0.99],
      ])
      addClassicShaft(ctx, grip, sides, [
        [0, 0], [0.028, 0], [0.036, 0.02], [0.038, 0.072], [0.032, 0.118], [0.034, 0.165], [0.027, 0.205], [0, 0.205],
      ])
      for (const y of [0.014, 0.122, 0.158, 0.206, 0.315, 0.505, 0.692, 0.846]) {
        const r = y < 0.17 ? 0.036 : y < 0.25 ? 0.03 : 0.022 - y * 0.016
        band(ctx, r, y, 0.011, y === 0.315 || y === 0.692 ? sky : trim, sides)
        band(ctx, r + 0.0012, y + 0.007, 0.003, brass, sides)
      }
      for (const y of [0.068, 0.09, 0.108, 0.19]) band(ctx, y < 0.1 ? 0.037 : 0.032, y, 0.003, sky, sides)
      for (const [y, r] of [[0.325, 0.028], [0.511, 0.023], [0.698, 0.017], [0.851, 0.012], [0.985, 0.009]]) {
        ringGuide(ctx, r, 0.0026, y, 0.006 + r, brass, sides, seg)
      }
      ctx.add(pearl, new SphereGeometry(0.011, low ? 6 : 10, low ? 5 : 8).translate(0, 1.003, 0.006))

      const spoolX = 0.008, spoolY = 0.167, spoolZ = 0.068
      ctx.add(trim, new CylinderGeometry(0.016, 0.016, 0.07, sides).rotateX(Math.PI / 2).translate(0, spoolY, 0.04))
      const spool = (r: number, d: number, x: number, m: MeshBasicMaterial) =>
        ctx.add(m, new CylinderGeometry(r, r, d, sides).rotateZ(Math.PI / 2).translate(x, spoolY, spoolZ))
      spool(0.036, 0.045, spoolX, trim)
      spool(0.045, 0.038, spoolX, line)
      spool(0.056, 0.008, spoolX - 0.024, brass)
      spool(0.056, 0.008, spoolX + 0.024, brass)
      spool(0.017, 0.02, spoolX - 0.033, sky)
      ctx.add(brass, new TorusGeometry(0.055, 0.003, seg, sides).rotateY(Math.PI / 2).translate(spoolX + 0.024, spoolY, spoolZ))
      ctx.add(brass, new CylinderGeometry(0.005, 0.005, 0.057, sides).rotateX(-0.42).translate(spoolX - 0.043, spoolY - 0.021, spoolZ + 0.014))
      ctx.add(grip, new CylinderGeometry(0.01, 0.01, 0.027, sides).rotateZ(Math.PI / 2).translate(spoolX - 0.05, spoolY - 0.047, spoolZ + 0.026))
      tipOffset.set(0, 1.004, 0.014)
      break
    }

    case 'rod:reed': {
      // Reed Whisper: jade-olive bamboo with raised nodes, braided sage grip, copper reel & twin leaf accents, warm firefly dew tip.
      const reed = ctx.mat(0x638c5e, 0x3b5848)
      const node = ctx.mat(0x3f5d3e, 0x263a35)
      const linen = ctx.mat(0x9cb07d, 0x5c6e59)
      const copper = ctx.mat(0xbe774b, 0x8e5c45)
      const leaf = ctx.mat(0x7aa668, 0x456b53, { doubleSide: true })
      const line = ctx.mat(0xcad5b0, 0x8fa389)
      const amber = ctx.mat(0xf5c869, 0xffd275, { glow: 0xffd275, glowScale: 1.24, shimmerSpeed: 2.1 })

      addClassicShaft(ctx, reed, sides, [
        [0, 0.14], [0.019, 0.14], [0.016, 0.3], [0.013, 0.48], [0.01, 0.66], [0.006, 0.85], [0.0032, 0.99], [0, 0.99],
      ])
      addClassicShaft(ctx, linen, sides, [
        [0, 0], [0.026, 0], [0.034, 0.016], [0.035, 0.08], [0.031, 0.14], [0.033, 0.185], [0.026, 0.212], [0, 0.212],
      ])
      for (let i = 0; i < (low ? 4 : 7); i++) {
        const y = 0.028 + i * (low ? 0.044 : 0.024)
        band(ctx, 0.0355, y, 0.005, copper, sides)
      }
      for (const [y, r] of [[0.3, 0.0195], [0.48, 0.016], [0.66, 0.0125], [0.85, 0.0085]]) {
        band(ctx, r, y, 0.016, node, sides)
        band(ctx, r + 0.001, y + 0.011, 0.004, amber, sides)
      }
      band(ctx, 0.034, 0.01, 0.016, copper, sides)
      band(ctx, 0.034, 0.196, 0.018, copper, sides)
      const leafShape = new Shape()
      leafShape.moveTo(0, 0)
      leafShape.quadraticCurveTo(0.026, 0.04, 0.006, 0.105)
      leafShape.quadraticCurveTo(-0.018, 0.045, 0, 0)
      const lg1 = new ExtrudeGeometry(leafShape, { depth: 0.002, bevelEnabled: false, curveSegments: low ? 3 : 6 })
      lg1.rotateZ(-0.58).rotateY(0.3).translate(0.012, 0.215, 0.006)
      ctx.add(leaf, lg1)
      if (!low) {
        const lg2 = new ExtrudeGeometry(leafShape, { depth: 0.002, bevelEnabled: false, curveSegments: 6 })
        lg2.scale(0.75, 0.78, 1).rotateZ(0.65).rotateY(-0.5).translate(-0.012, 0.225, -0.002)
        ctx.add(leaf, lg2)
      }
      for (const [y, r] of [[0.32, 0.026], [0.5, 0.022], [0.68, 0.016], [0.87, 0.011], [0.985, 0.009]]) {
        ringGuide(ctx, r, 0.0026, y, 0.006 + r, copper, sides, seg)
      }
      ctx.add(amber, new SphereGeometry(0.012, low ? 6 : 10, low ? 5 : 8).translate(0, 1.002, 0.005))
      if (!low) ctx.halo(0xffcc68, 0.11, 0.35, [0, 1.002, 0.005], 2.1)

      const sx = 0.008, sy = 0.168, sz = 0.068
      ctx.add(copper, new CylinderGeometry(0.013, 0.013, 0.072, sides).rotateX(Math.PI / 2).translate(0, sy, 0.039))
      const spool = (r: number, d: number, x: number, m: MeshBasicMaterial) =>
        ctx.add(m, new CylinderGeometry(r, r, d, sides).rotateZ(Math.PI / 2).translate(x, sy, sz))
      spool(0.033, 0.044, sx, node)
      spool(0.043, 0.036, sx, line)
      spool(0.055, 0.007, sx - 0.022, copper)
      spool(0.055, 0.007, sx + 0.022, copper)
      ctx.add(amber, new CylinderGeometry(0.012, 0.012, 0.056, sides).rotateZ(Math.PI / 2).translate(sx, sy, sz))
      ctx.add(copper, new CylinderGeometry(0.005, 0.005, 0.055, sides).rotateX(-0.42).translate(sx - 0.039, sy - 0.021, sz + 0.014))
      ctx.add(node, new CylinderGeometry(0.01, 0.01, 0.026, sides).rotateZ(Math.PI / 2).translate(sx - 0.046, sy - 0.045, sz + 0.024))
      tipOffset.set(0, 1.002, 0.013)
      break
    }

    case 'rod:lantern': {
      // Lantern Line: lacquered cedar shaft, indigo cord handle, antique-gold drum reel, hanging glowing shrine lantern charm near tip.
      const cedar = ctx.mat(0x7c3e32, 0x472830)
      const iron = ctx.mat(0x2f313e, 0x1c1e2e)
      const indigo = ctx.mat(0x323b59, 0x222943)
      const gold = ctx.mat(0xdfb05a, 0xb08a58)
      const line = ctx.mat(0xf5e5c3, 0xb59c87)
      const flame = ctx.mat(0xffcb66, 0xffd27a, { glow: 0xffbe54, glowScale: 1.38, shimmerSpeed: 3.2 })

      addClassicShaft(ctx, cedar, sides, [
        [0, 0.13], [0.021, 0.13], [0.018, 0.25], [0.013, 0.48], [0.0095, 0.68], [0.006, 0.88], [0.0035, 0.99], [0, 0.99],
      ])
      addClassicShaft(ctx, indigo, sides, [
        [0, 0], [0.028, 0], [0.036, 0.02], [0.037, 0.09], [0.033, 0.155], [0.035, 0.195], [0.026, 0.215], [0, 0.215],
      ])
      for (const y of [0.012, 0.068, 0.125, 0.198, 0.34, 0.56, 0.78]) {
        const r = y < 0.18 ? 0.0375 : y < 0.24 ? 0.031 : 0.021 - y * 0.014
        band(ctx, r, y, 0.012, gold, sides)
        if (y > 0.2) band(ctx, r + 0.001, y - 0.008, 0.004, iron, sides)
      }
      for (const [y, r] of [[0.345, 0.029], [0.565, 0.022], [0.785, 0.015], [0.985, 0.01]]) {
        ringGuide(ctx, r, 0.003, y, 0.007 + r, iron, sides, seg)
        ctx.add(flame, new SphereGeometry(0.005, 6, 5).translate(0, y - r - 0.002, 0.008))
      }
      ctx.add(iron, new CylinderGeometry(0.0032, 0.004, 0.072, 6).rotateX(1.15).translate(0, 0.922, 0.034))
      ctx.add(gold, new TorusGeometry(0.011, 0.002, 5, 8).rotateY(Math.PI / 2).translate(0, 0.928, 0.066))
      ctx.add(iron, new BoxGeometry(0.028, 0.007, 0.028).translate(0, 0.908, 0.066))
      ctx.add(iron, new ConeGeometry(0.025, 0.016, 4).rotateY(Math.PI / 4).translate(0, 0.919, 0.066))
      ctx.add(flame, new BoxGeometry(0.021, 0.034, 0.021).translate(0, 0.888, 0.066))
      ctx.add(iron, new BoxGeometry(0.027, 0.007, 0.027).translate(0, 0.869, 0.066))
      if (!low) ctx.halo(0xffb84f, 0.2, 0.56, [0, 0.888, 0.066], 3.2)
      ctx.add(gold, new SphereGeometry(0.01, 8, 6).translate(0, 1.0, 0.004))

      const sx = 0.009, sy = 0.168, sz = 0.071
      ctx.add(iron, new CylinderGeometry(0.015, 0.015, 0.072, sides).rotateX(Math.PI / 2).translate(0, sy, 0.04))
      const spool = (r: number, d: number, x: number, m: MeshBasicMaterial) =>
        ctx.add(m, new CylinderGeometry(r, r, d, sides).rotateZ(Math.PI / 2).translate(x, sy, sz))
      spool(0.048, 0.042, sx, line)
      spool(0.061, 0.009, sx - 0.025, gold)
      spool(0.061, 0.009, sx + 0.025, gold)
      spool(0.056, 0.005, sx - 0.03, iron)
      spool(0.056, 0.005, sx + 0.03, iron)
      ctx.add(flame, new CylinderGeometry(0.016, 0.016, 0.066, sides).rotateZ(Math.PI / 2).translate(sx, sy, sz))
      ctx.add(gold, new CylinderGeometry(0.005, 0.005, 0.06, sides).rotateX(-0.4).translate(sx - 0.044, sy - 0.022, sz + 0.014))
      ctx.add(cedar, new CylinderGeometry(0.011, 0.011, 0.028, sides).rotateZ(Math.PI / 2).translate(sx - 0.052, sy - 0.05, sz + 0.026))
      tipOffset.set(0, 1.002, 0.015)
      break
    }

    case 'rod:aurora': {
      // Aurora Spinner: frosted teal-indigo shaft, pearl handle, modern silver spinning reel, shimmering aqua/lavender crystal guides & prism finial.
      const teal = ctx.mat(0x316a84, 0x224163)
      const pearl = ctx.mat(0xd3e3ef, 0x7c8ea8)
      const silver = ctx.mat(0xc8d8e6, 0x8ea3bd)
      const violet = ctx.mat(0x9a7de0, 0x7c68c9, { glow: 0xb799ff, glowScale: 1.32, altGlow: 0x6ff5df, shimmerSpeed: 1.9, shimmerBase: 1.2 })
      const aqua = ctx.mat(0x66e0d2, 0x64e2d6, { glow: 0x79ffe8, glowScale: 1.36, altGlow: 0xb799ff, shimmerSpeed: 1.9 })
      const line = ctx.mat(0xcafbf5, 0x89d6da)

      addClassicShaft(ctx, teal, sides, [
        [0, 0.13], [0.02, 0.13], [0.017, 0.25], [0.0125, 0.48], [0.009, 0.68], [0.0055, 0.87], [0.0032, 0.985], [0, 0.985],
      ])
      addClassicShaft(ctx, pearl, sides, [
        [0, 0], [0.027, 0], [0.035, 0.018], [0.037, 0.075], [0.03, 0.125], [0.032, 0.175], [0.025, 0.21], [0, 0.21],
      ])
      for (const y of [0.016, 0.128, 0.205, 0.36, 0.56, 0.74, 0.89]) {
        const r = y < 0.2 ? 0.034 : 0.021 - y * 0.014
        band(ctx, r, y, 0.014, y === 0.36 || y === 0.74 ? aqua : violet, sides)
        band(ctx, r + 0.001, y + 0.009, 0.004, silver, sides)
      }
      for (const [y, r] of [[0.36, 0.031], [0.56, 0.024], [0.74, 0.018], [0.89, 0.013], [0.985, 0.01]]) {
        ringGuide(ctx, r, 0.0026, y, 0.007 + r, silver, sides, seg)
        ctx.add(y === 0.56 || y === 0.89 ? violet : aqua, new OctahedronGeometry(0.0075, 0).translate(0, y, 0.009 + r * 2))
      }
      ctx.add(aqua, new CylinderGeometry(0.002, 0.013, 0.032, low ? 5 : 6).translate(0, 1.012, 0.005))
      ctx.add(violet, new CylinderGeometry(0.013, 0.004, 0.02, low ? 5 : 6).translate(0, 0.988, 0.005))
      if (!low) ctx.halo(0x88f5e8, 0.18, 0.55, [0, 1.005, 0.005], 2.0)

      const sy = 0.155, sz = 0.072
      ctx.add(silver, new CylinderGeometry(0.009, 0.012, 0.068, sides).rotateX(1.22).translate(0, sy + 0.016, 0.038))
      ctx.add(teal, new CylinderGeometry(0.027, 0.02, 0.064, sides).rotateX(Math.PI / 2).translate(0, sy - 0.01, sz - 0.004))
      ctx.add(aqua, new CylinderGeometry(0.036, 0.034, 0.036, sides).rotateX(Math.PI / 2).translate(0, sy - 0.01, sz + 0.035))
      ctx.add(line, new CylinderGeometry(0.032, 0.032, 0.028, sides).rotateX(Math.PI / 2).translate(0, sy - 0.01, sz + 0.036))
      ctx.add(silver, new TorusGeometry(0.044, 0.0032, seg, sides, Math.PI * 1.15).rotateZ(-0.55).translate(0, sy - 0.01, sz + 0.03))
      ctx.add(violet, new SphereGeometry(0.014, low ? 6 : 10, low ? 5 : 8).translate(0, sy - 0.01, sz + 0.058))
      ctx.add(silver, new CylinderGeometry(0.005, 0.005, 0.058, sides).rotateZ(Math.PI / 2).translate(-0.03, sy - 0.01, sz - 0.006))
      ctx.add(pearl, new CylinderGeometry(0.01, 0.01, 0.026, sides).rotateX(Math.PI / 2).translate(-0.058, sy - 0.01, sz + 0.008))
      tipOffset.set(0, 1.022, 0.012)
      break
    }

    case 'rod:starfall': {
      // Starfall: midnight-indigo blank with champagne-gold spiral inlays, velvet ribbed grip, glowing star-hub astral reel & beveled gold star finial.
      const navy = ctx.mat(0x232957, 0x191c40)
      const velvet = ctx.mat(0x20254a, 0x151835)
      const gold = ctx.mat(0xdfaa46, 0xffcf6a, { glow: 0xffdc80, glowScale: 1.16 })
      const rose = ctx.mat(0xd69e8e, 0xb08498)
      const star = ctx.mat(0xf0bc4f, 0xffe68a, { glow: 0xffe896, glowScale: 1.24, shimmerSpeed: 2.6 })
      const tipStar = ctx.mat(0xf2c256, 0xfff0a6, { glow: 0xffea96, glowScale: 1.38, shimmerSpeed: 2.6 })
      const line = ctx.mat(0xdeeaff, 0xa8c3f7)

      addClassicShaft(ctx, navy, sides, [
        [0, 0.13], [0.022, 0.13], [0.0185, 0.25], [0.013, 0.49], [0.0095, 0.69], [0.006, 0.88], [0.0036, 0.98], [0, 0.98],
      ])
      addClassicShaft(ctx, velvet, sides, [
        [0, 0], [0.029, 0], [0.037, 0.02], [0.039, 0.075], [0.031, 0.12], [0.034, 0.175], [0.026, 0.212], [0, 0.212],
      ])
      ctx.add(star, new OctahedronGeometry(0.022, 0).translate(0, -0.015, 0))
      for (const y of [0.014, 0.088, 0.13, 0.206, 0.32, 0.47, 0.63, 0.78, 0.9]) {
        const r = y < 0.2 ? 0.0365 : 0.023 - y * 0.015
        band(ctx, r, y, 0.011, y === 0.32 || y === 0.63 || y === 0.9 ? gold : rose, sides)
        if (y > 0.25 && !low) {
          ctx.add(star, new TorusGeometry(r + 0.001, 0.0022, 5, sides).rotateX(0.32).translate(0, y + 0.038, 0))
        }
      }
      for (const [y, r] of [[0.33, 0.031], [0.51, 0.025], [0.69, 0.019], [0.85, 0.014], [0.975, 0.011]]) {
        ringGuide(ctx, r, 0.0028, y, 0.007 + r, gold, sides, seg)
        if (!low) {
          ctx.add(star, new OctahedronGeometry(0.0055, 0).translate(r + 0.003, y, 0.007 + r))
          ctx.add(star, new OctahedronGeometry(0.0055, 0).translate(-r - 0.003, y, 0.007 + r))
        }
      }
      const finial = makeStarGeo(0.034, 0.015, 0.01, low)
      finial.translate(0, 1.012, 0.006)
      ctx.add(tipStar, finial)
      if (!low) {
        ctx.add(gold, new TorusGeometry(0.044, 0.0024, 5, 16).rotateX(0.95).rotateY(0.5).translate(0, 1.012, 0.006))
        ctx.halo(0xffe084, 0.24, 0.58, [0, 1.012, 0.006], 2.6)
      }

      const sx = 0.009, sy = 0.168, sz = 0.072
      ctx.add(gold, new CylinderGeometry(0.015, 0.015, 0.074, sides).rotateX(Math.PI / 2).translate(0, sy, 0.04))
      const spool = (r: number, d: number, x: number, m: MeshBasicMaterial) =>
        ctx.add(m, new CylinderGeometry(r, r, d, sides).rotateZ(Math.PI / 2).translate(x, sy, sz))
      spool(0.04, 0.046, sx, navy)
      spool(0.049, 0.038, sx, line)
      spool(0.062, 0.008, sx - 0.025, gold)
      spool(0.062, 0.008, sx + 0.025, gold)
      ctx.add(star, new TorusGeometry(0.059, 0.0032, seg, sides).rotateY(Math.PI / 2).translate(sx + 0.03, sy, sz))
      ctx.add(star, new TorusGeometry(0.059, 0.0032, seg, sides).rotateY(Math.PI / 2).translate(sx - 0.03, sy, sz))
      ctx.add(star, new CylinderGeometry(0.016, 0.016, 0.068, sides).rotateZ(Math.PI / 2).translate(sx, sy, sz))
      ctx.add(gold, new CylinderGeometry(0.0055, 0.0055, 0.062, sides).rotateX(-0.42).translate(sx - 0.045, sy - 0.022, sz + 0.014))
      ctx.add(star, new OctahedronGeometry(0.015, 0).translate(sx - 0.052, sy - 0.052, sz + 0.026))
      tipOffset.set(0, 1.028, 0.012)
      break
    }
  }

  const out = finalize(id, ctx)
  return { ...out, tipOffset }
}

// ------------------------------------------------------------------ the five bobbers
export function makeBobber(id: RodId = 'starter', low = false): BobberAssembly {
  const ctx = makeContext()
  let lineAnchorY = 0.09

  switch (id) {
    case 'starter': {
      // Cloud Puff bobber: soft cumulus puffs with a sky-blue underside cushion & brass eyelet.
      const puff = ctx.mat(0xfffdf8, 0xd8e2f4, { glow: 0xe6f2ff, glowScale: 1.15 })
      const sky = ctx.mat(0x7cb2dc, 0x678ec0, { glow: 0x9cd2ff, glowScale: 1.12 })
      const brass = ctx.mat(0xc99648, 0xa2836a)
      const segW = low ? 7 : 12
      const segH = low ? 5 : 9
      ctx.add(puff, new SphereGeometry(0.042, segW, segH).scale(1.1, 0.85, 1.0).translate(0, 0.022, 0))
      ctx.add(puff, new SphereGeometry(0.031, segW, segH).translate(-0.034, 0.014, 0.006))
      ctx.add(puff, new SphereGeometry(0.03, segW, segH).translate(0.035, 0.012, -0.004))
      if (!low) {
        ctx.add(puff, new SphereGeometry(0.025, segW, segH).translate(-0.012, 0.044, -0.008))
        ctx.add(puff, new SphereGeometry(0.023, segW, segH).translate(0.022, 0.034, 0.014))
      }
      ctx.add(sky, new SphereGeometry(0.04, segW, segH).scale(1.35, 0.42, 1.05).translate(0, -0.005, 0))
      ctx.add(brass, new CylinderGeometry(0.005, 0.005, 0.045, 5).translate(0, 0.068, 0))
      ctx.add(brass, new TorusGeometry(0.011, 0.0028, 5, 8).translate(0, 0.092, 0))
      lineAnchorY = 0.094
      break
    }

    case 'rod:reed': {
      // Acorn bobber: glossy chestnut nut, textured dark oak cap, twig stem & tilted sage leaf.
      const nut = ctx.mat(0x945f35, 0x5c3c2d)
      const cap = ctx.mat(0x4f3523, 0x2f201e)
      const leaf = ctx.mat(0x7ca666, 0x456b53, { doubleSide: true })
      const dew = ctx.mat(0xf5c869, 0xffd275, { glow: 0xffd275, glowScale: 1.28, shimmerSpeed: 2.3 })
      const sides = low ? 7 : 12

      ctx.add(nut, new LatheGeometry([
        new Vector2(0, -0.022), new Vector2(0.009, -0.014), new Vector2(0.033, 0.004),
        new Vector2(0.044, 0.028), new Vector2(0.042, 0.046), new Vector2(0, 0.046),
      ], sides))
      ctx.add(cap, new LatheGeometry([
        new Vector2(0.045, 0.036), new Vector2(0.053, 0.042), new Vector2(0.05, 0.058),
        new Vector2(0.036, 0.072), new Vector2(0.012, 0.078), new Vector2(0, 0.078),
      ], sides))
      ctx.add(dew, new TorusGeometry(0.048, 0.003, 5, sides).rotateX(Math.PI / 2).translate(0, 0.04, 0))
      ctx.add(cap, new CylinderGeometry(0.0055, 0.007, 0.034, 6).rotateZ(-0.2).translate(0.004, 0.09, 0))
      const leafShape = new Shape()
      leafShape.moveTo(0, 0)
      leafShape.quadraticCurveTo(0.026, 0.018, 0.046, 0.004)
      leafShape.quadraticCurveTo(0.022, -0.016, 0, 0)
      const lg = new ExtrudeGeometry(leafShape, { depth: 0.003, bevelEnabled: false, curveSegments: low ? 3 : 6 })
      lg.rotateX(-0.35).rotateZ(0.45).translate(0.004, 0.08, 0)
      ctx.add(leaf, lg)
      lineAnchorY = 0.106
      break
    }

    case 'rod:lantern': {
      // Lantern bobber: glowing miniature four-pane shrine lantern with dark cedar roof, posts & warm amber halo.
      const cedar = ctx.mat(0x3a2a2a, 0x221b26)
      const gold = ctx.mat(0xdfb05a, 0xb58d58)
      const core = ctx.mat(0xffcf6e, 0xffd578, { glow: 0xffc052, glowScale: 1.4, shimmerSpeed: 3.0 })

      ctx.add(cedar, new BoxGeometry(0.068, 0.014, 0.068).translate(0, 0.002, 0))
      ctx.add(core, new BoxGeometry(0.052, 0.066, 0.052).translate(0, 0.042, 0))
      ctx.add(cedar, new BoxGeometry(0.072, 0.011, 0.072).translate(0, 0.078, 0))
      ctx.add(cedar, new ConeGeometry(0.062, 0.036, 4).rotateY(Math.PI / 4).translate(0, 0.098, 0))
      if (!low) {
        for (const x of [-0.026, 0.026]) {
          for (const z of [-0.026, 0.026]) {
            ctx.add(cedar, new BoxGeometry(0.007, 0.072, 0.007).translate(x, 0.042, z))
          }
        }
        ctx.halo(0xffbb54, 0.32, 0.65, [0, 0.042, 0], 3.0)
      }
      ctx.add(gold, new TorusGeometry(0.013, 0.003, 5, 8).translate(0, 0.122, 0))
      lineAnchorY = 0.125
      break
    }

    case 'rod:aurora': {
      // Crystal bobber: faceted double-ended aurora prism in mint-aqua & lavender with silver collar and side shards.
      const aqua = ctx.mat(0x28bfb2, 0x62e5db, { glow: 0x7effea, glowScale: 1.34, altGlow: 0xbc9bff, shimmerSpeed: 1.8 })
      const violet = ctx.mat(0x7754d6, 0x8973db, { glow: 0xc2a3ff, glowScale: 1.32, altGlow: 0x7effea, shimmerSpeed: 1.8, shimmerBase: 1.4 })
      const silver = ctx.mat(0xbccede, 0x93a8c4)
      const sides = low ? 5 : 6

      ctx.add(aqua, new CylinderGeometry(0.036, 0.004, 0.056, sides).translate(0, 0.014, 0))
      ctx.add(violet, new CylinderGeometry(0.003, 0.036, 0.06, sides).translate(0, 0.072, 0))
      ctx.add(silver, new TorusGeometry(0.038, 0.0045, 5, sides).rotateX(Math.PI / 2).translate(0, 0.042, 0))
      if (!low) {
        ctx.add(violet, new CylinderGeometry(0.002, 0.014, 0.045, 5).rotateZ(0.45).translate(-0.038, 0.048, 0.01))
        ctx.add(aqua, new CylinderGeometry(0.002, 0.012, 0.04, 5).rotateZ(-0.42).translate(0.036, 0.042, -0.008))
        ctx.halo(0x88f5eb, 0.3, 0.58, [0, 0.048, 0], 1.9)
      }
      ctx.add(silver, new TorusGeometry(0.012, 0.0028, 5, 8).translate(0, 0.11, 0))
      lineAnchorY = 0.114
      break
    }

    case 'rod:starfall': {
      // Star bobber: chunky beveled 5-point celestial gold star with glowing core & delicate tilted orbital ring.
      const gold = ctx.mat(0xc88a22, 0xffd578, { glow: 0xffe08a, glowScale: 1.24 })
      const core = ctx.mat(0xeab038, 0xfff5be, { glow: 0xfff0aa, glowScale: 1.36, shimmerSpeed: 2.5 })

      const body = makeStarGeo(0.064, 0.029, 0.022, low)
      body.rotateX(-0.18).translate(0, 0.044, 0)
      ctx.add(core, body)
      if (!low) {
        ctx.add(gold, new TorusGeometry(0.072, 0.0032, 5, 20).rotateX(1.15).rotateY(0.4).translate(0, 0.044, 0))
        ctx.add(core, new OctahedronGeometry(0.01, 0).translate(0.068, 0.06, 0.02))
        ctx.halo(0xffe288, 0.34, 0.68, [0, 0.044, 0], 2.5)
      }
      ctx.add(gold, new TorusGeometry(0.012, 0.003, 5, 8).translate(0, 0.112, -0.006))
      lineAnchorY = 0.114
      break
    }
  }

  const out = finalize(id, ctx)
  return { ...out, lineAnchorY }
}
