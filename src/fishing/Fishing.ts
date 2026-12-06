import './fishing.css'
import {
  BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial,
  RingGeometry, SphereGeometry, Vector2, Vector3,
} from 'three'
import type { Ambient } from '../audio/Ambient'
import type { Experience } from '../core/Experience'
import { FISH, fishSvg, journalItems, loadJournal, pickFish, pickSize, record, type Fish } from './fish'

/*
 * Fishing at the pond (task 42). At the fishing view a click on the water casts: the bobber arcs out on its line,
 * settles, nibbles, and after 3-10 s it dips and a "!" pops up. Hook it within about a second and the reel opens:
 * hold (the mouse, a finger or Space) to lift the catch zone, let go and it sinks; keep the fish inside it to fill
 * the bar. Full, and it's caught (into the journal); empty, and it gets away. Escape reels in. Space casts too, out
 * ahead of the dock, so the whole game works from the keyboard.
 */

type State = 'idle' | 'casting' | 'waiting' | 'bite' | 'reel' | 'landing'

const BITE_WINDOW = [1.0, 1.45]            // seconds to hook it (normal, easier)
const ZONE = [0.26, 0.34]                  // the catch zone's share of the meter
const FILL = [0.3, 0.32]                   // progress per second while the fish is in the zone
const DRAIN = [0.2, 0.14]                  // and while it isn't
const RISE = 3.4, FALL = 2.7, VMAX = 1.7   // the zone's lift and sink (meter heights per second², per second)

