import {
  Box3, Group, LinearMipmapLinearFilter, type Mesh, type Object3D, ShaderMaterial, SRGBColorSpace, type Texture, Vector3,
} from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { G } from '../core/globals'
import type { ThingId } from './content'
import { weather } from './Scenery'

export interface Thing { id: ThingId; meshes: Mesh[]; materials: ShaderMaterial[]; center: Vector3 }
export interface View { pos: Vector3; look: Vector3 }
export interface CabinetBottle { slot: string; label: string; meshes: Mesh[]; materials: ShaderMaterial[] }

/** The fire's light in the room, shared by every baked material: 0 out, ~1 burning, more just after a poke. */
export const fireLevel = { value: 1 }

/**
 * The baked room (`blender/build_cottage.py`). Every surface samples three light maps from one atlas: the room by day,
 * by night, and the fire's light alone, which is added on top at `fireLevel` so the room flickers with the flames.
 */
export class Room {
  group = new Group()
  things = new Map<ThingId, Thing>()
  bottles = new Map<string, CabinetBottle>()
  view: View = { pos: new Vector3(), look: new Vector3() }
  focus = new Map<ThingId, View>()
  fire = new Vector3()
  purr = new Vector3()
  record: Object3D | null = null
  door: Object3D | null = null
  closetDoors: { left: Object3D | null; right: Object3D | null } = { left: null, right: null }
  embers: Mesh | null = null
  windows: Mesh[] = []
  /** every surface (for picking: so the walls stop a ray before it reaches something behind them) */
  surfaces: Mesh[] = []

  constructor(gltf: GLTF, maps: { day: Texture; night: Texture; fire: Texture }, maxAniso: number) {
    for (const t of Object.values(maps)) {
      t.colorSpace = SRGBColorSpace
      t.flipY = false
      t.anisotropy = Math.min(8, maxAniso)
      t.minFilter = LinearMipmapLinearFilter
    }
    const base = bakedMaterial(maps)
    const root = gltf.scene
    root.updateMatrixWorld(true)
    const wp = (o: Object3D) => o.getWorldPosition(new Vector3())
    const views = new Map<string, View>()
    const viewOf = (k: string) => views.get(k) ?? (views.set(k, { pos: new Vector3(), look: new Vector3() }), views.get(k)!)

    const meshes: Mesh[] = []
    root.traverse((o) => {
      if ((o as Mesh).isMesh) { meshes.push(o as Mesh); return }
      const n = o.name
      if (o === root || o.children.length) return
      if (n === 'View_room') this.view.pos.copy(wp(o))
      else if (n === 'Look_room') this.view.look.copy(wp(o))
      else if (n.startsWith('Focus_')) viewOf(n.slice(6)).pos.copy(wp(o))
      else if (n.startsWith('FocusLook_')) viewOf(n.slice(10)).look.copy(wp(o))
      else if (n === 'Fire') this.fire.copy(wp(o))
      else if (n === 'Purr') this.purr.copy(wp(o))
    })
    for (const [k, v] of views) this.focus.set(k as ThingId, v)

    for (const m of meshes) {
      // a mesh with several materials in Blender arrives as a group of meshes: its extras are on the group
      const holder = m.parent && m.parent !== root && !(m.parent as Mesh).isMesh ? m.parent : m
      const ex = { ...holder.userData, ...m.userData }
      const name = holder.name || m.name
      if (name.startsWith('Windows')) { this.windows.push(m); continue }
      this.surfaces.push(m)
      if (name.startsWith('Embers')) { this.embers = m; m.userData.hotspot = 'fire' }
      if (name === 'Record') this.record = holder
      if (name === 'Door') this.door = holder
      if (name === 'ClosetDoor_L') this.closetDoors.left = holder
      if (name === 'ClosetDoor_R') this.closetDoors.right = holder
      let mat = base
      if (ex.glow || ex.hotspot) {
        mat = base.clone()
        for (const k of ['uDay', 'uNight', 'uFire', 'uNightMix', 'uFireLevel', 'uTime'] as const) mat.uniforms[k] = base.uniforms[k]
        mat.uniforms.uGlow = { value: ex.glow ? 1 : 0 }
        mat.uniforms.uTwinkle = { value: ex.twinkle ? 1 : 0 }
        mat.uniforms.uHover = { value: 0 }
      }
      m.material = mat
      if (typeof ex.bottleSlot === 'string' && typeof ex.bottleLabel === 'string') {
        const slot = ex.bottleSlot
        const bottle = this.bottles.get(slot) ?? { slot, label: ex.bottleLabel, meshes: [], materials: [] }
        bottle.meshes.push(m)
        bottle.materials.push(mat)
        m.userData.bottleSlot = slot
        this.bottles.set(slot, bottle)
      }
      if (ex.hotspot) {
        const id = ex.hotspot as ThingId
        const t = this.things.get(id) ?? { id, meshes: [], materials: [], center: new Vector3() }
        t.meshes.push(m)
        if (!t.materials.includes(mat)) t.materials.push(mat)
        m.userData.hotspot = id
        this.things.set(id, t)
      }
    }
    for (const t of this.things.values()) {
      const v = new Vector3()
      for (const m of t.meshes) { m.geometry.computeBoundingSphere(); t.center.add(m.localToWorld(v.copy(m.geometry.boundingSphere!.center))) }
      t.center.divideScalar(t.meshes.length)
    }
    this.closetDoors.left = repivotDoor(root, this.closetDoors.left, 'max')
    this.closetDoors.right = repivotDoor(root, this.closetDoors.right, 'min')
    this.group.add(root)
  }

