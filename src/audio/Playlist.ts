import manifest from '../music/playlist.json'
import { saveSettings, settings } from '../core/settings'
import type { Track } from '../content'
import type { Ambient } from './Ambient'

interface Recording { id: string; title: string; artist?: string; file: string; seconds?: number }
type Manifest = { opening?: string; tracks: Recording[] }
type Entry = { id: string; title: string; artist?: string; file?: string; songIndex?: number }
const KEY = 'island-playlist-v2'

export class Playlist extends EventTarget {
  readonly tracks: Entry[]
  private order: number[]
  private index = 0
  private history: number[] = []
  private element = new Audio()
  private playingState = false
  private savedTime = 0
  private savedPause = false
  private failed = new Set<string>()
  private musicContext: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private fadeGain: GainNode | null = null
  private transitionTimer: ReturnType<typeof setTimeout> | null = null
  private meterData: Uint8Array<ArrayBuffer> | null = null
  private preloaded = new Audio()
  /** the first click or key has let sound start (Enter, or any gesture on a returning visit) */
  private started = false

  constructor(private ambient: Ambient, generated: Track[]) {
    super()
    const data = manifest as Manifest
    this.tracks = data.tracks.length ? data.tracks : generated.map((track, index) => ({
      id: track.song || String(index), title: track.title, songIndex: index,
    }))
    // a new visit starts at a random song and then follows the playlist in its own order, looping round (not shuffled)
    this.order = this.fromStart(Math.floor(Math.random() * this.tracks.length))
    try {
      const previous = JSON.parse(sessionStorage.getItem(KEY) || 'null')
      if (previous && Array.isArray(previous.ids)) {
        const restored = previous.ids.map((id: string) => this.tracks.findIndex(track => track.id === id))
        if (restored.length === this.tracks.length && this.inPlaylistOrder(restored)) {
          this.order = restored
          this.index = Math.max(0, Math.min(restored.length - 1, Number(previous.index) || 0))
          this.savedTime = Math.max(0, Number(previous.time) || 0)
          this.playingState = !!previous.playing
          this.savedPause = !previous.playing
        }
      }
    } catch { /* storage can be disabled */ }
    this.element.preload = 'none'
    this.element.addEventListener('ended', () => this.next())
    this.element.addEventListener('error', () => {
      console.warn('Unable to play island music:', this.current?.title)
      if (!this.current || !this.playingState) return
      this.failed.add(this.current.id)
      if (this.failed.size >= this.tracks.length) this.pause()
      else this.nextAvailable()
    })
    this.element.addEventListener('playing', () => { if (this.current) this.failed.delete(this.current.id) })
    this.element.addEventListener('timeupdate', () => {
      this.save()
      if (Number.isFinite(this.element.duration) && this.element.duration - this.element.currentTime <= 20) this.preloadNext()
    })
    window.addEventListener('pagehide', () => this.save())
    this.syncMedia()
  }

