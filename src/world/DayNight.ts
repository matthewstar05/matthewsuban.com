import { Color, Vector3 } from 'three'
import gsap from 'gsap'
import { G } from '../core/globals'
import { settings, type TimeChoice } from '../core/settings'

/**
 * The two palettes everything blends between. Hex values are sRGB; `below` is the sea of cloud under the
 * horizon. `page` is the CSS background behind the canvas and the phone browser's toolbar colour.
 */
const DAY = {
  top: new Color('#79acdf'), horizon: new Color('#ffe2c8'), below: new Color().setRGB(0.93, 0.88, 0.95), fog: new Color('#d6e2ee'),
  light: new Color('#fff0d6'), ambient: new Color('#b9cbe6'), page: '#a9cbea',
}
const NIGHT = {
  top: new Color('#1c1e4a'), horizon: new Color('#50518e'), below: new Color('#3c3f73'), fog: new Color('#3d4078'),
  light: new Color('#c2c2ff'), ambient: new Color('#454a82'), page: '#222452',
}

/** blend two linear colours along a perceptual (gamma 2) curve, matching the island's lightmap crossfade */
function plerp(out: Color, a: Color, b: Color, n: number) {
  const f = (x: number, y: number) => { const v = Math.sqrt(x) * (1 - n) + Math.sqrt(y) * n; return v * v }
  return out.setRGB(f(a.r, b.r), f(a.g, b.g), f(a.b, b.b))
}

/** Drives the 0 (day) .. 1 (night) blend and every palette uniform derived from it. */
/** Night on the visitor's clock: 5 pm to 5 am. */
export const clockSaysNight = () => { const h = new Date().getHours(); return h >= 17 || h < 5 }

export class DayNight {
  night = 0
  target = 0
  private tmp = new Vector3()
  listeners: ((night: boolean) => void)[] = []

  /** the page's background and the phone toolbar's tint, by day and by night (the cottage brings its own) */
  private pages: { day: string, night: string }

  constructor(defaultTime: TimeChoice = 'clock', pages = { day: DAY.page, night: NIGHT.page }) {
    this.pages = pages
    // ?time=day|night pins the starting time (handy for sharing a link, and for the QA screenshots); then the
    // visitor's "always day / always night" setting; otherwise use the current scene's default.
    const time = new URLSearchParams(location.search).get('time') ?? settings.time
    const startTime = time === 'day' || time === 'night' ? time : defaultTime
    const startNight = startTime === 'night' || (startTime === 'clock' && clockSaysNight())
    this.night = this.target = startNight ? 1 : 0
    this.styleChrome(startNight)
    this.apply()
  }

  get isNight() { return this.target > 0.5 }

  toggle() { this.set(!this.isNight) }

  set(night: boolean) {
    this.target = night ? 1 : 0
    gsap.to(this, { night: this.target, duration: 4.0, ease: 'sine.inOut', overwrite: true })
    this.styleChrome(night)
    this.listeners.forEach((f) => f(night))
  }

  /** Page colours outside the canvas: the `night` class for the HUD, the background, the phone toolbar tint. */
  private styleChrome(night: boolean) {
    document.body.classList.toggle('night', night)
    const page = night ? this.pages.night : this.pages.day
    document.body.style.background = page
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', page)
  }

  apply() {
    const n = this.night
    G.uNight.value = n
    plerp(G.uSkyTop.value, DAY.top, NIGHT.top, n)
    plerp(G.uSkyHorizon.value, DAY.horizon, NIGHT.horizon, n)
    plerp(G.uSkyBelow.value, DAY.below, NIGHT.below, n)
    plerp(G.uFogColor.value, DAY.fog, NIGHT.fog, n)
    plerp(G.uLightColor.value, DAY.light, NIGHT.light, n).multiplyScalar(1 - n * 0.55)
    plerp(G.uAmbient.value, DAY.ambient, NIGHT.ambient, n)
    this.tmp.copy(G.uSunDir.value).lerp(G.uMoonDir.value, n).normalize()
    G.uLightDir.value.copy(this.tmp)
  }

  update() { this.apply() }
}
