/**
 * Calibrate "Matthew", the chess bot (task 41): play him against Stockfish at a fixed strength and estimate his
 * rating from the score.
 *
 *   npm i --no-save stockfish     (GPL-3, used only here, never shipped)
 *   node scripts/chess-calibrate.mjs --games 200 --elo 1320 --parallel 8 [--persona '{"careful":0.3}'] [--movetime 100]
 *
 * Or against another persona of the bot (a "bridge" of known strength, measured against Stockfish first), which
 * scores nearer 50% and so pins the rating down with fewer games:
 *   node scripts/chess-calibrate.mjs --games 300 --vs '{"careful":1,"normal":0,"noise":0}' --elo <the bridge's rating>
 *
 * Stockfish plays with UCI_LimitStrength at UCI_Elo (1320 is its floor) and a fixed time per move; Matthew plays as
 * on the site. Colours alternate. A game ends by the rules (mate, stalemate, repetition, 50 moves, material), or as a
 * draw after 300 plies. Matthew's rating is the anchor plus the Elo difference his score implies, with a 95% range.
 */
import { fork } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const value = (name, d) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : d }

if (process.env.CALIBRATE_CHILD) child()
else main()

async function main() {
  const games = Number(value('games', 100)), parallel = Number(value('parallel', 4))
  const vs = value('vs')
  const opts = { elo: Number(value('elo', 1320)), movetime: Number(value('movetime', 100)), persona: JSON.parse(value('persona', '{}')), vs: vs ? JSON.parse(vs) : null }
  const t0 = Date.now()
  const results = []
  await Promise.all(Array.from({ length: parallel }, (_, k) => new Promise((done) => {
    const mine = Array.from({ length: games }, (_, i) => i).filter((i) => i % parallel === k)
    const p = fork(fileURLToPath(import.meta.url), argv, { env: { ...process.env, CALIBRATE_CHILD: '1' } })
    p.send({ games: mine, ...opts })
    p.on('message', (r) => { results.push(r); if (results.length % 10 === 0) report(results, opts, t0, false) })
    p.on('exit', done)
  })))
  report(results, opts, t0, true)
}

function report(results, opts, t0, final) {
  const n = results.length
  const w = results.filter((r) => r.score === 1).length, d = results.filter((r) => r.score === 0.5).length, l = n - w - d
  const s = (w + d / 2) / n
  // the score's standard error from the per-game results, and the Elo difference it implies (clamped off 0 and 1)
  const sd = Math.sqrt(results.reduce((a, r) => a + (r.score - s) ** 2, 0) / Math.max(1, n - 1) / n)
  const elo = (x) => -400 * Math.log10(1 / Math.min(0.999, Math.max(0.001, x)) - 1)
  const line = `${n} games: +${w} =${d} -${l}, score ${(100 * s).toFixed(1)}% -> ${Math.round(opts.elo + elo(s))} ` +
    `(95%: ${Math.round(opts.elo + elo(s - 1.96 * sd))}..${Math.round(opts.elo + elo(s + 1.96 * sd))}) vs ` +
    `${opts.vs ? `the bot as ${JSON.stringify(opts.vs)} at ${opts.elo}` : `Stockfish ${opts.elo}, ${opts.movetime} ms/move`}, ${((Date.now() - t0) / 1000).toFixed(0)} s`
  console.log(final ? `\n${line}` : line)
  if (final) {
    const ends = {}
    for (const r of results) ends[r.end] = (ends[r.end] ?? 0) + 1
    const plies = results.map((r) => r.plies).sort((a, b) => a - b)
    console.log(`endings: ${Object.entries(ends).map(([k, v]) => `${k} ${v}`).join(', ')}; median length ${plies[plies.length >> 1]} plies`)
    const moods = results.reduce((a, r) => { for (const [k, v] of Object.entries(r.moods)) a[k] = (a[k] ?? 0) + v; return a }, {})
    console.log(`his moods: ${Object.entries(moods).map(([k, v]) => `${k} ${v}`).join(', ')}`)
  }
}

async function child() {
  const { Chess } = await import('chess.js')
  const { chooseMove, MATTHEW } = await import('../src/chess/engine.ts')
  const require = createRequire(process.env.STOCKFISH_DIR ? `${process.env.STOCKFISH_DIR}/` : import.meta.url)
  process.on('message', async ({ games, elo, movetime, persona, vs }) => {
    // the engine's output, read in order: `until` returns the next line matching, whether it came already or later
    const lines = []
    let read = 0, wait = null
    const sf = vs ? null : require('stockfish')('lite-single', (line) => { lines.push(line); if (wait) wait() })
    const until = (re) => new Promise((done) => {
      wait = () => {
        while (read < lines.length) { const l = lines[read++]; if (re.test(l)) { wait = null; return done(l) } }
      }
      wait()
    })
    const cmd = (c) => sf?.processCommand(c)
    if (sf) { cmd('uci'); cmd('setoption name UCI_LimitStrength value true'); cmd(`setoption name UCI_Elo value ${elo}`); cmd('isready'); await until(/readyok/) }
    const other = vs ? { ...MATTHEW, ...vs } : null
    const me = { ...MATTHEW, ...persona }
    for (const i of games) {
      const g = new Chess(), history = [], moods = {}
      const matthewWhite = i % 2 === 0
      if (sf) { cmd('ucinewgame'); cmd('isready'); await until(/readyok/) }
      while (!g.isGameOver() && history.length < 300) {
        if ((g.turn() === 'w') === matthewWhite) {
          const c = chooseMove(history, me)
          moods[c.mood] = (moods[c.mood] ?? 0) + 1
          g.move(c.san); history.push(c.san)
        } else if (other) {
          const c = chooseMove(history, other)
          g.move(c.san); history.push(c.san)
        } else {
          const uci = g.history({ verbose: true }).map((m) => m.lan).join(' ')
          cmd(`position startpos${uci ? ` moves ${uci}` : ''}`); cmd(`go movetime ${movetime}`)
          const best = (await until(/^bestmove/)).split(' ')[1]
          const m = g.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] })
          history.push(m.san)
        }
      }
      const end = g.isCheckmate() ? 'mate' : g.isStalemate() ? 'stalemate' : g.isThreefoldRepetition() ? 'repetition'
        : g.isInsufficientMaterial() ? 'material' : g.isDraw() ? '50 moves' : 'too long'
      const score = g.isCheckmate() ? ((g.turn() === 'w') === matthewWhite ? 0 : 1) : 0.5
      process.send({ score, end, plies: history.length, moods, pgn: history.join(' ') })
    }
    sf?.terminate()
    process.exit(0)
  })
}
