import {
  Box3, BoxGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, Group, LineBasicMaterial,
  LineSegments, Matrix3, MathUtils, Mesh, MeshBasicMaterial, Ray, Raycaster, ShaderMaterial, SphereGeometry, TorusGeometry,
  Vector2, Vector3, WireframeGeometry, type Object3D,
} from 'three'
import type { Ambient } from '../audio/Ambient'
import type { Experience } from '../core/Experience'
import { G } from '../core/globals'
import { fogPars } from '../shaders/common'
import type { Collider } from './Island'
import { WalkCat } from './WalkCat'

export interface WalkLabels {
  forId(id: string): { title: string; hint: string }
}

const CAPSULE_R = 0.34
const WALK_SPEED = 3.1
const SPRINT_SPEED = 5.5
const GRAVITY = 19
const HOP_VEL = 5.4
const MAX_STEP_UP = 0.45
const MIN_SLOPE_Y = 0.58 // ~54 deg
const DOWN = new Vector3(0, -1, 0)
const CAMERA_OFFSETS = [[0, 0], [-0.12, 0], [0.12, 0], [0, -0.1], [0, 0.1]] as const
const CAMERA_MARGIN = 0.25
const CAMERA_HOLD_S = 0.22
const CAMERA_RECOVER_MPS = 5.5

export interface WalkCameraDebug {
  chosen: number
  surface: number
  surfaceHit: string
  collider: number
  colliderHit: string
  target: number
  arm: number
  hold: number
  winner: string
}

/**
 * Third-person exploration mode (task 43a): walk the island with capsule-vs-shape collisions,
 * step-up and slope limits, grass parting at your feet, falling off the rim into the clouds,
 * and drifting softly back down onto the plaza.
 *
 * A small wisp stands in while the ginger cat loads.
 */
export class WalkMode {
  active = false
  readonly avatar = new Group()
  private shadow: Mesh
  private body: Group
  private exp: Experience
  private audio: Ambient
  private labels: WalkLabels
  private onInteract: (id: string) => void
  private onExit: () => void

  private pos = new Vector3()
  private velY = 0
  private grounded = true
  private avatarYaw = 0
  private camYaw = 0
  private camPitch = 0.34
  private camDist = 4.9
  private camRoll = 0
  private stride = 0
  private phase: 'walk' | 'fall' | 'fade' | 'drift' = 'walk'
  private fadeTimer = 0
  private nearId: string | null = null

  private keys = new Set<string>()
  private joy = new Vector2()
  private lookDrag: { id: number; x: number; y: number } | null = null
  private joyTouchId: number | null = null
  private ray = new Raycaster()
  private inv = new Vector3()
  private groundNormal = new Vector3()
  private groundMatrix = new Matrix3()
  private cameraRay = new Ray()
  private cameraBounds = new Box3()
  private cameraHit = new Vector3()
  private spawn = new Vector3(2.2, 0.5, 2.0)

  private ui: HTMLElement
  private fadeEl: HTMLElement
  private actBtn: HTMLButtonElement
  private actText: HTMLElement
  private announcement: HTMLElement
  private exitBtn: HTMLButtonElement
  private padEl: HTMLElement
  private knobEl: HTMLElement
  private disposed = false
  private cat: WalkCat | null = null
  private catLoading = false
  private lastYaw = 0
  /** the wisp shrinking away while the cat grows in, once she has loaded */
  private swapFrom: Object3D | null = null
  private swapT = 1
  private speed = 0
  private lookAt = new Vector3()
  private cameraArm = 4.9
  private cameraHold = 0
  private camDebug: WalkCameraDebug = {
    chosen: 4.9, surface: 4.9, surfaceHit: '', collider: 4.9, colliderHit: '',
    target: 4.9, arm: 4.9, hold: 0, winner: 'none',
  }
  private debugEl: HTMLElement | null = null
  private visualY = 0
  private debug: Group | undefined

  constructor(opts: {
    exp: Experience
    audio: Ambient
    labels: WalkLabels
    onInteract: (id: string) => void
    onExit: () => void
  }) {
    this.exp = opts.exp
    this.audio = opts.audio
    this.labels = opts.labels
    this.onInteract = opts.onInteract
    this.onExit = opts.onExit

    // Stylized traveler-wisp placeholder proxy (replaced cleanly by task 43b avatar)
    this.body = buildPlaceholderProxy()
    this.shadow = buildShadowDisc()
    this.avatar.add(this.body)
    this.avatar.visible = false
    this.shadow.visible = false
    this.exp.island.group.add(this.avatar, this.shadow)
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('walkdebug')) this.addDebugOverlay()

