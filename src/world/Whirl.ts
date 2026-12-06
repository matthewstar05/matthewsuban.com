import {
  BufferAttribute, BufferGeometry, DoubleSide, Mesh, NormalBlending, type Object3D, Points, ShaderMaterial,
} from 'three'
import { G } from '../core/globals'
import { fogPars, noise } from '../shaders/common'
import type { Island } from './Island'

const QUARTER = Math.PI / 2

/**
 * The windmill's whirl (task 31): while a click has the sails whipping round, a soft grey mist trails behind
 * them in the plane they sweep, and a few puffs fly off their tips at full tilt. Invisible (and not drawn) at
 * their normal pace.
 *
 * The mist is a few thin rings just in front of and behind the sails, so it never cuts through them, drawn in
 * polar coordinates about the hub: shaped as a curved-hypotenuse wedge behind each sail's corners (widest at the
 * blade, sweeping outward toward the circumference as it trails off) so the center stays clear and the outer
 * rim reads strongest. Its noise turns with the sails, a little slower than them, so it billows rather than
 * spinning rigidly.
 */
export class Whirl {
  private ring: Mesh | null = null
  private puffs: Points | null = null
  /** the sails' angle when they haven't turned (a tip's direction in the rotor plane, mod a quarter turn) */
  private tip0 = 0
  private u = {
    uAngle: { value: 0 }, uSwirl: { value: 0 }, uOmega: { value: 0 }, uSpeed: { value: 0 }, uPuff: { value: 0 },
    uDpr: { value: 1 }, uViewH: { value: innerHeight },
  }

