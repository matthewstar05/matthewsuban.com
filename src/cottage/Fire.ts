import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Group, Mesh, PlaneGeometry, Points, ShaderMaterial, type Camera,
  Vector3,
} from 'three'
import { G } from '../core/globals'
import { fireLevel } from './Room'

const NOISE = /* glsl */ `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }`

/**
 * The fire in the hearth: three flame sheets that turn to face you, embers drifting up off the logs, a shower of
 * sparks when you poke it, and the glowing bed of coals. It sets `fireLevel`, which flickers the fire's baked light
 * across the room. `calm` (reduced motion) keeps the flicker gentle and the embers few.
 */
export class Fire {
  group = new Group()
  private flames: Mesh[] = []
  private sparks: Points
  private poke = 0
  private jitter = 0
  private jitterTarget = 0
  private nextJitter = 0
  private sheet: ShaderMaterial

  constructor(at: Vector3, out: Vector3, private calm: boolean, embersMesh: Mesh | null) {
    this.group.position.copy(at)
    const level = { value: 1 }
    this.sheet = new ShaderMaterial({
      uniforms: { uTime: G.uTime, uLevel: level, uSeed: { value: 0 } },
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uLevel, uSeed; varying vec2 vUv;
        ${NOISE}
        void main(){
          vec2 uv = vUv;
          float t = uTime * 1.7 + uSeed * 10.0;
          float n = fbm(vec2(uv.x * 3.0 + uSeed * 3.0, uv.y * 2.3 - t * 1.6));
          float x = (uv.x - 0.5) * 2.0 + (n - 0.5) * 0.95 * uv.y;
          float width = mix(0.8, 0.04, pow(uv.y, 0.75));
          float body = 1.0 - smoothstep(width * 0.45, width, abs(x));
          float top = 1.0 - smoothstep(0.3, 1.0, uv.y + (n - 0.5) * 0.55);
          float f = body * top * smoothstep(0.0, 0.1, uv.y);
          vec3 c = mix(vec3(1.0, 0.22, 0.04), vec3(1.0, 0.58, 0.16), smoothstep(0.08, 0.45, f));
          c = mix(c, vec3(1.0, 0.92, 0.66), smoothstep(0.55, 0.95, f));
          float a = smoothstep(0.03, 0.42, f) * uLevel;
          gl_FragColor = vec4(c * (0.75 + f * 1.0) * a, a);
          #include <colorspace_fragment>
        }`,
    })
    const geo = new PlaneGeometry(0.42, 0.6)
    geo.translate(0, 0.26, 0)
    for (const [k, dx, s] of [[0, 0, 1], [1, -0.09, 0.78], [2, 0.1, 0.72]] as const) {
      const m = new Mesh(geo, this.sheet.clone())
      m.material.uniforms.uTime = G.uTime
      m.material.uniforms.uLevel = level
      m.material.uniforms.uSeed = { value: k * 0.37 + 0.11 }
      m.position.set(dx, 0, -k * 0.02)
      m.scale.setScalar(s)
      m.renderOrder = 2
      this.flames.push(m)
      this.group.add(m)
    }
    this.group.add(this.risingEmbers(calm ? 14 : 36))
    this.sparks = this.sparkBurst(out)
    this.group.add(this.sparks)
    if (embersMesh) embersMesh.material = coalMaterial()
  }

  /** a shower of sparks, and the fire flares */
  stir() {
    this.poke = 1
    ;(this.sparks.material as ShaderMaterial).uniforms.uStart.value = G.uTime.value
  }

  update(dt: number, camera: Camera) {
    // the flame sheets turn to face the camera (about the vertical only)
    const p = this.group.getWorldPosition(new Vector3())
    const yaw = Math.atan2(camera.position.x - p.x, camera.position.z - p.z)
    for (const m of this.flames) m.rotation.y = yaw
    // flicker: a few slow waves, plus a jitter that picks a new target every ~80 ms and eases to it
    const t = G.uTime.value
    if (t > this.nextJitter) { this.jitterTarget = (Math.random() * 2 - 1) * 0.07; this.nextJitter = t + 0.05 + Math.random() * 0.08 }
    this.jitter += (this.jitterTarget - this.jitter) * Math.min(1, dt * 16)
    const waves = 0.06 * Math.sin(t * 7.1) + 0.04 * Math.sin(t * 12.7 + 1.3) + 0.04 * Math.sin(t * 3.3 + 0.4)
    this.poke = Math.max(0, this.poke - dt * 0.7)
    const amp = this.calm ? 0.45 : 1
    fireLevel.value = (0.9 + (waves + this.jitter) * amp) * (1 + this.poke * 0.75)
    ;(this.flames[0].material as ShaderMaterial).uniforms.uLevel.value = 0.85 + (waves + this.jitter) * amp * 1.5 + this.poke * 0.6
  }

  /** embers lifting off the logs: each loops on its own clock, wandering as it rises and fading out */
  private risingEmbers(n: number) {
    const g = new BufferGeometry()
    const seed = new Float32Array(n), off = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      seed[i] = Math.random()
      off[i * 3] = (Math.random() - 0.5) * 0.36
      off[i * 3 + 1] = 0.05 + Math.random() * 0.06
      off[i * 3 + 2] = (Math.random() - 0.5) * 0.22
    }
    g.setAttribute('position', new BufferAttribute(off, 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 1))
    const pts = new Points(g, new ShaderMaterial({
      uniforms: { uTime: G.uTime, uScale: { value: innerHeight * 0.5 } },
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime, uScale; varying float vLife;
        void main(){
          float life = fract(uTime * (0.32 + aSeed * 0.25) + aSeed * 7.0);
          vLife = life;
          vec3 p = position;
          p.y += life * (0.55 + aSeed * 0.35);
          p.x += sin(life * 6.0 + aSeed * 20.0) * 0.05;
          p.z += cos(life * 5.0 + aSeed * 13.0) * 0.04;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (1.0 - life) * (0.012 + aSeed * 0.01) * uScale / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        varying float vLife;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d) * (1.0 - vLife);
          vec3 c = mix(vec3(1.0, 0.75, 0.3), vec3(1.0, 0.3, 0.06), vLife);
          gl_FragColor = vec4(c * 2.2 * a, a);
          #include <colorspace_fragment>
        }`,
    }))
    pts.frustumCulled = false
    pts.renderOrder = 3
    return pts
  }

  /** sparks thrown up and out of the hearth (toward `out`) when it's poked, falling back as they fade */
  private sparkBurst(out: Vector3) {
    const n = this.calm ? 18 : 48
    const g = new BufferGeometry()
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), seed = new Float32Array(n)
    const o = out.clone().setY(0).normalize()
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.3
      pos[i * 3 + 1] = 0.12
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.2
      const sp = 0.4 + Math.random() * 1.1
      const side = (Math.random() - 0.5) * 0.9
      vel[i * 3] = (o.x * 0.55 + -o.z * side) * sp
      vel[i * 3 + 1] = (1.1 + Math.random() * 1.2) * sp
      vel[i * 3 + 2] = (o.z * 0.55 + o.x * side) * sp
      seed[i] = Math.random()
    }
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aVel', new BufferAttribute(vel, 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 1))
    const pts = new Points(g, new ShaderMaterial({
      uniforms: { uTime: G.uTime, uStart: { value: -100 }, uScale: { value: innerHeight * 0.5 } },
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aVel; attribute float aSeed; uniform float uTime, uStart, uScale; varying float vFade;
        void main(){
          float t = uTime - uStart;
          float span = 0.7 + aSeed * 0.8;
          vFade = clamp(1.0 - t / span, 0.0, 1.0);
          vec3 p = position + aVel * t + vec3(0.0, -2.2, 0.0) * t * t;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = vFade * (0.01 + aSeed * 0.012) * uScale / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        varying float vFade;
        void main(){
          if (vFade <= 0.0) discard;
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, d) * vFade;
          gl_FragColor = vec4(vec3(1.0, 0.7, 0.32) * 3.0 * a, a);
          #include <colorspace_fragment>
        }`,
    }))
    pts.frustumCulled = false
    pts.renderOrder = 3
    return pts
  }

  resize() {
    for (const o of this.group.children) {
      const u = ((o as Points).material as ShaderMaterial).uniforms?.uScale
      if (u) u.value = innerHeight * 0.5
    }
  }
}

/** the coals under the logs: hot spots that breathe with the fire */
function coalMaterial() {
  return new ShaderMaterial({
    uniforms: { uTime: G.uTime, uLevel: fireLevel },
    vertexShader: /* glsl */ `varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLevel; varying vec3 vWorld;
      void main(){
        float n = 0.5 + 0.5 * sin(vWorld.x * 41.0 + uTime * 2.3) * sin(vWorld.z * 37.0 - uTime * 1.7 + vWorld.y * 20.0);
        vec3 c = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.5, 0.1), n);
        gl_FragColor = vec4(c * (0.9 + 1.1 * n) * uLevel, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}
