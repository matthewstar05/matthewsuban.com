import {
  Box3, DataTexture, Group, LinearMipmapLinearFilter, type Mesh, type Object3D, ShaderMaterial, SRGBColorSpace, type Texture,
  Vector3,
} from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { G } from '../core/globals'
import { DISABLED_THINGS, ROOM_IDS, things as thingWords, type RoomId, type ThingId } from './content'
import { weather } from './Scenery'

export interface Thing { id: ThingId; meshes: Mesh[]; materials: ShaderMaterial[]; center: Vector3; room: RoomId }
export interface View { pos: Vector3; look: Vector3 }
export interface CabinetBottle { slot: string; label: string; meshes: Mesh[]; materials: ShaderMaterial[] }
/**
 * a timber frame between two rooms: clicking it goes through to whichever of `rooms` you're not in. Since task 55 a
 * frame never lights up or labels itself (it isn't a thing to pick), but a click on it still walks you through.
 */
export interface Passage { name: string; rooms: [RoomId, RoomId] }

/** A hotspot that answers the pointer: a thing the page has words for and that isn't switched off (task 55). */
const live = (id: unknown): id is ThingId =>
  typeof id === 'string' && Object.hasOwn(thingWords, id) && !DISABLED_THINGS.includes(id as ThingId)
/** where the rigged cat curls up, and which way she faces (three's Y) */
export interface CatSpot { pos: Vector3; yaw: number }

/**
 * The house is an L (blender/lib/cottage_room.py): the living room in the corner at the origin, the studio's arm
 * running out along +x past its threshold at x = `xs`, the apothecary's along -z past z = -`ya`. The build writes
 * both on its `Layout` empty; these are its numbers, until the room has loaded.
 */
const layout = { xs: 6.9, ya: 6.9 }
export const roomAt = (p: Vector3): RoomId => (p.x > layout.xs ? 'studio' : -p.z > layout.ya ? 'apothecary' : 'living')
const isRoom = (k: unknown): k is RoomId => typeof k === 'string' && (ROOM_IDS as readonly string[]).includes(k)

/** The fire's light in the room, shared by every baked material: 0 out, ~1 burning, more just after a poke. */
export const fireLevel = { value: 1 }
/** The Christmas tree's warm light in the room (task 56): 0 until the tree is up, then about 1, breathing. */
export const treeLevel = { value: 0 }

/**
 * The baked room (`blender/build_cottage.py`). Every surface samples four light maps from one atlas: the room by day,
 * by night, the fire's light alone, added on top at `fireLevel` so the room flickers with the flames, and the
 * Christmas tree's warm light alone, added at `treeLevel`.
 */
export class Room {
  group = new Group()
  things = new Map<ThingId, Thing>()
  bottles = new Map<string, CabinetBottle>()
  passages = new Map<string, Passage>()
  /** the whole house, from in front and above */
  view: View = { pos: new Vector3(), look: new Vector3() }
  /** each room, looking into it */
  rooms = new Map<RoomId, View>()
  focus = new Map<ThingId, View>()
  fire = new Vector3()
  purr = new Vector3()
  catSpot: CatSpot | null = null
  /** the chimney's top (for its smoke) and the kettle's spout (for its steam) */
  chimney: Vector3 | null = null
  steam: Vector3 | null = null
  record: Object3D | null = null
  door: Object3D | null = null
  closetDoors: { left: Object3D | null; right: Object3D | null } = { left: null, right: null }
  embers: Mesh | null = null
  windows: Mesh[] = []
  /** every surface (for picking: so the walls stop a ray before it reaches something behind them) */
  surfaces: Mesh[] = []