const coarse = () => matchMedia('(pointer: coarse)').matches
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export class Fishing {
  /** a cast is out: clicks and keys belong to the game, not the island */
  get busy() { return this.state !== 'idle' }
  private state: State = 'idle'
  private active = false
  private root = new Group()
  private bobber = new Group()
  private line: Line
  private linePos: Float32BufferAttribute
  private rod: Mesh
  private rings: { m: Mesh; t: number; size: number }[] = []
  private mats: { m: MeshBasicMaterial | LineBasicMaterial; day: number[]; night: number[] }[] = []
  private target = new Vector3()
  private from = new Vector3()
  private surface = 0
  private t0 = 0
  private biteAt = 0
  private nibbles: number[] = []
  private fish: Fish | null = null
  private size = 0
  // the reel
  private zone = 0.1; private zoneV = 0; private fishY = 0.2; private fishTo = 0.2; private fishV = 0; private nextTurn = 0
  private progress = 0.3; private holding = false; private lastTick = 0; private raf = 0; private last = 0; private inZone = false
  private ui: HTMLElement
  private reel: HTMLElement
  private bang: HTMLElement
  private card: HTMLElement
  private journal: HTMLElement
  private hint: HTMLElement
  private returnFocus: HTMLElement | null = null
  private tmp = new Vector3()

  constructor(private exp: Experience, private audio: Ambient, private opts: { easy: () => boolean }) {
    // the bobber: red over white, with a little stem, 9 cm across
    const top = this.mat(0xe2513f, 0xff6a4e), low = this.mat(0xf6efe2, 0xbdb7c9)
    const cap = new Mesh(new SphereGeometry(0.045, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), top)
    const cup = new Mesh(new SphereGeometry(0.045, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), low)
    const stem = new Mesh(new CylinderGeometry(0.006, 0.006, 0.06, 5), top)
    stem.position.y = 0.06
    this.bobber.add(cap, cup, stem)
    this.bobber.visible = false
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
    this.root.add(this.bobber, this.line)
    // the rod, held from the lower right of the screen (kept past the near plane)
    this.rod = new Mesh(new CylinderGeometry(0.008, 0.02, 1, 6), this.mat(0x7a5236, 0x3c3550))
    this.rod.geometry.translate(0, 0.5, 0)
    this.rod.visible = false
    this.rod.frustumCulled = false

    this.ui = document.createElement('div')
    this.ui.className = 'fishing-ui'
    this.ui.hidden = true
    this.ui.innerHTML = `
      <p class="fishing-hint" aria-live="polite"></p>
      <button type="button" class="fishing-journal-btn chip">fish journal</button>
      <div class="reel" hidden role="group" aria-label="Reeling in. Hold Space, the mouse button or your finger to lift the catch zone; let go and it sinks. Keep the fish inside it.">
        <div class="reel-track"><div class="reel-zone"></div><div class="reel-fish" aria-hidden="true"></div></div>
        <div class="reel-bar" role="progressbar" aria-label="caught" aria-valuemin="0" aria-valuemax="100"><div class="reel-fill"></div></div>
      </div>
      <div class="fishing-bang" hidden aria-hidden="true">!</div>
      <div class="fishing-card" hidden role="dialog" aria-modal="false" aria-labelledby="fishing-card-title"></div>
      <div class="fishing-journal" hidden role="dialog" aria-modal="true" aria-labelledby="fishing-journal-title"></div>`
    document.body.append(this.ui)
    this.hint = this.ui.querySelector('.fishing-hint')!
    this.reel = this.ui.querySelector('.reel')!
    this.bang = this.ui.querySelector('.fishing-bang')!
    this.card = this.ui.querySelector('.fishing-card')!
    this.journal = this.ui.querySelector('.fishing-journal')!
    this.ui.querySelector('.fishing-journal-btn')!.addEventListener('click', () => this.openJournal())
    this.reel.addEventListener('pointerdown', (e) => { e.preventDefault(); this.press() })
    this.card.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]')
      if (!b) return
      this.hideCard()
      if (b.dataset.act === 'journal') this.openJournal()
      else this.castAhead()
    })
    this.journal.addEventListener('click', (e) => {
      if (e.target === this.journal || (e.target as HTMLElement).closest('[data-close]')) this.closeJournal()
    })
    this.exp.canvas.addEventListener('pointerdown', (e) => { if (this.active && e.isPrimary && this.state !== 'idle') this.press() })
    addEventListener('pointerup', () => this.release())
    addEventListener('pointercancel', () => this.release())
    addEventListener('blur', () => this.release())
    addEventListener('keydown', (e) => {
      if (!this.active || e.key !== ' ' || !this.journal.hidden) return
      if (this.state === 'idle') {
        // a focused button keeps its own Space
        if (!this.card.hidden || (e.target as HTMLElement).closest?.('button, a, input, select, textarea, [contenteditable]')) return
        e.preventDefault()
        if (!e.repeat) this.castAhead()
        return
      }
      e.preventDefault()
      if (!e.repeat) this.press()
    })
    addEventListener('keyup', (e) => { if (e.key === ' ') this.release() })
  }

  /** a material that dims towards its night colour with the island's night */
  private mat(day: number, night: number, line = false) {
    const m = line ? new LineBasicMaterial({ color: day, transparent: true, opacity: 0.85 }) : new MeshBasicMaterial({ color: day })
    const rgb = (c: number) => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255]
    this.mats.push({ m, day: rgb(day), night: rgb(night) })
    return m
  }

  // ------------------------------------------------------------------ the fishing view
  enter() {
    if (this.active) return
    this.active = true
    this.exp.island.group.add(this.root)
    this.exp.scene.add(this.rod)
    this.rod.visible = true
    this.ui.hidden = false
    this.say(coarse() ? 'Tap the water to cast.' : 'Click the water (or press Space) to cast.')
  }

  leave() {
    if (!this.active) return
    this.reset()
    this.closeJournal(false)
    this.hideCard(false)
    this.active = false
    this.root.removeFromParent()
    this.rod.removeFromParent()
    this.ui.hidden = true
  }

  /** Escape: close what's open, or reel in. Returns false when there's nothing to do (the island goes back). */
  escape(): boolean {
    if (!this.journal.hidden) { this.closeJournal(); return true }
    if (!this.card.hidden) { this.hideCard(); return true }
    if (this.state !== 'idle') { this.reelIn('Reeled in.'); return true }
    return false
  }

  /** A click on the pond at the fishing view: cast there (in the island's space). */
  cast(at: Vector3) {
    if (!this.active || this.state !== 'idle' || !this.card.hidden || !this.journal.hidden) return
    this.target.copy(at)
    this.surface = at.y
    this.tipLocal(this.from)
    this.state = 'casting'
    this.t0 = performance.now()
    this.bobber.visible = this.line.visible = true
    this.exp.idleCap = false
    this.exp.controls.enabled = false
    this.audio.fishing('cast')
    this.say('')
  }

  /** Space or "cast again": somewhere on open water in front of the dock (lily pads and reeds pick as not-pond) */
  private castAhead() {
    if (this.exp.tweening) return
    for (let k = 0; k < 16; k++) {
      const hit = this.exp.pick(new Vector2((Math.random() - 0.5) * 0.5, -0.05 - Math.random() * 0.3))
      if (hit.id === 'fishing' && hit.point) return this.cast(this.exp.island.group.worldToLocal(hit.point.clone()))
    }
  }

  // ------------------------------------------------------------------ input
  private press() {
    if (this.state === 'reel') { this.holding = true; return }
    if (this.state === 'bite') { this.hook(); return }
    if (this.state === 'waiting') this.reelIn('Nothing on the line yet. Cast again!')
  }
  private release() { this.holding = false }

  private hook() {
    this.state = 'reel'
    this.bang.hidden = true
    const easy = this.opts.easy() ? 1 : 0
    // the fish starts low, inside the zone, so the first second is yours
    this.fishY = this.fishTo = 0.1 + Math.random() * 0.2; this.fishV = 0; this.nextTurn = performance.now() + 500
    this.zone = Math.max(0, this.fishY - ZONE[easy] / 2); this.zoneV = 0
    this.progress = 0.3
    this.holding = true
    this.reel.style.setProperty('--zone', String(ZONE[easy]))
    this.reel.querySelector('.reel-fish')!.innerHTML = fishSvg(this.fish!)
    this.reel.hidden = false
    this.reel.classList.remove('done')
    this.say('Hold to lift the green zone onto the fish!')
    this.audio.fishing('hook')
    this.last = performance.now()
    cancelAnimationFrame(this.raf)
    this.raf = requestAnimationFrame(this.tick)
  }

  // ------------------------------------------------------------------ the reel, at the display's rate
  private tick = (now: number) => {
    if (this.state !== 'reel') return
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    const f = this.fish!, easy = this.opts.easy() ? 1 : 0
    const zone = ZONE[easy]
    // the zone: lift while held, sink when not, a soft bounce off the bottom
    this.zoneV = Math.max(-VMAX, Math.min(VMAX, this.zoneV + (this.holding ? RISE : -FALL) * dt))
    this.zone += this.zoneV * dt
    if (this.zone < 0) { this.zone = 0; this.zoneV = Math.abs(this.zoneV) > 0.4 ? -this.zoneV * 0.3 : 0 }
    if (this.zone > 1 - zone) { this.zone = 1 - zone; this.zoneV = Math.min(0, this.zoneV) }
    // the fish: a new target now and then, by temper; harder fish turn more often and swim faster
    const d = f.difficulty * (easy ? 0.7 : 1)
    if (now >= this.nextTurn) {
      const r = Math.random()
      let to = this.fishY, wait = 900
      switch (f.temper) {
        case 'calm': to = this.fishY + (r - 0.5) * 0.5; wait = 1100 - d * 500; break
        case 'darting': to = Math.random(); wait = 750 - d * 400; break
        case 'floaty': to = r < 0.3 ? Math.random() * 0.3 : 0.45 + Math.random() * 0.55; wait = 1000 - d * 500; break
        case 'sinker': to = r < 0.2 ? 0.5 + Math.random() * 0.4 : Math.random() * 0.4; wait = 1000 - d * 400; break
        case 'stubborn': to = r < 0.35 ? Math.random() : Math.random() * 0.35; wait = 700 - d * 350; break
      }
      this.fishTo = Math.max(0.02, Math.min(0.98, to))
      this.nextTurn = now + wait * (0.6 + Math.random() * 0.8)
    }
    const speed = 0.32 + d * 1.2 + (f.temper === 'darting' || f.temper === 'stubborn' ? 0.3 : f.temper === 'floaty' ? 0.2 : 0)
    const want = Math.max(-speed, Math.min(speed, (this.fishTo - this.fishY) * 5))
    this.fishV += (want - this.fishV) * Math.min(1, dt * (3 + d * 5))
    this.fishY = Math.max(0, Math.min(1, this.fishY + this.fishV * dt + (f.temper === 'floaty' ? Math.sin(now / 320) * 0.04 * dt : 0)))
    // inside the zone fills the bar, outside drains it
    const inside = this.fishY >= this.zone - 0.02 && this.fishY <= this.zone + zone + 0.02
    this.progress = Math.max(0, Math.min(1, this.progress + (inside ? FILL[easy] : -DRAIN[easy]) * dt))
    if (inside !== this.inZone) { this.inZone = inside; this.reel.classList.toggle('in', inside) }
    if (this.holding && now - this.lastTick > 85) { this.lastTick = now; this.audio.fishing('tick') }
    this.reel.style.setProperty('--at', this.zone.toFixed(4))
    this.reel.style.setProperty('--fish', this.fishY.toFixed(4))
    this.reel.style.setProperty('--p', this.progress.toFixed(4))
    this.reel.querySelector('.reel-bar')!.setAttribute('aria-valuenow', String(Math.round(this.progress * 100)))
    if (this.progress >= 1) return this.caught()
    if (this.progress <= 0) return this.lost()
    this.raf = requestAnimationFrame(this.tick)
  }

  private caught() {
    const f = this.fish!, size = this.size
    const { isNew, isBest } = record(f, size)
    this.audio.fishing('catch')
    navigator.vibrate?.([30, 40, 30])
    this.reel.classList.add('done')
    this.finishCast()
    const j = loadJournal()
    this.returnFocus = document.activeElement as HTMLElement | null
    this.card.innerHTML = `
      <div class="fishing-card-art">${fishSvg(f)}</div>
      <p class="fishing-card-kicker">${isNew ? 'new to your journal!' : isBest ? 'your biggest yet!' : `caught · ${esc(f.rarity)}`}</p>
      <h3 id="fishing-card-title">${esc(f.name)}</h3>
      <p class="fishing-card-size">${size} cm${j[f.id].n > 1 ? ` · best ${j[f.id].best} cm · ${j[f.id].n} caught` : ''}</p>
      <p class="fishing-card-note">${esc(f.note)}</p>
      <div class="fishing-card-actions"><button type="button" class="chip" data-act="again">cast again</button><button type="button" class="chip soft" data-act="journal">fish journal</button></div>`
    this.card.hidden = false
    this.card.querySelector<HTMLButtonElement>('[data-act="again"]')!.focus({ preventScroll: true })
    this.say(`You caught a ${f.name}, ${size} cm!`)
  }

  private lost() {
    this.audio.fishing('lost')
    navigator.vibrate?.(120)
    this.finishCast()
    this.say('It got away… Cast again!')
  }

  private finishCast() {
    cancelAnimationFrame(this.raf)
    window.setTimeout(() => { this.reel.hidden = true }, 600)
    this.state = 'landing'
    this.t0 = performance.now()
    this.holding = false
  }

  private reelIn(message: string) {
    cancelAnimationFrame(this.raf)
    this.reel.hidden = true
    this.bang.hidden = true
    this.state = this.state === 'idle' ? 'idle' : 'landing'
    this.t0 = performance.now()
    this.say(message)
  }

  private reset() {
    cancelAnimationFrame(this.raf)
    this.state = 'idle'
    this.reel.hidden = true
    this.bang.hidden = true
    this.bobber.visible = this.line.visible = false
    for (const r of this.rings) r.m.visible = false
    this.exp.idleCap = true
    this.exp.controls.enabled = !this.exp.tweening
  }

  private hideCard(focus = true) {
    if (this.card.hidden) return
    this.card.hidden = true
    if (focus) this.returnFocus?.focus?.({ preventScroll: true })
  }

  // ------------------------------------------------------------------ the journal
  openJournal() {
    const j = loadJournal()
    const caught = FISH.filter((f) => j[f.id]).length
    this.returnFocus = document.activeElement as HTMLElement | null
    this.journal.innerHTML = `<div class="fishing-journal-sheet">
      <header><div><p class="eyebrow">the pond</p><h2 id="fishing-journal-title">Fish journal</h2><p class="muted">${caught} of ${FISH.length} species caught</p></div>
        <button type="button" class="fishing-close" data-close aria-label="Close the journal">✕</button></header>
      <ul class="fishing-species">${journalItems(j)}</ul>
      <p class="muted fishing-journal-foot">Some fish only bite by day, some only at night (the moon button switches). Reeling too hard? Settings → Easier reeling.</p>
    </div>`
    this.journal.hidden = false
    this.journal.querySelector<HTMLElement>('[data-close]')!.focus()
  }

  private closeJournal(focus = true) {
    if (this.journal.hidden) return
    this.journal.hidden = true
    if (focus) this.returnFocus?.focus?.({ preventScroll: true })
  }

  private say(text: string) { this.hint.textContent = text; this.hint.classList.toggle('empty', !text) }

  // ------------------------------------------------------------------ every frame
  update(t: number, dt: number) {
    if (!this.active) return
    const n = this.exp.dayNight.night
    for (const { m, day, night } of this.mats) m.color.setRGB(day[0] + (night[0] - day[0]) * n, day[1] + (night[1] - day[1]) * n, day[2] + (night[2] - day[2]) * n)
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
          this.biteAt = now + 3000 + Math.random() * 7000
          const left = this.biteAt - now
          this.nibbles = Math.random() < 0.7 ? [now + left * (0.3 + Math.random() * 0.4)] : []
          if (Math.random() < 0.35) this.nibbles.push(now + left * (0.75 + Math.random() * 0.15))
          this.ripple(0.5)
          this.audio.fishing('splash')
          this.say('Wait for it…')
        }
        break
      }
      case 'waiting': {
        b.set(this.target.x, this.surface + Math.sin(t * 2.3) * 0.012, this.target.z)
        if (this.nibbles.length && now >= this.nibbles[0]) {
          this.nibbles.shift()
          this.t0 = now
          this.ripple(0.22)
          this.audio.fishing('nibble')
        }
        if (now - this.t0 < 260) b.y -= Math.sin(((now - this.t0) / 260) * Math.PI) * 0.025
        if (now >= this.biteAt) this.bite()
        break
      }
      case 'bite': {
        b.set(this.target.x, this.surface - 0.05 - Math.abs(Math.sin(s * 18)) * 0.02, this.target.z)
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

  private bite() {
    this.state = 'bite'
    this.t0 = performance.now()
    this.fish = pickFish(this.exp.dayNight.isNight)
    this.size = pickSize(this.fish)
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
    const base = cam.position.clone().addScaledVector(fwd, near).addScaledVector(right, near * 0.62).addScaledVector(up, -near * 0.42)
    const tension = this.state === 'reel' ? 0.06 + (this.holding ? 0.05 : 0) : 0
    const tip = cam.position.clone().addScaledVector(fwd, near * 1.75).addScaledVector(right, near * 0.36).addScaledVector(up, near * (0.06 - tension))
    this.rod.position.copy(base)
    const dir = tip.clone().sub(base)
    this.rod.scale.set(1, dir.length(), 1)
    this.rod.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize())
    this.tipWorld.copy(tip)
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
    b.y += 0.06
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
