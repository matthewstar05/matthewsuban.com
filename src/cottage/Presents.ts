import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, Mesh,
  Points, ShaderMaterial, TorusGeometry, Vector3, type Camera,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { G } from '../core/globals'
import { ECONOMY, collectibleDay, type PresentSlot } from '../shared/economy'
import { SAVE_CHANGED_EVENT, act, canEarnStarlights, getSave } from '../shared/save'
import { TREE_PRESENTS, presentsVisible, type TreePresentSpec } from '../world/collectiblesData'
import { fireLevel, treeLevel } from './Room'

export interface PresentOpenEvent {
  slot: PresentSlot
  key: string
  amount: number
  screen: { x: number; y: number }
}

interface ConfettiPiece {
  active: boolean
  pos: Vector3
  vel: Vector3
  age: number
  life: number
  size: number
  color: Color
}

interface PresentNode {
  spec: TreePresentSpec
  root: Group
  lidGroup: Group
  meshes: Mesh[]
  materials: ShaderMaterial[]
  opened: boolean
  openAnim: number // 0 closed, 1 resting ajar
  animating: boolean
  baseLidPos: Vector3
}

const CONFETTI_COUNT = 26
const CONFETTI_COLORS = ['#ffd257', '#ff7b89', '#7ee8b7', '#89c2ff', '#f7f1e3', '#c89bfa'].map((h) => new Color(h))

/**
 * Room-matched shader for code-built presents under the Christmas tree (task 106).
 * Follows the exact day/night, fire, and tree lighting terms from `Tree.ts` with clamped output
 * so zero white bloom flashes occur on thin ribbons or bow edges.
 */
