import './radio.css'
import { settings } from '../core/settings'
import type { MusicSource } from '../ui/musicDock'
import { room as words } from './content'
import type { Sound } from './Sound'

const stations = words.radio.stations.filter((s) => !s.december || new Date().getMonth() === 11)
const records = words.recordNames

interface VideoPlayer {
  playVideo(): void
  pauseVideo(): void
  loadVideoById(id: string): void
  cueVideoById(id: string): void
  setVolume(volume: number): void
  mute(): void
  unMute(): void
  destroy(): void
}
interface PlayerEvents {
  onReady(event: { target: VideoPlayer }): void
  onStateChange(event: { data: number }): void
  onError(): void
  onAutoplayBlocked(): void
}
type YouTubeWindow = Window & {
  YT?: { Player?: new (iframe: HTMLIFrameElement, configuration: { events: PlayerEvents }) => VideoPlayer }
  onYouTubeIframeAPIReady?: () => void
}

let apiPending: Promise<void> | undefined
function youTubeApi() {
  const host = window as YouTubeWindow
  if (host.YT?.Player) return Promise.resolve()
  apiPending ??= new Promise((resolve, reject) => {
    const before = host.onYouTubeIframeAPIReady
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    const timeout = window.setTimeout(() => reject(new Error('the radio player did not load')), 7000)
    host.onYouTubeIframeAPIReady = () => { clearTimeout(timeout); before?.(); resolve() }
    script.onerror = () => { clearTimeout(timeout); reject(new Error('the radio player is unavailable')) }
    document.head.append(script)
  })
  return apiPending
}

/** what's remembered in `cottage-v1`: on (the default for a first visit), which station, and the music volume */
export interface RadioState { on: boolean; track: number; volume: number }

const PLAYING = 1, BUFFERING = 3

/**
 * The cottage radio (task 59): Lofi Girl's live streams as the room's music. The YouTube player is never on screen (an
 * unseen frame behind the room, so no video ever flashes up), and the music dock at the bottom left drives it: play and
 * pause, the stations back and forth (a short fade between them), and the volume. It starts by itself when the room
 * shows if the browser allows sound; if not, the dock asks for a tap and the first click or key anywhere starts it.
 * If YouTube can't load (blocked, offline, an embed error), the generated lofi records play instead.
 */
export class LofiRadio extends EventTarget implements MusicSource {
  private frame?: HTMLIFrameElement
  private player?: VideoPlayer
  private started = false
  private ready = false
  private yt = -1
  private offline = false
  private offlineTrack = 0
  private blocked = false
  private leaving = false
  /** 0..1 on top of the volume, for fades between stations and on the way out */
  private fade = 1
  private fadeTimer = 0
  private watchdog = 0
  private streamWatchdog = 0
  /** stations YouTube refused this visit (an embed error): skipped */
  private refused = new Set<number>()

  constructor(private sound: Sound, private state: RadioState, private persist: () => void) {
    super()
    this.state.track = ((this.state.track % stations.length) + stations.length) % stations.length
  }

  get current() {
    if (this.offline) return { title: records[this.offlineTrack], artist: words.radio.offline }
    const { title, live } = stations[this.state.track]
    return { title, artist: words.radio.artist, live }
  }
  get playing() {
    if (!this.state.on || this.sound.muted) return false
    return this.offline ? this.sound.isPlaying : this.yt === PLAYING
  }
  get waiting() { return this.state.on && !this.sound.muted && this.blocked }
  get musicVolume() { return this.state.volume }
  get muted() { return this.sound.muted }

  /** once the room is showing: the radio starts if it's on (it is, unless the visitor turned it off last time) */
  enter() {
    if (this.state.on) void this.start()
  }

  /** the first click or key in the cottage: the moment a browser that blocked sound lets it play */
  onGesture() {
    if (this.leaving || !this.state.on || this.sound.muted) return
    if (this.offline) {
      if (!this.sound.isPlaying) {
        this.sound.setRecord(true, this.offlineTrack)
        this.changed()
      }
      return
    }
    if (!this.started) { void this.start(); return }
    if (this.ready && this.yt !== PLAYING) this.player?.playVideo()
  }

  play() {
    this.state.on = true
    if (this.sound.muted) this.sound.toggle()     // play means sound: it lifts the cottage's mute too
    this.fade = 1
    if (this.offline) this.sound.setRecord(true, this.offlineTrack)
    else if (!this.started) void this.start()
    else if (this.ready) { this.setVolumes(); this.player?.playVideo() }
    this.changed()
  }

  pause() {
    this.state.on = false
    this.blocked = false
    clearTimeout(this.streamWatchdog)
    this.player?.pauseVideo()
    if (this.sound.isPlaying) this.sound.setRecord(false)
    this.changed()
  }

  /** leaving the cottage: a quick fade under the veil (the visitor's choice stays as it was) */
  stop() {
    this.leaving = true
    clearTimeout(this.streamWatchdog)
    this.rampTo(0, 400, () => this.player?.pauseVideo())
    if (this.sound.isPlaying) this.sound.setRecord(false)
  }

  restore() {
    this.leaving = false
    this.rampTo(1, 0)
    this.onGesture()
  }

  previous() { this.changeStation(-1) }
  next() { this.changeStation(1) }

