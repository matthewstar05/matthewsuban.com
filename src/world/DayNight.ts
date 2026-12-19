import { Color, Vector3 } from 'three'
import gsap from 'gsap'
import { G } from '../core/globals'
import { settings, type TimeChoice } from '../core/settings'

export type DayPhase = 'sunrise' | 'day' | 'sunset' | 'night'

interface Palette {
  top: Color
  horizon: Color
  below: Color
  fog: Color
  light: Color
  ambient: Color
  lightScale: number
  night: number
  glow: number
  stars: number
  warmth: number
  sunDir?: Vector3
  page: string
}

const PALETTES: Record<DayPhase, Palette> = {
  day: {
    top: new Color('#79acdf'),
    horizon: new Color('#ffe2c8'),
    below: new Color().setRGB(0.93, 0.88, 0.95),
    fog: new Color('#d6e2ee'),
    light: new Color('#fff0d6'),
    ambient: new Color('#b9cbe6'),
    lightScale: 1.0,
    night: 0.0,
    glow: 0.0,
    stars: 0.0,
    warmth: 0.0,
    page: '#a9cbea',
  },
  sunrise: {
    top: new Color('#6984c6'),
    horizon: new Color('#ffb996'),
    below: new Color('#d8b8cf'),
    fog: new Color('#dbb9c7'),
    light: new Color('#ffc48f'),
    ambient: new Color('#9593c8'),
    lightScale: 0.82,
    night: 0.38,
    glow: 0.86,
    stars: 0.22,
    warmth: 0.85,
    sunDir: new Vector3(-0.54, 0.22, -0.81).normalize(),
    page: '#c6bad6',
  },
  sunset: {
    top: new Color('#3b4986'),
    horizon: new Color('#ff8562'),
    below: new Color('#8f6083'),
    fog: new Color('#85658e'),
    light: new Color('#ff9658'),
    ambient: new Color('#716ea6'),
    lightScale: 0.72,
    night: 0.54,
    glow: 0.95,
    stars: 0.38,
    warmth: 1.0,
    sunDir: new Vector3(-0.84, 0.16, -0.52).normalize(),
    page: '#746292',
  },
  night: {
    top: new Color('#1c1e4a'),
    horizon: new Color('#50518e'),
    below: new Color('#3c3f73'),
    fog: new Color('#3d4078'),
    light: new Color('#c2c2ff'),
    ambient: new Color('#454a82'),
    lightScale: 0.45,
    night: 1.0,
    glow: 1.0,
    stars: 1.0,
    warmth: 0.0,
    page: '#222452',
  },
}

/** blend two linear colours along a perceptual (gamma 2) curve, matching the island's lightmap crossfade */
function plerp(out: Color, a: Color, b: Color, t: number) {
  const f = (x: number, y: number) => {
    const v = Math.sqrt(x) * (1 - t) + Math.sqrt(y) * t
    return v * v
  }
  return out.setRGB(f(a.r, b.r), f(a.g, b.g), f(a.b, b.b))
}

/** Local-clock phase: sunrise 4 am–10 am, daytime 10 am–4 pm, sunset 4 pm–7 pm, night 7 pm–4 am. */
export function clockPhase(hour = new Date().getHours()): DayPhase {
  if (hour >= 4 && hour < 10) return 'sunrise'
  if (hour >= 10 && hour < 16) return 'day'
  if (hour >= 16 && hour < 19) return 'sunset'
  return 'night'
}

/** Which daytime variant applies right now: sunrise (4–10 am), sunset (4–7 pm), or day otherwise. */
export function clockDayVariant(hour = new Date().getHours()): 'sunrise' | 'day' | 'sunset' {
  const p = clockPhase(hour)
  return p === 'night' ? 'day' : p
}

/** Night on the visitor's clock: 7 pm to 4 am. */
export const clockSaysNight = () => clockPhase() === 'night'

const isDayPhase = (v: string | null | undefined): v is DayPhase =>
  v === 'sunrise' || v === 'day' || v === 'sunset' || v === 'night'

/** Drives the sunrise / day / sunset / night blend and every palette uniform derived from it. */
export class DayNight {
  phase: DayPhase
  night = 0
  target = 0
  private glow = 0
  private stars = 0
  private warmth = 0
  private mixProgress = 1
  private from: DayPhase
  private pinnedLight: 'sunrise' | 'sunset' | 'day' | null = null
  private tmp = new Vector3()
  private sunTmp = new Vector3()
  private lightScaled = new Color()
  listeners: ((night: boolean) => void)[] = []

  /** the page's background and the phone toolbar's tint, by phase (the cottage brings its own two-tone map) */
  private pages: { day: string; night: string; sunrise?: string; sunset?: string }

