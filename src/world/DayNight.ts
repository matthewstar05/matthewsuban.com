import { Color, Vector3 } from 'three'
import gsap from 'gsap'
import { G } from '../core/globals'

const DAY = {
  top: new Color('#79acdf'), horizon: new Color('#ffe2c8'), fog: new Color('#d6e2ee'),
  light: new Color('#fff0d6'), ambient: new Color('#b9cbe6'),
}
const NIGHT = {
  top: new Color('#121a3a'), horizon: new Color('#3b4c86'), fog: new Color('#2b3868'),
  light: new Color('#a9c0ff'), ambient: new Color('#36457a'),
}

/** blend two linear colours along a perceptual (gamma 2) curve, matching the island's lightmap crossfade */
function plerp(out: Color, a: Color, b: Color, n: number) {
  const f = (x: number, y: number) => { const v = Math.sqrt(x) * (1 - n) + Math.sqrt(y) * n; return v * v }
  return out.setRGB(f(a.r, b.r), f(a.g, b.g), f(a.b, b.b))
}

/** Drives the 0 (day) .. 1 (night) blend and every palette uniform derived from it. */
export class DayNight {
  night = 0
  target = 0
  private tmp = new Vector3()
  listeners: ((night: boolean) => void)[] = []

  constructor() {
    // ?time=day|night pins the starting time (handy for sharing a link, and for the QA screenshots);
    // otherwise follow the visitor's clock
    const pinned = new URLSearchParams(location.search).get('time')
    const h = new Date().getHours()
    const startNight = pinned === 'night' || (pinned !== 'day' && (h >= 20 || h < 6))
    this.night = this.target = startNight ? 1 : 0
    document.body.classList.toggle('night', startNight)
    this.apply()
  }

  get isNight() { return this.target > 0.5 }

  toggle() { this.set(!this.isNight) }

  set(night: boolean) {
    this.target = night ? 1 : 0
    gsap.to(this, { night: this.target, duration: 4.0, ease: 'sine.inOut', overwrite: true })
    document.body.classList.toggle('night', night)
    this.listeners.forEach((f) => f(night))
  }

  apply() {
    const n = this.night
    G.uNight.value = n
    plerp(G.uSkyTop.value, DAY.top, NIGHT.top, n)
    plerp(G.uSkyHorizon.value, DAY.horizon, NIGHT.horizon, n)
    plerp(G.uFogColor.value, DAY.fog, NIGHT.fog, n)
    plerp(G.uLightColor.value, DAY.light, NIGHT.light, n).multiplyScalar(1 - n * 0.55)
    plerp(G.uAmbient.value, DAY.ambient, NIGHT.ambient, n)
    this.tmp.copy(G.uSunDir.value).lerp(G.uMoonDir.value, n).normalize()
    G.uLightDir.value.copy(this.tmp)
  }

  update() { this.apply() }
}
