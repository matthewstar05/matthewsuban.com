/**
 * "Matthew", the chess bot at the island's chess table (task 41): a casual player of about 750-800 Elo.
 *
 * Rules and move generation come from chess.js. The strength comes from how much attention he pays on each turn,
 * the way a beginner's does:
 *   careful   he looks at your best reply to every move, captures included (a 2-ply search plus captures)
 *   normal    he sees what can be taken after his move, but not quiet threats like forks (1 ply plus captures)
 *   careless  he only looks at the position right after his move, so he can leave a piece hanging (1 ply)
 * Each move's score also gets some noise and a taste for natural-looking moves (developing, castling, checks,
 * captures). How often each mood comes up was tuned by playing Stockfish (scripts/chess-calibrate.mjs, see
 * roadmap/41-chess-bot.md for the method and the numbers).
 *
 * Self-contained on purpose (chess.js is its only import), so the Web Worker and the calibration script under Node
 * can both load it.
 */
import { Chess, type Move, type PieceSymbol } from 'chess.js'

export type Mood = 'careful' | 'normal' | 'careless'

export interface Persona {
  /** chance of each mood per turn (they needn't add up to 1: what's left over is 'careless') */
  careful: number
  normal: number
  /** spread of the noise on each move's score, in centipawns */
  noise: number
  /** chance of seeing a mate in one */
  seesMate: number
}

/** About 750-800 (see the calibration in roadmap/41-chess-bot.md). */
export const MATTHEW: Persona = { careful: 0.36, normal: 0.44, noise: 45, seesMate: 0.85 }

export interface Choice {
  /** the move, in SAN and as from-to(-promotion) */
  san: string
  uci: string
  mood: Mood
  /** his opinion of the position after the move, in centipawns from his side (mate is about +-100000) */
  eval: number
}

const VALUE: Record<PieceSymbol, number> = { p: 100, n: 310, b: 330, r: 500, q: 900, k: 0 }
const MATE = 100000
/** a move this far below the best one found is out of the running, noise and taste included */
const HOPELESS = 400

// piece-square tables (Tomasz Michniewski's "Simplified Evaluation Function"), from white's side, a8..h1
// prettier-ignore
const PST: Record<PieceSymbol | 'kEnd', number[]> = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20,
    20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40,
    -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5,
    5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10,
    -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0,
    0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  kEnd: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30,
    -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0,
    0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
}

/** The position from white's side, in centipawns: material, where the pieces stand, and in a won ending, a push
 *  of the losing king to the edge (so he can finish a game instead of wandering). */
export function evaluate(g: Chess): number {
  const board = g.board()
  let mat = 0, pos = 0, nonPawn = 0, queens = 0
  let wk = 0, bk = 0
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c]
      if (!p) continue
      const s = p.color === 'w' ? 1 : -1
      const i = p.color === 'w' ? r * 8 + c : (7 - r) * 8 + c
      mat += s * VALUE[p.type]
      if (p.type === 'k') { if (s > 0) wk = r * 8 + c; else bk = r * 8 + c; continue }
      pos += s * PST[p.type][i]
      if (p.type !== 'p') nonPawn += VALUE[p.type]
      if (p.type === 'q') queens++
    }
  }
  const ending = queens === 0 || nonPawn <= 1800
  const kt = ending ? PST.kEnd : PST.k
  pos += kt[wk] - kt[(7 - (bk >> 3)) * 8 + (bk & 7)]
  if (ending && Math.abs(mat) >= 300) {
    const loser = mat > 0 ? bk : wk, winner = mat > 0 ? wk : bk
    const lr = loser >> 3, lc = loser & 7
    const edge = Math.max(3 - lr, lr - 4) + Math.max(3 - lc, lc - 4)
    const near = Math.abs(lr - (winner >> 3)) + Math.abs(lc - (winner & 7))
    pos += Math.sign(mat) * (12 * edge + 4 * (14 - near))
  }
  return mat + pos
}

const side = (g: Chess) => (g.turn() === 'w' ? 1 : -1)
const order = (a: Move, b: Move) => gain(b) - gain(a)
const gain = (m: Move) => (m.captured ? 10 * VALUE[m.captured] - VALUE[m.piece] : 0) + (m.promotion ? VALUE[m.promotion] : 0)

/** captures only, until things are quiet (or `left` runs out), from the side to move */
function quiesce(g: Chess, alpha: number, beta: number, left: number): number {
  const stand = side(g) * evaluate(g)
  if (left <= 0 || stand >= beta) return stand
  if (stand > alpha) alpha = stand
  const caps = g.moves({ verbose: true }).filter((m) => m.captured || m.promotion).sort(order)
  for (const m of caps) {
    g.move(m)
    const s = -quiesce(g, -beta, -alpha, left - 1)
    g.undo()
    if (s >= beta) return s
    if (s > alpha) alpha = s
  }
  return alpha
}

