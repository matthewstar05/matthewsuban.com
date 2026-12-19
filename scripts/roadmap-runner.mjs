#!/usr/bin/env node
/**
 * The overnight runner (AGENTS.md → "The overnight runner").
 *
 * Works through ROADMAP.md's board one task at a time with headless agents:
 * Antigravity (`agy`, gemini-helium-xhigh) and Codex (`codex exec`, gpt-6.2-sol at xhigh). When one runs out of usage it
 * switches to the other, which carries on with the same task from the working tree. When both are out, it sleeps until
 * the earliest reset. A task is finished when its board row leaves ⬜/🔄 (👀 ready for review, or ⛔ blocked).
 *
 *   caffeinate -dimsu node scripts/roadmap-runner.mjs      start (in its own terminal tab)
 *   node scripts/roadmap-runner.mjs --status               where it is
 *   node scripts/roadmap-runner.mjs --stop [--now]         stop after the current agent (or at once)
 *   node scripts/roadmap-runner.mjs --dry-run              what it would run next, and how
 *   node scripts/roadmap-runner.mjs --self-test            check the parsers without running an agent
 *
 * Options: --task N · --providers agy,codex · --max-tasks N · --until HH:MM
 * State and logs: ~/.local/state/ms-web-roadmap/ (runner.log, state.json, runs/*.log)
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const HOME = os.homedir()
const STATE_DIR = process.env.ROADMAP_RUNNER_HOME || path.join(HOME, '.local/state/ms-web-roadmap')
const RUNS_DIR = path.join(STATE_DIR, 'runs')
const LOG_FILE = path.join(STATE_DIR, 'runner.log')
const STATE_FILE = path.join(STATE_DIR, 'state.json')
const PID_FILE = path.join(STATE_DIR, 'runner.pid')
const STOP_FILE = path.join(STATE_DIR, 'STOP')

const BRANCH = 'island'
const MAX_FAILS = 3                       // non-limit failures before a task is skipped
const ATTEMPT_TIMEOUT_MS = 6 * 3600_000   // one agent run on one task
const SILENCE_TIMEOUT_MS = 75 * 60_000    // no output at all for this long = stuck (a bake is ~13 min)
const DEFAULT_COOLDOWN_MS = 30 * 60_000   // when a limit's reset time can't be read
const RESET_GRACE_MS = 2 * 60_000
const FINISHED = new Set(['👀', '✅', '⛔', '💤'])
const RUNNABLE = new Set(['⬜', '🔄'])

const PATH = [path.join(HOME, '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', process.env.PATH ?? ''].join(':')
const ENV = { ...process.env, PATH, ROADMAP_RUNNER: '1' }

// ------------------------------------------------------------------ providers

const PROVIDERS = {
  agy: {
    label: 'Antigravity',
    model: 'gemini-helium-xhigh',
    command({ prompt, model, resume }) {
      const args = ['-p', prompt, '--model', model, '--dangerously-skip-permissions', '--output-format', 'stream-json']
      if (resume) args.push('--conversation', resume)
      return { cmd: which('agy'), args }
    },
  },
  codex: {
    label: 'Codex',
    model: 'gpt-6.2-sol',
    effort: 'xhigh',
    command({ prompt, model, resume }) {
      // the real binary (the shell alias adds --no-daemon); stdin is closed so `exec` starts at once
      const common = ['-m', model, '-c', `model_reasoning_effort="${this.effort}"`, '--dangerously-bypass-approvals-and-sandbox', '--json']
      const args = resume
        ? ['--no-daemon', 'exec', 'resume', resume, ...common, prompt]
        : ['--no-daemon', 'exec', '-C', ROOT, ...common, prompt]
      return { cmd: which('codex'), args }
    },
  },
}

function which(bin) {
  const found = spawnSync('/bin/sh', ['-c', `command -v ${bin}`], { env: ENV, encoding: 'utf8' }).stdout.trim()
  if (!found || found.startsWith('alias')) return path.join(HOME, '.local/bin', bin)
  return found
}

// ------------------------------------------------------------------ parsing (exported to --self-test)

/** The board's task rows, in order: `| 85 | [title](roadmap/85-….md) | … | ⬜ |`. Outside-the-repo rows are skipped. */
export function parseBoard(text) {
  const rows = []
  for (const line of text.split('\n')) {
    const m = line.match(/^\|\s*(\d+[a-z]?)\s*\|\s*\[([^\]]+)\]\((roadmap\/[^)]+\.md)\).*\|\s*(⬜|🔄|👀|✅|⛔|💤)\uFE0F?\s*\|\s*$/u)
    if (m) rows.push({ id: m[1], title: m[2], file: m[3], status: m[4] })
  }
  return rows
}

