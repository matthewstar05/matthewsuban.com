import {
  BufferAttribute, BufferGeometry, Group, LinearMipmapLinearFilter, Mesh, Object3D, Quaternion, ShaderMaterial,
  SRGBColorSpace, Texture, Vector3,
} from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { G } from '../core/globals'
import { fogPars, pondLightPars } from '../shaders/common'

export interface Hotspot {
  id: string
  meshes: Mesh[]
  materials: ShaderMaterial[]
  center: Vector3
  /** part of this bigger hotspot: lights up with it, and is its own thing only at its view (one polaroid in the
   *  photography charm, the journal in the music corner) */
  group?: string
}

export interface Canopy { tree: string; center: Vector3; radius: number }
/** where real-time limbs leave the baked wood; `dir` (branch tips only) is the way the branch was heading */
export interface Anchor { tree: string; pos: Vector3; radius: number; dir?: Vector3 }

/**
 * The baked island. Every static mesh samples the day and night lightmaps and blends them.
 * Exposes the named empties the other systems hang their effects on.
 */
export class Island {
  group = new Group()        // bobs gently; everything attached to the island lives inside it
  grounds: Mesh[] = []
  hotspots = new Map<string, Hotspot>()
  canopies: Canopy[] = []
  anchors: Anchor[] = []
  bushes: { center: Vector3; radius: number; ivy: boolean }[] = []
  beds: { center: Vector3; radius: number }[] = []
  lanterns: Vector3[] = []
  smoke: Vector3[] = []
  views = new Map<string, { pos: Vector3; look: Vector3 }>()
  slots = new Map<string, Object3D>()
  spirit = new Vector3()
  water: Mesh[] = []
  private swayers: { o: Object3D; amp: number; phase: number; base: number }[] = []
  private spinners: { o: Object3D; speed: number }[] = []
  /** the windmill's sails (they turn about their local X), for the whirl's mist (src/world/Whirl.ts) */
  rotor: Object3D | null = null
  /** the sails' orientation before they've turned at all */
  rotorBase = new Quaternion()
  /** how far the sails have turned since load (radians, wrapped) and how fast they're turning now (rad/s) */
  rotorAngle = 0
  rotorSpeed = 0
  /**
   * Extra windmill speed from clicks, in multiples of its normal speed. Each click raises a target that fades
   * over ~5 s; the sails follow it through two short lags, so they gather speed (an S-curve over ~0.3 s)
   * rather than jumping to it.
   */
  whirl = 0
  private whirlTarget = 0
  private whirlMid = 0
  /** the music box's pin cylinder and crank (`spin_by: 'music'`): they turn at `musicRate` (0..1), set while music plays */
  private musicSpinners: { o: Object3D; speed: number }[] = []
  musicRate = 0
  /** how freely the island floats: 1 at the overview, easing to 0 in a close-up (see settle) */
  private float = 1
  private floatTarget = 1
  lightmaps: { day: Texture; night: Texture }

