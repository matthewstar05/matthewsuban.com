import './liftingCard.css'
import { BIG_THREE_LIFTS, FALLBACK_HEVY, HEVY_PROFILE_URL, cleanSelfReportedPrs, formatSet, topSet, type HevySet, type HevySummary, type HevyWorkout, type SelfReportedPrs } from '../shared/hevyData'
import { liftingJournal as words, type Photo } from '../content'
import { prefersReducedMotion } from '../core/settings'
import { fetchSelfReportedPrs, parseSelfReportedPrForm, renderSelfReportedPrRows, saveSelfReportedPrs } from '../shared/hevyPrs'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const safeLink = (url: string) => /^https:\/\/hevy\.com\//i.test(url) ? url : ''
const DAY = 86400
const MUSCLE_DAYS = 30
const key = (w: HevyWorkout) => `${w.name.toLowerCase().trim()}|${Math.floor(w.startTime / 60)}`
const POLAROID_TILTS = [-2.4, 1.8, -1.4, 2.2, -1.9, 1.4]

function workoutDateText(seconds: number): string {
  const date = new Date(seconds * 1000)
  return seconds > 0 && Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date) : ''
}

function workoutDate(seconds: number): string {
  const date = new Date(seconds * 1000)
  return seconds > 0 && Number.isFinite(date.getTime()) ? `<time datetime="${date.toISOString()}">${esc(new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date))}</time>` : ''
}

/** "Warm-up", "Set 1", "Drop set", "Set 3 · failure", numbered the way Hevy numbers them (working sets only). */
function setLabels(sets: HevySet[]): string[] {
  let n = 0
  return sets.map(s => s.kind === 'warmup' ? 'Warm-up' : s.kind === 'dropset' ? 'Drop set' : s.kind === 'failure' ? `Set ${++n} · failure` : `Set ${++n}`)
}

function renderSets(w: HevyWorkout): string {
  const detailed = w.exercises.filter(e => e.setDetails?.length)
  if (!detailed.length) return ''
  const tables = w.exercises.map(e => {
    if (!e.setDetails?.length) return `<section class="lift-set-group"><h4>${esc(e.title)}</h4><p class="lift-meta">Set-by-set detail isn't saved for this exercise · best ${esc(e.bestSet)}</p></section>`
    const labels = setLabels(e.setDetails)
    return `<section class="lift-set-group"><h4>${esc(e.title)}${e.muscle ? ` <small>${esc(e.muscle)}</small>` : ''}</h4>
      <table class="lift-sets-table"><thead><tr><th scope="col">Set</th><th scope="col">Weight × reps</th><th scope="col">RPE</th></tr></thead><tbody>
      ${e.setDetails.map((s, i) => `<tr class="is-${s.kind}"><th scope="row"><span class="lift-set-tag">${labels[i]}</span></th><td>${esc(formatSet(s))}${s.pr ? ' <span class="lift-pr-badge">PR</span>' : ''}</td><td>${s.rpe ? esc(String(s.rpe)) : '<span aria-label="not logged">—</span>'}</td></tr>`).join('')}
      </tbody></table></section>`
  }).join('')
  const total = w.exercises.reduce((n, e) => n + (e.setDetails?.length ?? e.sets), 0)
  return `<details class="lift-sets" data-key="${esc(key(w))}"><summary><span class="lift-sets-show">Show every set (${total})</span><span class="lift-sets-hide">Hide sets</span></summary>${tables}</details>`
}

