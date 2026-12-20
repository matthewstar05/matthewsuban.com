import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, Group, LinearMipmapLinearFilter, Mesh,
  MeshBasicMaterial, Object3D, Points, Quaternion, Raycaster, ShaderMaterial, SRGBColorSpace, Texture, Vector3,
} from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { G } from '../core/globals'
import { fogPars, pondLightPars } from '../shaders/common'

export interface Hotspot {
  id: string
  meshes: Mesh[]
  materials: ShaderMaterial[]
  center: Vector3
  /** center of only the meshes still active inside this hotspot's own view (the music box without the wind chime) */
  innerCenter?: Vector3
  /** part of this bigger hotspot: lights up with it, and is its own thing only at its view (one polaroid in the
   *  photography charm, the journal in the music corner) */
  group?: string
}

export interface Canopy { tree: string; center: Vector3; radius: number; fill?: boolean }
export interface CrownPaths {
  vines: { points: number[][]; leaves: { at: number; side: number; size: number; flower?: boolean }[] }[]
  strings: { points: number[][]; bulbs: number[] }[]
}
/** where real-time limbs leave the baked wood; `dir` (branch tips only) is the way the branch was heading */
export interface Anchor { tree: string; pos: Vector3; radius: number; dir?: Vector3 }

/** walk colliders that don't hide what's behind them from the camera (see `Island.occluded`) */
const SEE_THROUGH = new Set(['pond', 'garden'])

/** Solid prop footprint exported as `Col_*` empties (task 43a: capsule sliding + dock floor). */
export type Collider =
  | { kind: 'box' | 'floor'; name: string; pos: Vector3; dirX: [number, number]; dirZ: [number, number]; halfX: number; halfZ: number; topY: number }
  | { kind: 'cyl'; name: string; pos: Vector3; radius: number; topY: number }

/**
 * The baked island. Every static mesh samples the day and night lightmaps and blends them.
 * Exposes the named empties the other systems hang their effects on.
 */
