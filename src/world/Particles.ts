import {
  AdditiveBlending, type Blending, BufferAttribute, BufferGeometry, DataTexture, FloatType, Group, type IUniform, Matrix4,
  type Mesh, NearestFilter, NormalBlending, type Object3D, Points, RedFormat, ShaderMaterial, Vector3,
} from 'three'
import { G } from '../core/globals'
import { fogPars } from '../shaders/common'

/** The petals' height map of the ground under the wishing tree: N x N samples, CELL metres apart. */
const N = 32, CELL = 0.8

/**
 * Small life, all animated in the vertex shader from per-particle seeds (no CPU work per frame):
 * pollen motes by day, fireflies at night, petals drifting from the grove tree, chimney smoke.
 */
export class Particles {
  group = new Group()
  private mats: ShaderMaterial[] = []
  private dpr = { value: 1 }
  /** the petals' clock: petal time = x + (uTime - y) * z, so it can slow down (reduced motion) without a jump */
  private clock = { value: new Vector3(0, 0, 1) }
  /** when the last burst of petals let go (seconds, uTime) */
  private burst = { value: -1e4 }
  /** the gust last frame (starts high, so a page that loads mid-gust waits for the next one) */
  private lastGust = 1

  constructor(opts: {
    lanterns: Vector3[]; smoke: Vector3[]; grove: { center: Vector3; radius: number }[]; pond?: Vector3; scale: number
    /** the ground the petals settle on, and the space the particles live in (the island's group) */
    grounds: Mesh[]; space: Object3D; reducedMotion: boolean
  }) {
    this.clock.value.z = opts.reducedMotion ? 0.25 : 1
    const R = mulberry(4242)
    const s = opts.scale

    // ---------------- pollen: a loose cloud over the whole island, drifting downwind and wrapping around
    {
      const n = Math.round(700 * s)
      const seed = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) seed.set([R() * 2 - 1, R(), R() * 2 - 1, R()], i * 4)
      this.add(n, seed, {
        blending: NormalBlending,
        vertex: /* glsl */ `
          vec3 p = vec3(aSeed.x * 20.0, 0.4 + aSeed.y * 9.0, aSeed.z * 20.0);
          float t = uTime;
          vec2 drift = uWindDir * t * (0.25 + uWind * 0.4);
          p.xz = mod(p.xz + drift + 20.0, 40.0) - 20.0;
          p += vec3(sin(t * 0.7 + aSeed.w * 40.0), sin(t * 0.9 + aSeed.w * 23.0) * 0.6, cos(t * 0.6 + aSeed.w * 31.0)) * 0.35;
          float edge = 1.0 - smoothstep(14.0, 20.0, length(p.xz));
          vAlpha = edge * (1.0 - uNight) * (0.35 + 0.35 * sin(t * 1.3 + aSeed.w * 50.0));
          vColor = vec3(1.0, 0.95, 0.82);
          size = 0.09;`,
        fragment: /* glsl */ `float a = smoothstep(0.5, 0.0, d) * vAlpha;`,
      })
    }

