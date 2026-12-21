import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, DynamicDrawUsage,
  Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Points, Quaternion, Raycaster,
  ShaderMaterial, Sphere, SRGBColorSpace, Vector3, type Camera,
} from 'three'
import type { Experience, System } from '../core/Experience'
import { G } from '../core/globals'
import { ECONOMY, collectibleDay } from '../shared/economy'
import { SAVE_CHANGED_EVENT, act, canEarnStarlights, getSave } from '../shared/save'
import { dailyStarSpots, type IslandStarSpot } from './collectiblesData'

export interface StarPick {
  slot: string
  dist: number
  worldPos: Vector3
}

export interface StarCollectEvent {
  slot: string
  key: string
  amount: number
  screen: { x: number; y: number }
}

interface StarEntry {
  spot: IslandStarSpot
  localBase: Vector3
  phase: number
  collected: boolean
  scale: number
}

interface Spark {
  active: boolean
  pos: Vector3
  vel: Vector3
  age: number
  life: number
  size: number
}

const STAR_PICK_RADIUS = 0.62
const WALK_TOUCH_XZ = 1.35
const WALK_TOUCH_Y = 2.4
const MAX_SPARKS = 20
const MAX_POINTS = 5 + MAX_SPARKS
const DOWN = new Vector3(0, -1, 0)

/** Beveled 4-point starlight matching the top-right currency counter silhouette (`✦`). */
function makeStarlightGeometry(): BufferGeometry {
  const outer = 0.31
  const inner = 0.088
  const depth = 0.082
  const positions: number[] = []
  const normals: number[] = []

  const ring: [number, number][] = []
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4
    const r = i % 2 === 0 ? outer : inner
    ring.push([Math.sin(angle) * r, Math.cos(angle) * r])
  }

  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    positions.push(...a, ...b, ...c)
    normals.push(nx / len, ny / len, nz / len, nx / len, ny / len, nz / len, nx / len, ny / len, nz / len)
  }

  // Build front (+Z) and back (-Z) faceted pyramids joined cleanly at the star waist.
  for (let i = 0; i < 8; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % 8]
    pushTri([0, 0, depth], [a[0], a[1], 0], [b[0], b[1], 0])
    pushTri([0, 0, -depth], [b[0], b[1], 0], [a[0], a[1], 0])
  }

  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geo.computeBoundingSphere()
  return geo
}

