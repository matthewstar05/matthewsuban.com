import { BufferAttribute, Mesh, Object3D, Vector3 } from 'three'

/**
 * Keeps the overview camera out of the island. At the closest zoom and a low angle, the orbit used to put the
 * camera inside the back hills (where the ground, which has no underside, let you see through the island and
 * the buried parts of rocks), inside trees, and through roofs.
 *
 * Built once: a coarse "roof" over everything standing on the island (the ground, buildings, props, the
 * real-time tree canopies and bushes, the windmill's whole sail disc), each triangle filling the cells its
 * footprint covers with its highest point, then widened by a clearance. Each frame the camera may not be
 * below that roof; if it is, it moves straight back along its view line until it's clear. So where the
 * island is tall you simply can't zoom in quite as far, and nothing is ever clipped.
 */
export class CameraGuard {
  private readonly cell = 0.5
  private readonly half = 26          // metres from the centre the roof covers (the pier tip is at ~20)
  private readonly n: number
  private readonly roof: Float32Array

  constructor(group: Object3D, spheres: { center: Vector3; radius: number }[], clearance = 1.4, above = 1.1) {
    this.n = Math.ceil((this.half * 2) / this.cell)
    const h = new Float32Array(this.n * this.n).fill(-Infinity)
    group.updateMatrixWorld(true)
    const toLocal = group.matrixWorld.clone().invert()
    const v = [new Vector3(), new Vector3(), new Vector3()]
    group.traverse((o) => {
      const m = o as Mesh
      if (!m.isMesh || !m.geometry) return
      const mw = toLocal.clone().multiply(m.matrixWorld)
      if (m.userData.spin) {
        // spinning sails sweep a disc: treat their bounding sphere as solid
        m.geometry.computeBoundingSphere()
        const s = m.geometry.boundingSphere!
        this.disc(h, s.center.clone().applyMatrix4(mw), s.radius * mw.getMaxScaleOnAxis())
        return
      }
      const pos = m.geometry.getAttribute('position') as BufferAttribute
      const idx = m.geometry.getIndex()
      const tri = idx ? idx.count / 3 : pos.count / 3
      for (let t = 0; t < tri; t++) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx ? idx.getX(t * 3 + k) : t * 3 + k).applyMatrix4(mw)
        this.fill(h, Math.min(v[0].x, v[1].x, v[2].x), Math.max(v[0].x, v[1].x, v[2].x),
          Math.min(v[0].z, v[1].z, v[2].z), Math.max(v[0].z, v[1].z, v[2].z), Math.max(v[0].y, v[1].y, v[2].y))
      }
    })
    for (const s of spheres) this.disc(h, s.center, s.radius)
    // widen by the clearance (a round max filter) and lift by `above`
    const r = Math.ceil(clearance / this.cell)
    const out = new Float32Array(h.length).fill(-Infinity)
    for (let j = 0; j < this.n; j++) {
      for (let i = 0; i < this.n; i++) {
        let m = -Infinity
        for (let dj = -r; dj <= r; dj++) {
          const jj = j + dj
          if (jj < 0 || jj >= this.n) continue
          for (let di = -r; di <= r; di++) {
            const ii = i + di
            if (ii < 0 || ii >= this.n || di * di + dj * dj > r * r) continue
            const x = h[jj * this.n + ii]
            if (x > m) m = x
          }
        }
        out[j * this.n + i] = m + above
      }
    }
    this.roof = out
  }

  private fill(h: Float32Array, x0: number, x1: number, z0: number, z1: number, top: number) {
    const i0 = Math.max(0, Math.floor((x0 + this.half) / this.cell)), i1 = Math.min(this.n - 1, Math.floor((x1 + this.half) / this.cell))
    const j0 = Math.max(0, Math.floor((z0 + this.half) / this.cell)), j1 = Math.min(this.n - 1, Math.floor((z1 + this.half) / this.cell))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (top > h[j * this.n + i]) h[j * this.n + i] = top
  }

  private disc(h: Float32Array, c: Vector3, r: number) {
    const top = c.y + r
    const i0 = Math.max(0, Math.floor((c.x - r + this.half) / this.cell)), i1 = Math.min(this.n - 1, Math.floor((c.x + r + this.half) / this.cell))
    const j0 = Math.max(0, Math.floor((c.z - r + this.half) / this.cell)), j1 = Math.min(this.n - 1, Math.floor((c.z + r + this.half) / this.cell))
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * this.cell - this.half - c.x, z = (j + 0.5) * this.cell - this.half - c.z
        if (x * x + z * z <= (r + this.cell) * (r + this.cell) && top > h[j * this.n + i]) h[j * this.n + i] = top
      }
    }
  }

  /** The lowest the camera may be at island-local (x, z); -Infinity off the island. */
  roofAt(x: number, z: number) {
    const i = Math.floor((x + this.half) / this.cell), j = Math.floor((z + this.half) / this.cell)
    if (i < 0 || j < 0 || i >= this.n || j >= this.n) return -Infinity
    return this.roof[j * this.n + i]
  }

  private readonly dir = new Vector3()
  private readonly p = new Vector3()

  /** Move `camera` back along its view line (away from `target`) until it's above the roof. `lift` is the island's bob. */
  apply(camera: Vector3, target: Vector3, lift: number, maxDistance: number) {
    const clear = (q: Vector3) => q.y - lift >= this.roofAt(q.x, q.z)
    if (clear(camera)) return false
    this.dir.subVectors(camera, target)
    let d = this.dir.length()
    if (d < 1e-6) return false
    this.dir.divideScalar(d)
    for (; d < maxDistance; d += 0.2) {
      this.p.copy(target).addScaledVector(this.dir, d)
      if (clear(this.p)) break
    }
    camera.copy(target).addScaledVector(this.dir, Math.min(d, maxDistance))
    return true
  }
}
