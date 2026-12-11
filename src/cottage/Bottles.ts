import {
  CanvasTexture, Color, ConeGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial,
  PlaneGeometry, ShaderMaterial, SRGBColorSpace, Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import collection from '../../roadmap/64-owned-bottles.json'
import { G } from '../core/globals'
import { bottleLooks, type BottleLook, type BottleShape } from './bottleLooks'
import type { CabinetBottle, Room } from './Room'

const ROW_HEIGHT = [1.7, 1.3, 0.9]
const DEFAULT_LOOK: BottleLook = ['box', '#d6caaf', '#32373a', '', '#f0e6c9', 1, 1]

const rounded = () => new RoundedBoxGeometry(1, 1, 1, 2, 0.105).translate(0, 0.5, 0)
function profile(points: [number, number][]) {
  return new LatheGeometry(points.map(([radius, y]) => new Vector2(radius, y)), 20)
}

function makeShapes() {
  return {
    box: rounded(),
    round: profile([[0, 0], [0.41, 0], [0.48, 0.05], [0.49, 0.83], [0.45, 0.91], [0.25, 0.98], [0, 1]]),
    oval: profile([[0, 0], [0.29, 0], [0.42, 0.07], [0.50, 0.28], [0.48, 0.63], [0.42, 0.79], [0.29, 0.94], [0.16, 0.98], [0, 1]]),
    taper: profile([[0, 0], [0.39, 0], [0.48, 0.04], [0.50, 0.14], [0.44, 0.71], [0.25, 0.96], [0.16, 0.99], [0, 1]]),
    torso: profile([[0, 0], [0.30, 0], [0.38, 0.05], [0.40, 0.17], [0.32, 0.42], [0.35, 0.56], [0.45, 0.72], [0.50, 0.82], [0.46, 0.90], [0.29, 0.96], [0.19, 0.99], [0, 1]]),
  } satisfies Record<BottleShape, ReturnType<typeof rounded> | ReturnType<typeof profile>>
}

interface DisplayBottle {
  group: Group
  material: ShaderMaterial
  marker: Mesh
  floor: number
  markerHeight: number
  glow: number
}

/** Recognizable silhouettes and house colors from the collection's reference photos. */
export class Bottles {
  readonly group = new Group()
  readonly ids = collection.bottles.map((bottle) => String(bottle.fragranticaId))
  private entries = new Map<string, DisplayBottle>()
  private current: string | null = null
  private hovered: string | null = null

  constructor(room: Room) {
    // The old bottle meshes and their small decorative glows are separate from the cabinet.
    // The baked light map can still retain their shadows until the room is re-baked.
    for (const bottle of room.bottles.values()) {
      for (const mesh of bottle.meshes) {
        mesh.visible = false
        const index = room.surfaces.indexOf(mesh)
        if (index !== -1) room.surfaces.splice(index, 1)
      }
    }
    room.bottles.clear()
    room.group.traverse((object) => {
      if (object.name === 'FragranceBottle_Glow') object.visible = false
    })

    const bodies = makeShapes()
    const capBox = rounded()
    const capRound = new CylinderGeometry(0.49, 0.5, 1, 16).translate(0, 0.5, 0)
    const labelGeometry = new PlaneGeometry(1, 1)
    const markerGeometry = new ConeGeometry(0.022, 0.045, 4)
    const markerMaterial = new MeshBasicMaterial({ color: '#e9bc63' })
    const locations = [
      [-0.8, -0.7, -0.6, -0.5, -0.4],
      [-0.24, -0.08, 0.08, 0.24],
      [0.4, 0.5, 0.6, 0.7, 0.8],
    ].flat()

    collection.bottles.forEach((bottle, index) => {
      const id = String(bottle.fragranticaId)
      const row = Math.floor(index / 14)
      const z = -(8.9 + locations[index % 14])
      const [shape, glass, capColor, name, labelColor, widthRef = 1, heightRef = 1] = bottleLooks[id] ?? DEFAULT_LOOK
      const width = 0.075 * widthRef
      const height = 0.16 * heightRef
      const depth = width * (shape === 'round' ? 0.88 : shape === 'box' ? 0.67 : 0.74)
      const capHeight = height * (shape === 'torso' ? 0.085 : 0.24)
      const capWidth = width * (shape === 'torso' ? 0.32 : shape === 'box' ? 0.62 : 0.57)
      const floor = ROW_HEIGHT[row]
      const holder = new Group()
      holder.position.set(0.22, floor, z)
      const material = bottleMaterial(glass, shape)
      const body = new Mesh(bodies[shape], material)
      body.scale.set(depth, height, width)
      const cap = new Mesh(shape === 'box' ? capBox : capRound, bottleMaterial(capColor, 'box'))
      cap.position.y = height - 0.002
      cap.scale.set(capWidth * 0.86, capHeight, capWidth)
      holder.add(body, cap)
      if (name && labelColor && shape !== 'torso') {
        const label = new Mesh(labelGeometry, makeLabel(name, labelColor, glass))
        label.rotation.y = Math.PI * 0.5
        label.position.set(depth * 0.5 + 0.0007, height * 0.49, 0)
        label.scale.set(width * 0.74, height * 0.23, 1)
        holder.add(label)
      }
      const marker = new Mesh(markerGeometry, markerMaterial)
      const markerHeight = height + capHeight + 0.045
      marker.position.y = markerHeight
      marker.rotation.z = Math.PI
      marker.visible = false
      holder.add(marker)
      this.group.add(holder)
      for (const mesh of [body, cap]) {
        mesh.userData.hotspot = 'fragrances'
        mesh.userData.bottleSlot = id
        room.surfaces.push(mesh)
      }
      const entry: CabinetBottle = { slot: id, label: bottle.display, meshes: [body, cap], materials: [material] }
      room.bottles.set(id, entry)
      this.entries.set(id, { group: holder, material, marker, floor, markerHeight, glow: 0 })
    })
    room.group.add(this.group)
  }

  select(id: string | number | null) {
    const next = id === null ? null : String(id)
    if (next !== null && !this.entries.has(next)) return
    this.current = next
  }

  hover(id: string | number | null) {
    const next = id === null ? null : String(id)
    this.hovered = next !== null && this.entries.has(next) ? next : null
  }

  get selectedId() { return this.current }

  /** Return a neighbouring ID for arrow-key navigation. */
  neighbour(id: string | number, direction: 'left' | 'right' | 'up' | 'down') {
    const index = this.ids.indexOf(String(id))
    if (index < 0) return this.ids[0]
    const row = Math.floor(index / 14)
    const column = index % 14
    if (direction === 'left') return this.ids[row * 14 + Math.max(0, column - 1)]
    if (direction === 'right') return this.ids[row * 14 + Math.min(13, column + 1)]
    const nextRow = Math.max(0, Math.min(2, row + (direction === 'up' ? -1 : 1)))
    return this.ids[nextRow * 14 + column]
  }

  update(dt: number, time: number, calm: boolean) {
    const step = calm ? 1 : 1 - Math.exp(-dt * 17)
    for (const [id, entry] of this.entries) {
      const selected = id === this.current
      const target = selected ? 1 : id === this.hovered ? 0.48 : 0
      entry.glow += (target - entry.glow) * step
      entry.material.uniforms.uHover.value = entry.glow
      const lift = selected ? 0.006 : 0
      entry.group.position.y += (entry.floor + lift - entry.group.position.y) * step
      const angle = selected && !calm ? Math.sin(time * 1.15) * 0.12 : 0
      entry.group.rotation.y += (angle - entry.group.rotation.y) * step
      entry.marker.visible = selected
      if (selected) entry.marker.position.y = entry.markerHeight + (calm ? 0 : Math.sin(time * 3.1) * 0.003)
    }
  }
}

function makeLabel(name: string, hex: string, glass: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 46
  const ctx = canvas.getContext('2d')!
  const paper = new Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l
  const bottle = new Color(glass).getHSL({ h: 0, s: 0, l: 0 }).l
  ctx.fillStyle = hex
  ctx.globalAlpha = bottle > 0.4 ? 0.81 : 0.72
  ctx.fillRect(3, 3, 122, 40)
  ctx.globalAlpha = 1
  ctx.strokeStyle = paper > 0.45 ? '#5c5145' : '#f4e8ce'
  ctx.strokeRect(7.5, 7.5, 113, 31)
  ctx.fillStyle = paper > 0.45 ? '#322c25' : '#fdf5de'
  ctx.font = '600 15px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(name, 64, 23, 106)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
}

function bottleMaterial(hex: string, shape: BottleShape) {
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color(hex) }, uNight: G.uNight, uHover: { value: 0 }, uTorso: { value: Number(shape === 'torso') } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal, vView;
      varying vec2 vUv;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-view.xyz);
        vUv = uv;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uNight, uHover, uTorso;
      varying vec3 vNormal, vView;
      varying vec2 vUv;
      void main() {
        vec3 n = normalize(vNormal), eye = normalize(vView);
        float rim = pow(1.0 - abs(dot(n, eye)), 3.0);
        vec3 light = normalize(vec3(-0.48, 0.65, 0.57));
        float key = max(0.0, dot(n, light));
        float glint = pow(max(0.0, dot(n, normalize(eye + light))), 26.0);
        float liquid = 1.0 - smoothstep(0.67, 0.8, vUv.y);
        float stripes = 0.85 + 0.15 * smoothstep(-0.12, 0.12, sin(vUv.y * 57.0));
        vec3 pigment = uColor * mix(1.0, stripes, uTorso);
        vec3 c = pigment * (0.46 + key * 0.44 + liquid * 0.10);
        c *= mix(vec3(1.0), vec3(0.93, 0.79, 0.68), uNight * 0.6);
        c += vec3(0.35, 0.27, 0.15) * glint + vec3(0.11, 0.135, 0.15) * rim;
        c += vec3(0.18, 0.115, 0.04) * uHover * (0.50 + 0.5 * rim);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}