  get current() { return this.tracks[this.order[this.index]] }
  get playing() { return this.started && this.playingState && !this.ambient.muted }
  /** wants to play, waiting for the first click or key (a returning visit skips Enter) */
  get waiting() { return !this.started && !this.savedPause && !this.ambient.muted }
  get muted() { return this.ambient.muted }
  get musicVolume() { return settings.music }
  get duration() {
    const file = this.current?.file
    if (!file) return undefined
    const audio = this.element
    // During a skip fade the selected song changes before the audio element switches to its file.
    return audio.getAttribute('src') === file && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0
  }
  get position() { return this.savedTime || this.element.currentTime }
  seek(seconds: number) {
    const duration = this.duration
    if (!duration || !Number.isFinite(seconds)) return
    this.savedTime = 0
    this.element.currentTime = Math.min(duration, Math.max(0, seconds))
    this.save()
  }
  /** how loud the recording is right now (0..1), or null for the generated songs, which have no meter */
  get level(): number | null {
    if (!this.current?.file || !this.analyser || !this.meterData) return null
    if (!this.playing) return 0
    this.analyser.getByteTimeDomainData(this.meterData)
    let sum = 0
    for (const value of this.meterData) sum += ((value - 128) / 128) ** 2
    return Math.min(1, Math.sqrt(sum / this.meterData.length) * 4)
  }
  /** Warm the opening seconds after the island is ready; leave full buffering until play(). */
  preload() {
    const file = this.current?.file
    if (!file) return
    // boot() calls this after Experience.load() reaches 100%. Warm a small prefix while Enter waits.
    void fetch(file, { headers: { Range: 'bytes=0-262143' } })
      .then(async response => {
        if (response.status !== 206) {
          await response.body?.cancel()
          return
        }
        await response.arrayBuffer()
      })
      .catch(() => undefined)
  }
  private preloadNext() {
    const file = this.tracks[this.order[(this.index + 1) % this.order.length]]?.file
    if (file && this.preloaded.getAttribute('src') !== file) {
      this.preloaded.preload = 'auto'
      this.preloaded.src = file
      this.preloaded.load()
    }
  }
  private connectMeter() {
    if (this.musicContext) { void this.musicContext.resume(); return }
    try {
      const context = new AudioContext()
      const analyser = context.createAnalyser()
      analyser.fftSize = 256
      const gain = context.createGain()
      gain.gain.value = 0
      context.createMediaElementSource(this.element).connect(gain).connect(analyser).connect(context.destination)
      this.musicContext = context
      this.analyser = analyser
      this.fadeGain = gain
      this.meterData = new Uint8Array(analyser.fftSize)
      void context.resume()
    } catch (error) {
      console.warn('Island music meter unavailable', error)
    }
  }
  private cancelTransition() {
    if (this.transitionTimer !== null) clearTimeout(this.transitionTimer)
    this.transitionTimer = null
  }
  private fade(target: number, seconds: number) {
    const context = this.musicContext
    const gain = this.fadeGain?.gain
    if (!context || !gain) return
    const now = context.currentTime
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(gain.value, now)
    gain.linearRampToValueAtTime(target, now + seconds)
  }
  private switchTrack() {
    this.savedTime = 0
    this.cancelTransition()
    if (!this.current?.file || this.element.paused || !this.fadeGain) {
      this.element.pause()
      this.play()
      return
    }
    this.fade(0, 0.6)
    this.transitionTimer = setTimeout(() => {
      this.transitionTimer = null
      this.element.pause()
      this.play(0.6)
    }, 600)
    this.notify()
  }
  private nextAvailable() {
    for (let count = 0; count < this.tracks.length; count++) {
      this.index = (this.index + 1) % this.order.length
      if (!this.failed.has(this.current.id)) {
        this.savedTime = 0
        this.play()
        return
      }
    }
    this.pause()
  }
  /** the playlist's own order, rotated so it begins at `start` and loops: e.g. 4 tracks from 2 -> [2, 3, 0, 1] */
  private fromStart(start: number) {
    const n = this.tracks.length
    return n ? Array.from({ length: n }, (_, i) => (start + i) % n) : []
  }
  /** true when `order` lists every track once, each followed by the next one in the playlist (wrapping round) */
  private inPlaylistOrder(order: number[]) {
    const n = this.tracks.length
    return order.every((track, i) => track >= 0 && track < n && track === (order[0] + i) % n)
  }
  private save() {
    try { sessionStorage.setItem(KEY, JSON.stringify({
      ids: this.order.map(i => this.tracks[i].id), index: this.index,
      time: this.current?.file ? (this.transitionTimer && this.playingState ? 0 : this.savedTime || this.element.currentTime) : 0,
      playing: this.playingState,
    })) } catch { /* storage can be disabled */ }
  }
  private notify() {
    this.save()
    this.syncMedia()
    this.dispatchEvent(new Event('change'))
  }
  private syncMedia() {
    if (!('mediaSession' in navigator)) return
    const track = this.current
    if (track && 'MediaMetadata' in window) navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title, artist: track.artist || '', artwork: [],
    })
    for (const [action, handler] of [
      ['play', () => this.play()], ['pause', () => this.pause()],
      ['nexttrack', () => this.next()], ['previoustrack', () => this.previous()],
    ] as [MediaSessionAction, () => void][]) {
      try { navigator.mediaSession.setActionHandler(action, handler) } catch { /* unsupported media action */ }
    }
  }
  start() {
    if (this.started) return
    this.started = true
    if (this.ambient.muted || this.savedPause) {
      this.ambient.setSongEnabled(false)
      this.notify()
      return
    }
    this.play()
  }
  play(fadeSeconds = 2) {
    this.cancelTransition()
    const track = this.current
    if (!track) return
    this.started = true
    this.ambient.start()
    if (this.ambient.muted) this.ambient.setMuted(false)
    this.savedPause = false
    this.playingState = true
    if (track.file) {
      this.ambient.setSongEnabled(false)
      this.connectMeter()
      // A user gesture (or an explicit media control) starts playback and permits normal buffering.
      this.element.preload = 'auto'
      if (this.element.getAttribute('src') !== track.file) {
        this.element.src = track.file
        if (this.savedTime) {
          this.element.addEventListener('loadedmetadata', () => {
            this.element.currentTime = Math.min(this.savedTime, this.element.duration || this.savedTime)
            this.savedTime = 0
          }, { once: true })
        }
      } else if (this.savedTime && this.element.readyState >= 1) {
        this.element.currentTime = Math.min(this.savedTime, this.element.duration || this.savedTime)
        this.savedTime = 0
      } else if (this.savedTime) {
        this.element.addEventListener('loadedmetadata', () => {
          this.element.currentTime = Math.min(this.savedTime, this.element.duration || this.savedTime)
          this.savedTime = 0
        }, { once: true })
      }
      this.setVolumes()
      this.fade(1, fadeSeconds)
      void this.element.play().catch(error => {
        if (error.name === 'AbortError' || this.current?.id !== track.id) return
        console.warn('Island music could not start', error)
        if (error.name === 'NotAllowedError') {
          // the browser wants a click first: say so in the dock, and start on the next click or key
          this.started = false
          const retry = (event: Event) => {
            if (!event.isTrusted) return
            removeEventListener('pointerdown', retry)
            removeEventListener('keydown', retry)
            if (!this.started && !this.savedPause) this.play()
          }
          addEventListener('pointerdown', retry)
          addEventListener('keydown', retry)
          this.notify()
        }
      })
    } else {
      this.ambient.setSongEnabled(true)
      if (track.songIndex !== undefined && this.ambient.songIndex !== track.songIndex) this.ambient.playSong(track.songIndex)
    }
    this.notify()
  }
  pause() {
    this.cancelTransition()
    this.playingState = false
    this.savedPause = true
    if (!this.element.paused && this.fadeGain) {
      this.fade(0, 0.4)
      this.transitionTimer = setTimeout(() => { this.transitionTimer = null; this.element.pause() }, 400)
    } else this.element.pause()
    this.ambient.setSongEnabled(false)
    this.notify()
  }
  setVolumes() {
    this.element.volume = Math.max(0, Math.min(1, settings.volume * settings.music))
    this.element.muted = this.ambient.muted
    this.ambient.setVolumes()
  }
  next() {
    if (!this.tracks.length) return
    this.history.push(this.order[this.index])
    // on to the next song in the playlist; after the last one, round to the first
    this.index = (this.index + 1) % this.order.length
    this.switchTrack()
  }
  previous() {
    if (this.current?.file && this.element.currentTime > 3) { this.element.currentTime = 0; return }
    const previous = this.history.pop()
    if (previous !== undefined) {
      const position = this.order.indexOf(previous)
      if (position >= 0) this.index = position
    }
    this.switchTrack()
  }
  playIndex(i: number) {
    const position = this.order.indexOf(i)
    if (position < 0) return
    this.history.push(this.order[this.index])
    this.index = position
    this.switchTrack()
  }
  setMusicVolume(value: number) {
    saveSettings({ music: value })
    this.setVolumes()
    this.notify()
  }
}
