/**
 * A generated soundscape, nothing pre-recorded: slow warm pad chords, wind that follows the gusts,
 * birdsong by day, crickets at night, the odd wind chime, plus small UI sounds and the music corner's
 * instruments (a plucked guitar, a bowed viola) in the key of the chord that's playing.
 * Built on the first user gesture (browsers keep audio locked until then).
 */
import { saveSettings, settings } from '../core/settings'

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
// a gentle descending loop: Fmaj9 · Em7 · Dm9 · Cmaj7(add9)
const CHORDS = [[53, 60, 64, 67, 69], [52, 59, 62, 67, 71], [50, 57, 60, 64, 65], [48, 55, 62, 64, 71]]
const PENTA = [72, 74, 76, 79, 81, 84, 86, 88]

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
    if (t >= this.nextChord) { this.playChord(this.nextChord); this.nextChord += 9 }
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
    const chord = CHORDS[(((this.chord - 1) % CHORDS.length) + CHORDS.length) % CHORDS.length]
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

  // ---------------------------------------------------------------- voices
  private playChord(at: number) {
    const ctx = this.ctx!
    const notes = CHORDS[this.chord++ % CHORDS.length]
    const bright = this.night > 0.5 ? 650 : 1100
    for (const [i, n] of notes.entries()) {
      const g = ctx.createGain()
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = bright
      f.Q.value = 0.3
      const level = (i === 0 ? 0.05 : 0.032) * (this.night > 0.5 ? 0.8 : 1)
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(level, at + 3.2)
      g.gain.setTargetAtTime(0, at + 7.5, 1.6)
      for (const det of [-6, 5]) {
        const o = ctx.createOscillator()
        o.type = i === 0 ? 'sine' : 'triangle'
        o.frequency.value = mtof(n)
        o.detune.value = det + (Math.random() - 0.5) * 3
        o.connect(f)
        o.start(at)
        o.stop(at + 14)
      }
      f.connect(g)
      g.connect(this.amb.dry)
      g.connect(this.amb.wet)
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

  private bell(freq: number, at: number, level: number) {
    const ctx = this.ctx!
    for (const [ratio, amp, decay] of [[1, 1, 2.4], [2.76, 0.4, 1.2], [5.4, 0.18, 0.6]] as const) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = freq * ratio
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(level * amp, at + 0.004)
      g.gain.exponentialRampToValueAtTime(0.0001, at + decay)
      o.connect(g)
      g.connect(this.amb.wet)
      g.connect(this.amb.dry)
      o.start(at)
      o.stop(at + decay + 0.1)
    }
  }

  /** One plucked string: a Karplus-Strong buffer (cached per pitch) through a soft body filter. */
  private pluck(freq: number, at: number, level: number) {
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
    g.connect(this.fx.dry)
    g.connect(this.fx.wet)
    src.start(at)
  }

  /** A bowed note: two sawtooths, a slow bow-in, vibrato that blooms after the onset, a breath of bow noise. */
  private bowed(freq: number, at: number) {
    const ctx = this.ctx!
    const dur = 1.9, level = 0.055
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
    g.connect(this.fx.dry)
    g.connect(this.fx.wet)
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
