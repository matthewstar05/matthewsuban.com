import './fishing.css'
import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial,
  RingGeometry, Shape, ShapeGeometry, Vector2, Vector3,
} from 'three'
import type { Ambient } from '../audio/Ambient'
import type { Experience } from '../core/Experience'
import { makeBobber, makeRod, type BobberAssembly, type RodAssembly } from './rod'
import { currencyWords, fishingWords as words } from '../content'
import {
  ECONOMY,
  equippedRodId,
  fishSaleQuote,
  goodCore,
  perfectCore,
  reelWindowWidth,
  rodConfig,
  type RodId,
} from '../shared/economy'
import { SAVE_CHANGED_EVENT, act, getSave } from '../shared/save'
import { celebrateStarlights } from '../shared/starlights'
import { emitCurrencyEarned } from '../shared/currencyCounter'
import type { Bait } from './catalogue'
import { fishArt, fishStars, loadJournal, localSeason, pickFish, pickSize, record, type Fish } from './fish'
import { TackleShack, type ShackTab } from './tackleShack'

// Reeling is timed against a rising and falling sweep. Each pass allows one strike.
type State = 'idle' | 'casting' | 'waiting' | 'bite' | 'reel' | 'landing'
type StrikeTier = 'perfect' | 'good' | 'ok' | 'miss'

const BITE_WINDOW = [1.0, 1.45]
const APPROACH_DURATION = [3000, 5000]

export interface BiteDelayOptions {
  rod?: string
  bait?: string
}

/**
 * Wait after the bobber lands before a fish starts approaching (ms).
 * Triangular(1 s, mode 4 s, 10 s), scaled by the equipped bait's and rod's `wait` factors in
 * `ECONOMY`. Minimum 600 ms with faster gear; starter + plain bait stays [1000, 10000].
 */
export function biteDelay({ rod = 'starter', bait = 'none' }: BiteDelayOptions = {}, rand = Math.random): number {
  const { biteWaitMinMs: min, biteWaitMaxMs: max, biteWaitModeMs: mode, biteWaitFastFloorMs } = ECONOMY.fishing
  const u = Math.max(0, Math.min(1, rand()))
  const f = (mode - min) / (max - min)
  const base = u < f
    ? min + Math.sqrt(u * (max - min) * (mode - min))
    : max - Math.sqrt((1 - u) * (max - min) * (max - mode))
  const baitScale = Object.hasOwn(ECONOMY.bait, bait) ? ECONOMY.bait[bait as Bait].wait : 1
  const rodScale = rodConfig(rod).wait
  const scale = baitScale * rodScale
  return Math.max(scale < 1 ? biteWaitFastFloorMs : min, Math.round(base * scale))
}
export { goodCore, perfectCore, reelWindowWidth }
const HARD_FISH_THRESHOLD = 0.6
const HARD_CAP = 0.90
/** non-Perfect strikes a hard fish allows at the cap, still short of the Perfects it wants, before it slips the hook (never shown) */
const SLACK = 3
/** Perfect's sparks: mint, pale mint, leaf green and cream */
const SPARK_COLORS = ['#7fe3a0', '#c4f7d2', '#3fbf74', '#fff6d8']

const coarse = () => matchMedia('(pointer: coarse)').matches
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const shortestAngle = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

function makeFishShadow(mat: MeshBasicMaterial) {
  const shadow = new Group()
  // Head faces +Z after rotateX(-PI / 2)
  const body = new Shape()
  body.moveTo(0, -0.17)
  body.bezierCurveTo(0.056, -0.14, 0.068, -0.075, 0.058, -0.03)
  body.lineTo(0.088, 0.012)
  body.lineTo(0.05, 0.024)
  body.bezierCurveTo(0.044, 0.075, 0.025, 0.11, 0.014, 0.13)
  body.lineTo(-0.014, 0.13)
  body.bezierCurveTo(-0.025, 0.11, -0.044, 0.075, -0.05, 0.024)
  body.lineTo(-0.088, 0.012)
  body.lineTo(-0.058, -0.03)
  body.bezierCurveTo(-0.068, -0.075, -0.056, -0.14, 0, -0.17)
  const bg = new ShapeGeometry(body, 8)
  bg.rotateX(-Math.PI / 2)
  const bodyMesh = new Mesh(bg, mat)
  bodyMesh.renderOrder = 1

  const tailShape = new Shape()
  tailShape.moveTo(0, 0)
  tailShape.lineTo(0.052, 0.095)
  tailShape.quadraticCurveTo(0, 0.062, -0.052, 0.095)
  tailShape.closePath()
  const tg = new ShapeGeometry(tailShape, 4)
  tg.rotateX(-Math.PI / 2)
  const tail = new Mesh(tg, mat)
  tail.position.set(0, 0, -0.125)
  tail.renderOrder = 1

  shadow.add(bodyMesh, tail)
  shadow.visible = false
  return { shadow, tail }
}

export class Fishing {
  /** a cast is out: clicks and keys belong to the game, not the island */
  get busy() { return this.state !== 'idle' }
  private state: State = 'idle'
  private active = false
  private root = new Group()
  private shadow: Group
  private fishTail: Mesh
  private shadowMat: MeshBasicMaterial
  private fishSpawn = new Vector3()
  private fishPos = new Vector3()
  private fishYaw = 0
  private fishScale = 1
  private shadowAlpha = 0
  private noticeAt = 0
  private approachedNotice = false
  private lastNibbleAt = -Infinity
  private bobber: Group
  private bobberModel!: BobberAssembly
  private line: Line
  private linePos: Float32BufferAttribute
  private rod: Group
  private rodModel!: RodAssembly
  private equippedRod: RodId = 'starter'
  private castRod: RodId = 'starter'
  private onSaveChanged = () => {
    if (this.active && this.state === 'idle') this.syncGearVisuals(equippedRodId(getSave()))
  }
  private rings: { m: Mesh; t: number; size: number }[] = []
  private mats: { m: MeshBasicMaterial | LineBasicMaterial; day: number[]; night: number[] }[] = []
  private target = new Vector3()
  private from = new Vector3()
  private surface = 0
  private t0 = 0
  private approachAt = 0
  private approaching = false
  private approachTimer = 0
  private reelHideTimer = 0
  private nextIdleRippleAt = 0
  private biteAt = 0
  private nibbles: number[] = []
  private strikeDownActive = false
  private strikeKeyActive = false
  private strikeDownTimer = 0
  private strikeKeyTimer = 0
  private fish: Fish | null = null
  private size = 0
  private castBait: Bait = 'none'
  private pendingOverflow: { itemId: string; fish: Fish; size: number; price: number } | null = null
  private confirmingOverflow = false
  private halfBeatMs = 750
  private windowWidth = ECONOMY.fishing.zone[0]
  private slack = SLACK
  private centre = 0.45
  private progress = 0.4
  private strikes = { perfect: 0, good: 0, ok: 0, miss: 0 }
  private perfectStreak = 0
  private pass = 0
  private lastStrike = -1
  private inZone = false
  private strikeAt = -Infinity
  private raf = 0
  private last = 0
  private returnToCast: HTMLElement | null = null
  private track: HTMLElement
  private strike: HTMLButtonElement
  private result: HTMLElement
  private sparks: HTMLElement
  private reelBar: HTMLElement
  private ui: HTMLElement
  private reel: HTMLElement
  private bang: HTMLElement
  private card: HTMLElement
  private shack: TackleShack
  private shackBtn: HTMLButtonElement
  private hint: HTMLElement
  private returnFocus: HTMLElement | null = null
  private tmp = new Vector3()

