import './rightPanel.css'
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { type AuthState, signInWithGoogle, subscribeAuth } from '../shared/auth'
import { getCollections } from '../shared/collections'
import { getFirebaseDb, isFirebaseConfigured } from '../shared/firebase'
import { rightPanel as words, room as roomWords } from './content'
import { attachSheetSwipe, setMobileSheetScrim } from './sheetSwipe'
import { markSeen } from '../shared/seen'
import type { AmbienceChannel, AmbienceLevels, Weather } from './Sound'

export type RightTab = 'todo' | 'focus' | 'ambience'
export type FocusPhase = 'focus' | 'short' | 'long'

export interface TodoItem {
  id: string
  text: string
  done: boolean
  order: number
  createdAt: number
  updatedAt: number
}

export interface PomodoroConfig {
  focusMin: number
  shortMin: number
  longMin: number
  longEvery: number
  pauseRadioOnBreak: boolean
}

export interface PomodoroState {
  phase: FocusPhase
  round: number
  running: boolean
  endsAt: number | null
  remainingMs: number
  pausedRadioForBreak: boolean
  completedDate: string
  completedToday: number
}

export interface RightPanelOptions {
  onLayout: () => void
  onOpenMobile?: () => void
  onGesture: () => void
  todoSound: { check: () => void; uncheck: () => void }
  chime: (kind: 'focus-done' | 'break-done') => void
  radio: {
    playing: () => boolean
    play: () => void
    pause: () => void
    subscribe: (listener: () => void) => () => void
  }
  ambience: {
    getAmbience: () => boolean
    setAmbience: (on: boolean) => void
    getChatSound: () => boolean
    setChatSound: (on: boolean) => void
    getWeather: () => Weather
    setWeather: (w: Weather) => void
    getLevels: () => AmbienceLevels
    setLevel: (ch: AmbienceChannel, val: number) => void
  }
}

const MOBILE = '(max-width: 899px)'
const COLLAPSE_KEY = 'cottage-right-panel-collapsed'
const TAB_KEY = 'cottage-right-panel-tab'
const GUEST_TODO_KEY = 'cottage-todo-v1'
const ACCOUNT_CACHE_KEY = 'cottage-todo-account-v1'
const POMO_KEY = 'cottage-pomodoro-v1'

const MAX_ITEMS = 100
const MAX_TEXT = 200
const RING_RADIUS = 72
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS
const WEATHERS: Weather[] = ['clear', 'rain', 'snow']
const CHANNELS: AmbienceChannel[] = ['fire', 'rain', 'snow', 'room']

