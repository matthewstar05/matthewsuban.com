/**
 * A generated soundscape, nothing pre-recorded: slow warm pad chords, wind that follows the gusts,
 * birdsong by day, crickets at night, the odd wind chime, plus small UI sounds and the music corner's
 * instruments (a plucked guitar, a bowed viola) in the key of the chord that's playing.
 * Built on the first user gesture (browsers keep audio locked until then).
 */
import { saveSettings, settings } from '../core/settings'

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
const PENTA = [72, 74, 76, 79, 81, 84, 86, 88]

/**
 * The pieces the music box plays (task 24): a chord loop (MIDI notes, lowest first), how long each chord lasts, the
 * pad's colour, and a melody voice with how many notes it plays over each chord. Their names are in content.ts.
 */
export interface Song {
  chords: number[][]
  bar: number
  pad: { wave: OscillatorType; bright: number; level: number }
  lead?: { voice: 'bell' | 'pluck' | 'bowed'; notes: number; level: number; octave: number }
}
export type SongId = 'grove' | 'tide' | 'golden' | 'lantern'
export const SONGS: Record<SongId, Song> = {
  // the island's tune since the start, unchanged: a gentle descending loop, Fmaj9 · Em7 · Dm9 · Cmaj7(add9)
  grove: { chords: [[53, 60, 64, 67, 69], [52, 59, 62, 67, 71], [50, 57, 60, 64, 65], [48, 55, 62, 64, 71]], bar: 9, pad: { wave: 'triangle', bright: 1100, level: 1 } },
  // slower and lower, with a music-box melody: Am9 · Fmaj7 · Cmaj7 · G6
  tide: {
    chords: [[45, 55, 60, 64, 71], [41, 57, 60, 64, 65], [48, 55, 59, 64, 67], [43, 55, 59, 62, 64]], bar: 11,
    pad: { wave: 'sine', bright: 800, level: 1.15 }, lead: { voice: 'bell', notes: 5, level: 0.03, octave: 24 },
  },
  // brighter and quicker, a guitar picking out the chord: Dmaj9 · Bm7 · Gmaj7 · A7sus4
  golden: {
    chords: [[50, 57, 61, 66, 64], [47, 54, 57, 62, 66], [43, 50, 54, 59, 62], [45, 52, 55, 62, 64]], bar: 7,
    pad: { wave: 'triangle', bright: 1500, level: 0.8 }, lead: { voice: 'pluck', notes: 6, level: 0.06, octave: 12 },
  },
  // dusky and slow, the viola holding long notes: Ebmaj7 · Cm9 · Abmaj7 · Bbsus2
  lantern: {
    chords: [[51, 58, 62, 67, 70], [48, 55, 58, 62, 63], [44, 51, 55, 60, 63], [46, 53, 58, 60, 65]], bar: 10,
    pad: { wave: 'sine', bright: 650, level: 1.1 }, lead: { voice: 'bowed', notes: 2, level: 1, octave: 12 },
  },
}

export class Ambient {
  ctx: AudioContext | null = null
  muted = settings.muted
  private master!: GainNode
  private dry!: GainNode
  private wet!: GainNode
  private amb!: { dry: GainNode; wet: GainNode }
  private fx!: { dry: GainNode; wet: GainNode }
  private windGain!: GainNode
  private windFilter!: BiquadFilterNode
  private noise!: AudioBuffer
  private chord = 0
  private nextChord = 0
  /** the rotation (content.ts order) and which piece is playing; each piece plays through its own fader */
  private songs: SongId[] = ['grove']
  private songIdx = 0
  private songBus: GainNode | null = null
  private songEnabled = true
  /** called when the piece changes (the toast, the panel's list) */
  onSong: ((i: number) => void) | null = null
  private nextBird = 0
  private nextCricket = 0
  private nextChime = 0
  private night = 0
  private strings = new Map<number, { buf: AudioBuffer; rate: number }>()
  private violaNote = 0
  private sail: { gain: GainNode; filter: BiquadFilterNode; lfo: OscillatorNode } | null = null
  private creakBuf: AudioBuffer | null = null
  private nextCreak = 0

