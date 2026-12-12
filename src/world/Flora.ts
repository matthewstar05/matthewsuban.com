import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh,
  ShaderMaterial, Texture, Vector2, Vector3,
} from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import { G } from '../core/globals'
import { fogPars, noise, pondLightPars, wind } from '../shaders/common'
import type { LightProbe } from './LightProbe'

interface Inst { p: Vector3; yaw: number; s: number; col: Color; lm: Vector2; alb: Color; kind: number }

const FLOWER_COLS = ['#fff6ea', '#fff6ea', '#f7c3d0', '#ffe08a', '#c9b8f0', '#f4a3a8', '#ffffff', '#bfe3ff']
const PAD_RADIUS = 0.34

/** Wildflowers, flowerbeds, reeds and lily pads. Same lightmap-matched lighting as the grass. */
export class Flora {
  group = new Group()

  constructor(grounds: Mesh[], beds: { center: Vector3; radius: number }[], pond: Mesh | undefined,
    day: Texture, night: Texture, scale: number, probe?: LightProbe) {
    const R = mulberry(77)
    const flowers: Inst[] = []
    const main = grounds.find((g) => g.name.includes('Main')) ?? grounds[0]
    const geo = main.geometry
    const sampler = new MeshSurfaceSampler(main).setWeightAttribute(geo.getAttribute('grassW') ? 'grassW' : null).build()
    const p = new Vector3(), n = new Vector3(), c = new Color(), uv = new Vector2()
    const target = Math.round(3200 * scale)
    let guard = 0
    while (flowers.length < target && guard++ < target * 12) {
      sampler.sample(p, n, c, uv)
      // patches: flowers gather in drifts instead of an even sprinkle
      const patch = Math.sin(p.x * 0.31 + 1.3) * Math.sin(p.z * 0.27 - 0.7) + Math.sin(p.x * 0.11 - p.z * 0.17) * 0.6
      if (patch < 0.35 || R() > 0.75) continue
      if (probe && probe.exposure(uv.x, uv.y, c.r, c.g, c.b) < 0.32) continue
      const ci = Math.floor((Math.sin(p.x * 0.07) * 0.5 + 0.5 + R() * 0.35) * FLOWER_COLS.length) % FLOWER_COLS.length
      flowers.push({ p: p.clone(), yaw: R() * 6.28, s: 0.7 + R() * 0.6, col: new Color(FLOWER_COLS[ci]), lm: uv.clone(), alb: c.clone(), kind: 0 })
    }
    // flowerbeds: dense and colourful
    for (const b of beds) {
      for (let k = 0; k < 40 * scale + 10; k++) {
        const a = R() * 6.28, r = Math.sqrt(R()) * b.radius * 0.85
        const q = b.center.clone().add(new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r))
        const near = nearestSample(main, q)
        flowers.push({ p: q, yaw: R() * 6.28, s: 1.1 + R() * 0.5, col: new Color(FLOWER_COLS[2 + Math.floor(R() * 6)]), lm: near.uv, alb: near.col, kind: 0 })
      }
    }
    this.group.add(makeInstanced(makeFlowerGeometry(), flowers, day, night, 1.0))

