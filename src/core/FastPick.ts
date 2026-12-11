import { BackSide, DoubleSide, type Intersection, Matrix4, type Mesh, Ray, type Raycaster, Vector3 } from 'three'

const LEAF = 96   // triangles per leaf box

/**
 * Faster raycasts for a big static mesh (task 34). three.js tests every triangle of a mesh whose bounding sphere the
 * ray touches, reading each vertex through its quantized attribute. The ground and the cottage made hover picking cost
 * about 2 ms a frame. This gives the mesh its own `raycast`: the triangles, unpacked once to floats and sorted along a
 * Morton curve into boxes of 96, are tested box by box, nearest box first, stopping once no box can hold a nearer hit.
 * It reports only the nearest hit: object, point, distance, and the face's normal (in the mesh's own space, as three.js
 * gives it), which walk mode reads for slopes (task 63). The index is built in idle time after loading (or by the first
 * ray, if that comes sooner). Geometry must not change afterwards.
 */
export function fastPick(mesh: Mesh) {
  let tris: Float32Array | null = null          // 9 floats a triangle, leaf by leaf
  let boxes: Float32Array | null = null         // 6 floats a leaf: min xyz, max xyz
  const inv = new Matrix4(), local = new Ray(), hitLocal = new Vector3(), hitWorld = new Vector3()

  const build = () => {
    const g = mesh.geometry, pos = g.getAttribute('position'), idx = g.index
    const n = (idx ? idx.count : pos.count) / 3
    const raw = new Float32Array(n * 9)
    for (let t = 0; t < n; t++) {
      for (let k = 0; k < 3; k++) {
        const v = idx ? idx.getX(t * 3 + k) : t * 3 + k
        raw[t * 9 + k * 3] = pos.getX(v); raw[t * 9 + k * 3 + 1] = pos.getY(v); raw[t * 9 + k * 3 + 2] = pos.getZ(v)
      }
    }
    // order the triangles along a Morton curve through their centroids, so consecutive runs are compact boxes
    let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity
    for (let i = 0; i < raw.length; i += 3) {
      mnx = Math.min(mnx, raw[i]); mny = Math.min(mny, raw[i + 1]); mnz = Math.min(mnz, raw[i + 2])
      mxx = Math.max(mxx, raw[i]); mxy = Math.max(mxy, raw[i + 1]); mxz = Math.max(mxz, raw[i + 2])
    }
    const sx = 1023 / Math.max(mxx - mnx, 1e-6), sy = 1023 / Math.max(mxy - mny, 1e-6), sz = 1023 / Math.max(mxz - mnz, 1e-6)
    const code = new Uint32Array(n), order = new Uint32Array(n)
    for (let t = 0; t < n; t++) {
      const o = t * 9
      const cx = (raw[o] + raw[o + 3] + raw[o + 6]) / 3, cy = (raw[o + 1] + raw[o + 4] + raw[o + 7]) / 3, cz = (raw[o + 2] + raw[o + 5] + raw[o + 8]) / 3
      code[t] = morton((cx - mnx) * sx, (cy - mny) * sy, (cz - mnz) * sz)
      order[t] = t
    }
    order.sort((a, b) => code[a] - code[b])
    tris = new Float32Array(n * 9)
    for (let t = 0; t < n; t++) tris.set(raw.subarray(order[t] * 9, order[t] * 9 + 9), t * 9)
    const leaves = Math.ceil(n / LEAF)
    boxes = new Float32Array(leaves * 6)
    for (let l = 0; l < leaves; l++) {
      let ax = Infinity, ay = Infinity, az = Infinity, bx = -Infinity, by = -Infinity, bz = -Infinity
      for (let i = l * LEAF * 9, e = Math.min(n, (l + 1) * LEAF) * 9; i < e; i += 3) {
        ax = Math.min(ax, tris[i]); ay = Math.min(ay, tris[i + 1]); az = Math.min(az, tris[i + 2])
        bx = Math.max(bx, tris[i]); by = Math.max(by, tris[i + 1]); bz = Math.max(bz, tris[i + 2])
      }
      boxes.set([ax, ay, az, bx, by, bz], l * 6)
    }
  }

  // build it in a quiet moment after loading (up to ~9 ms for the ground), so the first hover doesn't pay for it
  const early = (d?: IdleDeadline) => {
    if (tris) return
    if (d && !d.didTimeout && d.timeRemaining() < 12) { idle(early); return }
    build()
  }
  idle(early)

  const entry: number[] = [], leafOf: number[] = []
  mesh.raycast = (raycaster: Raycaster, intersects: Intersection[]) => {
    const g = mesh.geometry
    if (!g.boundingSphere) g.computeBoundingSphere()
    inv.copy(mesh.matrixWorld).invert()
    local.copy(raycaster.ray).applyMatrix4(inv)
    if (!local.intersectsSphere(g.boundingSphere!)) return
    if (!tris) build()
    const T = tris!, B = boxes!
    const side = Array.isArray(mesh.material) ? DoubleSide : mesh.material.side
    const o = local.origin, d = local.direction
    const ix = 1 / d.x, iy = 1 / d.y, iz = 1 / d.z
    // the boxes the ray passes through, nearest entry first
    entry.length = 0; leafOf.length = 0
    for (let l = 0, L = B.length / 6; l < L; l++) {
      const b = l * 6
      let t0 = (B[b] - o.x) * ix, t1 = (B[b + 3] - o.x) * ix
      let tmin = Math.min(t0, t1), tmax = Math.max(t0, t1)
      t0 = (B[b + 1] - o.y) * iy; t1 = (B[b + 4] - o.y) * iy
      tmin = Math.max(tmin, Math.min(t0, t1)); tmax = Math.min(tmax, Math.max(t0, t1))
      t0 = (B[b + 2] - o.z) * iz; t1 = (B[b + 5] - o.z) * iz
      tmin = Math.max(tmin, Math.min(t0, t1)); tmax = Math.min(tmax, Math.max(t0, t1))
      if (tmax >= Math.max(tmin, 0)) { entry.push(Math.max(tmin, 0)); leafOf.push(l) }
    }
    const byEntry = leafOf.map((_, i) => i).sort((a, b) => entry[a] - entry[b])
    let best = Infinity, bestP = -1
    for (const i of byEntry) {
      if (entry[i] > best) break
      const l = leafOf[i]
      for (let p = l * LEAF * 9, e = Math.min(T.length, (l + 1) * LEAF * 9); p < e; p += 9) {
        const t = triangle(T, p, o.x, o.y, o.z, d.x, d.y, d.z, side)
        if (t < best) { best = t; bestP = p }
      }
    }
    if (best === Infinity) return
    hitLocal.copy(d).multiplyScalar(best).add(o)
    hitWorld.copy(hitLocal).applyMatrix4(mesh.matrixWorld)
    const distance = raycaster.ray.origin.distanceTo(hitWorld)
    if (distance < raycaster.near || distance > raycaster.far) return
    const ux = T[bestP + 3] - T[bestP], uy = T[bestP + 4] - T[bestP + 1], uz = T[bestP + 5] - T[bestP + 2]
    const vx = T[bestP + 6] - T[bestP], vy = T[bestP + 7] - T[bestP + 1], vz = T[bestP + 8] - T[bestP + 2]
    const normal = new Vector3(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize()
    intersects.push({ distance, point: hitWorld.clone(), object: mesh, face: { a: 0, b: 0, c: 0, normal, materialIndex: 0 } } as Intersection)
  }
}

/** Möller–Trumbore: distance along the (local) ray to the triangle at `p`, or Infinity. Honours the material's side. */
function triangle(T: Float32Array, p: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, side: number) {
  const ax = T[p], ay = T[p + 1], az = T[p + 2]
  const e1x = T[p + 3] - ax, e1y = T[p + 4] - ay, e1z = T[p + 5] - az
  const e2x = T[p + 6] - ax, e2y = T[p + 7] - ay, e2z = T[p + 8] - az
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x
  const det = e1x * px + e1y * py + e1z * pz
  // det > 0: the ray meets the front face (counter-clockwise from the ray's side)
  if (side === DoubleSide ? Math.abs(det) < 1e-12 : side === BackSide ? det > -1e-12 : det < 1e-12) return Infinity
  const inv = 1 / det
  const tx = ox - ax, ty = oy - ay, tz = oz - az
  const u = (tx * px + ty * py + tz * pz) * inv
  if (u < 0 || u > 1) return Infinity
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x
  const v = (dx * qx + dy * qy + dz * qz) * inv
  if (v < 0 || u + v > 1) return Infinity
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv
  return t >= 0 ? t : Infinity
}

const idle = (fn: (d?: IdleDeadline) => void) =>
  'requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 6000 }) : setTimeout(fn, 2500)

function morton(x: number, y: number, z: number) {
  return (spread(x) << 2) | (spread(y) << 1) | spread(z)
}
function spread(v: number) {
  let x = Math.max(0, Math.min(1023, Math.floor(v)))
  x = (x | (x << 16)) & 0x030000ff
  x = (x | (x << 8)) & 0x0300f00f
  x = (x | (x << 4)) & 0x030c30c3
  x = (x | (x << 2)) & 0x09249249
  return x
}