  start() {
    if (this.ctx) { void this.ctx.resume(); return }
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return
    const ctx = (this.ctx = new AC())
    this.master = ctx.createGain()
    this.master.gain.value = 0
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 3
    this.master.connect(comp).connect(ctx.destination)
    // shared reverb
    const verb = ctx.createConvolver()
    verb.buffer = this.impulse(3.2, 2.6)
    this.wet = ctx.createGain()
    this.wet.gain.value = 0.55
    this.dry = ctx.createGain()
    this.dry.gain.value = 0.7
    this.wet.connect(verb).connect(this.master)
    this.dry.connect(this.master)
    // two groups with their own volume (settings): the soundscape, and the UI sounds
    this.amb = this.bus(settings.ambience)
    this.fx = this.bus(settings.effects)
    // wind: brown noise through a wandering band-pass
    this.noise = this.brownNoise(4)
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    this.windFilter = ctx.createBiquadFilter()
    this.windFilter.type = 'bandpass'
    this.windFilter.Q.value = 0.7
    this.windFilter.frequency.value = 420
    this.windGain = ctx.createGain()
    this.windGain.gain.value = 0.0
    src.connect(this.windFilter).connect(this.windGain)
    this.windGain.connect(this.amb.dry)
    this.windGain.connect(this.amb.wet)
    src.start()
    const t = ctx.currentTime
    this.nextChord = t + 0.3
    this.songBus = this.newSongBus(1)
    this.nextBird = t + 2
    this.nextCricket = t + 1
    this.nextChime = t + 8
    this.setMuted(this.muted)
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return
      if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume()
    })
  }

  setMuted(m: boolean) {
    this.muted = m
    saveSettings({ muted: m })
    document.body.classList.toggle('muted', m)
    if (!this.ctx) return
    const g = this.master.gain
    g.cancelScheduledValues(this.ctx.currentTime)
    g.setTargetAtTime(m ? 0 : 0.9 * settings.volume, this.ctx.currentTime, m ? 0.15 : 1.2)
  }

  /** Apply the volume sliders (already saved in `settings`). */
  setVolumes() {
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime
    if (!this.muted) this.master.gain.setTargetAtTime(0.9 * settings.volume, t, 0.08)
    for (const [bus, v] of [[this.amb, settings.ambience], [this.fx, settings.effects]] as const) {
      bus.dry.gain.setTargetAtTime(v, t, 0.08)
      bus.wet.gain.setTargetAtTime(v, t, 0.08)
    }
    this.setSongEnabled(this.songEnabled)
  }

  toggle() { this.setMuted(!this.muted); if (!this.ctx) this.start() }

  /** The soundscape is audible: started, running and not muted (the music box turns while it is). */
  get playing() { return !!this.ctx && this.ctx.state === 'running' && !this.muted }

  /** called every frame with the day/night blend and the current gust strength (0..1) */
  update(night: number, gust: number) {
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running') return
    this.night = night
    const t = ctx.currentTime
    this.windGain.gain.setTargetAtTime(0.05 + gust * 0.13, t, 0.6)
    this.windFilter.frequency.setTargetAtTime(320 + gust * 700, t, 0.8)
    if (t >= this.nextChord) { this.playChord(this.nextChord); this.nextChord += this.song.bar }
    if (t >= this.nextBird) {
      if (night < 0.5) this.birdPhrase(t)
      this.nextBird = t + 2.5 + Math.random() * 6
    }
    if (t >= this.nextCricket) {
      if (night > 0.5) this.crickets(t)
      this.nextCricket = t + 0.9 + Math.random() * 1.6
    }
    if (t >= this.nextChime) {
      if (gust > 0.35 || Math.random() < 0.3) this.chime(t, 2 + Math.floor(gust * 4))
      this.nextChime = t + 7 + Math.random() * 12
    }
  }

  // ---------------------------------------------------------------- UI sounds
  hover() { this.blip(1046.5, 0.035, 0.06) }
  click() { this.blip(784, 0.05, 0.25); setTimeout(() => this.blip(1174.7, 0.04, 0.35), 70) }
  open() { this.swish(0.9) }

  /** Collecting a hidden island starlight (task 106): bright rising bell triad. */
  starlight() {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime
    ;[84, 88, 91].forEach((m, i) => this.bell(mtof(m), t + i * 0.065, 0.032, this.fx.wet))
    this.bell(mtof(96), t + 0.14, 0.022, this.fx.dry)
  }

  /** Bursting the daily sky starbits cluster (task 106): sparkling Mario Galaxy–style arpeggio chime. */
  starbits() {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime
    ;[79, 83, 86, 91, 95, 98].forEach((m, i) => {
      this.bell(mtof(m), t + i * 0.042, 0.028, i % 2 === 0 ? this.fx.wet : this.fx.dry)
    })
  }

  /** Cottage door (task 40): wooden latch click, slow oak hinge creak, and a warm indoor breath (or shut thunk). */
  door(opening: boolean) {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime
    if (opening) {
      this.blip(1480, 0.035, 0.05)
      this.blip(185, 0.055, 0.08)
      this.creak(t + 0.06, 0.14)
      this.creak(t + 0.26, 0.32)
      this.creak(t + 0.48, 0.45)
      setTimeout(() => this.swish(0.45), 350)
      const ch = this.song.chords[this.chord]
      this.bell(mtof(ch[1] + 12), t + 0.52, 0.025, this.fx.wet)
      this.bell(mtof(ch[2] + 12), t + 0.64, 0.022, this.fx.wet)
    } else {
      this.swish(0.35)
      setTimeout(() => this.blip(210, 0.055, 0.09), 520)
    }
  }

  /** Walk mode (task 43a): soft footstep tap, hop, cloud respawn touchdown chime, and the cat's bell as she runs.
   * A step names the paw (0 and 1 hind, 2 and 3 fore): each sounds a little different, the front ones lighter. */
  walk(kind: 'step' | 'hop' | 'land' | 'jingle', paw = 0) {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    if (kind === 'step') this.blip([142, 156, 168, 178][paw & 3] + Math.random() * 14, paw < 2 ? 0.011 : 0.008, 0.035)
    else if (kind === 'hop') this.blip(290, 0.025, 0.07)
    else if (kind === 'jingle') {
      const t = ctx.currentTime
      this.bell(mtof(98 + Math.round(Math.random() * 2)), t, 0.006, this.fx.wet)
      this.bell(mtof(103), t + 0.045, 0.0045, this.fx.wet)
    }
    else { this.swish(0.42); this.bell(mtof(72), ctx.currentTime + 0.02, 0.025, this.fx.wet) }
  }

  /**
   * Fishing at the pond (task 42): the cast's whoosh, the bobber's splash, a nibble, the bite, the hook, the reel's
   * ticks while you hold, a little fanfare for a catch and a falling pluck when one gets away.
   */
  fishing(kind: 'cast' | 'splash' | 'nibble' | 'bite' | 'hook' | 'tick' | 'catch' | 'lost' | 'perfect' | 'good' | 'ok') {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime
    const plop = (at: number, level: number, f0: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.setValueAtTime(f0, at)
      o.frequency.exponentialRampToValueAtTime(f0 * 0.32, at + 0.12)
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(level, at + 0.005)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16)
      o.connect(g); g.connect(this.fx.dry); g.connect(this.fx.wet)
      o.start(at); o.stop(at + 0.2)
    }
    const splash = (at: number, level: number, cutoff: number) => {
      const src = ctx.createBufferSource()
      src.buffer = this.noise
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.setValueAtTime(cutoff, at)
      f.frequency.exponentialRampToValueAtTime(cutoff * 0.3, at + 0.35)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(level, at + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.4)
      src.connect(f).connect(g)
      g.connect(this.fx.dry); g.connect(this.fx.wet)
      src.start(at, Math.random() * 2); src.stop(at + 0.45)
    }
    switch (kind) {
      case 'cast': this.swish(0.8); break
      case 'splash': splash(t, 0.22, 1800); plop(t + 0.01, 0.12, 520); break
      case 'nibble': plop(t, 0.05, 700); break
      case 'bite': splash(t, 0.2, 2400); plop(t, 0.14, 620); plop(t + 0.11, 0.1, 760); this.blip(1318.5, 0.05, 0.2); break
      case 'hook': this.blip(659.3, 0.05, 0.15); setTimeout(() => this.blip(987.8, 0.05, 0.22), 60); break
      case 'perfect': this.blip(880, 0.055, 0.14); setTimeout(() => this.blip(1318.5, 0.05, 0.22), 55); break
      case 'good': this.blip(659.3, 0.045, 0.14); setTimeout(() => this.blip(987.8, 0.04, 0.18), 55); break
      case 'ok': this.blip(523.25, 0.035, 0.12); break
      case 'tick': this.blip(1800 + Math.random() * 200, 0.012, 0.03); break
      case 'catch': [0, 4, 7, 12, 16].forEach((k, i) => this.bell(mtof(72 + k), t + i * 0.09, 0.04, this.fx.dry)); break
      case 'lost': this.pluck(mtof(64), t, 0.18); this.pluck(mtof(59), t + 0.16, 0.16); this.pluck(mtof(55), t + 0.34, 0.14); break
    }
  }

  /**
   * The Arcade's minigames (tasks 78–79): a light tick for each turn of a tile (a lower one turning back), a quick
   * rising chord for a cleared puzzle, the start and the last seconds of a run, and a falling run (or a fanfare, for a
   * new best) when time is up. Rotary Lock adds a seated pin's latch, a pin knocked loose and a missed press.
   */
  arcade(kind: import('../arcade/types').Sfx) {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime
    const buzz = (at: number, f: number, level: number, len: number) => {
      const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain()
      o.type = 'square'
      o.frequency.setValueAtTime(f, at)
      o.frequency.exponentialRampToValueAtTime(f * 0.7, at + len)
      lp.type = 'lowpass'; lp.frequency.value = 900
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(level, at + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, at + len)
      o.connect(lp).connect(g); g.connect(this.fx.dry)
      o.start(at); o.stop(at + len + 0.05)
    }
    switch (kind) {
      case 'turn': this.blip(1046.5, 0.028, 0.05); break
      case 'turnBack': this.blip(880, 0.028, 0.05); break
      case 'clear': [0, 4, 7, 12].forEach((k, i) => this.bell(mtof(76 + k), t + i * 0.055, 0.032, this.fx.dry)); break
      case 'lockClear':
        this.pluck(mtof(48), t, 0.11)
        this.bell(mtof(72), t + 0.05, 0.036, this.fx.dry)
        this.bell(mtof(79), t + 0.14, 0.029, this.fx.dry)
        break
      case 'start': this.blip(523.25, 0.04, 0.12); setTimeout(() => this.blip(784, 0.045, 0.2), 110); break
      case 'tick': this.blip(1568, 0.018, 0.04); break
      case 'end': this.pluck(mtof(67), t, 0.16); this.pluck(mtof(64), t + 0.14, 0.14); this.pluck(mtof(60), t + 0.3, 0.14); break
      case 'best': [0, 4, 7, 12, 16, 19].forEach((k, i) => this.bell(mtof(72 + k), t + i * 0.08, 0.04, this.fx.dry)); break
      case 'pin': this.blip(392, 0.06, 0.09); this.bell(mtof(84), t + 0.03, 0.02, this.fx.dry); break
      case 'eject': buzz(t, 140, 0.05, 0.18); this.pluck(mtof(52), t + 0.05, 0.12); break
      case 'miss': buzz(t, 110, 0.045, 0.14); break
    }
  }

  /**
   * Selene (task 28): a purr, low rumbling noise pulsing about 26 times a second over two slow breaths, and, when she
   * wakes, a little rising "mrrp" first.
   */
  purr(chirp = false) {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime + (chirp ? 0.25 : 0)
    if (chirp) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(520, t - 0.25)
      o.frequency.exponentialRampToValueAtTime(760, t - 0.12)
      o.frequency.exponentialRampToValueAtTime(610, t)
      f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 2.2
      g.gain.setValueAtTime(0, t - 0.25)
      g.gain.linearRampToValueAtTime(0.05, t - 0.2)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.02)
      o.connect(f).connect(g); g.connect(this.fx.dry); g.connect(this.fx.wet)
      o.start(t - 0.25); o.stop(t + 0.05)
    }
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.6
    const pulse = ctx.createGain()
    pulse.gain.value = 0.55
    const lfo = ctx.createOscillator(), depth = ctx.createGain()
    lfo.frequency.value = 26; depth.gain.value = 0.45
    lfo.connect(depth).connect(pulse.gain)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    // out-breath louder and lower, in-breath softer (the filter dips a little with it)
    for (const [at, len, level] of [[0, 1.3, 0.5], [1.45, 1.0, 0.3], [2.6, 1.3, 0.45]] as const) {
      env.gain.setValueAtTime(0.0001, t + at)
      env.gain.linearRampToValueAtTime(level, t + at + 0.18)
      env.gain.setValueAtTime(level, t + at + len - 0.25)
      env.gain.linearRampToValueAtTime(0.0001, t + at + len)
      lp.frequency.setValueAtTime(level > 0.4 ? 240 : 300, t + at)
    }
    src.connect(lp).connect(pulse).connect(env)
    env.connect(this.fx.dry)
    src.start(t, Math.random() * 2); lfo.start(t)
    src.stop(t + 4); lfo.stop(t + 4)
  }

  /** A click on the windmill: a rising whoosh as the sails gather speed. */
  whirl() {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 1.4
    f.frequency.setValueAtTime(240, t)
    f.frequency.exponentialRampToValueAtTime(1400, t + 0.4)
    f.frequency.exponentialRampToValueAtTime(650, t + 1.4)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.34, t + 0.32)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5)
    src.connect(f).connect(g)
    g.connect(this.fx.dry)
    g.connect(this.fx.wet)
    src.start(t, Math.random() * 2)
    src.stop(t + 1.6)
  }

  /**
   * Every frame: the windmill's sails, by how hard they're whirling (`level`, 0 at their normal pace, 1 at full
   * tilt) and how fast they turn (rad/s). A breathy whoosh that pulses as each of the four sails sweeps past, and
   * the odd wooden creak, more often and a little higher the faster they go. Silent at their normal pace.
   */
  sails(level: number, omega: number) {
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running') return
    const t = ctx.currentTime
    if (!this.sail) {
      if (level < 0.01) return
      const src = ctx.createBufferSource()
      src.buffer = this.noise
      src.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = 0.9
      // the pulse: a gain swinging between 0.3 and 1.0 at the rate the sails pass
      const pulse = ctx.createGain()
      pulse.gain.value = 0.65
      const lfo = ctx.createOscillator()
      const depth = ctx.createGain()
      depth.gain.value = 0.35
      lfo.connect(depth).connect(pulse.gain)
      const gain = ctx.createGain()
      gain.gain.value = 0
      src.connect(filter).connect(pulse).connect(gain)
      gain.connect(this.fx.dry)
      gain.connect(this.fx.wet)
      src.start(t, Math.random() * 3)
      lfo.start(t)
      this.sail = { gain, filter, lfo }
    }
    const s = this.sail
    s.gain.gain.setTargetAtTime(0.3 * level * level, t, 0.15)
    s.filter.frequency.setTargetAtTime(260 + 640 * level, t, 0.2)
    s.lfo.frequency.setTargetAtTime(Math.max(0.2, (4 * omega) / (2 * Math.PI)), t, 0.1)
    if (level > 0.1 && t >= this.nextCreak && !this.muted) {
      this.creak(t, level)
      this.nextCreak = t + (0.6 + Math.random() * 0.9) / (0.4 + level * 1.4)
    }
  }
  /**
   * A click on an instrument in the music corner. The guitar strums the chord the score is on, low string first;
   * the viola bows one of its notes, a different one each time. Silent when muted.
   */
  instrument(id: 'guitar' | 'viola') {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    if (ctx.state !== 'running') void ctx.resume()
    const chords = this.song.chords
    const chord = chords[(((this.chord - 1) % chords.length) + chords.length) % chords.length]
    const t = ctx.currentTime + 0.02
    if (id === 'guitar') {
      const low = chord[0] - 12 >= 40 ? chord[0] - 12 : chord[1] - 12   // a bass string, no lower than a guitar's E2
      ;[low, ...chord].forEach((n, i) => this.pluck(mtof(n), t + i * 0.034, i < 2 ? 0.1 : 0.075))
    } else {
      const notes = [chord[0], chord[2], chord[3]]
      this.bowed(mtof(notes[this.violaNote++ % notes.length]), t)
    }
  }
  close() { this.swish(0.55) }
  /** grass tufted by a tap (task 74): two quick soft brushes of high noise, like a hand through a lawn */
  rustle() {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime
    for (const [at, from, to, level] of [[0, 2600, 4200, 0.05], [0.07, 3400, 5200, 0.035]] as const) {
      const src = ctx.createBufferSource()
      src.buffer = this.noise
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.Q.value = 0.9
      f.frequency.setValueAtTime(from, t + at)
      f.frequency.exponentialRampToValueAtTime(to, t + at + 0.16)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, t + at)
      g.gain.linearRampToValueAtTime(level * (0.8 + Math.random() * 0.4), t + at + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.22)
      src.connect(f).connect(g)
      g.connect(this.fx.dry)
      src.start(t + at, Math.random() * 2)
      src.stop(t + at + 0.25)
    }
  }

  // ---------------------------------------------------------------- the music box's songs (task 24)
  /** The pieces to rotate through, in order (set once from content.ts). */
  setSongs(ids: SongId[]) { if (ids.length) this.songs = ids }
  get song() { return SONGS[this.songs[this.songIdx]] }
  get songIndex() { return this.songIdx }

  /** Play piece `i`: the old one fades out over about two seconds while the new one starts on its first chord. */
  playSong(i: number) {
    const n = this.songs.length
    this.songIdx = ((i % n) + n) % n
    this.chord = 0
    const ctx = this.ctx
    if (ctx && this.songBus) {
      const t = ctx.currentTime
      const old = this.songBus
      old.gain.cancelScheduledValues(t)
      old.gain.setValueAtTime(old.gain.value, t)
      old.gain.linearRampToValueAtTime(0, t + 2)
      setTimeout(() => old.disconnect(), 16000)   // after its last notes would have ended anyway
      this.songBus = this.newSongBus(0)
      this.songBus.gain.linearRampToValueAtTime(this.songEnabled ? settings.music : 0, t + 2)
      this.nextChord = t + 0.05
    }
    this.onSong?.(this.songIdx)
  }
  nextSong() { this.playSong(this.songIdx + 1) }

  setSongEnabled(enabled: boolean) {
    this.songEnabled = enabled
    if (this.songBus && this.ctx) {
      this.songBus.gain.setTargetAtTime(enabled ? settings.music : 0, this.ctx.currentTime, 0.15)
    }
  }

  private newSongBus(level: number) {
    const g = this.ctx!.createGain()
    g.gain.value = level * (this.songEnabled ? settings.music : 0)
    g.connect(this.dry)
    g.connect(this.wet)
    return g
  }

  // ---------------------------------------------------------------- voices
  private playChord(at: number) {
    const ctx = this.ctx!
    const song = this.song, out = this.songBus!
    const notes = song.chords[this.chord++ % song.chords.length]
    const bright = song.pad.bright * (this.night > 0.5 ? 0.6 : 1)
    const hold = song.bar - 1.5
    for (const [i, n] of notes.entries()) {
      const g = ctx.createGain()
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = bright
      f.Q.value = 0.3
      const level = (i === 0 ? 0.05 : 0.032) * (this.night > 0.5 ? 0.8 : 1) * song.pad.level
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(level, at + Math.min(3.2, song.bar * 0.36))
      g.gain.setTargetAtTime(0, at + hold, 1.6)
      for (const det of [-6, 5]) {
        const o = ctx.createOscillator()
        o.type = i === 0 ? 'sine' : song.pad.wave
        o.frequency.value = mtof(n)
        o.detune.value = det + (Math.random() - 0.5) * 3
        o.connect(f)
        o.start(at)
        o.stop(at + hold + 6.5)
      }
      f.connect(g)
      g.connect(out)
    }
    const lead = song.lead
    if (!lead) return
    // the melody: chord tones up high, spread over the chord with a little swing, never the same note twice running
    const tones = notes.slice(1).map((n) => n + lead.octave)
    let last = -1
    for (let k = 0; k < lead.notes; k++) {
      const when = at + 0.6 + (k / lead.notes) * (song.bar - 1.4) + (k % 2 ? 0.12 : 0) + Math.random() * 0.05
      let pick = Math.floor(Math.random() * tones.length)
      if (pick === last) pick = (pick + 1) % tones.length
      last = pick
      const f = mtof(tones[pick])
      if (lead.voice === 'bell') this.bell(f, when, lead.level, out)
      else if (lead.voice === 'pluck') this.pluck(f, when, lead.level, out)
      else this.bowed(f, when, out, 0.035, song.bar / lead.notes - 0.4)
    }
  }

  private birdPhrase(at: number) {
    const ctx = this.ctx!
    const n = 2 + Math.floor(Math.random() * 4)
    const base = 2300 + Math.random() * 1400
    const pan = ctx.createStereoPanner()
    pan.pan.value = Math.random() * 1.6 - 0.8
    pan.connect(this.amb.dry)
    pan.connect(this.amb.wet)
    for (let k = 0; k < n; k++) {
      const t = at + k * (0.09 + Math.random() * 0.07)
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      const f0 = base * (0.9 + Math.random() * 0.25)
      o.frequency.setValueAtTime(f0, t)
      o.frequency.exponentialRampToValueAtTime(f0 * (1.25 + Math.random() * 0.4), t + 0.05)
      o.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + 0.09)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.025, t + 0.012)
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.1)
      o.connect(g).connect(pan)
      o.start(t)
      o.stop(t + 0.12)
    }
  }

  private crickets(at: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.frequency.value = 4200 + Math.random() * 500
    const am = ctx.createOscillator()
    am.frequency.value = 28 + Math.random() * 8
    const amg = ctx.createGain()
    amg.gain.value = 0.5
    const g = ctx.createGain()
    g.gain.value = 0
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(0.012, at + 0.05)
    env.gain.setTargetAtTime(0, at + 0.35, 0.08)
    const pan = ctx.createStereoPanner()
    pan.pan.value = Math.random() * 1.8 - 0.9
    am.connect(amg).connect(g.gain)
    o.connect(g).connect(env).connect(pan)
    pan.connect(this.amb.dry)
    pan.connect(this.amb.wet)
    o.start(at); am.start(at)
    o.stop(at + 0.8); am.stop(at + 0.8)
  }

  private chime(at: number, n: number) {
    for (let k = 0; k < n; k++) this.bell(mtof(PENTA[Math.floor(Math.random() * PENTA.length)]), at + k * (0.18 + Math.random() * 0.3), 0.018)
  }

  private bell(freq: number, at: number, level: number, out?: AudioNode) {
    const ctx = this.ctx!
    for (const [ratio, amp, decay] of [[1, 1, 2.4], [2.76, 0.4, 1.2], [5.4, 0.18, 0.6]] as const) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = freq * ratio
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(level * amp, at + 0.004)
      g.gain.exponentialRampToValueAtTime(0.0001, at + decay)
      o.connect(g)
      if (out) g.connect(out)
      else { g.connect(this.amb.wet); g.connect(this.amb.dry) }
      o.start(at)
      o.stop(at + decay + 0.1)
    }
  }

  /** One plucked string: a Karplus-Strong buffer (cached per pitch) through a soft body filter. */
  private pluck(freq: number, at: number, level: number, out?: AudioNode) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    const s = this.stringBuffer(freq)
    src.buffer = s.buf
    src.playbackRate.value = s.rate
    const body = ctx.createBiquadFilter()
    body.type = 'lowpass'
    body.frequency.value = 3400
    const g = ctx.createGain()
    g.gain.value = level
    src.connect(body).connect(g)
    if (out) g.connect(out)
    else { g.connect(this.fx.dry); g.connect(this.fx.wet) }
    src.start(at)
  }

  /** A bowed note: two sawtooths, a slow bow-in, vibrato that blooms after the onset, a breath of bow noise. */
  private bowed(freq: number, at: number, out?: AudioNode, level = 0.055, dur = 1.9) {
    const ctx = this.ctx!
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.Q.value = 0.6
    tone.frequency.setValueAtTime(500, at)
    tone.frequency.linearRampToValueAtTime(2300, at + 0.3)
    tone.frequency.setTargetAtTime(1500, at + 0.45, 0.5)
    const body = ctx.createBiquadFilter()
    body.type = 'peaking'
    body.frequency.value = 620
    body.Q.value = 1.1
    body.gain.value = 5
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(level, at + 0.22)
    g.gain.setValueAtTime(level, at + dur - 0.45)
    g.gain.setTargetAtTime(0, at + dur - 0.45, 0.22)
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 5.3
    const depth = ctx.createGain()
    depth.gain.setValueAtTime(0, at)
    depth.gain.linearRampToValueAtTime(freq * 0.007, at + 0.7)
    lfo.connect(depth)
    for (const det of [-4, 4]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = freq
      o.detune.value = det
      depth.connect(o.frequency)
      o.connect(tone)
      o.start(at)
      o.stop(at + dur + 1.2)
    }
    lfo.start(at)
    lfo.stop(at + dur + 1.2)
    tone.connect(body).connect(g)
    // the bow catching the string
    const scrape = ctx.createBufferSource()
    scrape.buffer = this.noise
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 2600
    band.Q.value = 0.8
    const sg = ctx.createGain()
    sg.gain.setValueAtTime(0, at)
    sg.gain.linearRampToValueAtTime(0.05, at + 0.04)
    sg.gain.exponentialRampToValueAtTime(0.0001, at + 0.3)
    scrape.connect(band).connect(sg).connect(g)
    scrape.start(at, Math.random() * 2)
    scrape.stop(at + 0.35)
    if (out) g.connect(out)
    else { g.connect(this.fx.dry); g.connect(this.fx.wet) }
  }

  private blip(freq: number, level: number, decay: number) {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(freq, t)
    o.frequency.exponentialRampToValueAtTime(freq * 1.5, t + 0.04)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    o.connect(g)
    g.connect(this.fx.dry)
    g.connect(this.fx.wet)
    o.start(t)
    o.stop(t + decay + 0.05)
  }

  /** Wood under strain: a quickening run of tiny slips, rung through a narrow band like a dry axle. */
  private creak(at: number, level: number) {
    const ctx = this.ctx!
    if (!this.creakBuf) {
      const sr = ctx.sampleRate, n = Math.floor(sr * 0.3)
      const buf = ctx.createBuffer(1, n, sr)
      const d = buf.getChannelData(0)
      let gap = sr / 48
      for (let i = 0; i < n; i += Math.floor(gap * (0.8 + Math.random() * 0.4))) {
        for (let j = 0; j < 48 && i + j < n; j++) d[i + j] += (Math.random() * 2 - 1) * Math.exp(-j / 7)
        gap *= 0.975
      }
      for (let i = 0; i < n; i++) d[i] *= Math.sin((Math.PI * i) / n)
      this.creakBuf = buf
    }
    const src = ctx.createBufferSource()
    src.buffer = this.creakBuf
    src.playbackRate.value = 0.75 + level * 0.45 + Math.random() * 0.15
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 7
    f.frequency.value = 620 + level * 420
    const g = ctx.createGain()
    g.gain.value = 0.22 * (0.35 + level * 0.65)
    src.connect(f).connect(g)
    g.connect(this.fx.dry)
    g.connect(this.fx.wet)
    src.start(at)
  }

  private swish(level: number) {
    const ctx = this.ctx
    if (!ctx || this.muted) return
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 1.2
    f.frequency.setValueAtTime(500, t)
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.35)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.25 * level, t + 0.12)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55)
    src.connect(f).connect(g)
    g.connect(this.fx.dry)
    g.connect(this.fx.wet)
    src.start(t, Math.random() * 2)
    src.stop(t + 0.6)
  }

  private bus(level: number) {
    const dry = this.ctx!.createGain(), wet = this.ctx!.createGain()
    dry.gain.value = wet.gain.value = level
    dry.connect(this.dry)
    wet.connect(this.wet)
    return { dry, wet }
  }

  // ---------------------------------------------------------------- buffers
  /**
   * Karplus-Strong: a softened noise burst circulating in a delay line one period long, averaged as it goes.
   * Averaging each sample with the next makes the loop p - 0.5 samples long; `rate` (for the buffer's
   * playbackRate) corrects that and the whole-sample rounding, so every string is in tune.
   */
  private stringBuffer(freq: number) {
    const key = Math.round(freq * 10)
    const cached = this.strings.get(key)
    if (cached) return cached
    const ctx = this.ctx!
    const sr = ctx.sampleRate, n = Math.floor(sr * 2.6), p = Math.max(2, Math.round(sr / freq))
    const buf = ctx.createBuffer(1, n, sr)
    const d = buf.getChannelData(0)
    const line = new Float32Array(p)
    for (let i = 0; i < p; i++) line[i] = Math.random() * 2 - 1
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < p; i++) line[i] = (line[i] + line[i - 1]) * 0.5   // a softer pick
    for (let i = 0; i < n; i++) {
      const j = i % p
      const y = line[j]
      d[i] = y
      line[j] = 0.4985 * (y + line[(j + 1) % p])
    }
    const fade = Math.floor(sr * 0.3)
    for (let i = 0; i < fade; i++) d[n - fade + i] *= 1 - i / fade
    const s = { buf, rate: (freq * (p - 0.5)) / sr }
    this.strings.set(key, s)
    return s
  }

  private brownNoise(seconds: number) {
    const ctx = this.ctx!
    const len = Math.floor(ctx.sampleRate * seconds)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    let last = 0
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
      d[i] = last * 3.5
    }
    // crossfade the loop seam
    const fade = Math.floor(ctx.sampleRate * 0.05)
    for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = d[i] * k + d[len - fade + i] * (1 - k) }
    return buf
  }

  private impulse(seconds: number, decay: number) {
    const ctx = this.ctx!
    const len = Math.floor(ctx.sampleRate * seconds)
    const buf = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
    }
    return buf
  }
}
