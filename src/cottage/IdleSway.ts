import { MathUtils } from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const IDLE_MS = 15_000
const PERIOD_MS = 24_000
const EASE_MS = 2_000
const SWING = MathUtils.degToRad(10)

/** Quiet azimuth motion around the visitor's last view. OrbitControls still owns the rest of the camera. */
export class IdleSway {
  private idleSince = 0
  private center: number | undefined
  private amplitude = 0

  constructor(private readonly controls: OrbitControls) {}

  reset = (now = performance.now()) => {
    this.idleSince = now
    this.center = undefined
  }

  update(now: number, allowed: boolean): boolean {
    if (!allowed) {
      this.reset(now)
      return false
    }
    const elapsed = now - this.idleSince - IDLE_MS
    if (elapsed <= 0) return false

    const { controls } = this
    const angle = controls.getAzimuthalAngle()
    if (this.center === undefined) {
      // Unwrap around the limits' midpoint, in case the camera is just across ±π.
      const middle = (controls.minAzimuthAngle + controls.maxAzimuthAngle) / 2
      this.center = middle + Math.atan2(Math.sin(angle - middle), Math.cos(angle - middle))
      this.amplitude = Math.max(0, Math.min(SWING,
        this.center - controls.minAzimuthAngle, controls.maxAzimuthAngle - this.center))
    }
    if (this.amplitude === 0) return false

    const ease = MathUtils.smoothstep(elapsed, 0, EASE_MS)
    const next = this.center + this.amplitude * ease * Math.sin(elapsed / PERIOD_MS * 2 * Math.PI)
    const delta = next - angle
    if (Math.abs(delta) < 1e-7) return false
    const { position, up } = controls.object
    const { target } = controls
    // Keep the target, elevation, radius and projection offset that frame the room and docked panels.
    position.sub(target).applyAxisAngle(up, delta).add(target)
    return true
  }
}
