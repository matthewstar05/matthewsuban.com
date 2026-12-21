import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage,
  Group, IcosahedronGeometry, InstancedMesh, Matrix4, Points, Quaternion, Raycaster,
  ShaderMaterial, Sphere, SRGBColorSpace, Vector2, Vector3, type Camera,
} from 'three'
import type { Experience, System } from '../core/Experience'
import { G } from '../core/globals'
import { ECONOMY, collectibleDay } from '../shared/economy'
import { SAVE_CHANGED_EVENT, act, canEarnStarlights, getSave } from '../shared/save'
import { STARBITS_SCHEDULE } from './collectiblesData'

export interface StarbitsCollectEvent {
  key: string
  amount: number
  screen: { x: number; y: number }
}

interface ScheduleState {
  date: string
  shown: number
  nextAt: number
  /** some of today's passes happened while signed out */
  guest?: boolean
}

interface BitSpec {
  offset: Vector3
  color: Color
  scale: number
  phase: number
  axis: Vector3
  burstVel: Vector3
  burstPos: Vector3
}

interface TrailSpark {
  active: boolean
  pos: Vector3
  vel: Vector3
  color: Color
  age: number
  life: number
  size: number
}

const BIT_COLORS = ['#ffd666', '#6ee2f5', '#ff94c2', '#b89bff', '#7ee8b7', '#ffab76', '#fff5cc']
const BURST_SPARKS = 18
const POINT_COUNT = BIT_COLORS.length + BURST_SPARKS
const PICK_RADIUS = 1.9
const PARKED_POS = new Vector3(-12.5, 8, -7.5)

function readSchedule(today: string, now: number): ScheduleState {
  try {
    const raw = JSON.parse(localStorage.getItem(STARBITS_SCHEDULE.storageKey) ?? 'null')
    if (raw && raw.date === today && typeof raw.shown === 'number' && typeof raw.nextAt === 'number') {
      return { date: today, shown: raw.shown, nextAt: raw.nextAt, guest: raw.guest === true }
    }
  } catch { /* fall back to memory */ }
  return { date: today, shown: 0, nextAt: now + STARBITS_SCHEDULE.firstDelayMs }
}

function writeSchedule(state: ScheduleState) {
  try {
    localStorage.setItem(STARBITS_SCHEDULE.storageKey, JSON.stringify(state))
  } catch { /* memory-only */ }
}

/** Spiky candy-crystal starbit geometry inspired by Mario Galaxy. */
function makeStarbitGeometry(): BufferGeometry {
  const geo = new IcosahedronGeometry(0.36, 0)
  const pos = geo.attributes.position
  const v = new Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const spike = 0.78 + 0.34 * Math.abs(Math.sin(v.x * 9 + v.y * 11 + v.z * 7))
    v.multiplyScalar(spike)
    v.y *= 1.12
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  return geo
}