function negamax(g: Chess, depth: number, alpha: number, beta: number, ply: number, q: number): number {
  const moves = g.moves({ verbose: true })
  if (!moves.length) return g.inCheck() ? -MATE + ply : 0
  if (g.isDraw()) return 0
  if (depth <= 0) return q > 0 ? quiesce(g, alpha, beta, q) : side(g) * evaluate(g)
  moves.sort(order)
  let best = -Infinity
  for (const m of moves) {
    g.move(m)
    const s = -negamax(g, depth - 1, -beta, -alpha, ply + 1, q)
    g.undo()
    if (s > best) best = s
    if (s > alpha) alpha = s
    if (alpha >= beta) break
  }
  return best
}

/** a taste for the moves a casual player likes the look of: development, castling, checks, captures */
function natural(m: Move, ply: number): number {
  let s = 0
  if (m.flags.includes('k') || m.flags.includes('q')) s += 30
  if (m.san.includes('+')) s += 12
  if (m.captured) s += 10
  if (ply < 20) {
    const home = m.color === 'w' ? '1' : '8'
    if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === home) s += 15
    if (m.piece === 'q' && ply < 10) s -= 20
    if (m.piece === 'k' && !m.flags.includes('k') && !m.flags.includes('q')) s -= 25
  }
  return s
}

// a few first moves he likes, so games don't all start alike (white: an Italian or a Queen's pawn; black: solid)
const BOOK: Record<string, string[]> = {
  '': ['e4', 'e4', 'e4', 'd4', 'Nf3', 'c4'],
  'e4': ['e5', 'e5', 'c5', 'e6', 'd5'],
  'd4': ['d5', 'd5', 'Nf6'],
  'c4': ['e5', 'Nf6'],
  'Nf3': ['d5', 'Nf6'],
  'e4 e5': ['Nf3', 'Nf3', 'Bc4'],
  'e4 e5 Nf3': ['Nc6', 'Nc6', 'd6'],
  'e4 e5 Nf3 Nc6': ['Bc4', 'Bc4', 'Bb5', 'd4'],
  'd4 d5': ['c4', 'Nf3', 'Bf4'],
  'e4 c5': ['Nf3', 'Nc3'],
  'e4 e6': ['d4'],
  'e4 d5': ['exd5'],
}

/** Gaussian noise (Box-Muller) */
function gauss(rand: () => number) {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())
}

/**
 * Matthew's move after `history` (the game so far in SAN, from the standard start; replaying it lets chess.js see
 * repetitions, and the book follows it). `rand` is a random source in [0, 1), seedable for calibration.
 */
export function chooseMove(history: string[], persona: Persona = MATTHEW, rand: () => number = Math.random): Choice {
  const g = new Chess()
  for (const san of history) g.move(san)
  return pick(g, history, persona, rand)
}

function pick(g: Chess, history: string[], p: Persona, rand: () => number): Choice {
  const moves = g.moves({ verbose: true })
  if (!moves.length) throw new Error('no legal moves')
  const me = side(g)
  const ply = history.length
  const book = BOOK[history.join(' ')]
  if (book && ply < 6) {
    const san = book[Math.floor(rand() * book.length)]
    const m = moves.find((x) => x.san === san)
    if (m) return { san: m.san, uci: m.from + m.to + (m.promotion ?? ''), mood: 'careful', eval: 0 }
  }
  const r = rand()
  const mood: Mood = r < p.careful ? 'careful' : r < p.careful + p.normal ? 'normal' : 'careless'
  let best: { m: Move; score: number; raw: number } | null = null
  let top = -Infinity   // the best raw score so far: a move far below it can't win even with luck, so stop early
  for (const m of moves.sort(order)) {
    g.move(m)
    let raw: number
    if (g.isCheckmate()) raw = rand() < p.seesMate ? MATE : me * evaluate(g)
    else if (g.isDraw()) raw = 0
    else if (mood === 'careful') raw = -negamax(g, 1, -Infinity, -(top - HOPELESS), 1, 2)
    else if (mood === 'normal') raw = -quiesce(g, -Infinity, -(top - HOPELESS), 1)
    else raw = me * evaluate(g)
    g.undo()
    top = Math.max(top, raw)
    const score = raw + natural(m, ply) + gauss(rand) * p.noise
    if (!best || score > best.score) best = { m, score, raw }
  }
  const m = best!.m
  return { san: m.san, uci: m.from + m.to + (m.promotion ?? ''), mood, eval: Math.round(best!.raw) }
}
