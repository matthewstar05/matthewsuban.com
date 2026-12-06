/**
 * Generated lofi for the cottage's record player (task 38), in the island's way: nothing recorded. Soft electric
 * piano chords with a little melody, a round bass, a dusty swung drum loop, vinyl crackle and tape wobble.
 * It plays into the node it's given (the record player's channel); `play(i)` starts piece i, `stop()` lifts the needle.
 * A short look-ahead scheduler on a timer (not the frame loop) keeps the beat steady when frames stall.
 */

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

export interface LofiPiece {
  bpm: number
  /** one chord a bar, lowest note first (MIDI); the bass plays the first an octave down */
  chords: number[][]
  /** notes the melody may use (MIDI) */
  scale: number[]
  /** how far the off-beats lean late (0 straight, 0.33 a lazy shuffle) */
  swing: number
}

export const PIECES: LofiPiece[] = [
  // Dm9 · G13 · Cmaj9 · Am9, in C
  { bpm: 76, swing: 0.24, chords: [[50, 57, 60, 64, 65], [43, 53, 57, 59, 64], [48, 55, 59, 62, 64], [45, 55, 59, 60, 64]], scale: [72, 74, 76, 79, 81] },
  // Fmaj9 · Em7 · Dm9 · Cmaj7, falling
  { bpm: 70, swing: 0.3, chords: [[41, 57, 60, 64, 67], [40, 55, 59, 62, 67], [38, 57, 60, 64, 65], [36, 55, 59, 64, 67]], scale: [72, 74, 76, 79, 81, 84] },
  // Ebmaj9 · Cm9 · Fm9 · Bb13sus, warm and a little quicker
  { bpm: 82, swing: 0.2, chords: [[39, 55, 58, 62, 65], [36, 55, 58, 62, 63], [41, 56, 60, 63, 67], [34, 56, 60, 63, 67]], scale: [70, 72, 75, 77, 79, 82] },
]

export class Lofi {
  private out: GainNode | null = null
  private drums: GainNode | null = null
  private keys: GainNode | null = null
  private wow: GainNode | null = null
  private crackle: AudioBufferSourceNode | null = null
  private timer = 0
  private step = 0
  private nextAt = 0
  private piece = 0
  private noise: AudioBuffer
  private lastNote = -1
  private lfos: OscillatorNode[] = []