const LIMIT_RE = /usage limit|rate[ -]?limit|quota|resource[_ ]exhausted|too many requests|\b429\b|limit (?:reached|exceeded|hit)|try again (?:at|in)|out of (?:credits|usage)|exceeded your|weekly limit|five[- ]hour limit|hit your limit/i

export function looksLikeLimit(text) {
  return LIMIT_RE.test(text ?? '')
}

/** When a limit resets, from a provider's message. Returns a Date or null. */
export function parseResetTime(text, now = new Date()) {
  if (!text) return null
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2}))/)
  if (iso) {
    const d = new Date(iso[1])
    if (!Number.isNaN(d.getTime())) return d
  }
  const full = text.match(/try again at ([A-Z][a-z]{2,8} \d{1,2})(?:st|nd|rd|th)?,? (\d{4}),? (\d{1,2}:\d{2}\s*[AaPp][Mm])/)
  if (full) {
    const d = new Date(`${full[1]} ${full[2]} ${full[3].replace(/\s+/g, ' ').toUpperCase()}`)
    if (!Number.isNaN(d.getTime())) return d
  }
  const clock = text.match(/(?:try again at|resets? at|reset at|available at)\s+(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])?/)
  if (clock) {
    let h = Number(clock[1]) % 24
    const min = Number(clock[2] ?? 0)
    const ampm = clock[3]?.toLowerCase()
    if (ampm === 'pm' && h < 12) h += 12
    if (ampm === 'am' && h === 12) h = 0
    const d = new Date(now)
    d.setHours(h, min, 0, 0)
    if (d <= now) d.setDate(d.getDate() + 1)
    return d
  }
  const rel = text.match(/(?:try again|resets?|available)\s+in\s+((?:\d+\s*(?:days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\s*,?\s*(?:and\s*)?)+)/i)
  if (rel) {
    let ms = 0
    for (const [, n, unit] of rel[1].matchAll(/(\d+)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi)) {
      const u = unit.toLowerCase()
      ms += Number(n) * (u.startsWith('d') ? 86400e3 : u.startsWith('h') ? 3600e3 : u.startsWith('m') ? 60e3 : 1e3)
    }
    if (ms > 0) return new Date(now.getTime() + ms)
  }
  return null
}

/** `agy usage` lines → the latest reset among limits that are (nearly) used up, or null when there's room. */
export function parseAgyUsage(text, threshold = 2) {
  let blockedUntil = null
  const limits = []
  for (const line of (text ?? '').split('\n')) {
    const m = line.match(/([A-Za-z][\w ]*?Limit Remaining)\s+(\d+(?:\.\d+)?)%\s+(\S+)/)
    if (!m) continue
    const remaining = Number(m[2])
    const resetAt = new Date(m[3])
    limits.push({ name: m[1].trim(), remaining, resetAt })
    if (remaining <= threshold && !Number.isNaN(resetAt.getTime()) && (!blockedUntil || resetAt > blockedUntil)) blockedUntil = resetAt
  }
  return { limits, blockedUntil }
}

/** The `**Agent:** codex gpt-6.3-astra` line in a task file, if any. */
export function parseAgentPreference(text) {
  const m = (text ?? '').match(/\*\*Agent:\*\*\s*(agy|codex)\s+([\w.\-]+)/i)
  return m ? { provider: m[1].toLowerCase(), model: m[2] } : null
}

// ------------------------------------------------------------------ state, logging

function ensureDirs() { fs.mkdirSync(RUNS_DIR, { recursive: true }) }

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) } catch { return { tasks: {}, skipped: [], cooldowns: {}, done: [], lastProvider: null, current: null } }
}
function saveState(state) {
  fs.writeFileSync(STATE_FILE + '.tmp', JSON.stringify(state, null, 2))
  fs.renameSync(STATE_FILE + '.tmp', STATE_FILE)
}

