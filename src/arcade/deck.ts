/**
 * The Arcade (task 78): the cabinet in the grove opens a deck of minigames over the dimmed island. Every game is a
 * 45-second blitz: clear as many puzzles as you can, each one a little harder than the last. The deck keeps the clock,
 * the score and the bests (this browser); each game only deals puzzles and says when one is cleared.
 *
 * Loaded the first time it opens (from the cabinet, the grove's sticker, or the simple page), like the chess game.
 */
import './arcade.css'
import { creative } from '../content'
import { HEX_MATRIX } from './hexMatrix'
import { ROTARY_LOCK } from './rotaryLock'
import type { GameRun, Minigame, Sfx } from './types'

const GAMES: readonly Minigame[] = [HEX_MATRIX, ROTARY_LOCK]
const BLITZ_MS = 45_000
const BEST_KEY = 'island.arcade.best'
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function readBests(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, unknown>
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => Number.isInteger(v) && (v as number) >= 0)) as Record<string, number>
  } catch { return {} }
}
function writeBest(id: string, score: number) {
  try { localStorage.setItem(BEST_KEY, JSON.stringify({ ...readBests(), [id]: score })) } catch { /* private mode: the best lasts the visit */ }
}

type Phase = 'hub' | 'ready' | 'playing' | 'over'

export interface DeckOptions {
  onClose?: () => void
  /** the whole deck is the admin's (for now): it closes if they sign out while it's open */
  adminOnly?: boolean
  /** the island's sound effects (Ambient.arcade); silent without */
  sfx?: (kind: Sfx) => void
}

export class ArcadeDeck {
  isOpen = false
  private root: HTMLElement
  private hub: HTMLElement
  private play: HTMLElement
  private board: HTMLElement
  private card: HTMLElement
  private timeEl: HTMLElement
  private scoreEl: HTMLElement
  private bestEl: HTMLElement
  private sr: HTMLElement
  private opts: DeckOptions = {}
  private isAdmin = false
  private returnFocus: HTMLElement | null = null
  private game: Minigame | null = null
  private run: GameRun | null = null
  private phase: Phase = 'hub'
  private score = 0
  private level = 0
  private endsAt = 0
  /** time left when the page was hidden (the clock waits for you) */
  private heldMs = 0
  private raf = 0
  private lastWhole = 0
  private dealTimer = 0
  private bests = readBests()
  private reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('reduce-motion')

  constructor() {
    const root = document.createElement('div')
    root.className = 'arcade'
    root.hidden = true
    root.setAttribute('role', 'dialog')
    root.setAttribute('aria-modal', 'true')
    root.setAttribute('aria-labelledby', 'arcade-title')
    root.innerHTML = `
      <div class="arcade-sheet">
        <header class="arcade-head">
          <div><p class="eyebrow">play minigames</p><h2 id="arcade-title" tabindex="-1">The Arcade</h2></div>
          <button class="arcade-close" type="button" aria-label="Close the arcade">✕</button>
        </header>
        <section class="arcade-hub" aria-label="Pick a game">
          <p class="arcade-lede">Every game is a 45-second blitz: clear as many as you can, and each one gets a little harder.</p>
          <ul class="arcade-games" role="list"></ul>
        </section>
        <section class="arcade-play" hidden aria-labelledby="arcade-game-title">
          <div class="arcade-hud">
            <button class="arcade-back" type="button" data-arcade="hub">← all games</button>
            <h3 id="arcade-game-title"></h3>
            <dl class="arcade-stats">
              <div><dt>time</dt><dd class="arcade-time" role="timer">45.0</dd></div>
              <div><dt>cleared</dt><dd class="arcade-score">0</dd></div>
              <div><dt>best</dt><dd class="arcade-best">0</dd></div>
            </dl>
          </div>
          <div class="arcade-stage">
            <div class="arcade-board"></div>
            <div class="arcade-card" hidden></div>
          </div>
          <p class="arcade-help"></p>
        </section>
        <p class="arcade-sr" aria-live="polite"></p>
      </div>`
    document.body.append(root)
    this.root = root
    const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!
    this.hub = $('.arcade-hub')
    this.play = $('.arcade-play')
    this.board = $('.arcade-board')
    this.card = $('.arcade-card')
    this.timeEl = $('.arcade-time')
    this.scoreEl = $('.arcade-score')
    this.bestEl = $('.arcade-best')
    this.sr = $('.arcade-sr')
    this.drawHub()
    this.wire()
    // The same claim gates both the island and simple-page decks. Default to locked while it loads.
    void import('../shared/auth').then(({ subscribeAuth }) => {
      subscribeAuth((state) => this.setAdmin(state.configured && !state.loading && !!state.user && state.isAdmin))
    }).catch(() => this.setAdmin(false))
    // the QA script's handle on the deck (scripts/test-arcade.mjs), in development only
    if (import.meta.env.DEV) (window as unknown as { __arcade?: ArcadeDeck }).__arcade = this
  }