  constructor(
    defaultTime: TimeChoice = 'clock',
    pages: { day: string; night: string; sunrise?: string; sunset?: string } = {
      day: PALETTES.day.page,
      sunrise: PALETTES.sunrise.page,
      sunset: PALETTES.sunset.page,
      night: PALETTES.night.page,
    },
    private allowTwilights = defaultTime === 'clock',
  ) {
    this.pages = pages
    // ?time=sunrise|day|sunset|night pins the starting phase (handy for sharing and QA); otherwise settings / defaultTime
    const urlTime = new URLSearchParams(location.search).get('time')
    const raw = isDayPhase(urlTime) || urlTime === 'clock' ? urlTime : settings.time
    let start: DayPhase
    if (!this.allowTwilights) {
      if (isDayPhase(raw)) {
        start = raw
        if (raw === 'sunrise' || raw === 'sunset') this.pinnedLight = raw
      } else {
        start = defaultTime === 'night' ? 'night' : 'day'
      }
    } else if (raw === 'clock') {
      start = clockPhase()
    } else if (isDayPhase(raw)) {
      start = raw
      if (raw !== 'night') this.pinnedLight = raw
    } else {
      start = defaultTime === 'clock' ? clockPhase() : defaultTime
    }
    this.phase = this.from = start
    const p = PALETTES[start]
    this.night = this.target = p.night
    this.glow = p.glow
    this.stars = p.stars
    this.warmth = p.warmth
    this.styleChrome(start)
    this.apply()
  }

  get isNight() { return this.phase === 'night' }

  /** Dominant light/dark switch: toggles between `{sunrise / daytime / sunset}` and `night`. */
  toggle() {
    if (this.isNight) {
      const targetLight = this.allowTwilights ? (this.pinnedLight ?? clockDayVariant()) : (this.pinnedLight ?? 'day')
      this.setPhase(targetLight)
    } else {
      this.setPhase('night')
    }
  }

  /** Set light/night (`false` picks clock-based sunrise/day/sunset on the island, `true` sets night). */
  set(night: boolean) {
    this.setPhase(night ? 'night' : (this.allowTwilights ? (this.pinnedLight ?? clockDayVariant()) : (this.pinnedLight ?? 'day')))
  }

  /** Change from settings or URL: resolves `'clock'` to sunrise/day/sunset/night and tracks light overrides. */
  applySetting(choice: TimeChoice) {
    if (!this.allowTwilights) {
      this.pinnedLight = null
      this.setPhase(choice === 'day' ? 'day' : 'night')
      return
    }
    if (choice === 'clock') {
      this.pinnedLight = null
      this.setPhase(clockPhase())
    } else if (choice === 'night') {
      this.pinnedLight = null
      this.setPhase('night')
    } else {
      this.pinnedLight = choice
      this.setPhase(choice)
    }
  }

  setPhase(next: DayPhase) {
    const resolved = next
    const wasNight = this.isNight
    if (resolved === this.phase && this.mixProgress >= 0.999) return
    this.from = this.mixProgress < 0.5 ? this.from : this.phase
    this.phase = resolved
    const p = PALETTES[resolved]
    this.target = p.night
    this.mixProgress = 0
    gsap.to(this, {
      mixProgress: 1,
      night: p.night,
      glow: p.glow,
      stars: p.stars,
      warmth: p.warmth,
      duration: 4.0,
      ease: 'sine.inOut',
      overwrite: true,
    })
    this.styleChrome(resolved)
    if (wasNight !== this.isNight || p.night > 0) {
      this.listeners.forEach((f) => f(this.isNight))
    }
  }

  /** Page colours outside the canvas: `night` class stays dark mode only for night so sunrise/day/sunset stay light UI. */
  private styleChrome(phase: DayPhase) {
    const night = phase === 'night'
    document.body.classList.toggle('night', night)
    document.body.dataset.phase = phase
    const page = this.pages[phase] ?? (night ? this.pages.night : this.pages.day)
    document.body.style.background = page
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', page)
  }

  apply() {
    const a = PALETTES[this.from]
    const b = PALETTES[this.phase]
    const t = this.mixProgress
    G.uNight.value = this.night
    G.uGlowLevel.value = this.glow
    G.uStarLevel.value = this.stars
    G.uSunWarmth.value = this.warmth
    plerp(G.uSkyTop.value, a.top, b.top, t)
    plerp(G.uSkyHorizon.value, a.horizon, b.horizon, t)
    plerp(G.uSkyBelow.value, a.below, b.below, t)
    plerp(G.uFogColor.value, a.fog, b.fog, t)
    plerp(this.lightScaled, a.light, b.light, t).multiplyScalar(a.lightScale * (1 - t) + b.lightScale * t)
    G.uLightColor.value.copy(this.lightScaled)
    plerp(G.uAmbient.value, a.ambient, b.ambient, t)

    const sunA = a.sunDir ?? G.uBaseSunDir.value
    const sunB = b.sunDir ?? G.uBaseSunDir.value
    this.sunTmp.copy(sunA).lerp(sunB, t).normalize()
    G.uSunDir.value.copy(this.sunTmp)
    this.tmp.copy(this.sunTmp).lerp(G.uMoonDir.value, this.night).normalize()
    G.uLightDir.value.copy(this.tmp)
  }

  update() { this.apply() }
}