function makeGiftMaterial(hex: string, fire: Vector3, low: boolean, shimmer = false): ShaderMaterial {
  const base = new Color(hex)
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Vector3(base.r, base.g, base.b) },
      uNight: G.uNight,
      uTime: G.uTime,
      uFireLevel: fireLevel,
      uTreeLevel: treeLevel,
      uFire: { value: fire.clone() },
      uHover: { value: 0 },
      uShimmer: { value: shimmer && !low ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW, vN;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uFire;
      uniform float uNight, uTime, uFireLevel, uTreeLevel, uHover, uShimmer;
      varying vec3 vW, vN;
      void main() {
        vec3 n = normalize(vN);
        float up = n.y * 0.5 + 0.5;
        vec3 day = mix(vec3(0.55, 0.48, 0.42), vec3(1.02, 0.96, 0.88), up);
        vec3 night = mix(vec3(0.14, 0.10, 0.09), vec3(0.32, 0.25, 0.28), up);
        vec3 back = normalize(vec3(-0.6, 0.35, 0.72));
        night += vec3(0.5, 0.3, 0.17) * max(dot(n, back) * 0.6 + 0.4, 0.0) * 0.32;
        vec3 light = mix(day, night, uNight);

        vec3 toF = uFire - vW;
        float dF = length(toF);
        float wrapF = max(dot(n, toF / max(dF, 0.001)) * 0.6 + 0.4, 0.0);
        light += vec3(1.0, 0.5, 0.22) * uFireLevel * wrapF * 2.0 / (1.0 + dF * dF * 0.12) * mix(0.35, 0.8, uNight);

        // Warm pool from the Christmas tree overhead.
        light += vec3(1.0, 0.82, 0.52) * uTreeLevel * (0.2 + 0.22 * up) * mix(0.28, 0.68, uNight);

        vec3 col = uColor * light;
        float pulse = uShimmer * (0.5 + 0.5 * sin(uTime * 2.4 + vW.x * 5.0));
        col += vec3(1.0, 0.88, 0.56) * pulse * mix(0.06, 0.13, uNight);

        vec3 v = normalize(cameraPosition - vW);
        float rim = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 2.2);
        col += uHover * (vec3(1.0, 0.88, 0.64) * 0.11 + vec3(1.0, 0.92, 0.72) * rim * 0.36);

        gl_FragColor = vec4(clamp(col, 0.0, 3.2), 1.0);
        #include <colorspace_fragment>
      }`,
  })
}

/**
 * Four wrapped presents sitting around the front rim of the Christmas tree skirt (task 106).
 * Each opens once per local day, popping its lid & ribbon aside with a confetti burst.
 */
export class Presents {
  readonly group = new Group()
  readonly pickMeshes: Mesh[] = []
  private nodes: PresentNode[] = []
  private dateKey = ''
  private low: boolean
  private calm: boolean
  private onOpen: (ev: PresentOpenEvent) => void
  private confetti: ConfettiPiece[] = []
  private confettiPoints: Points
  private cPos = new Float32Array(CONFETTI_COUNT * 3)
  private cSize = new Float32Array(CONFETTI_COUNT)
  private cAlpha = new Float32Array(CONFETTI_COUNT)
  private cCol = new Float32Array(CONFETTI_COUNT * 3)
  private cMat: ShaderMaterial
  private lastDateCheck = 0
  private onSaveBound: () => void
  private disposed = false

  constructor(opts: {
    low: boolean
    calm: boolean
    fire: Vector3
    onOpen: (ev: PresentOpenEvent) => void
  }) {
    this.low = opts.low
    this.calm = opts.calm
    this.onOpen = opts.onOpen
    this.group.name = 'TreePresents'

    for (const spec of TREE_PRESENTS) {
      const node = this.buildPresent(spec, opts.fire)
      this.nodes.push(node)
      this.group.add(node.root)
      this.pickMeshes.push(...node.meshes)
    }

    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(this.cPos, 3).setUsage(DynamicDrawUsage))
    geo.setAttribute('aSize', new BufferAttribute(this.cSize, 1).setUsage(DynamicDrawUsage))
    geo.setAttribute('aAlpha', new BufferAttribute(this.cAlpha, 1).setUsage(DynamicDrawUsage))
    geo.setAttribute('aColor', new BufferAttribute(this.cCol, 3).setUsage(DynamicDrawUsage))
    this.cMat = new ShaderMaterial({
      uniforms: { uScale: { value: innerHeight * 0.5 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aSize, aAlpha;
        attribute vec3 aColor;
        uniform float uScale;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vAlpha = aAlpha;
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * projectionMatrix[1][1] * uScale / max(-mv.z, 0.1), 0.0, 22.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 p = gl_PointCoord - 0.5;
          if (max(abs(p.x), abs(p.y)) > 0.48) discard;
          gl_FragColor = vec4(vColor, vAlpha);
          #include <colorspace_fragment>
        }`,
    })
    this.confettiPoints = new Points(geo, this.cMat)
    this.confettiPoints.frustumCulled = false
    this.confettiPoints.renderOrder = 4
    this.group.add(this.confettiPoints)

    this.group.visible = presentsVisible()
    this.syncClaims()

    this.onSaveBound = () => this.syncClaims()
    window.addEventListener(SAVE_CHANGED_EVENT, this.onSaveBound)
  }

  private buildPresent(spec: TreePresentSpec, fire: Vector3): PresentNode {
    const root = new Group()
    root.name = `Present_${spec.slot}`
    root.position.set(spec.x, 0.002, spec.z)
    root.rotation.y = (spec.yawDeg * Math.PI) / 180

    const paperMat = makeGiftMaterial(spec.paper, fire, this.low || this.calm, true)
    const lidMat = makeGiftMaterial(spec.lid, fire, this.low || this.calm, true)
    const ribbonMat = makeGiftMaterial(spec.ribbon, fire, this.low, false)
    const insideMat = makeGiftMaterial(spec.inside, fire, this.low, false)
    const materials = [paperMat, lidMat, ribbonMat, insideMat]
    const meshes: Mesh[] = []

    const add = (parent: Group, geo: BufferGeometry, mat: ShaderMaterial, x: number, y: number, z: number) => {
      const m = new Mesh(geo, mat)
      m.position.set(x, y, z)
      m.userData.presentSlot = spec.slot
      parent.add(m)
      meshes.push(m)
      return m
    }

    const { w, h, d } = spec
    const t = 0.014
    const bodyH = h * 0.84
    const lidH = h * 0.24
    const lidOver = 0.012
    const ribW = 0.026
    const ribT = 0.006

    // Hollow base box (floor + 4 walls + inner lining) so popping the lid reveals a real interior.
    add(root, new BoxGeometry(w, t, d), paperMat, 0, t / 2, 0)
    add(root, new BoxGeometry(w, bodyH, t), paperMat, 0, bodyH / 2, d / 2 - t / 2)
    add(root, new BoxGeometry(w, bodyH, t), paperMat, 0, bodyH / 2, -d / 2 + t / 2)
    add(root, new BoxGeometry(t, bodyH, d - t * 2), paperMat, w / 2 - t / 2, bodyH / 2, 0)
    add(root, new BoxGeometry(t, bodyH, d - t * 2), paperMat, -w / 2 + t / 2, bodyH / 2, 0)
    add(root, new BoxGeometry(w - t * 2.1, t * 0.8, d - t * 2.1), insideMat, 0, bodyH * 0.56, 0)

    // Cross ribbons hugging the sides of the box (offset cleanly outside to avoid z-fighting).
    add(root, new BoxGeometry(ribW, bodyH, ribT), ribbonMat, 0, bodyH / 2, d / 2 + ribT / 2)
    add(root, new BoxGeometry(ribW, bodyH, ribT), ribbonMat, 0, bodyH / 2, -d / 2 - ribT / 2)
    add(root, new BoxGeometry(ribT, bodyH, ribW), ribbonMat, w / 2 + ribT / 2, bodyH / 2, 0)
    add(root, new BoxGeometry(ribT, bodyH, ribW), ribbonMat, -w / 2 - ribT / 2, bodyH / 2, 0)

    // Removable lid group (pivots up, twists, and settles ajar beside the box when opened).
    const lidGroup = new Group()
    const baseLidPos = new Vector3(0, bodyH - lidH * 0.28, 0)
    lidGroup.position.copy(baseLidPos)
    const lw = w + lidOver * 2
    const ld = d + lidOver * 2
    add(lidGroup, new BoxGeometry(lw, lidH, ld), lidMat, 0, lidH / 2, 0)
    // Two non-overlapping top ribbon strips + skirt strips.
    add(lidGroup, new BoxGeometry(ribW, ribT, ld + ribT * 2), ribbonMat, 0, lidH + ribT / 2, 0)
    const halfSpan = (lw - ribW) / 2
    add(lidGroup, new BoxGeometry(halfSpan, ribT, ribW), ribbonMat, -(ribW + halfSpan) / 2, lidH + ribT / 2, 0)
    add(lidGroup, new BoxGeometry(halfSpan, ribT, ribW), ribbonMat, (ribW + halfSpan) / 2, lidH + ribT / 2, 0)
    add(lidGroup, new BoxGeometry(ribW, lidH, ribT), ribbonMat, 0, lidH / 2, ld / 2 + ribT / 2)
    add(lidGroup, new BoxGeometry(ribW, lidH, ribT), ribbonMat, 0, lidH / 2, -ld / 2 - ribT / 2)
    add(lidGroup, new BoxGeometry(ribT, lidH, ribW), ribbonMat, lw / 2 + ribT / 2, lidH / 2, 0)
    add(lidGroup, new BoxGeometry(ribT, lidH, ribW), ribbonMat, -lw / 2 - ribT / 2, lidH / 2, 0)

    // Ribbon bow loops (simpler box knot on low tier).
    if (this.low) {
      add(lidGroup, new BoxGeometry(0.055, 0.025, 0.032), ribbonMat, 0, lidH + 0.018, 0)
    } else {
      const loopGeo = new TorusGeometry(0.024, 0.0085, 6, 12)
      const leftLoop = add(lidGroup, loopGeo, ribbonMat, -0.025, lidH + 0.026, 0)
      leftLoop.rotation.set(0.25, 0.35, 0.52)
      const rightLoop = add(lidGroup, loopGeo, ribbonMat, 0.025, lidH + 0.026, 0)
      rightLoop.rotation.set(-0.2, -0.3, -0.52)
      add(lidGroup, new BoxGeometry(0.022, 0.022, 0.022), ribbonMat, 0, lidH + 0.018, 0)
    }

    // Each rigid part needs only one mesh per wrapping material.
    const parts = meshes.splice(0)
    for (const part of [root, lidGroup]) {
      for (const material of materials) {
        const batch = parts.filter((m) => m.parent === part && m.material === material)
        if (!batch.length) continue
        const geometries = batch.map((m) => {
          m.updateMatrix()
          m.removeFromParent()
          return m.geometry.clone().applyMatrix4(m.matrix)
        })
        const merged = mergeGeometries(geometries)
        for (const geometry of geometries) geometry.dispose()
        add(part, merged, material, 0, 0, 0)
      }
    }
    for (const geometry of new Set(parts.map((m) => m.geometry))) geometry.dispose()
    root.add(lidGroup)
    return {
      spec,
      root,
      lidGroup,
      meshes,
      materials,
      opened: false,
      openAnim: 0,
      animating: false,
      baseLidPos,
    }
  }

  resize(heightPx: number) {
    this.cMat.uniforms.uScale.value = heightPx * 0.5
  }

  hover(slot: PresentSlot | null) {
    for (const node of this.nodes) {
      const active = slot === node.spec.slot && !node.opened
      for (const m of node.materials) m.uniforms.uHover.value = active ? 1 : 0
    }
  }

  isOpened(slot: PresentSlot): boolean {
    const node = this.nodes.find((n) => n.spec.slot === slot)
    return Boolean(node?.opened)
  }

  /** Signed out, the presents are part of the scenery. */
  canOpen(slot: PresentSlot): boolean {
    return canEarnStarlights() && this.group.visible && !this.isOpened(slot)
  }

  syncClaims() {
    const save = getSave()
    const today = collectibleDay(save)
    this.dateKey = today
    this.group.visible = presentsVisible()
    const claims = save.claims
    for (const node of this.nodes) {
      const key = `present:${node.spec.slot}:${today}`
      const claimed = Object.hasOwn(claims, key)
      if (claimed !== node.opened) {
        node.opened = claimed
        if (claimed && !node.animating) {
          node.openAnim = 1
          this.applyLidPose(node, 1)
        } else if (!claimed) {
          node.animating = false
          node.openAnim = 0
          this.applyLidPose(node, 0)
        }
        for (const m of node.materials) {
          if (m.uniforms.uShimmer && (m === node.materials[0] || m === node.materials[1])) {
            m.uniforms.uShimmer.value = !claimed && !this.low && !this.calm ? 1 : 0
          }
          if (claimed) m.uniforms.uHover.value = 0
        }
      } else if (claimed && !node.animating && node.openAnim !== 1) {
        node.openAnim = 1
        this.applyLidPose(node, 1)
      }
    }
  }

  snapshot() {
    this.group.updateMatrixWorld(true)
    return this.nodes.map((n) => ({
      slot: n.spec.slot,
      key: `present:${n.spec.slot}:${this.dateKey}`,
      opened: n.opened,
      visible: this.group.visible,
      world: { x: n.spec.x, y: n.spec.h / 2, z: n.spec.z },
    }))
  }

  open(slot: PresentSlot, camera: Camera): boolean {
    this.syncClaims()
    const node = this.nodes.find((n) => n.spec.slot === slot)
    if (!node || !this.canOpen(slot)) return false
    const key = `present:${slot}:${this.dateKey}`
    const res = act({ type: 'claim', key, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
    if (!res.ok) {
      if (res.error === 'already_claimed') this.syncClaims()
      return false
    }

    node.opened = true
    for (const m of node.materials) {
      if (m.uniforms.uShimmer) m.uniforms.uShimmer.value = 0
      m.uniforms.uHover.value = 0
    }
    if (this.calm) {
      node.openAnim = 1
      node.animating = false
      this.applyLidPose(node, 1)
    } else {
      node.openAnim = 0
      node.animating = true
      if (!this.low) this.spawnConfetti(node)
    }

    const pos = new Vector3(node.spec.x, node.spec.h + 0.08, node.spec.z).project(camera)
    const screen = {
      x: (pos.x * 0.5 + 0.5) * innerWidth,
      y: (-pos.y * 0.5 + 0.5) * innerHeight,
    }
    this.onOpen({ slot, key, amount: res.delta.starlights ?? ECONOMY.presentStarlights, screen })
    return true
  }

  private applyLidPose(node: PresentNode, p: number) {
    const { w, d, h } = node.spec
    if (p <= 0) {
      node.lidGroup.position.copy(node.baseLidPos)
      node.lidGroup.rotation.set(0, 0, 0)
      return
    }
    // Arc up cleanly off the top, twist slightly, and settle beside the box.
    const lift = Math.sin(Math.min(1, p) * Math.PI) * 0.24
    const rest = Math.pow(p, 1.4)
    node.lidGroup.position.set(
      node.baseLidPos.x + rest * (w * 0.42),
      node.baseLidPos.y * (1 - rest) + 0.015 * rest + lift + (1 - rest) * h * 0.02,
      node.baseLidPos.z + rest * (d * 0.46),
    )
    node.lidGroup.rotation.set(rest * 0.26, rest * 0.55, -rest * 0.48)
  }

  private spawnConfetti(node: PresentNode) {
    const origin = new Vector3(node.spec.x, node.spec.h * 0.9, node.spec.z)
    this.confetti = Array.from({ length: CONFETTI_COUNT }, (_, i) => {
      const a = (i / CONFETTI_COUNT) * Math.PI * 2 + Math.random() * 0.35
      const speed = 0.5 + Math.random() * 1.1
      return {
        active: true,
        pos: origin.clone(),
        vel: new Vector3(Math.cos(a) * speed, 1.5 + Math.random() * 1.4, Math.sin(a) * speed),
        age: 0,
        life: 0.9 + Math.random() * 0.7,
        size: 0.14 + Math.random() * 0.08,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      }
    })
  }

  update(dt: number) {
    if (this.disposed) return
    const now = Date.now()
    if (now - this.lastDateCheck > 2000) {
      this.lastDateCheck = now
      const today = collectibleDay(getSave(), now)
      if (today !== this.dateKey) this.syncClaims()
    }

    for (const node of this.nodes) {
      if (!node.animating) continue
      node.openAnim = Math.min(1, node.openAnim + dt * 1.75)
      this.applyLidPose(node, node.openAnim)
      if (node.openAnim >= 1) node.animating = false
    }

    let any = false
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const c = this.confetti[i]
      if (!c || !c.active) {
        this.cSize[i] = 0
        this.cAlpha[i] = 0
        continue
      }
      c.age += dt
      if (c.age >= c.life || c.pos.y < 0.01) {
        c.active = false
        this.cSize[i] = 0
        this.cAlpha[i] = 0
        continue
      }
      any = true
      c.vel.y -= 3.6 * dt
      c.vel.multiplyScalar(Math.exp(-dt * 1.8))
      c.pos.addScaledVector(c.vel, dt)
      if (c.pos.y < 0.015) c.pos.y = 0.015
      const k = 1 - c.age / c.life
      this.cPos[i * 3] = c.pos.x
      this.cPos[i * 3 + 1] = c.pos.y
      this.cPos[i * 3 + 2] = c.pos.z
      this.cSize[i] = c.size * (0.6 + 0.6 * k)
      this.cAlpha[i] = Math.min(1, k * 2.2)
      this.cCol[i * 3] = c.color.r
      this.cCol[i * 3 + 1] = c.color.g
      this.cCol[i * 3 + 2] = c.color.b
    }
    this.confettiPoints.visible = any
    if (any) {
      const g = this.confettiPoints.geometry
      g.attributes.position.needsUpdate = true
      g.attributes.aSize.needsUpdate = true
      g.attributes.aAlpha.needsUpdate = true
      g.attributes.aColor.needsUpdate = true
    }
  }

  dispose() {
    this.disposed = true
    window.removeEventListener(SAVE_CHANGED_EVENT, this.onSaveBound)
    this.group.removeFromParent()
    for (const node of this.nodes) {
      for (const m of node.meshes) m.geometry.dispose()
      for (const mat of node.materials) mat.dispose()
    }
    this.confettiPoints.geometry.dispose()
    this.cMat.dispose()
  }
}
