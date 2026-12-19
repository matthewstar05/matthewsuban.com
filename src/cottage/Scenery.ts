import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Mesh, PlaneGeometry, Points, ShaderMaterial, SphereGeometry,
  Vector3, Vector4,
} from 'three'
import { G } from '../core/globals'

const HASH = /* glsl */ `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`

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
    // snow clouds by night are indigo too (snow is the default weather), a touch softer than the clear night
    vec3 snowy = mix(vec3(0.86, 0.88, 0.92), vec3(0.17, 0.14, 0.44), night);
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
    float amount = 0.0;
    t *= mix(1.0, 0.55, uCalm);
    // Equal-angle projection: use elevation angle and scale horizontal delta by cos(elevation) so flakes stay round at every angle.
    float elev = asin(clamp(d.y, -1.0, 1.0));
    float horiz = length(d.xz);
    float cosElev = max(horiz, 0.12);
    float az = horiz > 1e-3 ? atan(d.x, d.z) : 0.0;
    for (int k = 0; k < LAYERS; k++) {
      float layer = float(k), scale = 33.0 + layer * 23.0;
      vec2 p = vec2(az * scale, elev * scale);
      float column = floor(p.x);
      p.y += t * (0.56 + hash(vec2(column, layer)) * 0.85);
      vec2 cell = floor(p);
      float seed = hash(cell + layer * 13.0);
      vec2 offset = (vec2(hash(cell + 1.7), hash(cell + 3.1)) - 0.5) * 0.44;
      offset.x += (0.025 + seed * 0.12) * sin(t * (1.2 + seed * 3.8) + seed * 24.0);
      offset.x += 0.06 * gust(t);
      float size = mix(0.05, 0.18, pow(seed, 6.0)) / (1.0 + layer * 0.4);
      float r = min(size, 0.45 * cosElev);
      // Keep swayed flakes inside their cell after horizontal cos(elevation) correction so edges never clip.
      offset.x *= min(1.0, (0.48 - r / cosElev) / 0.425);
      vec2 delta = fract(p) - 0.5 - offset;
      delta.x *= cosElev;
      amount += step(0.46, seed) * (1.0 - smoothstep(0.0, r, length(delta)));
    }
    return min(amount, 1.0) * uSnow * mix(1.0, 0.7, uCalm);
  }
`

export const SNOW_WIND = /* glsl */ `
  float gust(float t) { return sin(t * 0.37) * 0.66 + sin(t * 0.7 + 1.8) * 0.34; }
`

const OUTSIDE = /* glsl */ `
  float stars(vec3 d, float k, float p, float r){
    vec2 sp = vec2(atan(d.x, d.z), asin(clamp(d.y, -1.0, 1.0))) * k;
    vec2 cell = floor(sp), f = fract(sp) - 0.5;
    float h = hash(cell);
    vec2 offset = (vec2(hash(cell + 1.3), hash(cell + 2.7)) - 0.5) * 0.6;
    float twinkle = 0.65 + 0.35 * sin(uTime * (0.8 + h * 2.2) + h * 40.0);
    return step(1.0 - p, h) * (1.0 - smoothstep(0.0, r, length(f - offset))) * twinkle;
  }

  vec3 outside(vec3 d){
    float up = smoothstep(-0.7, 0.45, d.y);
    // The cutaway camera looks downward (d.y around -0.78..-0.20); map day/twilight gradients across that band.
    float skyUp = smoothstep(-0.78, -0.20, d.y);
    // Counter WarmGrade's warm daytime white balance so the island's blue sky (fog low, top high) stays blue.
    vec3 coolDay = vec3(0.88, 0.99, 1.18);
    vec3 dayLow = mix(uFog, uTop, 0.20) * coolDay * 0.86;
    vec3 dayHigh = mix(uTop, uTop * vec3(0.72, 0.84, 1.05), 0.22) * coolDay * 0.78;
    vec3 clearDay = mix(dayLow, dayHigh, skyUp);
    vec3 twilight = mix(uHorizon, uTop, skyUp) * mix(0.76, 0.58, smoothstep(0.38, 0.54, uNight));
    vec3 litSky = mix(clearDay, twilight, uWarmth);
    // night: a deep indigo, #150f36 low down to #07061a overhead (task 57: darker and bluer than the old navy)
    vec3 night = mix(vec3(0.0073, 0.0048, 0.0369), vec3(0.0021, 0.0018, 0.0103), up);
    float damp = max(uRain, uSnow);
    float nightMix = max(uNight * (1.0 - uWarmth), smoothstep(0.58, 1.0, uNight));
    vec3 c = mix(litSky, night, nightMix);
    vec3 storm = overcast(c, uNight);
    c = mix(c, storm * mix(0.75, 0.18, uNight), damp * mix(0.75, 0.52, up));
    float s = stars(d, 70.0, 0.035, 0.17) + stars(d, 150.0, 0.05, 0.13) * 0.6;
    float starMask = mix(smoothstep(0.45, 0.95, skyUp) * 0.65, smoothstep(-1.0, -0.55, d.y), smoothstep(0.6, 1.0, uNight));
    c += vec3(0.8, 0.86, 1.0) * s * uStars * (1.0 - damp) * starMask * 0.6;
    vec3 fall = mix(vec3(0.8, 0.84, 0.92), vec3(0.34, 0.37, 0.52), uNight);
    return mix(c, fall, clamp(rain(d, uTime) * 0.35 + snow(d, uTime) * 0.45, 0.0, 1.0));
  }