    // ---- reeds + cattails around the pond, lily pads on it
    if (pond) {
      pond.geometry.computeBoundingSphere()
      const bs = pond.geometry.boundingSphere!.clone().applyMatrix4(pond.matrixWorld)
      const pc = bs.center
      const pr = bs.radius
      const reeds: Inst[] = []
      for (let k = 0; k < 220 * Math.max(0.5, scale); k++) {
        const a = R() * 6.28
        if (Math.sin(a * 3.0 + 1.0) < -0.3) continue                 // leave gaps in the ring
        const r = pr * (0.92 + R() * 0.22)
        const q = pc.clone().add(new Vector3(Math.cos(a) * r, -0.05, Math.sin(a) * r))
        const near = nearestSample(main, q)
        q.y = near.y
        reeds.push({ p: q, yaw: R() * 6.28, s: 0.8 + R() * 0.7, col: new Color('#8a6a48'), lm: near.uv, alb: near.col, kind: 0 })
      }
      // stiff stalks: a passing cursor tilts them a little instead of folding them like the flowers
      this.group.add(makeInstanced(makeReedGeometry(), reeds, day, night, 1.4, false, { push: 0.3, stiff: 1 }))
      const pads: Inst[] = []
      const padRandom = mulberry(42)
      const colors = ['#79ad63', '#659954', '#83a75c', '#6a9f72']
      for (let attempt = 0; attempt < 160 && pads.length < 16; attempt++) {
        const angle = padRandom() * Math.PI * 2
        const radius = Math.sqrt(padRandom()) * pr * 0.75
        const size = 0.7 + padRandom() * 0.6
        const yaw = padRandom() * Math.PI * 2
        const q = pc.clone().add(new Vector3(Math.cos(angle) * radius, 0.035, Math.sin(angle) * radius))
        // Leave space around each pad even as it turns, and keep its bob above the water.
        if (pads.some((pad) => q.distanceTo(pad.p) < PAD_RADIUS * (size + pad.s) + 0.05)) continue
        pads.push({ p: q, yaw, s: size, col: new Color(colors[pads.length % colors.length]), lm: new Vector2(), alb: new Color(1, 1, 1), kind: 0 })
      }
      const low = scale < 0.6
      const flowers = pads.filter((_, i) => i % 5 === 0).map((pad, i) => ({
        ...pad, col: new Color(i % 2 ? '#edb5b1' : '#f5d3bd'),
      }))
      this.group.add(makeInstanced(makePadGeometry(low), pads, null, null, 0, true))
      this.group.add(makeInstanced(makeLilyGeometry(low), flowers, null, null, 0, true))
    }
  }
}

function nearestSample(m: Mesh, q: Vector3) {
  // cheap: find the nearest vertex in XZ and borrow its lightmap UV, albedo and height
  const pos = m.geometry.getAttribute('position') as BufferAttribute
  const uv = m.geometry.getAttribute('uv') as BufferAttribute
  const col = m.geometry.getAttribute('color') as BufferAttribute
  let best = 0, bd = Infinity
  for (let i = 0; i < pos.count; i += 3) {
    const dx = pos.getX(i) - q.x, dz = pos.getZ(i) - q.z
    const d = dx * dx + dz * dz
    if (d < bd) { bd = d; best = i }
  }
  return {
    uv: new Vector2(uv.getX(best), uv.getY(best)),
    col: col ? new Color(col.getX(best), col.getY(best), col.getZ(best)) : new Color(0.5, 0.7, 0.4),
    y: pos.getY(best),
  }
}

/**
 * `push` scales how far the cursor shoves a set (flowers 1). `stiff` 0 bends a stalk along its length like
 * grass, 1 tilts it from the root like a rigid stalk; wind sway is the same either way.
 */
