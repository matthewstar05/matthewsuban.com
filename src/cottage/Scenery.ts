import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CircleGeometry, Mesh, Points, ShaderMaterial, SphereGeometry,
  Vector3,
} from 'three'
import { G } from '../core/globals'

const HASH = /* glsl */ `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`

/**
 * The sky in the window glass: what you'd see through it from where you stand. By day a bright gradient with clouds
 * drifting by, at night deep blue with stars, and a faint warm reflection of the room on the glass.
 */
export function skyGlass() {
  return new ShaderMaterial({
    uniforms: { uTop: G.uSkyTop, uHorizon: G.uSkyHorizon, uNight: G.uNight, uTime: G.uTime },
    vertexShader: /* glsl */ `varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon; uniform float uNight, uTime; varying vec3 vWorld;
      ${HASH}
      void main(){
        vec3 d = normalize(vWorld - cameraPosition);
        float up = clamp(d.y * 1.4 + 0.62, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uTop, up);
        // clouds by day: soft fbm bands sliding sideways
        vec2 q = d.xz / max(0.25, d.y + 0.6) * 2.2 + vec2(uTime * 0.02, 0.0);
        float c = noise(q) * 0.6 + noise(q * 2.1 + 3.0) * 0.4;
        sky = mix(sky, vec3(1.0, 0.97, 0.93), smoothstep(0.55, 0.85, c) * 0.75 * (1.0 - uNight));
        // stars at night
        vec2 sp = d.xy / max(0.2, abs(d.z) + 0.3) * 90.0;
        float s = step(0.992, hash(floor(sp))) * (0.6 + 0.4 * sin(uTime * 2.0 + hash(floor(sp) + 1.0) * 30.0));
        sky += vec3(0.9, 0.92, 1.0) * s * uNight * 0.9;
        // daylight glows a little (it's brighter out there); at night the glass catches the room's warmth
        sky *= mix(1.0, 0.85, uNight);
        sky += vec3(0.05, 0.028, 0.012) * uNight;
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}

/**
 * Behind the room: a soft gradient of the sky's colours, dimmed so the lit room stands out, and a shadow on the
 * clouds below where the cottage floats.
 */
export function backdrop(center: Vector3, floor: number) {
  const sphere = new Mesh(new SphereGeometry(80, 32, 16), new ShaderMaterial({
    uniforms: { uTop: G.uSkyTop, uHorizon: G.uSkyHorizon, uNight: G.uNight },
    side: BackSide, depthWrite: false,
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon; uniform float uNight; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 c = mix(uHorizon, uTop, smoothstep(-0.7, 0.45, h));
        c *= mix(0.82, 0.62, uNight);
        // a warm hush low down, as if the room's light spills onto the clouds
        c += vec3(0.05, 0.03, 0.015) * smoothstep(0.2, -0.4, h) * mix(0.6, 1.0, uNight);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }))
  sphere.position.copy(center)
  sphere.renderOrder = -1
  const shadow = new Mesh(new CircleGeometry(4.2, 48), new ShaderMaterial({
    uniforms: { uNight: G.uNight },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; varying vec2 vUv;
      void main(){
        float r = length(vUv - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, r) * mix(0.28, 0.4, uNight);
        gl_FragColor = vec4(0.02, 0.015, 0.05, a);
      }`,
  }))
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(1, 1.2, 1)
  shadow.position.set(center.x, floor - 0.35, center.z)
  return { sphere, shadow }
}

/** dust hanging in the air, drifting slowly, catching the light */
export function dust(min: Vector3, max: Vector3, n: number) {
  const g = new BufferGeometry()
  const p = new Float32Array(n * 3), seed = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    p[i * 3] = min.x + Math.random() * (max.x - min.x)
    p[i * 3 + 1] = min.y + Math.random() * (max.y - min.y)
    p[i * 3 + 2] = min.z + Math.random() * (max.z - min.z)
    seed[i] = Math.random()
  }
  g.setAttribute('position', new BufferAttribute(p, 3))
  g.setAttribute('aSeed', new BufferAttribute(seed, 1))
  const pts = new Points(g, new ShaderMaterial({
    uniforms: { uTime: G.uTime, uNight: G.uNight, uScale: { value: innerHeight * 0.5 }, uLo: { value: min }, uHi: { value: max } },
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime, uScale; uniform vec3 uLo, uHi; varying float vA;
      void main(){
        vec3 q = position + vec3(sin(uTime * 0.11 + aSeed * 40.0), uTime * (0.01 + aSeed * 0.012), cos(uTime * 0.09 + aSeed * 23.0)) * 0.25;
        q = uLo + mod(q - uLo, uHi - uLo);
        vA = 0.5 + 0.5 * sin(uTime * (0.6 + aSeed) + aSeed * 50.0);
        vec4 mv = modelViewMatrix * vec4(q, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.006 + aSeed * 0.006) * uScale / -mv.z;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA * mix(0.35, 0.22, uNight);
        gl_FragColor = vec4(vec3(1.0, 0.88, 0.7) * a, a);
        #include <colorspace_fragment>
      }`,
  }))
  pts.frustumCulled = false
  return pts
}
