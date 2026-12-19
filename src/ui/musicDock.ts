import { settings } from '../core/settings'
import './musicDock.css'

export interface MusicSource {
  readonly current: { title: string; artist?: string; live?: boolean } | undefined
  readonly playing: boolean
  /** wants to play but the browser is waiting for a first tap or key (autoplay blocked) */
  readonly waiting?: boolean
  /** the page's sound is switched off (pressing play turns it back on) */
  readonly muted?: boolean
  readonly musicVolume?: number
  readonly level?: number | null
  readonly duration?: number
  readonly position?: number
  seek?(seconds: number): void
  addEventListener(type: string, listener: EventListener): void
  play(): void
  pause(): void
  next(): void
  previous(): void
  setMusicVolume(value: number): void
}

const ICON = {
  previous: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="stroke" d="M6.5 6.5v11"/><path d="M18 6.8v10.4a.8.8 0 0 1-1.25.66L9.6 12.66a.8.8 0 0 1 0-1.32l7.15-5.2A.8.8 0 0 1 18 6.8z"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="stroke" d="M17.5 6.5v11"/><path d="M6 6.8v10.4a.8.8 0 0 0 1.25.66l7.15-5.2a.8.8 0 0 0 0-1.32L7.25 6.14A.8.8 0 0 0 6 6.8z"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.9v12.2a1 1 0 0 0 1.52.85l9.4-6.1a1 1 0 0 0 0-1.7l-9.4-6.1A1 1 0 0 0 8.5 5.9z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="5.5" width="3.6" height="13" rx="1.4"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.4"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9.6h2.9L11.4 6v12l-4-3.6H4.5z"/><path class="stroke" d="M15 9.4a3.6 3.6 0 0 1 0 5.2M17.4 7a7 7 0 0 1 0 10"/></svg>',
}

