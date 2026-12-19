import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, MathUtils, PerspectiveCamera, ShaderMaterial, Sphere, Texture, Vector2, Vector3, Vector4,
} from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import { G } from '../core/globals'
import { fogPars, noise, pondLightPars, wind } from '../shaders/common'
import type { Collider } from './Island'
import type { LightProbe } from './LightProbe'

/**
 * Tufts that can run at once (quick taps on a few spots), and how many clumps within 0.8 m make a spot grass on the
 * high tier, where a meadow has 22 or more and bare ground 0 or 1 (the threshold scales with the tier's clump count).
 */
const TUFTS = 4
const TUFT_MIN_CLUMPS = 6

/** The soil boxes in props.py's garden(), relative to the exported Col_garden collider.
 * The gaps between the rows are narrower than a clump. Give the outer edges room for leaning blades. */
function inGardenBeds(garden: Collider | undefined, point: Vector3, margin = 0) {
  if (!garden || garden.kind !== 'box') return false
  const dx = point.x - garden.pos.x, dz = point.z - garden.pos.z
  const x = dx * garden.dirX[0] + dz * garden.dirX[1]
  const z = dx * garden.dirZ[0] + dz * garden.dirZ[1]
  return x >= -1.3 - margin && x <= 1 + margin && Math.abs(z + 0.1) <= 1.2 + margin
}

/**
 * Fluffy clump grass (after "How to Make The Fluffiest Grass With Three.js", Codrops 2025):
 * instanced clumps of crossed alpha cards, chunked for frustum culling with two LODs,
 * dark-root/light-tip gradient with noise-varied tips, wind from sine + scrolling noise,
 * and a pointer that parts the grass and leaves a trail that slowly springs back.
 * Extra: every clump samples the baked lightmap at its root, so it sits in the same shadows as the ground.
 * A tap or click on grass tufts it (task 74): a ring runs out from the spot and the blades it passes perk up,
 * flare apart and spring back, all in the vertex shader from a start time, so it costs nothing on the CPU per frame.
 */
export class Grass {
  group = new Group()
  private chunks: { hi: Mesh; lo: Mesh; center: Vector3 }[] = []
  private trail: CanvasTexture
  private ctx: CanvasRenderingContext2D
  private trailBounds = new Vector2(44, 44)
  private lastPointer = new Vector3(1e4, 0, 1e4)
  /** the last few tufts: island-local centre in xyz, start (`G.uTime`) in w; a start far in the past is idle */
  private tufts = Array.from({ length: TUFTS }, () => new Vector4(0, -1e3, 0, -1e3))
  private tuftCalm = { value: 0 }
  /** 1 while a tuft is running: the shader skips the tuft loop entirely the rest of the time */
  private tuftLive = { value: 0 }
  private lastTuft = -1e3
  private nextTuft = 0
  /** each chunk's clump roots and their bounds, to tell grass from bare ground under a tap */
  private roots: { off: Float32Array; center: Vector3; r: number }[] = []

