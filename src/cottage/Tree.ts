import {
  AdditiveBlending, BufferGeometry, Color, ConeGeometry, DataTexture, DoubleSide, Float32BufferAttribute, FloatType,
  Group, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, type Object3D, Points,
  Quaternion, RGBAFormat, ShaderMaterial, Vector2, Vector3,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import treeUrl from '../assets/cottage/tree.glb?url'
import treeLodUrl from '../assets/cottage/tree_lod1.glb?url'
import { G } from '../core/globals'
import { fireLevel, treeLevel } from './Room'

/**
 * Every bulb's glow, the same in every shader that reads it (the bulbs, their glow, the needles they light and the
 * baubles they shine in). Bulb i is bulb `i mod perString` of string `i / perString`. Warm white bulbs (about 2700 K)
 * that burn steadily: each breathes a little on its own slow cycle, the middle string swells gently down the wire, and
 * nothing flashes. Reduced motion: all steady. Low tier: the slow breathing only.
 */
const TWINKLE = /* glsl */ `
  uniform sampler2D uBulbs;
  uniform vec3 uPalette[5];
  uniform float uTime, uCalm, uLow, uPer, uFade, uScale;
  float h1(float n){ return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
  float twinkle(float i){
    if (uCalm > 0.5) return 0.95;
    float s = floor((i + 0.5) / uPer);
    float k = i - s * uPer;
    float h = h1(i);
    float t = uTime;
    float breathe = 0.88 + 0.08 * sin(t * (0.3 + h * 0.25) + h * 6.2832);
    if (uLow > 0.5 || s < 0.5) return breathe;
    if (s < 1.5) {
      float w = 0.5 + 0.5 * sin(t * 0.5 - k * 0.28);
      return 0.8 + 0.18 * w * w;
    }
    return 0.86 + 0.05 * sin(t * 0.7 + h * 6.2832) + 0.04 * sin(t * 1.3 + h * 3.1);
  }
  vec4 bulbAt(float i){ return texelFetch(uBulbs, ivec2(int(i), 0), 0); }
  vec3 bulbColor(float c){ return uPalette[int(c + 0.5)]; }`

/** (vertex shaders only) how many pixels a bulb's glass covers at a view-space depth: under a few, its glow carries it */
const PIXELS = /* glsl */ `
  float bulbPixels(float depth){ return 0.017 * projectionMatrix[1][1] * uScale / max(depth, 0.01); }`

/** a 4 x 4 ordered dither: the tree fades in by pixels, with no sorting of its thousands of needles */
const DITHER = /* glsl */ `
  float bayer(vec2 p){
    ivec2 q = ivec2(mod(p, 4.0));
    int i = q.x + q.y * 4;
    int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    return (float(m[i]) + 0.5) / 16.0;
  }`

/** the room's light on the tree, for its colours with their own shade baked in (sRGB-encoded: decode first) */
const ROOM_LIGHT = /* glsl */ `
  uniform float uNight, uFireLevel;
  uniform vec3 uFire;
  vec3 albedoOf(vec3 c){ return pow(c, vec3(2.2)); }
  vec3 roomLight(vec3 n, vec3 p){
    float up = n.y * 0.5 + 0.5;
    // by day the windows and the open front; at night the lamps' warmth from the back of the room, and dark outside
    vec3 day = mix(vec3(0.5, 0.42, 0.36), vec3(1.0, 0.95, 0.88), up);
    vec3 night = mix(vec3(0.12, 0.085, 0.07), vec3(0.3, 0.24, 0.26), up);
    vec3 back = normalize(vec3(-0.6, 0.35, 0.72));
    night += vec3(0.5, 0.3, 0.17) * max(dot(n, back) * 0.6 + 0.4, 0.0) * 0.32;
    vec3 c = mix(day, night, uNight);
    vec3 toF = uFire - p;
    float dF = length(toF);
    float wrapF = max(dot(n, toF / dF) * 0.6 + 0.4, 0.0);
    c += vec3(1.0, 0.5, 0.22) * uFireLevel * wrapF * 2.2 / (1.0 + dF * dF * 0.1) * mix(0.35, 0.8, uNight);
    return c;
  }`

const PALETTE_DEFAULT = '#ffa957,#ffa24c,#ffaf61,#ffa553,#ffb468'

interface TreeData { bulbs: number[]; perString: number; strings: number; palette: string; star: number[]; base: number[]; reach: number; height: number }

/**
 * The Christmas tree behind the sofa (task 56; `blender/build_xmas_tree.py`). Its needles, baubles and star come from
 * the glb with their own shade baked into their colours; the page lights them (the room by day or night, the fire,
 * and each needle's two nearest bulbs as they twinkle) and draws the bulbs, their glow and the star's halo itself.
 * The tree's warm light on the room is a baked map the room adds at `treeLevel`. Every twinkle is worked out on
 * the GPU from the time: no per-frame work here beyond one fade and one level.
 */
export class Tree {
  group = new Group()
  /** an invisible cone the pointer stops at: a click on the tree is a click on the room, not on something behind it */
  pick: Mesh
  private uniforms: Record<string, { value: unknown }>
  private fade = { value: 0 }
  /** half the drawing buffer's height, for sizes in pixels */
  private scale = { value: 400 }
  private shown = false
  private lit = 0
  private glowMat?: ShaderMaterial
  private haloMat: ShaderMaterial

  static async load(opts: { lod: 0 | 1; low: boolean; calm: boolean; fire: Vector3 }) {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(opts.lod ? treeLodUrl : treeUrl)
    return new Tree(gltf.scene, opts)
  }

  private constructor(root: Object3D, private opts: { lod: 0 | 1; low: boolean; calm: boolean; fire: Vector3 }) {
    root.updateMatrixWorld(true)
    let data: TreeData | undefined
    const meshes: Mesh[] = []
    root.traverse((o) => {
      if ((o as Mesh).isMesh) meshes.push(o as Mesh)
      else if (o.name === 'Tree_Data') data = o.userData as TreeData
    })
    if (!data?.bulbs?.length) throw new Error('tree.glb has no bulbs')
    const n = data.bulbs.length / 6
    const palette = (data.palette || PALETTE_DEFAULT).split(',').map((h) => {
      const c = new Color(h)          // (three's Color reads hex as sRGB and keeps it linear)
      return new Vector3(c.r, c.g, c.b).multiplyScalar(1.6)
    })
    // the bulbs' positions and colours, for the shaders to look up by index
    const tex = new Float32Array(n * 4)
    const per = data.perString
    for (let i = 0; i < n; i++) {
      const s = Math.floor(i / per)
      const k = i - s * per
      const glass = this.glassAt(data.bulbs, i)
      tex.set([glass.x, glass.y, glass.z, (k + 2 * s) % 5], i * 4)
    }
    const bulbsTex = new DataTexture(tex, n, 1, RGBAFormat, FloatType)
    bulbsTex.needsUpdate = true
    this.uniforms = {
      uTime: G.uTime, uNight: G.uNight, uFireLevel: fireLevel, uFire: { value: opts.fire.clone() },
      uBulbs: { value: bulbsTex }, uPalette: { value: palette }, uPer: { value: per },
      uCalm: { value: opts.calm ? 1 : 0 }, uLow: { value: opts.low ? 1 : 0 }, uFade: this.fade, uLights: { value: 1 },
      uScale: this.scale,
    }

    for (const m of meshes) {
      const name = m.name || m.parent?.name || ''
      if (name.startsWith('Tree_Foliage')) m.material = this.needleMaterial()
      else if (name.startsWith('Tree_Baubles')) m.material = this.baubleMaterial()
      else if (name.startsWith('Tree_Star')) m.material = this.starMaterial()
      m.frustumCulled = true
    }
    this.group.add(root)

    // the bulbs: one instanced little lamp each (a dark socket on the wire, a glass bulb), pointing out and up
    const profile = [[0, 0.001], [0.0052, 0.001], [0.0052, 0.009], [0.0084, 0.0135], [0.006, 0.021], [0, 0.0255]]
      .map(([r, y]) => new Vector2(r, y))
    const bulbGeo = new LatheGeometry(profile, opts.low ? 4 : 6)
    const bulbs = new InstancedMesh(bulbGeo, this.bulbMaterial(), n)
    const idx = new Float32Array(n)
    const m4 = new Matrix4()
    const q = new Quaternion()
    const yAxis = new Vector3(0, 1, 0)
    for (let i = 0; i < n; i++) {
      const p = new Vector3().fromArray(data.bulbs, i * 6)
      const d = new Vector3().fromArray(data.bulbs, i * 6 + 3).normalize()
      q.setFromUnitVectors(yAxis, d)
      bulbs.setMatrixAt(i, m4.compose(p, q, new Vector3(1, 1, 1)))
      idx[i] = i
    }
    bulbs.geometry.setAttribute('aIdx', new InstancedBufferAttribute(idx, 1))
    bulbs.instanceMatrix.needsUpdate = true
    bulbs.computeBoundingSphere()
    this.group.add(bulbs)

    // each bulb's soft glow, for the bloom to catch (not on the low tier)
    if (!opts.low) {
      const g = new BufferGeometry()
      const pos = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) this.glassAt(data.bulbs, i).toArray(pos, i * 3)
      g.setAttribute('position', new Float32BufferAttribute(pos, 3))
      g.setAttribute('aIdx', new Float32BufferAttribute(idx, 1))
      this.glowMat = this.glowMaterial()
      const glow = new Points(g, this.glowMat)
      glow.renderOrder = 3
      this.group.add(glow)
    }

    // a faint halo round the star
    const hg = new BufferGeometry()
    hg.setAttribute('position', new Float32BufferAttribute(data.star, 3))
    this.haloMat = this.haloMaterial()
    const halo = new Points(hg, this.haloMat)
    halo.renderOrder = 3
    this.group.add(halo)

    // what the pointer stops at
    const base = new Vector3().fromArray(data.base)
    const h = data.height
    const cone = new ConeGeometry(data.reach, h, 10, 1, true)
    cone.translate(base.x, base.y + h / 2, base.z)
    this.pick = new Mesh(cone, new MeshBasicMaterial({ side: DoubleSide }))
    this.pick.visible = false
    this.pick.name = 'Tree_Pick'
  }

  /** where bulb i's glass is (a little out along the way it points from where it sits on the wire) */
  private glassAt(b: number[], i: number) {
    const p = new Vector3().fromArray(b, i * 6)
    const d = new Vector3().fromArray(b, i * 6 + 3).normalize()
    return p.addScaledVector(d, 0.0135)
  }

  /** sizes in pixels (the halo, the glows, when a bulb is too small to draw) follow the drawing buffer's height */
  resize(heightPx: number) {
    this.scale.value = heightPx / 2
  }

  /** after its programs are compiled (it draws nothing until then: `uFade` is 0): fade in, then light up */
  show() {
    this.shown = true
    if (this.opts.calm) this.fade.value = 1
  }

  update(dt: number) {
    if (!this.shown) return
    if (this.fade.value < 1) this.fade.value = Math.min(1, this.fade.value + dt / 1.1)
    // the room's coloured light comes up once the tree is there, then breathes with the twinkle's average
    this.lit = Math.min(1, this.lit + (this.fade.value >= 1 || this.opts.calm ? dt / 1.4 : 0))
    if (this.opts.calm) this.lit = this.fade.value
    const t = G.uTime.value
    const breathe = this.opts.calm ? 1 : 0.94 + 0.04 * Math.sin(t * 0.47) + 0.02 * Math.sin(t * 1.13 + 1.7)
    treeLevel.value = this.lit * breathe
    this.uniforms.uLights.value = 0.25 + 0.75 * this.lit
  }

  // ------------------------------------------------------------------------------------------ materials

  private shared(extra: Record<string, { value: unknown }> = {}) {
    return { ...this.uniforms, ...extra }
  }

  private needleMaterial() {
    return new ShaderMaterial({
      uniforms: this.shared(),
      vertexColors: true,
      side: DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec2 uv1;
        uniform float uLights;
        ${TWINKLE}
        ${ROOM_LIGHT}
        centroid varying vec3 vCol;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          vec3 n = normalize(mat3(modelMatrix) * normal);
          #ifdef USE_COLOR_ALPHA
            vec3 albedo = albedoOf(color.rgb);
          #else
            vec3 albedo = albedoOf(color);
          #endif
          // its two nearest bulbs, as they twinkle: the needles round a red bulb blush red
          float ia = floor(uv.x * 256.0), ib = floor(uv.y * 256.0);
          vec4 A = bulbAt(ia), B = bulbAt(ib);
          vec3 bl = bulbColor(A.w) * twinkle(ia) * uv1.x + bulbColor(B.w) * twinkle(ib) * uv1.y;
          bl *= mix(0.5, 1.3, uNight) * uLights;
          vCol = albedo * (roomLight(n, w.xyz) + bl * 1.05) + bl * 0.015;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFade;
        centroid varying vec3 vCol;
        ${DITHER}
        void main(){
          if (bayer(gl_FragCoord.xy) > uFade) discard;
          gl_FragColor = vec4(clamp(vCol, 0.0, 4.0), 1.0);
          #include <colorspace_fragment>
        }`,
    })
  }

  private baubleMaterial() {
    return new ShaderMaterial({
      uniforms: this.shared(),
      vertexColors: true,
      vertexShader: /* glsl */ `
        centroid varying vec3 vW, vN, vAlbedo;
        flat varying vec2 vIdx;
        vec3 decode(vec3 c){ return pow(c, vec3(2.2)); }
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          #ifdef USE_COLOR_ALPHA
            vAlbedo = decode(color.rgb);
          #else
            vAlbedo = decode(color);
          #endif
          vIdx = floor(uv * 256.0);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLights;
        ${TWINKLE}
        ${ROOM_LIGHT}
        ${DITHER}
        centroid varying vec3 vW, vN, vAlbedo;
        flat varying vec2 vIdx;
        // a bulb in the glass: its highlight, normalised so a wider one is a dimmer one, and its warmth on the near side
        vec3 glint(float i, vec3 r, vec3 n, float sh){
          vec4 b = bulbAt(i);
          vec3 L = b.xyz - vW;
          float d = length(L);
          L /= d;
          float tw = twinkle(i) * uLights;
          vec3 c = bulbColor(b.w);
          float spec = min(pow(max(dot(r, L), 0.0), sh) * (sh + 2.0) / 90.0, 1.1);
          return c * tw * (spec * 0.5 + vAlbedo * max(dot(n, L), 0.0) * 0.6 / (1.0 + d * d * 60.0));
        }
        void main(){
          if (bayer(gl_FragCoord.xy) > uFade) discard;
          vec3 n = normalize(vN);
          vec3 v = normalize(cameraPosition - vW);
          vec3 r = reflect(-v, n);
          // how fast the surface turns across a pixel: a bauble a few pixels wide gets broad, soft highlights (a sharp
          // one would hop from pixel to pixel as the camera moves, and the bloom would make it flash)
          float bend = length(fwidth(n));
          float sh = clamp(1.6 / max(bend * bend, 1e-4), 6.0, 72.0);
          // the room it reflects: the warm floor below, plaster and timber around, brighter overhead
          float ry = r.y;
          vec3 envDay = mix(vec3(0.5, 0.33, 0.2), vec3(0.98, 0.9, 0.78), smoothstep(-0.35, 0.55, ry));
          vec3 envNight = mix(vec3(0.16, 0.09, 0.055), vec3(0.42, 0.28, 0.2), smoothstep(-0.35, 0.55, ry));
          vec3 env = mix(envDay, envNight, uNight);
          float fres = 0.1 + 0.9 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
          vec3 col = vAlbedo * roomLight(n, vW) * 0.6 + env * mix(vAlbedo * 1.4, vec3(0.95), fres) * 0.9;
          // the window, a soft bright square in each bauble by day
          float shW = min(sh, 30.0);
          col += vec3(1.0, 0.98, 0.94) * pow(max(dot(r, normalize(vec3(-0.35, 0.55, 0.75))), 0.0), shW) * (shW + 2.0) / 32.0
            * (1.0 - uNight) * 0.55;
          // the fire, a warm point
          vec3 Lf = normalize(uFire - vW);
          col += vec3(1.0, 0.58, 0.28) * min(pow(max(dot(r, Lf), 0.0), sh) * (sh + 2.0) / 74.0, 1.0) * uFireLevel
            * mix(0.3, 0.7, uNight);
          col += glint(vIdx.x, r, n, sh) + glint(vIdx.y, r, n, sh);
          gl_FragColor = vec4(clamp(col, 0.0, 4.0), 1.0);
          #include <colorspace_fragment>
        }`,
    })
  }

  private starMaterial() {
    return new ShaderMaterial({
      uniforms: this.shared(),
      vertexColors: true,
      vertexShader: /* glsl */ `
        centroid varying vec3 vC, vN, vW;
        void main(){
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          #ifdef USE_COLOR_ALPHA
            vC = pow(color.rgb, vec3(2.2));
          #else
            vC = pow(color, vec3(2.2));
          #endif
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight, uFade, uLights;
        centroid varying vec3 vC, vN, vW;
        ${DITHER}
        void main(){
          if (bayer(gl_FragCoord.xy) > uFade) discard;
          vec3 v = normalize(cameraPosition - vW);
          float facing = abs(dot(normalize(vN), v));
          // warm white, lit from within: over the bloom's threshold, a little more at night
          vec3 c = vC * (0.9 + 0.35 * facing) * mix(1.15, 1.75, uNight) * (0.6 + 0.4 * uLights);
          gl_FragColor = vec4(clamp(c, 0.0, 4.0), 1.0);
          #include <colorspace_fragment>
        }`,
    })
  }

  private bulbMaterial() {
    return new ShaderMaterial({
      uniforms: this.shared(),
      vertexShader: /* glsl */ `
        attribute float aIdx;
        uniform float uLights;
        ${TWINKLE}
        ${PIXELS}
        centroid varying vec3 vGlow;
        centroid varying float vSocket, vRim;
        void main(){
          vec4 b = bulbAt(aIdx);
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vec4 mv = viewMatrix * w;
          // a bulb only a pixel or two across would wink in and out as the camera moves: its glow (which has a
          // smallest size) carries its light instead, and the glass dims to a warm dot
          float near = uLow > 0.5 ? 1.0 : smoothstep(1.5, 5.0, bulbPixels(-mv.z));
          vGlow = bulbColor(b.w) * twinkle(aIdx) * uLights * mix(0.16, 1.0, near);
          vSocket = step(position.y, 0.0095);
          vec3 n = normalize(mat3(modelMatrix * instanceMatrix) * normal);
          vRim = abs(dot(n, normalize(cameraPosition - w.xyz)));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight, uFade;
        centroid varying vec3 vGlow;
        centroid varying float vSocket, vRim;
        void main(){
          if (uFade < 0.02) discard;
          // the glass: its colour, a hot core where you look straight in; the socket dark green, catching a little glow
          float rim = clamp(vRim, 0.0, 1.0);
          vec3 glow = clamp(vGlow, 0.0, 2.0);
          vec3 glass = glow * (0.45 + 1.25 * rim) * mix(0.85, 1.25, uNight) + vec3(1.0, 0.95, 0.85) * pow(rim, 6.0) * length(glow) * 0.25;
          vec3 socket = vec3(0.035, 0.07, 0.045) + glow * 0.05;
          gl_FragColor = vec4(clamp(mix(glass, socket, clamp(vSocket, 0.0, 1.0)) * uFade, 0.0, 4.0), 1.0);
          #include <colorspace_fragment>
        }`,
    })
  }

  private glowMaterial() {
    return new ShaderMaterial({
      uniforms: this.shared({ uSize: { value: 0.085 } }),
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aIdx;
        uniform float uSize, uLights;
        ${TWINKLE}
        ${PIXELS}
        varying vec3 vGlow;
        varying float vAmp, vCore;
        void main(){
          vec4 b = bulbAt(aIdx);
          float tw = twinkle(aIdx) * uLights;
          vGlow = bulbColor(b.w) * tw;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          // never under 4 px (a smaller point would wink as it crosses pixels): a glow drawn bigger than it is
          // is drawn fainter by the same area, so it looks the same from any distance and never flashes
          float size = uSize * projectionMatrix[1][1] * uScale / -mv.z;
          gl_PointSize = max(size, 4.0);
          vAmp = min(1.0, size * size / 16.0);
          vCore = 1.0 - smoothstep(1.5, 5.0, bulbPixels(-mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight, uFade;
        varying vec3 vGlow;
        varying float vAmp, vCore;
        void main(){
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float r = dot(p, p);
          if (r > 1.0) discard;
          float a = (exp(-r * 4.0) * mix(0.24, 0.6, uNight) * vAmp + exp(-r * 14.0) * vCore * 0.7) * uFade;
          gl_FragColor = vec4(vGlow * a, a);
          #include <colorspace_fragment>
        }`,
    })
  }

  private haloMaterial() {
    return new ShaderMaterial({
      uniforms: this.shared({ uSize: { value: 0.55 } }),
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uScale, uSize;
        void main(){ // (the halo is wide: it never gets small enough to wink)
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uSize * projectionMatrix[1][1] * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight, uFade, uTime, uCalm;
        void main(){
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float r = dot(p, p);
          if (r > 1.0) discard;
          float pulse = uCalm > 0.5 ? 1.0 : 0.92 + 0.08 * sin(uTime * 0.9);
          float a = (exp(-r * 7.0) * 0.8 + exp(-r * 2.2) * 0.2) * mix(0.16, 0.42, uNight) * uFade * pulse;
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * a, a);
          #include <colorspace_fragment>
        }`,
    })
  }
}
