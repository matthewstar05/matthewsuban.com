/**
 * Hex Matrix (task 78): a honeycomb of up to seven hex tiles, each with spokes running from its middle out through
 * some of its six edges. Turn the tiles until every spoke meets a spoke on the tile beside it and none points at
 * nothing. Left-click (or tap) turns a tile clockwise, right-click turns it back; the keyboard moves between tiles with
 * the arrows and turns with Enter/E (Shift+Enter/Q back).
 *
 * A puzzle is dealt from a solved board (a random tree of joins through the middle tile, with more joins and more
 * tiles as the level climbs) and every tile is then turned away from where it was, so it never starts solved. It's
 * solved whenever every spoke meets another, which may be another arrangement than the one dealt.
 */
import type { GameIO, GameRun, Minigame } from './types'

const S3 = Math.sqrt(3)
/** the six edge directions of a flat-topped hex, clockwise from straight up */
const DIRS = ['up', 'upper right', 'lower right', 'down', 'lower left', 'upper left']
const PLACES = ['middle', 'top', 'upper right', 'lower right', 'bottom', 'lower left', 'upper left']
const angle = (d: number) => ((-90 + 60 * d) * Math.PI) / 180
/** a tile's spokes, as six bits (bit d: a spoke through edge d), turned k steps clockwise */
export const turn = (mask: number, k: number) => {
  const r = ((k % 6) + 6) % 6
  return ((mask << r) | (mask >> (6 - r))) & 63
}
/** the cluster: tile 0 is the middle one, tile 1 + d sits in direction d from it (centres in hex radii) */
const POS: [number, number][] = [[0, 0], ...DIRS.map((_, d) => [Math.cos(angle(d)) * S3, Math.sin(angle(d)) * S3] as [number, number])]
/** NB[p][d]: the tile beside tile p through its edge d, or -1 */
const NB: number[][] = POS.map(() => Array<number>(6).fill(-1))
for (let d = 0; d < 6; d++) {
  NB[0][d] = 1 + d
  NB[1 + d][(d + 3) % 6] = 0
  NB[1 + d][(d + 2) % 6] = 1 + ((d + 1) % 6)
  NB[1 + d][(d + 4) % 6] = 1 + ((d + 5) % 6)
}

/** Whether every spoke on the board meets a spoke on the tile beside it. */
export function isSolved(masks: readonly number[], active: readonly boolean[]) {
  for (let p = 0; p < 7; p++) {
    if (!active[p]) continue
    for (let d = 0; d < 6; d++) {
      if (!(masks[p] & (1 << d))) continue
      const q = NB[p][d]
      if (q < 0 || !active[q] || !(masks[q] & (1 << ((d + 3) % 6)))) return false
    }
  }
  return true
}

const shuffle = <T>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

/**
 * A solved board for `level`: 4 tiles at first, the whole honeycomb by the fourth puzzle; a tree of joins through
 * them, plus extra joins (junction tiles with three, four or more spokes) more often as the level climbs.
 */
export function solvedBoard(level: number) {
  const outer = shuffle([1, 2, 3, 4, 5, 6]).slice(0, Math.min(6, 3 + level))
  const active = POS.map((_, p) => p === 0 || outer.includes(p))
  const edges: [number, number, number][] = []
  for (let p = 0; p < 7; p++) for (let d = 0; d < 6; d++) {
    const q = NB[p][d]
    if (active[p] && q > p && active[q]) edges.push([p, q, d])
  }
  const group = POS.map((_, p) => p)
  const find = (p: number): number => (group[p] === p ? p : (group[p] = find(group[p])))
  const masks = Array<number>(7).fill(0)
  const join = ([p, q, d]: [number, number, number]) => { masks[p] |= 1 << d; masks[q] |= 1 << ((d + 3) % 6) }
  const extra = Math.min(0.62, 0.1 + level * 0.06)
  for (const e of shuffle(edges)) {
    const [a, b] = [find(e[0]), find(e[1])]
    if (a !== b) { group[a] = b; join(e) } else if (Math.random() < extra) join(e)
  }
  return { masks, active }
}

/** Deal a puzzle: a solved board with every tile turned off its place (and the whole thing not solved by chance). */
export function deal(level: number) {
  for (;;) {
    const { masks, active } = solvedBoard(level)
    const dealt = masks.map((m, p) => {
      if (!active[p] || m === 0 || m === 63) return m
      const ways = [1, 2, 3, 4, 5].filter((k) => turn(m, k) !== m)
      return turn(m, ways[Math.floor(Math.random() * ways.length)])
    })
    if (!isSolved(dealt, active)) return { masks: dealt, active, solution: masks }
  }
}