  constructor(
    grounds: Mesh[], day: Texture, night: Texture, count: number, cards: number, probe?: LightProbe,
    private readonly garden?: Collider,
  ) {
    // In dev, ?grass-sources tints clumps by their source mesh. =unmasked also shows the excluded roots.
    const debugSources = import.meta.env.DEV ? new URLSearchParams(location.search).get('grass-sources') : null
    // ----- tuft alpha texture: a fan of tapered blades
    const tuft = makeTuftTexture()
    // ----- pointer trail texture (island-local XZ, 44 m square)
    const c = document.createElement('canvas')
    c.width = c.height = 256
    this.ctx = c.getContext('2d')!
    this.ctx.fillStyle = '#000'
    this.ctx.fillRect(0, 0, 256, 256)
    this.trail = new CanvasTexture(c)

    const material = new ShaderMaterial({
      side: DoubleSide,
      alphaToCoverage: true,
      uniforms: {
        uTime: G.uTime, uWindDir: G.uWindDir, uWind: G.uWind, uGust: G.uGust, uNight: G.uNight, uGlowLevel: G.uGlowLevel,
        uPointer: G.uPointer, uPointerStrength: G.uPointerStrength, uLightDir: G.uLightDir,
        uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar, uPondLight: G.uPondLight,
        uTuft: { value: tuft }, uDay: { value: day }, uNightMap: { value: night },
        uTrail: { value: this.trail }, uTrailSize: { value: this.trailBounds },
        uTufts: { value: this.tufts }, uTuftCalm: this.tuftCalm, uTuftLive: this.tuftLive,
        uTipA: { value: new Color('#c4d58a') }, uTipB: { value: new Color('#b6cf7c') }, uTipC: { value: new Color('#d8d49a') },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aOffset; attribute vec4 aData; attribute vec2 aLmUv; attribute vec3 aAlbedo;
        uniform vec3 uPointer; uniform float uPointerStrength; uniform sampler2D uTrail; uniform vec2 uTrailSize;
        uniform vec4 uTufts[${TUFTS}]; uniform float uTuftCalm, uTuftLive;
        varying vec2 vUv; varying vec2 vLmUv; varying vec3 vAlbedo; varying vec3 vW; varying float vSeed; varying float vTipMix;
        varying float vTuft;
        ${debugSources !== null ? 'varying float vSource;' : ''}
        ${noise}
        ${wind}
        float trailAt(vec2 p){ return texture2D(uTrail, p / uTrailSize + 0.5).r; }
        // A tuft: a ring runs out from the tap; the clumps it passes flick outward (each a little off the radial
        // line, so it ruffles rather than parts), perk up taller, overshoot back once and settle within a second.
        // xy: sideways push (times bend), z: extra height (0..), w: how much it lifts the cursor's parting.
        vec4 tufted(vec3 root, float seed){
          vec4 o = vec4(0.0);
          for (int i = 0; i < ${TUFTS}; i++){
            vec4 tf = uTufts[i];
            float age = uTime - tf.w;
            if (age < 0.0 || age > 1.3) continue;
            vec2 d = root.xz - tf.xz;
            float dist = length(d);
            if (dist > 2.4 || abs(root.y - tf.y) > 1.2) continue;
            float fall = 1.0 - smoothstep(0.15, 2.4, dist);
            float front = age * 3.4;
            float ring = exp(-(dist - front) * (dist - front) * 3.2);
            float k = fall * (0.4 + 0.6 * ring);
            float env = exp(-age * 4.6);
            vec2 dir = dist > 1e-3 ? d / dist : vec2(cos(seed * 6.2831), sin(seed * 6.2831));
            float a = (seed - 0.5) * 1.5;
            dir = mat2(cos(a), -sin(a), sin(a), cos(a)) * dir;
            // calm (reduced motion): one soft lift that eases away, no flicking
            float spring = mix(sin(age * 16.0 - dist * 2.4 + seed * 0.8), 0.35, uTuftCalm) * env;
            o.xy += dir * spring * k * mix(0.62, 0.0, uTuftCalm);
            o.z += k * env * mix(0.42 + 0.14 * sin(age * 13.0 + seed * 6.0), 0.16, uTuftCalm);
            o.w = max(o.w, fall * env);
          }
          return o;
        }
        void main(){
          float yaw = aData.x, sc = aData.y, seed = aData.z;
          vec3 p = position * sc;
          float cs = cos(yaw), sn = sin(yaw);
          p.xz = mat2(cs, -sn, sn, cs) * p.xz;
          float h = uv.y;
          float bend = h * h;
          vec2 root = aOffset.xz;
          // wind
          vec2 w = windAt(root, seed * 6.2831);
          vec2 disp = w * 0.32 * bend * sc;
          // live pointer: part the grass around the cursor
          vec2 d = root - uPointer.xz;
          float dist = length(d);
          float near = 1.0 - smoothstep(0.0, 4.2, dist);
          near = near * near * (3.0 - 2.0 * near) * uPointerStrength * (1.0 - smoothstep(1.5, 3.0, abs(aOffset.y - uPointer.y)));
          vec4 tuft = uTuftLive > 0.5 ? tufted(aOffset, seed) : vec4(0.0);
          near *= 1.0 - 0.8 * tuft.w;                  // tapped blades spring up out of the cursor's parting
          disp += (dist > 1e-3 ? d / dist : vec2(0.0)) * near * 0.46 * bend * sc;
          disp += tuft.xy * bend * sc;
          // trail: stays flattened where the cursor passed, springs back as the trail fades
          float tr = trailAt(root);
          float e = 0.35;
          vec2 grad = vec2(trailAt(root + vec2(e, 0.0)) - trailAt(root - vec2(e, 0.0)), trailAt(root + vec2(0.0, e)) - trailAt(root - vec2(0.0, e)));
          disp -= grad * 0.7 * bend * sc;
          p.xz += disp;
          p.y *= 1.0 - tr * 0.18 - near * 0.12 + tuft.z;
          p.y -= dot(disp, disp) * 0.6 * h;          // keep blades roughly the same length when they lean
          vec3 world = aOffset + p;
          vec4 wp = modelMatrix * vec4(world, 1.0);
          vUv = uv; vLmUv = aLmUv; vAlbedo = aAlbedo; vW = wp.xyz; vSeed = seed;
          vTipMix = snoise(root * 0.18) * 0.5 + 0.5;
          vTuft = clamp(tuft.z * 2.2, 0.0, 1.0);        // fluffed tips catch a little more light
          ${debugSources !== null ? 'vSource = aData.w;' : ''}
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTuft, uDay, uNightMap; uniform float uNight, uGlowLevel; uniform vec3 uLightDir;
        uniform vec3 uTipA, uTipB, uTipC;
        varying vec2 vUv; varying vec2 vLmUv; varying vec3 vAlbedo; varying vec3 vW; varying float vSeed; varying float vTipMix;
        varying float vTuft;
        ${debugSources !== null ? 'varying float vSource;' : ''}
        ${fogPars}
        ${pondLightPars}
        void main(){
          float a = texture2D(uTuft, vUv).a;
          if (a < 0.3) discard;
          // Sample a softer mip so shadow edges carry from the ground onto whole clumps.
          vec3 lm = mix(sqrt(texture2D(uDay, vLmUv, 2.5).rgb), sqrt(texture2D(uNightMap, vLmUv, 2.5).rgb), uNight); lm *= lm;
          const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
          // Recover the brightness and hue of the light at the blade tips.
          float li = dot(lm, LW) / max(dot(vAlbedo, LW), 0.03);
          // compressed response: shade stays soft, full sun never bleaches the blades toward white
          float floorL = mix(0.42, 0.1, uNight);
          li = floorL + (1.0 - floorL) * smoothstep(0.0, 1.2, li);
          vec3 hueL = lm / max(dot(lm, LW), 1e-3);
          vec3 hueA = vAlbedo / max(dot(vAlbedo, LW), 1e-3);
          vec3 tint = clamp(hueL / max(hueA, vec3(0.05)), vec3(0.6), vec3(1.6));
          vec3 irr = li * mix(vec3(1.0), tint, 0.3) * mix(vec3(1.0), vec3(0.75, 0.82, 1.08), uNight);
          vec3 tip = mix(mix(uTipA, uTipB, smoothstep(0.25, 0.75, vTipMix)), uTipC, smoothstep(0.82, 0.98, vSeed) * 0.6);
          // Use the lit ground sample at the roots, including colored spill from lamps and the pond.
          vec3 col = mix(lm * 0.98, tip * irr * 0.92, smoothstep(0.04, 0.90, vUv.y));
          // sun glowing through the blade tips
          vec3 v = normalize(cameraPosition - vW);
          float back = pow(max(dot(-v, normalize(uLightDir)), 0.0), 3.0);
          col += tip * vec3(1.0, 0.88, 0.6) * back * vUv.y * 0.1 * (1.0 - uNight);
          col += tip * pondLight(vW, uGlowLevel) * 0.2;
          col *= 1.0 + 0.16 * vTuft * vUv.y;
          col = min(col, vec3(0.78));                      // stay under the bloom threshold
          col = applyFog(col, length(vW - cameraPosition));
          ${debugSources !== null ? 'col = 0.55 + 0.4 * cos(vSource * 2.4 + vec3(0.0, 2.1, 4.2));' : ''}
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }`,
    })

    const hi = makeClumpGeometry(cards, 2)
    const lo = makeClumpGeometry(3, 1)

    // ----- scatter clumps over every ground mesh, weighted by the grass density in vertex alpha
    type Sample = { p: Vector3; n: Vector3; c: Color; uv: Vector2; source?: number }
    const samples: Sample[] = []
    const sourceCounts: { mesh: string; source: number; clumps: number; bedCandidates: number }[] | null =
      debugSources !== null ? [] : null
    const areas = grounds.map((m) => approxArea(m))
    const total = areas.reduce((a, b) => a + b, 0)
    grounds.forEach((m, gi) => {
      const geo = m.geometry
      const col = geo.getAttribute('color') as BufferAttribute | undefined
      if (!col) return
      const wts = new Float32Array(col.count)
      for (let i = 0; i < col.count; i++) wts[i] = col.itemSize === 4 ? col.getW(i) : 1
      geo.setAttribute('grassW', new BufferAttribute(wts, 1))
      const sampler = new MeshSurfaceSampler(m).setWeightAttribute('grassW').build()
      const n = Math.round((count * areas[gi]) / total)
      const p = new Vector3(), nn = new Vector3(), cc = new Color(), uv = new Vector2()
      m.updateWorldMatrix(true, false)
      const start = samples.length
      let bedCandidates = 0
      const wAttr = geo.getAttribute('grassW') as BufferAttribute
      const posA = geo.getAttribute('position') as BufferAttribute
      const root = new Vector3()
      for (let tries = 0; samples.length - start < n && tries < n * 4; tries++) {
        // (three exposes these as private helpers; we need the face index to read its density)
        const fi = (sampler as any)._sampleFaceIndex() as number
        ;(sampler as any)._sampleFace(fi, p, nn, cc, uv)
        // rejection against the interpolated density keeps paths crisp
        const w = baryWeight(posA, wAttr, fi, p)
        if (Math.random() > w) continue
        // nothing grows where a prop sits on the ground (the bake is almost black there)
        if (probe && probe.exposure(uv.x, uv.y, cc.r, cc.g, cc.b) < 0.32) continue
        root.copy(p).applyMatrix4(m.matrixWorld)
        if (inGardenBeds(garden, root, 0.18)) {
          if (sourceCounts) bedCandidates++
          if (debugSources !== 'unmasked') continue
        }
        const sample = { p: root.clone(), n: nn.clone().transformDirection(m.matrixWorld), c: cc.clone(), uv: uv.clone() }
        samples.push(sourceCounts ? { ...sample, source: gi } : sample)
      }
      sourceCounts?.push({ mesh: m.name, source: gi, clumps: samples.length - start, bedCandidates })
    })
    if (sourceCounts) console.table(sourceCounts)

    // ----- bin into chunks
    const CH = 6
    const bins = new Map<string, Sample[]>()
    for (const s of samples) {
      const k = `${Math.floor(s.p.x / CH)},${Math.floor(s.p.z / CH)}`
      const arr = bins.get(k)
      if (arr) arr.push(s); else bins.set(k, [s])
    }
    for (const list of bins.values()) {
      const n = list.length
      const off = new Float32Array(n * 3), data = new Float32Array(n * 4), lm = new Float32Array(n * 2)
      const alb = new Float32Array(n * 3)
      const center = new Vector3()
      list.forEach((s, i) => {
        off.set([s.p.x, s.p.y - 0.03, s.p.z], i * 3)
        data.set([Math.random() * Math.PI * 2, MathUtils.lerp(0.9, 1.45, Math.random()), Math.random(), s.source ?? 0], i * 4)
        lm.set([s.uv.x, s.uv.y], i * 2)
        alb.set([s.c.r, s.c.g, s.c.b], i * 3)
        center.add(s.p)
      })
      center.divideScalar(n)
      let r = 0
      for (const s of list) r = Math.max(r, s.p.distanceTo(center))
      this.roots.push({ off, center, r })
      const mk = (base: BufferGeometry) => {
        const g = new InstancedBufferGeometry()
        g.index = base.index
        for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k])   // own table per chunk
        g.setAttribute('aOffset', new InstancedBufferAttribute(off, 3))
        g.setAttribute('aData', new InstancedBufferAttribute(data, 4))
        g.setAttribute('aLmUv', new InstancedBufferAttribute(lm, 2))
        g.setAttribute('aAlbedo', new InstancedBufferAttribute(alb, 3))
        g.instanceCount = n
        g.boundingSphere = new Sphere(center.clone(), r + 1.2)
        const mesh = new Mesh(g, material)
        return mesh
      }
      const chunk = { hi: mk(hi), lo: mk(lo), center }
      chunk.lo.visible = false
      this.group.add(chunk.hi, chunk.lo)
      this.chunks.push(chunk)
    }
    this.count = samples.length
  }

  count = 0

  /**
   * How much grass grows at an island-local point: the clumps rooted within `radius` (and close in height, so a
   * rock or deck above the meadow doesn't count). Clumps were scattered by the ground's grass weight and kept off
   * the bake's dark spots under props, so this is the grass you actually see there.
   */
  grassAt(point: Vector3, radius = 0.8) {
    let n = 0
    const r2 = radius * radius
    for (const { off, center, r } of this.roots) {
      if (Math.hypot(point.x - center.x, point.z - center.z) > r + radius) continue
      for (let i = 0; i < off.length; i += 3) {
        const dx = off[i] - point.x, dz = off[i + 2] - point.z
        if (dx * dx + dz * dz < r2 && Math.abs(off[i + 1] - point.y) < 0.5) n++
      }
    }
    return n
  }

  /**
   * Tuft the grass at an island-local point, if grass grows there (task 74). Returns whether it did.
   * With reduced motion the blades only lift a little and ease back, without the flick.
   */
  tap(point: Vector3, calm = false) {
    if (inGardenBeds(this.garden, point)) return false
    if (this.grassAt(point) < Math.max(2, Math.round(TUFT_MIN_CLUMPS * this.count / 15000))) return false
    // a tap right on top of a tuft that's still going restarts it rather than stacking a second one
    const live = this.tufts.find((t) => G.uTime.value - t.w < 0.35 && Math.hypot(t.x - point.x, t.z - point.z) < 0.6)
    const slot = live ?? this.tufts[this.nextTuft++ % TUFTS]
    slot.set(point.x, point.y, point.z, G.uTime.value)
    this.lastTuft = G.uTime.value
    this.tuftLive.value = 1
    this.tuftCalm.value = calm ? 1 : 0
    return true
  }

  private stamp(islandX: number, islandZ: number, strength: number) {
    const x = (islandX / this.trailBounds.x + 0.5) * 256
    const y = (islandZ / this.trailBounds.y + 0.5) * 256
    const ctx = this.ctx
    const g = ctx.createRadialGradient(x, y, 0, x, y, 18)
    g.addColorStop(0, `rgba(255,255,255,${strength})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - 19, y - 19, 38, 38)
  }

  /** pointer: island-local hit point (or null when off the island). */
  update(camera: PerspectiveCamera, islandY: number, pointer: Vector3 | null, dt: number) {
    this.tuftLive.value = G.uTime.value - this.lastTuft < 1.35 ? 1 : 0
    // LOD per chunk
    const cam = camera.position
    // Closer LOD ring in walk mode (near ground eye level) keeps frame rate high across the meadow
    const cutoff = cam.y - islandY < 14 ? 26 : 62
    for (const c of this.chunks) {
      const d = cam.distanceTo(new Vector3(c.center.x, c.center.y + islandY, c.center.z))
      const far = d > cutoff
      c.hi.visible = !far
      c.lo.visible = far
    }
    // trail: fade, then stamp the pointer
    const ctx = this.ctx
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 0.9)})`
    ctx.fillRect(0, 0, 256, 256)
    if (pointer) {
      const moved = pointer.distanceTo(this.lastPointer)
      if (moved > 0.02 && moved < 6) {
        const steps = Math.ceil(moved / 0.25)
        for (let i = 1; i <= steps; i++) {
          const p = this.lastPointer.clone().lerp(pointer, i / steps)
          this.stamp(p.x, p.z, 0.24)
        }
      }
      this.lastPointer.copy(pointer)
    }
    this.trail.needsUpdate = true
  }
}

function approxArea(m: Mesh) {
  const pos = m.geometry.getAttribute('position')
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  let area = 0
  const idx = m.geometry.index
  const tri = idx ? idx.count / 3 : pos.count / 3
  for (let t = 0; t < tri; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2)
    area += b.sub(a).cross(c.sub(a)).length() / 2
  }
  m.updateWorldMatrix(true, false)
  const s = new Vector3().setFromMatrixScale(m.matrixWorld)
  return area * s.x * s.z
}

/** Interpolate a per-vertex weight at point p inside triangle `face` (non-indexed geometry). */
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _bc = new Vector3()
function baryWeight(pos: BufferAttribute, w: BufferAttribute, face: number, p: Vector3): number {
  const i = face * 3
  _a.fromBufferAttribute(pos, i); _b.fromBufferAttribute(pos, i + 1); _c.fromBufferAttribute(pos, i + 2)
  const v0 = _b.sub(_a), v1 = _c.sub(_a), v2 = _bc.copy(p).sub(_a)
  const d00 = v0.dot(v0), d01 = v0.dot(v1), d11 = v1.dot(v1), d20 = v2.dot(v0), d21 = v2.dot(v1)
  const den = d00 * d11 - d01 * d01 || 1
  const v = (d11 * d20 - d01 * d21) / den, u = (d00 * d21 - d01 * d20) / den
  return w.getX(i) * (1 - v - u) + w.getX(i + 1) * v + w.getX(i + 2) * u
}

/** One clump: `cards` crossed planes, `rows` vertical segments, alternately tilted outward. */
function makeClumpGeometry(cards: number, rows: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const W = 0.62, H = 0.52
  for (let c = 0; c < cards; c++) {
    const a = (c / cards) * Math.PI
    const tilt = (c % 2 === 0 ? 1 : -1) * 0.38
    const ca = Math.cos(a), sa = Math.sin(a)
    const base = pos.length / 3
    for (let r = 0; r <= rows; r++) {
      const v = r / rows
      for (const u of [0, 1]) {
        const x = (u - 0.5) * W
        const y = v * H
        const out = Math.sin(tilt) * y           // lean outward perpendicular to the card
        const lx = x, lz = out
        pos.push(lx * ca - lz * sa, y * Math.cos(tilt), lx * sa + lz * ca)
        uv.push(u, v)
      }
    }
    for (let r = 0; r < rows; r++) {
      const i = base + r * 2
      idx.push(i, i + 1, i + 3, i, i + 3, i + 2)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  return g
}

function makeTuftTexture() {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, S, S)
  ctx.fillStyle = '#fff'
  const blades = 26
  for (let i = 0; i < blades; i++) {
    const bx = S * (0.18 + 0.64 * Math.random())
    const lean = (Math.random() - 0.5) * S * 0.35 + (bx - S / 2) * 0.5
    const h = S * (0.55 + 0.43 * Math.random())
    const w = S * (0.022 + 0.02 * Math.random())
    ctx.beginPath()
    ctx.moveTo(bx - w, S)
    ctx.quadraticCurveTo(bx - w * 0.6 + lean * 0.3, S - h * 0.55, bx + lean, S - h)
    ctx.quadraticCurveTo(bx + w * 0.6 + lean * 0.3, S - h * 0.55, bx + w, S)
    ctx.closePath()
    ctx.fill()
  }
  const t = new CanvasTexture(c)
  t.generateMipmaps = true
  return t
}