  /** hover glow on one thing (or none) */
  hover(id: ThingId | null, bottle?: CabinetBottle) {
    for (const t of this.things.values()) for (const m of t.materials) m.uniforms.uHover.value = !bottle && t.id === id ? 1 : 0
    if (bottle) for (const m of bottle.materials) m.uniforms.uHover.value = 1
  }
}

function repivotDoor(root: Object3D, door: Object3D | null, edge: 'min' | 'max'): Object3D | null {
  if (!door) return null
  root.updateMatrixWorld(true)
  const bb = new Box3().setFromObject(door)
  const center = bb.getCenter(new Vector3())
  const hingeZ = edge === 'max' ? bb.max.z : bb.min.z
  const parent = door.parent ?? root
  const pivot = new Group()
  pivot.position.set(center.x, 0, hingeZ)
  parent.add(pivot)
  pivot.updateMatrixWorld(true)
  pivot.attach(door)
  return pivot
}

function bakedMaterial(maps: { day: Texture; night: Texture; fire: Texture }) {
  return new ShaderMaterial({
    uniforms: {
      uDay: { value: maps.day }, uNight: { value: maps.night }, uFire: { value: maps.fire },
      uNightMix: G.uNight, uFireLevel: fireLevel, uTime: G.uTime, uRain: weather.uRain, uSnow: weather.uSnow,
      uGlow: { value: 0 }, uTwinkle: { value: 0 }, uHover: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
      void main(){
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDay, uNight, uFire;
      uniform float uNightMix, uFireLevel, uTime, uGlow, uTwinkle, uHover, uRain, uSnow;
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
      void main(){
        vec3 day = texture2D(uDay, vUv).rgb;
        vec3 night = texture2D(uNight, vUv).rgb;
        // blend in gamma space, as the island does: a linear blend lets the bright day map swamp the dusk
        vec3 col = mix(sqrt(day), sqrt(night), uNightMix); col *= col;
        // under rain or snow the daylight through the windows is greyer and dimmer (the lamps and fire aren't)
        col *= 1.0 - (uRain * 0.28 + uSnow * 0.14) * (1.0 - uNightMix);
        // the fire's own light, baked alone, flickers on top: a glow by day, the room's main light at night
        col += texture2D(uFire, vUv).rgb * uFireLevel * mix(0.35, 0.8, uNightMix);
        // lamps, candles and screens: lifted over the bloom threshold at night; the string lights twinkle
        float tw = 1.0 - uTwinkle * 0.22 * (0.5 + 0.5 * sin(uTime * 1.9 + vWorld.x * 9.0 + vWorld.z * 7.0));
        col *= 1.0 + uGlow * mix(0.05, 0.45, uNightMix) * tw;
        // hover: a warm lift and a soft rim
        vec3 v = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - abs(dot(normalize(vN), v)), 2.0);
        col += uHover * (vec3(1.0, 0.86, 0.62) * 0.09 + vec3(1.0, 0.9, 0.7) * rim * 0.3);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}