    // ---------------- fireflies: around lanterns, the pond and the grove, blinking
    {
      const homes = [...opts.lanterns, ...(opts.pond ? [opts.pond, opts.pond] : []), ...opts.grove.slice(0, 2).map((g) => g.center.clone().setY(g.center.y - g.radius * 1.6))]
      const n = Math.round(260 * s)
      const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) {
        const h = homes[Math.floor(R() * homes.length)] ?? new Vector3()
        const a = R() * Math.PI * 2, r = 0.6 + R() * 2.8
        pos.set([h.x + Math.cos(a) * r, h.y - 0.9 + R() * 2.2, h.z + Math.sin(a) * r], i * 3)
        seed.set([R(), R(), R(), R()], i * 4)
      }
      this.add(n, seed, {
        blending: AdditiveBlending, position: pos,
        vertex: /* glsl */ `
          vec3 p = position;
          float t = uTime * (0.35 + aSeed.x * 0.3);
          p += vec3(sin(t + aSeed.y * 30.0) + 0.4 * sin(t * 2.3 + aSeed.z * 11.0), 0.5 * sin(t * 1.4 + aSeed.w * 17.0), cos(t * 0.8 + aSeed.z * 23.0)) * 0.9;
          float blink = pow(0.5 + 0.5 * sin(uTime * (1.2 + aSeed.w * 1.4) + aSeed.x * 60.0), 5.0);
          vAlpha = smoothstep(0.5, 1.0, uGlowLevel) * blink;
          vColor = mix(vec3(1.72, 0.54, 0.12), vec3(2.18, 0.74, 0.20), aSeed.y);
          size = 0.16 + 0.08 * blink;`,
        fragment: /* glsl */ `float a = (smoothstep(0.5, 0.0, d) * 0.6 + smoothstep(0.18, 0.0, d)) * vAlpha;`,
      })
    }

    // ---------------- petals from the wishing tree (task 32): sakura petals that let go of the canopy, flutter down
    // on the breeze and settle on the grass for a few seconds before fading. A gust that picks up shakes loose a
    // burst. Each petal's whole path is fixed by when it let go (the gust is a known function of time, see
    // Experience), so it can land and stay put without any CPU work: the ground under the tree is a small height map.
    if (opts.grove.length) {
      const steady = Math.round(180 * s), bursty = Math.round(110 * s), n = steady + bursty
      const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4), kind = new Float32Array(n)
      const weight = opts.grove.map((g) => g.radius * g.radius), total = weight.reduce((a, b) => a + b, 0)
      for (let i = 0; i < n; i++) {
        let pick = R() * total, k = 0
        while (k < weight.length - 1 && (pick -= weight[k]) > 0) k++
        const g = opts.grove[k]
        // steady ones from the lower, outer part of the canopy; a burst tears them off its surface, where they're seen
        const burst = i >= steady
        const a = R() * Math.PI * 2, u = burst ? -0.9 + 1.5 * R() : -0.85 + R(), rr = Math.sqrt(1 - u * u)
        const r = g.radius * (burst ? 0.95 + 0.1 * R() : 0.7 + 0.25 * R())
        pos.set([g.center.x + Math.cos(a) * rr * r, g.center.y + u * 0.86 * r, g.center.z + Math.sin(a) * rr * r], i * 3)
        seed.set([R(), R(), R(), R()], i * 4)
        kind[i] = burst ? 1 : 0
      }
      // the height map, centred a little downwind of the tree (where the petals drift)
      const c = opts.grove.reduce((m, g) => m.add(g.center), new Vector3()).divideScalar(opts.grove.length)
      const wd = G.uWindDir.value
      const ox = c.x + wd.x * 2 - (N - 1) * CELL / 2, oz = c.z + wd.y * 2 - (N - 1) * CELL / 2
      const ground = new DataTexture(heightField(opts.grounds, opts.space, ox, oz), N, N, RedFormat, FloatType)
      ground.minFilter = ground.magFilter = NearestFilter
      ground.needsUpdate = true
      this.add(n, seed, {
        blending: NormalBlending, position: pos, attrs: { aKind: kind },
        uniforms: { uGround: { value: ground }, uGroundBox: { value: new Vector3(ox, oz, CELL) }, uClock: this.clock, uBurst: this.burst },
        pre: /* glsl */ `
          attribute float aKind;
          uniform sampler2D uGround; uniform vec3 uGroundBox; uniform vec3 uClock; uniform float uBurst;
          // the ground's height under a point (island space), bilinear; -100 off the map, or off the island
          float groundAt(vec2 xz) {
            vec2 g = (xz - uGroundBox.xy) / uGroundBox.z;
            if (any(lessThan(g, vec2(0.0))) || any(greaterThan(g, vec2(${N - 1}.0)))) return -100.0;
            ivec2 i = ivec2(floor(g)); vec2 f = fract(g); ivec2 hi = ivec2(${N - 1});
            float a = texelFetch(uGround, min(i, hi), 0).r, b = texelFetch(uGround, min(i + ivec2(1, 0), hi), 0).r;
            float c = texelFetch(uGround, min(i + ivec2(0, 1), hi), 0).r, d = texelFetch(uGround, min(i + ivec2(1, 1), hi), 0).r;
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
          // the gust envelope at time t: the same two sines as Experience's
          float gustAt(float t) { float g = sin(t * 0.13) * 0.6 + sin(t * 0.31 + 1.7) * 0.4; return clamp((g + 0.15) * 1.1, 0.0, 1.0); }
          float hash1(float x) { return fract(sin(x * 12.9898) * 43758.5453); }
          // where a petal is \`a\` seconds after letting go at p0: falling at v, carried downwind (further in a gust g,
          // flung out by \`kick\` in a burst), drifting side to side and hesitating as it flutters
          vec3 petalAt(vec3 p0, float a, float v, float g, float kick, vec4 s) {
            vec2 side = vec2(-uWindDir.y, uWindDir.x);
            float f = 0.9 + s.w * 0.7;
            vec2 d = uWindDir * (a * (0.12 + 0.45 * g) + kick * (1.0 - exp(-a / 1.2)))
                   + side * sin(a * f * 0.5 + s.z * 6.28) * (0.35 + 0.3 * s.x)
                   + uWindDir * sin(a * f * 0.37 + s.y * 6.28) * 0.25;
            return vec3(p0.x + d.x, p0.y - v * a + 0.06 * sin(a * f * 2.0 + s.x * 6.28), p0.z + d.y);
          }`,
        vertex: /* glsl */ `
          float T = uClock.x + (uTime - uClock.y) * uClock.z;   // petal time
          vec4 s = aSeed;
          float v = 0.5 + 0.3 * s.x;                            // falling speed, m/s
          vec3 p0 = position;
          float a, g, kick = 0.0, born = 1.0, P = 1e5;
          if (aKind < 0.5) {
            // steady: one round is a fall, a rest and a pause; each round lets go from a slightly different spot
            P = 38.0 + 10.0 * s.y;
            float c = (T + s.z * 97.0) / P, k = floor(c);
            a = fract(c) * P;
            g = gustAt(k * P - s.z * 97.0);
            p0.xz += (vec2(hash1(k + s.w * 31.0), hash1(k * 1.7 + s.x * 17.0)) - 0.5) * 1.6;
          } else {
            // a burst: they all let go within 2 s of the gust picking up, and are flung out with it
            float age = (uTime - uBurst) * uClock.z - s.y * 2.0;
            born = step(0.0, age);
            a = max(age, 0.0); g = 1.0; kick = 2.0 + 1.6 * s.z;
            p0.xz += (vec2(hash1(floor(uBurst) + s.w * 31.0), hash1(floor(uBurst) * 1.7 + s.x * 17.0)) - 0.5) * 1.2;
          }
          // where it lands: two steps of "how long to fall to the ground under where it would be"
          float h = groundAt(p0.xz);
          h = groundAt(petalAt(p0, max(p0.y - h, 0.0) / v, v, g, kick, s).xz);
          h = groundAt(petalAt(p0, max(p0.y - h, 0.0) / v, v, g, kick, s).xz);
          float aL = h > -50.0 ? max(p0.y - h, 0.0) / v : 1e4;   // off the island it just keeps falling
          float landed = step(aL, a);
          float fa = min(a, aL);
          vec3 p = petalAt(p0, fa, v, g, kick, s);
          p.y = landed > 0.5 ? h + 0.05 + 0.03 * s.z : max(p.y, h + 0.05);
          float rest = 3.0 + 3.0 * s.w;                          // seconds on the grass
          vAlpha = born * smoothstep(0.0, aKind > 0.5 ? 0.25 : 1.2, a)
                 * (1.0 - smoothstep(rest, rest + 1.5, a - aL))
                 * (1.0 - smoothstep(P - 2.0, P, a))
                 * smoothstep(-8.0, -3.0, p.y)                     // gone as it falls past the island's edge
                 * mix(1.0, 0.85, uNight)
                 // fewer at night: about a third keep falling, the rest fade out as dusk comes on
                 * smoothstep(uNight * 0.68 - 0.06, uNight * 0.68 + 0.06, hash1(s.x * 7.13 + s.w * 3.71));
          // sakura pinks, a little dimmer and cooler at night
          vec3 pa = vec3(0.96, 0.58, 0.72), pb = vec3(0.99, 0.71, 0.80), pc = vec3(0.92, 0.49, 0.65);
          vColor = s.z < 0.4 ? mix(pb, pa, s.z / 0.4) : mix(pa, pc, (s.z - 0.4) / 0.6);
          vColor *= mix(vec3(1.0), vec3(0.36, 0.38, 0.5), uNight);
          // tumbling: turning in its own plane and flipping edge-on, faster in a gust; once down it lies flat,
          // foreshortened by how steeply it's seen
          vSpin = s.y * 6.28 + fa * (0.8 + 1.4 * s.z) * (s.x > 0.5 ? 1.0 : -1.0) * (0.7 + 0.6 * g);
          float tumble = fa * (1.3 + 1.6 * s.w) + s.x * 6.28;
          vec3 wp = (modelMatrix * vec4(p, 1.0)).xyz;
          float lie = clamp(abs(normalize(cameraPosition - wp).y), 0.2, 1.0);
          vShape = vec2(mix(0.22 + 0.78 * abs(cos(tumble)), 1.0, landed), mix(1.0, lie, landed));
          size = (0.18 + 0.07 * s.w) * 1.15;                    // the sprite is a little larger than the petal`,
        fragment: /* glsl */ `
          vec2 q = gl_PointCoord - 0.5;
          q.y = -q.y / vShape.y;                                 // lying flat: foreshortened on screen
          q = mat2(cos(vSpin), -sin(vSpin), sin(vSpin), cos(vSpin)) * q;
          q.x /= vShape.x;                                       // tumbling: turning edge-on
          // a sakura petal: rounded, widest past its middle, tapering to the base, with a notch at the tip
          float y = q.y / 0.44;
          float w = 0.27 * sqrt(max(0.0, 1.0 - y * y)) * (0.5 + 0.5 * smoothstep(-1.0, 0.3, y));
          float sd = max(abs(q.x) - w, 0.075 - length(vec2(q.x * 1.2, q.y - 0.45)));
          float aa = max(fwidth(sd), 1e-3);
          float a = (1.0 - smoothstep(-aa, aa, sd)) * vAlpha;
          // paler toward the base, a touch darker as it turns edge-on
          c = mix(c, vec3(max(c.r, max(c.g, c.b))), (1.0 - smoothstep(-0.4, 0.1, q.y)) * 0.5) * (0.86 + 0.14 * vShape.x);`,
      })
    }

    // ---------------- chimney smoke: soft puffs that rise, lean downwind and fade
    for (const e of opts.smoke) {
      const n = 22
      const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) { pos.set([e.x, e.y, e.z], i * 3); seed.set([i / n, R(), R(), R()], i * 4) }
      this.add(n, seed, {
        blending: NormalBlending, position: pos,
        vertex: /* glsl */ `
          float life = fract(uTime * 0.07 + aSeed.x);
          vec3 p = position;
          p.y += life * 4.2;
          p.xz += uWindDir * life * life * (2.4 + uGust * 2.0) + vec2(sin(uTime * 0.6 + aSeed.y * 9.0), cos(uTime * 0.5 + aSeed.z * 9.0)) * 0.25 * life;
          vAlpha = smoothstep(0.0, 0.08, life) * (1.0 - life) * 0.55;
          vColor = mix(vec3(0.97, 0.95, 0.93), vec3(0.55, 0.6, 0.78), uNight);
          size = 0.35 + life * 1.3;`,
        fragment: /* glsl */ `float a = smoothstep(0.5, 0.15, d) * vAlpha;`,
      })
    }
  }

  private add(n: number, seed: Float32Array, o: {
    vertex: string; fragment: string; blending: Blending; position?: Float32Array
    /** extra per-particle floats, uniforms and vertex-shader declarations (before main) */
    attrs?: Record<string, Float32Array>; uniforms?: Record<string, IUniform>; pre?: string
  }) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(o.position ?? new Float32Array(n * 3), 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 4))
    for (const [name, a] of Object.entries(o.attrs ?? {})) g.setAttribute(name, new BufferAttribute(a, 1))
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: o.blending,
      uniforms: {
        uTime: G.uTime, uNight: G.uNight, uGlowLevel: G.uGlowLevel, uWindDir: G.uWindDir, uWind: G.uWind, uGust: G.uGust, uDpr: this.dpr,
        uViewH: { value: innerHeight }, uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
        ...o.uniforms,
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uNight, uGlowLevel, uWind, uGust, uDpr, uViewH; uniform vec2 uWindDir;
        varying float vAlpha; varying vec3 vColor; varying float vSpin; varying float vDist; varying vec2 vShape;
        ${o.pre ?? ''}
        void main(){
          float size = 0.1; vSpin = 0.0; vShape = vec2(1.0);
          ${o.vertex}
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vDist = -mv.z;
          gl_PointSize = size * uDpr * uViewH * projectionMatrix[1][1] * 0.5 / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
          if (vAlpha < 0.004) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);   // invisible: clipped, never rasterised
        }`,
      fragmentShader: /* glsl */ `
        varying float vAlpha; varying vec3 vColor; varying float vSpin; varying float vDist; varying vec2 vShape;
        ${fogPars}
        void main(){
          float d = length(gl_PointCoord - 0.5);
          vec3 c = vColor;
          ${o.fragment}
          if (a < 0.004) discard;
          vec3 col = applyFog(c, vDist);
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }`,
    })
    this.mats.push(mat)
    const pts = new Points(g, mat)
    pts.frustumCulled = false
    pts.renderOrder = 6
    this.group.add(pts)
  }

  update(dpr: number, t: number, reducedMotion: boolean) {
    this.dpr.value = dpr
    for (const m of this.mats) m.uniforms.uViewH.value = innerHeight
    // the petals slow to a quarter with reduced motion: restart their clock from where it is, so nothing jumps
    const c = this.clock.value, rate = reducedMotion ? 0.25 : 1
    if (rate !== c.z) c.set(c.x + (t - c.y) * c.z, t, rate)
    // a burst of petals as a gust picks up past 0.55 (at most one every 40 s, so the last has settled; none with
    // reduced motion)
    const g = G.uGust.value
    if (!reducedMotion && this.lastGust <= 0.55 && g > 0.55 && t - this.burst.value > 40) this.burst.value = t
    this.lastGust = g
  }
}

/**
 * Heights of the ground's upward-facing triangles at an N x N grid of points (in `space`, from ox, oz, CELL apart):
 * the top surface where triangles overlap, -100 where there's no ground (off the island).
 */
function heightField(grounds: Mesh[], space: Object3D, ox: number, oz: number) {
  const H = new Float32Array(N * N).fill(-100)
  space.updateMatrixWorld(true)
  const inv = new Matrix4().copy(space.matrixWorld).invert(), m = new Matrix4()
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  for (const mesh of grounds) {
    m.multiplyMatrices(inv, mesh.matrixWorld)
    const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index
    const tris = (idx ? idx.count : pos.count) / 3
    for (let t = 0; t < tris; t++) {
      a.fromBufferAttribute(pos, idx ? idx.getX(t * 3) : t * 3).applyMatrix4(m)
      b.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 1) : t * 3 + 1).applyMatrix4(m)
      c.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 2) : t * 3 + 2).applyMatrix4(m)
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      if (Math.abs(ny) < 0.3 * Math.hypot(nx, ny, nz)) continue          // cliffs, not the meadow
      const det = ux * vz - uz * vx
      if (Math.abs(det) < 1e-9) continue
      const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - ox) / CELL)), i1 = Math.min(N - 1, Math.floor((Math.max(a.x, b.x, c.x) - ox) / CELL))
      const j0 = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) - oz) / CELL)), j1 = Math.min(N - 1, Math.floor((Math.max(a.z, b.z, c.z) - oz) / CELL))
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const px = ox + i * CELL - a.x, pz = oz + j * CELL - a.z
          const s = (px * vz - pz * vx) / det, w = (ux * pz - uz * px) / det
          if (s < -1e-4 || w < -1e-4 || s + w > 1 + 1e-4) continue
          const y = a.y + s * uy + w * vy
          if (y > H[j * N + i]) H[j * N + i] = y
        }
      }
    }
  }
  return H
}

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
