import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry,
  Float32BufferAttribute, FrontSide, Group, LatheGeometry, LinearFilter, LinearMipmapLinearFilter,
  type Material, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry,
  RepeatWrapping, ShaderMaterial, SRGBColorSpace, type Texture, TorusGeometry, Vector2, Vector3,
} from 'three'

export const HERO_BOTTLE_IDS = [53400, 67370, 52802] as const
export type HeroBottleId = (typeof HERO_BOTTLE_IDS)[number]

export interface HeroBottleMeta {
  id: HeroBottleId
  shortName: string
  house: string
  name: string
  challenge: string
  ml: string
  accent: string
  caustic: string
  referenceUrl: string
  photoNote: string
}

export const HERO_BOTTLES: Readonly<Record<HeroBottleId, HeroBottleMeta>> = {
  53400: {
    id: 53400,
    shortName: 'Gentle Fluidity Silver',
    house: 'Maison Francis Kurkdjian',
    name: 'Gentle Fluidity Silver',
    challenge: 'faceted glass block · embossed FK · chrome cap',
    ml: '70 ml',
    accent: '#cfd8e4',
    caustic: '#dbe6f5',
    referenceUrl: 'https://www.fragrantica.com/perfume/Maison-Francis-Kurkdjian/Gentle-Fluidity-Silver-53400.html',
    photoNote: 'heavy chamfered square flint-glass block, sloped facets, molded FK monogram, chrome collar & faceted cap',
  },
  67370: {
    id: 67370,
    shortName: 'Imagination',
    house: 'Louis Vuitton',
    name: 'Imagination',
    challenge: 'rounded cylinder · aqua liquid · dip tube · LV cap',
    ml: '100 ml',
    accent: '#69c9c9',
    caustic: '#59cfcd',
    referenceUrl: 'https://www.fragrantica.com/perfume/Louis-Vuitton/Imagination-67370.html',
    photoNote: 'sleek cylindrical apothecary bottle, stepped glass flange, aquamarine juice, black T-cap with LV disc',
  },
  52802: {
    id: 52802,
    shortName: 'Stronger With You Intensely',
    house: 'Giorgio Armani',
    name: 'Emporio Armani Stronger With You Intensely',
    challenge: 'heavy gunmetal dome cap · interlocking rings · amber glass',
    ml: '100 ml',
    accent: '#d8661c',
    caustic: '#ec6814',
    referenceUrl: 'https://www.fragrantica.com/perfume/Giorgio-Armani/Emporio-Armani-Stronger-With-You-Intensely-52802.html',
    photoNote: 'broad rounded shoulders, thick clear base pedestal, deep cognac juice, heavy gunmetal dome cap & rings',
  },
}

export function isHeroBottle(id: number): id is HeroBottleId {
  return (HERO_BOTTLE_IDS as readonly number[]).includes(id)
}

export interface HeroBottleHandle {
  id: HeroBottleId
  group: Group
  triangles: number
  drawCalls: number
  meta: HeroBottleMeta
  setNight(isNight: boolean): void
  dispose(): void
}

interface BuildOpts {
  low: boolean
  isNight: boolean
}

class DisposalBag {
  geometries = new Set<BufferGeometry>()
  materials = new Set<Material>()
  textures = new Set<Texture>()
  nightCallbacks: Array<(night: boolean) => void> = []

  geo<T extends BufferGeometry>(g: T): T { this.geometries.add(g); return g }
  mat<T extends Material>(m: T): T { this.materials.add(m); return m }
  tex<T extends Texture>(t: T): T { this.textures.add(t); return t }
  onNight(fn: (night: boolean) => void) { this.nightCallbacks.push(fn) }

  dispose() {
    for (const g of this.geometries) g.dispose()
    for (const m of this.materials) m.dispose()
    for (const t of this.textures) t.dispose()
    this.geometries.clear()
    this.materials.clear()
    this.textures.clear()
  }
}

// -----------------------------------------------------------------------------
// Procedural geometry builders
// -----------------------------------------------------------------------------

interface RingSpec {
  y: number
  hx: number
  hz: number
  bevel: number
}

/**
 * Generates an octagonal/chamfered rectangle ring lying in XZ (CCW from +Y looking down,
 * so outward normals point radially outward).
 */
function octagonalProfile(hx: number, hz: number, bevel: number, roundSegs = 0): Array<[number, number]> {
  const b = Math.min(bevel, hx * 0.92, hz * 0.92)
  const ix = Math.max(0.0005, hx - b)
  const iz = Math.max(0.0005, hz - b)
  if (roundSegs <= 0) {
    return [
      [-ix, hz],
      [ix, hz],
      [hx, iz],
      [hx, -iz],
      [ix, -hz],
      [-ix, -hz],
      [-hx, -iz],
      [-hx, iz],
    ]
  }
  const corners: Array<[number, number, number, number]> = [
    [-ix, hz - b, Math.PI * 0.5, Math.PI], // wait: trace directly from explicit edge angles
    [ix, iz, 0, Math.PI * 0.5],
    [ix, -iz, Math.PI * 1.5, Math.PI * 2],
    [-ix, -iz, Math.PI, Math.PI * 1.5],
  ]
  const pts: Array<[number, number]> = []
  const ordered: Array<[number, number, number, number]> = [
    [-ix, iz, Math.PI * 0.5, Math.PI],
    [-ix, -iz, Math.PI, Math.PI * 1.5],
    [ix, -iz, Math.PI * 1.5, Math.PI * 2],
    [ix, iz, 0, Math.PI * 0.5],
  ]
  void corners
  // Traverse CCW looking from +Y (front +Z left->right, right +X front->back, back -Z, left -X)
  const ccw: Array<[number, number, number, number]> = [
    [-ix, iz, Math.PI, Math.PI * 0.5],
    [ix, iz, Math.PI * 0.5, 0],
    [ix, -iz, 0, -Math.PI * 0.5],
    [-ix, -iz, -Math.PI * 0.5, -Math.PI],
  ]
  void ordered
  for (const [cx, cz, a0, a1] of ccw) {
    for (let s = 0; s <= roundSegs; s++) {
      const a = a0 + ((a1 - a0) * s) / roundSegs
      pts.push([cx + Math.cos(a) * b, cz + Math.sin(a) * b])
    }
  }
  return pts
}

/**
 * Builds a closed faceted chamfered prism loft from `rings`.
 * When `flatPanels` is true, each facet keeps sharp edges so optical glass plates reflect cleanly
 * while chamfer strips flash along 45° diagonals.
 */