  setMusicVolume(value: number) {
    this.state.volume = Math.max(0, Math.min(1, value))
    this.setVolumes()
    this.changed()
  }

  /** the volume × the site's master volume × any fade; the cottage's mute mutes the stream too */
  setVolumes() {
    this.sound.setMusicVolume(this.state.volume)
    if (!this.player || !this.ready) return
    if (this.sound.muted) this.player.mute()
    else this.player.unMute()
    this.player.setVolume(Math.round(100 * settings.volume * this.state.volume * this.fade))
  }

  private changeStation(offset: number) {
    clearTimeout(this.streamWatchdog)
    if (this.offline) {
      this.offlineTrack = (this.offlineTrack + offset + records.length) % records.length
      if (this.state.on) this.sound.setRecord(true, this.offlineTrack)
      this.changed()
      return
    }
    do this.state.track = (this.state.track + offset + stations.length) % stations.length
    while (this.refused.has(this.state.track) && this.refused.size < stations.length)
    if (this.ready && this.player) {
      const id = stations[this.state.track].id
      this.rampTo(0, 260, () => {
        if (this.state.on && !this.sound.muted) this.player?.loadVideoById(id)
        else this.player?.cueVideoById(id)
        this.rampTo(1, 700)
      })
    } else if (this.state.on) void this.start()
    this.changed()
  }

  private rampTo(target: number, ms: number, done?: () => void) {
    clearInterval(this.fadeTimer)
    const from = this.fade, t0 = performance.now()
    if (!this.ready || ms <= 0) { this.fade = target; this.setVolumes(); done?.(); return }
    this.fadeTimer = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms)
      this.fade = from + (target - from) * k
      this.setVolumes()
      if (k >= 1) { clearInterval(this.fadeTimer); done?.() }
    }, 30)
  }

  private changed() { this.persist(); this.dispatchEvent(new Event('change')) }

  private async start() {
    if (this.started || this.offline) return
    this.started = true
    try {
      await youTubeApi()
    } catch {
      this.goOffline()
      return
    }
    const Player = (window as YouTubeWindow).YT?.Player
    if (!Player) { this.goOffline(); return }
    const station = stations[this.state.track]
    const frame = this.frame = document.createElement('iframe')
    frame.className = 'cottage-radio-frame'
    frame.title = 'Lofi Girl radio'
    frame.setAttribute('aria-hidden', 'true')
    frame.tabIndex = -1
    // never picture-in-picture: some browsers (Arc, Chrome's automatic PiP) pop a playing video out into a floating
    // window when you switch tabs, and this one is only ever meant to be heard
    frame.allow = "autoplay; encrypted-media; picture-in-picture 'none'"
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.src = `https://www.youtube-nocookie.com/embed/${station.id}?enablejsapi=1&playsinline=1&controls=0&disablekb=1`
      + `&fs=0&rel=0&iv_load_policy=3&origin=${encodeURIComponent(location.origin)}`
    this.watchdog = window.setTimeout(() => { if (!this.ready) this.goOffline() }, 9000)
    // the player is made once the frame has loaded: before that, YouTube's script posts to a blank frame (a warning)
    const loaded = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }))
    document.body.append(frame)
    await loaded
    if (this.offline) return
    this.player = new Player(frame, { events: {
      onReady: ({ target }) => {
        if (this.offline) { target.destroy(); return }
        clearTimeout(this.watchdog)
        this.player = target
        this.ready = true
        this.setVolumes()
        if (!this.leaving && this.state.on && !this.sound.muted) {
          target.playVideo()
          // a browser that wants a click first leaves it unstarted: ask for a tap (the dock pulses)
          window.setTimeout(() => {
            if (this.state.on && this.yt !== PLAYING && this.yt !== BUFFERING) { this.blocked = true; this.changed() }
          }, 2500)
        }
        this.changed()
      },
      onStateChange: ({ data }) => {
        if (this.offline) return
        this.yt = data
        clearTimeout(this.streamWatchdog)
        if (data === PLAYING) this.blocked = false
        if (data === BUFFERING && !this.leaving && this.state.on && !this.sound.muted) {
          this.streamWatchdog = window.setTimeout(() => {
            if (this.yt === BUFFERING && this.state.on && !this.sound.muted) this.goOffline()
          }, 14000)
        }
        this.changed()
      },
      // a station that won't play embedded is skipped; when none will, the records play instead
      onError: () => {
        this.refused.add(this.state.track)
        if (this.refused.size >= stations.length) { this.goOffline(); return }
        this.changeStation(1)
      },
      onAutoplayBlocked: () => {
        clearTimeout(this.streamWatchdog)
        this.blocked = true
        this.changed()
      },
    } })
  }

  /** YouTube is out of reach: the generated records instead, the same controls */
  private goOffline() {
    if (this.offline) return
    clearTimeout(this.watchdog)
    clearTimeout(this.streamWatchdog)
    this.offline = true
    this.blocked = false
    this.ready = false
    try { this.player?.destroy() } catch { /* already gone */ }
    this.player = undefined
    this.frame?.remove()
    this.frame = undefined
    this.offlineTrack = this.state.track % records.length
    if (!this.leaving && this.state.on && !this.sound.muted && this.sound.ctx?.state === 'running') this.sound.setRecord(true, this.offlineTrack)
    this.changed()
  }
}