  // ------------------------------------------------------------------ opening and closing
  open(opts: DeckOptions = {}) {
    this.opts = opts
    if (this.isOpen) return
    this.isOpen = true
    this.returnFocus = document.activeElement as HTMLElement | null
    this.bests = readBests()
    this.showHub()
    this.root.hidden = false
    requestAnimationFrame(() => this.root.classList.add('open'))
    this.root.querySelector<HTMLElement>('.arcade-games button')?.focus({ preventScroll: true })
  }

  close() {
    if (!this.isOpen) return
    this.isOpen = false
    this.stopRun()
    this.root.classList.remove('open')
    this.root.hidden = true
    this.returnFocus?.focus?.({ preventScroll: true })
  }

  private requestClose() { if (this.opts.onClose) this.opts.onClose(); else this.close() }
  private sfx(kind: Sfx) { this.opts.sfx?.(kind) }
  private say(text: string) { this.sr.textContent = ''; requestAnimationFrame(() => { this.sr.textContent = text }) }

  // ------------------------------------------------------------------ the hub
  private drawHub() {
    this.root.querySelector('.arcade-games')!.innerHTML = GAMES.map((g) => `
      <li class="arcade-game-card">
        <div class="arcade-icon" aria-hidden="true">${g.icon}</div>
        <div class="arcade-game-text">
          <h3>${esc(g.title)}${g.adminOnly ? ` <span class="arcade-wip">${esc(creative.games.wip)}</span>` : ''}</h3>
          <p class="arcade-tagline">${esc(g.tagline)}</p>
          <p>${esc(g.rules)}</p>
          <ul class="arcade-controls for-fine">${g.controls.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
          <ul class="arcade-controls for-touch">${g.touch.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
        </div>
        <div class="arcade-game-foot">
          <p class="arcade-card-best" data-best="${g.id}"${g.adminOnly ? ' hidden' : ''}>${this.bestText(g.id)}</p>
          ${g.adminOnly ? `<p class="arcade-card-best" data-admin-note="${g.id}">${esc(creative.games.adminOnly)}</p>` : ''}
          <button class="arcade-go" type="button" data-play="${g.id}" aria-label="Play ${esc(g.title)}"${g.adminOnly ? ' disabled' : ''}>Play</button>
        </div>
      </li>`).join('')
  }
  private setAdmin(allowed: boolean) {
    if (allowed === this.isAdmin) return
    this.isAdmin = allowed
    for (const game of GAMES) {
      if (!game.adminOnly) continue
      this.root.querySelector<HTMLButtonElement>(`[data-play="${game.id}"]`)!.disabled = !allowed
      this.root.querySelector<HTMLElement>(`[data-admin-note="${game.id}"]`)!.hidden = allowed
      this.root.querySelector<HTMLElement>(`[data-best="${game.id}"]`)!.hidden = !allowed
    }
    if (!allowed && this.isOpen && this.opts.adminOnly) { this.requestClose(); return }
    if (!allowed && this.game?.adminOnly) {
      this.showHub()
      this.root.querySelector<HTMLElement>('.arcade-games button:not([disabled])')?.focus({ preventScroll: true })
      this.say(creative.games.adminOnly)
    }
  }
  private bestText(id: string) {
    const best = this.bests[id]
    return best ? `your best: <strong>${best}</strong> in 45 s` : 'no best yet'
  }
  private showHub() {
    this.stopRun()
    this.phase = 'hub'
    this.game = null
    for (const g of GAMES) this.root.querySelector(`[data-best="${g.id}"]`)!.innerHTML = this.bestText(g.id)
    this.hub.hidden = false
    this.play.hidden = true
    this.root.dataset.phase = 'hub'
    delete this.root.dataset.game
  }