  private base: ShaderMaterial
  /** black until the tree's own light map arrives (`setTreeMap`) */
  private noTree = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)

  /** `day` and `night` may be the same picture at first: the page loads the other one later (see `setMap`). */
  constructor(gltf: GLTF, maps: { day: Texture; night: Texture; fire: Texture }, private maxAniso: number) {
    for (const t of Object.values(maps)) this.prepare(t)
    this.noTree.needsUpdate = true
    const base = this.base = bakedMaterial({ ...maps, tree: this.noTree })
    const root = gltf.scene
    root.updateMatrixWorld(true)
    const wp = (o: Object3D) => o.getWorldPosition(new Vector3())
    const views = new Map<string, View>()
    const viewOf = (k: string) => views.get(k) ?? (views.set(k, { pos: new Vector3(), look: new Vector3() }), views.get(k)!)
    const roomView = (k: string) => {
      if (!isRoom(k)) return null
      if (!this.rooms.has(k)) this.rooms.set(k, { pos: new Vector3(), look: new Vector3() })
      return this.rooms.get(k)!
    }

    const meshes: Mesh[] = []
    root.traverse((o) => {
      if ((o as Mesh).isMesh) { meshes.push(o as Mesh); return }
      const n = o.name
      if (o === root || o.children.length) return
      if (n === 'View_room') this.view.pos.copy(wp(o))
      else if (n === 'Look_room') this.view.look.copy(wp(o))
      else if (n.startsWith('View_')) roomView(n.slice(5))?.pos.copy(wp(o))
      else if (n.startsWith('Look_')) roomView(n.slice(5))?.look.copy(wp(o))
      else if (n.startsWith('Focus_')) viewOf(n.slice(6)).pos.copy(wp(o))
      else if (n.startsWith('FocusLook_')) viewOf(n.slice(10)).look.copy(wp(o))
      else if (n === 'Fire') this.fire.copy(wp(o))
      else if (n === 'Purr') this.purr.copy(wp(o))
      else if (n === 'CatSpot') this.catSpot = { pos: wp(o), yaw: Number(o.userData.yaw) || 0 }
      else if (n === 'Chimney') this.chimney = wp(o)
      else if (n === 'Steam') this.steam = wp(o)
      else if (n === 'Layout') {
        if (Number.isFinite(o.userData.xs)) layout.xs = o.userData.xs
        if (Number.isFinite(o.userData.ya)) layout.ya = o.userData.ya
      }
    })
    for (const [k, v] of views) this.focus.set(k as ThingId, v)

    for (const m of meshes) {
      // a mesh with several materials in Blender arrives as a group of meshes: its extras are on the group
      const holder = m.parent && m.parent !== root && !(m.parent as Mesh).isMesh ? m.parent : m
      const ex = { ...holder.userData, ...m.userData }
      const name = holder.name || m.name
      // a switched-off thing (or one this page has no words for) is just part of the room: no hotspot, no hover
      if (ex.hotspot && !live(ex.hotspot)) { delete ex.hotspot; delete m.userData.hotspot; delete holder.userData.hotspot }
      if (name.startsWith('Windows')) { this.windows.push(m); continue }
      this.surfaces.push(m)
      if (name.startsWith('Embers')) { this.embers = m; if (live('fire')) m.userData.hotspot = 'fire' }
      if (name === 'Record') this.record = holder
      if (name === 'Door') this.door = holder
      if (name === 'ClosetDoor_L') this.closetDoors.left = holder
      if (name === 'ClosetDoor_R') this.closetDoors.right = holder
      let mat = base
      if (ex.glow || ex.hotspot) {
        mat = base.clone()
        for (const k of ['uDay', 'uNight', 'uFire', 'uTree', 'uNightMix', 'uFireLevel', 'uTreeLevel', 'uTime', 'uRain', 'uSnow'] as const) {
          mat.uniforms[k] = base.uniforms[k]
        }
        mat.uniforms.uGlow = { value: ex.glow ? 1 : 0 }
        mat.uniforms.uTwinkle = { value: ex.twinkle ? 1 : 0 }
        mat.uniforms.uHover = { value: 0 }
        // the cabinet's doors swing out of the light they were baked in: keep their backs from going black
        mat.uniforms.uDoorFill = { value: name.startsWith('ClosetDoor_') ? 1 : 0 }
      }
      m.material = mat
      const ends = typeof ex.passage === 'string' ? ex.passage.split('|') : []
      if (ends.length === 2 && isRoom(ends[0]) && isRoom(ends[1])) {
        m.userData.passage = name
        if (!this.passages.has(name)) this.passages.set(name, { name, rooms: [ends[0], ends[1]] })
      }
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
        const t = this.things.get(id) ?? { id, meshes: [], materials: [], center: new Vector3(), room: 'living' as RoomId }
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
      t.room = roomAt(t.center)
    }
    // the cabinet's doors arrive with their origins at their centres: hang each on a pivot at its outer edge (the
    // left door's hinge is at its -z edge, the right door's at its +z edge), so they swing out like doors
    this.closetDoors.left = hang(root, this.closetDoors.left, 'min')
    this.closetDoors.right = hang(root, this.closetDoors.right, 'max')
    this.group.add(root)
  }

  private prepare(t: Texture) {
    t.colorSpace = SRGBColorSpace
    t.flipY = false
    t.anisotropy = Math.min(8, this.maxAniso)
    t.minFilter = LinearMipmapLinearFilter
  }

  /**
   * Swap in a light map that arrived after the room was shown (the other time of day, or a sharper one). Every baked
   * material shares these two uniforms, so one assignment relights the whole room; the old picture is freed unless
   * the other slot still uses it.
   */
  setMap(kind: 'day' | 'night', t: Texture) {
    this.prepare(t)
    const u = this.base.uniforms[kind === 'day' ? 'uDay' : 'uNight']
    const other = this.base.uniforms[kind === 'day' ? 'uNight' : 'uDay'].value as Texture
    const old = u.value as Texture
    u.value = t
    if (old !== t && old !== other) old.dispose()
  }

  /** the Christmas tree's light, baked alone like the fire's; added at `treeLevel` */
  setTreeMap(t: Texture) {
    this.prepare(t)
    this.base.uniforms.uTree.value = t
  }

  /** hover glow on one thing or one bottle (or none) */
  hover(id: ThingId | null, bottle?: CabinetBottle) {
    for (const t of this.things.values()) for (const m of t.materials) m.uniforms.uHover.value = !bottle && t.id === id ? 1 : 0
    if (bottle) for (const m of bottle.materials) m.uniforms.uHover.value = 1
  }
}