  constructor(private ctx: AudioContext, private dest: AudioNode) {
    const n = ctx.sampleRate * 2
    this.noise = ctx.createBuffer(1, n, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  }

  get playing() { return !!this.out }

  /** Drop the needle on piece `i`: a moment of crackle, then the beat comes in. */
  play(i: number) {
    this.stop(0.35)
    const ctx = this.ctx, t = ctx.currentTime
    this.piece = ((i % PIECES.length) + PIECES.length) % PIECES.length
    const out = (this.out = ctx.createGain())
    out.gain.setValueAtTime(0, t)
    out.gain.linearRampToValueAtTime(1, t + 0.6)
    // the "dust": everything through a gentle low-pass, the drums through a darker one
    const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 5200; air.Q.value = 0.4
    out.connect(air).connect(this.dest)
    this.drums = ctx.createGain(); this.drums.gain.value = 0.9
    const drumTone = ctx.createBiquadFilter(); drumTone.type = 'lowpass'; drumTone.frequency.value = 3400
    this.drums.connect(drumTone).connect(out)
    this.keys = ctx.createGain(); this.keys.gain.value = 1
    this.keys.connect(out)
    // tape wobble: a slow wow and a faint flutter on every pitched voice's detune (cents)
    const wow = ctx.createOscillator(); wow.frequency.value = 0.55
    const wowDepth = ctx.createGain(); wowDepth.gain.value = 9
    const flutter = ctx.createOscillator(); flutter.frequency.value = 6.3
    const flutterDepth = ctx.createGain(); flutterDepth.gain.value = 2.2
    this.wow = ctx.createGain(); this.wow.gain.value = 1
    wow.connect(wowDepth).connect(this.wow)
    flutter.connect(flutterDepth).connect(this.wow)
    wow.start(t); flutter.start(t)
    this.lfos = [wow, flutter]
    // vinyl: a looped bed of hiss and sparse pops
    this.crackle = ctx.createBufferSource()
    this.crackle.buffer = this.vinyl()
    this.crackle.loop = true
    const cg = ctx.createGain(); cg.gain.value = 0.5
    this.crackle.connect(cg).connect(out)
    this.crackle.start(t)
    this.step = 0
    this.nextAt = t + 0.7
    this.timer = window.setInterval(() => this.schedule(), 25)
    this.schedule()
  }

  /** Lift the needle: fade out over `fade` seconds. */
  stop(fade = 0.5) {
    clearInterval(this.timer)
    const out = this.out
    if (!out) return
    const t = this.ctx.currentTime
    out.gain.cancelScheduledValues(t)
    out.gain.setValueAtTime(out.gain.value, t)
    out.gain.linearRampToValueAtTime(0, t + fade)
    const crackle = this.crackle, lfos = this.lfos
    setTimeout(() => { try { crackle?.stop(); lfos.forEach((o) => o.stop()) } catch { /* already stopped */ } out.disconnect() }, (fade + 2.5) * 1000)
    this.out = this.drums = this.keys = this.wow = this.crackle = null
  }

  /** Schedule every 16th note that starts within the next 0.15 s. */
  private schedule() {
    if (!this.out) return
    const p = PIECES[this.piece], ctx = this.ctx
    const sixteenth = 60 / p.bpm / 4
    // after a stall (a hidden tab), pick the beat up again instead of firing everything that was missed
    if (this.nextAt < ctx.currentTime - 0.2) this.nextAt = ctx.currentTime + 0.05
    while (this.nextAt < ctx.currentTime + 0.15) {
      const s = this.step % 16, bar = Math.floor(this.step / 16)
      const at = this.nextAt + (s % 2 === 1 ? p.swing * sixteenth : 0)
      this.play16(p, s, bar, at, sixteenth)
      this.step++
      this.nextAt += sixteenth
    }
  }

  private play16(p: LofiPiece, s: number, bar: number, at: number, six: number) {
    const chord = p.chords[bar % p.chords.length]
    const breath = bar % 8 === 7   // every eighth bar the kick drops out, for air
    // drums: kick on 1 and the "and" of 2 (and 3 sometimes), snare on 2 and 4, soft hats on the eighths
    if (!breath && (s === 0 || s === 6 || (s === 10 && bar % 2 === 1))) this.kick(at)
    if (s === 4 || s === 12) this.snare(at)
    if (s % 2 === 0) this.hat(at, s % 4 === 0 ? 0.05 : 0.035)
    else if (Math.random() < 0.12) this.hat(at, 0.02)
    // keys: the chord on the one, a softer re-strike on the "and" of 3
    if (s === 0) this.chord(chord, at, 0.07, 15 * six)
    if (s === 10) this.chord(chord.slice(1, 4), at, 0.035, 5 * six)
    // bass: the root on the one, and on the "and" of 3 a fifth or an octave
    if (s === 0) this.bass(chord[0] - 12, at, 7 * six)
    if (s === 10) this.bass(chord[0] - 12 + (bar % 2 ? 7 : 12), at, 5 * six)
    // melody: a few notes in the second half of every other bar
    if (bar % 2 === 1 && s >= 8 && s % 2 === 0 && Math.random() < 0.45) {
      let n = p.scale[Math.floor(Math.random() * p.scale.length)]
      if (n === this.lastNote) n = p.scale[(p.scale.indexOf(n) + 1) % p.scale.length]
      this.lastNote = n
      this.note(mtof(n), at, 0.045, 3 * six)
    }
  }

  // ---------------------------------------------------------------- voices

  /** an electric piano note: a sine with a decaying FM bite and a slow tremolo */
  private note(f: number, at: number, level: number, dur: number) {
    const ctx = this.ctx
    const car = ctx.createOscillator(); car.frequency.value = f
    const mod = ctx.createOscillator(); mod.frequency.value = f * 1.0
    const idx = ctx.createGain()
    idx.gain.setValueAtTime(f * 1.6, at); idx.gain.exponentialRampToValueAtTime(f * 0.12, at + 0.35)
    mod.connect(idx).connect(car.frequency)
    this.wow?.connect(car.detune)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(level, at + 0.006)
    g.gain.setTargetAtTime(level * 0.45, at + 0.02, 0.5)
    g.gain.setTargetAtTime(0, at + dur, 0.25)
    car.connect(g).connect(this.keys!)
    car.start(at); mod.start(at)
    car.stop(at + dur + 1.6); mod.stop(at + dur + 1.6)
  }

  private chord(notes: number[], at: number, level: number, dur: number) {
    // spread a hair, like fingers landing
    notes.forEach((n, i) => this.note(mtof(n), at + i * 0.012, level * (i === 0 ? 0.8 : 1), dur))
  }

  private bass(m: number, at: number, dur: number) {
    const ctx = this.ctx
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m)
    this.wow?.connect(o.detune)
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(0.16, at + 0.02)
    g.gain.setTargetAtTime(0.09, at + 0.05, 0.3)
    g.gain.setTargetAtTime(0, at + dur, 0.08)
    o.connect(lp).connect(g).connect(this.keys!)
    o.start(at); o.stop(at + dur + 0.6)
  }