  // ------------------------------------------------------------------ a game
  private choose(id: string) {
    const game = GAMES.find((g) => g.id === id)
    if (!game || (game.adminOnly && !this.isAdmin)) return
    this.stopRun()
    this.game = game
    this.hub.hidden = true
    this.play.hidden = false
    this.root.dataset.game = game.id
    this.root.querySelector('#arcade-game-title')!.textContent = game.title
    this.root.querySelector('.arcade-help')!.innerHTML = `<span class="for-fine">${esc(game.controls.join(' · '))}</span><span class="for-touch">${esc(game.touch.join(' · '))}</span>`
    this.board.replaceChildren()
    this.board.setAttribute('aria-label', `${game.title} board`)
    this.run = game.create(this.board, {
      sfx: (k) => this.sfx(k),
      reduced: this.reduced(),
      solved: () => this.cleared(),
      say: (t) => this.say(t),
    })
    this.run.deal(0)
    this.run.freeze()
    this.ready()
  }

  private ready() {
    this.phase = 'ready'
    this.root.dataset.phase = 'ready'
    this.score = 0
    this.level = 0
    this.showStats(BLITZ_MS)
    this.showCard(`<p class="arcade-card-title">${esc(this.game!.title)}</p>
      <p>${esc(this.game!.rules)}</p>
      <button class="arcade-go" type="button" data-arcade="start">Start · 45 s</button>`)
  }

  private start() {
    if (!this.run || !this.game || (this.game.adminOnly && !this.isAdmin)) return
    this.hideCard()
    this.phase = 'playing'
    this.root.dataset.phase = 'playing'
    this.score = 0
    this.level = 0
    this.endsAt = performance.now() + BLITZ_MS
    this.lastWhole = Math.ceil(BLITZ_MS / 1000)
    this.showStats(BLITZ_MS)
    this.run.deal(0)
    this.sfx('start')
    this.say(`Go! 45 seconds.`)
    this.run.focus?.()
    cancelAnimationFrame(this.raf)
    this.raf = requestAnimationFrame(this.tick)
  }

  private tick = () => {
    if (this.phase !== 'playing') return
    const left = Math.max(0, this.endsAt - performance.now())
    this.showStats(left)
    const whole = Math.ceil(left / 1000)
    if (whole !== this.lastWhole) {
      this.lastWhole = whole
      if (whole <= 5 && whole > 0) this.sfx('tick')
      if (whole === 10 || whole === 5) this.say(`${whole} seconds left`)
    }
    this.root.classList.toggle('hurry', left <= 5000)
    if (left <= 0) { this.timeUp(); return }
    this.raf = requestAnimationFrame(this.tick)
  }

  /** the game's puzzle is cleared: score it, and deal a harder one */
  private cleared() {
    if (this.phase !== 'playing') return
    const left = Math.max(0, this.endsAt - performance.now())
    if (!left) { this.timeUp(); return }
    this.score++
    this.level++
    this.showStats(left)
    this.sfx(this.game?.id === 'lock' ? 'lockClear' : 'clear')
    this.say(`Cleared! ${this.score}.`)
    this.board.classList.remove('cleared')
    void this.board.offsetWidth
    this.board.classList.add('cleared')
    clearTimeout(this.dealTimer)
    this.dealTimer = window.setTimeout(() => {
      this.board.classList.remove('cleared')
      if (this.phase === 'playing') this.run?.deal(this.level)
    }, this.reduced() ? 150 : 420)
  }

