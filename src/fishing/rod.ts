import {
  type BufferGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, type Material, TorusGeometry, Vector2,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** A tapered split-cane rod with cork grip, brass reel and guides. Its tip is one meter above the grip. */
export function makeRod(materials: { cane: Material; grip: Material; brass: Material; trim: Material; line: Material }, low: boolean) {
  const sides = low ? 8 : 14
  const parts = new Map<Material, BufferGeometry[]>()
  const add = (m: Material, g: BufferGeometry) => {
    const list = parts.get(m) ?? []
    list.push(g)
    parts.set(m, list)
  }
  const shaft = (r: number, y: number, h: number, m: Material) => add(m, new CylinderGeometry(r, r, h, sides).translate(0, y, 0))
  const ring = (radius: number, thickness: number, y: number, z: number, m: Material) =>
    add(m, new TorusGeometry(radius, thickness, 6, sides).translate(0, y, z))

  add(materials.cane, new LatheGeometry([
    new Vector2(0, 0.13), new Vector2(0.021, 0.13), new Vector2(0.018, 0.23), new Vector2(0.012, 0.47),
    new Vector2(0.009, 0.62), new Vector2(0.005, 0.86), new Vector2(0.003, 1), new Vector2(0, 1),
  ], sides))
  add(materials.grip, new LatheGeometry([
    new Vector2(0, 0), new Vector2(0.028, 0), new Vector2(0.035, 0.018), new Vector2(0.037, 0.07),
    new Vector2(0.032, 0.115), new Vector2(0.033, 0.162), new Vector2(0.027, 0.205), new Vector2(0, 0.205),
  ], sides))
  for (const y of [0.012, 0.122, 0.157, 0.205, 0.313, 0.503, 0.692, 0.846]) {
    const radius = y < 0.17 ? 0.036 : y < 0.25 ? 0.03 : 0.022 - y * 0.016
    shaft(radius, y, 0.012, materials.trim)
    shaft(radius + 0.001, y + 0.007, 0.003, materials.brass)
  }
  for (const y of [0.067, 0.088, 0.107, 0.192]) shaft(0.031 + (y < 0.1 ? 0.006 : 0), y, 0.002, materials.trim)
  for (const [y, r] of [[0.325, 0.029], [0.511, 0.023], [0.698, 0.017], [0.851, 0.012], [0.985, 0.009]]) {
    ring(r, 0.0026, y, 0.006 + r, materials.brass)
  }

  // Low-mounted reel, wound line, rims, weighted crank and the bail wire.
  const spoolX = 0.008, spoolY = 0.167, spoolZ = 0.068
  add(materials.trim, new CylinderGeometry(0.016, 0.016, 0.07, sides).rotateX(Math.PI / 2).translate(0, spoolY, 0.04))
  const spool = (r: number, depth: number, x: number, m: Material) =>
    add(m, new CylinderGeometry(r, r, depth, sides).rotateZ(Math.PI / 2).translate(x, spoolY, spoolZ))
  spool(0.036, 0.045, spoolX, materials.trim)
  spool(0.044, 0.038, spoolX, materials.line)
  spool(0.056, 0.008, spoolX - 0.024, materials.brass)
  spool(0.056, 0.008, spoolX + 0.024, materials.brass)
  spool(0.017, 0.02, spoolX - 0.033, materials.cane)
  add(materials.brass, new TorusGeometry(0.055, 0.003, 6, sides)
    .rotateY(Math.PI / 2).translate(spoolX + 0.024, spoolY, spoolZ))
  add(materials.brass, new CylinderGeometry(0.005, 0.005, 0.057, sides)
    .rotateX(-0.42).translate(spoolX - 0.043, spoolY - 0.021, spoolZ + 0.014))
  add(materials.grip, new CylinderGeometry(0.01, 0.01, 0.027, sides)
    .rotateZ(Math.PI / 2).translate(spoolX - 0.05, spoolY - 0.047, spoolZ + 0.026))

  const rod = new Group()
  for (const [mat, pieces] of parts) {
    const mesh = new Mesh(mergeGeometries(pieces), mat)
    mesh.frustumCulled = false
    rod.add(mesh)
    for (const piece of pieces) piece.dispose()
  }
  return rod
}