    this.ui = document.querySelector('#walk-ui')!
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('walkdebug')) {
      this.debugEl = document.createElement('pre')
      this.debugEl.className = 'walk-debug'
      this.debugEl.setAttribute('aria-hidden', 'true')
      this.ui.append(this.debugEl)
    }
    this.fadeEl = document.querySelector('#walk-fade')!
    this.actBtn = this.ui.querySelector('[data-walk-act]')!
    this.actText = this.ui.querySelector('.walk-act-label')!
    this.ui.append(this.actBtn)
    this.actBtn.classList.add('walk-target')
    this.announcement = document.createElement('span')
    this.announcement.className = 'walk-announcement'
    this.announcement.setAttribute('aria-live', 'polite')
    this.ui.append(this.announcement)
    this.exitBtn = this.ui.querySelector('[data-walk-exit]')!
    this.padEl = this.ui.querySelector('#walk-pad')!
    this.knobEl = this.ui.querySelector('#walk-knob')!

    this.bindEvents()
  }

  /** Find initial spawn beside the plaza signpost on solid walkable surface. */
  private computeSpawn() {
    const sign = this.exp.island.slots.get('map')
    const sx = (sign?.position.x ?? 1.2) + 0.9, sz = (sign?.position.z ?? 1.2) - 0.95
    const hit = this.sampleGround(sx, 14, sz, 22)
    this.spawn.set(sx, hit ? hit.y : 0.4, sz)
  }

  enter() {
    if (this.active || this.disposed) return
    this.active = true
    this.phase = 'walk'
    this.velY = 0
    this.grounded = true
    this.camRoll = 0
    this.camDist = 4.9
    this.cameraArm = 4.9
    this.cameraHold = 0
    this.camPitch = 0.34
    this.camYaw = 0.72
    this.keys.clear()
    this.joy.set(0, 0)
    this.computeSpawn()
    this.pos.copy(this.spawn)
    this.visualY = this.pos.y
    this.avatarYaw = Math.PI + this.camYaw

    this.exp.walkActive = true
    this.exp.idleCap = false
    this.exp.setView(null)
    this.exp.controls.enabled = false
    this.exp.island.settle(true, true)
    this.exp.walkPointer = this.pos.clone()

    this.avatar.visible = true
    if (this.debug) this.debug.visible = true
    void this.loadCat()
    this.shadow.visible = true
    this.updateVisuals(0)
    document.body.classList.add('walking')
    this.ui.classList.remove('hidden')
    this.fadeEl.classList.remove('open')
    this.snapCamera()
  }

  private async loadCat() {
    if (this.cat || this.catLoading) return
    this.catLoading = true
    try {
      const cat = await WalkCat.load(this.exp, this.audio)
      if (this.disposed) return
      this.swapFrom = this.body
      this.swapT = this.exp.reducedMotion ? 1 : 0
      this.body = new Group()
      this.body.add(cat.root)
      this.avatar.add(this.body)
      this.cat = cat
      this.updateVisuals(0)
    } catch (error) {
      console.warn('Could not load walking cat', error)
    } finally {
      this.catLoading = false
    }
  }

  exit(returnToOverview = true) {
    if (!this.active) return
    this.active = false
    this.keys.clear()
    this.joy.set(0, 0)
    this.lookDrag = null
    this.joyTouchId = null
    if (document.pointerLockElement === this.exp.canvas) document.exitPointerLock?.()

    this.exp.walkActive = false
    this.exp.walkPointer = null
    this.exp.idleCap = true
    if (!returnToOverview && !this.exp.tweening) this.exp.controls.enabled = true
    this.exp.camera.rotation.order = 'YXZ'
    this.exp.camera.up.set(0, 1, 0)
    this.avatar.visible = false
    if (this.debug) this.debug.visible = false
    this.shadow.visible = false
    this.fadeEl.classList.remove('open')
    this.ui.classList.add('hidden')
    document.body.classList.remove('walking')
    this.setNear(null)

    if (returnToOverview) this.exp.flyTo(null)
  }

  /** Test hook & diagnostics: returns walker position, ground state, phase, and nearest hotspot. */
  state() {
    return {
      active: this.active,
      phase: this.phase,
      grounded: this.grounded,
      x: Number(this.pos.x.toFixed(3)),
      y: Number(this.pos.y.toFixed(3)),
      z: Number(this.pos.z.toFixed(3)),
      yaw: Number(this.avatarYaw.toFixed(3)),
      near: this.nearId,
      camDist: Number(this.camDist.toFixed(3)),
      cameraArm: Number(this.cameraArm.toFixed(3)),
    }
  }

  /** Test hook & `?walkdebug` readout: per-limiter camera distance and winning blocker. */
  cameraDebug(): WalkCameraDebug {
    return { ...this.camDebug }
  }

  /** Position and orient walker deterministically (for QA / tests). */
  warp(x: number, z: number) {
    const g = this.sampleGround(x, 14, z, 22)
    this.pos.set(x, g ? g.y : this.pos.y, z)
    this.visualY = this.pos.y
    this.velY = 0
    this.grounded = !!g
    this.phase = 'walk'
    this.updateVisuals(0)
    this.snapCamera()
  }

  update(t: number, dt: number) {
    if (!this.active) return
    const steps = Math.max(1, Math.ceil(Math.min(dt, 0.05) * SPRINT_SPEED / 0.12))
    const h = Math.min(dt, 0.05) / steps
    const fromX = this.pos.x, fromZ = this.pos.z
    for (let i = 0; i < steps; i++) this.stepPhysics(h)
    this.speed = dt > 0 ? Math.hypot(this.pos.x - fromX, this.pos.z - fromZ) / Math.min(dt, 0.05) : 0
    this.visualY = this.exp.reducedMotion || this.phase !== 'walk'
      ? this.pos.y : MathUtils.damp(this.visualY, this.pos.y, 22, dt)
    this.updateVisuals(t, dt)
    this.updateCamera(dt)
    this.updateNearby()
    this.positionTarget()
    this.exp.island.setHover(this.nearId, null, this.nearId ? 1 : 0)
    if (this.exp.walkPointer) this.exp.walkPointer.copy(this.pos)
  }

  private stepPhysics(dt: number) {
    if (this.phase === 'fade') {
      this.fadeTimer += dt
      if (this.fadeTimer >= (this.exp.reducedMotion ? 0.22 : 0.42)) {
        this.pos.set(this.spawn.x, this.exp.reducedMotion ? this.spawn.y : 22.5, this.spawn.z)
        this.visualY = this.pos.y
        this.velY = this.exp.reducedMotion ? 0 : -5.6
        this.grounded = this.exp.reducedMotion
        this.camRoll = 0
        this.camPitch = 0.34
        this.fadeEl.classList.remove('open')
        this.phase = this.exp.reducedMotion ? 'walk' : 'drift'
      }
      return
    }

    let ix = this.joy.x, iz = this.joy.y
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1
    const mag = Math.hypot(ix, iz)
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.joy.length() > 0.92
    const speed = this.phase === 'fall' ? 1.8 : sprint ? SPRINT_SPEED : WALK_SPEED

    let mx = 0, mz = 0
    if (mag > 0.06) {
      const len = Math.min(1, mag)
      const nx = (ix / mag) * len, nz = (iz / mag) * len
      const cs = Math.cos(this.camYaw), sn = Math.sin(this.camYaw)
      // forward on screen (nz < 0) moves along (-sn, -cs)
      mx = (nx * cs + nz * sn) * speed
      mz = (-nx * sn + nz * cs) * speed
      const wantYaw = Math.atan2(-mx, -mz)
      const diff = Math.atan2(Math.sin(wantYaw - this.avatarYaw), Math.cos(wantYaw - this.avatarYaw))
      this.avatarYaw += diff * Math.min(1, dt * 14)
    }

    const oldX = this.pos.x, oldY = this.pos.y, oldZ = this.pos.z
    let nx = oldX + mx * dt
    let nz = oldZ + mz * dt
    ;[nx, nz] = this.resolveCollisions(nx, nz, oldY)

    if (this.phase === 'walk') {
      let g = this.sampleGround(nx, oldY, nz)
      if (this.grounded && g && isUphillBarrier(g, oldY)) {
        const { nx: normalX, nz: normalZ } = g
        const horizontalNormalSq = normalX * normalX + normalZ * normalZ
        const intoSlope = (nx - oldX) * normalX + (nz - oldZ) * normalZ
        if (horizontalNormalSq > 0.001 && intoSlope < 0) {
          const projection = intoSlope / horizontalNormalSq
          ;[nx, nz] = this.resolveCollisions(nx - projection * normalX, nz - projection * normalZ, oldY)
          g = this.sampleGround(nx, oldY, nz)
        }
        if (g && isUphillBarrier(g, oldY)) {
          nx = oldX
          nz = oldZ
          g = this.sampleGround(nx, oldY, nz)
        }
      }
      if (g && this.velY <= 0 && oldY <= g.y + (this.grounded ? 0.45 : 0.16)) {
        this.pos.set(nx, g.y, nz)
        this.velY = 0
        this.grounded = true
        const stepDist = Math.hypot(nx - oldX, nz - oldZ)
        this.stride += stepDist
        // the cat steps in time with her own feet (WalkCat); the wisp every 0.78 m
        if (this.stride >= 0.78 && !this.cat) {
          this.stride = 0
          this.audio.walk('step')
        }
      } else {
        this.grounded = false
        this.velY -= GRAVITY * dt
        this.pos.set(nx, oldY + this.velY * dt, nz)
        if (g && this.velY <= 0 && this.pos.y <= g.y) {
          this.pos.y = g.y
          this.velY = 0
          this.grounded = true
        }
        // Fallen off the island rim or past the tip of the pier
        if ((!g && this.pos.y < -1.3) || this.pos.y < -4.2) {
          this.phase = 'fall'
          this.fadeTimer = 0
        }
      }
    } else if (this.phase === 'fall') {
      this.velY -= GRAVITY * 0.85 * dt
      this.pos.set(nx, oldY + this.velY * dt, nz)
      if (!this.exp.reducedMotion) {
        this.camPitch = Math.min(1.25, this.camPitch + dt * 0.72)
        this.camRoll = Math.sin(Math.min(1, Math.abs(this.pos.y + 1.3) / 9) * Math.PI * 0.5) * 0.14
      }
      const cutoff = this.exp.reducedMotion ? -2.2 : -11.5
      if (this.pos.y < cutoff) {
        this.phase = 'fade'
        this.fadeTimer = 0
        this.fadeEl.classList.add('open')
      }
    } else if (this.phase === 'drift') {
      // Soft cloud-cushioned parachute descent above the plaza
      this.velY = Math.max(-6.4, this.velY - 3.5 * dt)
      this.pos.set(nx, oldY + this.velY * dt, nz)
      const g = this.sampleGround(nx, this.pos.y, nz)
      if (g && this.pos.y <= g.y) {
        this.pos.y = g.y
        this.velY = 0
        this.grounded = true
        this.phase = 'walk'
        this.audio.walk('land')
      }
    }
  }

  /** Horizontal capsule collision sliding against exported `Col_*` cylinders and oriented boxes. */
  private resolveCollisions(x: number, z: number, y: number): [number, number] {
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.exp.island.colliders) {
        if (c.kind === 'floor' || y > c.topY + 0.05) continue
        if (c.kind === 'cyl') {
          const dx = x - c.pos.x, dz = z - c.pos.z
          const min = c.radius + CAPSULE_R
          const d2 = dx * dx + dz * dz
          if (d2 >= min * min) continue
          if (d2 < 1e-8) { x += min; continue }
          const d = Math.sqrt(d2), push = (min - d) / d
          x += dx * push; z += dz * push
        } else {
          ;[x, z] = pushOutObb(x, z, c, CAPSULE_R)
        }
      }
    }
    return [x, z]
  }

  /** Highest walkable ground/pier/dock surface under `(x, y, z)`, with slope normal. */
  private sampleGround(x: number, y: number, z: number, far = 4.6) {
    const islandY = this.exp.island.group.position.y
    this.inv.set(x, y + 0.85 + islandY, z)
    this.ray.set(this.inv, DOWN)
    this.ray.near = 0
    this.ray.far = far
    const hits = this.ray.intersectObjects(this.exp.island.walkSurfaces, false)
    let bestY = -Infinity
    const normal = this.groundNormal.set(0, 1, 0)
    if (hits.length > 0) {
      const h = hits[0]
      bestY = h.point.y - islandY
      if (h.face) normal.copy(h.face.normal).applyNormalMatrix(this.groundMatrix.getNormalMatrix(h.object.matrixWorld))
    }
    for (const c of this.exp.island.colliders) {
      if (c.kind !== 'floor') continue
      if (y + 0.6 < c.topY || y - 1.5 > c.topY) continue
      const dx = x - c.pos.x, dz = z - c.pos.z
      const lx = dx * c.dirX[0] + dz * c.dirX[1]
      const lz = dx * c.dirZ[0] + dz * c.dirZ[1]
      if (Math.abs(lx) <= c.halfX && Math.abs(lz) <= c.halfZ && c.topY > bestY) {
        bestY = c.topY
        normal.set(0, 1, 0)
      }
    }
    return bestY > -Infinity ? { y: bestY, nx: normal.x, ny: normal.y, nz: normal.z } : null
  }

  private snapCamera() {
    this.updateCamera(1)
  }

  private updateCamera(dt: number) {
    const islandY = this.exp.island.group.position.y
    const head = new Vector3(this.pos.x, this.visualY + islandY + 0.92, this.pos.z)
    const dir = new Vector3(
      Math.sin(this.camYaw) * Math.cos(this.camPitch),
      Math.sin(this.camPitch),
      Math.cos(this.camYaw) * Math.cos(this.camPitch),
    )
    let dist = this.camDist
    let surfaceDist = dist, surfaceHit = ''
    let colDist = dist, colHit = ''
    if (this.phase === 'walk') {
      this.ray.set(head, dir)
      this.ray.near = 0.4
      this.ray.far = dist + 0.3
      const hit = this.ray.intersectObjects(this.exp.island.walkSurfaces, false)[0]
      if (hit && hit.distance - 0.3 < dist) {
        surfaceDist = Math.max(1.2, hit.distance - 0.3)
        surfaceHit = hit.object.name || hit.object.parent?.name || 'walkSurface'
        dist = surfaceDist
      }
      const cleared = this.clearCameraArm(head, dir, islandY, dist)
      colDist = cleared.dist
      colHit = cleared.hit
      dist = colDist
    }
    if (dt >= 0.99 || this.exp.reducedMotion) {
      this.cameraArm = dist
      this.cameraHold = 0
    } else if (dist < this.cameraArm) {
      if (this.cameraArm - dist > 0.08) this.cameraHold = CAMERA_HOLD_S
      this.cameraArm += (dist - this.cameraArm) * Math.min(1, dt * 12)
    } else if (dist > this.cameraArm + 0.02) {
      this.cameraHold = Math.max(0, this.cameraHold - dt)
      if (!this.cameraHold) this.cameraArm = Math.min(dist, this.cameraArm + dt * CAMERA_RECOVER_MPS)
    }
    const winner = colHit ? `col:${colHit}` : surfaceHit ? `surface:${surfaceHit}` : 'none'
    this.camDebug = {
      chosen: Number(this.camDist.toFixed(2)),
      surface: Number(surfaceDist.toFixed(2)),
      surfaceHit,
      collider: Number(colDist.toFixed(2)),
      colliderHit: colHit,
      target: Number(dist.toFixed(2)),
      arm: Number(this.cameraArm.toFixed(2)),
      hold: Number(this.cameraHold.toFixed(2)),
      winner,
    }
    if (this.debugEl) {
      const d = this.camDebug
      this.debugEl.textContent =
        `cam chosen ${d.chosen.toFixed(2)}m · arm ${d.arm.toFixed(2)}m · target ${d.target.toFixed(2)}m · hold ${d.hold.toFixed(2)}s\n` +
        `surface ${d.surface.toFixed(2)}m (${d.surfaceHit || 'clear'})\n` +
        `collider ${d.collider.toFixed(2)}m (${d.colliderHit || 'clear'})\n` +
        `winner: ${d.winner}`
    }
    const want = head.clone().addScaledVector(dir, this.cameraArm)
    // pulled in close by something behind: aim lower, at the cat's middle, so it doesn't slip under the frame
    head.y -= 0.45 * MathUtils.smoothstep(2.6 - this.cameraArm, 0, 1.85)
    this.exp.camera.position.copy(want)
    this.exp.controls.target.copy(head)
    this.exp.camera.lookAt(head)
    if (Math.abs(this.camRoll) > 0.001) this.exp.camera.rotateZ(this.camRoll)
  }

  private clearCameraArm(head: Vector3, dir: Vector3, islandY: number, dist: number) {
    const rightX = Math.cos(this.camYaw), rightZ = -Math.sin(this.camYaw)
    const ray = this.cameraRay, box = this.cameraBounds
    let hitName = ''
    for (const collider of this.exp.island.colliders) {
      if (!blocksCamera(collider) || head.y - islandY - 0.1 > collider.topY) continue
      const dx = head.x - collider.pos.x, dz = head.z - collider.pos.z
      const broadRadius = (collider.kind === 'cyl' ? collider.radius : Math.hypot(collider.halfX, collider.halfZ)) + dist + 0.4
      if (dx * dx + dz * dz > broadRadius * broadRadius) continue
      const height = collider.topY - collider.pos.y
      if (collider.kind === 'cyl') {
        for (const [horizontal, vertical] of CAMERA_OFFSETS) {
          const ox = dx + rightX * horizontal, oz = dz + rightZ * horizontal
          const oy = head.y - islandY - collider.pos.y + vertical
          const distance = intersectVerticalCylinder(ox, oy, oz, dir.x, dir.y, dir.z, collider.radius, height)
          if (distance === null) continue
          const clamped = Math.max(0.75, distance - CAMERA_MARGIN)
          if (clamped < dist) { dist = clamped; hitName = collider.name }
        }
        continue
      }
      box.min.set(-collider.halfX, 0, -collider.halfZ)
      box.max.set(collider.halfX, height, collider.halfZ)
      const [xx, xz] = collider.dirX
      const [zx, zz] = collider.dirZ
      ray.direction.set(dir.x * xx + dir.z * xz, dir.y, dir.x * zx + dir.z * zz)
      for (const [horizontal, vertical] of CAMERA_OFFSETS) {
        const x = dx + rightX * horizontal, z = dz + rightZ * horizontal
        ray.origin.set(x * xx + z * xz, head.y - islandY - collider.pos.y + vertical, x * zx + z * zz)
        const hit = ray.intersectBox(box, this.cameraHit)
        if (!hit || box.containsPoint(ray.origin)) continue
        const clamped = Math.max(0.75, ray.origin.distanceTo(hit) - CAMERA_MARGIN)
        if (clamped < dist) { dist = clamped; hitName = collider.name }
      }
    }
    return { dist, hit: hitName }
  }

  private addDebugOverlay() {
    const island = this.exp.island
    const overlay = new Group()
    overlay.name = 'Walk colliders'
    overlay.visible = false
    const propLine = new LineBasicMaterial({ color: '#ffb36d' })
    const floorLine = new LineBasicMaterial({ color: '#79d9ff' })
    for (const collider of island.colliders) {
      const floor = collider.kind === 'floor'
      const height = (collider.topY - collider.pos.y) * (floor ? 2 : 1)
      const shape = collider.kind === 'cyl' ? new CylinderGeometry(collider.radius, collider.radius, height, 12, 1)
        : new BoxGeometry(collider.halfX * 2, height, collider.halfZ * 2)
      const lines = new LineSegments(new WireframeGeometry(shape), floor ? floorLine : propLine)
      shape.dispose()
      lines.position.copy(collider.pos)
      if (!floor) lines.position.y += height / 2
      if (collider.kind !== 'cyl') lines.rotation.y = Math.atan2(-collider.dirX[1], collider.dirX[0])
      overlay.add(lines)
    }
    island.group.updateWorldMatrix(true, true)
    const worldToIsland = island.group.matrixWorld.clone().invert()
    const groundTint = new MeshBasicMaterial({ color: '#50d5a6', transparent: true, opacity: 0.28,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    for (const surface of island.walkSurfaces) {
      const tint = new Mesh(surface.geometry, groundTint)
      tint.matrixAutoUpdate = false
      tint.matrix.multiplyMatrices(worldToIsland, surface.matrixWorld)
      overlay.add(tint)
    }
    const capsule = new CapsuleGeometry(CAPSULE_R, 0.26, 4, 10)
    const capsuleLines = new LineSegments(new WireframeGeometry(capsule), floorLine)
    capsule.dispose()
    capsuleLines.position.y = 0.47
    this.avatar.add(capsuleLines)
    island.group.add(overlay)
    this.debug = overlay
  }

  private updateVisuals(t: number, dt = 0) {
    this.avatar.position.copy(this.pos)
    this.avatar.position.y = this.visualY
    this.avatar.rotation.set(0, this.avatarYaw, 0)
    const drift = this.phase === 'drift' ? Math.sin(t * 6) * 0.05 : 0
    const g = this.sampleGround(this.pos.x, this.pos.y, this.pos.z)
    if (this.cat) {
      // the cat's clips carry her bounce and lean (see WalkCat); she pitches with the slope she stands on, so both
      // pairs of paws meet it
      this.body.position.y = drift
      let pitch = 0
      if (g && this.grounded && this.phase === 'walk') {
        const ahead = -(g.nx * -Math.sin(this.avatarYaw) + g.nz * -Math.cos(this.avatarYaw))
        pitch = MathUtils.clamp(Math.atan2(ahead, g.ny), -0.3, 0.3)
      }
      this.body.rotation.x = dt > 0 ? MathUtils.damp(this.body.rotation.x, pitch, 8, dt) : pitch
      if (this.swapFrom) {
        this.swapT = Math.min(1, this.swapT + dt / 0.45)
        const k = 1 - (1 - this.swapT) ** 3
        this.swapFrom.scale.setScalar(1 - k)
        this.cat.root.scale.setScalar(MathUtils.lerp(0.5, 1, k))
        if (this.swapT >= 1) {
          this.avatar.remove(this.swapFrom)
          this.swapFrom = null
        }
      }
      const turned = Math.atan2(Math.sin(this.avatarYaw - this.lastYaw), Math.cos(this.avatarYaw - this.lastYaw))
      this.cat.update(dt, {
        speed: this.speed,
        turn: dt > 0 ? turned / dt : 0,
        grounded: this.grounded && this.phase === 'walk',
        velY: this.velY,
        falling: this.phase === 'fall' || this.phase === 'drift',
        look: this.nearId ? this.targetPosition(this.nearId, this.lookAt) : null,
      })
    } else {
      // the wisp that stands in while she loads
      const moving = this.phase === 'walk' && this.grounded && this.speed > 0.25
      const bob = moving ? Math.abs(Math.sin(t * 11)) * 0.07 : Math.sin(t * 2.3) * 0.012
      const tilt = moving ? 0.14 : this.phase === 'fall' ? -0.35 : 0
      this.body.position.y = bob + drift
      this.body.rotation.x += (tilt - this.body.rotation.x) * 0.2
    }
    this.lastYaw = this.avatarYaw

    if (g && this.pos.y >= g.y - 0.1) {
      const clearance = Math.max(0, this.pos.y - g.y)
      const fade = Math.max(0, 1 - clearance / 3.5)
      this.shadow.visible = fade > 0.03
      this.shadow.position.set(this.pos.x, g.y + 0.025, this.pos.z)
      // under the cat, an oval as long as she is, turned with her
      const size = MathUtils.lerp(0.65, 1.0, fade)
      this.shadow.rotation.z = this.avatarYaw
      this.shadow.scale.set(size * (this.cat ? 0.62 : 1), size * (this.cat ? 1.02 : 1), 1)
      ;(this.shadow.material as MeshBasicMaterial).opacity = 0.34 * fade
    } else {
      this.shadow.visible = false
    }
  }

  private updateNearby() {
    if (this.phase !== 'walk') { this.setNear(null); return }
    let bestId: string | null = null, bestD = Infinity, currentScore = Infinity
    const hPos = new Vector3()
    for (const [id, h] of this.exp.island.hotspots) {
      const slot = this.exp.island.slots.get(id)
      if (id === 'door' && slot) {
        slot.getWorldPosition(hPos)
        this.exp.island.group.worldToLocal(hPos)
      }
      else if (h.center.lengthSq() > 0.001) hPos.copy(h.center)
      else if (h.meshes[0]) h.meshes[0].getWorldPosition(hPos).sub(this.exp.island.group.position)
      else continue
      const d = Math.hypot(hPos.x - this.pos.x, hPos.z - this.pos.z)
      const dy = Math.abs(hPos.y - this.pos.y)
      if (dy > 2.4 || d > 2.75) continue
      // Prefer sub-objects (`door`, `writing`, `guitar`, `viola`, `windmill`) over large parent buildings
      const score = (h.group || id === 'door') ? d - 0.55 : d
      if (id === this.nearId) currentScore = score
      if (bestId === null || score < bestD) { bestD = score; bestId = id }
    }
    if (this.nearId && currentScore < Infinity && bestD > currentScore - 0.4) bestId = this.nearId
    this.setNear(bestId)
  }

  private setNear(id: string | null) {
    if (id === this.nearId) return
    this.nearId = id
    this.exp.island.setHover(id, null, id ? 1 : 0)
    this.actBtn.hidden = !id
    if (id) {
      const lbl = this.labels.forId(id)
      this.actText.textContent = `${lbl.title}${lbl.hint ? ` · ${lbl.hint}` : ''}`
      this.announcement.textContent = `Press E: ${lbl.title}`
    } else {
      this.announcement.textContent = ''
    }
  }

  /** Where an interactable is, in world space (the door by its slot, the rest by their hotspot's centre). */
  private targetPosition(id: string, out: Vector3) {
    const hotspot = this.exp.island.hotspots.get(id)
    if (!hotspot) return null
    const slot = this.exp.island.slots.get(id)
    if (id === 'door' && slot) return slot.getWorldPosition(out)
    return this.exp.island.group.localToWorld(out.copy(hotspot.center))
  }

  private positionTarget() {
    if (!this.nearId) return
    const anchor = this.targetPosition(this.nearId, new Vector3())
    if (!anchor) return
    anchor.y += 0.65
    anchor.project(this.exp.camera)
    // a target behind or beside the camera would pin the prompt under the corner buttons:
    // hang it over the walker's head instead, which is turned toward the target
    if (anchor.z > 1 || Math.abs(anchor.x) > 0.84 || Math.abs(anchor.y) > 0.84) {
      anchor.set(this.pos.x, this.visualY + this.exp.island.group.position.y + 0.75, this.pos.z).project(this.exp.camera)
    }
    this.actBtn.style.left = `${MathUtils.clamp((anchor.x + 1) * 50, 8, 92)}%`
    this.actBtn.style.top = `${MathUtils.clamp((1 - anchor.y) * 50, 8, 83)}%`
    this.actBtn.style.visibility = anchor.z > 1 ? 'hidden' : 'visible'
  }

  private bindEvents() {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!this.active) return
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
      this.keys.add(e.code)
      if (e.code === 'Space' && this.phase === 'walk' && this.grounded) {
        this.grounded = false
        this.velY = HOP_VEL
        this.audio.walk('hop')
        this.cat?.hop()
      }
      if (e.code === 'KeyE' && !e.repeat && this.nearId) {
        e.preventDefault()
        this.onInteract(this.nearId)
      }
      if (e.code === 'Escape') {
        e.preventDefault()
        this.onExit()
      }
    }
    const onKeyUp = (e: KeyboardEvent) => { if (this.active) this.keys.delete(e.code) }

    const canvas = this.exp.canvas
    const onDown = (e: PointerEvent) => {
      if (!this.active || e.pointerType === 'touch' && this.joyTouchId === e.pointerId) return
      this.lookDrag = { id: e.pointerId, x: e.clientX, y: e.clientY }
      if (e.pointerType === 'mouse' && document.pointerLockElement !== canvas) {
        try { Promise.resolve(canvas.requestPointerLock?.()).catch(() => {}) } catch { /* ignore headless */ }
      }
    }
    const onMove = (e: PointerEvent) => {
      if (!this.active) return
      if (document.pointerLockElement === canvas) {
        this.camYaw -= e.movementX * 0.0032
        this.camPitch = MathUtils.clamp(this.camPitch + e.movementY * 0.0028, 0.14, 1.1)
        return
      }
      if (!this.lookDrag || e.pointerId !== this.lookDrag.id) return
      const dx = e.clientX - this.lookDrag.x, dy = e.clientY - this.lookDrag.y
      this.lookDrag.x = e.clientX; this.lookDrag.y = e.clientY
      this.camYaw -= dx * 0.0055
      this.camPitch = MathUtils.clamp(this.camPitch + dy * 0.0045, 0.14, 1.1)
    }
    const onUp = (e: PointerEvent) => {
      if (this.lookDrag?.id === e.pointerId) this.lookDrag = null
    }
    const onWheel = (e: WheelEvent) => {
      if (!this.active) return
      this.camDist = MathUtils.clamp(this.camDist + e.deltaY * 0.004, 3.0, 7.6)
    }

    const updateJoy = (cx: number, cy: number) => {
      const r = this.padEl.getBoundingClientRect()
      const rad = r.width * 0.42
      const dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2)
      const len = Math.hypot(dx, dy)
      const cl = Math.min(len, rad)
      const nx = len > 1e-4 ? (dx / len) * (cl / rad) : 0
      const ny = len > 1e-4 ? (dy / len) * (cl / rad) : 0
      this.joy.set(nx, ny)
      this.knobEl.style.transform = `translate(${nx * rad}px, ${ny * rad}px)`
    }
    const onPadDown = (e: PointerEvent) => {
      if (!this.active || this.joyTouchId !== null) return
      this.joyTouchId = e.pointerId
      this.padEl.setPointerCapture?.(e.pointerId)
      updateJoy(e.clientX, e.clientY)
    }
    const onPadMove = (e: PointerEvent) => {
      if (e.pointerId === this.joyTouchId) updateJoy(e.clientX, e.clientY)
    }
    const onPadUp = (e: PointerEvent) => {
      if (e.pointerId !== this.joyTouchId) return
      this.joyTouchId = null
      this.joy.set(0, 0)
      this.knobEl.style.transform = 'translate(0px, 0px)'
    }

    addEventListener('keydown', onKeyDown)
    addEventListener('keyup', onKeyUp)
    canvas.addEventListener('pointerdown', onDown)
    addEventListener('pointermove', onMove)
    addEventListener('pointerup', onUp)
    addEventListener('pointercancel', onUp)
    addEventListener('wheel', onWheel, { passive: true })
    this.padEl.addEventListener('pointerdown', onPadDown)
    this.padEl.addEventListener('pointermove', onPadMove)
    this.padEl.addEventListener('pointerup', onPadUp)
    this.padEl.addEventListener('pointercancel', onPadUp)
    this.exitBtn.addEventListener('click', () => this.onExit())
    this.actBtn.addEventListener('click', () => {
      if (!this.nearId) return
      this.onInteract(this.nearId)
    })
  }
}

