/**
 * The room's sound, generated like the island's (nothing pre-recorded): the fire crackling in time with its flicker
 * over a low rumble, a louder burst when it's poked, the cat's purr, small UI sounds, and a record: slow warm chords
 * with a little melody and vinyl hiss (task 38 brings proper lofi). Built on the first gesture, as browsers require.
 * Follows the island's settings: mute, master volume, ambience and effects levels.
 */
import { saveSettings, settings } from '../core/settings'

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
const CHORDS = [[53, 60, 64, 67, 69], [52, 59, 62, 67, 71], [50, 57, 60, 64, 65], [48, 55, 62, 64, 71]]
const PENTA = [72, 74, 76, 79, 81, 84]

export class Sound {
  ctx: AudioContext | null = null
  muted = settings.muted
  private master!: GainNode
  private amb!: GainNode
  private fx!: GainNode
  private music!: GainNode
  private noise!: AudioBuffer   // white: crackles and hiss
  private brown!: AudioBuffer   // deep: the rumble, the whoomph, the purr
  private rumble!: GainNode
  private nextCrack = 0
  private playing = false
  private nextChord = 0
  private chord = 0
  private nextNote = 0
  private hiss: AudioBufferSourceNode | null = null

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
    this.fx = ctx.createGain(); this.fx.connect(this.master)
    this.music = ctx.createGain(); this.music.gain.value = 0; this.music.connect(this.amb)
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
    src.connect(lp).connect(this.rumble).connect(this.amb)
    src.start()
    this.setVolumes()
  }

  setVolumes() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9 * settings.volume, t, 0.3)
    this.amb.gain.setTargetAtTime(settings.ambience, t, 0.2)
    this.fx.gain.setTargetAtTime(settings.effects, t, 0.2)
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
    if (!ctx || ctx.state !== 'running') return
    const now = ctx.currentTime
    this.rumble.gain.setTargetAtTime(0.1 + level * 0.07, now, 0.1)
    while (this.nextCrack < now + 0.1) {
      if (this.nextCrack < now) this.nextCrack = now
      this.crack(this.nextCrack, 0.05 + Math.random() * 0.12 * level)
      this.nextCrack += (0.04 + Math.random() * 0.28) / Math.max(0.5, level)
    }
    if (this.playing) this.tickMusic(now)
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
    s.connect(bp).connect(g).connect(this.amb)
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
  hover() { this.blip(1046.5, 0.03) }
  click() { this.blip(784, 0.05); this.blip(1174.7, 0.04, 0.07) }

  get isPlaying() { return this.playing }

  /** drop the needle (or lift it) */
  setRecord(on: boolean) {
    if (!this.ctx) this.start()
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime
    this.playing = on
    this.music.gain.setTargetAtTime(on ? 0.5 : 0, now, on ? 0.6 : 0.25)
    if (on && !this.hiss) {
      const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500
      const g = ctx.createGain(); g.gain.value = 0.035
      s.connect(hp).connect(g).connect(this.music)
      s.start()
      this.hiss = s
      this.nextChord = now + 0.3
      this.nextNote = now + 1.2
    }
  }

  private tickMusic(now: number) {
    const ctx = this.ctx!
    if (now + 0.2 > this.nextChord) {
      const at = this.nextChord
      for (const m of CHORDS[this.chord]) {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m)
        o.detune.value = (Math.random() - 0.5) * 12
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900
        const g = ctx.createGain()
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.035, at + 0.9); g.gain.setTargetAtTime(0, at + 3.2, 0.6)
        o.connect(lp).connect(g).connect(this.music)
        o.start(at); o.stop(at + 6)
      }
      this.chord = (this.chord + 1) % CHORDS.length
      this.nextChord += 4
    }
    if (now + 0.2 > this.nextNote) {
      const at = this.nextNote
      const chord = CHORDS[(this.chord + CHORDS.length - 1) % CHORDS.length]
      const pool = PENTA.filter((p) => chord.some((c) => (p - c) % 12 === 0)).concat(PENTA.slice(0, 2))
      const m = pool[Math.floor(Math.random() * pool.length)]
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(m)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.05, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, at + 1.4)
      o.connect(g).connect(this.music)
      o.start(at); o.stop(at + 1.5)
      this.nextNote += [0.5, 0.5, 1, 1, 1.5][Math.floor(Math.random() * 5)]
    }
  }
}