  constructor(gltf: GLTF, day: Texture, night: Texture, maxAniso: number) {
    for (const t of [day, night]) {
      t.colorSpace = SRGBColorSpace
      t.flipY = false
      t.anisotropy = Math.min(8, maxAniso)
      t.minFilter = LinearMipmapLinearFilter
    }
    this.lightmaps = { day, night }
    const base = makeBakedMaterial(day, night)
    const root = gltf.scene
    root.updateMatrixWorld(true)

    const empties: Object3D[] = []
    root.traverse((o) => {
      if ((o as Mesh).isMesh) return
      if (o !== root && o.children.length === 0) empties.push(o)
    })
    const wp = (o: Object3D) => o.getWorldPosition(new Vector3())
    const ws = (o: Object3D) => o.getWorldScale(new Vector3()).x

    for (const e of empties) {
      const n = e.name
      if (n.startsWith('Canopy_')) this.canopies.push({ tree: n.split('_')[1], center: wp(e), radius: ws(e) })
      else if (n.startsWith('Anchor_')) {
        const d = e.userData.dir as number[] | undefined
        this.anchors.push({ tree: n.split('_')[1], pos: wp(e), radius: ws(e), dir: d ? new Vector3(d[0], d[1], d[2]).normalize() : undefined })
      }
      else if (n.startsWith('Bush_')) this.bushes.push({ center: wp(e), radius: ws(e), ivy: n.startsWith('Bush_ivy') })
      else if (n.startsWith('Flowerbed_')) this.beds.push({ center: wp(e), radius: ws(e) })
      else if (n.startsWith('Lantern_')) this.lanterns.push(wp(e))
      else if (n.startsWith('Smoke_')) this.smoke.push(wp(e))
      else if (n.startsWith('Slot_')) this.slots.set(n.slice(5), e)
      else if (n === 'Spirit') this.spirit.copy(wp(e))
      else if (n.startsWith('View_')) {
        const id = n.slice(5)
        const v = this.views.get(id) ?? { pos: new Vector3(), look: new Vector3() }
        v.pos.copy(wp(e)); this.views.set(id, v)
      } else if (n.startsWith('Look_')) {
        const id = n.slice(5)
        const v = this.views.get(id) ?? { pos: new Vector3(), look: new Vector3() }
        v.look.copy(wp(e)); this.views.set(id, v)
      }
    }

    const meshes: Mesh[] = []
    const hotspotPlatforms = new Set<Mesh>()
    const swayPhases = new Map<string, number>()
    root.traverse((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh) })
    for (const m of meshes) {
      const ud = m.userData
      const holder = m.parent && m.parent !== root && !(m.parent as Mesh).isMesh ? m.parent : m
      const extras = { ...holder.userData, ...ud }
      if (m.name.startsWith('Water_') || holder.name.startsWith('Water_')) {
        m.userData.flow = extras.flow ?? 0
        this.water.push(m)
        continue
      }
      addFacetEdges(m.geometry)
      let mat = base
      if (extras.glow || extras.hotspot) {
        mat = base.clone()
        mat.uniforms.uDayMap = base.uniforms.uDayMap
        mat.uniforms.uNightMap = base.uniforms.uNightMap
        mat.uniforms.uGlow = { value: extras.glow ? 1 : 0 }
        mat.uniforms.uWarmGlow = { value: extras.glow && extras.hotspot !== 'games' ? 1 : 0 }
        mat.uniforms.uHover = { value: 0 }
        mat.uniforms.uBarkBounce = { value: extras.hotspot === 'creative' ? 1 : 0 }
        for (const k of ['uNight', 'uTime', 'uFogColor', 'uFogNear', 'uFogFar', 'uPondLight', 'uEdge'] as const) mat.uniforms[k] = base.uniforms[k]
      }
      m.material = mat
      if ((holder.name || m.name).startsWith('Ground_')) this.grounds.push(m)
      if (extras.hotspot) {
        const id = String(extras.hotspot)
        const h = this.hotspots.get(id) ?? { id, meshes: [], materials: [], center: new Vector3() }
        if (extras.group) h.group = String(extras.group)
        h.meshes.push(m)
        h.materials.push(mat)
        m.userData.hotspot = id
        this.hotspots.set(id, h)
        if (extras.platform) hotspotPlatforms.add(m)
      }
      if (extras.sway) {
        // Keep a selectable's emissive insert in phase with the parts around it.
        const id = extras.hotspot ? String(extras.hotspot) : ''
        const phase = swayPhases.get(id) ?? Math.random() * Math.PI * 2
        if (id) swayPhases.set(id, phase)
        this.swayers.push({ o: holder, amp: Number(extras.sway), phase, base: holder.rotation.x })
      }
      if (extras.spin) (extras.spin_by === 'music' ? this.musicSpinners : this.spinners).push({ o: holder, speed: Number(extras.spin) })
      if (extras.spin && extras.hotspot === 'windmill') { this.rotor = holder; this.rotorBase.copy(holder.quaternion) }
      if (extras.flutter) this.swayers.push({ o: holder, amp: 0.01, phase: 0, base: holder.rotation.x })
    }
    for (const h of this.hotspots.values()) {
      const v = new Vector3(), c = new Vector3()
      // A platform shares the hotspot, but its label still belongs above the sign.
      const labelMeshes = h.meshes.filter((m) => !hotspotPlatforms.has(m))
      const anchors = labelMeshes.length ? labelMeshes : h.meshes
      for (const m of anchors) { m.geometry.computeBoundingSphere(); c.add(m.localToWorld(v.copy(m.geometry.boundingSphere!.center))) }
      h.center.copy(c.divideScalar(anchors.length))
    }
    this.group.add(root)
  }

  /**
   * Hold the island still (in a close-up, so what you're looking at stays put in the frame) or let it float
   * again. The bob and tilt ease out over about two seconds, the length of the camera's flight; `now` skips that
   * (reduced motion, where the camera jumps too).
   */
  settle(still: boolean, now = false) {
    this.floatTarget = still ? 0 : 1
    if (now) this.float = this.floatTarget
  }

  /** A click on the windmill: whip the sails round, faster with each click up to a cap. */
  spinUp() { this.whirlTarget = Math.min(WHIRL_CAP, this.whirlTarget + WHIRL_KICK) }

  update(t: number, dt: number) {
    this.float += (this.floatTarget - this.float) * Math.min(1, dt * 2.2)
    const f = this.float
    const bob = Math.sin(t * 0.35) * 0.22 * f
    this.group.position.y = bob
    this.group.rotation.z = Math.sin(t * 0.21) * 0.006 * f
    this.group.rotation.x = Math.sin(t * 0.17 + 1.0) * 0.005 * f
    G.uIslandBob.value = bob
    const w = G.uWind.value * (0.7 + G.uGust.value * 0.8)
    for (const s of this.swayers) {
      s.o.rotation.x = s.base + Math.sin(t * 1.4 + s.phase) * s.amp * w
      s.o.rotation.y = Math.sin(t * 0.9 + s.phase * 2.0) * s.amp * 0.6 * w
    }
    const lag = 1 - Math.exp(-dt / 0.075)
    this.whirlMid += (this.whirlTarget - this.whirlMid) * lag
    this.whirl += (this.whirlMid - this.whirl) * lag
    this.whirlTarget *= Math.exp(-dt / 1.9)
    for (const s of this.spinners) {
      const rate = s.speed * (0.6 + w * 0.6) * (s.o === this.rotor ? 1 + this.whirl : 1)
      s.o.rotateX(dt * rate)
      if (s.o === this.rotor) { this.rotorSpeed = rate; this.rotorAngle = (this.rotorAngle + dt * rate) % (Math.PI * 2) }
    }
    if (this.musicRate > 0.001) for (const s of this.musicSpinners) s.o.rotateX(dt * s.speed * this.musicRate)
  }

  setHover(id: string | null, cue: string | null, strength: number) {
    for (const h of this.hotspots.values()) {
      const target = h.id === id || (h.group && h.group === id) ? 1 : h.id === cue || (h.group && h.group === cue) ? strength : 0
      for (const m of h.materials) m.uniforms.uHover.value += (target - m.uniforms.uHover.value) * 0.25
    }
  }
}