const stamp = (d = new Date()) => d.toLocaleString('en-US', { hour12: false, month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
function log(msg) {
  const line = `[${stamp()}] ${msg}`
  console.log(line)
  try { fs.appendFileSync(LOG_FILE, line + '\n') } catch { /* the console still has it */ }
}

function notify(message) {
  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  spawnSync('osascript', ['-e', `display notification "${esc(message)}" with title "Roadmap runner" sound name "Glass"`], { env: ENV })
}

function git(...args) {
  const r = spawnSync('git', args, { cwd: ROOT, env: ENV, encoding: 'utf8' })
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() }
}

function readBoard() { return parseBoard(fs.readFileSync(path.join(ROOT, 'ROADMAP.md'), 'utf8')) }

function boardSummary(rows) {
  const count = {}
  for (const r of rows) count[r.status] = (count[r.status] ?? 0) + 1
  return ['🔄', '⬜', '👀', '⛔', '✅', '💤'].filter((s) => count[s]).map((s) => `${s} ${count[s]}`).join(' · ')
}

// ------------------------------------------------------------------ choosing

function nextTask(rows, state, only) {
  if (only) return rows.find((r) => r.id === only && RUNNABLE.has(r.status) && !state.skipped.includes(r.id)) ?? null
  const open = rows.filter((r) => RUNNABLE.has(r.status) && !state.skipped.includes(r.id))
  return open.find((r) => r.status === '🔄') ?? open[0] ?? null
}

function coolingUntil(state, name) {
  const t = state.cooldowns[name] ? new Date(state.cooldowns[name]) : null
  return t && t > new Date() ? t : null
}

function probeAgy(state) {
  const r = spawnSync(which('agy'), ['usage'], { cwd: ROOT, env: ENV, encoding: 'utf8', timeout: 120_000 })
  const { limits, blockedUntil } = parseAgyUsage(`${r.stdout ?? ''}\n${r.stderr ?? ''}`)
  if (limits.length) log(`agy usage: ${limits.map((l) => `${l.name.replace(' Limit Remaining', '')} ${l.remaining}%`).join(', ')}`)
  if (blockedUntil) {
    state.cooldowns.agy = new Date(blockedUntil.getTime() + RESET_GRACE_MS).toISOString()
    log(`agy is out of usage until ${stamp(blockedUntil)}`)
    return false
  }
  return true
}

function chooseProvider(state, order, preference) {
  const usable = (name) => PROVIDERS[name] && !coolingUntil(state, name) && (name !== 'agy' || probeAgy(state))
  if (preference && order.includes(preference.provider) && usable(preference.provider)) return { name: preference.provider, model: preference.model }
  const ranked = state.lastProvider && order.includes(state.lastProvider) ? [state.lastProvider, ...order.filter((p) => p !== state.lastProvider)] : order
  for (const name of ranked) if (usable(name)) return { name, model: PROVIDERS[name].model }
  return null
}

// ------------------------------------------------------------------ prompts

function buildPrompt(task, { handoff, resume }) {
  if (resume) {
    return [
      `You were cut off (${resume}) while working on task ${task.id}, "${task.title}" (${task.file}). Carry on from where you stopped.`,
      'Same rules as before: AGENTS.md ("Work on the roadmap" and "Unattended runs"). Finish this one task through its Definition of done, the "Task" and "Status" commits and the push to island, then stop.',
      'End your final message with one line: RESULT: review | blocked | incomplete, and a short reason.',
    ].join('\n\n')
  }
  const parts = [
    'Work on the roadmap.',
    'This is an unattended overnight run started by scripts/roadmap-runner.mjs. Nobody is at the keyboard until morning, so don\'t ask questions. Read AGENTS.md first and follow it, especially "Work on the roadmap" and "Unattended runs", along with the rules in ROADMAP.md.',
    `Your task for this run: task ${task.id}, "${task.title}" (${task.file}). Do only this task, all the way through its Definition of done, the "Task ${task.id}: …" commit, the "Status: task ${task.id} …" commit and the push to the ${BRANCH} branch. Then stop; don't start another task.`,
  ]
  if (handoff) parts.push(handoff)
  parts.push(
    'If the task truly needs something only Matthew can give, follow "When you\'re truly blocked" in AGENTS.md (⛔ on the board, the question in the Log, a Status commit, a push), then stop.',
    'End your final message with one line: RESULT: review | blocked | incomplete, and a short reason.',
  )
  return parts.join('\n\n')
}

function handoffNote(task, state, dirty) {
  const prev = state.tasks[task.id]?.attempts?.at(-1)
  const notes = []
  if (task.status === '🔄' || prev) {
    const who = prev ? `${PROVIDERS[prev.provider]?.label ?? prev.provider} (${prev.model})` : 'an earlier agent'
    const why = prev?.outcome ? ` Its run ended with: ${prev.outcome}.` : ''
    notes.push(`This task was already started by ${who}, which stopped before finishing.${why} Start with \`git status\`, \`git diff\` and the latest notes in the task's Log. Keep the good work and finish the rest; start over only if the partial work is wrong, and say so in the Log.`)
  }
  if (dirty && !prev && task.status !== '🔄') notes.push('The working tree has uncommitted changes from an earlier session. If they belong to this task, continue them. If they clearly belong to something else, stash them with a message naming what they look like (`git stash push -u -m "…"`) and mention it in the Log. Never delete them.')
  return notes.join('\n\n')
}

// ------------------------------------------------------------------ running one agent

function runAgent({ task, provider, model, prompt, resumeId, runLog, signal }) {
  return new Promise((resolve) => {
    const p = PROVIDERS[provider]
    const built = p.command({ prompt, model, resume: resumeId })
    // test hook: ROADMAP_RUNNER_CODEX_BIN=/path/to/fake swaps the binary, keeping the arguments
    const cmd = process.env[`ROADMAP_RUNNER_${provider.toUpperCase()}_BIN`] || built.cmd
    const args = built.args
    const out = fs.createWriteStream(runLog, { flags: 'a' })
    out.write(`# task ${task.id} · ${provider} ${model} · ${new Date().toISOString()}\n# ${cmd} ${args.map((a) => (a === prompt ? JSON.stringify(a.slice(0, 120) + '…') : a)).join(' ')}\n\n`)

    const child = spawn(cmd, args, { cwd: ROOT, env: ENV, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
    const started = Date.now()
    let lastOutput = Date.now()
    let sessionId = resumeId ?? null
    let finalText = ''
    let agentText = ''
    const errors = []
    let status = null
    let tail = ''
    let ended = false
    let killedFor = null

    const kill = (why) => {
      if (ended) return
      killedFor = why
      try { process.kill(-child.pid, 'SIGTERM') } catch { /* gone */ }
      setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL') } catch { /* gone */ } }, 15_000).unref()
    }
    signal.kill = kill

    const onLine = (line) => {
      let ev
      try { ev = JSON.parse(line) } catch { return }
      if (provider === 'agy') {
        if (ev.conversation_id) sessionId = ev.conversation_id
        const step = ev.step_update
        if (step?.conversation_id) sessionId = step.conversation_id
        if (step?.step_type === 'agent_response') {
          if (step.text_delta) agentText += step.text_delta
          if (step.state === 'DONE' && agentText.trim()) { finalText = agentText; say(agentText); agentText = '' }
        }
        if (ev.event === 'result' || ev.result) {
          const r = ev.result ?? ev
          status = r.status ?? status
          if (r.conversation_id) sessionId = r.conversation_id
          if (r.response) finalText = r.response
          if (r.status && r.status !== 'SUCCESS') errors.push(`${r.status}: ${r.error ?? r.message ?? r.response ?? ''}`)
        }
        if (ev.event === 'error' || ev.error) errors.push(typeof ev.error === 'string' ? ev.error : JSON.stringify(ev.error ?? ev))
      } else {
        if (ev.type === 'thread.started' && ev.thread_id) sessionId = ev.thread_id
        if (ev.type === 'item.completed' && ev.item?.type === 'agent_message' && ev.item.text) { finalText = ev.item.text; say(ev.item.text) }
        if (ev.type === 'error') errors.push(ev.message ?? JSON.stringify(ev))
        if (ev.type === 'turn.failed') errors.push(ev.error?.message ?? JSON.stringify(ev.error ?? ev))
        if (ev.type === 'turn.completed') status = 'SUCCESS'
      }
    }
    const say = (text) => {
      const first = text.trim().split('\n').find((l) => l.trim()) ?? ''
      if (first) log(`  ${provider} › ${first.slice(0, 160)}`)
    }

    let buf = ''
    child.stdout.on('data', (chunk) => {
      lastOutput = Date.now()
      out.write(chunk)
      buf += chunk.toString()
      let i
      while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i)); buf = buf.slice(i + 1) }
    })
    child.stderr.on('data', (chunk) => {
      lastOutput = Date.now()
      out.write(chunk)
      tail = (tail + chunk.toString()).slice(-8000)
    })

    const watchdog = setInterval(() => {
      const now = Date.now()
      if (now - started > ATTEMPT_TIMEOUT_MS) kill('time limit (6 h)')
      else if (now - lastOutput > SILENCE_TIMEOUT_MS) kill('no output for 75 min')
    }, 30_000)

    child.on('close', (code, sig) => {
      ended = true
      clearInterval(watchdog)
      if (buf.trim()) onLine(buf.trim())
      out.write(`\n# exit ${code ?? sig} after ${Math.round((Date.now() - started) / 60000)} min\n`)
      out.end()
      const errorText = errors.join('\n')
      const failed = killedFor || code !== 0 || (status && status !== 'SUCCESS') || errors.length > 0
      const limit = failed && !killedFor && (looksLikeLimit(errorText) || looksLikeLimit(tail.slice(-3000)))
      resolve({ code, sessionId, finalText, errorText, tail, killedFor, limit, failed, minutes: (Date.now() - started) / 60000 })
    })
    child.on('error', (err) => {
      ended = true
      clearInterval(watchdog)
      out.end(`\n# spawn error: ${err.message}\n`)
      resolve({ code: -1, sessionId, finalText: '', errorText: err.message, tail: '', killedFor: null, limit: false, failed: true, minutes: 0 })
    })
  })
}

