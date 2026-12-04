import {
  AdditiveBlending, type Blending, BufferAttribute, BufferGeometry, Group, NormalBlending, Points, ShaderMaterial, Vector3,
} from 'three'
import { G } from '../core/globals'
import { fogPars } from '../shaders/common'

/**
 * Small life, all animated in the vertex shader from per-particle seeds (no CPU work per frame):
 * pollen motes by day, fireflies at night, petals drifting from the grove tree, chimney smoke.
 */
export class Particles {
  group = new Group()
  private mats: ShaderMaterial[] = []
  private dpr = { value: 1 }

  constructor(opts: {
    lanterns: Vector3[]; smoke: Vector3[]; grove: { center: Vector3; radius: number }[]; pond?: Vector3; scale: number
  }) {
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
          vAlpha = uNight * blink;
          vColor = mix(vec3(1.72, 0.54, 0.12), vec3(2.18, 0.74, 0.20), aSeed.y);
          size = 0.16 + 0.08 * blink;`,
        fragment: /* glsl */ `float a = (smoothstep(0.5, 0.0, d) * 0.6 + smoothstep(0.18, 0.0, d)) * vAlpha;`,
      })
    }

    // ---------------- petals from the grove canopy: fall, swirl, ride the wind
    if (opts.grove.length) {
      const n = Math.round(140 * s)
      const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) {
        const g = opts.grove[Math.floor(R() * opts.grove.length)]
        const a = R() * Math.PI * 2, r = Math.sqrt(R()) * g.radius
        pos.set([g.center.x + Math.cos(a) * r, g.center.y - g.radius * 0.2, g.center.z + Math.sin(a) * r], i * 3)
        seed.set([R(), R(), R(), R()], i * 4)
      }
      this.add(n, seed, {
        blending: NormalBlending, position: pos,
        vertex: /* glsl */ `
          float H = position.y + 0.3;                           // fall height down to the ground
          float life = fract(uTime * (0.035 + aSeed.x * 0.03) + aSeed.y);
          vec3 p = position;
          p.y -= life * H;
          float sw = uTime * (1.1 + aSeed.z) + aSeed.w * 20.0;
          p.xz += vec2(sin(sw), cos(sw * 0.8)) * 0.45 * life + uWindDir * life * life * (2.0 + uGust * 4.0);
          vAlpha = smoothstep(0.0, 0.05, life) * (1.0 - smoothstep(0.85, 1.0, life)) * mix(1.0, 0.45, uNight);
          vColor = mix(vec3(0.98, 0.76, 0.82), vec3(1.0, 0.92, 0.94), aSeed.z);
          vSpin = sw * 1.7;
          size = 0.13;`,
        fragment: /* glsl */ `
          vec2 q = gl_PointCoord - 0.5;
          q = mat2(cos(vSpin), -sin(vSpin), sin(vSpin), cos(vSpin)) * q;
          q.x *= 1.0 + 0.8 * abs(sin(vSpin * 0.6));             // tumbling: the ellipse squashes as it turns
          float a = smoothstep(0.26, 0.2, length(q * vec2(1.0, 1.7))) * vAlpha;`,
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

  private add(n: number, seed: Float32Array, o: { vertex: string; fragment: string; blending: Blending; position?: Float32Array }) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(o.position ?? new Float32Array(n * 3), 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 4))
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: o.blending,
      uniforms: {
        uTime: G.uTime, uNight: G.uNight, uWindDir: G.uWindDir, uWind: G.uWind, uGust: G.uGust, uDpr: this.dpr,
        uViewH: { value: innerHeight }, uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar,
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uNight, uWind, uGust, uDpr, uViewH; uniform vec2 uWindDir;
        varying float vAlpha; varying vec3 vColor; varying float vSpin; varying float vDist;
        void main(){
          float size = 0.1; vSpin = 0.0;
          ${o.vertex}
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vDist = -mv.z;
          gl_PointSize = size * uDpr * uViewH * projectionMatrix[1][1] * 0.5 / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vAlpha; varying vec3 vColor; varying float vSpin; varying float vDist;
        ${fogPars}
        void main(){
          float d = length(gl_PointCoord - 0.5);
          ${o.fragment}
          if (a < 0.004) discard;
          vec3 col = applyFog(vColor, vDist);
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

  update(dpr: number) {
    this.dpr.value = dpr
    for (const m of this.mats) m.uniforms.uViewH.value = innerHeight
  }
}

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