function blocksCamera(c: Collider): boolean {
  if (c.kind === 'floor') return false
  const n = c.name
  // Thin poles, low props you look over, water, and fences don't truly hide the cat.
  if (n === 'pond' || n === 'garden' || n === 'signpost' || n === 'mailbox' ||
      n === 'plaza_bench' || n === 'sawhorse' || n === 'wheelbarrow' ||
      n === 'studio' || n === 'chess') return false
  if (n.startsWith('lantern_') || n.startsWith('pier_rail_') || n.startsWith('tree_') ||
      n.startsWith('ed_l_') || n.startsWith('ed_lr_') || n.startsWith('ed_b_') ||
      n.startsWith('ed_t_') || n.startsWith('ed_tr_') || n.startsWith('ed_r2_')) return false
  return true
}

/** Ray-vs-vertical-cylinder intersection in cylinder-local space (base y=0, top y=h); null if missed or inside. */
function intersectVerticalCylinder(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  r: number, h: number,
): number | null {
  const r2 = r * r
  if (ox * ox + oz * oz <= r2 && oy >= 0 && oy <= h) return null
  let best = Infinity
  const a = dx * dx + dz * dz
  if (a > 1e-8) {
    const b = ox * dx + oz * dz
    const c = ox * ox + oz * oz - r2
    const disc = b * b - a * c
    if (disc >= 0) {
      const t = (-b - Math.sqrt(disc)) / a
      if (t > 0 && t < best) {
        const y = oy + dy * t
        if (y >= 0 && y <= h) best = t
      }
    }
  }
  if (Math.abs(dy) > 1e-6) {
    const tCap = (h - oy) / dy
    if (tCap > 0 && tCap < best) {
      const x = ox + dx * tCap, z = oz + dz * tCap
      if (x * x + z * z <= r2) best = tCap
    }
  }
  return best < Infinity ? best : null
}

