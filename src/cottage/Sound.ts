/**
 * The room's sound, generated like the island's (nothing pre-recorded): the fire crackling in time with its flicker
 * over a low rumble, a louder burst when it's poked, the cat's purr, small UI sounds, the record player's lofi
 * (src/audio/Lofi.ts, task 38) and the weather outside: rain on the roof and the glass, or a muffled snowy wind.
 * Built on the first gesture, as browsers require. Follows the island's settings: mute, master volume, ambience and
 * effects levels.
 */
import { saveSettings, settings } from '../core/settings'
import { Lofi, PIECES } from '../audio/Lofi'

export type Weather = 'clear' | 'rain' | 'snow'
export type AmbienceChannel = 'fire' | 'rain' | 'snow' | 'room'
export interface AmbienceLevels {
  fire: number
  rain: number
  snow: number
  room: number
}
export const DEFAULT_AMBIENCE_LEVELS: Readonly<AmbienceLevels> = {
  fire: 1,
  rain: 1,
  snow: 1,
  room: 0.55,
}

export class Sound {
  ctx: AudioContext | null = null
  muted = settings.muted
  private master!: GainNode
  private amb!: GainNode
  private fireBus!: GainNode
  private roomBus!: GainNode
  private fx!: GainNode
  private music!: GainNode
  private noise!: AudioBuffer   // white: crackles and hiss
  private brown!: AudioBuffer   // deep: the rumble, the whoomph, the purr
  private rumble!: GainNode
  private nextCrack = 0
  private lofi: Lofi | null = null
  private track = 0
  private weather: Weather = 'clear'
  private beds: Record<Exclude<Weather, 'clear'>, GainNode> | null = null
  private nextDrop = 0
  private ambienceOn = false
  private musicLevel = 0.8
  private levels: AmbienceLevels = { ...DEFAULT_AMBIENCE_LEVELS }