function buildFacetedLoft(rings: RingSpec[], flatPanels = true, roundSegs = 0): BufferGeometry {
  const profiles = rings.map((r) => octagonalProfile(r.hx, r.hz, r.bevel, roundSegs))
  const sides = profiles[0].length
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const pushTri = (a: Vector3, b: Vector3, c: Vector3, ua: [number, number], ub: [number, number], uc: [number, number]) => {
    const base = positions.length / 3
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1])
    indices.push(base, base + 1, base + 2)
  }

  const yMin = rings[0].y
  const yMax = rings[rings.length - 1].y
  const ySpan = Math.max(0.0001, yMax - yMin)

  if (flatPanels) {
    for (let i = 0; i < rings.length - 1; i++) {
      const y0 = rings[i].y, y1 = rings[i + 1].y
      const v0 = (y0 - yMin) / ySpan, v1 = (y1 - yMin) / ySpan
      for (let s = 0; s < sides; s++) {
        const sNext = (s + 1) % sides
        const p00 = profiles[i][s], p10 = profiles[i][sNext]
        const p01 = profiles[i + 1][s], p11 = profiles[i + 1][sNext]
        const a = new Vector3(p00[0], y0, p00[1])
        const b = new Vector3(p10[0], y0, p10[1])
        const c = new Vector3(p11[0], y1, p11[1])
        const d = new Vector3(p01[0], y1, p01[1])
        const u0 = s / sides, u1 = (s + 1) / sides
        pushTri(a, b, c, [u0, v0], [u1, v0], [u1, v1])
        pushTri(a, c, d, [u0, v0], [u1, v1], [u0, v1])
      }
    }
    const botCenter = new Vector3(0, yMin, 0)
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides
      const p0 = profiles[0][s], p1 = profiles[0][sNext]
      pushTri(botCenter, new Vector3(p1[0], yMin, p1[1]), new Vector3(p0[0], yMin, p0[1]), [0.5, 0.5], [1, 0], [0, 0])
    }
    const topCenter = new Vector3(0, yMax, 0)
    const last = profiles[rings.length - 1]
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides
      const p0 = last[s], p1 = last[sNext]
      pushTri(topCenter, new Vector3(p0[0], yMax, p0[1]), new Vector3(p1[0], yMax, p1[1]), [0.5, 0.5], [0, 1], [1, 1])
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }

  // Smooth loft for liquid / inner core
  const ringCount = rings.length
  const cols = sides + 1
  for (let i = 0; i < ringCount; i++) {
    const y = rings[i].y
    const v = (y - yMin) / ySpan
    for (let s = 0; s <= sides; s++) {
      const p = profiles[i][s % sides]
      positions.push(p[0], y, p[1])
      uvs.push(s / sides, v)
    }
  }
  for (let i = 0; i < ringCount - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const a = i * cols + s
      const b = a + 1
      const c = a + cols + 1
      const d = a + cols
      indices.push(a, b, c, a, c, d)
    }
  }
  const botIdx = positions.length / 3
  positions.push(0, yMin, 0); uvs.push(0.5, 0)
  for (let s = 0; s < sides; s++) indices.push(botIdx, s + 1, s)
  const topIdx = positions.length / 3
  positions.push(0, yMax, 0); uvs.push(0.5, 1)
  const lastRow = (ringCount - 1) * cols
  for (let s = 0; s < sides; s++) indices.push(topIdx, lastRow + s, lastRow + s + 1)

  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/** Superellipse loft for organic luxury silhouettes like Stronger With You Intensely. */
interface SuperRing {
  y: number
  rx: number
  rz: number
  power: number
}

function buildSuperellipseLoft(rings: SuperRing[], radialSegs: number, closeCaps = true): BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const yMin = rings[0].y
  const yMax = rings[rings.length - 1].y
  const ySpan = Math.max(0.0001, yMax - yMin)
  const cols = radialSegs + 1

  for (let i = 0; i < rings.length; i++) {
    const r = rings[i]
    const v = (r.y - yMin) / ySpan
    const inv = 2 / r.power
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs
      const theta = u * Math.PI * 2
      const ca = Math.cos(theta)
      const sa = Math.sin(theta)
      const x = Math.sign(ca) * Math.pow(Math.abs(ca), inv) * r.rx
      const z = -Math.sign(sa) * Math.pow(Math.abs(sa), inv) * r.rz
      positions.push(x, r.y, z)
      uvs.push(u, v)
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = i * cols + s
      const b = a + 1
      const c = a + cols + 1
      const d = a + cols
      indices.push(a, b, c, a, c, d)
    }
  }
  if (closeCaps) {
    const botIdx = positions.length / 3
    positions.push(0, yMin, 0); uvs.push(0.5, 0)
    for (let s = 0; s < radialSegs; s++) indices.push(botIdx, s + 1, s)
    const topIdx = positions.length / 3
    positions.push(0, yMax, 0); uvs.push(0.5, 1)
    const lastRow = (rings.length - 1) * cols
    for (let s = 0; s < radialSegs; s++) indices.push(topIdx, lastRow + s, lastRow + s + 1)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  // Seam-average normals between s = 0 and s = radialSegs so reflections stay continuous
  const norm = geo.attributes.normal as BufferAttribute
  for (let i = 0; i < rings.length; i++) {
    const a = i * cols
    const b = a + radialSegs
    const nx = (norm.getX(a) + norm.getX(b)) * 0.5
    const ny = (norm.getY(a) + norm.getY(b)) * 0.5
    const nz = (norm.getZ(a) + norm.getZ(b)) * 0.5
    const len = Math.hypot(nx, ny, nz) || 1
    norm.setXYZ(a, nx / len, ny / len, nz / len)
    norm.setXYZ(b, nx / len, ny / len, nz / len)
  }
  return geo
}

function buildCurvedLabel(radius: number, height: number, arcRad: number, segs: number): BufferGeometry {
  return new CylinderGeometry(radius, radius, height, segs, 1, true, -arcRad * 0.5, arcRad)
}

function buildSuperellipseDecal(
  rx: number, rz: number, power: number,
  yBottom: number, yTop: number,
  xHalfWidth: number, offset: number,
  cols = 20, rows = 4,
): BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let r = 0; r <= rows; r++) {
    const v = r / rows
    const y = yBottom + (yTop - yBottom) * v
    for (let c = 0; c <= cols; c++) {
      const u = c / cols
      const x = (u * 2 - 1) * xHalfWidth
      const ratio = Math.min(0.985, Math.abs(x) / rx)
      const zPow = Math.max(0.001, 1 - Math.pow(ratio, power))
      const z = Math.pow(zPow, 1 / power) * rz
      const gx = Math.sign(x) * Math.pow(Math.max(1e-5, Math.abs(x) / rx), power - 1) / rx
      const gz = Math.pow(Math.max(1e-5, z / rz), power - 1) / rz
      const gLen = Math.hypot(gx, gz) || 1
      positions.push(x + (gx / gLen) * offset, y, z + (gz / gLen) * offset)
      uvs.push(u, v)
    }
  }
  const stride = cols + 1
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c
      const b = a + 1
      const d = a + stride
      const e = d + 1
      indices.push(a, b, e, a, e, d)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// -----------------------------------------------------------------------------
// Procedural PBR texture builders
// -----------------------------------------------------------------------------

function canvasTex(canvas: HTMLCanvasElement, srgb: boolean, anisotropy = 8): CanvasTexture {
  const tex = new CanvasTexture(canvas)
  if (srgb) tex.colorSpace = SRGBColorSpace
  tex.anisotropy = anisotropy
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  return tex
}

function heightToNormal(heightCanvas: HTMLCanvasElement, strength = 2.6): CanvasTexture {
  const w = heightCanvas.width, h = heightCanvas.height
  const srcCtx = heightCanvas.getContext('2d')!
  const src = srcCtx.getImageData(0, 0, w, h).data
  const out = document.createElement('canvas')
  out.width = w; out.height = h
  const dstCtx = out.getContext('2d')!
  const img = dstCtx.createImageData(w, h)
  const sample = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(w - 1, x))
    const cy = Math.max(0, Math.min(h - 1, y))
    return src[(cy * w + cx) * 4] / 255
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength
      const dy = (sample(x, y - 1) - sample(x, y + 1)) * strength
      const len = Math.hypot(-dx, -dy, 1) || 1
      const i = (y * w + x) * 4
      img.data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255)
      img.data[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255)
      img.data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255)
      img.data[i + 3] = 255
    }
  }
  dstCtx.putImageData(img, 0, 0)
  const tex = new CanvasTexture(out)
  tex.anisotropy = 4
  return tex
}