function makeInstanced(
  base: BufferGeometry, list: Inst[], day: Texture | null, night: Texture | null, sway: number, water = false,
  { push = 1, stiff = 0 } = {},
) {
  const g = new InstancedBufferGeometry()
  g.index = base.index
  for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k])
  const n = list.length
  const off = new Float32Array(n * 4), col = new Float32Array(n * 4), lm = new Float32Array(n * 2), alb = new Float32Array(n * 3)
  list.forEach((f, i) => {
    off.set([f.p.x, f.p.y, f.p.z, f.yaw], i * 4)
    col.set([f.col.r, f.col.g, f.col.b, f.s], i * 4)
    lm.set([f.lm.x, f.lm.y], i * 2)
    alb.set([f.alb.r, f.alb.g, f.alb.b], i * 3)
  })
  g.setAttribute('aOff', new InstancedBufferAttribute(off, 4))
  g.setAttribute('aCol', new InstancedBufferAttribute(col, 4))
  g.setAttribute('aLmUv', new InstancedBufferAttribute(lm, 2))
  g.setAttribute('aAlb', new InstancedBufferAttribute(alb, 3))
  g.instanceCount = n
  const mat = new ShaderMaterial({
    side: DoubleSide,
    defines: water ? { WATER: 1 } : {},
    uniforms: {
      uTime: G.uTime, uWindDir: G.uWindDir, uWind: G.uWind, uGust: G.uGust, uNight: G.uNight, uGlowLevel: G.uGlowLevel,
      uLightDir: G.uLightDir, uLightColor: G.uLightColor, uAmbient: G.uAmbient,
      uPointer: G.uPointer, uPointerStrength: G.uPointerStrength,
      uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar, uPondLight: G.uPondLight,
      uDay: { value: day }, uNightMap: { value: night }, uSway: { value: sway },
      uPush: { value: push }, uStiff: { value: stiff },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aOff; attribute vec4 aCol; attribute vec2 aLmUv; attribute vec3 aAlb; attribute float aPart;
      uniform float uSway, uPush, uStiff; uniform vec3 uPointer; uniform float uPointerStrength;
      varying vec3 vCol; varying vec2 vLmUv; varying vec3 vAlb; varying vec3 vW; varying vec3 vN; varying float vPart;
      ${noise}
      ${wind}
      void main(){
        vec3 p = position * aCol.w;
        float cs = cos(aOff.w), sn = sin(aOff.w);
        p.xz = mat2(cs, -sn, sn, cs) * p.xz;
        vec3 nn = normal; nn.xz = mat2(cs, -sn, sn, cs) * nn.xz;
        #ifdef WATER
          p.y += sin(uTime * 0.9 + aOff.x * 3.0) * 0.012;
          float r = sin(uTime * 0.15 + aOff.z) * 0.15;
          p.xz = mat2(cos(r), -sin(r), sin(r), cos(r)) * p.xz;
        #else
          float h = max(position.y, 0.0);
          vec2 w = windAt(aOff.xz, aOff.w * 3.0) * 0.22 * uSway;
          vec2 d = aOff.xz - uPointer.xz; float dist = length(d);
          float near = 1.0 - smoothstep(0.0, 4.2, dist);
          near = near * near * (3.0 - 2.0 * near) * uPointerStrength;
          vec2 push = (dist > 1e-3 ? d / dist : vec2(0.0)) * near * 0.22 * uPush;
          p.xz += w * h * h * 2.2 + push * mix(h * h * 2.2, h * 1.2, uStiff);
          w += push;
          p.y -= dot(w, w) * h * 1.5;
        #endif
        vec4 wp = modelMatrix * vec4(aOff.xyz + p, 1.0);
        vW = wp.xyz; vN = normalize(mat3(modelMatrix) * nn); vPart = aPart;
        vCol = aCol.rgb; vLmUv = aLmUv; vAlb = aAlb;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDay, uNightMap; uniform float uNight, uGlowLevel; uniform vec3 uLightDir, uLightColor, uAmbient;
      varying vec3 vCol; varying vec2 vLmUv; varying vec3 vAlb; varying vec3 vW; varying vec3 vN; varying float vPart;
      ${fogPars}
      ${pondLightPars}
      void main(){
        vec3 base = vPart < 0.5 ? vec3(0.42, 0.62, 0.32) : (vPart > 1.5 ? vec3(1.0, 0.82, 0.38) : vCol);
        #ifdef WATER
          vec3 n = normalize(vN);
          float d = clamp(dot(n, normalize(uLightDir)) * 0.5 + 0.5, 0.0, 1.0);
          if (vPart > 2.5) base = vCol * 0.67;
          if (vPart > 3.5) base = vCol * 1.31;
          vec3 col = base * (uAmbient * 0.6 + uLightColor * d * 0.75);
        #else
          vec3 lm = mix(sqrt(texture2D(uDay, vLmUv, 2.5).rgb), sqrt(texture2D(uNightMap, vLmUv, 2.5).rgb), uNight); lm *= lm;
          const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
          // light arriving at the root = lightmap / ground albedo. Brightness drives shade (tree shadows, dusk),
          // and half of the light's own hue carries through (warm sun, orange lantern pools at night)
          float li = dot(lm, LW) / max(dot(vAlb, LW), 0.03);
          float floorL = mix(0.42, 0.1, uNight);
          li = floorL + (1.0 - floorL) * smoothstep(0.0, 1.2, li);
          vec3 hueL = lm / max(dot(lm, LW), 1e-3);
          vec3 hueA = vAlb / max(dot(vAlb, LW), 1e-3);
          vec3 tint = clamp(hueL / max(hueA, vec3(0.05)), vec3(0.6), vec3(1.6));
          vec3 irr = li * mix(vec3(1.0), tint, 0.3) * mix(vec3(1.0), vec3(0.75, 0.82, 1.08), uNight);
          vec3 col = base * irr * (vPart > 0.5 ? 1.08 : 0.9);
        #endif
        col += base * pondLight(vW, uGlowLevel) * 0.2;
        col = applyFog(col, length(vW - cameraPosition));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(g, mat)
  mesh.frustumCulled = false
  return mesh
}

function finish(pos: number[], part: number[]) {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 1))
  g.computeVertexNormals()
  return g
}

/** Low-poly flower: a 3-sided stem, five petals as a star, a little raised centre. */
function makeFlowerGeometry() {
  const pos: number[] = [], part: number[] = []
  const H = 0.34, sw = 0.012
  for (let s = 0; s < 3; s++) {
    const a0 = (s / 3) * 6.283, a1 = ((s + 1) / 3) * 6.283
    const x0 = Math.cos(a0) * sw, z0 = Math.sin(a0) * sw, x1 = Math.cos(a1) * sw, z1 = Math.sin(a1) * sw
    pos.push(x0, 0, z0, x1, 0, z1, x1 * 0.6, H, z1 * 0.6, x0, 0, z0, x1 * 0.6, H, z1 * 0.6, x0 * 0.6, H, z0 * 0.6)
    part.push(0, 0, 0, 0, 0, 0)
  }
  // a leaf on the stem
  pos.push(0, H * 0.3, 0, 0.09, H * 0.45, 0.02, 0.02, H * 0.55, 0.0)
  part.push(0, 0, 0)
  const petals = 5, pr = 0.085
  for (let k = 0; k < petals; k++) {
    const a = (k / petals) * 6.283, b = a + 0.45, c = a - 0.45
    pos.push(0, H, 0, Math.cos(c) * pr * 0.55, H + 0.012, Math.sin(c) * pr * 0.55, Math.cos(a) * pr, H + 0.025, Math.sin(a) * pr)
    pos.push(0, H, 0, Math.cos(a) * pr, H + 0.025, Math.sin(a) * pr, Math.cos(b) * pr * 0.55, H + 0.012, Math.sin(b) * pr * 0.55)
    part.push(1, 1, 1, 1, 1, 1)
  }
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * 6.283, b = ((k + 1) / 5) * 6.283
    pos.push(0, H + 0.04, 0, Math.cos(a) * 0.028, H + 0.02, Math.sin(a) * 0.028, Math.cos(b) * 0.028, H + 0.02, Math.sin(b) * 0.028)
    part.push(2, 2, 2)
  }
  return finish(pos, part)
}

function makeReedGeometry() {
  const pos: number[] = [], part: number[] = []
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * 6.283 + 0.4
    const lean = 0.08 + b * 0.04, h = 0.9 - b * 0.18, w = 0.035
    const dx = Math.cos(a), dz = Math.sin(a)
    pos.push(-w * dz, 0, w * dx, w * dz, 0, -w * dx, dx * lean, h, dz * lean)
    part.push(0, 0, 0)
  }
  // cattail head (only visible as part of the shape; kind toggled by scale)
  const hx = 0.04, hy0 = 0.62, hy1 = 0.8
  for (let s = 0; s < 4; s++) {
    const a0 = (s / 4) * 6.283, a1 = ((s + 1) / 4) * 6.283
    const x0 = Math.cos(a0) * hx, z0 = Math.sin(a0) * hx, x1 = Math.cos(a1) * hx, z1 = Math.sin(a1) * hx
    pos.push(x0, hy0, z0, x1, hy0, z1, x1, hy1, z1, x0, hy0, z0, x1, hy1, z1, x0, hy1, z0)
    part.push(1, 1, 1, 1, 1, 1)
  }
  return finish(pos, part)
}

