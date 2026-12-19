import './chess.css'
import { currencyWords } from '../content'
import { chessSessionKey, getSave, getSaveOwner, recordChessResult, subscribeSave } from '../shared/save'
import { celebrateStarlights } from '../shared/starlights'
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import piecesUrl from '../assets/chess/pieces.webp'

/*
 * A game against "Matthew" at the chess table (task 41): the board, his moves from a Web Worker
 * (src/chess/worker.ts, src/chess/engine.ts), a few words from him, the move list, and the game kept in
 * localStorage between visits. Moves by dragging, by clicking a piece then a square, by the keyboard on the board
 * (arrow keys, then Enter), or typed ("Nf3", "O-O", "e7e8q").
 */

type Side = 'w' | 'b'
interface Record3 { won: number; lost: number; drawn: number }
interface Saved { history: string[]; player: Side; result: string | null; record: Record3 }
interface Reply { id: number; san?: string; mood?: string; eval?: number; error?: string }

/** what the game keeps in localStorage; `record.won` is the "games won against Matthew" count (task 26 reads it) */
export const CHESS_KEY = 'chess-v1'
const FILES = 'abcdefgh'
const NAMES: Record<PieceSymbol, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
const SPRITE = 'kqrbnp'          // the columns of pieces.webp (white on top, black below)
const THINK_MS = [550, 1500]     // he takes at least a moment, even when the answer is quick

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function loadRecord(): Record3 {
  return getSave().chess
}

export class ChessGame {
  isOpen = false
  private root: HTMLElement
  private board: HTMLElement
  private cells = new Map<Square, HTMLButtonElement>()
  private g = new Chess()
  private player: Side = 'w'
  private result: string | null = null
  private record: Record3 = { won: 0, lost: 0, drawn: 0 }
  private owner = getSaveOwner()
  private selected: Square | null = null
  private cursor: Square = 'e2'
  private worker: Worker | null = null
  private ask = 0
  private onClose?: () => void
  private returnFocus: HTMLElement | null = null
  private drag: { from: Square; x: number; y: number; id: number; ghost: HTMLElement | null } | null = null
  private promo: { from: Square; to: Square } | null = null
  private resignArmed = 0
  private pending: { id: number; start: number; wait: number } | null = null