function makeBrushedNormal(bag: DisposalBag, vertical = false): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256; c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, 256, 256)
  let seed = 1337
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
  for (let i = 0; i < 620; i++) {
    const shade = Math.round(112 + rand() * 34)
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`
    if (vertical) ctx.fillRect(rand() * 256, 0, 1 + rand() * 1.4, 256)
    else ctx.fillRect(0, rand() * 256, 256, 1 + rand() * 1.4)
  }
  const tex = heightToNormal(c, 1.35)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(2, 2)
  return bag.tex(tex)
}

function makeThicknessMap(bag: DisposalBag, profile: (u: number, v: number) => number): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256; c.height = 256
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(256, 256)
  for (let y = 0; y < 256; y++) {
    const v = 1 - y / 255
    for (let x = 0; x < 256; x++) {
      const u = x / 255
      const g = Math.round(Math.max(0.05, Math.min(1, profile(u, v))) * 255)
      const i = (y * 256 + x) * 4
      img.data[i] = g
      img.data[i + 1] = g
      img.data[i + 2] = g
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new CanvasTexture(c)
  tex.wrapS = RepeatWrapping
  return bag.tex(tex)
}

function makeCausticTexture(bag: DisposalBag, tintHex: string, shape: 'rect' | 'round' | 'wide'): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512; c.height = 512
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 512, 512)
  const rx = shape === 'round' ? 120 : shape === 'wide' ? 168 : 152
  const rz = shape === 'round' ? 120 : shape === 'wide' ? 114 : 96
  ctx.save()
  ctx.translate(256, 256)
  ctx.scale(rx / 120, rz / 120)
  const shadow = ctx.createRadialGradient(0, 0, 14, 0, 0, 175)
  shadow.addColorStop(0, 'rgba(4, 3, 8, 0.78)')
  shadow.addColorStop(0.55, 'rgba(8, 6, 14, 0.44)')
  shadow.addColorStop(0.85, 'rgba(8, 6, 14, 0.12)')
  shadow.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = shadow
  ctx.beginPath()
  ctx.arc(0, 0, 175, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  const tint = new Color(tintHex)
  const rr = Math.round(tint.r * 255), gg = Math.round(tint.g * 255), bb = Math.round(tint.b * 255)
  ctx.save()
  ctx.translate(256 + 64, 256 + 34)
  ctx.scale(rx / 112, rz / 112)
  ctx.globalCompositeOperation = 'screen'
  const caustic = ctx.createRadialGradient(-8, -6, 4, 0, 0, 142)
  caustic.addColorStop(0, `rgba(${rr},${gg},${bb},0.65)`)
  caustic.addColorStop(0.4, `rgba(${rr},${gg},${bb},0.30)`)
  caustic.addColorStop(0.74, `rgba(${rr},${gg},${bb},0.08)`)
  caustic.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = caustic
  ctx.beginPath()
  ctx.arc(0, 0, 142, 0, Math.PI * 2)
  ctx.fill()
  // Soft refracted glass filament arc (blurred slightly for optical realism)
  ctx.strokeStyle = `rgba(255,255,255,0.28)`
  ctx.lineWidth = 6
  ctx.filter = 'blur(3px)'
  ctx.beginPath()
  ctx.arc(-8, -4, 58, -0.65, 1.35)
  ctx.stroke()
  ctx.restore()
  return bag.tex(canvasTex(c, true, 4))
}

/**
 * Physically tuned opaque Beer-Lambert optical liquid shader.
 * Values stay calibrated in LINEAR space (never blowing out to pastel milkshake!) and trace the
 * refracted ray against the virtual studio backdrop & fluted cabinet shelf rail behind the bottle.
 * Keeping the liquid opaque ensures Three.js's outer `MeshPhysicalMaterial` transmission pass
 * cleanly refracts and warps the juice, meniscus, curved dip tube, and base ring at glass corners!
 */
function makeLiquidMaterial(bag: DisposalBag, opts: {
  /** Linear-calibrated transmission tint (what white light turns into at thin center). */
  bodyColor: string
  /** Deep Beer-Lambert edge/shoulder absorption color. */
  deepColor: string
  /** High-contrast dark internal edge border. */
  edgeColor: string
  meniscusY: number
  meniscusHeight?: number
  clarity: number
  isNight: boolean
  dipTube?: { topY: number; bottomY: number; endX: number; endZ: number; radius: number }
  floorHighlightY?: number
  causticBands?: number
  /** World-space Y position of the shelf molding behind the bottle, matched to BottlePreview.ts */
  shelfY?: number
}): ShaderMaterial {
  const mat = new ShaderMaterial({
    uniforms: {
      uBody: { value: new Color(opts.bodyColor) },
      uDeep: { value: new Color(opts.deepColor) },
      uEdge: { value: new Color(opts.edgeColor) },
      uMeniscusY: { value: opts.meniscusY },
      uMeniscusH: { value: opts.meniscusHeight ?? 0.044 },
      uClarity: { value: opts.clarity },
      uNight: { value: opts.isNight ? 1 : 0 },
      uFloorY: { value: opts.floorHighlightY ?? 0.22 },
      uBands: { value: opts.causticBands ?? 1.0 },
      uShelfY: { value: opts.shelfY ?? 0.68 },
      uHasTube: { value: opts.dipTube ? 1 : 0 },
      uTubeTopY: { value: opts.dipTube?.topY ?? 1.5 },
      uTubeBotY: { value: opts.dipTube?.bottomY ?? 0.14 },
      uTubeEnd: { value: new Vector2(opts.dipTube?.endX ?? 0.34, opts.dipTube?.endZ ?? -0.04) },
      uTubeR: { value: opts.dipTube?.radius ?? 0.017 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldN;
      void main() {
        vLocalPos = position;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uBody, uDeep, uEdge;
      uniform float uMeniscusY, uMeniscusH, uClarity, uNight, uFloorY, uBands, uShelfY;
      uniform float uHasTube, uTubeTopY, uTubeBotY, uTubeR;
      uniform vec2 uTubeEnd;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldN;

      // Virtual background matching BottlePreview's cyclorama + shelf molding, so liquid visibly bends it!
      vec3 sampleVirtualBackdrop(vec3 ro, vec3 rd) {
        float tWall = rd.z < -0.05 ? ((-2.4 - ro.z) / rd.z) : 4.0;
        vec3 wp = ro + rd * clamp(tWall, 0.2, 6.0);
        float yNorm = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);

        vec3 dayBg = mix(vec3(0.085, 0.092, 0.108), vec3(0.32, 0.35, 0.40), smoothstep(0.16, 0.85, yNorm));
        vec3 nightBg = mix(vec3(0.018, 0.014, 0.032), vec3(0.072, 0.056, 0.11), smoothstep(0.16, 0.85, yNorm));
        vec3 bg = mix(dayBg, nightBg, uNight);

        // Restrained backlight glow right behind bottle center
        float spot = pow(max(0.0, dot(normalize(rd), normalize(vec3(-0.06, 0.08, -0.99)))), 4.2);
        bg += mix(vec3(0.18, 0.18, 0.17), vec3(0.22, 0.14, 0.09), uNight) * spot;

        // Subtle warm-wood horizontal shelf trim & vertical cabinet flutes warped through the liquid
        float flute = 0.5 + 0.5 * sin(wp.x * 7.5);
        float railMask = 1.0 - smoothstep(0.0, 0.055, abs(wp.y - uShelfY));
        float lowRail = 1.0 - smoothstep(0.0, 0.035, abs(wp.y - (uShelfY - 0.19)));
        float wainscot = smoothstep(uShelfY + 0.06, uShelfY - 0.04, wp.y);
        vec3 woodCol = mix(vec3(0.11, 0.078, 0.056), vec3(0.042, 0.024, 0.018), uNight) * (0.82 + 0.34 * flute);
        bg = mix(bg, woodCol, wainscot * 0.72);
        vec3 trimCol = mix(vec3(0.54, 0.46, 0.36), vec3(0.26, 0.19, 0.14), uNight);
        bg = mix(bg, trimCol, max(railMask * 0.85, lowRail * 0.55));
        return bg;
      }

      // Ray-distance to curved dip tube inside LV Imagination
      float dipTubeHit(vec3 ro, vec3 rd) {
        float best = 0.0;
        vec3 prev = vec3(0.0, uTubeTopY, 0.0);
        const int STEPS = 8;
        for (int i = 1; i <= STEPS; i++) {
          float f = float(i) / float(STEPS);
          float y = mix(uTubeTopY, uTubeBotY, f);
          float curve = f * f;
          vec3 cur = vec3(uTubeEnd.x * curve, y, uTubeEnd.y * curve);
          vec3 ab = cur - prev;
          vec3 ao = ro - prev;
          float abLen2 = max(1e-6, dot(ab, ab));
          float rdAb = dot(rd, ab);
          float denom = max(1e-5, abLen2 - rdAb * rdAb);
          float s = clamp((dot(ao, ab) * dot(rd, rd) - dot(ao, rd) * rdAb) / denom, 0.0, 1.0);
          vec3 segPt = prev + ab * s;
          float t = max(0.0, dot(segPt - ro, rd));
          vec3 rayPt = ro + rd * t;
          float d = length(rayPt - segPt);
          float core = 1.0 - smoothstep(uTubeR * 0.35, uTubeR * 1.15, d);
          float rim = smoothstep(uTubeR * 0.28, uTubeR * 0.92, d) * core;
          best = max(best, core * 0.28 + rim * 0.72);
          prev = cur;
        }
        return best;
      }

      void main() {
        vec3 n = normalize(vWorldN);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float ndotv = max(0.0, dot(n, v));
        float fresnel = pow(1.0 - ndotv, 2.2);

        // Real Snell refraction direction through the liquid body (index ~1.36)
        vec3 refr = refract(-v, n, 1.0 / 1.38);
        vec3 sceneBehind = sampleVirtualBackdrop(vWorldPos, normalize(refr));

        // Beer-Lambert optical absorption (deeper color where ray travels farther at grazing curves)
        float opticalDepth = mix(0.22, 1.45, 1.0 - ndotv);
        float vertNorm = clamp((vLocalPos.y - uFloorY) / max(0.01, uMeniscusY - uFloorY), 0.0, 1.0);
        vec3 transmitTint = mix(uBody, uDeep, smoothstep(0.10, 0.88, 1.0 - ndotv * 0.88));
        vec3 absorbed = sceneBehind * mix(vec3(1.0), transmitTint * 1.65, clamp(1.0 - uClarity * 0.35, 0.38, 1.0));
        vec3 volumeGlow = mix(uDeep * 0.34, uBody * 0.95, pow(vertNorm, 0.55)) * (0.45 + 0.55 * ndotv);

        // Back-lit studio warmth shining through the translucent center
        float backLight = pow(max(0.0, dot(refr, normalize(vec3(-0.35, 0.06, -0.93)))), 3.4);
        vec3 backTint = mix(uBody * 1.15, mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.78, 0.52), uNight), 0.25);

        vec3 col = mix(volumeGlow, absorbed * 1.12, uClarity) + backTint * backLight * 0.42;

        // Vertical refracted caustic streaks along curved shoulders & corners
        float causticStreak = pow(max(0.0, 0.5 + 0.5 * sin(vLocalPos.x * 13.5 - v.x * 7.5 + 0.6)), 7.0);
        col += uBody * causticStreak * 0.26 * uBands * (1.0 - ndotv * 0.6);

        // Deep saturated Beer-Lambert edge framing (prevents pale milky edges!)
        col = mix(col, uEdge, smoothstep(0.26, 0.96, fresnel) * 0.88);
        // Darken bottom curved pool gently before bright punt reflection
        float botPool = (1.0 - smoothstep(0.0, 0.11, abs(vLocalPos.y - uFloorY))) * (0.4 + 0.6 * fresnel);
        col = mix(col, uBody * 1.45 + vec3(0.06), botPool * 0.42);

        // Crisp glowing meniscus band hugging the top edge
        float distTop = abs(vLocalPos.y - uMeniscusY);
        float topFace = smoothstep(0.32, 0.90, n.y);
        float meniscusLine = (1.0 - smoothstep(0.0, uMeniscusH, distTop)) * (1.0 - topFace * 0.55);
        vec3 rimSpec = mix(vec3(0.88, 0.94, 1.0), vec3(1.0, 0.88, 0.72), uNight * 0.6);
        col += mix(uBody, rimSpec, 0.55) * meniscusLine * (0.42 + 0.58 * fresnel);
        if (topFace > 0.05) {
          float topFres = pow(1.0 - ndotv, 1.6);
          col = mix(col, mix(uDeep * 0.8, rimSpec * 0.82, 0.35 + 0.55 * topFres), topFace * 0.82);
        }

        // Ray-traced curved clear dip tube inside LV Imagination
        if (uHasTube > 0.5 && topFace < 0.5) {
          float hit = dipTubeHit(vLocalPos, normalize(refr));
          vec3 tubeCol = mix(uBody * 1.4 + vec3(0.2), vec3(0.88, 0.98, 0.99), 0.5);
          col = mix(col, tubeCol, hit * 0.68);
        }

        // Soft linear specular key ribbon on liquid front curvature (gives crisp wet sheen)
        vec3 refl = reflect(-v, n);
        float keyRibbon = pow(max(0.0, dot(normalize(refl), normalize(vec3(-0.66, 0.20, 0.72)))), 26.0);
        col += mix(vec3(0.85, 0.90, 0.95), vec3(1.0, 0.84, 0.65), uNight) * keyRibbon * 0.36;

        // Subtle exposure calibration (single tone-map pass only!)
        col *= mix(1.0, 0.92, uNight) * (0.94 + 0.06 * opticalDepth);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  bag.onNight((night) => { mat.uniforms.uNight.value = night ? 1 : 0 })
  return bag.mat(mat)
}

function makeGlassInnerWallMaterial(bag: DisposalBag, tintHex: string, strength: number, isNight: boolean): ShaderMaterial {
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: BackSide,
    blending: AdditiveBlending,
    uniforms: {
      uTint: { value: new Color(tintHex) },
      uStrength: { value: strength },
      uNight: { value: isNight ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldN;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorldPos = w.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform float uStrength, uNight;
      varying vec3 vWorldPos;
      varying vec3 vWorldN;
      void main() {
        vec3 n = normalize(-vWorldN);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float rim = pow(1.0 - abs(dot(n, v)), 3.6);
        float streak = 0.55 + 0.45 * pow(max(0.0, dot(reflect(-v, n), normalize(vec3(-0.62, 0.32, 0.72)))), 5.0);
        vec3 c = uTint * rim * streak * uStrength * mix(1.0, 0.88, uNight);
        gl_FragColor = vec4(c, rim * 0.82);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  bag.onNight((night) => { mat.uniforms.uNight.value = night ? 1 : 0 })
  return bag.mat(mat)
}

/** Fast single-pass low-quality fallback glass shader (skips offscreen transmission render target). */
function makeLowGlassMaterial(bag: DisposalBag, tintHex: string, edgeHex: string, opacity: number, isNight: boolean): ShaderMaterial {
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: FrontSide,
    uniforms: {
      uTint: { value: new Color(tintHex) },
      uEdge: { value: new Color(edgeHex) },
      uOpacity: { value: opacity },
      uNight: { value: isNight ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldN;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorldPos = w.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint, uEdge;
      uniform float uOpacity, uNight;
      varying vec3 vWorldPos;
      varying vec3 vWorldN;
      void main() {
        vec3 n = normalize(vWorldN);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float ndotv = max(0.0, dot(n, v));
        float fresnel = pow(1.0 - ndotv, 2.8);
        vec3 r = reflect(-v, n);
        float keyStrip = smoothstep(0.68, 0.96, dot(normalize(r), normalize(vec3(-0.68, 0.16, 0.71))));
        float rimStrip = smoothstep(0.72, 0.96, dot(normalize(r), normalize(vec3(0.82, 0.25, -0.52))));
        vec3 keyCol = mix(vec3(1.0, 0.98, 0.96), vec3(1.0, 0.87, 0.72), uNight);
        vec3 rimCol = mix(vec3(0.90, 0.96, 1.0), vec3(0.62, 0.80, 1.0), uNight);
        vec3 col = mix(uTint * 0.65, uEdge, fresnel) + keyCol * keyStrip * 0.95 + rimCol * rimStrip * 0.70;
        float alpha = clamp(uOpacity + fresnel * 0.56 + keyStrip * 0.45 + rimStrip * 0.34, 0.06, 0.88);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  bag.onNight((night) => { mat.uniforms.uNight.value = night ? 1 : 0 })
  return bag.mat(mat)
}

function makeHighGlassMaterial(bag: DisposalBag, opts: {
  color: string
  attenuationColor: string
  attenuationDistance: number
  thickness: number
  thicknessMap: CanvasTexture
  roughness: number
  ior: number
  dispersion: number
  envMapIntensity?: number
}): MeshPhysicalMaterial {
  return bag.mat(new MeshPhysicalMaterial({
    color: new Color(opts.color),
    metalness: 0,
    roughness: opts.roughness,
    transmission: 1,
    thickness: opts.thickness,
    thicknessMap: opts.thicknessMap,
    ior: opts.ior,
    dispersion: opts.dispersion,
    attenuationColor: new Color(opts.attenuationColor),
    attenuationDistance: opts.attenuationDistance,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    specularIntensity: 1,
    specularColor: new Color('#ffffff'),
    envMapIntensity: opts.envMapIntensity ?? 1.5,
  }))
}

function addCausticPlane(parent: Group, bag: DisposalBag, tint: string, shape: 'rect' | 'round' | 'wide', size: [number, number]) {
  const tex = makeCausticTexture(bag, tint, shape)
  const mat = bag.mat(new MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false, opacity: 0.94,
  }))
  const plane = new Mesh(bag.geo(new PlaneGeometry(size[0], size[1]).rotateX(-Math.PI / 2)), mat)
  plane.position.y = 0.002
  plane.renderOrder = 0
  parent.add(plane)
}

function drawTrackedText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, tracking: number) {
  const widths = [...text].map((ch) => ctx.measureText(ch).width)
  const total = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, text.length - 1)
  let x = cx - total * 0.5
  const prevAlign = ctx.textAlign
  ctx.textAlign = 'left'
  for (let i = 0; i < text.length; i++) {
    ctx.fillText(text[i], x, cy)
    x += widths[i] + tracking
  }
  ctx.textAlign = prevAlign
}

// -----------------------------------------------------------------------------
// HERO 1: Maison Francis Kurkdjian — Gentle Fluidity Silver (53400)
// -----------------------------------------------------------------------------

function makeMfkLabel(bag: DisposalBag): { map: CanvasTexture; embossNormal: CanvasTexture } {
  const c = document.createElement('canvas')
  c.width = 1024; c.height = 1024
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 1024, 1024)

  ctx.fillStyle = '#4f5763'
  ctx.textBaseline = 'top'
  ctx.font = '400 74px Georgia, "Times New Roman", serif'
  ctx.textAlign = 'left'
  ctx.fillText('Maison', 72, 112)
  ctx.fillText('Francis Kurkdjian', 72, 198)
  ctx.fillText('Paris', 72, 284)

  ctx.font = '400 84px Georgia, "Times New Roman", serif'
  ctx.fillText('Gentle', 504, 474)
  ctx.fillRect(666, 472, 4, 28)
  ctx.fillRect(666, 560, 4, 146)
  ctx.font = '400 74px Georgia, "Times New Roman", serif'
  ctx.fillText('fluidity', 686, 588)

  ctx.font = '500 22px system-ui, sans-serif'
  ctx.globalAlpha = 0.45
  ctx.textAlign = 'center'
  ctx.fillText('70 ml · e 2.4 fl.oz.', 512, 954)

  // Molded square FK monogram relief
  const h = document.createElement('canvas')
  h.width = 512; h.height = 512
  const hc = h.getContext('2d')!
  hc.fillStyle = '#808080'
  hc.fillRect(0, 0, 512, 512)
  const sx = 176, sy = 310, sw = 160, sh = 140
  hc.fillStyle = '#585858'
  hc.fillRect(sx, sy, sw, sh)
  hc.strokeStyle = '#d4d4d4'
  hc.lineWidth = 6
  hc.strokeRect(sx + 6, sy + 6, sw - 12, sh - 12)
  hc.strokeStyle = '#f5f5f5'
  hc.lineWidth = 10
  hc.lineCap = 'square'
  hc.beginPath()
  hc.moveTo(212, 344); hc.lineTo(240, 380); hc.lineTo(212, 416)
  hc.moveTo(248, 344); hc.lineTo(248, 416)
  hc.moveTo(264, 344); hc.lineTo(264, 416)
  hc.moveTo(300, 344); hc.lineTo(272, 380); hc.lineTo(300, 416)
  hc.stroke()

  return {
    map: bag.tex(canvasTex(c, true, 8)),
    embossNormal: bag.tex(heightToNormal(h, 4.4)),
  }
}

function buildMfkGentleFluidity(opts: BuildOpts): HeroBottleHandle {
  const bag = new DisposalBag()
  const group = new Group()
  group.name = 'hero_mfk_gentle_fluidity_silver'

  // Crisply chamfered architectural glass block (70 ml proportions)
  const outerRings: RingSpec[] = [
    { y: 0.00, hx: 0.67, hz: 0.31, bevel: 0.14 },
    { y: 0.06, hx: 0.74, hz: 0.38, bevel: 0.155 },
    { y: 0.16, hx: 0.75, hz: 0.39, bevel: 0.16 },
    { y: 1.24, hx: 0.75, hz: 0.39, bevel: 0.16 },
    { y: 1.29, hx: 0.71, hz: 0.36, bevel: 0.15 },
    { y: 1.46, hx: 0.44, hz: 0.34, bevel: 0.125 },
  ]
  const glassGeo = bag.geo(buildFacetedLoft(outerRings, true))

  const thicknessMap = makeThicknessMap(bag, (u, v) => {
    const edge = Math.pow(Math.abs(Math.sin(u * Math.PI * 4)), 0.75) * 0.45
    const base = v < 0.16 ? 0.94 : Math.max(0, 1 - (v - 0.16) * 8) * 0.55
    const shoulder = v > 0.78 ? Math.min(1, (v - 0.78) * 4.5) * 0.75 : 0
    return 0.22 + edge + base + shoulder
  })

  const { map: labelMap, embossNormal } = makeMfkLabel(bag)
  const glassMat = opts.low
    ? makeLowGlassMaterial(bag, '#a4b4c6', '#edf5ff', 0.19, opts.isNight)
    : makeHighGlassMaterial(bag, {
      color: '#f2f7fc',
      attenuationColor: '#d0deec',
      attenuationDistance: 3.4,
      thickness: 0.92,
      thicknessMap,
      roughness: 0.025,
      ior: 1.52,
      dispersion: 0.28,
      envMapIntensity: 1.35,
    })

  // Clear crystal liquid core refracting the virtual walnut shelf molding & studio spotlight
  const liqRings: RingSpec[] = [
    { y: 0.22, hx: 0.55, hz: 0.23, bevel: 0.075 },
    { y: 0.29, hx: 0.61, hz: 0.28, bevel: 0.095 },
    { y: 1.18, hx: 0.61, hz: 0.28, bevel: 0.095 },
    { y: 1.21, hx: 0.59, hz: 0.26, bevel: 0.09 },
  ]
  const liquid = new Mesh(
    bag.geo(buildFacetedLoft(liqRings, false)),
    makeLiquidMaterial(bag, {
      bodyColor: '#98a6b5',
      deepColor: '#485666',
      edgeColor: '#121820',
      meniscusY: 1.19,
      meniscusHeight: 0.04,
      clarity: 0.78,
      isNight: opts.isNight,
      floorHighlightY: 0.24,
      causticBands: 1.75,
    }),
  )
  liquid.renderOrder = 1
  group.add(liquid)

  const innerWallGeo = bag.geo(buildFacetedLoft(outerRings.map((r) => ({ ...r, hx: r.hx * 0.89, hz: r.hz * 0.86, bevel: r.bevel * 0.78 })), false))
  const innerWall = new Mesh(innerWallGeo, makeGlassInnerWallMaterial(bag, '#dceaff', 0.45, opts.isNight))
  innerWall.renderOrder = 2
  group.add(innerWall)

  const body = new Mesh(glassGeo, glassMat)
  body.renderOrder = 3
  group.add(body)

  // Molded square FK monogram relief gleaming inside front plate
  const fkRelief = new Mesh(
    bag.geo(new PlaneGeometry(1.16, 1.04)),
    bag.mat(new MeshPhysicalMaterial({
      color: '#dce5f0',
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.36,
      normalMap: embossNormal,
      normalScale: new Vector2(1.7, 1.7),
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      depthWrite: false,
      envMapIntensity: 1.9,
    })),
  )
  fkRelief.position.set(0, 0.72, 0.3915)
  fkRelief.renderOrder = 4
  group.add(fkRelief)

  const label = new Mesh(
    bag.geo(new PlaneGeometry(1.16, 1.04)),
    bag.mat(new MeshStandardMaterial({
      map: labelMap,
      transparent: true,
      depthWrite: false,
      roughness: 0.24,
      metalness: 0.72,
      envMapIntensity: 1.25,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })),
  )
  label.position.set(0, 0.72, 0.394)
  label.renderOrder = 5
  group.add(label)

  // High-contrast mirror chrome collar & overhanging faceted cap
  const brushedH = makeBrushedNormal(bag, false)
  const collarMat = bag.mat(new MeshPhysicalMaterial({
    color: new Color('#dfe5ec'),
    metalness: 1.0,
    roughness: 0.05,
    anisotropy: 0.7,
    normalMap: brushedH,
    normalScale: new Vector2(0.12, 0.12),
    clearcoat: 0.5,
    envMapIntensity: 1.55,
  }))
  const collarSegs = opts.low ? 20 : 36
  const collar = new Mesh(bag.geo(new CylinderGeometry(0.37, 0.37, 0.26, collarSegs)), collarMat)
  collar.position.y = 1.59
  const crimp = new Mesh(bag.geo(new CylinderGeometry(0.388, 0.395, 0.025, collarSegs)), collarMat)
  crimp.position.y = 1.472
  const basePlate = new Mesh(bag.geo(new CylinderGeometry(0.39, 0.41, 0.018, collarSegs)), collarMat)
  basePlate.position.y = 1.458
  group.add(basePlate, crimp, collar)

  const capRings: RingSpec[] = [
    { y: 1.718, hx: 0.422, hz: 0.34, bevel: 0.032 },
    { y: 1.735, hx: 0.435, hz: 0.352, bevel: 0.035 },
    { y: 2.135, hx: 0.435, hz: 0.352, bevel: 0.035 },
    { y: 2.160, hx: 0.415, hz: 0.332, bevel: 0.030 },
  ]
  const capMat = bag.mat(new MeshPhysicalMaterial({
    color: new Color('#dfe5ed'),
    metalness: 1.0,
    roughness: 0.055,
    anisotropy: 0.78,
    anisotropyRotation: 0,
    normalMap: brushedH,
    normalScale: new Vector2(0.18, 0.18),
    clearcoat: 0.6,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.55,
  }))
  const cap = new Mesh(bag.geo(buildFacetedLoft(capRings, true)), capMat)
  group.add(cap)

  addCausticPlane(group, bag, '#d6e6fa', 'rect', [2.6, 1.9])

  const { triangles, drawCalls } = countStats(group)
  return {
    id: 53400, group, triangles, drawCalls, meta: HERO_BOTTLES[53400],
    setNight: (night) => bag.nightCallbacks.forEach((fn) => fn(night)),
    dispose: () => bag.dispose(),
  }
}

// -----------------------------------------------------------------------------
// HERO 2: Louis Vuitton — Imagination (67370)
// -----------------------------------------------------------------------------

function makeLvTextures(bag: DisposalBag) {
  const printCanvas = document.createElement('canvas')
  printCanvas.width = 1024; printCanvas.height = 512
  const pc = printCanvas.getContext('2d')!
  pc.clearRect(0, 0, 1024, 512)
  pc.fillStyle = '#090d10'
  pc.font = '600 84px "Futura", "Avenir Next", "Helvetica Neue", system-ui, sans-serif'
  pc.textAlign = 'center'
  pc.textBaseline = 'middle'
  drawTrackedText(pc, 'IMAGINATION', 512, 232, 9)

  const embCanvas = document.createElement('canvas')
  embCanvas.width = 1024; embCanvas.height = 256
  const ec = embCanvas.getContext('2d')!
  ec.fillStyle = '#808080'
  ec.fillRect(0, 0, 1024, 256)
  ec.fillStyle = '#f8f8f8'
  ec.font = '600 72px "Futura", "Avenir Next", "Helvetica Neue", system-ui, sans-serif'
  ec.textAlign = 'center'
  ec.textBaseline = 'middle'
  drawTrackedText(ec, 'LOUIS VUITTON', 512, 128, 7)

  const embAlpha = document.createElement('canvas')
  embAlpha.width = 1024; embAlpha.height = 256
  const ac = embAlpha.getContext('2d')!
  ac.clearRect(0, 0, 1024, 256)
  ac.fillStyle = '#d4f3f3'
  ac.font = '600 72px "Futura", "Avenir Next", "Helvetica Neue", system-ui, sans-serif'
  ac.textAlign = 'center'
  ac.textBaseline = 'middle'
  drawTrackedText(ac, 'LOUIS VUITTON', 512, 128, 7)

  const lvTop = document.createElement('canvas')
  lvTop.width = 512; lvTop.height = 512
  const lc = lvTop.getContext('2d')!
  lc.fillStyle = '#0d0d10'
  lc.fillRect(0, 0, 512, 512)
  lc.strokeStyle = '#d8dce2'
  lc.lineWidth = 18
  lc.beginPath()
  lc.arc(256, 256, 178, 0, Math.PI * 2)
  lc.stroke()
  lc.fillStyle = '#d8dce2'
  lc.font = 'italic 700 185px Georgia, "Times New Roman", serif'
  lc.textAlign = 'center'
  lc.textBaseline = 'middle'
  lc.fillText('L', 218, 252)
  lc.fillText('V', 280, 272)

  const lvTopH = document.createElement('canvas')
  lvTopH.width = 512; lvTopH.height = 512
  const lh = lvTopH.getContext('2d')!
  lh.fillStyle = '#707070'
  lh.fillRect(0, 0, 512, 512)
  lh.strokeStyle = '#f2f2f2'
  lh.lineWidth = 18
  lh.beginPath()
  lh.arc(256, 256, 178, 0, Math.PI * 2)
  lh.stroke()
  lh.fillStyle = '#f2f2f2'
  lh.font = 'italic 700 185px Georgia, "Times New Roman", serif'
  lh.textAlign = 'center'
  lh.textBaseline = 'middle'
  lh.fillText('L', 218, 252)
  lh.fillText('V', 280, 272)

  return {
    printMap: bag.tex(canvasTex(printCanvas, true, 8)),
    embossNormal: bag.tex(heightToNormal(embCanvas, 4.4)),
    embossAlpha: bag.tex(canvasTex(embAlpha, true, 8)),
    capTopMap: bag.tex(canvasTex(lvTop, true, 8)),
    capTopNormal: bag.tex(heightToNormal(lvTopH, 3.2)),
  }
}

function buildLvImagination(opts: BuildOpts): HeroBottleHandle {
  const bag = new DisposalBag()
  const group = new Group()
  group.name = 'hero_lv_imagination'

  const segs = opts.low ? 28 : 52

  const outerProfile = [
    new Vector2(0.0, 0.00),
    new Vector2(0.37, 0.00),
    new Vector2(0.45, 0.025),
    new Vector2(0.505, 0.075),
    new Vector2(0.525, 0.145),
    new Vector2(0.525, 1.40),
    new Vector2(0.505, 1.48),
    new Vector2(0.445, 1.56),
    new Vector2(0.34, 1.62),
    new Vector2(0.258, 1.675),
    new Vector2(0.258, 1.855),
    new Vector2(0.358, 1.878),
    new Vector2(0.372, 1.915),
    new Vector2(0.365, 1.955),
    new Vector2(0.258, 1.978),
    new Vector2(0.215, 1.978),
  ]
  const glassGeo = bag.geo(new LatheGeometry(outerProfile, segs))

  const thicknessMap = makeThicknessMap(bag, (_u, v) => {
    const base = v < 0.11 ? 0.96 : Math.max(0, 1 - (v - 0.11) * 10) * 0.52
    const shoulder = v > 0.62 && v < 0.78 ? 0.48 : 0
    const flange = v > 0.78 ? 0.88 : 0
    return 0.24 + base + shoulder + flange
  })

  const glassMat = opts.low
    ? makeLowGlassMaterial(bag, '#6bc8c9', '#ecffff', 0.16, opts.isNight)
    : makeHighGlassMaterial(bag, {
      color: '#efffff',
      attenuationColor: '#98e2e2',
      attenuationDistance: 4.2,
      thickness: 0.72,
      thicknessMap,
      roughness: 0.02,
      ior: 1.52,
      dispersion: 0.16,
      envMapIntensity: 1.4,
    })

  // Crisp translucent aquamarine liquid refracting the shelf molding AND the curved clear dip tube
  const liquidProfile = [
    new Vector2(0.0, 0.155),
    new Vector2(0.21, 0.148),
    new Vector2(0.36, 0.118),
    new Vector2(0.45, 0.135),
    new Vector2(0.486, 0.19),
    new Vector2(0.486, 1.41),
    new Vector2(0.466, 1.475),
    new Vector2(0.415, 1.535),
    new Vector2(0.355, 1.545),
    new Vector2(0.24, 1.530),
    new Vector2(0.0, 1.528),
  ]
  const liquid = new Mesh(
    bag.geo(new LatheGeometry(liquidProfile, opts.low ? 24 : 40)),
    makeLiquidMaterial(bag, {
      bodyColor: '#45bbbd',
      deepColor: '#13727a',
      edgeColor: '#062f35',
      meniscusY: 1.535,
      meniscusHeight: 0.05,
      clarity: 0.64,
      isNight: opts.isNight,
      floorHighlightY: 0.14,
      causticBands: 1.15,
      dipTube: { topY: 1.56, bottomY: 0.13, endX: 0.34, endZ: -0.05, radius: 0.019 },
    }),
  )
  liquid.renderOrder = 1
  group.add(liquid)

  const innerGlass = new Mesh(
    bag.geo(new LatheGeometry(outerProfile.slice(0, 10).map((p) => new Vector2(p.x * 0.94, p.y)), opts.low ? 20 : 36)),
    makeGlassInnerWallMaterial(bag, '#8af0ef', 0.48, opts.isNight),
  )
  innerGlass.renderOrder = 2
  group.add(innerGlass)

  const stemMat = bag.mat(new MeshPhysicalMaterial({
    color: new Color('#0c0d11'),
    metalness: 0.25,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.25,
  }))
  const stem = new Mesh(bag.geo(new CylinderGeometry(0.185, 0.155, 0.42, opts.low ? 18 : 30)), stemMat)
  stem.position.y = 1.77
  stem.renderOrder = 1
  group.add(stem)

  const body = new Mesh(glassGeo, glassMat)
  body.renderOrder = 3
  group.add(body)

  const { printMap, embossNormal, embossAlpha, capTopMap, capTopNormal } = makeLvTextures(bag)
  const printMesh = new Mesh(
    bag.geo(buildCurvedLabel(0.5275, 0.34, 1.38, opts.low ? 16 : 26)),
    bag.mat(new MeshBasicMaterial({ map: printMap, transparent: true, depthWrite: false })),
  )
  printMesh.position.y = 0.89
  printMesh.renderOrder = 5
  group.add(printMesh)

  // Molded clear-glass embossed "LOUIS VUITTON" catchlights
  const embMesh = new Mesh(
    bag.geo(buildCurvedLabel(0.528, 0.19, 1.46, opts.low ? 16 : 26)),
    bag.mat(new MeshPhysicalMaterial({
      color: '#eafdfd',
      alphaMap: embossAlpha,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      roughness: 0.07,
      metalness: 0.18,
      clearcoat: 1.0,
      normalMap: embossNormal,
      normalScale: new Vector2(2.2, 2.2),
      envMapIntensity: 2.0,
    })),
  )
  embMesh.position.y = 0.72
  embMesh.renderOrder = 4
  group.add(embMesh)

  const capProfile = [
    new Vector2(0.20, 1.978),
    new Vector2(0.222, 1.985),
    new Vector2(0.222, 2.138),
    new Vector2(0.352, 2.145),
    new Vector2(0.365, 2.162),
    new Vector2(0.365, 2.312),
    new Vector2(0.350, 2.338),
    new Vector2(0.0, 2.338),
  ]
  const cap = new Mesh(bag.geo(new LatheGeometry(capProfile, segs)), stemMat)
  group.add(cap)

  const topDisc = new Mesh(
    bag.geo(new CylinderGeometry(0.34, 0.34, 0.008, segs)),
    bag.mat(new MeshPhysicalMaterial({
      map: capTopMap,
      normalMap: capTopNormal,
      normalScale: new Vector2(0.65, 0.65),
      metalness: 0.88,
      roughness: 0.18,
      clearcoat: 0.55,
      envMapIntensity: 1.4,
    })),
  )
  topDisc.position.y = 2.337
  group.add(topDisc)

  addCausticPlane(group, bag, '#54d4d2', 'round', [2.4, 2.4])

  const { triangles, drawCalls } = countStats(group)
  return {
    id: 67370, group, triangles, drawCalls, meta: HERO_BOTTLES[67370],
    setNight: (night) => bag.nightCallbacks.forEach((fn) => fn(night)),
    dispose: () => bag.dispose(),
  }
}

// -----------------------------------------------------------------------------
// HERO 3: Emporio Armani — Stronger With You Intensely (52802)
// -----------------------------------------------------------------------------

function makeSwyiLabel(bag: DisposalBag): { upper: CanvasTexture; base: CanvasTexture } {
  const up = document.createElement('canvas')
  up.width = 1024; up.height = 768
  const uc = up.getContext('2d')!
  uc.clearRect(0, 0, 1024, 768)
  uc.textAlign = 'center'
  uc.textBaseline = 'middle'

  uc.fillStyle = '#f5ede0'
  uc.font = '500 72px "Avenir Next", "Helvetica Neue", system-ui, sans-serif'
  drawTrackedText(uc, 'STRONGER WITH', 512, 198, 9)

  // Signature interlocking dark ring behind the "O" of "YOU"
  uc.strokeStyle = 'rgba(26, 8, 2, 0.72)'
  uc.lineWidth = 16
  uc.beginPath()
  uc.arc(518, 378, 92, 0, Math.PI * 2)
  uc.stroke()

  uc.fillStyle = '#faf2e6'
  uc.font = '400 226px "Avenir Next", "Helvetica Neue", system-ui, sans-serif'
  drawTrackedText(uc, 'YOU', 512, 366, 28)

  uc.font = '500 72px "Avenir Next", "Helvetica Neue", system-ui, sans-serif'
  drawTrackedText(uc, 'INTENSELY', 512, 540, 22)

  const b = document.createElement('canvas')
  b.width = 1024; b.height = 256
  const bc = b.getContext('2d')!
  bc.clearRect(0, 0, 1024, 256)
  bc.fillStyle = '#181412'
  bc.font = '600 84px Georgia, "Times New Roman", serif'
  bc.textBaseline = 'middle'
  bc.textAlign = 'right'
  bc.fillText('EMPORIO', 432, 128)
  bc.textAlign = 'left'
  bc.fillText('ARMANI', 592, 128)
  bc.beginPath()
  bc.moveTo(454, 100); bc.lineTo(570, 100); bc.lineTo(552, 118); bc.lineTo(472, 118); bc.closePath()
  bc.fill()
  bc.beginPath()
  bc.moveTo(466, 124); bc.lineTo(558, 124); bc.lineTo(542, 140); bc.lineTo(482, 140); bc.closePath()
  bc.fill()
  bc.beginPath()
  bc.moveTo(494, 145); bc.lineTo(530, 145); bc.lineTo(512, 166); bc.closePath()
  bc.fill()

  return {
    upper: bag.tex(canvasTex(up, true, 8)),
    base: bag.tex(canvasTex(b, true, 8)),
  }
}

function buildStrongerWithYou(opts: BuildOpts): HeroBottleHandle {
  const bag = new DisposalBag()
  const group = new Group()
  group.name = 'hero_armani_swyi'

  // Tuned segment counts so high-quality stays cleanly under 4,500 tris
  const radSegs = opts.low ? 22 : 34

  const outerRings: SuperRing[] = [
    { y: 0.00, rx: 0.56, rz: 0.31, power: 3.1 },
    { y: 0.05, rx: 0.69, rz: 0.39, power: 3.2 },
    { y: 0.14, rx: 0.72, rz: 0.42, power: 3.3 },
    { y: 0.30, rx: 0.735, rz: 0.43, power: 3.35 },
    { y: 0.96, rx: 0.74, rz: 0.43, power: 3.45 },
    { y: 1.18, rx: 0.725, rz: 0.415, power: 3.4 },
    { y: 1.29, rx: 0.65, rz: 0.37, power: 3.0 },
    { y: 1.35, rx: 0.52, rz: 0.32, power: 2.5 },
    { y: 1.39, rx: 0.35, rz: 0.27, power: 2.2 },
    { y: 1.43, rx: 0.285, rz: 0.26, power: 2.0 },
  ]
  const glassGeo = bag.geo(buildSuperellipseLoft(outerRings, radSegs, true))

  const thicknessMap = makeThicknessMap(bag, (_u, v) => {
    const base = v < 0.22 ? 0.96 : Math.max(0, 1 - (v - 0.22) * 8) * 0.52
    const shoulder = v > 0.78 ? 0.62 : 0
    return 0.22 + base + shoulder
  })

  const glassMat = opts.low
    ? makeLowGlassMaterial(bag, '#e6cfb5', '#ffebcf', 0.18, opts.isNight)
    : makeHighGlassMaterial(bag, {
      color: '#fffbf6',
      attenuationColor: '#f5e7d5',
      attenuationDistance: 4.5,
      thickness: 0.85,
      thicknessMap,
      roughness: 0.024,
      ior: 1.53,
      dispersion: 0.16,
      envMapIntensity: 1.4,
    })

  // Deep cognac-amber liquid volume resting above thick crystal-clear pedestal base
  const liqRings: SuperRing[] = [
    { y: 0.25, rx: 0.52, rz: 0.275, power: 3.1 },
    { y: 0.34, rx: 0.60, rz: 0.33, power: 3.3 },
    { y: 0.96, rx: 0.61, rz: 0.338, power: 3.4 },
    { y: 1.15, rx: 0.585, rz: 0.318, power: 3.2 },
    { y: 1.24, rx: 0.495, rz: 0.27, power: 2.8 },
    { y: 1.28, rx: 0.34, rz: 0.205, power: 2.2 },
  ]
  const liquid = new Mesh(
    bag.geo(buildSuperellipseLoft(liqRings, opts.low ? 20 : 30, true)),
    makeLiquidMaterial(bag, {
      bodyColor: '#d95306',
      deepColor: '#581200',
      edgeColor: '#180300',
      meniscusY: 1.26,
      meniscusHeight: 0.056,
      clarity: 0.42,
      isNight: opts.isNight,
      floorHighlightY: 0.27,
      causticBands: 1.05,
    }),
  )
  liquid.renderOrder = 1
  group.add(liquid)

  const innerGlass = new Mesh(
    bag.geo(buildSuperellipseLoft(outerRings.map((r) => ({ ...r, rx: r.rx * 0.91, rz: r.rz * 0.89 })), opts.low ? 18 : 26, false)),
    makeGlassInnerWallMaterial(bag, '#ffab5e', 0.42, opts.isNight),
  )
  innerGlass.renderOrder = 2
  group.add(innerGlass)

  const body = new Mesh(glassGeo, glassMat)
  body.renderOrder = 3
  group.add(body)

  const { upper, base } = makeSwyiLabel(bag)
  const upperLabel = new Mesh(
    bag.geo(buildSuperellipseDecal(0.74, 0.43, 3.45, 0.48, 1.04, 0.43, 0.004, opts.low ? 10 : 18, 3)),
    bag.mat(new MeshStandardMaterial({
      map: upper, transparent: true, depthWrite: false, roughness: 0.30, metalness: 0.25,
    })),
  )
  upperLabel.renderOrder = 5
  group.add(upperLabel)

  const baseLabel = new Mesh(
    bag.geo(buildSuperellipseDecal(0.725, 0.422, 3.3, 0.085, 0.215, 0.38, 0.004, opts.low ? 10 : 16, 2)),
    bag.mat(new MeshBasicMaterial({ map: base, transparent: true, depthWrite: false })),
  )
  baseLabel.renderOrder = 5
  group.add(baseLabel)

  // Heavy dark anodized gunmetal dome cap + interlocking rings reflecting warm/silver studio strips
  const gunmetalBrushed = makeBrushedNormal(bag, false)
  const ringMat = bag.mat(new MeshPhysicalMaterial({
    color: new Color('#524c50'),
    metalness: 1.0,
    roughness: 0.22,
    anisotropy: 0.72,
    normalMap: gunmetalBrushed,
    normalScale: new Vector2(0.18, 0.18),
    clearcoat: 0.42,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.4,
  }))
  const domeMat = bag.mat(new MeshPhysicalMaterial({
    color: new Color('#474245'),
    metalness: 1.0,
    roughness: 0.11,
    clearcoat: 0.65,
    clearcoatRoughness: 0.04,
    normalMap: gunmetalBrushed,
    normalScale: new Vector2(0.06, 0.06),
    envMapIntensity: 1.5,
  }))

  const sleeve = new Mesh(
    bag.geo(new CylinderGeometry(0.245, 0.26, 0.29, opts.low ? 16 : 24)),
    bag.mat(new MeshStandardMaterial({ color: '#1b181a', metalness: 0.9, roughness: 0.32 })),
  )
  sleeve.position.y = 1.545
  group.add(sleeve)

  const torusTubeSegs = opts.low ? 6 : 8
  const torusRadSegs = opts.low ? 18 : 24
  const ringDefs: Array<{ y: number; r: number; tube: number; rx: number; rz: number }> = [
    { y: 1.448, r: 0.262, tube: 0.025, rx: 0.04, rz: -0.09 },
    { y: 1.505, r: 0.270, tube: 0.026, rx: -0.07, rz: 0.11 },
    { y: 1.568, r: 0.266, tube: 0.026, rx: 0.08, rz: -0.08 },
    { y: 1.628, r: 0.258, tube: 0.024, rx: -0.05, rz: 0.08 },
  ]
  for (const def of ringDefs) {
    const ring = new Mesh(bag.geo(new TorusGeometry(def.r, def.tube, torusTubeSegs, torusRadSegs)), ringMat)
    ring.position.y = def.y
    ring.rotation.set(Math.PI / 2 + def.rx, 0, def.rz)
    group.add(ring)
  }

  const capLathe = [
    new Vector2(0.0, 1.645),
    new Vector2(0.238, 1.645),
    new Vector2(0.242, 1.678),
    new Vector2(0.275, 1.725),
    new Vector2(0.298, 1.785),
    new Vector2(0.305, 1.850),
    new Vector2(0.294, 1.918),
    new Vector2(0.260, 1.985),
    new Vector2(0.198, 2.044),
    new Vector2(0.112, 2.084),
    new Vector2(0.0, 2.100),
  ]
  const cap = new Mesh(bag.geo(new LatheGeometry(capLathe, opts.low ? 18 : 30)), domeMat)
  group.add(cap)

  addCausticPlane(group, bag, '#ed7518', 'wide', [2.75, 2.05])

  const { triangles, drawCalls } = countStats(group)
  return {
    id: 52802, group, triangles, drawCalls, meta: HERO_BOTTLES[52802],
    setNight: (night) => bag.nightCallbacks.forEach((fn) => fn(night)),
    dispose: () => bag.dispose(),
  }
}

function countStats(root: Group) {
  let triangles = 0
  let drawCalls = 0
  root.traverse((obj) => {
    if ((obj as Mesh).isMesh) {
      drawCalls++
      const g = (obj as Mesh).geometry
      const count = g.index ? g.index.count : (g.attributes.position?.count ?? 0)
      triangles += Math.floor(count / 3)
    }
  })
  return { triangles, drawCalls }
}

export function buildHeroBottle(id: HeroBottleId, opts: BuildOpts): HeroBottleHandle {
  switch (id) {
    case 53400: return buildMfkGentleFluidity(opts)
    case 67370: return buildLvImagination(opts)
    case 52802: return buildStrongerWithYou(opts)
  }
}