  constructor(private island: Island, simple: boolean) {
    const rotor = island.rotor
    if (!rotor?.parent) return
    // the sails' tip: the vertex furthest from their axis, in their own (unturned) frame
    let far = 0
    rotor.traverse((o) => {
      const p = (o as Mesh).geometry?.attributes.position
      if (!p) return
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), z = p.getZ(i), r = y * y + z * z
        if (r > far) { far = r; this.tip0 = Math.atan2(z, y) }
      }
    })
    // the model's positions are quantized (-1..1) with the scale on the node: work in metres instead
    const R = Math.sqrt(far) * rotor.scale.x
    const shared = {
      uTime: G.uTime, uNight: G.uNight, uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar, ...this.u,
    }

    // ---------------- the mist: thin rings (x along the axis, + away from the tower; the sails span about
    // -0.17..0.17 m about the node, the roof's eave is 0.54 m behind it), one ring on low
    const layers = simple ? [0.3] : [-0.28, 0.25, 0.5]
    const ringMat = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: NormalBlending,
      defines: simple ? { SIMPLE: '' } : {},
      uniforms: { ...shared, uR: { value: R }, uOpacity: { value: simple ? 0.85 : 0.6 } },
      vertexShader: /* glsl */ `
        attribute float aLayer;
        varying vec2 vP; varying float vLayer; varying float vDist;
        void main(){
          vP = position.yz; vLayer = aLayer;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uNight, uAngle, uSwirl, uSpeed, uR, uOpacity;
        varying vec2 vP; varying float vLayer; varying float vDist;
        ${noise}
        ${fogPars}
        void main(){
          float r = length(vP) / uR;                          // 1 at the sail tips
          float th = atan(vP.y, vP.x);
          // 0 just behind a sail corner, rising to 1 just ahead of the next (the sails turn toward +theta)
          float behind = mod(uAngle - th, ${QUARTER.toFixed(7)}) / ${QUARTER.toFixed(7)};
          // curved-hypotenuse wedge per blade: wide behind the sail (~0.48..1.05), sweeping outward toward the rim
          float arcLen = mix(0.22, 0.78, pow(uSpeed, 0.8));
          float t = clamp(behind / arcLen, 0.0, 1.0);
          float inArc = step(behind, arcLen);
          float innerR = mix(0.48, 0.96, pow(t, 0.5));
          float radial = smoothstep(innerR - 0.045, innerR + 0.08, r) * (1.0 - smoothstep(0.98, 1.09, r));
          // weight prominence toward the outer corners & circumference, with a crisp leading/trailing taper
          float rimWeight = pow(smoothstep(0.46, 0.98, r), 1.35) * 0.85 + 0.72 * exp(-pow((r - 0.96) / 0.085, 2.0));
          float angular = inArc * smoothstep(0.0, 0.03, behind) * pow(1.0 - t, 1.05);
          float shape = min(1.0, radial * rimWeight) * angular;
          // billowing: noise that turns with the sails, a little slower than them (uSwirl)
          float a = -uSwirl + vLayer * 1.7;
          vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * vP / uR;
          float n = 0.5 + 0.5 * snoise(q * 2.2 + vec2(uTime * 0.22, vLayer * 7.0));
          #ifndef SIMPLE
          // streaks drawn out round the circle: fast across the radius, slow along it (sampled on a small circle
          // in noise space as the angle goes round, so there's no seam)
          vec2 d = normalize(q + 1e-5);
          float streak = 0.5 + 0.5 * snoise(vec2(r * 9.0 - uTime * 0.3, vLayer * 5.0) + d * 1.3);
          n = n * 0.5 + 0.5 * streak;
          #endif
          // eased so it lingers a little as the sails slow
          float alpha = shape * (0.38 + 0.62 * smoothstep(0.15, 0.75, n)) * pow(uSpeed, 0.7) * uOpacity;
          alpha *= mix(1.0, 0.42, uNight);                    // against the dark sky a little goes a long way
          if (alpha < 0.003) discard;
          // a grey that reads against the bright day sky, lighter where it billows; a blue-grey haze at night
          vec3 col = mix(vec3(0.6, 0.62, 0.66) + 0.2 * n, vec3(0.3, 0.34, 0.52) + 0.1 * n, uNight);
          col = mix(col, uFogColor, 0.18);
          gl_FragColor = vec4(applyFog(col, vDist), alpha);
          #include <colorspace_fragment>
        }`,
    })
    this.ring = new Mesh(annulus(layers, R * 0.28, R * 1.18), ringMat)

    // ---------------- puffs flung off the tips at full tilt, in the chimney smoke's style
    const n = simple ? 8 : 20
    const seed = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) seed.set([i % 4, Math.floor(i / 4) / (n / 4) + (i % 4) * 0.13, hash(i * 3.1), hash(i * 7.7)], i * 4)
    const pg = new BufferGeometry()
    pg.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
    pg.setAttribute('aSeed', new BufferAttribute(seed, 4))
    this.puffs = new Points(pg, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: NormalBlending,
      uniforms: { ...shared, uR: { value: R } },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uNight, uAngle, uOmega, uPuff, uR, uDpr, uViewH;
        varying float vAlpha; varying vec3 vColor; varying float vDist;
        void main(){
          float life = fract(uTime * 1.25 + aSeed.y);
          float age = life * 0.8;                            // seconds
          // shed at a tip with its speed, the puff slows (0.2 s) and falls behind the sail
          float lag = uOmega * (age - 0.2 * (1.0 - exp(-age / 0.2)));
          float th = uAngle + aSeed.x * ${QUARTER.toFixed(7)} - lag;
          float r = uR * (0.97 + age * 0.3 + aSeed.z * 0.06);
          vec3 p = vec3(0.3 + age * (aSeed.w - 0.35) * 0.8, cos(th) * r, sin(th) * r);   // metres
          vAlpha = uPuff * smoothstep(0.0, 0.1, life) * (1.0 - life) * mix(0.5, 0.22, uNight);
          vColor = mix(vec3(0.74, 0.76, 0.8), vec3(0.36, 0.4, 0.58), uNight);
          float size = 0.4 + life * 1.1;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vDist = -mv.z;
          gl_PointSize = size * uDpr * uViewH * projectionMatrix[1][1] * 0.5 / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vAlpha; varying vec3 vColor; varying float vDist;
        ${fogPars}
        void main(){
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.15, d) * vAlpha;
          if (a < 0.004) discard;
          gl_FragColor = vec4(applyFog(vColor, vDist), a);
          #include <colorspace_fragment>
        }`,
    }))

    for (const o of [this.ring, this.puffs] as Object3D[]) {
      // in the sails' plane before they've turned: a sibling of the sails, so it doesn't spin with them
      o.position.copy(rotor.position)
      o.quaternion.copy(island.rotorBase)
      o.frustumCulled = false
      o.renderOrder = 6
      o.visible = false
      o.raycast = () => {}                                   // not something to click, or for the camera to avoid
      rotor.parent.add(o)
    }
  }

  update(dpr: number, dt: number) {
    if (!this.ring || !this.puffs) return
    const w = this.island.whirl
    const u = this.u
    // faint from about 2x the sails' normal speed, full from about 6x; puffs from about 5.5x
    u.uSpeed.value = Math.min(1, Math.max(0, (w - 0.8) / 4.5))
    u.uPuff.value = Math.min(1, Math.max(0, (w - 4.5) / 2.5))
    u.uAngle.value = this.tip0 + this.island.rotorAngle
    u.uOmega.value = this.island.rotorSpeed
    u.uDpr.value = dpr
    u.uViewH.value = innerHeight
    this.ring.visible = u.uSpeed.value > 0.001
    this.puffs.visible = u.uPuff.value > 0.001
    // the noise's own turn, unwrapped (noise isn't periodic), back to 0 whenever the mist is gone
    u.uSwirl.value = this.ring.visible ? u.uSwirl.value + dt * this.island.rotorSpeed * 0.8 : 0
  }
}

/** Flat rings in the local YZ plane (one per entry of `xs`, at that x), with the ring's index as `aLayer`. */
function annulus(xs: number[], inner: number, outer: number, seg = 72, rings = 6) {
  const pos: number[] = [], layer: number[] = [], idx: number[] = []
  xs.forEach((x, li) => {
    const base = pos.length / 3
    for (let i = 0; i <= rings; i++) {
      const r = inner + ((outer - inner) * i) / rings
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2
        pos.push(x, Math.cos(a) * r, Math.sin(a) * r)
        layer.push(li)
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < seg; j++) {
        const a = base + i * seg + j, b = base + i * seg + ((j + 1) % seg)
        idx.push(a, a + seg, b, b, a + seg, b + seg)
      }
    }
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('aLayer', new BufferAttribute(new Float32Array(layer), 1))
  g.setIndex(idx)
  return g
}

function hash(x: number) { const s = Math.sin(x * 12.9898) * 43758.5453; return s - Math.floor(s) }