const ICON = {
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6.5L9 12l5.5 5.5"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6.5L15 12l-5.5 5.5"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 9.5L12 15l5.5-5.5"/></svg>',
  check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>',
  grip: '<svg viewBox="0 0 12 16" aria-hidden="true"><circle cx="3.5" cy="3" r="1.25"/><circle cx="8.5" cy="3" r="1.25"/><circle cx="3.5" cy="8" r="1.25"/><circle cx="8.5" cy="8" r="1.25"/><circle cx="3.5" cy="13" r="1.25"/><circle cx="8.5" cy="13" r="1.25"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14l5-5 5 5"/></svg>',
  dn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7h11M9 12h11M9 17h11"/><path d="M4.5 7l1 1 2-2M4.5 12l1 1 2-2M4.5 17l1 1 2-2"/></svg>',
  google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 5.9 12 5.9z"/></svg>',
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)))
const makeId = () => `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
const todayKey = (now = Date.now()) => {
  const d = new Date(now)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const formatClock = (ms: number) => {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function normalizeTodoItems(raw: unknown): TodoItem[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: TodoItem[] = []
  for (let i = 0; i < raw.length; i++) {
    const row = raw[i] as Partial<TodoItem> | null
    if (!row || typeof row !== 'object') continue
    const text = typeof row.text === 'string' ? row.text.trim().slice(0, MAX_TEXT) : ''
    if (!text) continue
    const rawId = typeof row.id === 'string' && row.id.trim() ? row.id.trim().slice(0, 64) : `legacy_${i}_${text.slice(0, 12)}`
    const id = seen.has(rawId) ? `${rawId}_${i}` : rawId
    seen.add(id)
    const now = Date.now()
    out.push({
      id,
      text,
      done: row.done === true,
      order: typeof row.order === 'number' && Number.isFinite(row.order) ? row.order : i,
      createdAt: typeof row.createdAt === 'number' && Number.isFinite(row.createdAt) ? row.createdAt : now,
      updatedAt: typeof row.updatedAt === 'number' && Number.isFinite(row.updatedAt) ? row.updatedAt : now,
    })
  }
  out.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
  return out.slice(0, MAX_ITEMS).map((item, idx) => ({ ...item, order: idx }))
}

/** Merge guest items into account items without losing account order or creating duplicates. */
export function mergeTodoLists(remote: TodoItem[], guest: TodoItem[]): { items: TodoItem[]; added: number } {
  const result = remote.map((x) => ({ ...x }))
  const byId = new Map(result.map((x, idx) => [x.id, idx]))
  const texts = new Set(result.map((x) => x.text.trim().toLowerCase()))
  let added = 0
  for (const g of guest) {
    const norm = g.text.trim().toLowerCase()
    if (!norm) continue
    const existingIdx = byId.get(g.id)
    if (existingIdx !== undefined) {
      if (g.updatedAt > result[existingIdx].updatedAt) {
        result[existingIdx] = { ...g, order: result[existingIdx].order }
      }
      continue
    }
    if (texts.has(norm)) continue
    if (result.length >= MAX_ITEMS) break
    byId.set(g.id, result.length)
    texts.add(norm)
    result.push({ ...g, order: result.length })
    added++
  }
  return {
    items: result.slice(0, MAX_ITEMS).map((item, idx) => ({ ...item, order: idx })),
    added,
  }
}

function readGuestTodos(): TodoItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(GUEST_TODO_KEY) ?? '[]')
    return normalizeTodoItems(raw)
  } catch { return [] }
}
function writeGuestTodos(items: TodoItem[]) {
  try {
    if (items.length === 0) localStorage.removeItem(GUEST_TODO_KEY)
    else localStorage.setItem(GUEST_TODO_KEY, JSON.stringify(items))
  } catch { /* storage off */ }
}

interface AccountCache { uid: string; items: TodoItem[]; dirty: boolean; updatedAt: number; mergedGuestIds?: string[] }
function readAccountCache(uid: string): AccountCache | null {
  try {
    const v = JSON.parse(localStorage.getItem(ACCOUNT_CACHE_KEY) ?? 'null') as Partial<AccountCache> | null
    if (!v || v.uid !== uid) return null
    return {
      uid,
      items: normalizeTodoItems(v.items),
      dirty: v.dirty === true,
      updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : 0,
      mergedGuestIds: Array.isArray(v.mergedGuestIds) ? v.mergedGuestIds.filter((s): s is string => typeof s === 'string') : [],
    }
  } catch { return null }
}
function writeAccountCache(cache: AccountCache | null) {
  try {
    if (!cache) localStorage.removeItem(ACCOUNT_CACHE_KEY)
    else localStorage.setItem(ACCOUNT_CACHE_KEY, JSON.stringify(cache))
  } catch { /* storage off */ }
}

const DEFAULT_CONFIG: PomodoroConfig = { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, pauseRadioOnBreak: false }
function durationMs(phase: FocusPhase, cfg: PomodoroConfig): number {
  const min = phase === 'focus' ? cfg.focusMin : phase === 'short' ? cfg.shortMin : cfg.longMin
  return min * 60_000
}
function loadPomodoro(): { config: PomodoroConfig; state: PomodoroState } {
  const today = todayKey()
  try {
    const raw = JSON.parse(localStorage.getItem(POMO_KEY) ?? '{}') ?? {}
    const c = raw.config ?? {}
    const config: PomodoroConfig = {
      focusMin: typeof c.focusMin === 'number' ? clamp(c.focusMin, 1, 120) : DEFAULT_CONFIG.focusMin,
      shortMin: typeof c.shortMin === 'number' ? clamp(c.shortMin, 1, 60) : DEFAULT_CONFIG.shortMin,
      longMin: typeof c.longMin === 'number' ? clamp(c.longMin, 1, 60) : DEFAULT_CONFIG.longMin,
      longEvery: typeof c.longEvery === 'number' ? clamp(c.longEvery, 2, 8) : DEFAULT_CONFIG.longEvery,
      pauseRadioOnBreak: c.pauseRadioOnBreak === true,
    }
    const s = raw.state ?? {}
    const phase: FocusPhase = s.phase === 'short' || s.phase === 'long' ? s.phase : 'focus'
    const round = typeof s.round === 'number' ? clamp(s.round, 1, config.longEvery) : 1
    const running = s.running === true && typeof s.endsAt === 'number' && Number.isFinite(s.endsAt)
    const remainingMs = typeof s.remainingMs === 'number' && Number.isFinite(s.remainingMs)
      ? Math.max(0, Math.min(durationMs(phase, config), s.remainingMs))
      : durationMs(phase, config)
    const completedDate = typeof s.completedDate === 'string' ? s.completedDate : today
    const completedToday = completedDate === today && typeof s.completedToday === 'number' && s.completedToday >= 0
      ? Math.floor(s.completedToday) : 0
    return {
      config,
      state: {
        phase,
        round,
        running,
        endsAt: running ? s.endsAt : null,
        remainingMs,
        pausedRadioForBreak: s.pausedRadioForBreak === true,
        completedDate: today,
        completedToday,
      },
    }
  } catch {
    return {
      config: { ...DEFAULT_CONFIG },
      state: {
        phase: 'focus',
        round: 1,
        running: false,
        endsAt: null,
        remainingMs: durationMs('focus', DEFAULT_CONFIG),
        pausedRadioForBreak: false,
        completedDate: today,
        completedToday: 0,
      },
    }
  }
}
function savePomodoro(config: PomodoroConfig, state: PomodoroState) {
  try { localStorage.setItem(POMO_KEY, JSON.stringify({ config, state })) } catch { /* storage off */ }
}

/**
 * The cottage's right column (task 113): To-do list, Focus (Pomodoro), and Ambience controls.
 */
export function mountRightPanel(root: HTMLElement, opts: RightPanelOptions) {
  const baseTitle = document.title
  const savedTab = (() => {
    try {
      const t = localStorage.getItem(TAB_KEY)
      return (t === 'focus' || t === 'ambience' ? t : 'todo') as RightTab
    } catch { return 'todo' as RightTab }
  })()

  root.className = 'rp-root'
  root.innerHTML = `
    <section class="rp-panel" id="right-panel" aria-label="${esc(words.title)}">
      <header class="rp-head">
        <div class="rp-head-row">
          <div class="rp-tabs" role="tablist" aria-label="${esc(words.tabsLabel)}">
            <button type="button" role="tab" class="rp-tab" id="rp-tab-todo" data-tab="todo" aria-controls="rp-pane-todo" aria-selected="${savedTab === 'todo'}" tabindex="${savedTab === 'todo' ? '0' : '-1'}">${esc(words.tabs.todo)}</button>
            <button type="button" role="tab" class="rp-tab" id="rp-tab-focus" data-tab="focus" aria-controls="rp-pane-focus" aria-selected="${savedTab === 'focus'}" tabindex="${savedTab === 'focus' ? '0' : '-1'}">${esc(words.tabs.focus)}</button>
            <button type="button" role="tab" class="rp-tab" id="rp-tab-ambience" data-tab="ambience" aria-controls="rp-pane-ambience" aria-selected="${savedTab === 'ambience'}" tabindex="${savedTab === 'ambience' ? '0' : '-1'}">${esc(words.tabs.ambience)}</button>
          </div>
          <button type="button" class="rp-sheet-close" aria-label="${esc(words.close)}">${ICON.down}</button>
        </div>
      </header>
      <div class="rp-body">
        <section class="rp-pane rp-pane-todo" role="tabpanel" id="rp-pane-todo" aria-labelledby="rp-tab-todo" ${savedTab === 'todo' ? '' : 'hidden'}>
          <form class="rp-todo-form" novalidate>
            <label class="sr-only" for="rp-todo-input">${esc(words.todo.inputLabel)}</label>
            <input id="rp-todo-input" class="rp-todo-input" type="text" maxlength="${MAX_TEXT}" placeholder="${esc(words.todo.placeholder)}" autocomplete="off" enterkeyhint="done" />
            <button type="submit" class="rp-todo-add">${esc(words.todo.add)}</button>
          </form>
          <div class="rp-todo-meta">
            <span class="rp-todo-status" role="status" hidden></span>
            <span class="rp-todo-char" aria-hidden="true"></span>
          </div>
          <p class="rp-todo-note" role="status" hidden></p>
          <div class="rp-todo-scroll" data-swipe-scroll>
            <div class="rp-todo-guest" hidden>
              <p>${esc(words.todo.guestNote)}</p>
              <button type="button" class="rp-google">${ICON.google}${esc(words.todo.signIn)}</button>
            </div>
            <ul class="rp-todo-list" aria-label="${esc(words.tabs.todo)}"></ul>
            <p class="rp-todo-empty" hidden>${esc(words.todo.empty)}</p>
          </div>
          <footer class="rp-todo-foot">
            <span class="rp-todo-counts"></span>
            <button type="button" class="rp-clear-done" disabled>${esc(words.todo.clearDone)}</button>
          </footer>
        </section>

        <section class="rp-pane rp-pane-focus" role="tabpanel" id="rp-pane-focus" aria-labelledby="rp-tab-focus" data-swipe-scroll ${savedTab === 'focus' ? '' : 'hidden'}>
          <div class="rp-focus" data-phase="focus">
            <div class="rp-phase-pills" role="group" aria-label="Pomodoro phase">
              <button type="button" class="rp-phase-btn" data-phase-pick="focus" aria-pressed="true">${esc(words.focus.phases.focus)}</button>
              <button type="button" class="rp-phase-btn" data-phase-pick="short" aria-pressed="false">${esc(words.focus.phases.short)}</button>
              <button type="button" class="rp-phase-btn" data-phase-pick="long" aria-pressed="false">${esc(words.focus.phases.long)}</button>
            </div>
            <div class="rp-ring-wrap">
              <svg class="rp-ring-svg" viewBox="0 0 168 168" aria-hidden="true">
                <circle class="rp-ring-track" cx="84" cy="84" r="${RING_RADIUS}" />
                <circle class="rp-ring-progress" cx="84" cy="84" r="${RING_RADIUS}" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="0" />
              </svg>
              <div class="rp-ring-center">
                <span class="rp-timer-readout" aria-live="off">25:00</span>
                <span class="rp-timer-phase">${esc(words.focus.phases.focus)}</span>
              </div>
            </div>
            <div class="rp-rounds">
              <span class="rp-rounds-dots" aria-hidden="true"></span>
              <span class="rp-rounds-text"></span>
            </div>
            <div class="rp-focus-acts">
              <button type="button" class="rp-focus-sec" data-pomo="reset">${esc(words.focus.reset)}</button>
              <button type="button" class="rp-focus-primary" data-pomo="toggle">${esc(words.focus.start)}</button>
              <button type="button" class="rp-focus-sec" data-pomo="skip">${esc(words.focus.skip)}</button>
            </div>
            <p class="rp-focus-note" role="status" hidden></p>
            <div class="rp-focus-today"><span aria-hidden="true">✦</span><strong class="rp-today-text"></strong></div>
            <div class="rp-focus-card">
              <label class="rp-switch"><span>${esc(words.focus.pauseRadio)}</span><input type="checkbox" data-pomo-radio /></label>
            </div>
            <details class="rp-focus-lengths">
              <summary>${esc(words.focus.lengths)}</summary>
              <div class="rp-length-grid">
                <label><span>${esc(words.focus.focusMin)}</span><input type="number" min="1" max="120" step="1" data-len="focusMin" /></label>
                <label><span>${esc(words.focus.shortMin)}</span><input type="number" min="1" max="60" step="1" data-len="shortMin" /></label>
                <label><span>${esc(words.focus.longMin)}</span><input type="number" min="1" max="60" step="1" data-len="longMin" /></label>
                <label><span>${esc(words.focus.longEvery)}</span><input type="number" min="2" max="8" step="1" data-len="longEvery" /></label>
              </div>
            </details>
          </div>
        </section>

        <section class="rp-pane rp-pane-ambience" role="tabpanel" id="rp-pane-ambience" aria-labelledby="rp-tab-ambience" data-swipe-scroll ${savedTab === 'ambience' ? '' : 'hidden'}>
          <div class="rp-amb">
            <div class="rp-amb-group">
              <h3 class="rp-amb-title">${esc(words.ambience.toggles)}</h3>
              <label class="rp-switch"><span>${esc(words.ambience.fireWeather)}</span><input type="checkbox" data-amb-toggle /></label>
              <label class="rp-switch"><span>${esc(words.ambience.chatSound)}</span><input type="checkbox" data-chat-toggle /></label>
            </div>
            <div class="rp-amb-group">
              <h3 class="rp-amb-title">${esc(words.ambience.weatherLabel)}</h3>
              <div class="rp-weather-row" role="group" aria-label="${esc(words.ambience.weatherLabel)}">
                ${WEATHERS.map((w) => `<button type="button" class="rp-weather-btn" data-amb-weather="${w}" aria-pressed="false">${esc(roomWords.weather[w].toLowerCase())}</button>`).join('')}
              </div>
            </div>
            <div class="rp-amb-group">
              <h3 class="rp-amb-title">${esc(words.ambience.levelsLabel)}</h3>
              ${CHANNELS.map((ch) => `
                <div class="rp-slider-row">
                  <div class="rp-slider-head">
                    <label for="rp-vol-${ch}">${esc(words.ambience.channels[ch])}</label>
                    <output for="rp-vol-${ch}" data-amb-out="${ch}">100%</output>
                  </div>
                  <input id="rp-vol-${ch}" class="rp-slider" type="range" min="0" max="100" step="1" data-amb-level="${ch}" />
                </div>
              `).join('')}
              <p class="rp-amb-hint" hidden>${esc(words.ambience.mutedHint)}</p>
            </div>
          </div>
        </section>
      </div>
      <div class="sr-only" aria-live="polite" data-rp-announce></div>
      <button type="button" class="rp-notch" aria-label="${esc(words.hide)}" aria-expanded="true" aria-controls="right-panel">${ICON.right}</button>
    </section>
    <button type="button" class="rp-reopen" aria-label="${esc(words.show)}" aria-expanded="false" aria-controls="right-panel" hidden>${ICON.left}<span class="rp-badge" data-rp-badge aria-hidden="true"></span></button>
    <button type="button" class="rp-mobile-open" aria-label="${esc(words.open)}" aria-expanded="false" aria-controls="right-panel">${ICON.list}<span class="rp-badge" data-rp-badge aria-hidden="true"></span></button>`

  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!
  const panel = $('.rp-panel')
  const head = $('.rp-head')
  const tabBtns = [...root.querySelectorAll<HTMLButtonElement>('.rp-tab')]
  const panes: Record<RightTab, HTMLElement> = {
    todo: $('#rp-pane-todo'),
    focus: $('#rp-pane-focus'),
    ambience: $('#rp-pane-ambience'),
  }
  const notch = $<HTMLButtonElement>('.rp-notch')
  const reopen = $<HTMLButtonElement>('.rp-reopen')
  const mobileOpen = $<HTMLButtonElement>('.rp-mobile-open')
  for (const control of [reopen, mobileOpen]) control.dataset.discoveryNudge = 'right-panel'
  const sheetClose = $<HTMLButtonElement>('.rp-sheet-close')
  const announceEl = $('[data-rp-announce]')
  const badges = [...root.querySelectorAll<HTMLElement>('[data-rp-badge]')]
  const mobile = matchMedia(MOBILE)

  let activeTab: RightTab = savedTab
  let collapsed = true
  let suppressed = false
  let sheetOpen = false
  try { collapsed = localStorage.getItem(COLLAPSE_KEY) !== 'false' } catch { /* this visit only */ }

  const announce = (msg: string) => {
    announceEl.textContent = ''
    requestAnimationFrame(() => { announceEl.textContent = msg })
  }

  // ------------------------------------------------------------------ panel visibility, tabs & mobile sheet
  const panelVisible = () => (mobile.matches ? sheetOpen : !collapsed && !suppressed)
  const applyVisibility = (animate: boolean) => {
    root.classList.toggle('collapsed', collapsed)
    root.classList.toggle('suppressed', suppressed)
    root.classList.toggle('animate', animate)
    notch.setAttribute('aria-expanded', String(!collapsed && !suppressed))
    reopen.setAttribute('aria-expanded', String(!collapsed && !suppressed))
    reopen.hidden = !collapsed || suppressed
    panel.inert = !panelVisible()
  }
  const setCollapsed = (on: boolean) => {
    if (!on) markSeen('cottage:right-panel')
    collapsed = on
    try { localStorage.setItem(COLLAPSE_KEY, String(on)) } catch { /* this visit only */ }
    applyVisibility(true)
    opts.onLayout()
    if (!suppressed) (on ? reopen : notch).focus({ preventScroll: true })
  }
  const setSuppressed = (on: boolean) => {
    if (suppressed === on) return
    const hadFocus = on && !mobile.matches && panel.contains(document.activeElement)
    suppressed = on
    applyVisibility(true)
    if (hadFocus && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    opts.onLayout()
  }
  const setSheet = (open: boolean) => {
    if (sheetOpen === open) return false
    if (open) markSeen('cottage:right-panel')
    const restoreFocus = !open && root.contains(document.activeElement)
    sheetOpen = open
    if (open) opts.onOpenMobile?.()
    root.classList.toggle('sheet-open', open)
    mobileOpen.setAttribute('aria-expanded', String(open))
    mobileOpen.tabIndex = open ? -1 : 0
    panel.inert = !panelVisible()
    setMobileSheetScrim(open, closeMobile, 1)
    if (open) {
      sheetClose.focus({ preventScroll: true })
    } else if (restoreFocus) {
      mobileOpen.focus({ preventScroll: true })
    }
    return true
  }
  const closeMobile = () => setSheet(false)

  const setTab = (tab: RightTab, focusTab = false) => {
    activeTab = tab
    try { localStorage.setItem(TAB_KEY, tab) } catch { /* this visit only */ }
    for (const btn of tabBtns) {
      const selected = btn.dataset.tab === tab
      btn.setAttribute('aria-selected', String(selected))
      btn.tabIndex = selected ? 0 : -1
      if (selected && focusTab) btn.focus()
    }
    for (const key of ['todo', 'focus', 'ambience'] as const) {
      panes[key].hidden = key !== tab
    }
  }
  for (const btn of tabBtns) {
    btn.addEventListener('click', () => setTab(btn.dataset.tab as RightTab))
    btn.addEventListener('keydown', (e) => {
      const order: RightTab[] = ['todo', 'focus', 'ambience']
      const idx = order.indexOf(btn.dataset.tab as RightTab)
      if (e.key === 'ArrowRight') { e.preventDefault(); setTab(order[(idx + 1) % order.length], true) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); setTab(order[(idx + order.length - 1) % order.length], true) }
      else if (e.key === 'Home') { e.preventDefault(); setTab(order[0], true) }
      else if (e.key === 'End') { e.preventDefault(); setTab(order[order.length - 1], true) }
    })
  }
  notch.onclick = () => setCollapsed(true)
  reopen.onclick = () => setCollapsed(false)
  mobileOpen.onclick = () => setSheet(true)
  sheetClose.onclick = () => setSheet(false)

  const detachSwipe = attachSheetSwipe({
    panel,
    isMobile: () => mobile.matches,
    isOpen: () => sheetOpen,
    onClose: () => setSheet(false),
    getHandles: () => [head],
    getScrollers: () => [$<HTMLElement>('.rp-todo-scroll'), panes.focus, panes.ambience],
    onProgress: (p) => { if (sheetOpen) setMobileSheetScrim(true, closeMobile, p) },
  })

  const onMedia = () => {
    if (!mobile.matches && sheetOpen) setSheet(false)
    applyVisibility(false)
    opts.onLayout()
  }
  mobile.addEventListener('change', onMedia)

  // Keep mobile sheet above the virtual keyboard.
  const keyboard = () => {
    const v = window.visualViewport
    root.style.setProperty('--rp-keyboard', `${v && mobile.matches ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0}px`)
  }
  window.visualViewport?.addEventListener('resize', keyboard)

  // ------------------------------------------------------------------ TO-DO
  const todoForm = $<HTMLFormElement>('.rp-todo-form')
  const todoInput = $<HTMLInputElement>('#rp-todo-input')
  const todoAdd = $<HTMLButtonElement>('.rp-todo-add')
  const todoStatus = $('.rp-todo-status')
  const todoChar = $('.rp-todo-char')
  const todoNote = $('.rp-todo-note')
  const todoGuest = $('.rp-todo-guest')
  const todoList = $<HTMLUListElement>('.rp-todo-list')
  const todoEmpty = $('.rp-todo-empty')
  const todoCounts = $('.rp-todo-counts')
  const clearDoneBtn = $<HTMLButtonElement>('.rp-clear-done')

  const db = isFirebaseConfigured() ? getFirebaseDb() : null
  const usersCol = db ? getCollections(db).users : null

  let auth: AuthState | null = null
  let currentUid: string | null = null
  let items: TodoItem[] = readGuestTodos()
  let editingId: string | null = null
  let justCheckedId: string | null = null
  let justCheckedTimer = 0
  let unsubTodo: (() => void) | null = null
  let accountDirty = false
  let pendingGuestIds: string[] = []
  let serverReady = false
  let writeSeq = 0
  let statusMessage = ''
  let statusOffline = false

  const setTodoStatus = (msg = '', offline = false) => {
    statusMessage = msg
    statusOffline = offline
    todoStatus.textContent = msg
    todoStatus.hidden = !msg
    todoStatus.classList.toggle('is-offline', offline)
  }
  const setTodoNote = (msg = '') => {
    todoNote.textContent = msg
    todoNote.hidden = !msg
  }

  async function pushAccountItems(uid: string, snapshot: TodoItem[], clearingGuestIds: string[] = []) {
    if (!usersCol) return
    const seq = ++writeSeq
    const ref = doc(usersCol, uid, 'settings', 'todo')
    if (navigator.onLine === false) {
      setTodoStatus(words.todo.offline, true)
      return
    }
    try {
      await setDoc(ref, {
        version: 1,
        items: snapshot.slice(0, MAX_ITEMS),
        clientUpdatedAt: Date.now(),
        updatedAt: serverTimestamp(),
      })
      if (currentUid !== uid || seq !== writeSeq) return
      accountDirty = false
      writeAccountCache({ uid, items: snapshot, dirty: false, updatedAt: Date.now(), mergedGuestIds: [] })
      if (clearingGuestIds.length) {
        const remaining = readGuestTodos().filter((g) => !clearingGuestIds.includes(g.id))
        writeGuestTodos(remaining)
        pendingGuestIds = []
      }
      if (statusOffline || statusMessage === words.todo.syncing) setTodoStatus('')
    } catch {
      if (currentUid !== uid) return
      accountDirty = true
      writeAccountCache({ uid, items: snapshot, dirty: true, updatedAt: Date.now(), mergedGuestIds: pendingGuestIds })
      setTodoStatus(words.todo.offline, true)
    }
  }

  function persistTodos(next: TodoItem[]) {
    items = next.slice(0, MAX_ITEMS).map((item, idx) => ({ ...item, order: idx }))
    if (currentUid && usersCol) {
      accountDirty = true
      writeAccountCache({ uid: currentUid, items, dirty: true, updatedAt: Date.now(), mergedGuestIds: pendingGuestIds })
      void pushAccountItems(currentUid, items, pendingGuestIds)
    } else {
      writeGuestTodos(items)
    }
    renderTodos()
  }

  function detachAccountSync() {
    unsubTodo?.()
    unsubTodo = null
    serverReady = false
    accountDirty = false
    pendingGuestIds = []
  }

  function attachAccountSync(uid: string) {
    detachAccountSync()
    currentUid = uid
    const cached = readAccountCache(uid)
    const guest = readGuestTodos()
    if (cached) {
      items = cached.items
      accountDirty = cached.dirty
      pendingGuestIds = cached.mergedGuestIds ?? []
      if (accountDirty && guest.length > 0 && pendingGuestIds.length === 0) {
        const merged = mergeTodoLists(items, guest)
        items = merged.items
        pendingGuestIds = guest.map((g) => g.id)
        writeAccountCache({ uid, items, dirty: true, updatedAt: Date.now(), mergedGuestIds: pendingGuestIds })
      }
      renderTodos()
    } else if (guest.length > 0) {
      items = guest
      renderTodos()
    } else {
      items = []
      renderTodos()
    }
    if (!usersCol) return
    setTodoStatus(accountDirty ? words.todo.offline : words.todo.syncing, accountDirty)
    const ref = doc(usersCol, uid, 'settings', 'todo')
    unsubTodo = onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
      if (currentUid !== uid) return
      const fromCache = snap.metadata.fromCache
      if (snap.metadata.hasPendingWrites) return
      if (fromCache && !serverReady) {
        // Offline at load: keep cached items + merge guest list locally until the server responds.
        if (guest.length > 0 && pendingGuestIds.length === 0 && cached) {
          const merged = mergeTodoLists(items, guest)
          items = merged.items
          pendingGuestIds = guest.map((g) => g.id)
          accountDirty = true
          writeAccountCache({ uid, items, dirty: true, updatedAt: Date.now(), mergedGuestIds: pendingGuestIds })
          renderTodos()
        }
        setTodoStatus(words.todo.offline, true)
        return
      }
      serverReady = true
      const remote = snap.exists() ? normalizeTodoItems(snap.data()?.items) : []
      if (accountDirty) {
        const currentGuest = readGuestTodos()
        if (currentGuest.length > 0 && pendingGuestIds.length === 0) {
          const merged = mergeTodoLists(items, currentGuest)
          items = merged.items
          pendingGuestIds = currentGuest.map((g) => g.id)
          writeAccountCache({ uid, items, dirty: true, updatedAt: Date.now(), mergedGuestIds: pendingGuestIds })
          renderTodos()
        }
        void pushAccountItems(uid, items, pendingGuestIds)
        return
      }
      const currentGuest = readGuestTodos()
      if (currentGuest.length > 0) {
        const { items: merged, added } = mergeTodoLists(remote, currentGuest)
        items = merged
        pendingGuestIds = currentGuest.map((g) => g.id)
        accountDirty = true
        writeAccountCache({ uid, items, dirty: true, updatedAt: Date.now(), mergedGuestIds: pendingGuestIds })
        if (added > 0) setTodoStatus(words.todo.merged(added), false)
        else setTodoStatus('')
        renderTodos()
        void pushAccountItems(uid, items, pendingGuestIds)
        return
      }
      items = remote
      writeAccountCache({ uid, items, dirty: false, updatedAt: Date.now(), mergedGuestIds: [] })
      setTodoStatus('')
      renderTodos()
    }, () => {
      if (currentUid !== uid) return
      setTodoStatus(words.todo.offline, true)
    })
  }

  const onOnline = () => {
    if (currentUid && usersCol && accountDirty) {
      void pushAccountItems(currentUid, items, pendingGuestIds)
    }
  }
  window.addEventListener('online', onOnline)

  function updateTodoControls() {
    const full = items.length >= MAX_ITEMS
    todoInput.disabled = full
    todoAdd.disabled = full || !todoInput.value.trim()
    setTodoNote(full ? words.todo.full : '')
    const len = todoInput.value.length
    todoChar.textContent = len >= MAX_TEXT - 40 ? words.todo.limitNote(len, MAX_TEXT) : ''
    const done = items.filter((i) => i.done).length
    const left = items.length - done
    todoCounts.textContent = items.length === 0
      ? words.todo.remaining(0)
      : done > 0 ? `${words.todo.remaining(left)} · ${words.todo.doneCount(done)}` : words.todo.remaining(left)
    clearDoneBtn.disabled = done === 0
    todoEmpty.hidden = items.length > 0
  }

  function renderTodos() {
    const signedIn = !!currentUid && !!usersCol
    todoGuest.hidden = signedIn || !usersCol || !!auth?.loading
    const activeEditInput = editingId ? todoList.querySelector<HTMLInputElement>('.rp-todo-edit-input') : null
    const draftEdit = activeEditInput?.value
    const hadEditFocus = activeEditInput === document.activeElement
    todoList.replaceChildren()
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const li = document.createElement('li')
      li.className = 'rp-todo-item'
      if (item.done) li.classList.add('is-done')
      if (item.id === justCheckedId) li.classList.add('just-checked')
      li.dataset.id = item.id
      li.innerHTML = `
        <button type="button" class="rp-grip" data-drag-handle aria-label="${esc(words.todo.drag)}" title="${esc(words.todo.drag)}">${ICON.grip}</button>
        <label class="rp-check-wrap">
          <input type="checkbox" class="rp-check-input" ${item.done ? 'checked' : ''} aria-label="${esc(words.todo.tick(item.text, item.done))}" />
          <span class="rp-check-box" aria-hidden="true">${ICON.check}</span>
          <span class="rp-check-ring" aria-hidden="true"></span>
        </label>`
      if (editingId === item.id) {
        const ef = document.createElement('form')
        ef.className = 'rp-todo-edit-form'
        ef.innerHTML = `
          <input type="text" class="rp-todo-edit-input" maxlength="${MAX_TEXT}" aria-label="${esc(words.todo.edit)}" />
          <div class="rp-todo-edit-acts">
            <button type="submit" class="rp-mini-btn primary">${esc(words.todo.save)}</button>
            <button type="button" class="rp-mini-btn" data-edit-cancel>${esc(words.todo.cancel)}</button>
          </div>`
        const inp = ef.querySelector<HTMLInputElement>('input')!
        inp.value = draftEdit ?? item.text
        ef.addEventListener('submit', (e) => {
          e.preventDefault()
          commitEdit(item.id, inp.value)
        })
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            cancelEdit(item.id)
          }
        })
        ef.querySelector<HTMLButtonElement>('[data-edit-cancel]')!.addEventListener('click', () => cancelEdit(item.id))
        li.append(ef)
        if (!draftEdit || hadEditFocus) requestAnimationFrame(() => inp.focus({ preventScroll: true }))
      } else {
        const textBtn = document.createElement('button')
        textBtn.type = 'button'
        textBtn.className = 'rp-todo-text'
        textBtn.textContent = item.text
        textBtn.title = words.todo.edit
        textBtn.addEventListener('click', () => startEdit(item.id))
        const acts = document.createElement('div')
        acts.className = 'rp-item-acts'
        acts.innerHTML = `
          <button type="button" class="rp-icon-btn" data-move="up" aria-label="${esc(words.todo.moveUp)}" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
          <button type="button" class="rp-icon-btn" data-move="down" aria-label="${esc(words.todo.moveDown)}" ${i === items.length - 1 ? 'disabled' : ''}>${ICON.dn}</button>
          <button type="button" class="rp-icon-btn" data-edit aria-label="${esc(words.todo.edit)}">${ICON.edit}</button>
          <button type="button" class="rp-icon-btn danger" data-del aria-label="${esc(words.todo.remove)}">${ICON.trash}</button>`
        li.append(textBtn, acts)
      }
      todoList.append(li)
    }
    updateTodoControls()
  }

  function addTodo(raw: string) {
    const text = raw.trim().slice(0, MAX_TEXT)
    if (!text) return
    if (items.length >= MAX_ITEMS) { setTodoNote(words.todo.full); return }
    const now = Date.now()
    const item: TodoItem = { id: makeId(), text, done: false, order: items.length, createdAt: now, updatedAt: now }
    todoInput.value = ''
    persistTodos([...items, item])
    announce(`added ${text}`)
  }

  function toggleTodo(id: string, done: boolean) {
    opts.onGesture()
    if (done) {
      opts.todoSound.check()
      justCheckedId = id
      clearTimeout(justCheckedTimer)
      justCheckedTimer = window.setTimeout(() => { justCheckedId = null }, 500)
    } else {
      opts.todoSound.uncheck()
      justCheckedId = null
    }
    const now = Date.now()
    persistTodos(items.map((x) => (x.id === id ? { ...x, done, updatedAt: now } : x)))
    const found = items.find((x) => x.id === id)
    if (found) announce(done ? `done: ${found.text}` : `not done: ${found.text}`)
  }

  function startEdit(id: string) {
    editingId = id
    renderTodos()
  }
  function cancelEdit(id: string) {
    editingId = null
    renderTodos()
    todoList.querySelector<HTMLButtonElement>(`li[data-id="${CSS.escape(id)}"] .rp-todo-text`)?.focus({ preventScroll: true })
  }
  function commitEdit(id: string, raw: string) {
    const text = raw.trim().slice(0, MAX_TEXT)
    editingId = null
    if (!text) {
      renderTodos()
      return
    }
    const now = Date.now()
    persistTodos(items.map((x) => (x.id === id ? { ...x, text, updatedAt: now } : x)))
    todoList.querySelector<HTMLButtonElement>(`li[data-id="${CSS.escape(id)}"] .rp-todo-text`)?.focus({ preventScroll: true })
  }

  function deleteTodo(id: string) {
    const idx = items.findIndex((x) => x.id === id)
    if (idx === -1) return
    const removed = items[idx]
    if (editingId === id) editingId = null
    const next = items.filter((x) => x.id !== id)
    persistTodos(next)
    announce(`deleted ${removed.text}`)
    const fallback = todoList.querySelectorAll<HTMLElement>('.rp-todo-item')[Math.min(idx, next.length - 1)]
    ;(fallback?.querySelector<HTMLElement>('.rp-todo-text') ?? todoInput).focus({ preventScroll: true })
  }

  function moveTodo(id: string, dir: -1 | 1, focusSelector: string) {
    const idx = items.findIndex((x) => x.id === id)
    const to = idx + dir
    if (idx === -1 || to < 0 || to >= items.length) return
    const next = items.slice()
    const [moved] = next.splice(idx, 1)
    next.splice(to, 0, moved)
    persistTodos(next)
    announce(words.todo.moved(moved.text, to + 1, next.length))
    requestAnimationFrame(() => {
      const row = todoList.querySelector<HTMLElement>(`li[data-id="${CSS.escape(id)}"]`)
      const target = row?.querySelector<HTMLElement>(focusSelector)
      if (target && !target.hasAttribute('disabled')) target.focus({ preventScroll: true })
      else row?.querySelector<HTMLElement>('[data-drag-handle]')?.focus({ preventScroll: true })
    })
  }

  todoForm.addEventListener('submit', (e) => {
    e.preventDefault()
    opts.onGesture()
    addTodo(todoInput.value)
  })
  todoInput.addEventListener('input', updateTodoControls)
  clearDoneBtn.addEventListener('click', () => {
    const doneCount = items.filter((x) => x.done).length
    if (!doneCount) return
    persistTodos(items.filter((x) => !x.done))
    announce(words.todo.cleared(doneCount))
    todoInput.focus({ preventScroll: true })
  })
  $<HTMLButtonElement>('.rp-google').addEventListener('click', () => {
    setTodoNote()
    void signInWithGoogle().catch(() => setTodoNote(words.todo.signInFailed))
  })
  todoList.addEventListener('change', (e) => {
    const cb = (e.target as HTMLElement).closest<HTMLInputElement>('.rp-check-input')
    if (!cb) return
    const id = cb.closest<HTMLElement>('li[data-id]')?.dataset.id
    if (id) toggleTodo(id, cb.checked)
  })
  todoList.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    const li = target.closest<HTMLElement>('li[data-id]')
    const id = li?.dataset.id
    if (!id) return
    if (target.closest('[data-edit]')) startEdit(id)
    else if (target.closest('[data-del]')) deleteTodo(id)
    else if (target.closest('[data-move="up"]')) moveTodo(id, -1, '[data-move="up"]')
    else if (target.closest('[data-move="down"]')) moveTodo(id, 1, '[data-move="down"]')
  })
  todoList.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement
    const li = target.closest<HTMLElement>('li[data-id]')
    const id = li?.dataset.id
    if (!id || editingId === id) return
    const isGrip = target.matches('[data-drag-handle]')
    if ((isGrip || e.altKey) && e.key === 'ArrowUp') {
      e.preventDefault()
      moveTodo(id, -1, isGrip ? '[data-drag-handle]' : '.rp-todo-text')
    } else if ((isGrip || e.altKey) && e.key === 'ArrowDown') {
      e.preventDefault()
      moveTodo(id, 1, isGrip ? '[data-drag-handle]' : '.rp-todo-text')
    }
  })

  // Pointer-based drag reordering on the grip handle (works on desktop and touch without colliding with sheet swipe).
  let drag: { id: string; li: HTMLLIElement; pointerId: number; startY: number; lastIdx: number } | null = null
  todoList.addEventListener('pointerdown', (e) => {
    const grip = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-drag-handle]')
    if (!grip || (e.button !== 0 && e.pointerType === 'mouse') || editingId) return
    const li = grip.closest<HTMLLIElement>('li[data-id]')
    const id = li?.dataset.id
    if (!li || !id || items.length < 2) return
    e.preventDefault()
    e.stopPropagation()
    try { grip.setPointerCapture(e.pointerId) } catch { /* synthetic */ }
    const startIdx = [...todoList.children].indexOf(li)
    li.classList.add('is-lifted')
    drag = { id, li, pointerId: e.pointerId, startY: e.clientY, lastIdx: startIdx }
  })
  const onDragMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return
    const dy = e.clientY - drag.startY
    drag.li.style.transform = `translateY(${dy.toFixed(1)}px)`
    const siblings = [...todoList.querySelectorAll<HTMLLIElement>('li.rp-todo-item')]
    const myIdx = siblings.indexOf(drag.li)
    const rect = drag.li.getBoundingClientRect()
    const mid = rect.top + rect.height / 2
    for (let i = 0; i < siblings.length; i++) {
      if (i === myIdx) continue
      const sRect = siblings[i].getBoundingClientRect()
      const sMid = sRect.top + sRect.height / 2
      if (i < myIdx && mid < sMid) {
        const beforeTop = drag.li.getBoundingClientRect().top
        todoList.insertBefore(drag.li, siblings[i])
        drag.startY += drag.li.getBoundingClientRect().top - beforeTop
        drag.li.style.transform = `translateY(${(e.clientY - drag.startY).toFixed(1)}px)`
        break
      }
      if (i > myIdx && mid > sMid) {
        const beforeTop = drag.li.getBoundingClientRect().top
        todoList.insertBefore(drag.li, siblings[i].nextSibling)
        drag.startY += drag.li.getBoundingClientRect().top - beforeTop
        drag.li.style.transform = `translateY(${(e.clientY - drag.startY).toFixed(1)}px)`
        break
      }
    }
  }
  const onDragEnd = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return
    const { id, li, lastIdx } = drag
    drag = null
    li.classList.remove('is-lifted')
    li.style.transform = ''
    const orderedIds = [...todoList.querySelectorAll<HTMLLIElement>('li[data-id]')].map((el) => el.dataset.id!)
    const newIdx = orderedIds.indexOf(id)
    if (newIdx !== -1 && newIdx !== lastIdx) {
      const byId = new Map(items.map((x) => [x.id, x]))
      const reordered = orderedIds.map((k) => byId.get(k)).filter((x): x is TodoItem => !!x)
      if (reordered.length === items.length) {
        persistTodos(reordered)
        announce(words.todo.moved(byId.get(id)!.text, newIdx + 1, reordered.length))
      }
    }
  }
  todoList.addEventListener('pointermove', onDragMove)
  todoList.addEventListener('pointerup', onDragEnd)
  todoList.addEventListener('pointercancel', onDragEnd)

  const unsubAuth = subscribeAuth((s) => {
    const prevUid = auth?.user?.uid ?? null
    const nextUid = s.user?.uid ?? null
    auth = s
    if (nextUid && nextUid !== prevUid) {
      attachAccountSync(nextUid)
    } else if (!nextUid && !s.loading && prevUid !== nextUid) {
      detachAccountSync()
      currentUid = null
      items = readGuestTodos()
      setTodoStatus('')
      renderTodos()
    } else {
      renderTodos()
    }
  })

  // ------------------------------------------------------------------ FOCUS (POMODORO)
  const focusWrap = $('.rp-focus')
  const phaseBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-phase-pick]')]
  const ringProgress = root.querySelector<SVGCircleElement>('.rp-ring-progress')!
  const readout = $('.rp-timer-readout')
  const timerPhaseEl = $('.rp-timer-phase')
  const roundsDots = $('.rp-rounds-dots')
  const roundsText = $('.rp-rounds-text')
  const toggleBtn = $<HTMLButtonElement>('[data-pomo="toggle"]')
  const resetBtn = $<HTMLButtonElement>('[data-pomo="reset"]')
  const skipBtn = $<HTMLButtonElement>('[data-pomo="skip"]')
  const focusNote = $('.rp-focus-note')
  const todayText = $('.rp-today-text')
  const pauseRadioCb = $<HTMLInputElement>('[data-pomo-radio]')
  const lenInputs = {
    focusMin: $<HTMLInputElement>('[data-len="focusMin"]'),
    shortMin: $<HTMLInputElement>('[data-len="shortMin"]'),
    longMin: $<HTMLInputElement>('[data-len="longMin"]'),
    longEvery: $<HTMLInputElement>('[data-len="longEvery"]'),
  }

  const loadedPomo = loadPomodoro()
  const pomoConfig = loadedPomo.config
  const pomoState = loadedPomo.state
  let focusStatusNote = ''
  const unsubRadio = opts.radio.subscribe(() => {
    if (pomoState.phase !== 'focus' && pomoState.pausedRadioForBreak && opts.radio.playing()) {
      pomoState.pausedRadioForBreak = false
      savePomodoro(pomoConfig, pomoState)
    }
  })

  const syncTitle = (leftMs: number) => {
    if (pomoState.running) {
      const label = words.focus.phases[pomoState.phase]
      document.title = `${formatClock(leftMs)} · ${label} — ${words.focus.tabSuffix}`
    } else {
      if (document.title !== baseTitle) document.title = baseTitle
    }
  }
  const syncBadges = (leftMs: number) => {
    const text = pomoState.running ? formatClock(leftMs) : ''
    for (const b of badges) b.textContent = text
    const suffix = text ? ` (${words.focus.phases[pomoState.phase]} ${text})` : ''
    reopen.setAttribute('aria-label', words.show + suffix)
    mobileOpen.setAttribute('aria-label', words.open + suffix)
  }

  const pauseRadioIfNeeded = () => {
    if (pomoConfig.pauseRadioOnBreak && opts.radio.playing()) {
      opts.radio.pause()
      pomoState.pausedRadioForBreak = true
    }
  }
  const resumeRadioIfNeeded = () => {
    if (pomoState.pausedRadioForBreak) {
      pomoState.pausedRadioForBreak = false
      opts.radio.play()
    }
  }

  function renderFocus(now = Date.now()) {
    const today = todayKey(now)
    if (pomoState.completedDate !== today) {
      pomoState.completedDate = today
      pomoState.completedToday = 0
    }
    const leftMs = pomoState.running && pomoState.endsAt !== null
      ? Math.max(0, pomoState.endsAt - now)
      : pomoState.remainingMs
    const totalMs = Math.max(1, durationMs(pomoState.phase, pomoConfig))
    const doneRatio = Math.max(0, Math.min(1, 1 - leftMs / totalMs))
    ringProgress.setAttribute('stroke-dashoffset', (RING_CIRCUMFERENCE * (1 - doneRatio)).toFixed(2))
    focusWrap.dataset.phase = pomoState.phase
    readout.textContent = formatClock(leftMs)
    timerPhaseEl.textContent = words.focus.phases[pomoState.phase]
    for (const btn of phaseBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.phasePick === pomoState.phase))
    }
    roundsDots.innerHTML = Array.from({ length: pomoConfig.longEvery }, (_, idx) => {
      const r = idx + 1
      const cls = [
        r < pomoState.round || (pomoState.phase === 'long' && r <= pomoConfig.longEvery) ? 'is-filled' : '',
        r === pomoState.round && pomoState.phase === 'focus' ? 'is-current' : '',
      ].filter(Boolean).join(' ')
      return `<i class="${cls}"></i>`
    }).join('')
    roundsText.textContent = words.focus.roundsLabel(pomoState.round, pomoConfig.longEvery)
    toggleBtn.textContent = pomoState.running ? words.focus.pause : leftMs < totalMs && leftMs > 0 ? words.focus.resume : words.focus.start
    todayText.textContent = words.focus.today(pomoState.completedToday)
    focusNote.textContent = focusStatusNote
    focusNote.hidden = !focusStatusNote
    pauseRadioCb.checked = pomoConfig.pauseRadioOnBreak
    for (const k of ['focusMin', 'shortMin', 'longMin', 'longEvery'] as const) {
      if (document.activeElement !== lenInputs[k]) lenInputs[k].value = String(pomoConfig[k])
    }
    syncTitle(leftMs)
    syncBadges(leftMs)
  }

  function advanceFromCompletion(now: number) {
    if (pomoState.phase === 'focus') {
      const today = todayKey(now)
      if (pomoState.completedDate !== today) {
        pomoState.completedDate = today
        pomoState.completedToday = 0
      }
      pomoState.completedToday++
      const nextPhase: FocusPhase = pomoState.round >= pomoConfig.longEvery ? 'long' : 'short'
      pomoState.phase = nextPhase
      pomoState.running = false
      pomoState.endsAt = null
      pomoState.remainingMs = durationMs(nextPhase, pomoConfig)
      pauseRadioIfNeeded()
      focusStatusNote = words.focus.focusDone
      opts.chime('focus-done')
      announce(words.focus.focusDone)
    } else {
      const nextRound = pomoState.phase === 'long' ? 1 : Math.min(pomoConfig.longEvery, pomoState.round + 1)
      pomoState.phase = 'focus'
      pomoState.round = nextRound
      pomoState.running = false
      pomoState.endsAt = null
      pomoState.remainingMs = durationMs('focus', pomoConfig)
      resumeRadioIfNeeded()
      focusStatusNote = words.focus.breakDone
      opts.chime('break-done')
      announce(words.focus.breakDone)
    }
    savePomodoro(pomoConfig, pomoState)
    renderFocus(now)
  }

  function tickPomodoro() {
    const now = Date.now()
    if (pomoState.running && pomoState.endsAt !== null) {
      if (now >= pomoState.endsAt) {
        advanceFromCompletion(now)
        return
      }
    }
    renderFocus(now)
  }

  const switchPhase = (next: FocusPhase, isSkip: boolean) => {
    focusStatusNote = ''
    pomoState.running = false
    pomoState.endsAt = null
    if (isSkip) {
      if (pomoState.phase === 'focus') {
        pomoState.phase = pomoState.round >= pomoConfig.longEvery ? 'long' : 'short'
        pauseRadioIfNeeded()
      } else {
        pomoState.round = pomoState.phase === 'long' ? 1 : Math.min(pomoConfig.longEvery, pomoState.round + 1)
        pomoState.phase = 'focus'
        resumeRadioIfNeeded()
      }
    } else {
      pomoState.phase = next
      if (next !== 'focus') pauseRadioIfNeeded()
      else resumeRadioIfNeeded()
    }
    pomoState.remainingMs = durationMs(pomoState.phase, pomoConfig)
    savePomodoro(pomoConfig, pomoState)
    renderFocus()
  }

  toggleBtn.addEventListener('click', () => {
    opts.onGesture()
    focusStatusNote = ''
    const now = Date.now()
    if (pomoState.running) {
      pomoState.remainingMs = Math.max(0, (pomoState.endsAt ?? now) - now)
      pomoState.running = false
      pomoState.endsAt = null
    } else {
      if (pomoState.remainingMs <= 0) pomoState.remainingMs = durationMs(pomoState.phase, pomoConfig)
      pomoState.running = true
      pomoState.endsAt = now + pomoState.remainingMs
      if (pomoState.phase === 'focus') resumeRadioIfNeeded()
      else pauseRadioIfNeeded()
    }
    savePomodoro(pomoConfig, pomoState)
    renderFocus(now)
  })
  resetBtn.addEventListener('click', () => {
    focusStatusNote = ''
    pomoState.running = false
    pomoState.endsAt = null
    pomoState.remainingMs = durationMs(pomoState.phase, pomoConfig)
    savePomodoro(pomoConfig, pomoState)
    renderFocus()
  })
  skipBtn.addEventListener('click', () => {
    opts.onGesture()
    switchPhase(pomoState.phase, true)
  })
  for (const btn of phaseBtns) {
    btn.addEventListener('click', () => switchPhase(btn.dataset.phasePick as FocusPhase, false))
  }
  pauseRadioCb.addEventListener('change', () => {
    pomoConfig.pauseRadioOnBreak = pauseRadioCb.checked
    if (!pomoConfig.pauseRadioOnBreak && pomoState.pausedRadioForBreak) {
      resumeRadioIfNeeded()
    }
    savePomodoro(pomoConfig, pomoState)
  })
  for (const key of ['focusMin', 'shortMin', 'longMin', 'longEvery'] as const) {
    const input = lenInputs[key]
    input.addEventListener('change', () => {
      const bounds: Record<typeof key, [number, number]> = {
        focusMin: [1, 120], shortMin: [1, 60], longMin: [1, 60], longEvery: [2, 8],
      }
      const parsed = Number(input.value)
      if (!Number.isFinite(parsed)) { input.value = String(pomoConfig[key]); return }
      const oldTotal = durationMs(pomoState.phase, pomoConfig)
      pomoConfig[key] = clamp(parsed, bounds[key][0], bounds[key][1])
      input.value = String(pomoConfig[key])
      if (pomoState.round > pomoConfig.longEvery) pomoState.round = pomoConfig.longEvery
      if (!pomoState.running && pomoState.remainingMs === oldTotal) {
        pomoState.remainingMs = durationMs(pomoState.phase, pomoConfig)
      }
      savePomodoro(pomoConfig, pomoState)
      renderFocus()
    })
  }
  const pomoTick = window.setInterval(tickPomodoro, 250)
  const onVis = () => { if (!document.hidden) tickPomodoro() }
  document.addEventListener('visibilitychange', onVis)

  // ------------------------------------------------------------------ AMBIENCE
  const ambToggle = $<HTMLInputElement>('[data-amb-toggle]')
  const chatToggle = $<HTMLInputElement>('[data-chat-toggle]')
  const weatherBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-amb-weather]')]
  const ambHint = $('.rp-amb-hint')
  const sliders = Object.fromEntries(CHANNELS.map((ch) => [
    ch,
    {
      input: $<HTMLInputElement>(`[data-amb-level="${ch}"]`),
      out: $<HTMLOutputElement>(`[data-amb-out="${ch}"]`),
    },
  ])) as Record<AmbienceChannel, { input: HTMLInputElement; out: HTMLOutputElement }>

  const syncAmbience = () => {
    const ambOn = opts.ambience.getAmbience()
    ambToggle.checked = ambOn
    chatToggle.checked = opts.ambience.getChatSound()
    ambHint.hidden = ambOn
    const weather = opts.ambience.getWeather()
    for (const btn of weatherBtns) btn.setAttribute('aria-pressed', String(btn.dataset.ambWeather === weather))
    const levels = opts.ambience.getLevels()
    for (const ch of CHANNELS) {
      const pct = Math.round(Math.max(0, Math.min(1, levels[ch])) * 100)
      sliders[ch].input.value = String(pct)
      sliders[ch].input.style.setProperty('--fill', `${pct}%`)
      sliders[ch].out.textContent = `${pct}%`
    }
  }
  ambToggle.addEventListener('change', () => {
    opts.onGesture()
    opts.ambience.setAmbience(ambToggle.checked)
    syncAmbience()
  })
  chatToggle.addEventListener('change', () => {
    opts.onGesture()
    opts.ambience.setChatSound(chatToggle.checked)
    syncAmbience()
  })
  for (const btn of weatherBtns) {
    btn.addEventListener('click', () => {
      opts.onGesture()
      opts.ambience.setWeather(btn.dataset.ambWeather as Weather)
      syncAmbience()
    })
  }
  for (const ch of CHANNELS) {
    sliders[ch].input.addEventListener('input', () => {
      opts.onGesture()
      const pct = clamp(Number(sliders[ch].input.value), 0, 100)
      sliders[ch].input.style.setProperty('--fill', `${pct}%`)
      sliders[ch].out.textContent = `${pct}%`
      opts.ambience.setLevel(ch, pct / 100)
    })
  }

  // Initial render
  applyVisibility(false)
  renderTodos()
  tickPomodoro()
  syncAmbience()

  return {
    destroy() {
      detachSwipe()
      window.visualViewport?.removeEventListener('resize', keyboard)
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVis)
      mobile.removeEventListener('change', onMedia)
      clearInterval(pomoTick)
      clearTimeout(justCheckedTimer)
      unsubAuth()
      unsubRadio()
      detachAccountSync()
      if (document.title !== baseTitle) document.title = baseTitle
      setMobileSheetScrim(false, closeMobile)
      root.replaceChildren()
    },
    setTab,
    setCollapsed,
    setSuppressed,
    syncAmbience,
    openMobile: () => setSheet(true),
    closeMobile,
    isSheetOpen: () => sheetOpen,
    isCollapsed: () => collapsed,
    closeFocusedDesktop() {
      if (mobile.matches || collapsed || suppressed || !panel.contains(document.activeElement)) return false
      setCollapsed(true)
      return true
    },
    /** Width taken off the viewport's right edge on desktop (target width, immune to CSS transition timing). */
    desktopWidth: () => {
      if (mobile.matches || collapsed || suppressed) return 0
      const rightEdge = parseFloat(getComputedStyle(panel).right) || 0
      return panel.offsetWidth + rightEdge
    },
    /** Snapshot helpers for automated checks. */
    getState() {
      return {
        collapsed,
        suppressed,
        sheetOpen,
        tab: activeTab,
        todoCount: items.length,
        pomodoro: { ...pomoState, config: { ...pomoConfig } },
      }
    },
  }
}
