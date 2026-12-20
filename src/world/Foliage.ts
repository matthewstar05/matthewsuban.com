import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh,
  ShaderMaterial, Vector3,
} from 'three'
import { G } from '../core/globals'
import { fogPars, noise, wind } from '../shaders/common'
import type { Anchor, Canopy, CrownPaths } from './Island'

/** Deterministic RNG so the trees look the same on every visit. */
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SWAY = /* glsl */ `
${wind}
uniform float uCrownMotion;
// Hierarchical sway: w = 0 where a limb leaves the (static) trunk, ~1 at twig tips.
vec3 swayOffset(float w, float phase, vec2 anchor){
  float t = uTime;
  vec2 big = windAt(anchor, phase * 0.15);
  vec2 osc = uWindDir * sin(t * 1.55 + phase) * 0.55 + vec2(-uWindDir.y, uWindDir.x) * sin(t * 1.05 + phase * 1.7) * 0.3;
  vec2 h = (big * 0.17 + osc * 0.075 * (0.55 + uGust)) * w * w;
  float v = sin(t * 2.1 + phase * 2.3) * 0.035 * w * (0.4 + uGust);
  return vec3(h.x, v - dot(h, h) * 0.35, h.y);
}
// Negative weights belong to the new crown dressing. They fix the root of each vine
// and both ends of each light string, and use the exact same bend on their attachments.
vec3 foliageOffset(float w, float phase, vec2 anchor){
  if (w >= 0.0) return swayOffset(w, phase, anchor);
  return swayOffset(-1.0 - w, phase, anchor) * uCrownMotion;
}
`

interface Tip { p: Vector3; w: number; phase: number; anchor: [number, number] }

const PALETTES: Record<string, { leaves: string[]; accents: string[]; accentRate: number; size: [number, number] }> = {
  grove: { leaves: ['#7fb069', '#93c46f', '#6aa35d', '#aed27a', '#86bd73'], accents: ['#f7c3d0', '#fbdde5', '#fff1c9'], accentRate: 0.14, size: [0.2, 0.32] },
  tree: { leaves: ['#78ad63', '#8cbf6b', '#649b57', '#a3cb74', '#c4d982'], accents: ['#e9d77f'], accentRate: 0.04, size: [0.2, 0.3] },
  bush: { leaves: ['#5f9a5c', '#6fa762', '#82b86a', '#5a8f58'], accents: ['#fff4e6', '#f7c3d0', '#ffe08a'], accentRate: 0.07, size: [0.14, 0.22] },
  ivy: { leaves: ['#4f8a52', '#5f9a5c', '#6aa35d'], accents: [], accentRate: 0, size: [0.12, 0.18] },
}

export class Foliage {
  group = new Group()
  leafCount = 0
  limbTris = 0
  private crownMotion = { value: 1 }