// ------------------------------------------------------------------ drawing
// The board is a square L hex radii across; a tile's box is 2 radii wide and √3 tall (a flat-topped hex).
const L = 5.5
const pct = (u: number) => `${((u / L) * 100).toFixed(3)}%`
const HEX = (r: number) => [0, 1, 2, 3, 4, 5].map((k) => `${(Math.cos((k * Math.PI) / 3) * r).toFixed(1)},${(Math.sin((k * Math.PI) / 3) * r).toFixed(1)}`).join(' ')
const VIEW = '-100 -86.6 200 173.2'
const spokeLine = (d: number, cls: string) => {
  const a = angle(d)
  return `<line class="${cls}" data-d="${d}" x1="0" y1="0" x2="${(Math.cos(a) * 86.6).toFixed(1)}" y2="${(Math.sin(a) * 86.6).toFixed(1)}"/>`
}

function icon() {
  const tile = (x: number, y: number, mask: number) => `<g transform="translate(${x} ${y})"><polygon points="${HEX(9)}" class="ai-hex"/>${
    [0, 1, 2, 3, 4, 5].filter((d) => mask & (1 << d)).map((d) => `<line x1="0" y1="0" x2="${(Math.cos(angle(d)) * 7.8).toFixed(1)}" y2="${(Math.sin(angle(d)) * 7.8).toFixed(1)}" class="ai-line"/>`).join('')}</g>`
  // a solved board: a Y through the middle tile, its arms branching
  const masks = [0b010101, 0b001100, 0b100000, 0b100000, 0, 0b000011, 0b001000]
  return `<svg viewBox="-30 -30 60 60">${POS.map(([x, y], p) => tile(x * 9.6, y * 9.6, masks[p])).join('')}</svg>`
}