  constructor() {
    this.root = document.createElement('div')
    this.root.className = 'chess'
    this.root.hidden = true
    this.root.setAttribute('role', 'dialog')
    this.root.setAttribute('aria-modal', 'true')
    this.root.setAttribute('aria-labelledby', 'chess-title')
    this.root.style.setProperty('--pieces', `url(${piecesUrl})`)
    this.root.innerHTML = `
      <div class="chess-sheet">
        <header class="chess-head">
          <div><p class="eyebrow">the chess table</p><h2 id="chess-title">Chess with Matthew</h2></div>
          <button class="chess-close" type="button" aria-label="Close the game">✕</button>
        </header>
        <div class="chess-body">
          <div class="chess-play">
            <div class="chess-who them">
              <span class="chess-avatar" aria-hidden="true">M</span>
              <span class="chess-name">Matthew <small>plays about 750–800</small></span>
              <p class="chess-bubble" aria-live="polite"></p>
            </div>
            <div class="chess-board" role="group"></div>
            <div class="chess-who you"><span class="chess-avatar" aria-hidden="true">you</span><span class="chess-status" aria-live="polite"></span></div>
          </div>
          <aside class="chess-side">
            <ol class="chess-moves" aria-label="Moves so far"></ol>
            <form class="chess-type">
              <label for="chess-input">or type a move</label>
              <div class="chess-type-row"><input id="chess-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="e4, Nf3, O-O" /><button type="submit">play</button></div>
              <p class="chess-error" aria-live="polite"></p>
            </form>
            <div class="chess-actions">
              <div class="chess-new" role="group" aria-label="New game"><span>new game as</span>
                <button type="button" data-new="w">white</button><button type="button" data-new="b">black</button><button type="button" data-new="r">either</button>
              </div>
              <button type="button" class="chess-resign" data-act="resign">resign</button>
            </div>
            <p class="chess-record"></p>
          </aside>
        </div>
        <div class="chess-promo" hidden><p>promote to</p><div class="chess-promo-row"></div></div>
        <p class="chess-sr" aria-live="assertive"></p>
      </div>`
    document.body.append(this.root)
    this.board = this.root.querySelector('.chess-board')!
    for (let i = 0; i < 64; i++) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'chess-sq'
      this.board.append(b)
    }
    this.wire()
    this.restore()
    subscribeSave(() => {
      if (this.owner !== getSaveOwner()) {
        this.owner = getSaveOwner()
        this.ask++
        this.pending = null
        this.cancelDrag()
        this.hidePromo()
        this.g = new Chess()
        this.selected = null
        this.restore()
        if (this.isOpen && !this.result && this.g.turn() !== this.player) this.think()
      }
      this.record = loadRecord()
      if (this.isOpen) this.render()
    })
  }

  // ------------------------------------------------------------------ opening and closing
  open(opts: { onClose?: () => void } = {}) {
    this.onClose = opts.onClose
    if (this.isOpen) return
    this.isOpen = true
    this.returnFocus = document.activeElement as HTMLElement | null
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = (e: MessageEvent<Reply>) => this.answer(e.data)
    this.root.hidden = false
    requestAnimationFrame(() => this.root.classList.add('open'))
    this.render()
    if (!this.g.history().length && !this.result) this.say(this.player === 'w' ? "hi! you're white, so you go first." : "hi! i'll start then.")
    if (!this.result && this.g.turn() !== this.player) this.think()
    this.cellFor(this.cursor).focus({ preventScroll: true })
  }

  close() {
    if (!this.isOpen) return
    this.isOpen = false
    this.ask++
    this.worker?.terminate()
    this.worker = null
    this.cancelDrag()
    this.hidePromo()
    this.root.classList.remove('open')
    this.root.hidden = true
    this.returnFocus?.focus?.({ preventScroll: true })
  }

  private requestClose() { if (this.onClose) this.onClose(); else this.close() }

  // ------------------------------------------------------------------ the game
  private newGame(side: Side | 'r') {
    this.ask++
    this.g = new Chess()
    this.player = side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side
    this.result = null
    this.selected = null
    this.cursor = this.player === 'w' ? 'e2' : 'e7'
    this.save()
    this.render()
    this.say(this.player === 'w' ? pick(["you're white. your move!", 'white for you. go ahead!']) : pick(["i'll go first then.", "black for you. i'll start."]))
    if (this.g.turn() !== this.player) this.think()
    this.cellFor(this.cursor).focus({ preventScroll: true })
  }

  private legalFrom(sq: Square) { return this.g.moves({ square: sq, verbose: true }) }
  private myTurn() { return !this.result && this.g.turn() === this.player && this.isOpen }

  /** a click or Enter on a square */
  private press(sq: Square) {
    if (!this.myTurn()) return
    if (this.selected && this.legalFrom(this.selected).some((m) => m.to === sq)) return this.tryMove(this.selected, sq)
    const p = this.g.get(sq)
    this.selected = p && p.color === this.player && this.selected !== sq ? sq : null
    this.render()
  }

  private tryMove(from: Square, to: Square) {
    const options = this.legalFrom(from).filter((m) => m.to === to)
    if (!options.length) { this.selected = null; this.render(); return }
    if (options.length > 1 && options[0].promotion) return this.showPromo(from, to)
    this.play(options[0])
  }

  private play(m: Move | { from: Square; to: Square; promotion?: string }) {
    const before = this.g.history().length
    let done: Move
    try { done = this.g.move(m) } catch { return }
    if (this.g.history().length === before) return
    this.selected = null
    this.cursor = done.to
    this.save()
    this.render()
    this.announce(`You played ${this.describe(done)}.`)
    if (this.finish()) return
    if (done.captured === 'q') this.say('oh no, my queen')
    else if (done.captured && done.captured !== 'p' && Math.random() < 0.6) this.say(pick(['oops.', 'ah, i missed that.', 'wait, no…', 'hmm, fair.']))
    else if (this.g.inCheck()) this.say(pick(['uh oh.', 'check, huh.']))
    else if ((done.captured || done.san.includes('+')) && Math.random() < 0.3) this.say('hmm…')
    this.think()
  }

  /** ask the worker for his move; he answers after at least a moment */
  private think() {
    if (!this.worker || this.result) return
    const id = ++this.ask
    const wait = THINK_MS[0] + Math.random() * (THINK_MS[1] - THINK_MS[0])
    const start = performance.now()
    this.render()
    this.pending = { id, start, wait }
    this.worker.postMessage({ id, history: this.g.history() })
  }

  private answer(r: Reply) {
    const p = this.pending
    if (!p || r.id !== p.id || r.id !== this.ask) return
    if (r.error || !r.san) { console.error('[chess] Matthew could not move', r.error); return }
    const left = p.wait - (performance.now() - p.start)
    window.setTimeout(() => {
      if (r.id !== this.ask || !this.isOpen) return
      this.pending = null
      let m: Move
      try { m = this.g.move(r.san!) } catch { return }
      this.save()
      this.render()
      this.announce(`Matthew played ${this.describe(m)}.${this.g.inCheck() ? ' You are in check.' : ''}`)
      if (this.finish()) return
      if (m.captured === 'q') this.say(pick(['yoink. your queen!', "i'll take that queen, thanks."]))
      else if (this.g.inCheck()) this.say(pick(['check!', 'check :)']))
      else if (m.flags.includes('k') || m.flags.includes('q')) this.say(pick(['gotta keep the king safe.', 'castling, like a pro.']))
      else if (m.captured && m.captured !== 'p' && Math.random() < 0.5) this.say(pick(['ooh, thank you.', 'free piece?', 'mine now.']))
    }, Math.max(0, left))
  }

  /** the game's over: say so, count it, and return true */
  private finish(): boolean {
    const g = this.g
    if (!g.isGameOver()) return false
    let result: string, line: string
    if (g.isCheckmate()) {
      const youWon = g.turn() !== this.player
      result = youWon ? 'Checkmate. You won!' : 'Checkmate. Matthew won.'
      line = youWon ? 'gg, you got me! nice one.' : 'checkmate! gg, that was fun. again?'
      const res = recordChessResult(youWon ? 'won' : 'lost')
      if (res.ok && res.delta.starlights) {
        celebrateStarlights(
          res.delta.starlights,
          youWon ? currencyWords.celebrations.chessWin : currencyWords.celebrations.chessPlayed,
          this.root.querySelector('.chess-status'),
        )
      }
    } else {
      const why = g.isStalemate() ? 'stalemate' : g.isThreefoldRepetition() ? 'the same position three times'
        : g.isInsufficientMaterial() ? 'not enough pieces left to mate' : 'fifty moves without a capture or a pawn move'
      result = `A draw: ${why}.`
      line = g.isStalemate() ? 'stalemate?! a draw, then. gg.' : "a draw. i'll take it. gg!"
      const res = recordChessResult('drawn')
      if (res.ok && res.delta.starlights) {
        celebrateStarlights(res.delta.starlights, currencyWords.celebrations.chessDraw, this.root.querySelector('.chess-status'))
      }
    }
    this.end(result, line)
    return true
  }

  private end(result: string, line: string) {
    this.result = result
    this.ask++
    this.pending = null
    this.selected = null
    this.save()
    this.render()
    this.say(line)
    this.announce(result)
  }

  private resign() {
    if (this.result || !this.g.history().length) return
    const btn = this.root.querySelector<HTMLButtonElement>('.chess-resign')!
    if (performance.now() > this.resignArmed) {
      this.resignArmed = performance.now() + 3000
      btn.textContent = 'resign? sure'
      window.setTimeout(() => { if (performance.now() >= this.resignArmed) btn.textContent = 'resign' }, 3100)
      return
    }
    this.resignArmed = 0
    btn.textContent = 'resign'
    const res = recordChessResult('lost')
    this.end('You resigned. Matthew won.', 'gg! rematch?')
    if (res.ok && res.delta.starlights) {
      celebrateStarlights(res.delta.starlights, currencyWords.celebrations.chessPlayed, this.root.querySelector('.chess-status'))
    }
  }

  // ------------------------------------------------------------------ saving
  private save() {
    const s: Saved = { history: this.g.history(), player: this.player, result: this.result, record: this.record }
    try { localStorage.setItem(chessSessionKey(), JSON.stringify(s)) } catch { /* private mode: the game just isn't kept */ }
  }

  private restore() {
    let s: Partial<Saved> = {}
    try { s = JSON.parse(localStorage.getItem(chessSessionKey()) ?? '{}') } catch { /* start fresh */ }
    this.record = loadRecord()
    this.player = s.player === 'b' ? 'b' : 'w'
    this.result = s.result ?? null
    try { for (const san of s.history ?? []) this.g.move(san) } catch { this.g = new Chess(); this.result = null }
    const last = this.g.history({ verbose: true }).at(-1)
    this.cursor = last?.to ?? (this.player === 'w' ? 'e2' : 'e7')
  }

  // ------------------------------------------------------------------ drawing
  private order(): Square[] {
    const ranks = this.player === 'w' ? '87654321' : '12345678'
    const files = this.player === 'w' ? FILES : [...FILES].reverse().join('')
    return [...ranks].flatMap((r) => [...files].map((f) => `${f}${r}` as Square))
  }

  private cellFor(sq: Square) { return this.cells.get(sq)! }

  private render() {
    const g = this.g
    const last = g.history({ verbose: true }).at(-1)
    const targets = this.selected ? this.legalFrom(this.selected) : []
    const checked = g.inCheck() ? this.kingSquare(g.turn()) : null
    const squares = this.order()
    this.cells.clear()
    const buttons = [...this.board.children] as HTMLButtonElement[]
    squares.forEach((sq, i) => {
      const b = buttons[i]
      this.cells.set(sq, b)
      b.dataset.sq = sq
      const file = FILES.indexOf(sq[0]), rank = Number(sq[1])
      const p = g.get(sq)
      const t = targets.find((m) => m.to === sq)
      b.className = `chess-sq ${(file + rank) % 2 ? 'light' : 'dark'}${last && (last.from === sq || last.to === sq) ? ' last' : ''}` +
        `${this.selected === sq ? ' selected' : ''}${t ? (t.captured ? ' capture' : ' target') : ''}${checked === sq ? ' check' : ''}`
      b.tabIndex = sq === this.cursor ? 0 : -1
      const coords = (i % 8 === 0 ? `<span class="rank">${rank}</span>` : '') + (i >= 56 ? `<span class="file">${sq[0]}</span>` : '')
      b.innerHTML = coords + (p ? `<span class="pc" style="--x:${SPRITE.indexOf(p.type)};--y:${p.color === 'w' ? 0 : 1}"></span>` : '')
      b.setAttribute('aria-label', `${sq}${p ? `, ${p.color === 'w' ? 'white' : 'black'} ${NAMES[p.type]}` : ''}${this.selected === sq ? ', selected' : ''}${t ? ', move here' : ''}`)
    })
    this.board.setAttribute('aria-label', `Chess board. You play ${this.player === 'w' ? 'white' : 'black'}. Arrow keys move between squares; Enter picks a piece, then where it goes.`)

    // the moves, two to a line
    const h = g.history()
    const list = this.root.querySelector('.chess-moves')!
    let html = ''
    for (let i = 0; i < h.length; i += 2) html += `<li><span>${esc(h[i])}</span><span>${h[i + 1] ? esc(h[i + 1]) : ''}</span></li>`
    list.innerHTML = html || '<li class="chess-none">no moves yet</li>'
    list.scrollTop = list.scrollHeight

    const status = this.root.querySelector('.chess-status')!
    status.textContent = this.result ?? (g.turn() === this.player ? (g.inCheck() ? 'Check! Your move.' : 'Your move.') : 'Matthew is thinking…')
    this.root.classList.toggle('over', !!this.result)
    this.root.classList.toggle('thinking', !this.result && g.turn() !== this.player)
    this.root.querySelector<HTMLButtonElement>('.chess-resign')!.disabled = !!this.result || !h.length
    const r = this.record
    this.root.querySelector('.chess-record')!.textContent = r.won + r.lost + r.drawn
      ? `You've beaten Matthew ${r.won === 1 ? 'once' : `${r.won} times`}${r.lost ? `, lost ${r.lost}` : ''}${r.drawn ? `, drawn ${r.drawn}` : ''}.`
      : 'Your first game against Matthew.'
  }

  private kingSquare(color: Side): Square | null {
    for (const row of this.g.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square
    return null
  }

  private describe(m: Move) {
    if (m.flags.includes('k')) return 'castles kingside'
    if (m.flags.includes('q')) return 'castles queenside'
    return `${NAMES[m.piece]} ${m.from} to ${m.to}${m.captured ? `, taking the ${NAMES[m.captured]}` : ''}${m.promotion ? `, promoting to a ${NAMES[m.promotion]}` : ''}`
  }

  private say(text: string) {
    const b = this.root.querySelector('.chess-bubble')!
    b.textContent = text
    b.classList.remove('pop')
    void (b as HTMLElement).offsetWidth
    b.classList.add('pop')
  }

  private announce(text: string) { this.root.querySelector('.chess-sr')!.textContent = text }

  // ------------------------------------------------------------------ promotion
  private showPromo(from: Square, to: Square) {
    this.promo = { from, to }
    const box = this.root.querySelector<HTMLElement>('.chess-promo')!
    const row = box.querySelector('.chess-promo-row')!
    const y = this.player === 'w' ? 0 : 1
    row.innerHTML = (['q', 'r', 'b', 'n'] as PieceSymbol[]).map((k) =>
      `<button type="button" data-promo="${k}" aria-label="${NAMES[k]}"><span class="pc" style="--x:${SPRITE.indexOf(k)};--y:${y}"></span></button>`).join('')
    box.hidden = false
    row.querySelector<HTMLButtonElement>('button')!.focus()
  }

  private hidePromo(focus = false) {
    const box = this.root.querySelector<HTMLElement>('.chess-promo')!
    if (box.hidden) return
    box.hidden = true
    const back = this.promo?.from
    this.promo = null
    this.selected = null
    this.render()
    if (focus && back) this.cellFor(back).focus()
  }

  // ------------------------------------------------------------------ input
  private wire() {
    const root = this.root
    root.querySelector('.chess-close')!.addEventListener('click', () => this.requestClose())
    root.addEventListener('click', (e) => { if (e.target === root) this.requestClose() })
    root.querySelectorAll<HTMLButtonElement>('[data-new]').forEach((b) => b.addEventListener('click', () => this.newGame(b.dataset.new as Side | 'r')))
    root.querySelector('[data-act="resign"]')!.addEventListener('click', () => this.resign())
    root.querySelector('.chess-promo')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-promo]')
      if (!b || !this.promo) return
      const { from, to } = this.promo
      this.hidePromo()
      this.play({ from, to, promotion: b.dataset.promo })
    })

    // typed moves: SAN ("Nf3", "exd5", "O-O", "e8=Q") or from-to ("g1f3", "e7e8q")
    const form = root.querySelector<HTMLFormElement>('.chess-type')!, input = form.querySelector('input')!, err = form.querySelector('.chess-error')!
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      const text = input.value.trim()
      if (!text) return
      if (!this.myTurn()) { err.textContent = this.result ? 'The game is over: start a new one.' : "It's Matthew's move." ; return }
      const uci = text.toLowerCase().match(/^([a-h][1-8])-?([a-h][1-8])([qrbn])?$/)
      const m = uci ? this.legalFrom(uci[1] as Square).find((x) => x.to === uci[2] && (!x.promotion || x.promotion === (uci[3] ?? 'q')))
        : this.g.moves({ verbose: true }).find((x) => x.san.replace(/[+#]/g, '') === text.replace(/[+#!?]/g, '').replace(/^0-0(-0)?$/, (s) => s.replace(/0/g, 'O')))
      if (!m) { err.textContent = `"${text}" isn't a legal move here.`; return }
      err.textContent = ''
      input.value = ''
      this.play(m)
    })

    // the board: drag, or click a piece and then a square; the keyboard moves a cursor
    this.board.addEventListener('click', (e) => {
      // pointer clicks are handled on pointerup (they can be the end of a drag); this is Enter / Space / a screen reader
      if ((e as MouseEvent).detail !== 0) return
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.chess-sq')
      if (b) { this.cursor = b.dataset.sq as Square; this.press(this.cursor); this.cellFor(this.cursor).focus() }
    })
    this.board.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.chess-sq')
      if (!b) return
      e.preventDefault()
      this.board.setPointerCapture(e.pointerId)
      this.drag = { from: b.dataset.sq as Square, x: e.clientX, y: e.clientY, id: e.pointerId, ghost: null }
    })
    this.board.addEventListener('pointermove', (e) => {
      const d = this.drag
      if (!d || d.id !== e.pointerId) return
      if (!d.ghost) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return
        const p = this.g.get(d.from)
        if (!this.myTurn() || !p || p.color !== this.player) return
        this.selected = d.from
        this.render()
        const cell = this.cellFor(d.from), piece = cell.querySelector<HTMLElement>('.pc')!
        const size = cell.getBoundingClientRect().width
        d.ghost = piece.cloneNode(true) as HTMLElement
        d.ghost.classList.add('chess-ghost')
        d.ghost.style.width = d.ghost.style.height = `${size}px`
        root.append(d.ghost)
        piece.classList.add('lifted')
      }
      d.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -62%) scale(1.25)`
    })
    const up = (e: PointerEvent, cancelled: boolean) => {
      const d = this.drag
      if (!d || d.id !== e.pointerId) return
      this.drag = null
      const under = cancelled ? null : (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLButtonElement>('.chess-sq')
      const to = under && this.board.contains(under) ? (under.dataset.sq as Square) : null
      if (d.ghost) {
        d.ghost.remove()
        if (to && to !== d.from && this.legalFrom(d.from).some((m) => m.to === to)) { this.cursor = to; this.tryMove(d.from, to) } else { this.selected = null; this.render() }
      } else if (to) {
        this.cursor = to
        this.press(to)
      }
      if (this.isOpen && !this.promo) this.cellFor(this.cursor).focus({ preventScroll: true })
    }
    this.board.addEventListener('pointerup', (e) => up(e, false))
    this.board.addEventListener('pointercancel', (e) => up(e, true))
    this.board.addEventListener('keydown', (e) => {
      const keys: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
      const k = keys[e.key]
      if (k) {
        e.preventDefault()
        const order = this.order(), i = order.indexOf(this.cursor)
        const col = Math.min(7, Math.max(0, (i % 8) + k[0])), row = Math.min(7, Math.max(0, Math.floor(i / 8) + k[1]))
        this.cursor = order[row * 8 + col]
        this.render()
        this.cellFor(this.cursor).focus()
      } else if (e.key === 'Escape' && this.selected) {
        e.stopPropagation()
        this.selected = null
        this.render()
      }
    })

    // the dialog: Escape closes (the promotion picker first), Tab stays inside
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        if (this.promo) this.hidePromo(true)
        else this.requestClose()
        return
      }
      if (e.key !== 'Tab') return
      const all = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input, [tabindex="0"]')].filter((x) => x.offsetParent !== null && x.tabIndex >= 0)
      if (!all.length) return
      const first = all[0], last = all[all.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    })
  }

  private cancelDrag() {
    this.drag?.ghost?.remove()
    this.drag = null
  }
}
