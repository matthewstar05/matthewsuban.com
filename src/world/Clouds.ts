import {
  type Camera, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, MathUtils,
  Mesh, NormalBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3, type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { G } from '../core/globals'
import { fogPars, noise } from '../shaders/common'

/** The lowest point of the island's rock, in the clouds' space (they're centred on it). */
const ISLAND_BOTTOM = -22.5

/** Per tier: clusters and sprites per cluster in the sea below, on the horizon and near the island; screen cap. */
const TIERS = {
  high: { sea: [64, 14], ring: [16, 22], near: [8, 7], cover: 3.2 },
  medium: { sea: [48, 11], ring: [14, 16], near: [6, 6], cover: 2.6 },
  low: { sea: [38, 9], ring: [12, 13], near: [4, 5], cover: 2.0 },
} as const

/**
 * Big soft clouds (task 33): each cloud is a cluster of camera-facing sprites cut from a small atlas of puff shapes
 * (painted once on the GPU at load), lit with a cheap fake scattering — bright on the sun side, darker sky-tinted
 * undersides, a silver lining against the light, indigo by night. A thick sea of them below the island, big cumulus on
 * the horizon and a few small ones near the island for parallax. One draw call; sprites are sorted back to front when
 * the camera moves, and fade out near the camera and when they'd fill too much of the screen (the cost of clouds is
 * overdraw).
 */
export class Clouds {
  group = new Group()
  private mesh: Mesh
  private atlas: WebGLRenderTarget
  /** rest positions (group space) for sorting, and the per-sprite data in the order they were made */
  private rest: Float32Array
  private data: { pos: Float32Array; a: Float32Array; b: Float32Array }
  private attrs: { pos: InstancedBufferAttribute; a: InstancedBufferAttribute; b: InstancedBufferAttribute }
  private order: Uint32Array
  private depth: Float32Array
  private lastCam = new Vector3(1e9, 0, 0)
  private lastDir = new Vector3()
  private dir = new Vector3()
  private sinceSort = 0

  constructor(tier: string, renderer: WebGLRenderer) {
    const T = TIERS[tier as keyof typeof TIERS] ?? TIERS.high
    this.atlas = paintAtlas(renderer)
    const R = mulberry(77)

    // ---- the clusters: centre, radius, sprites
    const clusters: { c: Vector3; r: number; n: number; size: number }[] = []
    // a thick sea below, right under the island too, rising a little with distance to meet the horizon
    for (let i = 0; i < T.sea[0]; i++) {
      const a = R() * Math.PI * 2, d = MathUtils.lerp(0, 205, Math.pow(R(), 0.75))
      clusters.push({ c: new Vector3(Math.cos(a) * d, -37 - R() * 7 + d * 0.05, Math.sin(a) * d), r: MathUtils.lerp(13, 24, R()), n: T.sea[1], size: 1 })
    }
    // big cumulus on the horizon ring
    for (let i = 0; i < T.ring[0]; i++) {
      const a = (i / T.ring[0]) * Math.PI * 2 + R() * 0.3, d = MathUtils.lerp(240, 320, R())
      clusters.push({ c: new Vector3(Math.cos(a) * d, -14 + R() * 42, Math.sin(a) * d), r: MathUtils.lerp(32, 54, R()), n: T.ring[1], size: 1 })
    }
    // a few small ones drifting near the island
    for (let i = 0; i < T.near[0]; i++) {
      const a = R() * Math.PI * 2, d = MathUtils.lerp(36, 62, R())
      clusters.push({ c: new Vector3(Math.cos(a) * d, MathUtils.lerp(-16, 12, R()), Math.sin(a) * d), r: MathUtils.lerp(3.5, 6.5, R()), n: T.near[1], size: 1.1 })
    }

    // ---- the sprites: in a flattened dome over each cluster's flat base
    const count = clusters.reduce((s, c) => s + c.n, 0)
    const pos = new Float32Array(count * 3)     // sprite centre
    const a = new Float32Array(count * 4)       // cluster centre, cluster radius
    const b = new Float32Array(count * 4)       // size, puff (0..3), seed, height in the cluster (0 base .. 1 top)
    let i = 0
    for (const cl of clusters) {
      for (let k = 0; k < cl.n; k++) {
        const ang = R() * Math.PI * 2, rad = Math.sqrt(R()) * cl.r * 0.85
        const h = Math.pow(R(), 1.3) * (1 - (rad / cl.r) * 0.6)                      // taller in the middle
        const y = cl.c.y - cl.r * 0.12 + h * cl.r * 0.5
        const x = cl.c.x + Math.cos(ang) * rad * 1.15, z = cl.c.z + Math.sin(ang) * rad
        const size = cl.r * MathUtils.lerp(0.95, 1.35, R()) * (1 - (rad / cl.r) * 0.35) * cl.size
        // under the island, keep each puff's top clear of its rocky underside (a flat sprite cutting through rock shows a hard line)
        const under = 1 - MathUtils.smoothstep(Math.hypot(x, z), 18, 30)
        pos.set([x, Math.min(y, MathUtils.lerp(y, ISLAND_BOTTOM - 3 - size * 0.32, under)), z], i * 3)
        a.set([cl.c.x, cl.c.y, cl.c.z, cl.r], i * 4)
        b.set([size, Math.floor(R() * 4), R(), h], i * 4)
        i++
      }
    }
    this.rest = pos.slice()
    this.data = { pos, a, b }
    this.order = new Uint32Array(count).map((_, j) => j)
    this.depth = new Float32Array(count)

    const quad = new PlaneGeometry(1, 1)
    const geo = new InstancedBufferGeometry()
    geo.index = quad.index
    geo.setAttribute('position', quad.getAttribute('position'))
    this.attrs = {
      pos: new InstancedBufferAttribute(pos.slice(), 3),
      a: new InstancedBufferAttribute(a.slice(), 4),
      b: new InstancedBufferAttribute(b.slice(), 4),
    }
    geo.setAttribute('aPos', this.attrs.pos)
    geo.setAttribute('aCluster', this.attrs.a)
    geo.setAttribute('aSprite', this.attrs.b)
    geo.instanceCount = count

    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: NormalBlending,
      uniforms: {
        uTime: G.uTime, uNight: G.uNight, uSunWarmth: G.uSunWarmth, uLightDir: G.uLightDir, uSkyTop: G.uSkyTop,
        uFogColor: G.uFogColor, uFogNear: { value: 130 }, uFogFar: { value: 560 },
        uPuff: { value: this.atlas.texture }, uCover: { value: T.cover },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aPos; attribute vec4 aCluster; attribute vec4 aSprite;
        uniform float uTime, uCover; uniform vec3 uLightDir;
        varying vec2 vUv; varying float vAlpha; varying vec3 vL; varying float vSide; varying float vH; varying float vDist;
        varying vec3 vView;
        void main(){
          float seed = aSprite.z;
          // drifting and morphing: each sprite sways about its cluster's centre, bobs and breathes
          vec3 off = aPos - aCluster.xyz;
          float sw = 0.07 * sin(uTime * 0.045 + seed * 6.28);
          off.xz = mat2(cos(sw), -sin(sw), sin(sw), cos(sw)) * off.xz;
          off.y += aCluster.w * 0.04 * sin(uTime * 0.09 + seed * 17.0);
          float size = aSprite.x * (1.0 + 0.08 * sin(uTime * 0.11 + seed * 31.0));
          vec4 wc = modelMatrix * vec4(aCluster.xyz + off, 1.0);
          vec4 mv = viewMatrix * wc;
          // a little in-plane tilt, so the puffs' flat bases stay roughly level
          float rot = (seed - 0.5) * 0.45 + 0.06 * sin(uTime * 0.07 + seed * 20.0);
          mat2 rm = mat2(cos(rot), sin(rot), -sin(rot), cos(rot));
          mv.xy += rm * position.xy * size;
          gl_Position = projectionMatrix * mv;
          float puff = aSprite.y;
          vUv = (position.xy + 0.5 + vec2(mod(puff, 2.0), floor(puff / 2.0))) * 0.5;
          // the light in the sprite's own frame (x right, y up, z toward the camera)
          vec3 Lv = normalize(mat3(viewMatrix) * uLightDir);
          vL = vec3(transpose(rm) * Lv.xy, Lv.z);
          vec3 cw = (modelMatrix * vec4(aCluster.xyz, 1.0)).xyz;
          vSide = dot(normalize(wc.xyz - cw + vec3(0.0, 1e-3, 0.0)), uLightDir) * 0.5 + 0.5;   // sun side of the cloud
          vH = aSprite.w;
          vDist = -mv.z;
          vView = normalize(wc.xyz - cameraPosition);
          // fade near the camera (flying through) and when one sprite would cover too much of the screen
          float cover = size * projectionMatrix[1][1] / max(vDist, 0.1);
          vAlpha = smoothstep(size * 0.12, size * 0.6, vDist) * (1.0 - smoothstep(uCover * 0.6, uCover, cover));
          if (vAlpha < 0.004) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPuff; uniform float uNight, uSunWarmth; uniform vec3 uLightDir, uSkyTop;
        varying vec2 vUv; varying float vAlpha; varying vec3 vL; varying float vSide; varying float vH; varying float vDist;
        varying vec3 vView;
        ${fogPars}
        void main(){
          vec4 t = texture2D(uPuff, vUv);
          float a = t.r * vAlpha;
          if (a < 0.004) discard;
          vec2 nxy = t.gb * 2.0 - 1.0;
          vec3 n = vec3(nxy, sqrt(max(0.0, 1.0 - dot(nxy, nxy))));
          // fake scattering: the puff's own shape (its dome normal) and where it sits in the cloud
          float shape = dot(n, normalize(vL)) * 0.5 + 0.5;
          float light = mix(shape, vSide, 0.45) * mix(0.72, 1.0, smoothstep(0.0, 0.7, vH)) * mix(0.82, 1.0, t.a);
          vec3 lit = mix(vec3(1.0, 0.975, 0.93), vec3(0.46, 0.51, 0.7), uNight);
          lit = mix(lit, vec3(1.0, 0.79, 0.64), uSunWarmth * 0.65);
          vec3 shade = mix(vec3(0.71, 0.7, 0.84), vec3(0.12, 0.15, 0.3), uNight);
          shade = mix(shade, vec3(0.55, 0.41, 0.58), uSunWarmth * 0.55);
          vec3 col = mix(shade, lit, smoothstep(0.18, 0.78, light));
          // undersides pick up the sky
          col = mix(col, uSkyTop * 0.85 + 0.06, (1.0 - smoothstep(0.0, 0.45, vH)) * 0.34);
          // a silver lining on the thin edges, looking toward the sun (or, faintly, the moon)
          float toward = pow(max(dot(vView, normalize(uLightDir)), 0.0), 5.0);
          vec3 rimCol = mix(mix(vec3(1.0, 0.86, 0.66), vec3(0.5, 0.58, 0.85), uNight), vec3(1.0, 0.68, 0.42), uSunWarmth);
          col += rimCol * (1.0 - t.r) * toward * mix(mix(0.9, 0.35, uNight), 1.15, uSunWarmth);
          col = applyFog(col, vDist);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a);                        // premultiplied
        }`,
    })
    this.mesh = new Mesh(geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -1                // before the island's own see-through things
    this.mesh.raycast = () => {}
    this.group.add(this.mesh)
  }

  update(dt: number, camera: Camera) {
    this.group.rotation.y += dt * 0.004
    // back to front, whenever the camera has moved or turned enough (and at least every 2 s, for the drift)
    this.sinceSort += dt
    const dir = camera.getWorldDirection(this.dir)
    if (camera.position.distanceToSquared(this.lastCam) > 1 || dir.dot(this.lastDir) < 0.9994 || this.sinceSort > 2) this.sort(camera, dir)
  }

  private sort(camera: Camera, dir: Vector3) {
    this.lastCam.copy(camera.position)
    this.lastDir.copy(dir)
    this.sinceSort = 0
    this.group.updateMatrixWorld()
    const m = this.group.matrixWorld.elements, p = this.rest, d = this.depth, c = camera.position
    for (let i = 0; i < d.length; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]
      const wx = m[0] * x + m[4] * y + m[8] * z + m[12], wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14]
      d[i] = (wx - c.x) * dir.x + (wy - c.y) * dir.y + (wz - c.z) * dir.z
    }
    this.order.sort((i, j) => d[j] - d[i])
    const { pos, a, b } = this.data, A = this.attrs
    const P = A.pos.array as Float32Array, AA = A.a.array as Float32Array, BB = A.b.array as Float32Array
    for (let k = 0; k < this.order.length; k++) {
      const i = this.order[k]
      P[k * 3] = pos[i * 3]; P[k * 3 + 1] = pos[i * 3 + 1]; P[k * 3 + 2] = pos[i * 3 + 2]
      for (let q = 0; q < 4; q++) { AA[k * 4 + q] = a[i * 4 + q]; BB[k * 4 + q] = b[i * 4 + q] }
    }
    A.pos.needsUpdate = A.a.needsUpdate = A.b.needsUpdate = true
  }
}

/**
 * Four puff shapes in a 2 x 2 atlas (512 px), painted once: R = density (soft lobed cumulus with a flatter base,
 * billowy inside, wispy at the edge), GB = the dome's normal (for lighting), A = how deep into the puff (cores).
 */
function paintAtlas(renderer: WebGLRenderer) {
  const rt = new WebGLRenderTarget(512, 512, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false })
  const mat = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      ${noise}
      float h1(float n) { return fract(sin(n) * 43758.5453); }
      float fbm(vec2 p) { float s = 0.0, w = 0.5; for (int i = 0; i < 5; i++) { s += w * snoise(p); p = p * 2.03 + 17.1; w *= 0.5; } return s; }
      // how far inside the puff (> 0 inside): the union of a few big round lobes over a flattened base
      float dome(vec2 p, float v) {
        vec2 q = p + 0.13 * vec2(fbm(p * 1.6 + v * 11.0), fbm(p * 1.6 + v * 5.0 + 3.1));
        float d = -1.0;
        for (int k = 0; k < 4; k++) {
          float f = float(k);
          float x = (f - 1.5) / 1.5 * 0.34 + (h1(v * 13.0 + f * 1.7) - 0.5) * 0.12;
          float r = 0.34 + 0.2 * h1(v * 3.0 + f * 5.1) * (1.0 - abs(x));          // biggest in the middle
          vec2 c = vec2(x, -0.12 + r * 0.45 + (h1(v * 7.0 + f * 2.3) - 0.5) * 0.12);
          d = max(d, 1.0 - length((q - c) * vec2(0.92, 1.0)) / r);
        }
        return min(d, (q.y + 0.42) * 2.6);
      }
      float height(vec2 p, float v) { return smoothstep(0.0, 0.7, dome(p, v)) + 0.014 * fbm(p * 3.4 + v); }
      void main(){
        vec2 cell = floor(vUv * 2.0);
        float v = cell.x + cell.y * 2.0 + 1.0;
        vec2 p = (fract(vUv * 2.0) - 0.5) * 2.0;           // -1..1 in the cell
        float d = dome(p, v);
        float border = smoothstep(0.98, 0.86, max(abs(p.x), abs(p.y)));
        // dense inside, a soft wispy rim
        float dens = smoothstep(-0.04, 0.26, d + 0.06 * fbm(p * 4.0 + v * 2.0)) * (0.88 + 0.12 * fbm(p * 1.8 + v)) * border;
        // the dome's normal from its slope
        float e = 0.015;
        float hx = height(p + vec2(e, 0.0), v) - height(p - vec2(e, 0.0), v);
        float hy = height(p + vec2(0.0, e), v) - height(p - vec2(0.0, e), v);
        vec3 n = normalize(vec3(-hx, -hy, 2.0 * e * 1.6));
        gl_FragColor = vec4(clamp(dens, 0.0, 1.0), n.xy * 0.5 + 0.5, clamp(d * 1.6, 0.0, 1.0));
      }`,
  })
  const scene = new Scene()
  scene.add(new Mesh(new PlaneGeometry(2, 2), mat))
  const prev = renderer.getRenderTarget()
  renderer.setRenderTarget(rt)
  renderer.render(scene, new OrthographicCamera(-1, 1, 1, -1, 0, 1))
  renderer.setRenderTarget(prev)
  mat.dispose()
  return rt
}

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