/** One click whirls the windmill to about 7x its normal speed; clicks add up to about 15x. */
const WHIRL_KICK = 7.5
const WHIRL_CAP = 15

function makeBakedMaterial(day: Texture, night: Texture) {
  return new ShaderMaterial({
    uniforms: {
      uDayMap: { value: day }, uNightMap: { value: night }, uNight: G.uNight, uTime: G.uTime,
      uGlow: { value: 0 }, uWarmGlow: { value: 0 }, uHover: { value: 0 }, uBarkBounce: { value: 0 }, uEdge: { value: 1 },
      uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar, uPondLight: G.uPondLight,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aBary;
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vBary; varying vec3 vN;
      void main(){
        vUv = uv; vBary = aBary;
        vec4 w = modelMatrix * vec4(position,1.0);
        vWorld = w.xyz; vN = normalize(mat3(modelMatrix)*normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDayMap, uNightMap; uniform float uNight, uGlow, uWarmGlow, uHover, uBarkBounce, uTime, uEdge;
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vBary; varying vec3 vN;
      ${fogPars}
      ${pondLightPars}
      void main(){
        vec3 day = texture2D(uDayMap, vUv).rgb;
        vec3 night = texture2D(uNightMap, vUv).rgb;
        // blend in gamma space: a linear blend lets a few % of the bright day map dominate the dusk
        vec3 col = mix(sqrt(day), sqrt(night), uNight); col *= col;
        // A little reflected color under the canopy keeps deep bark shadows readable.
        float shade = 1.0 - smoothstep(0.0, 0.21, max(col.r, max(col.g, col.b)));
        vec3 bounce = mix(vec3(0.105, 0.057, 0.030), vec3(0.013, 0.015, 0.023), uNight);
        col += uBarkBounce * shade * bounce;
        // the day map stands in for the surface colour here (it's colour x sunlight)
        col += day * pondLight(vWorld, uNight) * 0.24;
        // Keep amber light saturated as it brightens, while cool screens keep their own hue.
        float amber = uWarmGlow * uNight * smoothstep(-0.14, 0.05, col.r - col.b);
        float peak = max(col.r, max(col.g, col.b));
        col = mix(col, peak * vec3(1.0, 0.32, 0.084), amber * 0.90);
        col *= 1.0 + uGlow * (0.08 + uNight * mix(1.14, 0.70, amber)) * (0.94 + 0.06*sin(uTime*2.3 + vWorld.x));
        // soft facet edges: a faint paper-fold line where polygons meet
        vec3 bw = fwidth(vBary);
        vec3 e = smoothstep(vec3(0.0), bw*1.6, vBary);
        float edge = 1.0 - min(min(e.x, e.y), e.z);
        col *= 1.0 - edge * 0.07 * uEdge;
        // hover: a warm lift plus a rim
        vec3 v = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - abs(dot(normalize(vN), v)), 2.0);
        col += uHover * (vec3(1.0,0.86,0.62)*0.12 + vec3(1.0,0.9,0.7)*rim*0.35);
        col = applyFog(col, length(vWorld - cameraPosition));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}

/**
 * Converts to non-indexed and adds a barycentric attribute whose zeros mark the *polygon* edges
 * (edges shared by coplanar triangles, i.e. quad diagonals, are suppressed).
 */
function addFacetEdges(g: BufferGeometry) {
  let geo = g
  if (geo.index) {
    const ni = geo.toNonIndexed()
    for (const k of Object.keys(ni.attributes)) geo.setAttribute(k, ni.getAttribute(k))
    geo.setIndex(null)
  }
  const pos = geo.getAttribute('position') as BufferAttribute
  const nrm = geo.getAttribute('normal') as BufferAttribute | undefined
  const tri = pos.count / 3
  const bary = new Float32Array(pos.count * 3)
  const key = (i: number) => `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
  const edgeMap = new Map<string, number[]>()
  const faceN: Vector3[] = []
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  for (let t = 0; t < tri; t++) {
    a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2)
    faceN.push(new Vector3().subVectors(c, b).cross(new Vector3().subVectors(a, b)).normalize())
    const k = [key(t * 3), key(t * 3 + 1), key(t * 3 + 2)]
    for (let e = 0; e < 3; e++) {
      const ka = k[(e + 1) % 3], kb = k[(e + 2) % 3]   // edge opposite vertex e
      const ek = ka < kb ? ka + '|' + kb : kb + '|' + ka
      const arr = edgeMap.get(ek)
      if (arr) arr.push(t * 3 + e); else edgeMap.set(ek, [t * 3 + e])
    }
  }
  for (let t = 0; t < tri; t++) for (let v = 0; v < 3; v++) bary[(t * 3 + v) * 3 + v] = 1
  for (const list of edgeMap.values()) {
    if (list.length !== 2) continue
    const [i, j] = list
    const ti = Math.floor(i / 3), tj = Math.floor(j / 3)
    if (faceN[ti].dot(faceN[tj]) > 0.995) {
      // hide this edge in both triangles: lift the opposite vertex's component on all three corners
      for (const [tt, opp] of [[ti, i % 3], [tj, j % 3]]) for (let v = 0; v < 3; v++) bary[(tt * 3 + v) * 3 + opp] += 1
    }
  }
  geo.setAttribute('aBary', new BufferAttribute(bary, 3))
  void nrm
}