export class Island {
  group = new Group()        // bobs gently; everything attached to the island lives inside it
  grounds: Mesh[] = []
  walkSurfaces: Mesh[] = []
  colliders: Collider[] = []
  hotspots = new Map<string, Hotspot>()
  canopies: Canopy[] = []
  crown?: CrownPaths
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
  /** cottage front door hinge pivot (task 40: rotates around local Y for +100° outward swing) */
  doorPivot: Object3D | null = null
  private doorBaseY = 0
  private cottageMesh: Mesh | null = null
  private gardenMesh: Mesh | null = null
  private doorGlowMat: ShaderMaterial | null = null
  private doorLeafMats: ShaderMaterial[] = []
  private doorSpillMesh: Mesh | null = null
  private doorSpillMat: ShaderMaterial | null = null
  private inviteStrength = 0
  private inviteStartedAt = -1
  private inviteHadLight = false
  private inviteGlints?: Points<BufferGeometry, ShaderMaterial>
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
      if (o.name === 'Cottage_Door_Pivot') { this.doorPivot = o; this.doorBaseY = o.rotation.y }
      if ((o as Mesh).isMesh) return
      if (o !== root && o.children.length === 0) empties.push(o)
    })
    const wp = (o: Object3D) => o.getWorldPosition(new Vector3())
    const ws = (o: Object3D) => o.getWorldScale(new Vector3()).x

    for (const e of empties) {
      const n = e.name
      if (n.startsWith('Canopy_')) this.canopies.push({ tree: n.split('_')[1], center: wp(e), radius: ws(e), fill: e.userData.grove_fill === true })
      else if (n === 'Wishing_Crown' && typeof e.userData.crown === 'string') this.crown = JSON.parse(e.userData.crown) as CrownPaths
      else if (n.startsWith('Anchor_')) {
        const d = e.userData.dir as number[] | undefined
        this.anchors.push({ tree: n.split('_')[1], pos: wp(e), radius: ws(e), dir: d ? new Vector3(d[0], d[1], d[2]).normalize() : undefined })
      }
      else if (n.startsWith('Bush_')) this.bushes.push({ center: wp(e), radius: ws(e), ivy: n.startsWith('Bush_ivy') })
      else if (n.startsWith('Flowerbed_')) this.beds.push({ center: wp(e), radius: ws(e) })
      else if (n.startsWith('Lantern_')) this.lanterns.push(wp(e))
      else if (n.startsWith('Smoke_')) this.smoke.push(wp(e))
      else if (n.startsWith('Slot_')) this.slots.set(n.slice(5), e)
      else if (n.startsWith('Col_')) {
        const shape = String(e.userData.shape ?? '')
        const pos = wp(e)
        if (shape === 'cyl') {
          this.colliders.push({ kind: 'cyl', name: n.slice(4), pos, radius: Number(e.userData.radius ?? 0.5), topY: pos.y + Number(e.userData.height ?? 2) })
        } else if (shape === 'box' || shape === 'floor') {
          const sz = (e.userData.size as number[] | undefined) ?? [1, 1, 1]
          const q = e.getWorldQuaternion(new Quaternion())
          const vx = new Vector3(1, 0, 0).applyQuaternion(q).setY(0).normalize()
          const vz = new Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize()
          this.colliders.push({
            kind: shape, name: n.slice(4), pos, dirX: [vx.x, vx.z], dirZ: [vz.x, vz.z],
            halfX: sz[0] / 2, halfZ: sz[1] / 2, topY: pos.y + (shape === 'floor' ? sz[2] / 2 : sz[2]),
          })
        }
      }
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
        for (const k of ['uNight', 'uGlowLevel', 'uTime', 'uFogColor', 'uFogNear', 'uFogFar', 'uPondLight', 'uEdge'] as const) mat.uniforms[k] = base.uniforms[k]
      }
      if ((holder.name === 'Cottage_Door' || m.name === 'Cottage_Door') && m.geometry.hasAttribute('color')) {
        mat.vertexColors = true
        mat.defines.DOOR_LEAF = 1
        m.geometry.computeBoundingBox()
        const bounds = m.geometry.boundingBox!
        mat.uniforms.uDoorBottom = { value: bounds.min.y }
        mat.uniforms.uDoorHeight = { value: Math.max(bounds.max.y - bounds.min.y, 0.001) }
        this.doorLeafMats.push(mat)
      }
      m.material = mat
      if ((holder.name || m.name) === 'Cottage') this.cottageMesh = m
      if ((holder.name || m.name) === 'Garden') this.gardenMesh = m
      if ((holder.name || m.name) === 'Cottage_Glow') this.doorGlowMat = mat
      if ((holder.name || m.name).startsWith('Ground_')) { this.grounds.push(m); this.walkSurfaces.push(m) }
      // the plaza's raised deck is walked on too, or the walking cat would stand on the ground beneath it
      if (['Pier', 'Plaza'].includes(holder.name || m.name)) this.walkSurfaces.push(m)
      if (extras.hotspot) {
        const id = String(extras.hotspot)
        const h = this.hotspots.get(id) ?? { id, meshes: [], materials: [], center: new Vector3() }
        if (extras.group) h.group = String(extras.group)
        h.meshes.push(m)
        h.materials.push(mat)
        m.userData.hotspot = id
        if (extras.outside_only) {
          const view = String(extras.outside_only)
          m.userData.outsideOnly = view
          mat.userData.outsideOnly = view
        }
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
      const inner = anchors.filter((m) => m.userData.outsideOnly !== h.id)
      if (inner.length && inner.length < anchors.length) {
        const ic = new Vector3()
        for (const m of inner) ic.add(m.localToWorld(v.copy(m.geometry.boundingSphere!.center)))
        h.innerCenter = ic.divideScalar(inner.length)
      }
    }
    const chessSlot = this.slots.get('chess')
    const chessHotspot = this.hotspots.get('chess')
    if (chessSlot && chessHotspot) {
      // Cover gaps around the thin tabletop and open pieces without changing the label center or draw calls.
      const proxy = new Mesh(new BoxGeometry(0.84, 0.44, 0.84), new MeshBasicMaterial())
      proxy.position.set(0, 0.05, 0)
      proxy.visible = false
      proxy.userData.hotspot = 'chess'
      chessSlot.add(proxy)
      chessHotspot.meshes.push(proxy)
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

  /** World-space center, hinge, and outward unit normal of the cottage front door (task 40). */
  doorway(): { center: Vector3; hinge: Vector3; outward: Vector3 } | null {
    const slot = this.slots.get('door')
    if (!slot || !this.doorPivot) return null
    this.group.updateMatrixWorld(true)
    const center = slot.getWorldPosition(new Vector3())
    const hinge = this.doorPivot.getWorldPosition(new Vector3())
    const tangent = new Vector3().subVectors(center, hinge).setY(0).normalize()
    const outward = new Vector3(0, 1, 0).cross(tangent).normalize()
    const about = this.views.get('about')
    if (about) {
      const aboutWorld = about.pos.clone().applyMatrix4(this.group.matrixWorld)
      if (outward.dot(aboutWorld.sub(center)) < 0) outward.negate()
    }
    return { center, hinge, outward }
  }

  /**
   * Build the doorway light-spill mesh ahead of time (with opacity 0) so shader compilation and ground
   * raycasts happen behind the loader instead of stalling the first frame of the door swing.
   */
  warmDoor() {
    if (!this.doorSpillMesh) this.buildDoorSpill()
    if (this.doorSpillMesh && this.doorSpillMat) {
      this.doorSpillMat.uniforms.uOpacity.value = 0
      this.doorSpillMesh.visible = true
    }
  }

  /**
   * Swing the cottage door (`angleRad`, ~100° outward) and spill warm doorway light (`spill`, 0..1)
   * onto the stoop and cottage windows (task 40).
   */
  setDoor(angleRad: number, spill: number) {
    if (this.doorPivot) this.doorPivot.rotation.y = this.doorBaseY + angleRad
    for (const mat of this.doorLeafMats) mat.uniforms.uDoorFill.value = spill
    if (this.doorGlowMat) {
      const gain = G.uNight.value > 0.5 ? 0.32 : 1.2
      this.doorGlowMat.uniforms.uGlow.value = 1 + spill * gain
    }
    if (spill > 0.002) {
      if (!this.doorSpillMesh) this.buildDoorSpill()
      if (this.doorSpillMesh && this.doorSpillMat) {
        this.doorSpillMesh.visible = true
        this.doorSpillMat.uniforms.uOpacity.value = spill
      }
    } else if (this.doorSpillMesh) {
      this.doorSpillMesh.visible = false
    }
  }

  private buildDoorSpill() {
    const dw = this.doorway()
    if (!dw) return
    this.group.updateMatrixWorld(true)
    const inv = this.group.matrixWorld.clone().invert()
    const center = dw.center.clone().applyMatrix4(inv)
    const out = dw.outward.clone().transformDirection(inv).setY(0).normalize()
    const right = new Vector3().crossVectors(out, new Vector3(0, 1, 0)).normalize()
    const surfaces: Mesh[] = [...this.grounds, ...(this.cottageMesh ? [this.cottageMesh] : [])]
    const ray = new Raycaster()
    const down = new Vector3(0, -1, 0)
    const cols = 10, rows = 12
    const pos = new Float32Array((cols + 1) * (rows + 1) * 3)
    const uv = new Float32Array((cols + 1) * (rows + 1) * 2)
    const idx: number[] = []
    let p = 0, q = 0
    for (let r = 0; r <= rows; r++) {
      const v = r / rows
      const dist = -0.14 + v * 3.5
      const halfW = 0.46 + v * 1.28
      for (let c = 0; c <= cols; c++) {
        const u = (c / cols) * 2 - 1
        const pt = center.clone().addScaledVector(out, dist).addScaledVector(right, u * halfW)
        // Project down in world space onto steps + ground so the spill drapes smoothly with zero Z-fighting
        const wOrigin = pt.clone().setY(center.y + 0.5).applyMatrix4(this.group.matrixWorld)
        ray.set(wOrigin, down)
        ray.far = 3.5
        const hit = ray.intersectObjects(surfaces, false)[0]
        const wY = hit ? hit.point.y + 0.032 : (center.y - 0.95)
        const localHit = wOrigin.setY(wY).applyMatrix4(inv)
        pos[p++] = pt.x; pos[p++] = localHit.y; pos[p++] = pt.z
        uv[q++] = u; uv[q++] = v
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c, b = a + 1, c0 = a + cols + 1, d = c0 + 1
        idx.push(a, c0, b, b, c0, d)
      }
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(pos, 3))
    geo.setAttribute('uv', new BufferAttribute(uv, 2))
    geo.setIndex(idx)
    const mat = new ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uNight: G.uNight },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uOpacity, uNight; varying vec2 vUv;
        void main(){
          // Keep every term defined: interpolated uv can overshoot 1.0, and pow() of a negative base
          // returns NaN, which bloom then spreads across the whole frame (the white "frozen" door click).
          float edge = 1.0 - smoothstep(0.12, 1.0, abs(vUv.x));
          float along = smoothstep(0.0, 0.08, vUv.y) * pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.15);
          float alpha = uOpacity * edge * along * mix(0.45, 0.72, uNight);
          vec3 col = mix(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.91, 0.68), 1.0 - vUv.y);
          gl_FragColor = vec4(col * alpha, alpha);
        }`,
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    })
    const mesh = new Mesh(geo, mat)
    mesh.renderOrder = 3
    mesh.visible = false
    this.group.add(mesh)
    this.doorSpillMesh = mesh
    this.doorSpillMat = mat
  }

  /** A click on the windmill: whip the sails round, faster with each click up to a cap. */
  spinUp() { this.whirlTarget = Math.min(WHIRL_CAP, this.whirlTarget + WHIRL_KICK) }

  /**
   * Whether a prop (any walk collider: rocks, lanterns, trunks, hives, the pier…, or a tree's leafy crown) stands
   * between two island-local points. Only the pickable ground takes clicks, so a click on a rock lands on the grass
   * behind it; a tap asks this before tufting (task 74). Walks the last `reach` metres from `to` towards `from`.
   * The pond and garden colliders are walking barriers. Use the actual garden mesh here so a bed can block a tap
   * aimed at the turf behind it, while open ground beside the fence still responds.
   */
  occluded(from: Vector3, to: Vector3, reach = 9) {
    const dx = from.x - to.x, dy = from.y - to.y, dz = from.z - to.z
    const len = Math.hypot(dx, dy, dz)
    if (this.gardenMesh) {
      const origin = this.group.localToWorld(from.clone())
      const offset = this.group.localToWorld(to.clone()).sub(origin)
      const ray = new Raycaster(origin, offset.clone().normalize(), 0, offset.length())
      if (ray.intersectObject(this.gardenMesh, false).length > 0) return true
    }
    const steps = Math.ceil(Math.min(len, reach) / 0.12)
    for (let i = 1; i <= steps; i++) {
      const f = (i * 0.12) / len
      const x = to.x + dx * f, y = to.y + dy * f, z = to.z + dz * f
      for (const k of this.canopies) {
        const cx = x - k.center.x, cy = y - k.center.y, cz = z - k.center.z
        if (cx * cx + cy * cy + cz * cz < k.radius * k.radius * 0.7) return true
      }
      for (const c of this.colliders) {
        if (y > c.topY || y < c.pos.y - 0.3 || SEE_THROUGH.has(c.name)) continue
        const ox = x - c.pos.x, oz = z - c.pos.z
        if (c.kind === 'cyl') { if (ox * ox + oz * oz < c.radius * c.radius) return true; continue }
        if (Math.abs(ox * c.dirX[0] + oz * c.dirX[1]) < c.halfX && Math.abs(ox * c.dirZ[0] + oz * c.dirZ[1]) < c.halfZ) return true
      }
    }
    return false
  }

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

  inviteDoor(active: boolean, hovered: boolean, calm: boolean, sparkle: boolean, doorBusy: boolean) {
    const time = G.uTime.value
    if (!active || hovered) this.inviteStartedAt = -1
    if (active && !hovered && this.inviteStartedAt < 0) this.inviteStartedAt = time + 1.2
    const phase = time >= this.inviteStartedAt && this.inviteStartedAt >= 0
      ? (time - this.inviteStartedAt) % 4.6 : -1
    this.inviteStrength = active && !hovered
      ? calm ? 0.35 : phase >= 0 && phase < 1.4 ? 0.7 * Math.sin(phase * Math.PI / 1.4) ** 2 : 0
      : 0
    if (!doorBusy && (this.inviteStrength > 0 || this.inviteHadLight)) this.setDoor(0, this.inviteStrength * 0.35)
    this.inviteHadLight = this.inviteStrength > 0

    if (active && !hovered && !calm && sparkle && phase >= 0.53 && phase < 1.43) {
      this.inviteGlints ??= this.makeInviteGlints()
      if (this.inviteGlints) {
        this.inviteGlints.visible = true
        this.inviteGlints.material.uniforms.uAge.value = (phase - 0.53) / 0.9
      }
    } else if (this.inviteGlints) {
      this.inviteGlints.visible = false
    }
    return this.inviteStrength
  }

  private makeInviteGlints() {
    const door = this.doorway()
    if (!door) return undefined
    const tangent = door.center.clone().sub(door.hinge).setY(0)
    const handle = door.center.clone().addScaledVector(tangent, 0.63).addScaledVector(door.outward, 0.07)
    const right = tangent.normalize()
    const positions = new Float32Array(9)
    for (let i = 0; i < 3; i++) {
      const p = handle.clone().addScaledVector(right, (i - 1) * 0.075)
      p.y += i === 1 ? 0.055 : -0.035
      this.group.worldToLocal(p).toArray(positions, i * 3)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('aDelay', new BufferAttribute(new Float32Array([0.10, 0.0, 0.22]), 1))
    const material = new ShaderMaterial({
      uniforms: { uAge: { value: 0 }, uNight: G.uNight },
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aDelay; uniform float uAge; varying float vAlpha;
        void main() {
          float age = clamp((uAge - aDelay) / 0.78, 0.0, 1.0);
          vAlpha = sin(age * 3.141593);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0.0, age * 0.10, 0.0), 1.0);
          gl_PointSize = 3.0 + vAlpha * 9.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight; varying float vAlpha;
        void main() {
          vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
          float shape = pow(sqrt(p.x) + sqrt(p.y), 2.0);
          float a = (1.0 - smoothstep(0.32, 1.0, shape)) * vAlpha * 0.85;
          gl_FragColor = vec4(mix(vec3(1.0, 0.64, 0.25), vec3(1.0, 0.87, 0.61), uNight), a);
          #include <colorspace_fragment>
        }`,
    })
    const points = new Points(geometry, material)
    this.group.add(points)
    return points
  }

  setHover(id: string | null, cue: string | null, strength: number, viewId: string | null = null) {
    for (const h of this.hotspots.values()) {
      const pointing = h.id === id || (h.group === id && viewId !== id)
      const hinted = h.id === cue || h.group === cue
      const baseTarget = pointing ? 1 : Math.max(hinted ? strength : 0, h.id === 'door' ? this.inviteStrength : 0)
      for (const m of h.materials) {
        const target = viewId && m.userData.outsideOnly === viewId ? 0 : baseTarget
        m.uniforms.uHover.value += (target - m.uniforms.uHover.value) * 0.25
      }
    }
  }
}