/** What the dock says (each page brings its own: src/content.ts, src/cottage/content.ts). Shown lowercase. */
export interface DockWords {
  label: string
  controls: string
  previous: string
  play: string
  pause: string
  next: string
  volume: string
  empty: string
  waiting: string
  muted: string
  progress?: { label: string; value: (elapsed: string, total: string) => string }
  live?: string
}

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * The little music player at the bottom left (task 58 on the island, task 59 in the cottage): a few dancing bars, what's
 * playing (lowercase, in the site's rounded type), back / play-pause / next, and a volume slider. Its visibility
 * follows the scene. The same dock serves the island's playlist and the cottage's radio; each page tints it.
 */
export class MusicDock {
  private static count = 0
  readonly element = document.createElement('section')
  private previous = document.createElement('button')
  private toggle = document.createElement('button')
  private next = document.createElement('button')
  private title = document.createElement('span')
  private titleText = document.createElement('span')
  private artist = document.createElement('span')
  private volume = document.createElement('input')
  private volumeButton = document.createElement('button')
  private bars = document.createElement('span')
  private progress?: HTMLInputElement
  private elapsed?: HTMLSpanElement
  private total?: HTMLSpanElement
  private live?: HTMLSpanElement
  private elapsedSecond = -1
  /** the seek bar is held: it follows the pointer and the song jumps only when it's let go, like Spotify's */
  private scrubbing = false
  private seekRow?: HTMLSpanElement
  private liveRow?: HTMLSpanElement
  private amp = -1

  constructor(private source: MusicSource, private words: DockWords, private islandMarquee = false) {
    const el = this.element
    el.className = 'music-dock'
    if (islandMarquee) el.classList.add('island-marquee')
    el.setAttribute('role', 'region')
    el.setAttribute('aria-label', words.label)
    for (const b of [this.previous, this.toggle, this.next]) { b.type = 'button'; b.className = 'md-btn' }
    this.toggle.classList.add('md-play')
    this.previous.innerHTML = ICON.previous
    this.next.innerHTML = ICON.next
    this.previous.setAttribute('aria-label', words.previous)
    this.next.setAttribute('aria-label', words.next)
    this.previous.onclick = () => source.previous()
    this.next.onclick = () => source.next()
    this.toggle.onclick = () => source.playing ? source.pause() : source.play()

    this.bars.className = 'md-bars'
    this.bars.setAttribute('aria-hidden', 'true')
    for (let i = 0; i < 4; i++) this.bars.appendChild(document.createElement('i'))
    // paused, the bars lie down and a little z drifts up now and then
    const z = document.createElement('b')
    z.className = 'md-z'
    z.textContent = 'z'
    this.bars.appendChild(z)

    const text = document.createElement('span')
    text.className = 'md-text'
    this.title.className = 'md-title'
    this.titleText.className = 'md-title-text'
    this.title.append(this.titleText)
    this.artist.className = 'md-artist'
    text.setAttribute('aria-live', 'polite')
    text.append(this.title, this.artist)

    const nowPlaying = document.createElement('span')
    nowPlaying.className = 'md-now-playing'
    nowPlaying.append(text)
    if (words.progress && source.seek) {
      const progress = this.progress = document.createElement('input')
      progress.className = 'md-progress'
      progress.type = 'range'
      progress.min = progress.max = progress.value = '0'
      progress.step = 'any'
      progress.disabled = true
      progress.setAttribute('aria-label', words.progress.label)
      const release = () => {
        if (!this.scrubbing) return
        this.setScrubbing(false)
        source.seek?.(progress.valueAsNumber)
      }
      progress.onpointerdown = (event) => { if (event.button === 0 && !progress.disabled) this.setScrubbing(true) }
      progress.oninput = () => {
        if (this.scrubbing) this.paintProgress(progress.valueAsNumber, source.duration ?? 0)
        else source.seek?.(progress.valueAsNumber)
      }
      progress.onchange = release
      addEventListener('pointerup', release)
      addEventListener('pointercancel', release)
      progress.onkeydown = (event) => {
        const duration = source.duration
        if (!duration) return
        let position = source.position ?? 0
        switch (event.key) {
          case 'ArrowLeft': case 'ArrowDown': position -= 5; break
          case 'ArrowRight': case 'ArrowUp': position += 5; break
          case 'Home': position = 0; break
          case 'End': position = duration; break
          default: return
        }
        event.preventDefault()
        event.stopPropagation()
        source.seek?.(position)
      }
      const seek = document.createElement('span')
      seek.className = 'md-seek'
      const elapsed = this.elapsed = document.createElement('span')
      const total = this.total = document.createElement('span')
      elapsed.className = 'md-time md-elapsed'
      total.className = 'md-time md-total'
      for (const time of [elapsed, total]) { time.setAttribute('aria-hidden', 'true'); time.textContent = '-:--' }
      seek.append(elapsed, progress, total)
      this.seekRow = seek
    }
    if (words.live) {
      const live = this.live = document.createElement('span')
      live.className = 'md-live'
      live.textContent = words.live
      if (this.seekRow) nowPlaying.append(live)
      else {
        // a live station has nowhere to seek: its bottom row reads LIVE beside a full bar, like a stream at its live edge
        const row = this.liveRow = this.seekRow = document.createElement('span')
        row.className = 'md-seek md-live-row'
        const bar = document.createElement('span')
        bar.className = 'md-live-bar'
        bar.setAttribute('aria-hidden', 'true')
        row.append(live, bar)
      }
    }
    if (this.seekRow) el.classList.add('md-rows')

    const buttons = document.createElement('span')
    buttons.className = 'md-buttons'
    buttons.setAttribute('role', 'toolbar')
    buttons.setAttribute('aria-label', words.controls)
    buttons.append(this.previous, this.toggle, this.next)

    const vol = document.createElement('label')
    vol.className = 'md-volume'
    vol.id = `music-volume-${++MusicDock.count}`
    this.volumeButton.type = 'button'
    this.volumeButton.className = 'md-btn md-volume-button'
    this.volumeButton.innerHTML = ICON.speaker
    this.volumeButton.setAttribute('aria-label', words.volume)
    this.volumeButton.setAttribute('aria-expanded', 'false')
    this.volumeButton.setAttribute('aria-controls', vol.id)
    this.volumeButton.onclick = () => this.showVolume(!el.classList.contains('show-volume'))
    vol.innerHTML = ICON.speaker
    this.volume.type = 'range'
    this.volume.min = '0'
    this.volume.max = '100'
    this.volume.setAttribute('aria-label', words.volume)
    this.volume.oninput = () => {
      this.paintVolume()
      source.setMusicVolume(Number(this.volume.value) / 100)
    }
    vol.append(this.volume)

    el.append(this.bars, nowPlaying, buttons, this.volumeButton, vol)
    if (this.seekRow) el.append(this.seekRow)
    // arrow keys move between the controls (the slider keeps its own arrows)
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && el.classList.contains('show-volume')) {
        event.preventDefault()
        event.stopPropagation()
        this.showVolume(false)
        this.volumeButton.focus()
        return
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const controls = [this.previous, this.toggle, this.next]
      const at = controls.indexOf(document.activeElement as HTMLButtonElement)
      if (at < 0) return
      event.preventDefault()
      controls[(at + (event.key === 'ArrowRight' ? 1 : controls.length - 1)) % controls.length].focus()
    })
    // a tap anywhere else folds the phone's volume away again
    document.addEventListener('pointerdown', (event) => {
      if (el.classList.contains('show-volume') && !el.contains(event.target as Node)) this.showVolume(false)
    })
    source.addEventListener('change', () => this.refresh())
    document.body.append(el)
    addEventListener('resize', () => this.fitTitle())
    if (islandMarquee) void document.fonts.ready.then(() => this.fitTitle())
    this.refresh()
  }

  private showVolume(visible: boolean) {
    this.element.classList.toggle('show-volume', visible)
    this.volumeButton.setAttribute('aria-expanded', String(visible))
  }

  private paintVolume() {
    this.volume.style.setProperty('--fill', `${this.volume.value}%`)
  }

  refresh() {
    const s = this.source
    const track = s.current
    const w = this.words
    const title = track?.title ?? w.empty
    if (this.titleText.textContent !== title) {
      if (this.islandMarquee) this.title.classList.remove('md-scroll')
      this.titleText.textContent = title
      requestAnimationFrame(() => this.fitTitle())
    }
    const artist = s.muted ? w.muted : s.waiting ? w.waiting : track?.artist ?? ''
    if (this.artist.textContent !== artist) this.artist.textContent = artist
    if (this.liveRow) this.liveRow.hidden = !track?.live
    else if (this.live) this.live.hidden = !track?.live
    this.toggle.innerHTML = s.playing ? ICON.pause : ICON.play
    this.toggle.setAttribute('aria-label', s.playing ? w.pause : w.play)
    this.element.classList.toggle('playing', s.playing)
    this.element.classList.toggle('waiting', !!s.waiting && !s.playing)
    this.volume.value = String(Math.round((s.musicVolume ?? settings.music) * 100))
    this.paintVolume()
  }

  private setScrubbing(on: boolean) {
    this.scrubbing = on
    this.element.classList.toggle('md-scrubbing', on)
  }

  /** Sample from the island's frame loop while the dock is on screen. */
  updateProgress() {
    const { progress, source } = this
    if (!progress) return
    // a generated song has no length (undefined), and a recording reads 0 until it loads: the bar waits, empty
    const duration = source.duration ?? 0
    if (progress.max !== String(duration)) {
      progress.max = String(duration)
      progress.disabled = !duration
      this.elapsedSecond = -1
      if (!duration) this.setScrubbing(false)
    }
    if (this.scrubbing) return
    const position = duration ? Math.min(duration, source.position ?? 0) : 0
    const value = Math.round(position * 4) / 4
    if (progress.valueAsNumber !== value) progress.valueAsNumber = value
    this.paintProgress(value, duration)
  }

  /** The bar's fill and the times either side of it, for the song's position or the one being dragged to. */
  private paintProgress(position: number, duration: number) {
    const { progress, elapsed, total, words } = this
    if (!progress || !elapsed || !total || !words.progress) return
    const second = Math.floor(position)
    const length = duration ? formatTime(Math.floor(duration)) : '-:--'
    if (second !== this.elapsedSecond || total.textContent !== length) {
      this.elapsedSecond = second
      const at = duration ? formatTime(second) : '-:--'
      elapsed.textContent = at
      total.textContent = length
      progress.setAttribute('aria-valuetext', duration ? words.progress.value(at, length) : '')
    }
    const fill = duration ? `${(100 * Math.min(1, position / duration)).toFixed(2)}%` : '0%'
    if (progress.style.getPropertyValue('--fill') !== fill) progress.style.setProperty('--fill', fill)
  }

  /**
   * The music's loudness right now (0..1) to scale the bars by, once a frame while the dock shows; null leaves them to
   * their own dance (the generated songs have no meter). Smoothed, and written only when it moves.
   */
  meter(level: number | null) {
    const target = level === null ? 1 : 0.35 + 0.65 * Math.min(1, level * 1.6)
    const amp = this.amp < 0 ? target : this.amp + (target - this.amp) * 0.18
    if (Math.abs(amp - this.amp) < 0.01) return
    this.amp = amp
    this.bars.style.setProperty('--amp', amp.toFixed(2))
  }

  /** Measures only the text that is clipped by the title column. */
  private fitTitle() {
    const over = this.titleText.scrollWidth - this.title.clientWidth
    const scrolls = over > 2
    this.title.classList.toggle('md-scroll', scrolls)
    if (this.islandMarquee) this.title.tabIndex = scrolls ? 0 : -1
    if (!scrolls) return
    this.title.style.setProperty('--shift', `${-over - (this.islandMarquee ? 12 : 6)}px`)
    const duration = this.islandMarquee ? Math.max(1.4, over / 27 + 0.6) : 7 + over / 14
    this.title.style.setProperty('--scroll-time', `${duration.toFixed(1)}s`)
  }

  setVisible(visible: boolean) {
    this.element.classList.toggle('hidden', !visible)
    this.element.inert = !visible
    if (!visible) this.showVolume(false)
  }
}