function makePadGeometry(low: boolean) {
  const pos: number[] = [], part: number[] = []
  const seg = low ? 14 : 28, r = PAD_RADIUS
  const point = (angle: number, radius: number, y: number) =>
    [Math.cos(angle) * radius, y, Math.sin(angle) * radius]
  const tri = (a: number[], b: number[], c: number[], material: number) => {
    pos.push(...a, ...b, ...c); part.push(material, material, material)
  }
  const angle = (k: number) => 0.3 + k / seg * (2 * Math.PI - 0.5)
  const edge = (a: number) => r * (0.95 + Math.sin(a * 5) * 0.04 + Math.cos(a * 9) * 0.016)
  const curl = (a: number) => 0.008 + Math.max(0, Math.cos(a * 3.5)) * 0.012
  const base = [0, 0.003, 0]
  for (let i = 0; i < seg; i++) {
    const a = angle(i), b = angle(i + 1)
    const outerA = point(a, edge(a), curl(a)), outerB = point(b, edge(b), curl(b))
    const midA = point(a, edge(a) * 0.64, -0.003), midB = point(b, edge(b) * 0.64, -0.003)
    tri(base, midB, midA, 1)
    tri(midA, midB, outerA, 1); tri(midB, outerB, outerA, 1)
    const rimA = point(a, edge(a) * 0.98, curl(a) - 0.012), rimB = point(b, edge(b) * 0.98, curl(b) - 0.012)
    tri(rimA, outerA, rimB, 3); tri(outerA, outerB, rimB, 3)
    if (i % (low ? 3 : 2) === 1) {
      const beam = (a + b) / 2
      const fork = point(beam, edge(beam) * 0.67, 0.006)
      tri([0, 0.006, 0], fork, point(beam + 0.035, edge(beam) * 0.67, 0.007), 4)
      tri(fork, point(beam - 0.06, edge(beam) * 0.89, curl(beam) * 0.8), point(beam + 0.024, edge(beam) * 0.67, 0.008), 4)
    }
  }
  return finish(pos, part)
}