  private kick(at: number) {
    const ctx = this.ctx
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(120, at); o.frequency.exponentialRampToValueAtTime(46, at + 0.12)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.5, at + 0.004); g.gain.exponentialRampToValueAtTime(0.001, at + 0.38)
    o.connect(g).connect(this.drums!)
    o.start(at); o.stop(at + 0.42)
  }

  private snare(at: number) {
    const ctx = this.ctx
    const s = ctx.createBufferSource(); s.buffer = this.noise
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.8
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.22, at + 0.003); g.gain.exponentialRampToValueAtTime(0.001, at + 0.2)
    s.connect(bp).connect(g).connect(this.drums!)
    s.start(at, Math.random() * 1.5, 0.25)
    // its body
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(210, at); o.frequency.exponentialRampToValueAtTime(150, at + 0.08)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0, at); og.gain.linearRampToValueAtTime(0.12, at + 0.003); og.gain.exponentialRampToValueAtTime(0.001, at + 0.12)
    o.connect(og).connect(this.drums!)
    o.start(at); o.stop(at + 0.15)
  }

  private hat(at: number, level: number) {
    const ctx = this.ctx
    const s = ctx.createBufferSource(); s.buffer = this.noise
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, at + 0.05)
    s.connect(hp).connect(g).connect(this.drums!)
    s.start(at, Math.random() * 1.5, 0.07)
  }

  /** four seconds of record: faint hiss, and pops at random (a loop of them sounds like a long side) */
  private vinyl() {
    const ctx = this.ctx, sr = ctx.sampleRate, n = sr * 4
    const b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0)
    let lp = 0
    for (let i = 0; i < n; i++) { lp = lp * 0.7 + (Math.random() * 2 - 1) * 0.3; d[i] = lp * 0.012 }
    for (let k = 0; k < 26; k++) {
      const at = Math.floor(Math.random() * (n - 200)), amp = 0.05 + Math.random() * 0.25, len = 20 + Math.floor(Math.random() * 120)
      for (let i = 0; i < len; i++) d[at + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / (len * 0.25))
    }
    // the ends meet: fade the last 10 ms into the first
    const fade = Math.floor(sr * 0.01)
    for (let i = 0; i < fade; i++) { const t = i / fade; d[n - fade + i] = d[n - fade + i] * (1 - t) + d[i] * t }
    return b
  }
}
