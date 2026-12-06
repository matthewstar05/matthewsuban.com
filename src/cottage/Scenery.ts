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
 * The weather outside (task 38), shared by the glass, the backdrop and the room's light: how much rain and snow
 * there is (each eased 0..1 by the page), and `uCalm` (reduced motion: everything falls slower).
 */
export const weather = { uRain: { value: 0 }, uSnow: { value: 0 }, uCalm: { value: 0 } }

/** Rain streaks and snowflakes in a direction `d` (as seen through the glass or against the backdrop). */
const PRECIP = /* glsl */ `
  uniform float uRain, uSnow, uCalm;
  vec3 overcast(vec3 sky, float night){
    vec3 rainy = mix(vec3(0.6, 0.64, 0.7), vec3(0.13, 0.14, 0.21), night);
    vec3 snowy = mix(vec3(0.86, 0.88, 0.92), vec3(0.3, 0.31, 0.42), night);
    sky = mix(sky, rainy, uRain * 0.78);
    return mix(sky, snowy, uSnow * 0.72);
  }
  float rain(vec3 d, float t){
    float a = 0.0, speed = mix(1.0, 0.35, uCalm);
    for (int k = 0; k < LAYERS; k++) {
      float fk = float(k);
      vec2 p = vec2(atan(d.x, d.z) * (70.0 + fk * 40.0), d.y * (5.0 + fk * 3.0));
      float col = floor(p.x), h = hash(vec2(col, fk * 7.3));
      float y = fract(p.y + t * (1.6 + h) * speed + h * 9.0);
      float line = smoothstep(0.16, 0.0, abs(fract(p.x) - 0.5));
      a += line * smoothstep(0.0, 0.04, y) * smoothstep(0.32, 0.04, y) * step(0.45, h) * (0.55 - fk * 0.15);
    }
    return a * uRain;
  }
  float snow(vec3 d, float t){
    float a = 0.0, speed = mix(1.0, 0.4, uCalm);
    for (int k = 0; k < LAYERS; k++) {
      float fk = float(k), sc = 26.0 + fk * 18.0;
      vec2 p = vec2(atan(d.x, d.z) * sc, d.y * sc * 0.6);
      p.y += t * (0.6 + fk * 0.35) * speed;
      p.x += sin(t * 0.6 * speed + p.y * 0.7 + fk * 2.0) * 0.35;
      vec2 c = floor(p), f = fract(p) - 0.5;
      float h = hash(c + fk * 13.0);
      vec2 o = vec2(hash(c + 1.7), hash(c + 3.1)) - 0.5;
      a += step(0.55, h) * smoothstep(0.16 - fk * 0.03, 0.0, length(f - o * 0.6)) * (1.0 - fk * 0.25);
    }
    return min(a, 1.0) * uSnow;
  }`

/**
 * The sky in the window glass: what you'd see through it from where you stand. By day a bright gradient with clouds
 * drifting by, at night deep blue with stars, and a faint warm reflection of the room on the glass. With weather,
 * the sky greys, rain or snow falls past, and in rain, drops sit on the glass and run down it.
 */
export function skyGlass(low = false) {
  return new ShaderMaterial({
    uniforms: { uTop: G.uSkyTop, uHorizon: G.uSkyHorizon, uNight: G.uNight, uTime: G.uTime, ...weather },
    defines: { LAYERS: low ? 1 : 3, DROPS: low ? 0 : 1 },
    vertexShader: /* glsl */ `varying vec3 vWorld; varying vec3 vNormal; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vNormal = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon; uniform float uNight, uTime; varying vec3 vWorld; varying vec3 vNormal;
      ${HASH}
      ${PRECIP}
      /** drops on the glass: little beads, and now and then one running down with a trail (0 none .. 1 a drop's edge) */
      float drops(vec2 p, float t){
        float m = 0.0, speed = mix(1.0, 0.3, uCalm);
        vec2 g = p * 38.0, c = floor(g), f = fract(g) - 0.5;
        float h = hash(c);
        m = max(m, step(0.72, h) * smoothstep(0.22 + h * 0.1, 0.12, length(f - (vec2(hash(c + 2.0), hash(c + 5.0)) - 0.5) * 0.4)));
        float x = p.x * 14.0, col = floor(x), hc = hash(vec2(col, 1.3));
        float y = fract(p.y * 1.6 + t * (0.12 + hc * 0.2) * speed + hc * 7.0);
        float dx = abs(fract(x) - 0.5 + sin(p.y * 30.0 + hc * 6.0) * 0.06);
        float head = smoothstep(0.16, 0.08, length(vec2(dx * 0.9, (y - 0.08) * 3.0)));
        float trail = smoothstep(0.05, 0.0, dx) * smoothstep(0.08, 0.5, y) * smoothstep(1.0, 0.5, y) * 0.45;
        m = max(m, step(0.62, hc) * max(head, trail));
        return m;
      }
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
        float wet = max(uRain, uSnow);
        sky += vec3(0.9, 0.92, 1.0) * s * uNight * 0.9 * (1.0 - wet);
        sky = overcast(sky, uNight);
        vec3 fall = mix(vec3(0.85, 0.9, 0.98), vec3(0.45, 0.5, 0.65), uNight);
        sky = mix(sky, fall, clamp(rain(d, uTime) * 0.55 + snow(d, uTime) * 0.9, 0.0, 1.0));
        #if DROPS
        if (uRain > 0.01) {
          vec3 n = normalize(vNormal);
          vec2 gp = abs(n.x) > abs(n.z) ? vec2(vWorld.z, vWorld.y) : vec2(vWorld.x, vWorld.y);
          float m = drops(gp, uTime) * uRain;
          // a bead: darker in the middle (it shows the sky upside down), a bright rim
          sky = mix(sky, sky * 0.72 + 0.04, m * 0.8) + vec3(0.9, 0.92, 1.0) * smoothstep(0.35, 0.6, m) * smoothstep(1.0, 0.6, m) * 0.25 * (1.0 - uNight * 0.6);
        }
        #endif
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
export function backdrop(center: Vector3, floor: number, low = false) {
  const sphere = new Mesh(new SphereGeometry(80, 32, 16), new ShaderMaterial({
    uniforms: { uTop: G.uSkyTop, uHorizon: G.uSkyHorizon, uNight: G.uNight, uTime: G.uTime, ...weather },
    defines: { LAYERS: low ? 1 : 2 },
    side: BackSide, depthWrite: false,
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon; uniform float uNight, uTime; varying vec3 vDir;
      ${HASH}
      ${PRECIP}
      void main(){
        float h = vDir.y;
        vec3 c = mix(uHorizon, uTop, smoothstep(-0.7, 0.45, h));
        c *= mix(0.82, 0.62, uNight);
        // a warm hush low down, as if the room's light spills onto the clouds
        c += vec3(0.05, 0.03, 0.015) * smoothstep(0.2, -0.4, h) * mix(0.6, 1.0, uNight);
        // weather: the clouds grey over, and rain or snow falls past the cottage
        c = mix(c, overcast(c, uNight) * mix(0.85, 0.7, uNight), max(uRain, uSnow) * 0.8);
        vec3 fall = mix(vec3(0.8, 0.84, 0.92), vec3(0.4, 0.44, 0.6), uNight);
        c = mix(c, fall, clamp(rain(vDir, uTime) * 0.35 + snow(vDir, uTime) * 0.75, 0.0, 1.0));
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