function create(board: HTMLElement, io: GameIO): GameRun {
  board.classList.add('hx')
  board.setAttribute('role', 'group')
  board.innerHTML = POS.map(([x, y], p) => `
    <button type="button" class="hx-tile" data-p="${p}" style="left:${pct(L / 2 + x - 1)};top:${pct(L / 2 + y - S3 / 2)};width:${pct(2)};height:${pct(S3)}">
      <svg class="hx-bg" viewBox="${VIEW}" aria-hidden="true"><polygon class="hx-face" points="${HEX(93)}"/><polygon class="hx-ring" points="${HEX(86)}"/></svg>
      <svg class="hx-spokes" viewBox="${VIEW}" aria-hidden="true"></svg>
    </button>`).join('')
  const tiles = [...board.querySelectorAll<HTMLButtonElement>('.hx-tile')]
  const listeners = new AbortController()
  let masks: number[] = [], active: boolean[] = [], turns: number[] = [], level = 0
  let frozen = true, locked = false

  const maskOf = (p: number) => turn(masks[p], turns[p])
  const joined = (p: number, d: number) => {
    const q = NB[p][d]
    return q >= 0 && active[q] && !!(maskOf(q) & (1 << ((d + 3) % 6)))
  }

  function label(p: number) {
    const m = maskOf(p), dirs = [0, 1, 2, 3, 4, 5].filter((d) => m & (1 << d))
    const met = dirs.filter((d) => joined(p, d)).length
    const names = dirs.map((d) => DIRS[d])
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? 'nowhere'
    return `${PLACES[p]} tile: ${dirs.length === 1 ? 'a spoke' : `${dirs.length} spokes`} pointing ${list}; ${met === dirs.length ? 'all joined' : `${met} of ${dirs.length} joined`}`
  }

  /** light the spokes that meet, and say what each tile holds */
  function paint() {
    for (let p = 0; p < 7; p++) {
      const t = tiles[p]
      if (!active[p]) continue
      const m = maskOf(p)
      let all = true
      for (const line of t.querySelectorAll<SVGLineElement>('.hx-core, .hx-glow')) {
        const d = (Number(line.dataset.d) + turns[p]) % 6
        const on = joined(p, ((d % 6) + 6) % 6)
        line.classList.toggle('on', on)
        if (!on && line.classList.contains('hx-core')) all = false
      }
      t.classList.toggle('done', all && m !== 0)
      t.setAttribute('aria-label', label(p))
    }
  }

  function rotate(p: number, by: 1 | -1) {
    if (frozen || locked || !active[p]) return
    turns[p] += by
    const spokes = tiles[p].querySelector<SVGElement>('.hx-spokes')!
    spokes.style.transform = `rotate(${turns[p] * 60}deg)`
    io.sfx(by > 0 ? 'turn' : 'turnBack')
    paint()
    if (isSolved(masks.map((_, q) => maskOf(q)), active)) {
      locked = true
      board.classList.add('solved')
      io.solved()
    }
  }

  function draw() {
    const focused = tiles.findIndex((t) => t === document.activeElement)
    for (let p = 0; p < 7; p++) {
      const t = tiles[p]
      const spokes = t.querySelector<SVGElement>('.hx-spokes')!
      t.classList.toggle('empty', !active[p])
      t.classList.remove('done')
      t.disabled = frozen || !active[p]
      t.tabIndex = active[p] ? 0 : -1
      spokes.style.transition = 'none'
      spokes.style.transform = 'rotate(0deg)'
      const lines = [0, 1, 2, 3, 4, 5].filter((d) => masks[p] & (1 << d))
      spokes.innerHTML = active[p] ? `${lines.map((d) => spokeLine(d, 'hx-glow')).join('')}${lines.map((d) => spokeLine(d, 'hx-core')).join('')}<circle class="hx-hub" r="17"/>` : ''
      if (!active[p]) t.removeAttribute('aria-label')
    }
    // the next frame turns smoothly again
    requestAnimationFrame(() => { for (const t of tiles) t.querySelector<SVGElement>('.hx-spokes')!.style.transition = '' })
    paint()
    if (focused >= 0) (active[focused] ? tiles[focused] : tiles[0]).focus({ preventScroll: true })
  }

  board.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('.hx-tile')
    if (t) rotate(Number(t.dataset.p), 1)
  }, { signal: listeners.signal })
  board.addEventListener('contextmenu', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('.hx-tile')
    if (!t) return
    e.preventDefault()
    // a long press on a touch screen isn't a right-click: taps only turn clockwise there
    if ((e as PointerEvent).pointerType === 'touch') return
    rotate(Number(t.dataset.p), -1)
  }, { signal: listeners.signal })
  board.addEventListener('keydown', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('.hx-tile')
    if (!t) return
    const p = Number(t.dataset.p)
    const key = e.key.toLowerCase()
    if ((e.key === 'Enter' && e.shiftKey) || key === 'q') { e.preventDefault(); rotate(p, -1); return }
    if (key === 'e') { e.preventDefault(); rotate(p, 1); return }
    const step = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.key]
    if (!step) return
    e.preventDefault()
    // the nearest tile that way, the straighter the better (so down from the top tile is the middle one)
    let best = -1, bestD = Infinity
    for (let q = 0; q < 7; q++) {
      if (q === p || !active[q]) continue
      const dx = POS[q][0] - POS[p][0], dy = POS[q][1] - POS[p][1], len = Math.hypot(dx, dy)
      const straight = (dx * step[0] + dy * step[1]) / len
      if (straight < 0.45) continue
      const cost = len * (2 - straight)
      if (cost < bestD - 1e-6) { bestD = cost; best = q }
    }
    if (best >= 0) tiles[best].focus()
  }, { signal: listeners.signal })

  return {
    deal(n) {
      level = n
      const next = deal(level)
      masks = next.masks
      active = next.active
      turns = masks.map(() => 0)
      frozen = false
      locked = false
      board.classList.remove('solved')
      board.dataset.level = String(level)
      draw()
    },
    freeze() {
      frozen = true
      for (const t of tiles) t.disabled = true
    },
    focus() { (tiles.find((t, p) => active[p] && !t.disabled) ?? tiles[0]).focus({ preventScroll: true }) },
    destroy() {
      listeners.abort()
      board.replaceChildren()
      board.classList.remove('hx', 'solved')
      board.removeAttribute('role')
      delete board.dataset.level
    },
  }
}

export const HEX_MATRIX: Minigame = {
  id: 'hex',
  title: 'Hex Matrix',
  tagline: 'Turn the tiles until every line joins up.',
  rules: 'Each tile has spokes running out through its edges. Turn the tiles until every spoke meets a spoke on the tile beside it, with none pointing at nothing.',
  controls: ['click: turn clockwise', 'right-click: turn back', 'arrows: move · Enter or E: turn · Shift+Enter or Q: turn back'],
  touch: ['tap a tile: turn it clockwise', 'six taps bring it back round'],
  icon: icon(),
  create,
}