/** Re-parent a door under a pivot on its hinge edge (in z) and return the pivot, which is what turns. */
function hang(root: Object3D, door: Object3D | null, edge: 'min' | 'max'): Object3D | null {
  if (!door) return null
  root.updateMatrixWorld(true)
  const box = new Box3().setFromObject(door)
  const pivot = new Group()
  pivot.name = `${door.name}_Hinge`
  pivot.position.set((box.min.x + box.max.x) / 2, 0, edge === 'min' ? box.min.z : box.max.z)
  ;(door.parent ?? root).add(pivot)
  pivot.updateMatrixWorld(true)
  pivot.attach(door)
  return pivot
}

function bakedMaterial(maps: { day: Texture; night: Texture; fire: Texture; tree: Texture }) {
  return new ShaderMaterial({
    uniforms: {
      uDay: { value: maps.day }, uNight: { value: maps.night }, uFire: { value: maps.fire }, uTree: { value: maps.tree },
      uNightMix: G.uNight, uFireLevel: fireLevel, uTreeLevel: treeLevel, uTime: G.uTime, uRain: weather.uRain,
      uSnow: weather.uSnow,
      uGlow: { value: 0 }, uTwinkle: { value: 0 }, uHover: { value: 0 }, uDoorFill: { value: 0 },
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
      uniform sampler2D uDay, uNight, uFire, uTree;
      uniform float uNightMix, uFireLevel, uTreeLevel, uTime, uGlow, uTwinkle, uHover, uRain, uSnow, uDoorFill;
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
        // the Christmas tree's warm (~2700 K) light, baked alone too: a soft glow by day, a pool of warmth at night.
        // A soft knee keeps the skirt right under the bulbs from burning white while the room's share comes up.
        vec3 treeLight = texture2D(uTree, vUv).rgb;
        col += treeLight / (1.0 + 0.7 * treeLight) * uTreeLevel * mix(0.7, 1.45, uNightMix);
        // lamps, candles and screens: lifted over the bloom threshold at night; the string lights twinkle
        float tw = 1.0 - uTwinkle * 0.22 * (0.5 + 0.5 * sin(uTime * 1.9 + vWorld.x * 9.0 + vWorld.z * 7.0));
        col *= 1.0 + uGlow * mix(0.05, 0.45, uNightMix) * tw;
        // The doors swing away from their baked closed position; keep their shadowed backs readable.
        col = max(col, uDoorFill * vec3(0.16, 0.075, 0.035));
        // hover: a warm lift and a soft rim
        vec3 v = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - abs(dot(normalize(vN), v)), 2.0);
        col += uHover * (vec3(1.0, 0.86, 0.62) * 0.09 + vec3(1.0, 0.9, 0.7) * rim * 0.3);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}