function renderWorkout(w: HevyWorkout): string {
  const url = safeLink(w.url)
  const validPhotos = (w.photos ?? []).filter(u => /^https:\/\//i.test(u))
  const dateText = workoutDateText(w.startTime)
  const seed = Math.abs(Math.round(w.startTime / 60))
  const photos = validPhotos.map((u, i) => {
    const tilt = POLAROID_TILTS[(seed + i) % POLAROID_TILTS.length]
    const alt = `Workout photo ${i + 1} from ${w.name}`
    return `<figure class="lift-polaroid" style="--tilt:${tilt}deg">
      <button type="button" class="lift-polaroid-btn" data-lift-photo="${esc(u)}" data-lift-title="${esc(w.name)}" data-lift-date="${esc(dateText)}" aria-label="Zoom ${esc(alt)}">
        <span class="lift-polaroid-media"><img src="${esc(u)}" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>
        <figcaption><strong>${esc(w.name)}</strong>${dateText ? `<span>${esc(dateText)}</span>` : ''}</figcaption>
      </button>
    </figure>`
  }).join('')
  return `<article class="lift-last"><header><strong>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(w.name)} ↗</a>` : esc(w.name)}</strong><p class="lift-meta">${[workoutDate(w.startTime), w.durationMin ? `${w.durationMin} min` : '', w.volumeLbs ? `${w.volumeLbs.toLocaleString()} lb volume` : ''].filter(Boolean).join(' · ')}</p></header>
    ${w.description ? `<p class="lift-description">${esc(w.description)}</p>` : ''}${photos ? `<div class="lift-photos">${photos}</div>` : ''}
    ${w.exercises.length ? `<ul class="lift-ex">${w.exercises.map(e => `<li><span>${esc(e.title)} <small>· ${e.sets} sets</small></span><strong>${esc(e.bestSet)}</strong></li>`).join('')}</ul>` : ''}
    ${renderSets(w)}</article>`
}

const pad = (n: number) => String(n).padStart(2, '0')
/** Local calendar day of a workout, "2026-12-06". */
const dayOf = (seconds: number) => { const d = new Date(seconds * 1000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const monthStart = (y: number, m: number) => new Date(y, m, 1).getTime() / 1000

interface Cal { y: number; m: number; day: string | null }

function renderCalendar(workouts: HevyWorkout[], cal: Cal, complete: boolean): string {
  const byDay = new Map<string, HevyWorkout[]>()
  for (const w of workouts) { const k = dayOf(w.startTime); byDay.set(k, [...(byDay.get(k) ?? []), w]) }
  const first = new Date(cal.y, cal.m, 1), days = new Date(cal.y, cal.m + 1, 0).getDate()
  const now = new Date(), isLatest = cal.y > now.getFullYear() || (cal.y === now.getFullYear() && cal.m >= now.getMonth())
  const oldest = workouts.at(-1)?.startTime ?? Infinity
  const noOlder = complete && oldest >= monthStart(cal.y, cal.m)
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(new Date(2023, 0, 1 + i)))
  const longDay = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' })
  let inMonth = 0
  const cells: string[] = Array.from({ length: first.getDay() }, () => '<span class="lift-cal-pad" aria-hidden="true"></span>')
  for (let d = 1; d <= days; d++) {
    const k = `${cal.y}-${pad(cal.m + 1)}-${pad(d)}`, list = byDay.get(k)
    const today = k === dayOf(Date.now() / 1000) ? ' is-today' : ''
    if (!list) { cells.push(`<span class="lift-cal-day${today}"><span class="lift-cal-num">${d}</span></span>`); continue }
    inMonth += list.length
    const label = `${longDay.format(new Date(cal.y, cal.m, d))}: ${list.map(w => w.name).join(', ')}`
    cells.push(`<button type="button" class="lift-cal-day has-workout${today}" data-cal-day="${k}" aria-pressed="${cal.day === k}" aria-label="${esc(label)}"><span class="lift-cal-num">${d}</span><span class="lift-cal-name" aria-hidden="true">${esc(list[0].name)}${list.length > 1 ? ` +${list.length - 1}` : ''}</span></button>`)
  }
  const picked = cal.day ? byDay.get(cal.day) ?? [] : []
  const title = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(first)
  return `<div class="lift-cal">
      <div class="lift-cal-head"><button type="button" class="lift-cal-nav" data-cal-nav="-1" aria-label="Previous month"${noOlder ? ' disabled' : ''}>‹</button>
        <h4 aria-live="polite">${title} <small>· ${inMonth} workout${inMonth === 1 ? '' : 's'}</small></h4>
        <button type="button" class="lift-cal-nav" data-cal-nav="1" aria-label="Next month"${isLatest ? ' disabled' : ''}>›</button></div>
      <div class="lift-cal-grid">${weekdays.map(w => `<span class="lift-cal-wd" aria-hidden="true">${w}</span>`).join('')}${cells.join('')}</div>
    </div>
    ${picked.length ? `<div class="lift-feed">${picked.map(renderWorkout).join('')}</div>`
      : `<p class="lift-meta">${inMonth ? 'Pick a highlighted day to see that workout.' : complete || oldest < monthStart(cal.y, cal.m) ? 'No workouts logged this month.' : 'Loading this month…'}</p>`}`
}

function renderFeed(data: HevySummary, workouts: HevyWorkout[], view: 'list' | 'calendar', cal: Cal, complete: boolean): string {
  return `<div class="lift-feed-heading"><h3>Workout feed</h3><div class="lift-view" role="group" aria-label="Feed layout"><button type="button" data-feed-view="list" aria-pressed="${view === 'list'}">List</button><button type="button" data-feed-view="calendar" aria-pressed="${view === 'calendar'}">Calendar</button></div><span>${workouts.length} loaded${data.workoutCount ? ` · ${data.workoutCount} on profile` : ''}</span></div>
    ${view === 'calendar' ? renderCalendar(workouts, cal, complete)
      : workouts.length ? `<div class="lift-feed">${workouts.map(renderWorkout).join('')}</div>` : '<p class="lift-meta">No public workouts available.</p>'}`
}

function renderMuscles(workouts: HevyWorkout[], complete: boolean): string {
  const since = Date.now() / 1000 - MUSCLE_DAYS * DAY
  const recent = workouts.filter(w => w.startTime >= since)
  const muscles = new Map<string, number>()
  let totalSets = 0, taggedSets = 0
  for (const w of recent) for (const e of w.exercises) {
    totalSets += e.sets
    if (e.muscle?.trim()) { const n = e.muscle.trim(); muscles.set(n, (muscles.get(n) ?? 0) + e.sets); taggedSets += e.sets }
  }
  const groups = [...muscles].sort((a, b) => b[1] - a[1])
  const scope = `${recent.length} workout${recent.length === 1 ? '' : 's'} in the last ${MUSCLE_DAYS} days${complete ? '' : ' that are loaded so far'}`
  if (!recent.length) return `<h3>Muscle distribution <small>· last ${MUSCLE_DAYS} days</small></h3><p class="lift-meta">No workouts logged in the last ${MUSCLE_DAYS} days${complete ? '' : ' among the loaded ones'}.</p>`
  return `<h3>Muscle distribution <small>· last ${MUSCLE_DAYS} days</small></h3>${groups.length
    ? `<p class="lift-meta">Working sets with a muscle label · ${scope} · ${taggedSets} of ${totalSets} sets labeled</p><ul class="lift-muscles">${groups.map(([name, n]) => `<li><span>${esc(name)}</span><span>${n} sets · ${Math.round(n / taggedSets * 100)}%</span><i style="--share:${n / taggedSets * 100}%"></i></li>`).join('')}</ul>`
    : `<p class="lift-meta">Muscle labels are unavailable for the ${scope}.</p>`}`
}

/** Parse an archived "155 lb × 4" / "12 reps" summary for sessions saved without set rows. */
function parseBest(text: string): Pick<HevySet, 'lbs' | 'reps'> | null {
  const weighted = /^([\d.]+)\s*lb(?:\s*×\s*(\d+))?/.exec(text)
  if (weighted) return { lbs: Number(weighted[1]), reps: Number(weighted[2] ?? 0) }
  const reps = /^(\d+)\s*reps/.exec(text)
  return reps ? { lbs: 0, reps: Number(reps[1]) } : null
}

function renderRecords(
  workouts: HevyWorkout[],
  complete: boolean,
  selfReported: SelfReportedPrs,
  admin: { isAdmin: boolean; status: string; saving: boolean },
): string {
  // Hevy's own PR flags: kept, but only listed when the journal's switch is on
  const flagged = words.showHevyFlaggedPrs ? workouts.flatMap(w => (w.prs ?? []).map(r => ({ ...r, date: w.startTime }))) : []
  const best = new Map<string, { title: string; set: Pick<HevySet, 'lbs' | 'reps' | 'seconds' | 'meters'>; date: number; url: string; muscle?: string }>()
  for (const w of workouts) for (const e of w.exercises) {
    const set = e.setDetails?.length ? topSet(e.setDetails) : parseBest(e.bestSet)
    if (!set || (!set.lbs && !set.reps)) continue
    const k = e.title.trim().toLowerCase(), prev = best.get(k)
    // Heaviest weight wins; at the same weight, more reps; at the same set, the earliest time it was done.
    if (!prev || set.lbs > prev.set.lbs || (set.lbs === prev.set.lbs && (set.reps > prev.set.reps || (set.reps === prev.set.reps && w.startTime < prev.date)))) {
      best.set(k, { title: e.title, set, date: w.startTime, url: safeLink(w.url), muscle: e.muscle ?? prev?.muscle })
    }
  }
  const all = [...best.values()]
  // The big three lead, highlighted; everything else follows newest record first.
  const big = BIG_THREE_LIFTS.map(({ key: liftKey, label, pattern }) => {
    const hevyTop = all.find(t => pattern.test(t.title.trim()))
    const self = selfReported[liftKey]
    const useSelf = Boolean(self && (
      !hevyTop
      || self.lbs > hevyTop.set.lbs
      || (self.lbs === hevyTop.set.lbs && self.reps > hevyTop.set.reps)
    ))
    return { liftKey, label, hevyTop, self: useSelf ? self : undefined }
  })
  const rest = all
    .filter(t => !BIG_THREE_LIFTS.some(({ pattern }) => pattern.test(t.title.trim())))
    .sort((a, b) => b.date - a.date || a.title.localeCompare(b.title))
  const scope = `${workouts.length} ${complete ? 'logged' : 'loaded'} workout${workouts.length === 1 ? '' : 's'}`
  const link = (t: { title: string; url: string }, text: string) => t.url ? `<a href="${esc(t.url)}" target="_blank" rel="noopener">${text} ↗</a>` : text
  const adminEditor = admin.isAdmin ? `<details class="lift-self-report">
      <summary>Self-report SBD PRs</summary>
      <form class="lift-sr-form" novalidate>
        <p class="lift-meta">Optional Bench, Squat, and Deadlift PRs shown above whenever they beat or aren't logged in Hevy. Clear a row to remove it.</p>
        <div class="lift-sr-rows">${renderSelfReportedPrRows(selfReported, {
          rowClass: 'lift-sr-row',
          labelClass: 'lift-sr-label',
          fieldClass: 'lift-sr-field',
          timesClass: 'lift-sr-times',
          clearClass: 'lift-sr-clear',
          disabled: admin.saving,
        })}</div>
        <div class="lift-sr-actions">
          <button type="submit" class="lift-sr-save" ${admin.saving ? 'disabled' : ''}>${admin.saving ? 'Saving…' : 'Save PRs'}</button>
          <span class="lift-meta lift-sr-status" role="status" aria-live="polite">${esc(admin.status)}</span>
        </div>
      </form>
    </details>` : ''
  return `<ul class="lift-big3" aria-label="Bench, squat and deadlift records">${big.map(({ label, hevyTop, self }) => `<li class="${hevyTop || self ? '' : 'is-empty'}"><span class="lift-big3-name">${label}</span>${self
      ? `<strong>${esc(formatSet(self))}</strong><small>self reported</small>`
      : hevyTop
        ? `<strong>${esc(formatSet(hevyTop.set))}</strong><small>${link(hevyTop, workoutDate(hevyTop.date) || esc(hevyTop.title))}</small>`
        : '<strong>—</strong><small>Not logged yet</small>'}</li>`).join('')}</ul>
    ${adminEditor}
    ${flagged.length ? `<h3>Flagged by Hevy</h3><ul class="lift-ex lift-records">${flagged.map(r => `<li><span>${safeLink(r.workoutUrl) ? `<a href="${esc(r.workoutUrl)}" target="_blank" rel="noopener">${esc(r.exercise)} ↗</a>` : esc(r.exercise)} <small>${workoutDate(r.date)} · ${esc(r.kind)}</small></span><strong>${esc(r.result)}</strong></li>`).join('')}</ul>` : ''}
    <h3>Heaviest set per exercise</h3><p class="lift-meta">Top working set across ${scope}, with the reps done at that weight, newest first. Warm-ups don't count.</p>
    ${rest.length ? `<ul class="lift-ex lift-records">${rest.map(t => `<li><span>${link(t, esc(t.title))} <small>${[workoutDate(t.date), t.muscle ? esc(t.muscle) : ''].filter(Boolean).join(' · ')}</small></span><strong>${esc(formatSet(t.set))}</strong></li>`).join('')}</ul>` : '<p class="lift-meta">No other weighted sets in the loaded workouts.</p>'}`
}

type Tab = 'feed' | 'records' | 'muscles'
const TABS: [Tab, string][] = [['feed', 'Feed'],
  ['records', '<span class="lift-long">Personal records</span><span class="lift-short">PRs</span>'],
  ['muscles', '<span class="lift-long">Muscle distribution</span><span class="lift-short">Muscles</span>']]

let uid = 0
export function mountLiftingCard(root: HTMLElement): () => void {
  const lifetime = new AbortController()
  const id = `lift-${++uid}`
  root.innerHTML = `<div class="lift-log"><div class="lift-intro"><div><span class="lift-eyebrow">${esc(words.eyebrow)}</span><h2>${esc(words.title)}</h2><p>${esc(words.line)}</p></div><a class="lift-visit" href="${HEVY_PROFILE_URL}" target="_blank" rel="noopener">visit my hevy account! <span aria-hidden="true">↗</span></a></div>
    <p class="lift-status" role="status" tabindex="-1"></p><button type="button" class="lift-retry" hidden>Retry Hevy sync</button>
    <div class="lift-tabs" role="tablist" aria-label="Hevy journal">${TABS.map(([t, label], i) => `<button type="button" role="tab" id="${id}-tab-${t}" aria-controls="${id}-panel-${t}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${t}">${label}</button>`).join('')}</div>
    ${TABS.map(([t], i) => `<div class="lift-panel" role="tabpanel" id="${id}-panel-${t}" aria-labelledby="${id}-tab-${t}" data-panel="${t}" tabindex="0"${i ? ' hidden' : ''}><div class="lift-results"></div>${t === 'feed' ? '<div class="lift-pagination"><button type="button" class="lift-more" hidden>Load older workouts</button><button type="button" class="lift-all" hidden>Load all available history</button></div>' : ''}</div>`).join('')}
    <p class="lift-coverage"></p></div>`
  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!
  const status = $('.lift-status'), coverage = $('.lift-coverage')
  const retry = $<HTMLButtonElement>('.lift-retry'), more = $<HTMLButtonElement>('.lift-more'), all = $<HTMLButtonElement>('.lift-all')
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
  const panel = (t: Tab) => $(`[data-panel="${t}"] .lift-results`)
  let data = FALLBACK_HEVY, workouts: HevyWorkout[] = [], next: number | null = null, tab: Tab = 'feed', loading = false
  let view: 'list' | 'calendar' = 'list', cal: Cal | null = null
  let selfReported: SelfReportedPrs = {}, selfReportedLoaded = false, isAdmin = false, srStatus = '', savingSr = false
  const calendar = (): Cal => {
    if (!cal) {
      const latest = workouts[0]?.startTime, d = latest ? new Date(latest * 1000) : new Date()
      cal = { y: d.getFullYear(), m: d.getMonth(), day: latest ? dayOf(latest) : null }
    }
    return cal
  }

  const draw = () => {
    const open = new Set([...root.querySelectorAll<HTMLDetailsElement>('.lift-sets[open]')].map(d => d.dataset.key))
    // Re-rendering replaces the buttons, so put focus back on the one that was focused.
    const focused = document.activeElement instanceof HTMLElement && panel('feed').contains(document.activeElement)
      ? ['data-feed-view', 'data-cal-nav', 'data-cal-day'].map(a => document.activeElement!.getAttribute(a) !== null ? `[${a}="${document.activeElement!.getAttribute(a)}"]` : '').find(Boolean) : ''
    panel('feed').innerHTML = renderFeed(data, workouts, view, calendar(), next === null)
    root.querySelectorAll<HTMLDetailsElement>('.lift-sets').forEach(d => { if (open.has(d.dataset.key)) d.open = true })
    if (focused) (panel('feed').querySelector<HTMLElement>(`${focused}:not(:disabled)`)
      ?? panel('feed').querySelector<HTMLElement>(focused.startsWith('[data-cal-nav') ? '[data-cal-nav]:not(:disabled)' : '[data-feed-view="calendar"]'))?.focus({ preventScroll: true })
    panel('muscles').innerHTML = renderMuscles(workouts, next === null || workouts.some(w => w.startTime < Date.now() / 1000 - MUSCLE_DAYS * DAY))
    const srEl = panel('records').querySelector<HTMLDetailsElement>('.lift-self-report')
    const srOpen = srEl?.open ?? false
    const srDirty = srEl?.dataset.dirty === '1'
    const srDraft = srDirty ? new Map([...srEl.querySelectorAll<HTMLInputElement>('input[name]')].map(i => [i.name, i.value])) : null
    const srFocus = srEl && document.activeElement instanceof HTMLInputElement && srEl.contains(document.activeElement) ? document.activeElement.name : ''
    panel('records').innerHTML = renderRecords(workouts, next === null, selfReported, { isAdmin, status: srStatus, saving: savingSr })
    const nextSr = panel('records').querySelector<HTMLDetailsElement>('.lift-self-report')
    if (nextSr) {
      if (srOpen) nextSr.open = true
      if (srDraft) {
        nextSr.dataset.dirty = '1'
        nextSr.querySelectorAll<HTMLInputElement>('input[name]').forEach((i) => { const v = srDraft.get(i.name); if (v !== undefined) i.value = v })
      }
      if (srFocus) nextSr.querySelector<HTMLInputElement>(`input[name="${srFocus}"]`)?.focus({ preventScroll: true })
    }
    more.hidden = next === null || view === 'calendar'; all.hidden = next === null || view === 'calendar'
    coverage.textContent = `${data.source === 'live' ? 'Public profile and saved archive' : data.source === 'archive' ? 'Saved archive' : 'Saved snapshot'} · ${data.source === 'snapshot' || data.archiveAvailable === false ? 'Archive unavailable' : next === null ? 'All available workouts loaded' : 'More archived workouts available'}.`
  }
  const load = async (offset = 0) => {
    if (document.activeElement === retry || document.activeElement === more) status.focus({ preventScroll: true })
    loading = true; retry.hidden = true; more.disabled = true; all.disabled = true; status.textContent = offset ? 'Loading older workouts…' : 'Checking Hevy…'
    try {
      const response = await fetch(`/api/hevy?offset=${offset}`, { signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(9000)]) })
      if (!response.ok) throw new Error('Hevy unavailable')
      const page = await response.json() as HevySummary
      if (lifetime.signal.aborted) return false
      if (!offset) {
        data = page
        workouts = []
        if (!selfReportedLoaded && page.selfReportedPrs) selfReported = cleanSelfReportedPrs(page.selfReportedPrs)
      }
      const seen = new Set(workouts.map(key))
      for (const w of page.workouts) { if (!seen.has(key(w))) { workouts.push(w); seen.add(key(w)) } }
      workouts.sort((a, b) => b.startTime - a.startTime); next = page.nextOffset ?? null
      status.textContent = ''; draw(); return true
    } catch {
      if (lifetime.signal.aborted) return false
      if (!offset) { data = FALLBACK_HEVY; workouts = [...data.workouts]; next = null; draw() }
      status.textContent = offset ? 'Could not load older workouts. Please try again.' : 'Live Hevy is unavailable. Showing the saved snapshot.'; retry.hidden = offset > 0; return false
    } finally { loading = false; more.disabled = false; all.disabled = false }
  }
  /** Keep loading pages until `enough()` holds or the archive runs out. */
  const loadUntil = async (enough: () => boolean) => {
    while (next !== null && !enough() && !lifetime.signal.aborted && !loading) {
      if (!await load(next)) break
    }
    if (!status.textContent?.startsWith('Could not')) status.textContent = ''
  }
  // The 30-day chart needs every workout back to the cutoff; records need the whole history.
  const fill = () => {
    if (tab === 'feed' && view === 'calendar') { const c = calendar(), start = monthStart(c.y, c.m); void loadUntil(() => workouts.some(w => w.startTime < start)).then(() => {
      const end = monthStart(c.y, c.m + 1), latest = workouts.find(w => w.startTime >= start && w.startTime < end)
      if (!c.day && latest) c.day = dayOf(latest.startTime)
      draw()
    }) }
    else if (tab === 'muscles') void loadUntil(() => workouts.some(w => w.startTime < Date.now() / 1000 - MUSCLE_DAYS * DAY))
    else if (tab === 'records') void loadUntil(() => false)
  }
  const select = (t: Tab, focus = false) => {
    tab = t
    for (const b of tabs) {
      const on = b.dataset.tab === t
      b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1
      if (on && focus) b.focus()
    }
    root.querySelectorAll<HTMLElement>('[role="tabpanel"]').forEach(p => { p.hidden = p.dataset.panel !== t })
    fill()
  }
  for (const b of tabs) {
    b.addEventListener('click', () => select(b.dataset.tab as Tab), { signal: lifetime.signal })
    b.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(b)
      const j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1
      if (j < 0) return
      e.preventDefault(); select(tabs[j].dataset.tab as Tab, true)
    }, { signal: lifetime.signal })
  }
  panel('feed').addEventListener('click', (e) => {
    const polaroidBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-lift-photo]')
    if (polaroidBtn) {
      openPhotoViewer(polaroidBtn)
      return
    }
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button')
    if (!t || t.disabled) return
    if (t.dataset.feedView) { view = t.dataset.feedView as typeof view; draw(); fill() }
    else if (t.dataset.calNav) {
      const c = calendar(), d = new Date(c.y, c.m + Number(t.dataset.calNav), 1)
      const inMonth = workouts.filter(w => { const x = new Date(w.startTime * 1000); return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth() })
      cal = { y: d.getFullYear(), m: d.getMonth(), day: inMonth[0] ? dayOf(inMonth[0].startTime) : null }
      draw(); fill()
    } else if (t.dataset.calDay) { calendar().day = t.dataset.calDay; draw() }
  }, { signal: lifetime.signal })
  panel('records').addEventListener('input', (e) => {
    const sr = (e.target as HTMLElement).closest<HTMLDetailsElement>('.lift-self-report')
    if (sr) sr.dataset.dirty = '1'
  }, { signal: lifetime.signal })
  panel('records').addEventListener('click', (e) => {
    const clearBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-clear-pr]')
    if (!clearBtn || clearBtn.disabled) return
    const liftKey = clearBtn.dataset.clearPr
    const sr = clearBtn.closest<HTMLDetailsElement>('.lift-self-report')
    const lbs = sr?.querySelector<HTMLInputElement>(`input[name="lbs-${liftKey}"]`)
    const reps = sr?.querySelector<HTMLInputElement>(`input[name="reps-${liftKey}"]`)
    if (lbs) lbs.value = ''
    if (reps) reps.value = ''
    if (sr) sr.dataset.dirty = '1'
    lbs?.focus()
  }, { signal: lifetime.signal })
  panel('records').addEventListener('submit', async (e) => {
    const form = (e.target as HTMLElement).closest<HTMLFormElement>('.lift-sr-form')
    if (!form) return
    e.preventDefault()
    if (!isAdmin || savingSr) return
    const parsed = parseSelfReportedPrForm((liftKey) => ({
      lbs: form.querySelector<HTMLInputElement>(`input[name="lbs-${liftKey}"]`)?.value ?? '',
      reps: form.querySelector<HTMLInputElement>(`input[name="reps-${liftKey}"]`)?.value ?? '',
    }), selfReported)
    if ('error' in parsed) {
      srStatus = parsed.error
      const s = form.querySelector('.lift-sr-status')
      if (s) s.textContent = srStatus
      return
    }
    savingSr = true
    srStatus = 'Saving…'
    const sr = form.closest<HTMLDetailsElement>('.lift-self-report')
    if (sr) delete sr.dataset.dirty
    draw()
    try {
      selfReported = await saveSelfReportedPrs(parsed.prs)
      selfReportedLoaded = true
      srStatus = 'Saved self-reported PRs.'
    } catch (err) {
      srStatus = err instanceof Error ? err.message : 'Could not save PRs.'
    } finally {
      savingSr = false
      draw()
    }
  }, { signal: lifetime.signal })
  retry.addEventListener('click', () => void load().then(fill), { signal: lifetime.signal })
  more.addEventListener('click', () => { if (next !== null) void load(next) }, { signal: lifetime.signal })
  all.addEventListener('click', () => { all.hidden = true; void loadUntil(() => false) }, { signal: lifetime.signal })
  let unsubAuth: (() => void) | null = null
  void import('../shared/auth').then(({ subscribeAuth }) => {
    if (lifetime.signal.aborted) return
    unsubAuth = subscribeAuth((s) => {
      if (s.isAdmin === isAdmin) return
      isAdmin = s.isAdmin
      draw()
    })
  }).catch(() => { /* auth optional on lifting card */ })
  void fetchSelfReportedPrs().then((prs) => {
    if (lifetime.signal.aborted || !prs) return
    selfReported = prs
    selfReportedLoaded = true
    draw()
  })
  let viewer: import('../ui/viewer').Viewer | null = null
  let viewerLoading: Promise<import('../ui/viewer').Viewer> | null = null
  const collectFeedPhotos = () => {
    const buttons = [...panel('feed').querySelectorAll<HTMLButtonElement>('[data-lift-photo]')]
    const list: Photo[] = buttons.map((btn) => {
      const img = btn.querySelector('img')
      const w = img?.naturalWidth || 1200
      const h = img?.naturalHeight || 1500
      return {
        src: btn.dataset.liftPhoto!,
        alt: img?.alt || btn.dataset.liftTitle || 'Workout photo',
        caption: btn.dataset.liftTitle || 'Workout photo',
        note: btn.dataset.liftDate || undefined,
        w,
        h,
      }
    })
    return { buttons, list }
  }
  const loadViewer = () => viewerLoading ??= import('../ui/viewer').then(({ Viewer }) => (viewer = new Viewer([], {
    go: (i) => { viewer?.setPhotos(collectFeedPhotos().list); viewer?.show(i) },
    close: () => { viewer?.hide() },
  }, { reducedMotion: prefersReducedMotion, closeOnEscape: true })))
  const openPhotoViewer = (btn: HTMLButtonElement) => {
    const { buttons, list } = collectFeedPhotos()
    const index = buttons.indexOf(btn)
    if (index < 0 || !list.length) return
    const from = btn.getBoundingClientRect()
    void loadViewer().then((v) => {
      if (lifetime.signal.aborted) return
      v.setPhotos(list)
      v.show(index, from)
    })
  }

  void load().then(fill)
  return () => {
    lifetime.abort()
    unsubAuth?.()
    viewer?.hide()
    viewer?.destroy()
  }
}