/** Crisp static star sprite for the low-quality tier (no per-frame shaders or rotation). */
function makeStaticStarTexture(): CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const c = size / 2
  const glow = ctx.createRadialGradient(c, c, 4, c, c, c * 0.92)
  glow.addColorStop(0, 'rgba(255, 248, 210, 0.95)')
  glow.addColorStop(0.35, 'rgba(255, 214, 96, 0.45)')
  glow.addColorStop(1, 'rgba(255, 198, 60, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, size, size)

  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2
    const r = i % 2 === 0 ? size * 0.36 : size * 0.1
    const x = c + Math.cos(a) * r
    const y = c + Math.sin(a) * r
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = '#ffd966'
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = '#c88618'
  ctx.stroke()

  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2
    const r = i % 2 === 0 ? size * 0.18 : size * 0.055
    const x = c + Math.cos(a) * r
    const y = c + Math.sin(a) * r
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = '#fff9e6'
  ctx.fill()

  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/**
 * Five daily glowing starlights placed around the island (task 106).
 * Uses exactly 2 draw calls on high/medium (1 InstancedMesh + 1 Points for halos & sparkle bursts)
 * and 1 static Points draw call on low tier.
 */
export class IslandStars implements System {
  readonly group = new Group()
  private exp: Experience
  private onCollect: (ev: StarCollectEvent) => void
  private dateKey = ''
  private entries: StarEntry[] = []
  private hoverSlot: string | null = null
  private lastDateCheck = 0
  private low: boolean
  private starMesh: InstancedMesh | null = null
  private starMat: ShaderMaterial | null = null
  private starGlowAttr: InstancedBufferAttribute | null = null
  private points: Points
  private pointPos: Float32Array
  private pointSize: Float32Array
  private pointAlpha: Float32Array
  private pointCol: Float32Array
  private pointMat: ShaderMaterial
  private staticTex: CanvasTexture | null = null
  private sparks: Spark[] = []
  private mat4 = new Matrix4()
  private quat = new Quaternion()
  private up = new Vector3(0, 1, 0)
  private tmpPos = new Vector3()
  private tmpWorld = new Vector3()
  private tmpScale = new Vector3()
  private pickSphere = new Sphere(new Vector3(), STAR_PICK_RADIUS)
  private ray = new Raycaster()
  private hitOut = new Vector3()
  private onSaveBound: () => void
  private disposed = false

  constructor(exp: Experience, onCollect: (ev: StarCollectEvent) => void) {
    this.exp = exp
    this.onCollect = onCollect
    this.low = exp.q.tier === 'low'
    this.group.name = 'IslandStars'

    this.pointPos = new Float32Array(MAX_POINTS * 3)
    this.pointSize = new Float32Array(MAX_POINTS)
    this.pointAlpha = new Float32Array(MAX_POINTS)
    this.pointCol = new Float32Array(MAX_POINTS * 3)

    const pGeo = new BufferGeometry()
    const posAttr = new BufferAttribute(this.pointPos, 3).setUsage(DynamicDrawUsage)
    const sizeAttr = new BufferAttribute(this.pointSize, 1).setUsage(DynamicDrawUsage)
    const alphaAttr = new BufferAttribute(this.pointAlpha, 1).setUsage(DynamicDrawUsage)
    const colAttr = new BufferAttribute(this.pointCol, 3).setUsage(DynamicDrawUsage)
    pGeo.setAttribute('position', posAttr)
    pGeo.setAttribute('aSize', sizeAttr)
    pGeo.setAttribute('aAlpha', alphaAttr)
    pGeo.setAttribute('aColor', colAttr)

    if (this.low) {
      this.staticTex = makeStaticStarTexture()
      this.pointMat = new ShaderMaterial({
        uniforms: {
          uMap: { value: this.staticTex },
          uScale: { value: innerHeight * exp.renderer.getPixelRatio() * 0.5 },
        },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute float aSize, aAlpha;
          attribute vec3 aColor;
          uniform float uScale;
          varying float vAlpha;
          void main() {
            vAlpha = aAlpha;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSize * projectionMatrix[1][1] * uScale / max(-mv.z, 0.1), 0.0, 96.0);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          varying float vAlpha;
          void main() {
            if (vAlpha <= 0.01) discard;
            vec4 tex = texture2D(uMap, gl_PointCoord);
            gl_FragColor = vec4(tex.rgb, tex.a * vAlpha);
            #include <colorspace_fragment>
          }`,
      })
    } else {
      const geo = makeStarlightGeometry()
      const glowArray = new Float32Array(5).fill(1)
      this.starGlowAttr = new InstancedBufferAttribute(glowArray, 1)
      geo.setAttribute('aGlow', this.starGlowAttr)
      this.starMat = new ShaderMaterial({
        uniforms: {
          uNight: G.uNight,
          uSunWarmth: G.uSunWarmth,
          uTime: G.uTime,
        },
        side: DoubleSide,
        vertexShader: /* glsl */ `
          attribute float aGlow;
          uniform float uNight;
          varying vec3 vN, vW;
          varying float vGlow;
          void main() {
            vGlow = aGlow;
            vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vW = w.xyz;
            vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uNight, uSunWarmth;
          varying vec3 vN, vW;
          varying float vGlow;
          void main() {
            vec3 n = normalize(vN);
            vec3 v = normalize(cameraPosition - vW);
            float facing = abs(dot(n, v));
            float rim = pow(clamp(1.0 - facing, 0.0, 1.0), 2.2);
            vec3 core = mix(vec3(1.0, 0.94, 0.62), vec3(1.0, 0.96, 0.78), uNight);
            vec3 edge = mix(vec3(0.96, 0.68, 0.14), vec3(1.0, 0.78, 0.28), max(uNight, uSunWarmth * 0.5));
            vec3 col = mix(edge, core, 0.35 + 0.65 * facing) * mix(1.08, 1.55, uNight);
            col += vec3(1.0, 0.92, 0.66) * rim * mix(0.28, 0.55, uNight);
            col *= (0.75 + 0.45 * vGlow);
            gl_FragColor = vec4(clamp(col, 0.0, 3.2), 1.0);
            #include <colorspace_fragment>
          }`,
      })
      this.starMesh = new InstancedMesh(geo, this.starMat, 5)
      this.starMesh.instanceMatrix.setUsage(DynamicDrawUsage)
      this.starMesh.frustumCulled = false
      this.starMesh.renderOrder = 2
      this.group.add(this.starMesh)

      this.pointMat = new ShaderMaterial({
        uniforms: {
          uScale: { value: innerHeight * exp.renderer.getPixelRatio() * 0.5 },
          uNight: G.uNight,
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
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
            gl_PointSize = clamp(aSize * projectionMatrix[1][1] * uScale / max(-mv.z, 0.1), 0.0, 96.0);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uNight;
          varying float vAlpha;
          varying vec3 vColor;
          void main() {
            vec2 p = gl_PointCoord * 2.0 - 1.0;
            float r = dot(p, p);
            if (r > 1.0 || vAlpha <= 0.005) discard;
            float core = exp(-r * 8.5);
            float halo = exp(-r * 2.6);
            // Tiny crisp 4-point cross glint inside the halo.
            float crossGlint = exp(-abs(p.x) * 9.0 - abs(p.y) * 2.2) + exp(-abs(p.y) * 9.0 - abs(p.x) * 2.2);
            float a = (halo * 0.52 + core * 0.72 + crossGlint * 0.22) * vAlpha * mix(0.75, 1.05, uNight);
            gl_FragColor = vec4(vColor * a, a);
          }`,
      })
    }

    this.points = new Points(pGeo, this.pointMat)
    this.points.frustumCulled = false
    this.points.renderOrder = 3
    this.group.add(this.points)

    this.exp.island.group.add(this.group)
    this.rebuildForDate(collectibleDay(getSave()))

    this.onSaveBound = () => this.syncClaims()
    window.addEventListener(SAVE_CHANGED_EVENT, this.onSaveBound)
  }

  private sampleLocalBase(spot: IslandStarSpot): Vector3 {
    const island = this.exp.island
    island.group.updateMatrixWorld(true)
    const originWorld = island.group.localToWorld(new Vector3(spot.x, 18, spot.z))
    this.ray.set(originWorld, DOWN)
    this.ray.near = 0
    this.ray.far = 36
    const hit = this.ray.intersectObjects(island.walkSurfaces, false)[0]
    if (hit) {
      const local = island.group.worldToLocal(hit.point.clone())
      return new Vector3(spot.x, local.y + spot.hoverY, spot.z)
    }
    return new Vector3(spot.x, 0.8 + spot.hoverY, spot.z)
  }

  private rebuildForDate(date: string) {
    this.dateKey = date
    const spots = dailyStarSpots(date)
    const claims = getSave().claims
    this.entries = spots.map((spot, i) => {
      const key = `star:${spot.slot}:${date}`
      const collected = Object.hasOwn(claims, key)
      return {
        spot,
        localBase: this.sampleLocalBase(spot),
        phase: i * 1.31 + 0.4,
        collected,
        scale: collected ? 0 : 1,
      }
    })
    if (this.hoverSlot && !this.entries.some((e) => e.spot.slot === this.hoverSlot && !e.collected)) {
      this.hoverSlot = null
    }
    this.writeBuffers(G.uTime.value, 0)
  }

  syncClaims() {
    const today = collectibleDay(getSave())
    if (today !== this.dateKey) {
      this.rebuildForDate(today)
      return
    }
    const claims = getSave().claims
    for (const entry of this.entries) {
      const claimed = Object.hasOwn(claims, `star:${entry.spot.slot}:${this.dateKey}`)
      if (claimed !== entry.collected) {
        entry.collected = claimed
        entry.scale = claimed ? 0 : 1
        if (claimed && this.hoverSlot === entry.spot.slot) this.hoverSlot = null
      }
    }
    this.writeBuffers(G.uTime.value, 0)
  }

  setHover(slot: string | null) {
    this.hoverSlot = slot
  }

  /** Test & label helper: world position of an uncollected star by slot. */
  worldPosition(slot: string, out = new Vector3()): Vector3 | null {
    const entry = this.entries.find((e) => e.spot.slot === slot && !e.collected)
    if (!entry) return null
    out.copy(entry.localBase)
    this.exp.island.group.updateMatrixWorld(true)
    return out.applyMatrix4(this.exp.island.group.matrixWorld)
  }

  /** Current day's spots and claimed state (used by labels/QA/tests). */
  snapshot() {
    this.exp.island.group.updateMatrixWorld(true)
    return this.entries.map((entry) => {
      const w = entry.localBase.clone().applyMatrix4(this.exp.island.group.matrixWorld)
      return {
        slot: entry.spot.slot,
        key: `star:${entry.spot.slot}:${this.dateKey}`,
        collected: entry.collected,
        x: entry.localBase.x,
        y: entry.localBase.y,
        z: entry.localBase.z,
        world: { x: w.x, y: w.y, z: w.z },
      }
    })
  }

  /** Ray-sphere pick constrained to `maxDist` so closer buildings/hills always win. */
  pick(raycaster: Raycaster, maxDist = Infinity): StarPick | null {
    if (this.disposed) return null
    this.exp.island.group.updateMatrixWorld(true)
    let best: StarPick | null = null
    for (const entry of this.entries) {
      if (entry.collected) continue
      this.tmpWorld.copy(entry.localBase).applyMatrix4(this.exp.island.group.matrixWorld)
      this.pickSphere.center.copy(this.tmpWorld)
      this.pickSphere.radius = STAR_PICK_RADIUS
      const hit = raycaster.ray.intersectSphere(this.pickSphere, this.hitOut)
      if (!hit) continue
      const dist = raycaster.ray.origin.distanceTo(hit)
      if (dist < maxDist && (!best || dist < best.dist)) {
        best = { slot: entry.spot.slot, dist, worldPos: this.tmpWorld.clone() }
      }
    }
    return best
  }

  /** Walk-mode touch check (island-local avatar coordinates). */
  checkTouch(localAvatarPos: Vector3): boolean {
    if (this.disposed) return false
    for (const entry of this.entries) {
      if (entry.collected) continue
      const dx = entry.localBase.x - localAvatarPos.x
      const dz = entry.localBase.z - localAvatarPos.z
      const dy = Math.abs(entry.localBase.y - localAvatarPos.y)
      if (dy <= WALK_TOUCH_Y && dx * dx + dz * dz <= WALK_TOUCH_XZ * WALK_TOUCH_XZ) {
        return this.collect(entry.spot.slot)
      }
    }
    return false
  }

  /** Claim and pop an uncollected starlight; returns true only if claimed now. Signed out, they're scenery. */
  collect(slot: string): boolean {
    if (!canEarnStarlights()) return false
    this.syncClaims()
    const entry = this.entries.find((e) => e.spot.slot === slot && !e.collected)
    if (!entry) return false
    const key = `star:${entry.spot.slot}:${this.dateKey}`
    const res = act({ type: 'claim', key, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
    if (!res.ok) {
      if (res.error === 'already_claimed') {
        entry.collected = true
        entry.scale = 0
        if (this.hoverSlot === slot) this.hoverSlot = null
        this.writeBuffers(G.uTime.value, 0)
      }
      return false
    }

    const screen = this.project(entry.localBase, this.exp.camera)
    entry.collected = true
    entry.scale = 0
    if (this.hoverSlot === slot) this.hoverSlot = null
    if (!this.low && !this.exp.reducedMotion) this.spawnBurst(entry.localBase)
    this.writeBuffers(G.uTime.value, 0)
    this.onCollect({
      slot,
      key,
      amount: res.delta.starlights ?? ECONOMY.starStarlights,
      screen,
    })
    return true
  }

  private project(localPos: Vector3, camera: Camera): { x: number; y: number } {
    this.exp.island.group.updateMatrixWorld(true)
    const v = localPos.clone().applyMatrix4(this.exp.island.group.matrixWorld).project(camera)
    return {
      x: (v.x * 0.5 + 0.5) * innerWidth,
      y: (-v.y * 0.5 + 0.5) * innerHeight,
    }
  }

  private spawnBurst(origin: Vector3) {
    const colors = [
      [1.0, 0.94, 0.62],
      [1.0, 0.82, 0.34],
      [1.0, 0.98, 0.9],
    ]
    for (let i = 0; i < MAX_SPARKS; i++) {
      const a = (i / MAX_SPARKS) * Math.PI * 2 + Math.random() * 0.35
      const elev = (Math.random() - 0.15) * Math.PI * 0.75
      const speed = 1.6 + Math.random() * 2.2
      const vel = new Vector3(
        Math.cos(a) * Math.cos(elev) * speed,
        Math.sin(elev) * speed + 1.4,
        Math.sin(a) * Math.cos(elev) * speed,
      )
      this.sparks[i] = {
        active: true,
        pos: origin.clone(),
        vel,
        age: 0,
        life: 0.48 + Math.random() * 0.32,
        size: 0.24 + Math.random() * 0.2,
      }
      const c = colors[i % colors.length]
      const pIdx = (5 + i) * 3
      this.pointCol[pIdx] = c[0]
      this.pointCol[pIdx + 1] = c[1]
      this.pointCol[pIdx + 2] = c[2]
    }
  }

  private writeBuffers(t: number, dt: number) {
    const calm = this.exp.reducedMotion
    const glowCol = new Color('#ffda6b')
    let anyVisible = false

    for (let i = 0; i < 5; i++) {
      const entry = this.entries[i]
      if (!entry || entry.collected) {
        this.pointSize[i] = 0
        this.pointAlpha[i] = 0
        if (this.starMesh) {
          this.mat4.makeScale(0, 0, 0)
          this.starMesh.setMatrixAt(i, this.mat4)
        }
        continue
      }
      anyVisible = true
      const hoverBoost = this.hoverSlot === entry.spot.slot ? 1.24 : 1
      const bob = calm || this.low ? 0 : Math.sin(t * 1.9 + entry.phase) * 0.13
      const twinkle = calm || this.low ? 1 : 0.8 + 0.2 * Math.sin(t * 3.1 + entry.phase * 1.7)
      this.tmpPos.set(entry.localBase.x, entry.localBase.y + bob, entry.localBase.z)

      if (this.low) {
        this.pointPos[i * 3] = this.tmpPos.x
        this.pointPos[i * 3 + 1] = this.tmpPos.y
        this.pointPos[i * 3 + 2] = this.tmpPos.z
        this.pointSize[i] = 0.78 * hoverBoost
        this.pointAlpha[i] = 0.96
        this.pointCol[i * 3] = 1
        this.pointCol[i * 3 + 1] = 0.9
        this.pointCol[i * 3 + 2] = 0.5
      } else if (this.starMesh && this.starGlowAttr) {
        const spin = calm ? entry.phase * 0.3 : t * 0.95 + entry.phase
        this.quat.setFromAxisAngle(this.up, spin)
        const s = entry.scale * hoverBoost * (calm ? 1 : 0.96 + 0.06 * twinkle)
        this.tmpScale.setScalar(s)
        this.mat4.compose(this.tmpPos, this.quat, this.tmpScale)
        this.starMesh.setMatrixAt(i, this.mat4)
        this.starGlowAttr.setX(i, twinkle * (this.hoverSlot === entry.spot.slot ? 1.45 : 1))

        this.pointPos[i * 3] = this.tmpPos.x
        this.pointPos[i * 3 + 1] = this.tmpPos.y
        this.pointPos[i * 3 + 2] = this.tmpPos.z
        this.pointSize[i] = 1.05 * s
        this.pointAlpha[i] = 0.78 * twinkle + (this.hoverSlot === entry.spot.slot ? 0.2 : 0)
        this.pointCol[i * 3] = glowCol.r
        this.pointCol[i * 3 + 1] = glowCol.g
        this.pointCol[i * 3 + 2] = glowCol.b
      }
    }

    let anySpark = false
    for (let i = 0; i < MAX_SPARKS; i++) {
      const idx = 5 + i
      const sp = this.sparks[i]
      if (!sp || !sp.active) {
        this.pointSize[idx] = 0
        this.pointAlpha[idx] = 0
        continue
      }
      if (dt > 0) {
        sp.age += dt
        if (sp.age >= sp.life) {
          sp.active = false
          this.pointSize[idx] = 0
          this.pointAlpha[idx] = 0
          continue
        }
        sp.vel.y -= 4.2 * dt
        sp.vel.multiplyScalar(Math.exp(-dt * 2.2))
        sp.pos.addScaledVector(sp.vel, dt)
      }
      anySpark = true
      const k = 1 - sp.age / sp.life
      this.pointPos[idx * 3] = sp.pos.x
      this.pointPos[idx * 3 + 1] = sp.pos.y
      this.pointPos[idx * 3 + 2] = sp.pos.z
      this.pointSize[idx] = sp.size * (0.4 + 0.9 * k)
      this.pointAlpha[idx] = k * k
    }

    if (this.starMesh) {
      this.starMesh.instanceMatrix.needsUpdate = true
      if (this.starGlowAttr) this.starGlowAttr.needsUpdate = true
      this.starMesh.visible = anyVisible
    }
    this.points.visible = anyVisible || anySpark
    this.group.visible = anyVisible || anySpark

    const pGeo = this.points.geometry
    pGeo.attributes.position.needsUpdate = true
    pGeo.attributes.aSize.needsUpdate = true
    pGeo.attributes.aAlpha.needsUpdate = true
    pGeo.attributes.aColor.needsUpdate = true
  }

  update(t: number, dt: number) {
    if (this.disposed) return
    const now = Date.now()
    if (now - this.lastDateCheck > 2000) {
      this.lastDateCheck = now
      const today = collectibleDay(getSave(), now)
      if (today !== this.dateKey) this.rebuildForDate(today)
    }
    this.pointMat.uniforms.uScale.value = innerHeight * this.exp.renderer.getPixelRatio() * 0.5
    this.writeBuffers(t, dt)
  }

  dispose() {
    this.disposed = true
    window.removeEventListener(SAVE_CHANGED_EVENT, this.onSaveBound)
    this.group.removeFromParent()
    this.starMesh?.geometry.dispose()
    this.starMat?.dispose()
    this.points.geometry.dispose()
    this.pointMat.dispose()
    this.staticTex?.dispose()
  }
}
