import { BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, Vector4 } from 'three'
import { G } from '../core/globals'
import { SNOW_WIND, weather } from './Scenery'

export function cottageSnow(
  count: number, footprint: [number, number, number, number][], pixelHeight: number,
) {
  const geometry = new BufferGeometry()
  // Stable seeds give each flake its own fall speed, size, drift and first position.
  const seeds = new Float32Array(count * 3)
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
  geometry.setAttribute('position', new Float32BufferAttribute(seeds, 3))
  const material = new ShaderMaterial({
    uniforms: {
      uTime: G.uTime, uNight: G.uNight, uSnow: weather.uSnow, uCalm: weather.uCalm,
      uPixels: { value: pixelHeight },
      uHouse: { value: footprint.map(([x, z, w, d]) => new Vector4(x, z, w, d)) },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime, uSnow, uCalm, uPixels, uNight;
      uniform vec4 uHouse[3];
      varying float vAlpha, vSoft, vWarm;
      ${SNOW_WIND}

      float rnd(vec2 seed) {
        return fract(sin(dot(seed, vec2(12.9898, 78.233))) * 43758.5453);
      }

      float houseSdf(vec2 xz) {
        float d = 20.0;
        for (int i = 0; i < 3; ++i) {
          vec2 delta = abs(xz - uHouse[i].xy) - uHouse[i].zw;
          d = min(d, max(delta.x, delta.y));
        }
        return d;
      }

      void main() {
        float t = uTime * mix(1.0, 0.52, uCalm);
        float speed = mix(0.35, 1.1, position.z);
        float elapsed = position.y + t * speed / 15.0;
        float cycle = floor(elapsed);
        float age = fract(elapsed);
        float seed = rnd(vec2(position.x, cycle + position.z));
        float depth = rnd(vec2(position.z, cycle + position.x));
        float category = rnd(vec2(position.y, cycle + position.z));
        float size = category < 0.8 ? mix(0.010, 0.025, seed)
          : (category < 0.98 ? mix(0.025, 0.045, seed) : mix(0.05, 0.085, seed));
        float sway = mix(0.02, 0.25, depth);
        float phase = t * mix(1.26, 5.65, seed) + position.y * 24.0;
        vec3 p = vec3(-19.0 + 49.0 * seed, 12.0 - 15.0 * age, -30.0 + 49.0 * depth);
        p.x += sin(phase) * sway + gust(t) * (0.55 + depth * 0.35);
        p.z += cos(phase * 0.63) * sway * 0.81 + gust(t * 0.77) * 0.26;

        // Keep snowflakes outside the house prism at all heights AND clear of sightlines looking down into the open cutaway.
        float distanceFromHouse = houseSdf(p.xz);
        float columnOut = smoothstep(0.05, 0.55, distanceFromHouse);
        float sightOut = 1.0;
        if (p.y > 0.05 && cameraPosition.y > p.y + 0.1) {
          float dy = max(cameraPosition.y - p.y, 0.001);
          float minHit = 20.0;
          for (int k = 0; k < 4; ++k) {
            float ySlice = float(k) * 1.15 + 0.15;
            if (p.y > ySlice) {
              float rayT = (cameraPosition.y - ySlice) / dy;
              vec2 hitXZ = cameraPosition.xz + (p.xz - cameraPosition.xz) * rayT;
              minHit = min(minHit, houseSdf(hitXZ));
            }
          }
          sightOut = smoothstep(-0.05, 0.45, minHit);
        }
        float outdoors = columnOut * sightOut;

        vec4 view = viewMatrix * modelMatrix * vec4(p, 1.0);
        float cameraDepth = -view.z;
        vAlpha = uSnow * smoothstep(0.0, 0.1, age) * (1.0 - smoothstep(0.84, 1.0, age))
          * smoothstep(1.2, 3.0, cameraDepth) * (1.0 - smoothstep(24.0, 48.0, cameraDepth))
          * (0.48 + 0.35 * fract(seed * 97.3)) * mix(0.95, 0.58, uCalm) * outdoors;
        vSoft = 1.0 - smoothstep(3.0, 18.0, cameraDepth);
        vWarm = uNight * (1.0 - smoothstep(0.0, 3.0, max(0.0, distanceFromHouse))) * (1.0 - smoothstep(1.0, 4.0, p.y));
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(size * projectionMatrix[1][1] * uPixels / max(1.0, cameraDepth), 1.0, 13.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying float vAlpha, vSoft, vWarm;
      void main() {
        vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
        float shape = max(p.y, p.x * 0.866 + p.y * 0.5);
        float alpha = (1.0 - smoothstep(mix(0.6, 0.08, vSoft), 1.0, shape)) * vAlpha;
        vec3 cool = mix(vec3(0.94, 0.97, 1.0), vec3(0.50, 0.61, 0.88), uNight);
        gl_FragColor = vec4(mix(cool, vec3(0.95, 0.69, 0.43), vWarm * 0.55), alpha);
        #include <colorspace_fragment>
      }`,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  return { points, resize: (height: number) => { material.uniforms.uPixels.value = height } }
}
