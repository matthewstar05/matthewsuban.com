import { BufferAttribute, BufferGeometry, Color, NormalBlending, Points, ShaderMaterial, Vector3 } from 'three'
import { G } from '../core/globals'
import { weather } from './Scenery'

export interface PuffStyle {
  /** how many puffs are in the air at once */
  count: number
  /** seconds from a puff leaving the source to its fading out */
  life: number
  /** how far it rises over its life, and how far the wind carries it (three's x/z, metres) */
  rise: number
  drift: [number, number]
  /** its size (metres across) leaving the source and at the end of its life */
  size: [number, number]
  /** how far the puffs start from the source's centre */
  spread: number
  /** colour by day and by night, and opacity at its thickest */
  day: string
  night: string
  alpha: number
}

/**
 * Soft puffs rising from a point and fading as they spread: the chimney's smoke, the kettle's steam. Each puff loops
 * forever on its own clock; `amount` (eased by the page) fades the whole plume in and out, so steam can come and go.
 */
export class Puffs {
  points: Points
  amount: { value: number }
  private px: { value: number }

  constructor(at: Vector3, s: PuffStyle, amount = 1) {
    const g = new BufferGeometry()
    const pos = new Float32Array(s.count * 3)
    const seed = new Float32Array(s.count)
    for (let i = 0; i < s.count; i++) {
      pos.set([at.x, at.y, at.z], i * 3)
      seed[i] = (i + Math.random() * 0.6) / s.count
    }
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new BufferAttribute(seed, 1))
    this.amount = { value: amount }
    this.px = { value: innerHeight }
    const mat = new ShaderMaterial({
      uniforms: {
        uTime: G.uTime, uNight: G.uNight, uCalm: weather.uCalm, uAmount: this.amount, uPx: this.px,
        uLife: { value: s.life }, uRise: { value: s.rise }, uDrift: { value: s.drift }, uSize: { value: s.size },
        uSpread: { value: s.spread }, uDay: { value: new Color(s.day) }, uNightCol: { value: new Color(s.night) },
        uAlpha: { value: s.alpha },
      },
      transparent: true, depthWrite: false, blending: NormalBlending,
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime, uCalm, uPx, uLife, uRise, uSpread; uniform vec2 uDrift, uSize;
        varying float vAge; varying float vSeed;
        void main(){
          float t = uTime * mix(1.0, 0.5, uCalm) / uLife + aSeed;
          float age = fract(t), n = floor(t) + aSeed * 17.0;
          // each trip starts from a fresh spot at the source, then billows up and leans with the wind
          vec2 start = (vec2(fract(sin(n * 12.9) * 4375.5), fract(sin(n * 78.2) * 4375.5)) - 0.5) * 2.0 * uSpread;
          float lean = age * age;
          vec3 p = position + vec3(start.x + uDrift.x * lean, uRise * (age * 0.7 + age * age * 0.3), start.y + uDrift.y * lean);
          p.x += sin(age * 5.0 + n) * 0.06 * uRise * age;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = mix(uSize.x, uSize.y, sqrt(age)) * projectionMatrix[1][1] * uPx * 0.5 / -mv.z;
          vAge = age; vSeed = n;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight, uAmount, uAlpha; uniform vec3 uDay, uNightCol;
        varying float vAge; varying float vSeed;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main(){
          vec2 q = gl_PointCoord - 0.5;
          float r = length(q) * 2.0;
          float lumpy = noise(q * 4.0 + vSeed) * 0.5 + noise(q * 9.0 - vSeed) * 0.25;
          float a = smoothstep(1.0, 0.35, r + lumpy * 0.35) * smoothstep(0.0, 0.12, vAge) * smoothstep(1.0, 0.45, vAge);
          a *= uAlpha * uAmount;
          if (a < 0.003) discard;
          gl_FragColor = vec4(mix(uDay, uNightCol, uNight) * (0.9 + lumpy * 0.2), a);
          #include <colorspace_fragment>
        }`,
    })
    this.points = new Points(g, mat)
    this.points.frustumCulled = false
    this.points.renderOrder = 2
  }

  /** the drawing buffer's height in pixels, which a puff's size on screen follows */
  resize(heightPx: number) { this.px.value = heightPx }
}