// ------------------------------------------------------------------ the loop

function parseArgs(argv) {
  const a = { providers: ['agy', 'codex'] }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (k === '--status') a.status = true
    else if (k === '--stop') a.stop = true
    else if (k === '--now') a.now = true
    else if (k === '--dry-run') a.dryRun = true
    else if (k === '--self-test') a.selfTest = true
    else if (k === '--task') a.task = String(argv[++i])
    else if (k === '--providers') a.providers = String(argv[++i]).split(',').map((s) => s.trim()).filter((s) => PROVIDERS[s])
    else if (k === '--max-tasks') a.maxTasks = Number(argv[++i])
    else if (k === '--until') a.until = String(argv[++i])
    else if (k === '--help' || k === '-h') a.help = true
    else { console.error(`unknown option ${k}`); process.exit(2) }
  }
  return a
}

function untilDate(hhmm) {
  if (!hhmm) return null
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date()
  d.setHours(h, m || 0, 0, 0)
  if (d <= new Date()) d.setDate(d.getDate() + 1)
  return d
}

function alivePid() {
  try {
    const pid = Number(fs.readFileSync(PID_FILE, 'utf8'))
    process.kill(pid, 0)
    return pid
  } catch { return null }
}

async function sleepUntil(when, why) {
  log(`sleeping until ${stamp(when)} (${why})`)
  while (Date.now() < when.getTime()) {
    if (fs.existsSync(STOP_FILE)) return false
    await new Promise((r) => setTimeout(r, Math.min(60_000, Math.max(1000, when.getTime() - Date.now()))))
  }
  return true
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]); return }
  if (args.selfTest) return selfTest()
  ensureDirs()

  if (args.status) return status()
  if (args.stop) {
    fs.writeFileSync(STOP_FILE, new Date().toISOString())
    const pid = alivePid()
    if (args.now && pid) { process.kill(pid, 'SIGTERM'); console.log(`stopping the runner now (pid ${pid})`) }
    else console.log(pid ? `the runner (pid ${pid}) will stop after the current agent finishes` : 'no runner is running; the stop flag is set for the next start (delete it or start again)')
    return
  }

  const state = loadState()
  const rows = readBoard()

  if (args.dryRun) {
    const task = nextTask(rows, state, args.task)
    console.log(`board: ${boardSummary(rows)}`)
    if (!task) { console.log('nothing to run'); return }
    const pref = parseAgentPreference(fs.readFileSync(path.join(ROOT, task.file), 'utf8'))
    const choice = chooseProvider(state, args.providers, pref)
    const dirty = !!git('status', '--porcelain').out
    const prompt = buildPrompt(task, { handoff: handoffNote(task, state, dirty) })
    console.log(`next: task ${task.id} ${task.status} "${task.title}"`)
    console.log(`agent: ${choice ? `${choice.name} ${choice.model}` : 'none available (all cooling down)'}${pref ? ` (task prefers ${pref.provider} ${pref.model})` : ''}`)
    if (choice) { const c = PROVIDERS[choice.name].command({ prompt, model: choice.model }); console.log(`command: ${c.cmd} ${c.args.map((x) => (x === prompt ? '<prompt>' : x)).join(' ')}`) }
    console.log(`\nprompt:\n${prompt}`)
    return
  }

  const running = alivePid()
  if (running && running !== process.pid) { console.error(`a runner is already running (pid ${running}). Use --status or --stop.`); process.exit(1) }
  if (fs.existsSync(STOP_FILE)) fs.unlinkSync(STOP_FILE)
  fs.writeFileSync(PID_FILE, String(process.pid))

  const signal = { kill: null }
  let stopping = false
  const shutdown = (sig) => {
    if (stopping) return
    stopping = true
    log(`received ${sig}: stopping`)
    signal.kill?.('runner stopped')
    setTimeout(() => { try { fs.unlinkSync(PID_FILE) } catch {} ; process.exit(0) }, 3000)
  }
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))

  const until = untilDate(args.until)
  let finishedThisRun = 0
  log(`runner started (pid ${process.pid}) · providers ${args.providers.join(' → ')}${until ? ` · until ${stamp(until)}` : ''}${args.task ? ` · only task ${args.task}` : ''}`)
  log(`board: ${boardSummary(rows)}`)

  while (!stopping) {
    if (fs.existsSync(STOP_FILE)) { log('stop flag found: stopping'); break }
    if (until && new Date() >= until) { log(`it's past ${args.until}: stopping`); break }
    if (args.maxTasks && finishedThisRun >= args.maxTasks) { log(`finished ${finishedThisRun} task(s): stopping (--max-tasks)`); break }

    const branch = git('rev-parse', '--abbrev-ref', 'HEAD').out
    if (branch !== BRANCH) { log(`the repo is on "${branch}", not ${BRANCH}: stopping so nothing lands on the wrong branch`); notify(`Stopped: the repo is on ${branch}, not ${BRANCH}.`); break }

    const board = readBoard()
    const task = nextTask(board, state, args.task)
    if (!task) {
      const s = boardSummary(board)
      log(`nothing left to run · ${s}`)
      notify(`Done for now. ${s}`)
      break
    }

    const taskFile = fs.readFileSync(path.join(ROOT, task.file), 'utf8')
    const choice = chooseProvider(state, args.providers, parseAgentPreference(taskFile))
    saveState(state)
    if (!choice) {
      const soonest = args.providers.map((p) => coolingUntil(state, p)).filter(Boolean).sort((a, b) => a - b)[0] ?? new Date(Date.now() + DEFAULT_COOLDOWN_MS)
      notify(`Every agent is out of usage. Resuming at ${soonest.toLocaleTimeString()}.`)
      if (!(await sleepUntil(soonest, 'every agent is out of usage'))) { log('stop flag found while sleeping: stopping'); break }
      continue
    }

    const record = (state.tasks[task.id] ??= { fails: 0, attempts: [] })
    const prev = record.attempts.at(-1)
    const resumable = prev && prev.provider === choice.name && prev.model === choice.model && prev.sessionId && (prev.outcome?.startsWith('usage limit') || prev.outcome?.startsWith('cut off'))
    const dirty = !!git('status', '--porcelain').out
    const prompt = resumable
      ? buildPrompt(task, { resume: prev.outcome })
      : buildPrompt(task, { handoff: handoffNote(task, state, dirty) })
    const headBefore = git('rev-parse', 'HEAD').out
    const runLog = path.join(RUNS_DIR, `${new Date().toISOString().replace(/[:.]/g, '-')}-task${task.id}-${choice.name}.log`)
    const attempt = { provider: choice.name, model: choice.model, startedAt: new Date().toISOString(), runLog, resumed: !!resumable }
    record.attempts.push(attempt)
    state.current = { task: task.id, title: task.title, provider: choice.name, model: choice.model, startedAt: attempt.startedAt, runLog }
    state.lastProvider = choice.name
    saveState(state)
    log(`▶ task ${task.id} "${task.title}" · ${PROVIDERS[choice.name].label} ${choice.model}${resumable ? ' (resuming its session)' : ''}`)

    const result = await runAgent({ task, provider: choice.name, model: choice.model, prompt, resumeId: resumable ? prev.sessionId : null, runLog, signal })
    signal.kill = null
    attempt.endedAt = new Date().toISOString()
    attempt.sessionId = result.sessionId
    attempt.minutes = Math.round(result.minutes)
    state.current = null

    const after = readBoard().find((r) => r.id === task.id)
    const commits = git('log', '--oneline', `${headBefore}..HEAD`).out
    const resultLine = (result.finalText.match(/RESULT:\s*(.+)/i) ?? [])[1]?.trim()

    if (after && FINISHED.has(after.status)) {
      attempt.outcome = `finished (${after.status})`
      state.done.push(task.id)
      finishedThisRun++
      log(`✔ task ${task.id} is ${after.status} after ${attempt.minutes} min${resultLine ? ` · ${resultLine}` : ''}`)
      if (!commits) log(`  note: the board says ${after.status} but the agent made no commits; check the working tree`)
      const ahead = git('rev-list', '--count', `origin/${BRANCH}..${BRANCH}`)
      if (ahead.ok && Number(ahead.out) > 0) {
        const push = git('push', 'origin', BRANCH)
        log(push.ok ? `pushed ${ahead.out} commit(s) the agent left unpushed` : `couldn't push: ${push.err.split('\n')[0]}`)
      }
      if (after.status === '⛔') notify(`Task ${task.id} is waiting on you: ${task.title}`)
    } else if (stopping) {
      attempt.outcome = 'cut off (runner stopped)'
    } else if (result.limit) {
      const reset = parseResetTime(result.errorText) ?? parseResetTime(result.tail)
      const until = reset ? new Date(reset.getTime() + RESET_GRACE_MS) : new Date(Date.now() + DEFAULT_COOLDOWN_MS)
      state.cooldowns[choice.name] = until.toISOString()
      attempt.outcome = `usage limit (until ${until.toISOString()})`
      log(`⏸ ${PROVIDERS[choice.name].label} hit its usage limit on task ${task.id}; back at ${stamp(until)}${reset ? '' : ' (reset time not given; will probe)'}`)
    } else {
      record.fails++
      attempt.outcome = result.killedFor ? `cut off (${result.killedFor})` : result.failed ? `failed (exit ${result.code}): ${(result.errorText || result.tail).split('\n').filter(Boolean).at(-1)?.slice(0, 200) ?? ''}` : `ended without finishing${resultLine ? ` (${resultLine})` : ''}`
      log(`✗ task ${task.id}: ${attempt.outcome}${commits ? ` · new commits: ${commits.split('\n').length}` : ''} · ${record.fails}/${MAX_FAILS}`)
      if (record.fails >= MAX_FAILS) {
        state.skipped.push(task.id)
        log(`skipping task ${task.id} after ${MAX_FAILS} tries; see ${runLog}`)
        notify(`Skipped task ${task.id} after ${MAX_FAILS} tries: ${task.title}`)
      } else if (!(await sleepUntil(new Date(Date.now() + 60_000), 'a short pause before trying again'))) break
    }
    saveState(state)
  }

  state.current = null
  saveState(state)
  try { if (Number(fs.readFileSync(PID_FILE, 'utf8')) === process.pid) fs.unlinkSync(PID_FILE) } catch {}
  log('runner stopped')
}