  constructor(private exp: Experience, private audio: Ambient, private opts: { easy: () => boolean }) {
    this.bobber = new Group()
    this.bobber.visible = false
    this.rod = new Group()
    // the line, a sagging curve from the rod's tip to the bobber
    const g = new BufferGeometry()
    this.linePos = new Float32BufferAttribute(new Float32Array(25 * 3), 3)
    g.setAttribute('position', this.linePos)
    this.line = new Line(g, this.mat(0xf4ecdc, 0x9ea6c8, true) as LineBasicMaterial)
    this.line.frustumCulled = false
    this.line.visible = false
    // ripples on the water
    for (let k = 0; k < 5; k++) {
      const m = new Mesh(new RingGeometry(0.92, 1, 40), this.mat(0xffffff, 0xbfd8ff))
      ;(m.material as MeshBasicMaterial).transparent = true
      ;(m.material as MeshBasicMaterial).depthWrite = false
      ;(m.material as MeshBasicMaterial).side = DoubleSide
      m.rotation.x = -Math.PI / 2
      m.visible = false
      this.rings.push({ m, t: 1, size: 1 })
      this.root.add(m)
    }
    // Animal Crossing-style approaching fish silhouette just beneath the surface ripples
    this.shadowMat = this.mat(0x16333c, 0x07101f) as MeshBasicMaterial
    this.shadowMat.transparent = true
    this.shadowMat.opacity = 0
    this.shadowMat.depthWrite = false
    this.shadowMat.side = DoubleSide
    const fs = makeFishShadow(this.shadowMat)
    this.shadow = fs.shadow
    this.fishTail = fs.tail
    this.root.add(this.bobber, this.line, this.shadow)
    this.syncGearVisuals(equippedRodId(getSave()), true)
    addEventListener(SAVE_CHANGED_EVENT, this.onSaveChanged)

    this.ui = document.createElement('div')
    this.ui.className = 'fishing-ui'
    this.ui.hidden = true
    this.ui.innerHTML = `
      <p class="fishing-hint" aria-live="polite"></p>
      <button type="button" class="fishing-journal-btn chip">${words.tackleButton}</button>
      <div class="reel" hidden role="group" aria-label="Reeling" aria-describedby="reel-help">
        <p id="reel-help" class="visually-hidden">Strike while the marker is inside the band: the nearer its middle, the better. One strike each pass.</p>
        <div class="reel-meters">
          <div class="reel-lane">
            <div class="reel-track" aria-hidden="true">
              <div class="reel-zone"></div>
              <div class="reel-marker"></div>
            </div>
            <div class="reel-sparks" aria-hidden="true"></div>
          </div>
          <div class="reel-bar" role="progressbar" aria-label="Catch progress" aria-valuemin="0" aria-valuemax="100"><div class="reel-fill"></div></div>
        </div>
        <p class="reel-result" role="status">Ready</p>
        <button class="reel-strike" type="button">Reel</button>
      </div>
      <div class="fishing-bang" hidden aria-hidden="true">!</div>
      <div class="fishing-card" hidden role="dialog" aria-modal="false" aria-labelledby="fishing-card-title"></div>
      <div class="tackle-shack-mount"></div>`
    document.body.append(this.ui)
    this.hint = this.ui.querySelector('.fishing-hint')!
    this.shackBtn = this.ui.querySelector<HTMLButtonElement>('.fishing-journal-btn')!
    this.reel = this.ui.querySelector('.reel')!
    this.track = this.reel.querySelector('.reel-track')!
    this.strike = this.reel.querySelector('.reel-strike')!
    this.result = this.reel.querySelector('.reel-result')!
    this.sparks = this.reel.querySelector('.reel-sparks')!
    // each spark tidies itself away when its flight ends (or is cut short when the reel hides)
    const drop = (e: Event) => { if (e.target !== this.sparks) (e.target as Element).remove() }
    this.sparks.addEventListener('animationend', drop)
    this.sparks.addEventListener('animationcancel', drop)
    this.reelBar = this.reel.querySelector('.reel-bar')!
    this.bang = this.ui.querySelector('.fishing-bang')!
    this.card = this.ui.querySelector('.fishing-card')!
    this.shack = new TackleShack(this.ui.querySelector('.tackle-shack-mount')!, {
      onVisibility: (open) => {
        if (!open && this.active && this.state === 'idle') this.syncIdleHint()
      },
      low: exp.q.tier === 'low',
      reducedMotion: () => exp.reducedMotion || document.body.classList.contains('reduce-motion'),
    })
    this.shackBtn.addEventListener('click', () => this.openShack('inventory'))
    this.track.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return
      e.preventDefault()
      this.press()
    })
    this.strike.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return
      this.strikeDownActive = true
      if (this.strikeDownTimer) { clearTimeout(this.strikeDownTimer); this.strikeDownTimer = 0 }
      e.preventDefault()
      this.press()
    })
    this.strike.addEventListener('pointercancel', () => {
      this.strikeDownActive = false
      if (this.strikeDownTimer) { clearTimeout(this.strikeDownTimer); this.strikeDownTimer = 0 }
    })
    addEventListener('pointerup', () => {
      if (!this.strikeDownActive) return
      if (this.strikeDownTimer) clearTimeout(this.strikeDownTimer)
      this.strikeDownTimer = window.setTimeout(() => {
        this.strikeDownTimer = 0
        this.strikeDownActive = false
      }, 0)
    })
    this.strike.addEventListener('click', (e) => {
      // Mouse/touch already struck on pointerdown; Space/Enter already struck on keydown.
      // Keep click only for synthetic activation (screen readers, detail === 0), deduplicated.
      if (e.detail !== 0 || this.strikeDownActive || this.strikeKeyActive) return
      this.press()
    })
    this.card.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]')
      if (!b) return
      const action = b.dataset.act
      if (action === 'sell-overflow' && this.pendingOverflow) {
        const pending = this.pendingOverflow
        if (pending.fish.stars >= ECONOMY.rareSaleStars && !this.confirmingOverflow) {
          this.confirmingOverflow = true
          this.renderOverflowConfirm()
          return
        }
        const res = act({
          type: 'sell',
          itemId: pending.itemId,
          ...(pending.fish.stars >= ECONOMY.rareSaleStars ? { confirmRare: true } : {}),
        })
        if (!res.ok) { this.say(res.message); return }
        const earned = res.delta.pearls ?? pending.price
        emitCurrencyEarned('pearls', earned, b)
        this.pendingOverflow = null
        this.confirmingOverflow = false
        this.hideCard()
        this.reset()
        this.say(`Sold ${pending.fish.name} for ${words.pearlCount(earned)}!`)
        return
      }
      if (action === 'cancel-overflow-sell') {
        this.confirmingOverflow = false
        this.renderCatchCard(this.pendingOverflow!.fish, this.pendingOverflow!.size, false, false, true)
        return
      }
      if (action === 'release-overflow' && this.pendingOverflow) {
        const pending = this.pendingOverflow
        const res = act({ type: 'releaseFish', itemId: pending.itemId })
        if (!res.ok) { this.say(res.message); return }
        this.pendingOverflow = null
        this.confirmingOverflow = false
        this.hideCard()
        this.reset()
        this.say(`Released ${pending.fish.name} back into the pond.`)
        return
      }
      this.hideCard()
      if (action === 'shack' || action === 'journal') {
        this.reset()
        this.openShack(action === 'journal' ? 'journal' : 'inventory')
      } else {
        this.reset()
        this.castAhead()
      }
    })
    this.exp.canvas.addEventListener('pointerdown', (e) => {
      if (this.active && e.isPrimary && e.button === 0 && this.state !== 'idle' && !this.shack.isOpen) this.press()
    })
    const isReelControl = (el: EventTarget | null) =>
      !!(el as HTMLElement | null)?.closest?.('.reel-strike, .reel-track')
    const pressFromKey = () => {
      this.strikeKeyActive = true
      if (this.strikeKeyTimer) { clearTimeout(this.strikeKeyTimer); this.strikeKeyTimer = 0 }
      this.press()
    }
    addEventListener('keydown', (e) => {
      if (!this.active || this.shack.isOpen || !this.card.hidden) return
      const target = e.target as HTMLElement | null
      const onReel = isReelControl(target)
      if (e.key === 'Enter') {
        if (!onReel) return
        e.preventDefault()
        if (e.repeat) return
        pressFromKey()
        return
      }
      if (e.key !== ' ') return
      if (!onReel && target?.closest?.('button, a, input, select, textarea, [contenteditable]')) return
      e.preventDefault()
      if (e.repeat) return
      if (this.state === 'idle') this.castAhead()
      else pressFromKey()
    })
    addEventListener('keyup', (e) => {
      if (!this.strikeKeyActive || (e.key !== ' ' && e.key !== 'Enter')) return
      if (this.strikeKeyTimer) clearTimeout(this.strikeKeyTimer)
      this.strikeKeyTimer = window.setTimeout(() => {
        this.strikeKeyTimer = 0
        this.strikeKeyActive = false
      }, 0)
    })
    addEventListener('blur', () => {
      this.strikeDownActive = false
      this.strikeKeyActive = false
      if (this.strikeDownTimer) { clearTimeout(this.strikeDownTimer); this.strikeDownTimer = 0 }
      if (this.strikeKeyTimer) { clearTimeout(this.strikeKeyTimer); this.strikeKeyTimer = 0 }
    })
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden || !this.active) return
      this.strikeDownActive = false
      this.strikeKeyActive = false
      if (this.state !== 'idle') {
        this.reset()
        this.syncIdleHint()
      } else {
        this.clearTimers()
      }
    })
  }

  /** a material that dims towards its night colour with the island's night */
  private mat(day: number, night: number, line = false) {
    const m = line ? new LineBasicMaterial({ color: day, transparent: true, opacity: 0.85 }) : new MeshBasicMaterial({ color: day })
    const rgb = (c: number) => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255]
    this.mats.push({ m, day: rgb(day), night: rgb(night) })
    return m
  }

  private syncGearVisuals(id: RodId, force = false) {
    if (!force && id === this.equippedRod && this.rodModel && this.bobberModel) return
    const prevRod = this.rodModel
    const prevBobber = this.bobberModel
    const low = this.exp.q.tier === 'low'
    this.equippedRod = id
    this.rodModel = makeRod(id, low)
    this.bobberModel = makeBobber(id, low)
    this.rod.clear()
    this.rod.add(this.rodModel.group)
    this.bobber.clear()
    this.bobber.add(this.bobberModel.group)
    prevRod?.dispose()
    prevBobber?.dispose()
    this.updateGearLighting(performance.now() / 1000)
  }

  private updateGearLighting(t: number) {
    const g = this.exp.dayNight.phase === 'night' ? 1
      : this.exp.dayNight.phase === 'sunset' ? 0.95
      : this.exp.dayNight.phase === 'sunrise' ? 0.86
      : this.exp.dayNight.night > 0.05 ? Math.min(1, this.exp.dayNight.night * 1.4) : 0
    const n = this.exp.dayNight.night
    const rm = this.exp.reducedMotion || document.body.classList.contains('reduce-motion')
    this.rodModel?.setLighting(g, n, t, rm)
    this.bobberModel?.setLighting(g, n, t, rm)
  }

  // ------------------------------------------------------------------ the fishing view
  enter() {
    if (this.active) return
    this.active = true
    this.syncGearVisuals(equippedRodId(getSave()))
    this.exp.island.group.add(this.root)
    this.exp.scene.add(this.rod)
    this.placeRod()
    this.ui.hidden = false
    this.syncIdleHint()
  }

  leave() {
    if (!this.active) return
    this.reset()
    this.shack.close(false)
    this.hideCard(false)
    this.active = false
    this.root.removeFromParent()
    this.rod.removeFromParent()
    this.ui.hidden = true
  }

  get readyForPrompt(): boolean {
    return this.active && this.state === 'idle' && this.card.hidden === true && !this.shack.isOpen
  }

  /** Escape: close what's open, or reel in. Returns false when there's nothing to do (the island goes back). */
  escape(): boolean {
    if (this.shack.escape()) return true
    if (!this.card.hidden) { this.hideCard(); return true }
    if (this.state !== 'idle') { this.reelIn('Reeled in.'); return true }
    return false
  }

  private syncIdleHint() {
    if (getSave().fishing.overflow) {
      this.say('Your bag is full — open the tackle shack to sell or release your catch.')
      return
    }
    this.say(coarse() ? 'Tap the water to cast.' : 'Click the water (or press Space) to cast.')
  }

  /** A click on the pond at the fishing view: cast there (in the island's space). */
  cast(at: Vector3) {
    if (!this.active || this.state !== 'idle' || !this.card.hidden || this.shack.isOpen) return
    const castRes = act({ type: 'cast' })
    if (!castRes.ok) {
      this.say(castRes.message)
      return
    }
    this.castBait = castRes.delta.bait ?? 'none'
    this.castRod = equippedRodId(getSave())
    this.syncGearVisuals(this.castRod)
    this.returnToCast = document.activeElement as HTMLElement | null
    this.target.copy(at)
    this.surface = at.y
    this.tipLocal(this.from)
    this.state = 'casting'
    this.t0 = performance.now()
    this.fish = null
    this.shadow.visible = false
    this.shadowAlpha = 0
    this.shadowMat.opacity = 0
    this.approaching = false
    this.approachAt = 0
    this.biteAt = Infinity
    this.nibbles = []
    this.approachedNotice = false
    this.lastNibbleAt = -Infinity
    this.bobber.visible = this.line.visible = true
    this.exp.idleCap = false
    this.exp.controls.enabled = false
    this.shackBtn.disabled = true
    this.audio.fishing('cast')
    this.say('')
  }

  /** Space or "cast again": somewhere on open water in front of the dock (lily pads and reeds pick as not-pond) */
  private castAhead() {
    if (this.exp.tweening) return
    if (getSave().fishing.overflow) { this.syncIdleHint(); return }
    for (let k = 0; k < 16; k++) {
      const hit = this.exp.pick(new Vector2((Math.random() - 0.5) * 0.5, -0.05 - Math.random() * 0.3))
      if (hit.id === 'fishing' && hit.point) return this.cast(this.exp.island.group.worldToLocal(hit.point.clone()))
    }
  }

  // ------------------------------------------------------------------ input
  private press() {
    if (this.state === 'bite') {
      const windowMs = BITE_WINDOW[this.opts.easy() ? 1 : 0] * 1000
      if (performance.now() - this.t0 <= windowMs) this.hook()
      else this.reelIn('Too slow! It took the bait and swam off.')
      return
    }
    if (this.state === 'waiting') { this.reelIn("Nothing's biting yet…"); return }
    if (this.state !== 'reel') return
    const now = performance.now()
    const marker = this.sweep(now)
    if (this.lastStrike === this.pass) return
    this.lastStrike = this.pass
    const easy = this.opts.easy()
    const difficulty = this.fish?.difficulty ?? 0.3
    const half = this.windowWidth / 2
    const ratio = Math.abs(marker - this.centre) / half
    const tier: StrikeTier = ratio <= perfectCore(difficulty, easy, this.castRod) ? 'perfect'
      : ratio <= goodCore(difficulty, easy, this.castRod) ? 'good'
      : ratio <= 1 ? 'ok' : 'miss'
    this.reel.dataset.tier = tier
    this.strikeAt = now
    if (tier === 'miss') {
      this.strikes.miss++
      this.perfectStreak = 0
      this.result.textContent = 'Miss'
      this.progress = Math.max(0, this.progress - (0.065 + difficulty * 0.04))
      this.audio.fishing('nibble')
    } else {
      this.strikes[tier]++
      this.perfectStreak = tier === 'perfect' ? this.perfectStreak + 1 : 0
      const baseGain = (tier === 'perfect'
        ? (easy ? 0.32 : 0.28 - difficulty * 0.04)
        : tier === 'good'
          ? (easy ? 0.22 : 0.18 - difficulty * 0.06)
          : (easy ? 0.13 : 0.09 - difficulty * 0.055)) * rodConfig(this.castRod).reelGain
      let next = Math.min(1, this.progress + baseGain)
      const landed = this.canLand(tier)
      let capped = false
      if (!landed && next >= HARD_CAP) {
        next = Math.max(this.progress, HARD_CAP)
        capped = true
      }
      this.progress = next
      // the strike says only how it rated: whatever else a hard fish is waiting for stays between it and the reel
      this.result.textContent = tier === 'perfect' ? 'Perfect!' : tier === 'good' ? 'Good!' : 'OK'
      if (capped && tier !== 'perfect') this.slack--   // a Perfect there is the right idea, so it doesn't count against you
      this.audio.fishing(tier)
      navigator.vibrate?.(tier === 'perfect' ? [18, 20, 18] : 16)
      if (tier === 'perfect') this.celebrate(marker)
    }
    this.drawReel(marker)
    if (this.progress >= 1 && this.canLand(tier)) this.caught()
    // the line went slack (it drained away), or it was held at the brink without what it wanted: it slips off
    else if (this.progress <= 0 || this.slack <= 0) this.lost()
  }

  /**
   * A Perfect pops (task 75): a ring and a burst of sparks from the marker, in the reel itself and never on the pond,
   * and the word bounces. Nothing moves with reduced motion; the green word is enough.
   */
  private celebrate(marker: number) {
    if (this.exp.reducedMotion || document.body.classList.contains('reduce-motion')) return
    this.result.classList.remove('pop')
    void this.result.offsetWidth                      // restart the bounce on back-to-back Perfects
    this.result.classList.add('pop')
    const y = marker.toFixed(3)
    const ring = document.createElement('span')
    ring.className = 'reel-ring'
    ring.style.setProperty('--y', y)
    const burst: HTMLElement[] = [ring]
    const n = 16
    for (let i = 0; i < n; i++) {
      const spark = document.createElement('span')
      spark.className = i % 3 === 0 ? 'reel-spark star' : 'reel-spark'
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4
      const d = 34 + Math.random() * 40
      spark.style.cssText = `--y:${y};--dx:${(Math.cos(a) * d * 0.75).toFixed(1)}px;--dy:${(Math.sin(a) * d).toFixed(1)}px;` +
        `--r:${Math.round(90 + Math.random() * 180)}deg;--d:${Math.round(Math.random() * 70)}ms;` +
        `--s:${(0.8 + Math.random() * 0.6).toFixed(2)};--c:${SPARK_COLORS[i % SPARK_COLORS.length]}`
      burst.push(spark)
    }
    this.sparks.append(...burst)
  }

  private minPerfects() {
    const difficulty = this.fish?.difficulty ?? 0
    if (difficulty < HARD_FISH_THRESHOLD) return 0
    if (this.opts.easy()) return difficulty >= 0.85 ? 2 : 1
    return difficulty >= 0.85 ? 3 : 2
  }

  private canLand(tier: StrikeTier) {
    const minP = this.minPerfects()
    if (minP === 0) return true
    const nonPerfects = this.strikes.good + this.strikes.ok
    return tier === 'perfect' && this.strikes.perfect >= minP && (this.strikes.perfect > nonPerfects || this.perfectStreak >= minP)
  }

  private hook() {
    this.state = 'reel'
    this.bang.hidden = true
    this.shadow.visible = false
    const easy = this.opts.easy()
    const { difficulty, temper } = this.fish!
    this.halfBeatMs = (920 - difficulty * 260) * (easy ? 1.25 : 1)
    this.windowWidth = reelWindowWidth(easy, this.castRod)
    this.slack = SLACK
    this.centre = temper === 'sinker' || temper === 'stubborn' ? 0.36 : temper === 'floaty' ? 0.62 : 0.48
    this.progress = easy ? 0.48 : 0.42
    this.strikes = { perfect: 0, good: 0, ok: 0, miss: 0 }
    this.perfectStreak = 0
    this.t0 = this.last = performance.now()
    this.pass = 0
    this.lastStrike = -1
    this.strikeAt = -Infinity
    this.inZone = false
    this.reel.style.setProperty('--zone', String(this.windowWidth))
    this.reel.hidden = false
    this.reel.classList.remove('done', 'in')
    this.reel.dataset.tier = ''
    this.result.textContent = 'Ready'
    this.result.classList.remove('pop')
    this.sparks.replaceChildren()
    this.drawReel(0)
    this.strike.focus({ preventScroll: true })
    this.say(coarse() ? 'Tap Reel while the marker is in the band.' : 'Press Space or click Reel while the marker is in the band.')
    this.audio.fishing('hook')
    this.raf = requestAnimationFrame(this.tick)
  }

  private sweep(now: number) {
    const phase = Math.max(0, (now - this.t0) / this.halfBeatMs)
    const pass = Math.floor(phase)
    if (pass !== this.pass) {
      this.pass = pass
      const { difficulty, temper } = this.fish!
      const rest = temper === 'floaty' ? 0.62 : temper === 'sinker' || temper === 'stubborn' ? 0.37 : 0.49
      const drift = (Math.random() - 0.5) * (0.15 + difficulty * 0.36)
      this.centre = Math.max(0.24, Math.min(0.76, rest + drift))
    }
    const step = phase - pass
    return pass % 2 === 0 ? step : 1 - step
  }

  private drawReel(marker: number) {
    this.reel.style.setProperty('--at', String(this.centre - this.windowWidth / 2))
    this.reel.style.setProperty('--marker', String(marker))
    this.reel.style.setProperty('--p', this.progress.toFixed(3))
    const percent = String(Math.round(this.progress * 100))
    if (this.reelBar.getAttribute('aria-valuenow') !== percent) this.reelBar.setAttribute('aria-valuenow', percent)
  }

  private tick = (now: number) => {
    if (this.state !== 'reel') return
    const dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000))
    this.last = now
    const marker = this.sweep(now)
    const inside = Math.abs(marker - this.centre) <= this.windowWidth / 2
    if (inside !== this.inZone) {
      this.inZone = inside
      this.reel.classList.toggle('in', inside)
      if (inside) this.audio.fishing('tick')
    }
    const difficulty = this.fish?.difficulty ?? 0.3
    const drain = this.opts.easy() ? 0.036 : 0.052 + difficulty * 0.016
    this.progress = Math.max(0, this.progress - drain * dt)
    this.drawReel(marker)
    if (this.progress <= 0) { this.lost(); return }
    this.raf = requestAnimationFrame(this.tick)
  }

  private caught() {
    const f = this.fish!, size = this.size
    const { isNew, isBest, inventoryFull, itemId, starlights, speciesStarlights, dailyFirstCatch } = record(f, size, { holdOverflow: true })
    this.audio.fishing('catch')
    navigator.vibrate?.([30, 40, 30])
    this.reel.classList.add('done')
    this.finishCast()
    this.returnFocus = this.returnToCast
    this.confirmingOverflow = false
    if (inventoryFull) {
      const price = fishSaleQuote(f.id, size).price
      this.pendingOverflow = { itemId, fish: f, size, price }
    } else {
      this.pendingOverflow = null
    }
    const reason = speciesStarlights > 0 && dailyFirstCatch
      ? currencyWords.celebrations.firstAndDailyCatch
      : speciesStarlights > 0
        ? currencyWords.celebrations.firstCatch
        : dailyFirstCatch
          ? currencyWords.celebrations.dailyFirstCatch
          : ''
    this.renderCatchCard(f, size, isNew, isBest, inventoryFull, starlights, reason)
    this.card.hidden = false
    if (starlights > 0 && reason) {
      celebrateStarlights(starlights, reason, this.card.querySelector('.fishing-card-art'))
    }
    this.card.querySelector<HTMLButtonElement>('.fishing-card-actions button')!.focus({ preventScroll: true })
    this.say(inventoryFull
      ? `You caught a ${f.name}, ${size} cm! Your bag is full.`
      : `You caught a ${f.name}, ${size} cm!`)
  }

  private renderCatchCard(
    f: Fish,
    size: number,
    isNew: boolean,
    isBest: boolean,
    inventoryFull: boolean,
    starlights = 0,
    starlightReason = '',
  ) {
    const entry = loadJournal()[f.id]
    const price = this.pendingOverflow?.price ?? fishSaleQuote(f.id, size).price
    const actions = inventoryFull
      ? `<p class="fishing-card-overflow">${esc(words.overflowTitle)} — ${esc(words.overflowNote)}</p>
         <div class="fishing-card-actions">
           <button type="button" class="chip" data-act="sell-overflow">${esc(words.sellNow)} (${price})</button>
           <button type="button" class="chip soft" data-act="release-overflow">${esc(words.release)}</button>
           <button type="button" class="chip soft" data-act="shack">${esc(words.tackleButton)}</button>
         </div>`
      : `<div class="fishing-card-actions">
           <button type="button" class="chip" data-act="again">${esc(words.again)}</button>
           <button type="button" class="chip soft" data-act="shack">${esc(words.tackleButton)}</button>
         </div>`
    const starBadge = starlights > 0 && starlightReason
      ? `<p class="fishing-card-stars">+${starlights} <span aria-hidden="true">✦</span> · ${esc(starlightReason)}</p>`
      : ''
    this.card.innerHTML = `
      <div class="fishing-card-art">${fishArt(f)}</div>
      <p class="fishing-card-kicker">${isNew ? words.newCatch : isBest ? words.bestCatch : words.caught}</p>
      <h3 id="fishing-card-title">${esc(f.name)}</h3>
      <p class="fishing-card-size">${fishStars(f)} <span>${words.size(size)}</span></p>
      ${starBadge}
      ${entry && entry.n > 1 ? `<p class="fishing-card-best">${words.best(entry.best, entry.n)}</p>` : ''}
      <p class="fishing-card-note">${esc(f.note)}</p>
      ${actions}`
  }

  private renderOverflowConfirm() {
    const pending = this.pendingOverflow
    if (!pending) return
    this.card.innerHTML = `
      <div class="fishing-card-art">${fishArt(pending.fish)}</div>
      <p class="fishing-card-kicker">${esc(words.confirmRareTitle)}</p>
      <h3 id="fishing-card-title">${esc(pending.fish.name)}</h3>
      <p class="fishing-card-note">${esc(words.confirmRareSingle(pending.fish.name, pending.fish.stars, pending.price))}</p>
      <div class="fishing-card-actions">
        <button type="button" class="chip soft" data-act="cancel-overflow-sell">${esc(words.cancel)}</button>
        <button type="button" class="chip" data-act="sell-overflow">${esc(words.sell)}</button>
      </div>`
    this.card.querySelector<HTMLButtonElement>('[data-act="cancel-overflow-sell"]')?.focus({ preventScroll: true })
  }

  private lost() {
    this.reel.classList.add('done')
    this.returnToCast?.focus({ preventScroll: true })
    this.audio.fishing('lost')
    navigator.vibrate?.(120)
    this.finishCast()
    this.say('It got away… Cast again!')
  }

  private clearTimers() {
    if (this.approachTimer) { clearTimeout(this.approachTimer); this.approachTimer = 0 }
    if (this.reelHideTimer) { clearTimeout(this.reelHideTimer); this.reelHideTimer = 0 }
    if (this.strikeDownTimer) { clearTimeout(this.strikeDownTimer); this.strikeDownTimer = 0 }
    if (this.strikeKeyTimer) { clearTimeout(this.strikeKeyTimer); this.strikeKeyTimer = 0 }
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  private finishCast() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    if (this.reelHideTimer) clearTimeout(this.reelHideTimer)
    this.reelHideTimer = window.setTimeout(() => {
      this.reelHideTimer = 0
      if (this.state !== 'reel') this.reel.hidden = true
    }, 500)
    this.state = 'landing'
    this.t0 = performance.now()
  }

  private reelIn(message: string) {
    this.clearTimers()
    this.approaching = false
    this.nibbles = []
    if (document.activeElement === this.strike) this.returnToCast?.focus({ preventScroll: true })
    this.reel.hidden = true
    this.bang.hidden = true
    this.state = this.state === 'idle' ? 'idle' : 'landing'
    this.t0 = performance.now()
    this.say(message)
  }

  private reset() {
    this.clearTimers()
    this.state = 'idle'
    this.approaching = false
    this.approachAt = 0
    this.biteAt = Infinity
    this.nibbles = []
    this.lastNibbleAt = -Infinity
    this.strikeDownActive = false
    this.strikeKeyActive = false
    this.reel.hidden = true
    this.bang.hidden = true
    this.bobber.visible = this.line.visible = this.shadow.visible = false
    this.shadowMat.opacity = 0
    for (const r of this.rings) r.m.visible = false
    this.exp.idleCap = true
    this.shackBtn.disabled = false
    this.exp.controls.enabled = !this.exp.tweening
  }

  private hideCard(focus = true) {
    if (this.card.hidden) return
    this.card.hidden = true
    this.confirmingOverflow = false
    if (focus) this.returnFocus?.focus?.({ preventScroll: true })
  }

  // ------------------------------------------------------------------ the tackle shack (task 102)
  openShack(tab: ShackTab = 'inventory') {
    if (this.state !== 'idle') return
    this.returnFocus = document.activeElement as HTMLElement | null
    this.shack.open(this.shackBtn, tab)
  }

  openJournal() {
    this.openShack('journal')
  }

  private say(text: string) { this.hint.textContent = text; this.hint.classList.toggle('empty', !text) }

  // ------------------------------------------------------------------ every frame
  update(t: number, dt: number) {
    if (!this.active) return
    const n = this.exp.dayNight.night
    for (const { m, day, night } of this.mats) m.color.setRGB(day[0] + (night[0] - day[0]) * n, day[1] + (night[1] - day[1]) * n, day[2] + (night[2] - day[2]) * n)
    this.updateGearLighting(t)
    this.placeRod()
    const now = performance.now(), s = (now - this.t0) / 1000
    const b = this.bobber.position
    switch (this.state) {
      case 'casting': {
        const k = this.exp.reducedMotion ? 1 : Math.min(1, s / 0.75)
        b.lerpVectors(this.from, this.target, k)
        b.y += Math.sin(Math.PI * k) * 1.1
        if (k >= 1) {
          b.copy(this.target)
          this.state = 'waiting'
          this.t0 = now
          this.approaching = false
          this.nibbles = []
          this.biteAt = Infinity
          const waitMs = biteDelay({ rod: this.castRod, bait: this.castBait })
          this.approachAt = now + waitMs
          this.nextIdleRippleAt = now + 1500 + Math.random() * 800
          if (this.approachTimer) clearTimeout(this.approachTimer)
          this.approachTimer = window.setTimeout(() => {
            this.approachTimer = 0
            this.startApproach()
          }, waitMs)
          this.ripple(0.5)
          this.audio.fishing('splash')
          this.say('Wait for it…')
        }
        break
      }
      case 'waiting': {
        const bob = this.exp.reducedMotion ? 0 : Math.sin(t * 2.3) * 0.012
        b.set(this.target.x, this.surface + bob, this.target.z)
        if (!this.approaching) {
          if (now >= this.nextIdleRippleAt) {
            this.ripple(0.3)
            this.nextIdleRippleAt = now + 1700 + Math.random() * 900
          }
          if (now >= this.approachAt) this.startApproach(now)
          break
        }
        if (this.nibbles.length && now >= this.nibbles[0]) {
          this.nibbles.shift()
          this.lastNibbleAt = now
          this.ripple(0.24)
          this.audio.fishing('nibble')
        }
        if (!this.exp.reducedMotion && now - this.lastNibbleAt < 260) {
          b.y -= Math.sin(((now - this.lastNibbleAt) / 260) * Math.PI) * 0.025
        }
        this.updateShadow(now, t, dt)
        if (now >= this.biteAt) this.bite()
        break
      }
      case 'bite': {
        b.set(this.target.x, this.surface - 0.05 - Math.abs(Math.sin(s * 18)) * 0.02, this.target.z)
        this.updateShadow(now, t, dt)
        this.placeBang()
        if (s > BITE_WINDOW[this.opts.easy() ? 1 : 0]) this.reelIn('Too slow! It took the bait and swam off.')
        break
      }
      case 'reel': {
        b.set(this.target.x + Math.sin(t * 9) * 0.03, this.surface - 0.03, this.target.z + Math.cos(t * 7) * 0.03)
        if (Math.random() < dt * 2.5) this.ripple(0.18)
        break
      }
      case 'landing': {
        if (this.shadow.visible) {
          this.shadow.position.x += Math.sin(this.fishYaw) * 0.45 * dt
          this.shadow.position.z += Math.cos(this.fishYaw) * 0.45 * dt
          this.shadowMat.opacity = Math.max(0, this.shadowMat.opacity - dt * 2.6)
          if (!this.exp.reducedMotion) this.fishTail.rotation.y = Math.sin(t * 24) * 0.35
          if (this.shadowMat.opacity <= 0.01) this.shadow.visible = false
        }
        // reel the bobber back to the rod tip
        const k = Math.min(1, s / 0.45)
        this.tipLocal(this.tmp)
        b.lerpVectors(this.target, this.tmp, k * k)
        if (k >= 1) this.reset()
        break
      }
    }
    this.bobber.rotation.z = this.state === 'reel' ? Math.sin(t * 11) * 0.3 : 0
    this.drawLine()
    for (const r of this.rings) {
      if (!r.m.visible) continue
      r.t += dt / 1.4
      if (r.t >= 1) { r.m.visible = false; continue }
      const sc = r.size * (0.15 + r.t)
      r.m.scale.set(sc, sc, sc)
      ;(r.m.material as MeshBasicMaterial).opacity = 0.55 * (1 - r.t) ** 1.5
    }
  }

  private startApproach(now = performance.now()) {
    if (!this.active || this.state !== 'waiting' || this.approaching) return
    if (this.approachTimer) { clearTimeout(this.approachTimer); this.approachTimer = 0 }
    this.approaching = true
    this.chooseFish()
    const span = APPROACH_DURATION[0] + Math.random() * (APPROACH_DURATION[1] - APPROACH_DURATION[0])
    this.biteAt = now + span
    const nibbleCount = Math.random() < 0.25 ? 1 : Math.random() < 0.7 ? 2 : 3
    this.nibbles = []
    for (let i = 0; i < nibbleCount; i++) {
      const frac = 0.42 + (i / Math.max(1, nibbleCount)) * 0.42 + (Math.random() - 0.5) * 0.06
      this.nibbles.push(now + span * Math.min(0.88, Math.max(0.36, frac)))
    }
    this.spawnShadow(now)
  }

  private spawnShadow(now: number) {
    this.fishScale = 0.5 + Math.sqrt(this.size / 60) * 0.8
    this.shadow.scale.setScalar(this.fishScale)
    this.noticeAt = now + 340 + Math.random() * 340
    this.approachedNotice = false
    this.lastNibbleAt = -Infinity

    const dist = 0.72 + Math.random() * 0.38
    const startAngle = Math.random() * Math.PI * 2
    const worldTest = new Vector3()
    const ndcTest = new Vector2()
    let chosen: Vector3 | null = null

    for (let k = 0; k < 12; k++) {
      const a = startAngle + (k * Math.PI * 2) / 12
      const cand = new Vector3(this.target.x + Math.cos(a) * dist, this.surface, this.target.z + Math.sin(a) * dist)
      this.exp.island.group.localToWorld(worldTest.copy(cand)).project(this.exp.camera)
      ndcTest.set(worldTest.x, worldTest.y)
      if (Math.abs(ndcTest.x) <= 0.92 && Math.abs(ndcTest.y) <= 0.92 && this.exp.pick(ndcTest).id === 'fishing') {
        const mid = cand.clone().lerp(this.target, 0.5)
        this.exp.island.group.localToWorld(worldTest.copy(mid)).project(this.exp.camera)
        ndcTest.set(worldTest.x, worldTest.y)
        if (this.exp.pick(ndcTest).id === 'fishing') { chosen = cand; break }
      }
    }
    this.fishSpawn.copy(chosen ?? new Vector3(this.target.x + (Math.random() - 0.5) * 0.35, this.surface, this.target.z + 0.6))
    this.fishPos.copy(this.fishSpawn)
    const toTargetYaw = Math.atan2(this.target.x - this.fishPos.x, this.target.z - this.fishPos.z)
    this.fishYaw = toTargetYaw + (Math.random() < 0.5 ? 1.15 : -1.15)
    this.shadowAlpha = 0
    this.shadowMat.opacity = 0
    this.shadow.position.set(this.fishPos.x, this.surface + 0.004, this.fishPos.z)
    this.shadow.rotation.y = this.fishYaw
    this.shadow.visible = true
  }

  private updateShadow(now: number, t: number, dt: number) {
    if (!this.shadow.visible) return
    const n = this.exp.dayNight.night
    this.shadowAlpha = Math.min(1, this.shadowAlpha + dt * (this.exp.reducedMotion ? 5 : 2.6))
    this.shadowMat.opacity = (0.48 + 0.12 * n) * this.shadowAlpha

    const dx = this.target.x - this.fishPos.x
    const dz = this.target.z - this.fishPos.z
    const dist = Math.hypot(dx, dz)
    const goalYaw = dist > 0.004 ? Math.atan2(dx, dz) : this.fishYaw

    if (this.state === 'bite') {
      // Lunge directly under the bobber on the real bite
      this.fishPos.x += (this.target.x - this.fishPos.x) * Math.min(1, dt * 14)
      this.fishPos.z += (this.target.z - this.fishPos.z) * Math.min(1, dt * 14)
      this.fishYaw += shortestAngle(this.fishYaw, goalYaw) * Math.min(1, dt * 12)
      this.fishTail.rotation.y = this.exp.reducedMotion ? 0 : Math.sin(t * 22) * 0.42
      this.shadow.position.set(this.fishPos.x, this.surface + 0.004, this.fishPos.z)
      this.shadow.rotation.y = this.fishYaw
      return
    }

    let speed = 0.04
    const stopDist = 0.17 * this.fishScale + 0.09
    if (now < this.noticeAt) {
      // Gentle initial drift before spotting the bobber
      this.fishPos.x += Math.sin(this.fishYaw) * speed * dt
      this.fishPos.z += Math.cos(this.fishYaw) * speed * dt
    } else {
      if (!this.approachedNotice) {
        this.approachedNotice = true
        this.say('A fish is approaching…')
      }
      const turnRate = this.exp.reducedMotion ? 10 : 5.5
      this.fishYaw += shortestAngle(this.fishYaw, goalYaw) * Math.min(1, dt * turnRate)
      if (Math.abs(shortestAngle(this.fishYaw, goalYaw)) < 0.65 && dist > stopDist) {
        speed = Math.min(0.42, (dist - stopDist) * 1.45 + 0.14)
        const step = Math.min(dist - stopDist, speed * dt)
        this.fishPos.x += Math.sin(this.fishYaw) * step
        this.fishPos.z += Math.cos(this.fishYaw) * step
      }
    }

    // Crisp forward nose lunge on each nibble, pulling right back before next lunge
    const nibElapsed = (now - this.lastNibbleAt) / 280
    const lunge = nibElapsed >= 0 && nibElapsed < 1 ? Math.sin(nibElapsed * Math.PI) * 0.11 : 0
    this.shadow.position.set(
      this.fishPos.x + Math.sin(this.fishYaw) * lunge,
      this.surface + 0.004,
      this.fishPos.z + Math.cos(this.fishYaw) * lunge,
    )
    this.shadow.rotation.y = this.fishYaw
    const wagFreq = 5 + speed * 14 + (lunge > 0 ? 9 : 0)
    this.fishTail.rotation.y = this.exp.reducedMotion ? 0 : Math.sin(t * wagFreq) * (0.14 + Math.min(0.24, speed * 0.5))
  }

  private chooseFish() {
    this.fish = pickFish(this.exp.dayNight.phase, localSeason(), this.castBait, Math.random, this.castRod)
    this.size = pickSize(this.fish)
  }

  private bite() {
    this.state = 'bite'
    this.t0 = performance.now()
    if (!this.fish) this.chooseFish()
    this.ripple(0.6)
    this.audio.fishing('bite')
    navigator.vibrate?.(60)
    this.bang.hidden = false
    this.placeBang()
    this.say(coarse() ? 'A bite! Tap!' : 'A bite! Click or press Space!')
  }

  private ripple(size: number) {
    const r = this.rings.find((x) => !x.m.visible) ?? this.rings[0]
    r.t = 0
    r.size = size
    r.m.visible = true
    r.m.position.set(this.target.x, this.surface + 0.006, this.target.z)
  }

  /** the rod hangs off the lower right of the view, its tip a little above the middle */
  private placeRod() {
    const cam = this.exp.camera
    const fwd = cam.getWorldDirection(new Vector3())
    const right = new Vector3().crossVectors(fwd, cam.up).normalize()
    const up = new Vector3().crossVectors(right, fwd).normalize()
    const near = Math.max(cam.near * 1.6, 1.4)
    const side = Math.min(1, cam.aspect / 1.28)
    const base = cam.position.clone().addScaledVector(fwd, near).addScaledVector(right, near * 0.46 * side).addScaledVector(up, -near * 0.32)
    const pull = this.exp.reducedMotion ? 0 : Math.max(0, 1 - (performance.now() - this.strikeAt) / 200) * 0.045
    const tension = this.state === 'reel' ? 0.045 + pull : 0
    const tip = cam.position.clone().addScaledVector(fwd, near * 1.8).addScaledVector(right, near * 0.43 * side).addScaledVector(up, near * (0.10 - tension))
    this.rod.position.copy(base)
    const dir = tip.clone().sub(base)
    this.rod.scale.set(1, dir.length(), 1)
    this.rod.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize())
    this.rod.updateMatrixWorld(true)
    this.tipWorld.copy(this.rodModel.tipOffset).applyMatrix4(this.rod.matrixWorld)
  }
  private tipWorld = new Vector3()
  private tipLocal(out: Vector3) { return this.exp.island.group.worldToLocal(out.copy(this.tipWorld)) }

  private placeBang() {
    const v = this.tmp.copy(this.bobber.position)
    v.y += 0.25
    this.exp.island.group.localToWorld(v).project(this.exp.camera)
    this.bang.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`
    this.bang.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`
  }

  private drawLine() {
    if (!this.line.visible) return
    const a = this.tipLocal(new Vector3()), b = this.bobber.position.clone()
    b.y += this.bobberModel?.lineAnchorY ?? 0.06
    const taut = this.state === 'reel' || this.state === 'bite' ? 0.05 : this.state === 'casting' ? 0.15 : 0.35
    const sag = a.distanceTo(b) * taut
    const arr = this.linePos.array as Float32Array
    for (let k = 0; k <= 24; k++) {
      const u = k / 24
      arr[k * 3] = a.x + (b.x - a.x) * u
      arr[k * 3 + 1] = a.y + (b.y - a.y) * u - Math.sin(Math.PI * u) * sag
      arr[k * 3 + 2] = a.z + (b.z - a.z) * u
    }
    this.linePos.needsUpdate = true
  }
}