/** One click whirls the windmill to about 7x its normal speed; clicks add up to about 15x. */
const WHIRL_KICK = 7.5
const WHIRL_CAP = 15

function makeBakedMaterial(day: Texture, night: Texture) {
  return new ShaderMaterial({
    uniforms: {
      uDayMap: { value: day }, uNightMap: { value: night }, uNight: G.uNight, uGlowLevel: G.uGlowLevel, uTime: G.uTime,
      uGlow: { value: 0 }, uWarmGlow: { value: 0 }, uHover: { value: 0 }, uBarkBounce: { value: 0 }, uEdge: { value: 1 },
      uDoorFill: { value: 0 },
      uFogColor: G.uFogColor, uFogNear: G.uFogNear, uFogFar: G.uFogFar, uPondLight: G.uPondLight,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aBary;
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vBary; varying vec3 vN;
      #ifdef DOOR_LEAF
        varying vec3 vDoorColor;
        varying float vDoorLocalY;
      #endif
      void main(){
        vUv = uv; vBary = aBary;
        #ifdef DOOR_LEAF
          vDoorColor = color.rgb;
          vDoorLocalY = position.y;
        #endif
        vec4 w = modelMatrix * vec4(position,1.0);
        vWorld = w.xyz; vN = normalize(mat3(modelMatrix)*normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDayMap, uNightMap; uniform float uNight, uGlowLevel, uGlow, uWarmGlow, uHover, uBarkBounce, uTime, uEdge;
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vBary; varying vec3 vN;
      #ifdef DOOR_LEAF
        uniform float uDoorFill, uDoorBottom, uDoorHeight;
        varying vec3 vDoorColor;
        varying float vDoorLocalY;
      #endif
      ${fogPars}
      ${pondLightPars}
      void main(){
        vec3 day = texture2D(uDayMap, vUv).rgb;
        vec3 night = texture2D(uNightMap, vUv).rgb;
        // blend in gamma space: a linear blend lets a few % of the bright day map dominate the dusk
        vec3 col = mix(sqrt(day), sqrt(night), uNight); col *= col;
        #ifdef DOOR_LEAF
          // The lightmap was baked with the door shut. The open leaf catches light from the room.
          float doorFoot = 1.0 - smoothstep(0.0, 0.12, (vDoorLocalY - uDoorBottom) / uDoorHeight);
          float light = max(mix(0.54, 0.38, uNight) * uDoorFill, mix(0.23, 0.18, uNight) * doorFoot);
          col = max(col, vDoorColor * vec3(1.0, 0.84, 0.70) * light);
        #endif
        // A little reflected color under the canopy keeps deep bark shadows readable.
        float shade = 1.0 - smoothstep(0.0, 0.21, max(col.r, max(col.g, col.b)));
        vec3 bounce = mix(vec3(0.105, 0.057, 0.030), vec3(0.013, 0.015, 0.023), uNight);
        col += uBarkBounce * shade * bounce;
        // the day map stands in for the surface colour here (it's colour x sunlight)
        col += day * pondLight(vWorld, uGlowLevel) * 0.24;
        // Keep amber light saturated as it brightens (also glowing warmly at sunrise and sunset), while cool screens keep their own hue.
        float glowK = max(uNight, uGlowLevel);
        float amber = uWarmGlow * glowK * smoothstep(-0.14, 0.05, col.r - col.b);
        float peak = max(col.r, max(col.g, col.b));
        col = mix(col, peak * vec3(1.0, 0.32, 0.084), amber * 0.90);
        col *= 1.0 + uGlow * (0.08 + glowK * mix(1.14, 0.70, amber)) * (0.94 + 0.06*sin(uTime*2.3 + vWorld.x));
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