function makeStaticStarbitTexture(): CanvasTexture {
  const size = 96
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const c = size / 2
  const grad = ctx.createRadialGradient(c, c, 2, c, c, c * 0.9)
  grad.addColorStop(0, 'rgba(255,255,255,0.98)')
  grad.addColorStop(0.55, 'rgba(255,255,255,0.8)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/**
 * Daily cluster of 7 crystalline starbits drifting across the island's upper sky (task 106).
 * Comes back up to 3 times per local day if missed until claimed via `starbits:<date>`.
 * Uses 2 draw calls while visible (0 while hidden); 1 static Points draw call on low tier.
 */
export class SkyStarbits implements System {
  readonly group = new Group()
  private exp: Experience
  private onCollect: (ev: StarbitsCollectEvent) => void
  private low: boolean
  private dateKey = collectibleDay(getSave())
  private schedule: ScheduleState
  private claimed = false
  private mode: 'waiting' | 'drifting' | 'bursting' | 'done' = 'waiting'
  private driftStart = 0
  private lastDateCheck = 0
  private burstAge = 0
  private active = false
  private hover = false
  private center = PARKED_POS.clone()
  private skyNdc = new Vector2(-0.45, 0.48)
  private skyTarget = new Vector2(-0.45, 0.48)
  private skySample = new Vector2()
  private skyPositioned = false
  private nextSkyCheck = 0
  private bits: BitSpec[]
  private sparks: TrailSpark[] = []
  private mesh: InstancedMesh | null = null
  private mat: ShaderMaterial | null = null
  private points: Points
  private pointPos = new Float32Array(POINT_COUNT * 3)
  private pointSize = new Float32Array(POINT_COUNT)
  private pointAlpha = new Float32Array(POINT_COUNT)
  private pointCol = new Float32Array(POINT_COUNT * 3)
  private pointMat: ShaderMaterial
  private staticTex: CanvasTexture | null = null
  private mat4 = new Matrix4()
  private quat = new Quaternion()
  private tmpPos = new Vector3()
  private tmpScale = new Vector3()
  private pickSphere = new Sphere(new Vector3(), PICK_RADIUS)
  private hitOut = new Vector3()
  private onSaveBound: () => void
  private disposed = false
  private lastEntered = false

  constructor(exp: Experience, onCollect: (ev: StarbitsCollectEvent) => void) {
    this.exp = exp
    this.onCollect = onCollect
    this.low = exp.q.tier === 'low'
    this.group.name = 'SkyStarbits'
    this.group.visible = false

    const now = Date.now()
    this.dateKey = collectibleDay(getSave(), now)
    this.schedule = readSchedule(this.dateKey, now)
    this.claimed = Object.hasOwn(getSave().claims, `starbits:${this.dateKey}`)

    const offsets: [number, number, number, number][] = [
      [0, 0.25, 0, 1.15],
      [-0.85, -0.15, 0.35, 0.92],
      [0.88, 0.1, -0.25, 0.96],
      [-0.45, 0.72, -0.3, 0.78],
      [0.48, -0.58, 0.42, 0.85],
      [-1.32, 0.42, -0.15, 0.72],
      [1.24, -0.32, -0.38, 0.76],
    ]
    this.bits = offsets.map(([ox, oy, oz, scale], i) => ({
      offset: new Vector3(ox, oy, oz),
      color: new Color(BIT_COLORS[i]),
      scale,
      phase: i * 0.93,
      axis: new Vector3(Math.cos(i * 1.7), 0.8, Math.sin(i * 1.3)).normalize(),
      burstVel: new Vector3(),
      burstPos: new Vector3(),
    }))

    const pGeo = new BufferGeometry()
    pGeo.setAttribute('position', new BufferAttribute(this.pointPos, 3).setUsage(DynamicDrawUsage))
    pGeo.setAttribute('aSize', new BufferAttribute(this.pointSize, 1).setUsage(DynamicDrawUsage))
    pGeo.setAttribute('aAlpha', new BufferAttribute(this.pointAlpha, 1).setUsage(DynamicDrawUsage))
    pGeo.setAttribute('aColor', new BufferAttribute(this.pointCol, 3).setUsage(DynamicDrawUsage))

    if (this.low) {
      this.staticTex = makeStaticStarbitTexture()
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
          varying vec3 vColor;
          void main() {
            vAlpha = aAlpha;
            vColor = aColor;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSize * projectionMatrix[1][1] * uScale / max(-mv.z, 0.1), 0.0, 64.0);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          varying float vAlpha;
          varying vec3 vColor;
          void main() {
            if (vAlpha <= 0.01) discard;
            vec4 t = texture2D(uMap, gl_PointCoord);
            gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
            #include <colorspace_fragment>
          }`,
      })
    } else {
      const geo = makeStarbitGeometry()
      this.mat = new ShaderMaterial({
        uniforms: { uNight: G.uNight, uHover: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec3 vN, vW, vCol;
          void main() {
            vCol = instanceColor;
            vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vW = w.xyz;
            vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uNight, uHover;
          varying vec3 vN, vW, vCol;
          void main() {
            vec3 n = normalize(vN);
            vec3 v = normalize(cameraPosition - vW);
            vec3 sun = normalize(vec3(0.55, 0.72, 0.42));
            float diff = 0.55 + 0.45 * max(dot(n, sun), 0.0);
            float rim = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 2.0);
            vec3 c = vCol * diff * mix(1.08, 1.48, uNight) + mix(vec3(1.0), vCol, 0.4) * rim * (0.45 + 0.3 * uNight);
            c *= 1.0 + uHover * 0.32;
            gl_FragColor = vec4(clamp(c, 0.0, 3.0), 1.0);
            #include <colorspace_fragment>
          }`,
      })
      this.mesh = new InstancedMesh(geo, this.mat, this.bits.length)
      this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      this.mesh.frustumCulled = false
      this.mesh.renderOrder = 2
      this.bits.forEach((b, i) => this.mesh!.setColorAt(i, b.color))
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
      this.group.add(this.mesh)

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
            gl_PointSize = clamp(aSize * projectionMatrix[1][1] * uScale / max(-mv.z, 0.1), 0.0, 84.0);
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
            float a = (exp(-r * 6.5) * 0.8 + exp(-r * 2.4) * 0.4) * vAlpha * mix(0.65, 1.0, uNight);
            gl_FragColor = vec4(vColor * a, a);
          }`,
      })
    }

    this.points = new Points(pGeo, this.pointMat)
    this.points.frustumCulled = false
    this.points.renderOrder = 3
    this.group.add(this.points)

    this.exp.scene.add(this.group)
    this.onSaveBound = () => this.syncClaims()
    window.addEventListener(SAVE_CHANGED_EVENT, this.onSaveBound)
  }

  /** Activate once the visitor has entered the island (not during the intro loader). */
  setActive(active: boolean) {
    if (this.lastEntered === active) return
    this.lastEntered = active
    this.active = active
    if (active && this.mode === 'waiting' && !this.claimed) {
      const now = Date.now()
      if (this.schedule.shown === 0 && this.schedule.nextAt > now + STARBITS_SCHEDULE.firstDelayMs) {
        this.schedule.nextAt = now + STARBITS_SCHEDULE.firstDelayMs
        writeSchedule(this.schedule)
      }
    }
  }

  setHover(on: boolean) {
    this.hover = on
    if (this.mat) this.mat.uniforms.uHover.value = on ? 1 : 0
  }

  syncClaims() {
    const now = Date.now()
    const today = collectibleDay(getSave(), now)
    if (today !== this.dateKey) {
      this.dateKey = today
      this.schedule = readSchedule(today, now)
      this.claimed = Object.hasOwn(getSave().claims, `starbits:${today}`)
      this.mode = this.claimed ? 'done' : 'waiting'
      this.group.visible = false
      return
    }
    // Clusters that drifted by while signed out don't use up the account's tries.
    if (this.schedule.guest && canEarnStarlights()) {
      this.schedule = { date: today, shown: this.mode === 'drifting' ? 1 : 0, nextAt: now + STARBITS_SCHEDULE.firstDelayMs }
      writeSchedule(this.schedule)
      if (this.mode === 'done') this.mode = 'waiting'
    }
    const nowClaimed = Object.hasOwn(getSave().claims, `starbits:${this.dateKey}`)
    if (nowClaimed && !this.claimed) {
      this.claimed = true
      if (this.mode !== 'bursting') {
        this.mode = 'done'
        this.group.visible = false
      }
    } else if (!nowClaimed && this.claimed) {
      this.claimed = false
      this.mode = 'waiting'
    }
  }

  isVisible(): boolean {
    return this.active && this.mode === 'drifting' && this.group.visible
  }

  worldPosition(out = new Vector3()): Vector3 | null {
    if (!this.isVisible()) return null
    return out.copy(this.center)
  }

  snapshot() {
    return {
      date: this.dateKey,
      key: `starbits:${this.dateKey}`,
      mode: this.mode,
      claimed: this.claimed,
      shown: this.schedule.shown,
      maxAppearances: STARBITS_SCHEDULE.maxAppearances,
      nextAt: this.schedule.nextAt,
      visible: this.isVisible(),
      center: { x: this.center.x, y: this.center.y, z: this.center.z },
    }
  }

  pick(raycaster: Raycaster, maxDist = Infinity): { dist: number; worldPos: Vector3 } | null {
    if (!this.isVisible()) return null
    this.pickSphere.center.copy(this.center)
    this.pickSphere.radius = PICK_RADIUS
    const hit = raycaster.ray.intersectSphere(this.pickSphere, this.hitOut)
    if (!hit) return null
    const dist = raycaster.ray.origin.distanceTo(hit)
    if (dist >= maxDist) return null
    return { dist, worldPos: this.center.clone() }
  }

  collect(): boolean {
    if (!canEarnStarlights()) return false
    this.syncClaims()
    if (!this.isVisible() || this.claimed) return false
    const key = `starbits:${this.dateKey}`
    const res = act({ type: 'claim', key, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
    if (!res.ok) {
      if (res.error === 'already_claimed') {
        this.claimed = true
        this.mode = 'done'
        this.group.visible = false
      }
      return false
    }

    const screen = this.project(this.center, this.exp.camera)
    this.claimed = true
    this.hover = false
    if (this.mat) this.mat.uniforms.uHover.value = 0

    if (this.exp.reducedMotion || this.low) {
      this.mode = 'done'
      this.group.visible = false
    } else {
      this.mode = 'bursting'
      this.group.visible = true
      this.burstAge = 0
      this.spawnBurst()
    }
    this.onCollect({
      key,
      amount: res.delta.starlights ?? ECONOMY.starbitsStarlights,
      screen,
    })
    return true
  }

  private spawnBurst() {
    this.bits.forEach((b, i) => {
      b.burstPos.copy(this.center).add(b.offset)
      const angle = (i / this.bits.length) * Math.PI * 2 + 0.3
      const speed = 3.6 + (i % 3) * 1.15
      b.burstVel.set(
        Math.cos(angle) * speed,
        2.6 + (i % 2) * 1.8,
        Math.sin(angle) * speed,
      )
    })
    this.sparks = Array.from({ length: BURST_SPARKS }, (_, i) => {
      const a = (i / BURST_SPARKS) * Math.PI * 2 + Math.random() * 0.25
      const el = (Math.random() - 0.1) * Math.PI * 0.7
      const sp = 2.8 + Math.random() * 3.4
      return {
        active: true,
        pos: this.center.clone(),
        vel: new Vector3(Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp + 2.2, Math.sin(a) * Math.cos(el) * sp),
        color: this.bits[i % this.bits.length].color.clone(),
        age: 0,
        life: 0.55 + Math.random() * 0.4,
        size: 0.9 + Math.random() * 0.7,
      }
    })
  }

  private project(pos: Vector3, camera: Camera): { x: number; y: number } {
    const v = pos.clone().project(camera)
    return {
      x: (v.x * 0.5 + 0.5) * innerWidth,
      y: (-v.y * 0.5 + 0.5) * innerHeight,
    }
  }

  /** Keep the cluster in open sky as the overview camera moves. */
  private positionInSky(u: number, now: number, dt: number) {
    if (now >= this.nextSkyCheck) {
      this.nextSkyCheck = now + 500
      const desired = -0.55 + u * 1.1
      const candidates = [desired, -0.55, 0.55, -0.3, 0.3, 0]
      let found = false
      for (const y of [0.48, 0.58, 0.38, 0.68]) {
        for (const x of candidates) {
          this.skySample.set(x, y)
          if (this.exp.pick(this.skySample).sky) { found = true; break }
        }
        if (found) break
      }
      if (!found) this.skySample.set(desired, 0.48)
      this.skyTarget.copy(this.skySample)
      if (!this.skyPositioned || !this.exp.pick(this.skyNdc).sky) {
        this.skyNdc.copy(this.skyTarget)
        this.skyPositioned = true
      }
    }
    if (this.exp.reducedMotion) this.skyNdc.copy(this.skyTarget)
    else this.skyNdc.lerp(this.skyTarget, 1 - Math.exp(-dt * 3))
    this.center.set(this.skyNdc.x, this.skyNdc.y, 0.5).unproject(this.exp.camera)
    this.center.sub(this.exp.camera.position).normalize().multiplyScalar(40).add(this.exp.camera.position)
  }

  update(t: number, dt: number) {
    if (this.disposed) return
    const now = Date.now()
    if (now - this.lastDateCheck > 2000) {
      this.lastDateCheck = now
      if (collectibleDay(getSave(), now) !== this.dateKey) this.syncClaims()
    }

    this.pointMat.uniforms.uScale.value = innerHeight * this.exp.renderer.getPixelRatio() * 0.5

    if (this.mode === 'done') {
      this.group.visible = false
      return
    }

    if (this.mode === 'waiting') {
      if (!this.active || this.claimed) {
        this.group.visible = false
        return
      }
      if (this.schedule.shown >= STARBITS_SCHEDULE.maxAppearances) {
        this.mode = 'done'
        this.group.visible = false
        return
      }
      if (now >= this.schedule.nextAt) {
        this.mode = 'drifting'
        this.driftStart = now
        this.schedule.shown += 1
        if (!canEarnStarlights()) this.schedule.guest = true
        this.schedule.nextAt = now + STARBITS_SCHEDULE.driftDurationMs + STARBITS_SCHEDULE.retryDelayMs
        writeSchedule(this.schedule)
      } else {
        this.group.visible = false
        return
      }
    }

    if (this.mode === 'drifting') {
      if (!this.active) {
        this.group.visible = false
        return
      }
      const calm = this.exp.reducedMotion
      if (calm) {
        this.positionInSky(0.5, now, dt)
      } else {
        const elapsed = now - this.driftStart
        const u = elapsed / STARBITS_SCHEDULE.driftDurationMs
        if (u >= 1) {
          this.group.visible = false
          if (this.schedule.shown >= STARBITS_SCHEDULE.maxAppearances) {
            this.mode = 'done'
          } else {
            this.mode = 'waiting'
            this.schedule.nextAt = now + STARBITS_SCHEDULE.retryDelayMs
            writeSchedule(this.schedule)
          }
          return
        }
        this.positionInSky(u, now, dt)
      }

      this.group.visible = true
      const hoverScale = this.hover ? 1.18 : 1
      for (let i = 0; i < this.bits.length; i++) {
        const b = this.bits[i]
        const wobble = calm || this.low ? 0 : Math.sin(t * 2.2 + b.phase) * 0.18
        this.tmpPos.set(
          this.center.x + b.offset.x + (calm || this.low ? 0 : Math.cos(t * 1.4 + b.phase) * 0.1),
          this.center.y + b.offset.y + wobble,
          this.center.z + b.offset.z,
        )
        if (this.mesh) {
          if (calm) this.quat.setFromAxisAngle(b.axis, b.phase)
          else this.quat.setFromAxisAngle(b.axis, t * 1.8 + b.phase)
          this.tmpScale.setScalar(b.scale * hoverScale)
          this.mat4.compose(this.tmpPos, this.quat, this.tmpScale)
          this.mesh.setMatrixAt(i, this.mat4)
        }
        this.pointPos[i * 3] = this.tmpPos.x
        this.pointPos[i * 3 + 1] = this.tmpPos.y
        this.pointPos[i * 3 + 2] = this.tmpPos.z
        this.pointSize[i] = (this.low ? 1.25 : 1.7) * b.scale * hoverScale
        this.pointAlpha[i] = this.low ? 0.96 : 0.72 + (calm ? 0 : 0.18 * Math.sin(t * 4.2 + b.phase))
        this.pointCol[i * 3] = b.color.r
        this.pointCol[i * 3 + 1] = b.color.g
        this.pointCol[i * 3 + 2] = b.color.b
      }
      for (let i = 0; i < BURST_SPARKS; i++) {
        const idx = this.bits.length + i
        this.pointSize[idx] = 0
        this.pointAlpha[idx] = 0
      }
      if (this.mesh) {
        this.mesh.visible = true
        this.mesh.instanceMatrix.needsUpdate = true
      }
      this.points.visible = true
      const g = this.points.geometry
      g.attributes.position.needsUpdate = true
      g.attributes.aSize.needsUpdate = true
      g.attributes.aAlpha.needsUpdate = true
      g.attributes.aColor.needsUpdate = true
      return
    }

    if (this.mode === 'bursting') {
      this.burstAge += dt
      const k = Math.max(0, 1 - this.burstAge / 0.85)
      let alive = this.burstAge < 0.85
      for (let i = 0; i < this.bits.length; i++) {
        const b = this.bits[i]
        b.burstVel.y -= 5.8 * dt
        b.burstPos.addScaledVector(b.burstVel, dt)
        if (this.mesh) {
          this.quat.setFromAxisAngle(b.axis, t * 8.0 + b.phase)
          this.tmpScale.setScalar(b.scale * k * 1.15)
          this.mat4.compose(b.burstPos, this.quat, this.tmpScale)
          this.mesh.setMatrixAt(i, this.mat4)
        }
        this.pointPos[i * 3] = b.burstPos.x
        this.pointPos[i * 3 + 1] = b.burstPos.y
        this.pointPos[i * 3 + 2] = b.burstPos.z
        this.pointSize[i] = 1.9 * k
        this.pointAlpha[i] = k * k
      }
      for (let i = 0; i < BURST_SPARKS; i++) {
        const idx = this.bits.length + i
        const sp = this.sparks[i]
        if (!sp || !sp.active) {
          this.pointSize[idx] = 0
          this.pointAlpha[idx] = 0
          continue
        }
        sp.age += dt
        if (sp.age >= sp.life) {
          sp.active = false
          this.pointSize[idx] = 0
          this.pointAlpha[idx] = 0
          continue
        }
        alive = true
        sp.vel.y -= 4.8 * dt
        sp.vel.multiplyScalar(Math.exp(-dt * 2.1))
        sp.pos.addScaledVector(sp.vel, dt)
        const sk = 1 - sp.age / sp.life
        this.pointPos[idx * 3] = sp.pos.x
        this.pointPos[idx * 3 + 1] = sp.pos.y
        this.pointPos[idx * 3 + 2] = sp.pos.z
        this.pointSize[idx] = sp.size * sk
        this.pointAlpha[idx] = sk * sk
        this.pointCol[idx * 3] = sp.color.r
        this.pointCol[idx * 3 + 1] = sp.color.g
        this.pointCol[idx * 3 + 2] = sp.color.b
      }
      if (!alive) {
        this.mode = 'done'
        this.group.visible = false
        return
      }
      if (this.mesh) this.mesh.instanceMatrix.needsUpdate = true
      const g = this.points.geometry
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
    this.mesh?.geometry.dispose()
    this.mat?.dispose()
    this.points.geometry.dispose()
    this.pointMat.dispose()
    this.staticTex?.dispose()
  }
}