function status() {
  const state = loadState()
  const pid = alivePid()
  console.log(`runner: ${pid ? `running (pid ${pid})` : 'not running'}${fs.existsSync(STOP_FILE) ? ' · stop requested' : ''}`)
  try { console.log(`board: ${boardSummary(readBoard())}`) } catch {}
  if (state.current) {
    const mins = Math.round((Date.now() - new Date(state.current.startedAt).getTime()) / 60000)
    console.log(`now: task ${state.current.task} "${state.current.title}" · ${state.current.provider} ${state.current.model} · ${mins} min\n     log: ${state.current.runLog}`)
  }
  for (const name of Object.keys(PROVIDERS)) {
    const t = coolingUntil(state, name)
    console.log(`${name}: ${t ? `out of usage until ${stamp(t)}` : 'available'}`)
  }
  if (state.skipped.length) console.log(`skipped (failed ${MAX_FAILS}×): ${state.skipped.join(', ')}`)
  if (state.done.length) console.log(`finished by the runner: ${state.done.join(', ')}`)
  try {
    const lines = fs.readFileSync(LOG_FILE, 'utf8').trim().split('\n').slice(-15)
    console.log(`\nrecent (${LOG_FILE}):\n${lines.join('\n')}`)
  } catch {}
}

function selfTest() {
  const assert = (cond, msg) => { if (!cond) { console.error(`✗ ${msg}`); process.exitCode = 1 } else console.log(`✓ ${msg}`) }
  const now = new Date('2026-12-19T01:00:00')
  const rows = parseBoard('| 80 | [Fishing feel](roadmap/80-fishing-feel.md) | x | S | – | – | ⬜ |\n| O5 | Google sign-in | ⬜ |\n| 79 | [Rotary](roadmap/79-r.md) | y | M | – | – | ✅ |\n| 120 | [Sub](roadmap/120-s.md) | z | M | – | what pro. should show | ⛔ |')
  assert(rows.length === 3 && rows[0].id === '80' && rows[0].status === '⬜' && rows[2].status === '⛔', 'board rows parse, outside-the-repo rows are ignored')
  const real = parseBoard(fs.readFileSync(path.join(ROOT, 'ROADMAP.md'), 'utf8'))
  assert(real.length > 100 && real.every((r) => fs.existsSync(path.join(ROOT, r.file))), `the real board parses (${real.length} rows) and every task file exists`)
  assert(looksLikeLimit("You've hit your usage limit. Upgrade to Pro or try again at 3:27 AM.") && looksLikeLimit('RESOURCE_EXHAUSTED: quota exceeded') && !looksLikeLimit('built the save API'), 'limit messages are recognised')
  const a = parseResetTime('try again at 3:27 AM', now)
  assert(a && a.getHours() === 3 && a.getMinutes() === 27 && a > now, `"try again at 3:27 AM" → ${a?.toString()}`)
  const b = parseResetTime('try again at Nov 20th, 2026 3:27 AM', now)
  assert(b && b.getFullYear() === 2026 && b.getMonth() === 10 && b.getDate() === 20, `dated reset → ${b?.toString()}`)
  const c = parseResetTime('Rate limited. Try again in 2 hours 5 minutes.', now)
  assert(c && Math.round((c - now) / 60000) === 125, 'relative reset → +125 min')
  const d = parseResetTime('quota resets at 2026-12-19T12:18:04Z', now)
  assert(d && d.toISOString() === '2026-12-19T12:18:04.000Z', 'ISO reset')
  const u = parseAgyUsage('Gemini Models\tWeekly Limit Remaining\t72%\t2026-12-19T21:57:09Z\nGemini Models\tFive Hour Limit Remaining\t0%\t2026-12-19T12:18:04Z')
  assert(u.limits.length === 2 && u.blockedUntil?.toISOString() === '2026-12-19T12:18:04.000Z', 'agy usage → blocked until the five-hour reset')
  assert(parseAgyUsage('Gemini Models\tFive Hour Limit Remaining\t77%\t2026-12-19T12:18:04Z').blockedUntil === null, 'agy usage with room → not blocked')
  const pref = parseAgentPreference('**Size:** L · **Agent:** codex gpt-6.3-astra · **Status:**')
  assert(pref?.provider === 'codex' && pref.model === 'gpt-6.3-astra', 'task agent preference parses')
}

main().catch((err) => { log(`runner crashed: ${err.stack ?? err}`); notify(`The runner crashed: ${err.message}`); process.exit(1) })