  start() {
    if (this.ctx) { void this.ctx.resume(); return }
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return
    const ctx = (this.ctx = new AC())
    this.master = ctx.createGain()
    this.master.gain.value = 0
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 3
    this.master.connect(comp).connect(ctx.destination)
    this.amb = ctx.createGain(); this.amb.connect(this.master)
    this.fireBus = ctx.createGain(); this.fireBus.gain.value = this.levels.fire; this.fireBus.connect(this.amb)
    this.roomBus = ctx.createGain(); this.roomBus.gain.value = this.levels.room; this.roomBus.connect(this.amb)
    this.fx = ctx.createGain(); this.fx.connect(this.master)
    this.music = ctx.createGain(); this.music.gain.value = 0; this.music.connect(this.master)
    const len = ctx.sampleRate * 2
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate)
    const wd = this.noise.getChannelData(0), bd = this.brown.getChannelData(0)
    let b = 0
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; wd[i] = w; b = (b + 0.02 * w) / 1.02; bd[i] = b * 3.5 }
    // the fire's low rumble: brown noise, low-passed
    const src = ctx.createBufferSource(); src.buffer = this.brown; src.loop = true
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180
    this.rumble = ctx.createGain(); this.rumble.gain.value = 0.16
    src.connect(lp).connect(this.rumble).connect(this.fireBus)
    src.start()
    this.roomToneBed()
    this.lofi = new Lofi(ctx, this.music)
    this.beds = { rain: this.rainBed(), snow: this.snowBed() }
    this.setWeather(this.weather)
    this.setVolumes()
  }

  setVolumes() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9 * settings.volume, t, 0.3)
    this.amb.gain.setTargetAtTime(this.ambienceOn ? settings.ambience : 0, t, 0.2)
    this.fx.gain.setTargetAtTime(settings.effects, t, 0.2)
    this.fireBus.gain.setTargetAtTime(this.levels.fire, t, 0.08)
    this.roomBus.gain.setTargetAtTime(this.levels.room, t, 0.08)
    if (this.beds) {
      this.beds.rain.gain.setTargetAtTime(this.weather === 'rain' ? this.levels.rain : 0, t, 0.15)
      this.beds.snow.gain.setTargetAtTime(this.weather === 'snow' ? this.levels.snow : 0, t, 0.15)
    }
  }

  setAmbience(on: boolean) {
    this.ambienceOn = on
    this.setVolumes()
  }

  getAmbience() { return this.ambienceOn }
  getWeather() { return this.weather }
  getChannelLevels(): AmbienceLevels { return { ...this.levels } }

  setChannelLevels(levels: Partial<AmbienceLevels>) {
    for (const k of ['fire', 'rain', 'snow', 'room'] as const) {
      const v = levels[k]
      if (typeof v === 'number' && Number.isFinite(v)) {
        this.levels[k] = Math.max(0, Math.min(1, v))
      }
    }
    this.setVolumes()
  }

  setChannelLevel(channel: AmbienceChannel, level: number) {
    if (!Number.isFinite(level)) return
    this.levels[channel] = Math.max(0, Math.min(1, level))
    if (!this.ctx) return
    const t = this.ctx.currentTime
    if (channel === 'fire') this.fireBus.gain.setTargetAtTime(this.levels.fire, t, 0.06)
    else if (channel === 'room') this.roomBus.gain.setTargetAtTime(this.levels.room, t, 0.06)
    else if (channel === 'rain' && this.beds) {
      this.beds.rain.gain.setTargetAtTime(this.weather === 'rain' ? this.levels.rain : 0, t, 0.08)
    } else if (channel === 'snow' && this.beds) {
      this.beds.snow.gain.setTargetAtTime(this.weather === 'snow' ? this.levels.snow : 0, t, 0.08)
    }
  }

  setMusicVolume(level: number) {
    this.musicLevel = level
    if (this.ctx) this.music.gain.setTargetAtTime(this.isPlaying ? level : 0, this.ctx.currentTime, 0.16)
  }

  toggle() {
    this.muted = !this.muted
    saveSettings({ muted: this.muted })
    if (!this.ctx) this.start()
    this.setVolumes()
    return this.muted
  }

  /** called every frame: crackles come thicker and louder as the fire flares */
  update(level: number) {
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running' || !this.ambienceOn) return
    const now = ctx.currentTime
    this.rumble.gain.setTargetAtTime(0.1 + level * 0.07, now, 0.1)
    if (this.levels.fire > 0.001) {
      while (this.nextCrack < now + 0.1) {
        if (this.nextCrack < now) this.nextCrack = now
        this.crack(this.nextCrack, 0.05 + Math.random() * 0.12 * level)
        this.nextCrack += (0.04 + Math.random() * 0.28) / Math.max(0.5, level)
      }
    } else {
      this.nextCrack = now
    }
    // rain: drops ticking on the glass, a dozen a second, thickest at full rain
    if (this.weather === 'rain' && this.levels.rain > 0.001) {
      if (this.nextDrop < now) this.nextDrop = now
      while (this.nextDrop < now + 0.1) { this.drop(this.nextDrop); this.nextDrop += 0.02 + Math.random() * 0.14 }
    } else {
      this.nextDrop = now
    }
  }

  /** one crackle: a click of filtered noise with a fast decay */
  private crack(at: number, gain: number) {
    const ctx = this.ctx!
    const s = ctx.createBufferSource(); s.buffer = this.noise
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900 + Math.random() * 3200; bp.Q.value = 1.4
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(gain, at + 0.002)
    g.gain.exponentialRampToValueAtTime(0.0008, at + 0.02 + Math.random() * 0.05)
    s.connect(bp).connect(g).connect(this.fireBus)
    s.start(at, Math.random() * 1.5, 0.1)
  }

  /** a poke: a run of loud crackles and a whoomph */
  poke() {
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime
    for (let i = 0; i < 14; i++) this.crack(now + i * 0.03 + Math.random() * 0.05, 0.25 + Math.random() * 0.3)
    const s = ctx.createBufferSource(); s.buffer = this.brown
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'
    lp.frequency.setValueAtTime(300, now); lp.frequency.exponentialRampToValueAtTime(1600, now + 0.25); lp.frequency.exponentialRampToValueAtTime(200, now + 0.9)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.5, now + 0.08); g.gain.exponentialRampToValueAtTime(0.001, now + 1.0)
    s.connect(lp).connect(g).connect(this.fx)
    s.start(now, 0, 1.1)
  }

  /** the cat purrs: low noise pulsing ~26 times a second, for a couple of seconds */
  purr() {
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime
    const s = ctx.createBufferSource(); s.buffer = this.brown
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260
    const am = ctx.createGain(); am.gain.value = 0
    const lfo = ctx.createOscillator(); lfo.frequency.value = 26
    const depth = ctx.createGain(); depth.gain.value = 0.5
    lfo.connect(depth).connect(am.gain)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, now); env.gain.linearRampToValueAtTime(0.9, now + 0.3)
    env.gain.setValueAtTime(0.9, now + 2.0); env.gain.linearRampToValueAtTime(0, now + 2.8)
    s.connect(lp).connect(am).connect(env).connect(this.fx)
    s.start(now, 0, 2.9); lfo.start(now); lfo.stop(now + 2.9)
  }

  /**
   * the kettle: a hiss of steam building over a second or so, then a soft two-note whistle that rises, wavers and
   * dies away as it comes off the heat (about four seconds in all)
   */
  kettle() {
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9
    bp.frequency.setValueAtTime(1400, now); bp.frequency.exponentialRampToValueAtTime(4200, now + 1.6)
    const hiss = ctx.createGain()
    hiss.gain.setValueAtTime(0, now); hiss.gain.linearRampToValueAtTime(0.12, now + 1.4)
    hiss.gain.setValueAtTime(0.12, now + 3.0); hiss.gain.linearRampToValueAtTime(0, now + 4.2)
    s.connect(bp).connect(hiss).connect(this.fx)
    s.start(now); s.stop(now + 4.3)
    const t0 = now + 1.1
    const vib = ctx.createOscillator(); vib.frequency.value = 5.5
    const vibDepth = ctx.createGain(); vibDepth.gain.value = 14
    vib.connect(vibDepth)
    const whistle = ctx.createGain()
    whistle.gain.setValueAtTime(0, t0); whistle.gain.linearRampToValueAtTime(0.05, t0 + 0.7)
    whistle.gain.setValueAtTime(0.05, t0 + 2.0); whistle.gain.exponentialRampToValueAtTime(0.0005, t0 + 3.0)
    whistle.connect(this.fx)
    for (const [f, k] of [[1480, 1], [1975, 0.55]] as const) {
      const o = ctx.createOscillator(); o.type = 'sine'
      o.frequency.setValueAtTime(f * 0.86, t0); o.frequency.exponentialRampToValueAtTime(f, t0 + 0.9)
      vibDepth.connect(o.frequency)
      const g = ctx.createGain(); g.gain.value = k
      o.connect(g).connect(whistle)
      o.start(t0); o.stop(t0 + 3.1)
    }
    vib.start(t0); vib.stop(t0 + 3.1)
  }

  private blip(freq: number, gain: number, at = 0) {
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime + at
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.35)
    o.connect(g).connect(this.fx)
    o.start(t); o.stop(t + 0.4)
  }
  chatTick() { this.blip(1318, 0.018) }
  hover() { this.blip(1046.5, 0.03) }
  click() { this.blip(784, 0.05); this.blip(1174.7, 0.04, 0.07) }
  todoCheck() {
    if (!this.ctx || this.muted) return
    this.blip(587.33, 0.045, 0)
    this.blip(880, 0.055, 0.065)
  }
  todoUncheck() {
    if (!this.ctx || this.muted) return
    this.blip(440, 0.025, 0)
  }
  /** Gentle pomodoro chime (task 113), routed through effects so mute and volumes apply. */
  pomodoroChime(kind: 'focus-done' | 'break-done') {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const now = ctx.currentTime
    const notes = kind === 'focus-done' ? [523.25, 659.25, 783.99] : [659.25, 587.33, 880]
    notes.forEach((freq, i) => {
      const t = now + i * 0.16
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.value = freq
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.065 - i * 0.008, t + 0.025)
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.25)
      o.connect(g).connect(this.fx)
      o.start(t)
      o.stop(t + 1.3)
    })
  }

  /** Unwrapping a Christmas tree present (task 106): lid pop + warm sparkle chord. */
  present() {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime
    const pop = ctx.createOscillator()
    const pg = ctx.createGain()
    pop.type = 'sine'
    pop.frequency.setValueAtTime(220, t)
    pop.frequency.exponentialRampToValueAtTime(620, t + 0.08)
    pg.gain.setValueAtTime(0, t)
    pg.gain.linearRampToValueAtTime(0.11, t + 0.01)
    pg.gain.exponentialRampToValueAtTime(0.0008, t + 0.14)
    pop.connect(pg).connect(this.fx)
    pop.start(t)
    pop.stop(t + 0.16)
    ;[523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.blip(f, 0.036 - i * 0.003, 0.05 + i * 0.055)
    })
  }

  /** hinged fragrance cabinet latch & soft wooden door swing (task 26) */
  closet(opening: boolean) {
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime
    // gentle latch click
    this.blip(opening ? 640 : 480, 0.035, 0.0)
    // short timber creak via swept narrow bandpass on brown noise
    const s = ctx.createBufferSource()
    s.buffer = this.brown
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 6.5
    bp.frequency.setValueAtTime(opening ? 230 : 340, now)
    bp.frequency.exponentialRampToValueAtTime(opening ? 350 : 210, now + 0.34)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, now)
    g.gain.linearRampToValueAtTime(0.14, now + 0.04)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36)
    s.connect(bp).connect(g).connect(this.fx)
    s.start(now, 0.2, 0.38)
  }

  get isPlaying() { return !!this.lofi?.playing }
  get trackIndex() { return this.track }
  get trackCount() { return PIECES.length }

  /** drop the needle (or lift it); `track` picks the record */
  setRecord(on: boolean, track = this.track) {
    if (!this.ctx) this.start()
    const ctx = this.ctx
    this.track = ((track % PIECES.length) + PIECES.length) % PIECES.length
    if (!ctx || !this.lofi) return
    this.music.gain.setTargetAtTime(on ? this.musicLevel : 0, ctx.currentTime, 0.2)
    if (on) this.lofi.play(this.track)
    else this.lofi.stop()
  }
  /** the next record (playing straight away) */
  nextRecord() { this.setRecord(true, this.track + 1) }

  /** The weather outside: its sound fades over a couple of seconds. The fire crackles through all of them. */
  setWeather(w: Weather) {
    this.weather = w
    const ctx = this.ctx, beds = this.beds
    if (!ctx || !beds) return
    const t = ctx.currentTime
    beds.rain.gain.setTargetAtTime(w === 'rain' ? this.levels.rain : 0, t, 0.8)
    beds.snow.gain.setTargetAtTime(w === 'snow' ? this.levels.snow : 0, t, 0.8)
  }

  /** quiet room tone: warm wooden interior air floor, breathing very slowly */
  private roomToneBed() {
    const ctx = this.ctx!
    const src = ctx.createBufferSource(); src.buffer = this.brown; src.loop = true
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 280
    const g = ctx.createGain(); g.gain.value = 0.065
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05
    const depth = ctx.createGain(); depth.gain.value = 0.015
    lfo.connect(depth).connect(g.gain)
    src.connect(lp).connect(g).connect(this.roomBus)
    src.start(0, 0.4); lfo.start()
  }

  /** rain on the roof: a wash of filtered noise over a low drum of the roof boards */
  private rainBed() {
    const ctx = this.ctx!
    const bed = ctx.createGain(); bed.gain.value = 0; bed.connect(this.amb)
    const wash = ctx.createBufferSource(); wash.buffer = this.noise; wash.loop = true
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600
    const wg = ctx.createGain(); wg.gain.value = 0.11
    wash.connect(hp).connect(lp).connect(wg).connect(bed)
    const roof = ctx.createBufferSource(); roof.buffer = this.brown; roof.loop = true
    const rl = ctx.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 340
    const rg = ctx.createGain(); rg.gain.value = 0.22
    roof.connect(rl).connect(rg).connect(bed)
    // a slow swell, so it's never a flat hiss
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09
    const depth = ctx.createGain(); depth.gain.value = 0.035
    lfo.connect(depth).connect(wg.gain)
    wash.start(); roof.start(0, 0.7); lfo.start()
    return bed
  }

  /** snow: the wind outside, muffled, rising and falling slowly */
  private snowBed() {
    const ctx = this.ctx!
    const bed = ctx.createGain(); bed.gain.value = 0; bed.connect(this.amb)
    const src = ctx.createBufferSource(); src.buffer = this.brown; src.loop = true
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 380; bp.Q.value = 0.6
    const g = ctx.createGain(); g.gain.value = 0.42
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07
    const depth = ctx.createGain(); depth.gain.value = 0.22
    lfo.connect(depth).connect(g.gain)
    const sweep = ctx.createOscillator(); sweep.frequency.value = 0.045
    const sd = ctx.createGain(); sd.gain.value = 140
    sweep.connect(sd).connect(bp.frequency)
    src.connect(bp).connect(g).connect(bed)
    src.start(0, 1.1); lfo.start(); sweep.start()
    return bed
  }

  /** one raindrop on the window: a tiny bright tick */
  private drop(at: number) {
    const ctx = this.ctx!
    const s = ctx.createBufferSource(); s.buffer = this.noise
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2500 + Math.random() * 3500; bp.Q.value = 3
    const g = ctx.createGain()
    const v = 0.03 + Math.random() * 0.05
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.001); g.gain.exponentialRampToValueAtTime(0.0005, at + 0.025)
    s.connect(bp).connect(g).connect(this.beds!.rain)
    s.start(at, Math.random() * 1.8, 0.04)
  }
}