  private timeUp() {
    this.phase = 'over'
    this.root.dataset.phase = 'over'
    this.root.classList.remove('hurry')
    clearTimeout(this.dealTimer)
    this.board.classList.remove('cleared')
    this.run?.freeze()
    const id = this.game!.id
    const was = Math.max(this.bests[id] ?? 0, readBests()[id] ?? 0)
    const best = this.score > was
    this.bests[id] = Math.max(this.score, was)
    if (best) writeBest(id, this.score)
    this.showStats(0)
    this.sfx(best ? 'best' : 'end')
    const line = this.score === 1 ? 'You cleared 1 puzzle.' : `You cleared ${this.score} puzzles.`
    this.showCard(`<p class="arcade-card-title">Time!</p>
      <p class="arcade-final"><strong>${this.score}</strong> cleared</p>
      <p>${best ? (was ? `A new best! (It was ${was}.)` : 'Your first best.') : `Your best is ${was}.`}</p>
      <div class="arcade-card-acts"><button class="arcade-go" type="button" data-arcade="again">Play again</button>
      <button class="arcade-soft" type="button" data-arcade="hub">All games</button></div>`)
    this.say(`Time! ${line} ${best ? 'A new best.' : `Your best is ${was}.`}`)
  }

  private stopRun() {
    cancelAnimationFrame(this.raf)
    clearTimeout(this.dealTimer)
    this.root.classList.remove('hurry')
    this.board.classList.remove('cleared')
    this.run?.destroy()
    this.run = null
    this.hideCard()
  }

  private showStats(leftMs: number) {
    const time = (Math.ceil(leftMs / 100) / 10).toFixed(1)
    const score = String(this.score)
    const best = String(Math.max(this.bests[this.game?.id ?? ''] ?? 0, this.phase === 'playing' ? this.score : 0))
    if (this.timeEl.textContent !== time) this.timeEl.textContent = time
    if (this.scoreEl.textContent !== score) this.scoreEl.textContent = score
    if (this.bestEl.textContent !== best) this.bestEl.textContent = best
  }
  private showCard(html: string) {
    this.card.innerHTML = html
    this.card.hidden = false
    this.card.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  }
  private hideCard() { this.card.hidden = true; this.card.replaceChildren() }

  // ------------------------------------------------------------------ input
  private wire() {
    const root = this.root
    root.querySelector('.arcade-close')!.addEventListener('click', () => this.requestClose())
    root.addEventListener('click', (e) => {
      const t = e.target as HTMLElement
      const play = t.closest<HTMLElement>('[data-play]')?.dataset.play
      if (play) { this.choose(play); return }
      const act = t.closest<HTMLElement>('[data-arcade]')?.dataset.arcade
      if (act === 'start' || act === 'again') this.start()
      else if (act === 'hub') {
        const was = this.game?.id
        this.showHub()
        root.querySelector<HTMLElement>(`[data-play="${was}"]`)?.focus({ preventScroll: true })
      }
    })
    // a click on the dimmed island around the sheet closes the deck (not during a run)
    root.addEventListener('pointerdown', (e) => {
      if (e.target === root && this.phase !== 'playing') this.requestClose()
    })
    // the page hidden: the clock waits
    document.addEventListener('visibilitychange', () => {
      if (this.phase !== 'playing') return
      if (document.hidden) { this.heldMs = Math.max(0, this.endsAt - performance.now()); cancelAnimationFrame(this.raf) }
      else { this.endsAt = performance.now() + this.heldMs; this.raf = requestAnimationFrame(this.tick) }
    })
    // Escape steps back: a game to the deck's games, the deck to the island. Tab stays inside. (On the document, first:
    // a click on the sheet's background leaves focus on the page, and Escape there mustn't reach the island and close
    // the deck in the middle of a run.)
    document.addEventListener('keydown', (e) => {
      if (!this.isOpen) return
      if (e.key === 'Escape') {
        e.stopPropagation()
        e.preventDefault()
        if (this.phase === 'hub') this.requestClose()
        else { const was = this.game?.id; this.showHub(); root.querySelector<HTMLElement>(`[data-play="${was}"]`)?.focus({ preventScroll: true }) }
        return
      }
      if (e.key !== 'Tab') return
      const all = [...root.querySelectorAll<HTMLElement>('button, [tabindex="0"]')]
        .filter((x) => x.offsetParent !== null && !x.matches(':disabled') && x.tabIndex >= 0)
      if (!all.length) return
      const first = all[0], last = all[all.length - 1]
      if (!root.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus() }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }, true)
  }

  /** for the QA scripts */
  get state() { return { phase: this.phase, game: this.game?.id ?? null, score: this.score, level: this.level, bests: { ...this.bests } } }
  /** for the QA scripts: end the run now */
  finishNow() { if (this.phase === 'playing') { this.endsAt = performance.now(); } }
}