  constructor(canopies: Canopy[], anchors: Anchor[], bushes: { center: Vector3; radius: number; ivy?: boolean }[], scale: number,
    crown?: CrownPaths, low = false, private motion = () => true) {
    this.update()
    const R = rng(1337)
    const fillRandom = rng(117)
    const limbs = new LimbBuilder()
    const leaves: LeafSpec[] = []

    // ---- trees: limbs + twigs from the anchors, leaves on the twigs
    const blossomOn: { blob: Canopy; tips: Tip[]; fill?: boolean }[] = []
    const trees = new Map<string, Canopy[]>()
    for (const c of canopies) { const a = trees.get(c.tree); if (a) a.push(c); else trees.set(c.tree, [c]) }
    for (const [tree, blobs] of trees) {
      const anc = anchors.filter((a) => a.tree === tree)
      const pal = PALETTES[tree === 'grove' ? 'grove' : 'tree']
      const phaseT = R() * 6.28
      for (const blob of blobs) {
        const a = anc.length
          ? anc.reduce((best, x) => (x.pos.distanceToSquared(blob.center) < best.pos.distanceToSquared(blob.center) ? x : best))
          : { pos: blob.center.clone().add(new Vector3(0, -blob.radius, 0)), radius: 0.15, tree }
        const random = blob.fill ? fillRandom : R
        const firstWeight = limbs.sway.length
        const tips = limbs.growInto(a.pos, Math.min(0.26, a.radius * 0.6 + 0.04), blob.center, blob.radius, random, phaseT, 'dir' in a ? a.dir : undefined)
        const n = Math.round(4 * Math.PI * blob.radius * blob.radius * 22 * scale)
        scatterLeaves(leaves, blob.center, blob.radius, n, tips, pal, random, blob.fill ? 0.04 : 0.12, blob.fill)
        if (blob.fill) for (let i = firstWeight; i < limbs.sway.length; i += 4) limbs.sway[i] = -1 - limbs.sway[i]
        if (tree === 'grove') blossomOn.push({ blob, tips, fill: blob.fill })
      }
    }
    // ---- bushes + ivy: leaves only, swaying from their base
    for (const b of bushes) {
      const isIvy = !!b.ivy
      const pal = PALETTES[isIvy ? 'ivy' : 'bush']
      const base: [number, number] = [b.center.x, b.center.z]
      const tips: Tip[] = []
      for (let k = 0; k < 7; k++) {
        const d = randUnit(R)
        tips.push({ p: b.center.clone().addScaledVector(d, b.radius * 0.6), w: 0.25 + 0.4 * Math.max(0, d.y + 0.4), phase: R() * 6.28, anchor: base })
      }
      const n = Math.round(4 * Math.PI * b.radius * b.radius * 46 * scale)
      scatterLeaves(leaves, b.center, b.radius, n, tips, pal, R, 0.5)
    }

    // ---- blossom (task 32): clusters of little pink flowers over the wishing tree, where its falling petals come from.
    // They draw from their own random stream, so every other leaf stays exactly where it was.
    const RB = rng(3232)
    for (const { blob, tips, fill } of blossomOn) addBlossom(leaves, blob.center, blob.radius, Math.round(blob.radius * blob.radius * 3.2 * scale), tips, fill ? fillRandom : RB, fill)

    if (crown) addCrownDressing(crown, limbs, leaves, low)

    // ---- limbs mesh
    const limbGeo = limbs.geometry()
    this.limbTris = limbGeo.index ? limbGeo.index.count / 3 : 0
    const limbMat = new ShaderMaterial({
      uniforms: {
        uCrownMotion: this.crownMotion, uTime: G.uTime, uWindDir: G.uWindDir, uWind: G.uWind, uGust: G.uGust, uNight: G.uNight,
        uLightDir: G.uLightDir, uLightColor: G.uLightColor, uAmbient: G.uAmbient,
        uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSway; attribute vec3 aColor;
        varying vec3 vN; varying vec3 vW; varying vec3 vCol;
        ${noise}
        ${SWAY}
        void main(){
          vec3 p = position + foliageOffset(aSway.x, aSway.y, aSway.zw);
          vec4 w = modelMatrix * vec4(p, 1.0);
          vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vCol = aColor;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLightDir, uLightColor, uAmbient; uniform float uNight;
        varying vec3 vN; varying vec3 vW; varying vec3 vCol;
        ${fogPars}
        void main(){
          vec3 n = normalize(vN);
          float d = clamp(dot(n, normalize(uLightDir)) * 0.6 + 0.4, 0.0, 1.0);
          vec3 col = vCol * (uAmbient * 0.75 + uLightColor * d * 0.8);
          col = applyFog(col, length(vW - cameraPosition));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    })
    const limbMesh = new Mesh(limbGeo, limbMat)
    limbMesh.frustumCulled = false
    this.group.add(limbMesh)

    // ---- leaves
    const leafGeo = makeLeafGeometry()
    const count = leaves.length
    this.leafCount = count
    const mesh = new InstancedMesh(leafGeo, makeLeafMaterial(this.crownMotion), count)
    const sway = new Float32Array(count * 4), blob = new Float32Array(count * 4), tint = new Float32Array(count * 4)
    const m = new Matrix4()
    leaves.forEach((l, i) => {
      m.makeBasis(l.x, l.y, l.z).scale(new Vector3(l.s, l.s, l.s)).setPosition(l.p)
      mesh.setMatrixAt(i, m)
      sway.set([l.w, l.phase, l.anchor[0], l.anchor[1]], i * 4)
      blob.set([l.c.x, l.c.y, l.c.z, l.r], i * 4)
      tint.set([l.col.r, l.col.g, l.col.b, l.bulb ? 1 : 0], i * 4)
    })
    leafGeo.setAttribute('aSway', new InstancedBufferAttribute(sway, 4))
    leafGeo.setAttribute('aBlob', new InstancedBufferAttribute(blob, 4))
    leafGeo.setAttribute('aTint', new InstancedBufferAttribute(tint, 4))
    mesh.instanceMatrix.needsUpdate = true
    mesh.frustumCulled = false
    this.group.add(mesh)
  }

  update() { this.crownMotion.value = Number(this.motion()) }
}

// ------------------------------------------------------------------ leaves

interface LeafSpec { p: Vector3; x: Vector3; y: Vector3; z: Vector3; s: number; w: number; phase: number; anchor: [number, number]; c: Vector3; r: number; col: Color; bulb?: boolean }

function randUnit(R: () => number) {
  const u = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - u * u)
  return new Vector3(Math.cos(a) * s, u, Math.sin(a) * s)
}

function scatterLeaves(out: LeafSpec[], c: Vector3, r: number, n: number, tips: Tip[], pal: typeof PALETTES['grove'], R: () => number, openBottom: number, fill = false) {
  const up = new Vector3(0, 1, 0)
  for (let i = 0; i < n; i++) {
    const d = randUnit(R)
    if (d.y < -0.45 && R() < openBottom + 0.45) continue          // a lighter, open underside
    const rad = r * (0.55 + 0.45 * Math.sqrt(R()))
    const p = c.clone().addScaledVector(new Vector3(d.x, d.y * 0.86, d.z), rad)
    // face outward-ish, hang with a little droop
    const z = d.clone().addScaledVector(randUnit(R), 0.65).normalize()
    let y = new Vector3().crossVectors(z, randUnit(R)).normalize().addScaledVector(up, -0.35).normalize()
    const x = new Vector3().crossVectors(y, z).normalize()
    y = new Vector3().crossVectors(z, x).normalize()
    let best = tips[0], bd = Infinity
    for (const t of tips) { const dd = t.p.distanceToSquared(p); if (dd < bd) { bd = dd; best = t } }
    const accent = R() < pal.accentRate
    const col = new Color(accent ? pal.accents[Math.floor(R() * pal.accents.length)] : pal.leaves[Math.floor(R() * pal.leaves.length)])
    col.multiplyScalar(0.92 + R() * 0.16)
    const s = (pal.size[0] + (pal.size[1] - pal.size[0]) * R()) * (accent ? 0.8 : 1)
    out.push({ p, x, y, z, s, w: fill ? -1.12 - best.w : best.w + 0.12, phase: best.phase + R() * 0.6, anchor: best.anchor, c: c.clone(), r, col })
  }
}

const BLOSSOM = ['#f29bb8', '#f6afc6', '#ec88aa', '#f9c4d4']

/**
 * Clusters of two to four five-petalled flowers on the outside of a canopy blob, mostly its upper half. Each petal is
 * a small leaf, its stem at the flower's centre, so a flower is five of them in a ring: same mesh, same draw call.
 */
function addBlossom(out: LeafSpec[], c: Vector3, r: number, clusters: number, tips: Tip[], R: () => number, fill = false) {
  for (let i = 0; i < clusters; i++) {
    const d = randUnit(R)
    if (d.y < -0.2) d.y = -d.y * 0.5
    d.normalize()
    const at = c.clone().addScaledVector(new Vector3(d.x, d.y * 0.86, d.z), r * (0.97 + 0.09 * R()))   // on the surface
    let best = tips[0], bd = Infinity
    for (const t of tips) { const dd = t.p.distanceToSquared(at); if (dd < bd) { bd = dd; best = t } }
    const flowers = 2 + Math.floor(R() * 3)
    for (let f = 0; f < flowers; f++) {
      const p = at.clone().addScaledVector(randUnit(R), 0.2)
      const z = d.clone().addScaledVector(randUnit(R), 0.45).normalize()          // facing out of the canopy
      const x0 = new Vector3().crossVectors(z, randUnit(R)).normalize(), y0 = new Vector3().crossVectors(z, x0)
      const col = new Color(BLOSSOM[Math.floor(R() * BLOSSOM.length)]).multiplyScalar(0.95 + R() * 0.1)
      const size = 0.11 + R() * 0.04, turn = R() * Math.PI * 2, phase = best.phase + R() * 0.6
      const w = fill ? -1.12 - best.w : best.w + 0.12
      for (let k = 0; k < 5; k++) {
        const ang = turn + (k * Math.PI * 2) / 5
        const y = x0.clone().multiplyScalar(Math.cos(ang)).addScaledVector(y0, Math.sin(ang)).addScaledVector(z, 0.25).normalize()
        const x = new Vector3().crossVectors(y, z).normalize()
        const zz = new Vector3().crossVectors(x, y).normalize()
        out.push({ p, x, y, z: zz, s: size, w, phase, anchor: best.anchor, c: c.clone(), r, col })
      }
    }
  }
}

/** An ovate leaf folded along its midrib: 8 triangles, no texture, crisp polygon edges. */
function makeLeafGeometry() {
  const v = [
    [0, 0, 0], [-0.4, 0.3, 0.07], [0.4, 0.3, 0.07], [-0.32, 0.7, 0.06], [0.32, 0.7, 0.06], [0, 1.0, 0.0],
    [0, 0.3, -0.02], [0, 0.7, -0.02],
  ]
  const f = [[0, 1, 6], [6, 1, 3], [6, 3, 7], [7, 3, 5], [0, 6, 2], [6, 4, 2], [6, 7, 4], [7, 5, 4]]
  const pos: number[] = [], uv: number[] = []
  for (const tri of f) for (const i of tri) { pos.push(v[i][0], v[i][1] - 0.05, v[i][2]); uv.push(v[i][0] + 0.5, v[i][1]) }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.computeVertexNormals()
  return g
}

function addCrownDressing(crown: CrownPaths, limbs: LimbBuilder, leaves: LeafSpec[], low: boolean) {
  const green = ['#65924d', '#83a957', '#567e46'].map((c) => new Color(c))
  const bulbs = ['#ffd28a', '#ffbe6e', '#ffe3a8', '#ffc578'].map((c) => new Color(c))
  const stem = new Color('#667b4d'), wire = new Color('#554c3f'), blossom = new Color('#f4b6bf')
  const up = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1)
  for (const [i, strand] of [...crown.vines, ...crown.strings].entries()) {
    const pts = strand.points.map((p) => new Vector3().fromArray(p))
    const anchor: [number, number] = [pts[0].x, pts[0].z], phase = i * 1.77, last = pts.length - 1
    const isVine = 'leaves' in strand
    const weight = pts.map((_, k) => -1 - (isVine ? 0.85 * k / last : 0.28 * Math.sin(Math.PI * k / last)))
    const radius = pts.map((_, k) => isVine ? 0.024 - 0.014 * k / last : 0.0085)
    limbs.tube(pts, radius, weight, phase, anchor, 5, isVine ? stem : wire, true)
    if (isVine) {
      const plane = new Vector3().subVectors(pts[1], pts[0]).setY(0).normalize()
      for (const { at, side, size, flower } of strand.leaves) {
        const p = pts[at]
        const y = new Vector3().crossVectors(up, plane).multiplyScalar(side).addScaledVector(up, -0.52).addScaledVector(plane, 0.28).normalize()
        const x = new Vector3().crossVectors(y, plane).normalize(), z = new Vector3().crossVectors(x, y).normalize()
        const tip = { p, w: weight[at], phase, anchor, c: p.clone().addScaledVector(z, -0.18), r: 0.2 }
        leaves.push({ ...tip, x, y, z, s: size, col: green[(at + i) % green.length] })
        if (flower) {
          const fp = p.clone().addScaledVector(y, size * 0.22)
          for (let k = 0; k < 5; k++) {
            const yy = y.clone().applyAxisAngle(z, k * Math.PI * 0.4)
            leaves.push({ ...tip, p: fp, x: new Vector3().crossVectors(yy, z), y: yy, z, s: size * 0.34, col: blossom })
          }
        }
      }
    } else {
      for (const [k, at] of strand.bulbs.entries()) {
        if (low && k % 2) continue
        const p = pts[at]
        leaves.push({ p, x: X, y: up, z: Z, s: 0.11, w: weight[at], phase, anchor, c: p, r: 1, col: bulbs[(i + k) % bulbs.length], bulb: true })
      }
    }
  }
}

function makeLeafMaterial(crownMotion: { value: number }) {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      uCrownMotion: crownMotion, uGlowLevel: G.uGlowLevel, uTime: G.uTime, uWindDir: G.uWindDir, uWind: G.uWind, uGust: G.uGust, uNight: G.uNight,
      uLightDir: G.uLightDir, uLightColor: G.uLightColor, uAmbient: G.uAmbient,
      uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSway; attribute vec4 aBlob; attribute vec4 aTint;
      varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying vec4 vBlob; varying float vBulb; varying float vY;
      ${noise}
      ${SWAY}
      void main(){
        vec3 p = position;
        // flutter: each leaf twists about its stem
        float fl = sin(uTime * (5.5 + aSway.y) + aSway.y * 9.0) * (0.25 + uGust * 0.35) * uWind;
        if (aSway.x < 0.0) fl *= uCrownMotion;
        p.z += p.y * fl * 0.35;
        p.x += p.y * fl * 0.12;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        // The folded leaf's outline doubles as a small teardrop bulb facing the camera.
        if (aTint.a > 0.5) {
          w = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vec3 right = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x);
          float size = length(instanceMatrix[0].xyz);
          w.xyz += (right * position.x * 0.78 - vec3(0.0, position.y, 0.0)) * size;
        }
        w.xyz += foliageOffset(aSway.x, aSway.y, aSway.zw);
        vW = w.xyz; vY = position.y;
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vCol = aTint.rgb; vBulb = aTint.a;
        vBlob = vec4((modelMatrix * vec4(aBlob.xyz, 1.0)).xyz, aBlob.w);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLightDir, uLightColor, uAmbient; uniform float uNight, uGlowLevel, uTime, uCrownMotion;
      varying vec3 vN; varying vec3 vW; varying vec3 vCol; varying vec4 vBlob; varying float vBulb; varying float vY;
      ${fogPars}
      void main(){
        if (vBulb > 0.5) {
          float glow = max(uNight, uGlowLevel);
          float seed = fract(sin(dot(vBlob.xz, vec2(12.9898, 78.233))) * 43758.5453);
          float tw = mix(1.0, 0.80 + 0.20 * sin(uTime * (1.2 + seed * 0.9) + seed * 40.0), uCrownMotion);
          vec3 bulb = vCol * (0.42 + glow * tw * (4.1 + 1.1 * vY));
          gl_FragColor = vec4(applyFog(bulb, length(vW - cameraPosition)), 1.0);
          #include <colorspace_fragment>
          return;
        }
        vec3 L = normalize(uLightDir);
        vec3 V = normalize(cameraPosition - vW);
        vec3 ln = normalize(vN);
        if (!gl_FrontFacing) ln = -ln;
        vec3 sn = normalize(vW - vBlob.xyz);
        vec3 n = normalize(mix(ln, sn, 0.72));               // soft, volumetric canopy shading
        float depth = clamp(length(vW - vBlob.xyz) / vBlob.w, 0.0, 1.0);
        float ao = mix(0.38, 1.0, smoothstep(0.45, 1.0, depth));
        float selfShadow = smoothstep(-0.55, 0.45, dot(sn, L));
        float diff = clamp(dot(n, L) * 0.55 + 0.45, 0.0, 1.0) * mix(0.45, 1.0, selfShadow);
        vec3 col = vCol * (uAmbient * 0.62 * ao + uLightColor * diff * ao * 1.02);
        float back = pow(clamp(dot(-V, L), 0.0, 1.0), 4.0) * (1.0 - max(dot(ln, L), 0.0));
        col += vCol * vec3(1.0, 0.93, 0.6) * back * 0.45 * (1.0 - uNight);
        col += pow(1.0 - abs(dot(n, V)), 3.0) * 0.06 * (1.0 - uNight);
        col *= 0.94 + 0.12 * vY;                              // lighter toward the leaf tip
        col = applyFog(col, length(vW - cameraPosition));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}

// ------------------------------------------------------------------ limbs

class LimbBuilder {
  pos: number[] = []
  nrm: number[] = []
  sway: number[] = []
  col: number[] = []
  idx: number[] = []
  private bark = [new Color('#a57e64'), new Color('#8c6a52'), new Color('#b38d70')]

  /**
   * Grow a few limbs from an anchor into a canopy blob; returns twig tips for leaf attachment. With `along` (a
   * baked branch's tip and heading), the limbs start just inside the tip and leave along the branch before
   * bending toward their targets, so the wood carries on instead of sprouting sideways out of a stump.
   */
  growInto(a: Vector3, r0: number, c: Vector3, r: number, R: () => number, phaseT: number, along?: Vector3): Tip[] {
    const tips: Tip[] = []
    const anchor: [number, number] = [a.x, a.z]
    const outward = c.clone().sub(a).normalize()
    const nLimbs = Math.round(3 + r * 1.4)
    for (let l = 0; l < nLimbs; l++) {
      const dir = randUnit(R).addScaledVector(outward, 0.9).add(new Vector3(0, 0.45, 0)).normalize()
      const target = c.clone().addScaledVector(dir, r * (0.45 + 0.35 * R()))
      const jit = randUnit(R)
      const start = along
        ? a.clone().addScaledVector(along, -r0 * 0.7).addScaledVector(jit, r0 * 0.2)
        : a.clone().addScaledVector(jit, r0 * 0.4)
      const ctrl = start.clone().lerp(target, 0.45).add(new Vector3(0, r * 0.22, 0)).addScaledVector(randUnit(R), r * 0.18)
      // first tangent = the branch's heading (a quadratic curve leaves start toward ctrl)
      if (along) ctrl.lerp(start.clone().addScaledVector(along, start.distanceTo(target) * 0.5), 0.75)
      const pts: Vector3[] = [], rad: number[] = [], w: number[] = []
      const segs = 7
      for (let k = 0; k <= segs; k++) {
        const t = k / segs
        pts.push(bez(start, ctrl, target, t))
        rad.push(r0 * Math.pow(1 - t, 1.2) * 0.85 + 0.022)
        w.push(t * 0.85)
      }
      const phase = phaseT + R() * 2.5
      const color = this.bark[Math.floor(R() * this.bark.length)]
      this.tube(pts, rad, w, phase, anchor, 5, color)
      tips.push({ p: target.clone(), w: 0.85, phase, anchor })
      // twigs
      for (const t of [0.4, 0.55, 0.7, 0.85, 0.95]) {
        const nt = R() < 0.6 ? 2 : 1
        for (let j = 0; j < nt; j++) {
          const p0 = bez(start, ctrl, target, t)
          const d = randUnit(R).addScaledVector(dir, 0.5).add(new Vector3(0, 0.25, 0)).normalize()
          const len = (0.5 + 0.7 * R()) * Math.min(r, 2.4) * 0.5
          const p2 = p0.clone().addScaledVector(d, len)
          const p1 = p0.clone().lerp(p2, 0.5).add(new Vector3(0, len * 0.15, 0))
          const tw = [p0, p1, p2]
          const wt = t * 0.85
          this.tube(tw, [0.03, 0.018, 0.008], [wt, wt + 0.12, wt + 0.25], phase + j * 0.7, anchor, 4, color)
          tips.push({ p: p2, w: wt + 0.25, phase: phase + j * 0.7, anchor })
          tips.push({ p: p1, w: wt + 0.12, phase: phase + j * 0.7, anchor })
        }
      }
    }
    return tips
  }

  tube(pts: Vector3[], rad: number[], w: number[], phase: number, anchor: [number, number], sides: number, color: Color, cap = false) {
    const base = this.pos.length / 3
    let prevN: Vector3 | null = null
    for (let i = 0; i < pts.length; i++) {
      const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize()
      let n: Vector3
      if (!prevN) n = new Vector3().crossVectors(t, Math.abs(t.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).normalize()
      else n = prevN.clone().addScaledVector(t, -prevN.dot(t)).normalize()
      prevN = n
      const b = new Vector3().crossVectors(t, n)
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2
        const dir = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a))
        const p = pts[i].clone().addScaledVector(dir, rad[i])
        this.pos.push(p.x, p.y, p.z)
        this.nrm.push(dir.x, dir.y, dir.z)
        this.sway.push(w[i], phase, anchor[0], anchor[1])
        this.col.push(color.r, color.g, color.b)
      }
    }
    for (let i = 0; i < pts.length - 1; i++) {
      for (let s = 0; s < sides; s++) {
        const a = base + i * sides + s, b2 = base + i * sides + ((s + 1) % sides)
        const c2 = base + (i + 1) * sides + ((s + 1) % sides), d = base + (i + 1) * sides + s
        this.idx.push(a, b2, c2, a, c2, d)
      }
    }
    if (cap) {
      const end = base + (pts.length - 1) * sides
      for (let s = 1; s < sides - 1; s++) this.idx.push(base, base + s + 1, base + s, end, end + s, end + s + 1)
    }
  }

  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nrm), 3))
    g.setAttribute('aSway', new BufferAttribute(new Float32Array(this.sway), 4))
    g.setAttribute('aColor', new BufferAttribute(new Float32Array(this.col), 3))
    g.setIndex(this.idx)
    return g
  }
}

function bez(a: Vector3, b: Vector3, c: Vector3, t: number) {
  const u = 1 - t
  return new Vector3().addScaledVector(a, u * u).addScaledVector(b, 2 * u * t).addScaledVector(c, t * t)
}