function isUphillBarrier(ground: { y: number; ny: number }, fromY: number) {
  const rise = ground.y - fromY
  return rise > MAX_STEP_UP || (rise > 0.03 && ground.ny < MIN_SLOPE_Y)
}

function pushOutObb(
  x: number,
  z: number,
  c: Extract<Collider, { kind: 'box' | 'floor' }>,
  r: number,
): [number, number] {
  const dx = x - c.pos.x, dz = z - c.pos.z
  const lx = dx * c.dirX[0] + dz * c.dirX[1]
  const lz = dx * c.dirZ[0] + dz * c.dirZ[1]
  const cx = Math.max(-c.halfX, Math.min(c.halfX, lx))
  const cz = Math.max(-c.halfZ, Math.min(c.halfZ, lz))
  let px = 0, pz = 0
  if (Math.abs(lx) < c.halfX && Math.abs(lz) < c.halfZ) {
    const ox = c.halfX - Math.abs(lx), oz = c.halfZ - Math.abs(lz)
    if (ox < oz) px = (lx >= 0 ? 1 : -1) * (ox + r)
    else pz = (lz >= 0 ? 1 : -1) * (oz + r)
  } else {
    const ex = lx - cx, ez = lz - cz
    const d2 = ex * ex + ez * ez
    if (d2 >= r * r || d2 < 1e-9) return [x, z]
    const d = Math.sqrt(d2), push = (r - d) / d
    px = ex * push; pz = ez * push
  }
  return [x + px * c.dirX[0] + pz * c.dirZ[0], z + px * c.dirX[1] + pz * c.dirZ[1]]
}