`

/**
 * The sky in the window glass: what you'd see through it from where you stand. By day a bright gradient with clouds
 * drifting by, at night deep blue with stars, and a faint warm reflection of the room on the glass. With weather,
 * the sky greys, rain or snow falls past, and in rain, drops sit on the glass and run down it.
 */
export function skyGlass(low = false) {
  return new ShaderMaterial({
    uniforms: {
      uTop: G.uSkyTop, uHorizon: G.uSkyHorizon, uFog: G.uFogColor, uNight: G.uNight, uWarmth: G.uSunWarmth, uStars: G.uStarLevel, uTime: G.uTime, ...weather,
    },
    defines: { LAYERS: low ? 1 : 2, DROPS: low ? 0 : 1 },
    vertexShader: /* glsl */ `varying vec3 vWorld; varying vec3 vNormal; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vNormal = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon, uFog; uniform float uNight, uWarmth, uStars, uTime; varying vec3 vWorld; varying vec3 vNormal;
      ${HASH}
      ${SNOW_WIND}
      ${PRECIP}
      ${OUTSIDE}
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
        vec3 sky = outside(d);
        #if DROPS
        if (uRain > 0.01) {
          vec3 n = normalize(vNormal);
          vec2 gp = abs(n.x) > abs(n.z) ? vec2(vWorld.z, vWorld.y) : vec2(vWorld.x, vWorld.y);
          float m = drops(gp, uTime) * uRain;
          // a bead: darker in the middle (it shows the sky upside down), a bright rim
          sky = mix(sky, sky * 0.72 + 0.04, m * 0.8) + vec3(0.9, 0.92, 1.0) * smoothstep(0.35, 0.6, m) * smoothstep(1.0, 0.6, m) * 0.25 * (1.0 - uNight * 0.6);
        }
        #endif
        // A faint warm room reflection falls off with the brightness of the sky behind the glass.
        sky *= mix(vec3(1.0), vec3(1.04, 1.02, 1.005), uNight);
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}

/**
 * Behind the room: a soft gradient of the sky's colours, dimmed so the lit room stands out (deep navy and stars at
 * night, a softer haze by day), and a shadow on the clouds below where the cottage floats, the shape of its plan:
 * `boxes` are its rectangles in three's x/z (centre x, centre z, half width, half depth).
 */
export function backdrop(center: Vector3, floor: number, boxes: [number, number, number, number][], low = false) {
  const sphere = new Mesh(new SphereGeometry(80, 32, 16), new ShaderMaterial({
    uniforms: {
      uTop: G.uSkyTop, uHorizon: G.uSkyHorizon, uFog: G.uFogColor, uNight: G.uNight, uWarmth: G.uSunWarmth, uStars: G.uStarLevel, uTime: G.uTime, ...weather,
    },
    defines: { LAYERS: low ? 1 : 2 },
    side: BackSide, depthWrite: false,
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHorizon, uFog; uniform float uNight, uWarmth, uStars, uTime; varying vec3 vDir;
      ${HASH}
      ${SNOW_WIND}
      ${PRECIP}
      ${OUTSIDE}
      void main(){
        gl_FragColor = vec4(outside(normalize(vDir)), 1.0);
        #include <colorspace_fragment>
      }`,
  }))
  sphere.position.copy(center)
  sphere.renderOrder = -1
  // the shadow: a soft-edged union of the plan's rectangles, on a plane that covers them with room for the blur
  const BLUR = 2.2
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const [cx, cz, hx, hz] of boxes) {
    x0 = Math.min(x0, cx - hx); x1 = Math.max(x1, cx + hx); z0 = Math.min(z0, cz - hz); z1 = Math.max(z1, cz + hz)
  }
  const plane = new PlaneGeometry(x1 - x0 + 2 * BLUR, z1 - z0 + 2 * BLUR)
  plane.rotateX(-Math.PI / 2)
  const box = boxes.slice(0, 4).map(([cx, cz, hx, hz]) => new Vector4(cx, cz, hx, hz))
  while (box.length < 4) box.push(new Vector4(1e4, 1e4, 0, 0))
  const shadow = new Mesh(plane, new ShaderMaterial({
    uniforms: { uNight: G.uNight, uBox: { value: box }, uBlur: { value: BLUR } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vXZ; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vXZ = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uNight, uBlur; uniform vec4 uBox[4]; varying vec2 vXZ;
      void main(){
        float d = 1e4;
        for (int i = 0; i < 4; i++) {
          vec2 q = abs(vXZ - uBox[i].xy) - uBox[i].zw;
          d = min(d, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0));
        }
        float a = smoothstep(uBlur, -0.6, d) * mix(0.28, 0.42, uNight);
        gl_FragColor = vec4(0.02, 0.015, 0.05, a);
      }`,
  }))
  shadow.position.set((x0 + x1) / 2, floor - 0.35, (z0 + z1) / 2)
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