function makeLilyGeometry(low: boolean) {
  const pos: number[] = [], part: number[] = []
  const rings = low ? 2 : 3
  for (let k = 0; k < rings; k++) {
    const count = 8 - k
    for (let i = 0; i < count; i++) {
      const a = (i + k * 0.42) / count * Math.PI * 2
      const r = 0.18 - k * 0.039, y = 0.045 + k * 0.024
      const pt = (radius: number, offset: number, h: number) => [Math.cos(a + offset) * radius, h, Math.sin(a + offset) * radius]
      const stem = [0, 0.026, 0]
      const left = pt(r * 0.66, 0.32, y), right = pt(r * 0.66, -0.32, y)
      const ridge = pt(r * 0.60, 0, y + 0.018), tip = pt(r, 0, y + 0.015)
      pos.push(...stem, ...ridge, ...left, ...stem, ...right, ...ridge, ...left, ...ridge, ...tip, ...ridge, ...right, ...tip)
      part.push(1, 1, 1, 4, 4, 4, 1, 1, 1, 4, 4, 4)
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, b = (i + 1) * Math.PI / 4
    pos.push(0, 0.11, 0, Math.cos(b) * 0.045, 0.073, Math.sin(b) * 0.045, Math.cos(a) * 0.045, 0.073, Math.sin(a) * 0.045)
    part.push(2, 2, 2)
  }
  return finish(pos, part)
}

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