/** Lit against island sun/moon + ambient + fog uniforms (`G`), replaceable by task 43b avatar. */
function makeSpiritMat(hex: string, glow = 0.08) {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(hex) },
      uGlow: { value: glow },
      uLightDir: G.uLightDir,
      uLightColor: G.uLightColor,
      uAmbient: G.uAmbient,
      uFogColor: G.uFogColor,
      uFogNear: G.uFogNear,
      uFogFar: G.uFogFar,
    },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vW;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uLightDir, uLightColor, uAmbient; uniform float uGlow;
      varying vec3 vN; varying vec3 vW;
      ${fogPars}
      void main(){
        float d = clamp(dot(normalize(vN), normalize(uLightDir)) * 0.55 + 0.45, 0.0, 1.0);
        vec3 col = uColor * (uAmbient * 0.8 + uLightColor * d * 0.82) + uColor * uGlow;
        col = applyFog(col, length(vW - cameraPosition));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  })
}

function buildPlaceholderProxy() {
  const g = new Group()
  const cream = makeSpiritMat('#fff4dc', 0.14)
  const scarf = makeSpiritMat('#6fa9a6', 0.05)
  const ink = makeSpiritMat('#362f3e', 0.0)

  const torso = new Mesh(new CapsuleGeometry(0.18, 0.24, 6, 12), cream)
  torso.position.y = 0.34
  const head = new Mesh(new SphereGeometry(0.17, 14, 12), cream)
  head.position.y = 0.68
  const collar = new Mesh(new TorusGeometry(0.16, 0.045, 8, 16), scarf)
  collar.rotation.x = Math.PI / 2
  collar.position.y = 0.54
  g.add(torso, head, collar)

  const eyeGeo = new SphereGeometry(0.022, 8, 8)
  for (const s of [-1, 1]) {
    const eye = new Mesh(eyeGeo, ink)
    eye.position.set(s * 0.06, 0.7, -0.155)
    g.add(eye)
  }
  return g
}

function buildShadowDisc() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30)
  g.addColorStop(0, 'rgba(38, 30, 46, 0.9)')
  g.addColorStop(1, 'rgba(38, 30, 46, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const tex = new CanvasTexture(c)
  const m = new Mesh(new CircleGeometry(0.32, 20), new MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.34, depthWrite: false }))
  m.rotation.x = -Math.PI / 2
  m.renderOrder = 2
  return m
}
