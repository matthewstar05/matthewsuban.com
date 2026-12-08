import './liftingCard.css'
import { FALLBACK_HEVY, HEVY_PROFILE_URL, type HevySummary, type HevyWorkout } from '../shared/hevyData'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const safeLink = (url: string) => /^https:\/\/hevy\.com\//i.test(url) ? url : ''
function workoutDate(seconds: number): string {
  const date = new Date(seconds * 1000)
  return seconds > 0 && Number.isFinite(date.getTime()) ? `<time datetime="${date.toISOString()}">${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)}</time>` : ''
}
function renderWorkout(w: HevyWorkout): string {
  const url = safeLink(w.url)
  const photos = (w.photos ?? []).filter(u => /^https:\/\//i.test(u)).map((u, i) => `<img src="${esc(u)}" alt="Workout photo ${i + 1} from ${esc(w.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`).join('')
  return `<article class="lift-last"><header><strong>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(w.name)} ↗</a>` : esc(w.name)}</strong><p class="lift-meta">${[workoutDate(w.startTime), w.durationMin ? `${w.durationMin} min` : '', w.volumeLbs ? `${w.volumeLbs.toLocaleString()} lb volume` : ''].filter(Boolean).join(' · ')}</p></header>
    ${w.description ? `<p class="lift-description">${esc(w.description)}</p>` : ''}${photos ? `<div class="lift-photos">${photos}</div>` : ''}
    ${w.exercises.length ? `<ul class="lift-ex">${w.exercises.map(e => `<li><span>${esc(e.title)} <small>· ${e.sets} sets</small></span><strong>${esc(e.bestSet)}</strong></li>`).join('')}</ul>` : ''}</article>`
}
function renderLog(data: HevySummary, workouts: HevyWorkout[]): string {
  const records = workouts.flatMap(w => (w.prs ?? []).map(r => ({ ...r, date: w.startTime })))
  const muscles = new Map<string, number>()
  let totalSets = 0, taggedSets = 0
  for (const w of workouts) for (const e of w.exercises) {
    totalSets += e.sets
    if (e.muscle?.trim()) { const n = e.muscle.trim(); muscles.set(n, (muscles.get(n) ?? 0) + e.sets); taggedSets += e.sets }
  }
  const groups = [...muscles].sort((a, b) => b[1] - a[1])
  return `<div class="lift-overview"><section><h3>Muscle distribution</h3>${groups.length ? `<p class="lift-meta">Working sets with an explicit muscle label · ${taggedSets} of ${totalSets} loaded sets labeled</p><ul class="lift-muscles">${groups.map(([name, n]) => `<li><span>${esc(name)}</span><span>${n} sets · ${Math.round(n / taggedSets * 100)}%</span><i style="--share:${n / taggedSets * 100}%"></i></li>`).join('')}</ul>` : '<p class="lift-meta">Muscle labels are unavailable in the loaded workouts. An owner export can add them.</p>'}</section>
    <section><h3>Personal records</h3>${records.length ? `<ul class="lift-ex">${records.map(r => `<li><span>${safeLink(r.workoutUrl) ? `<a href="${esc(r.workoutUrl)}" target="_blank" rel="noopener">${esc(r.exercise)} ↗</a>` : esc(r.exercise)} <small>${workoutDate(r.date)}</small></span><strong>${esc(r.result)} · ${esc(r.kind)}</strong></li>`).join('')}</ul>` : '<p class="lift-meta">No verified records in the loaded workouts. Best sets are not assumed to be lifetime PRs.</p>'}</section></div>
    <div class="lift-feed-heading"><h3>Workout feed</h3><span>${workouts.length} loaded${data.workoutCount ? ` · ${data.workoutCount} on profile` : ''}</span></div>
    ${workouts.length ? `<div class="lift-feed">${workouts.map(renderWorkout).join('')}</div>` : '<p class="lift-meta">No public workouts available.</p>'}
    ${data.routines.length ? `<h3>Public routines</h3><div class="lift-chips">${data.routines.map(r => `<a class="lift-chip" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)} ↗</a>`).join('')}</div>` : ''}`
}
export function mountLiftingCard(root: HTMLElement, note = ''): () => void {
  const lifetime = new AbortController()
  root.innerHTML = `<div class="lift-log">${note ? `<p>${esc(note)}</p>` : ''}<div class="lift-intro"><div><span class="lift-eyebrow">Training journal</span><h2>Matthew on Hevy</h2><p>Workouts, records and the work behind them.</p></div><a href="${HEVY_PROFILE_URL}" target="_blank" rel="noopener">Visit Hevy ↗</a></div><p class="lift-status" role="status" tabindex="-1"></p><p class="lift-coverage"></p><button type="button" class="lift-retry" hidden>Retry Hevy sync</button><div class="lift-results"></div><div class="lift-pagination"><button type="button" class="lift-more" hidden>Load older workouts</button><button type="button" class="lift-all" hidden>Load all available history</button></div></div>`
  const status = root.querySelector<HTMLElement>('.lift-status')!, coverage = root.querySelector<HTMLElement>('.lift-coverage')!
  const retry = root.querySelector<HTMLButtonElement>('.lift-retry')!, more = root.querySelector<HTMLButtonElement>('.lift-more')!, all = root.querySelector<HTMLButtonElement>('.lift-all')!, results = root.querySelector<HTMLElement>('.lift-results')!
  let data = FALLBACK_HEVY, workouts: HevyWorkout[] = [], next: number | null = null
  const draw = () => { results.innerHTML = renderLog(data, workouts); more.hidden = next === null; all.hidden = next === null; coverage.textContent = `${data.source === 'live' ? 'Public profile and saved archive' : data.source === 'archive' ? 'Saved archive' : 'Saved snapshot'} · ${data.source === 'snapshot' || data.archiveAvailable === false ? 'Archive unavailable'  : next === null ? 'All available archived pages loaded' : 'More archived workouts available'}. Summaries cover loaded workouts only; missing labels, records and media are not inferred.` }
  const load = async (offset = 0) => {
    if (document.activeElement === retry || document.activeElement === more) status.focus({ preventScroll: true })
    retry.hidden = true; more.disabled = true; all.disabled = true; status.textContent = offset ? 'Loading older workouts…' : 'Checking Hevy…'
    try {
      const response = await fetch(`/api/hevy?offset=${offset}`, { signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(9000)]) })
      if (!response.ok) throw new Error('Hevy unavailable')
      const page = await response.json() as HevySummary
      if (lifetime.signal.aborted) return
      if (!offset) { data = page; workouts = [] }
      const seen = new Set(workouts.map(w => `${w.name.toLowerCase().trim()}|${Math.floor(w.startTime / 60)}`))
      for (const w of page.workouts) { const key = `${w.name.toLowerCase().trim()}|${Math.floor(w.startTime / 60)}`; if (!seen.has(key)) { workouts.push(w); seen.add(key) } }
      workouts.sort((a, b) => b.startTime - a.startTime); next = page.nextOffset ?? null
      status.textContent = offset ? 'Older workouts loaded.' : 'Hevy journal loaded.'; draw(); return true
    } catch {
      if (lifetime.signal.aborted) return
      if (!offset) { data = FALLBACK_HEVY; workouts = [...data.workouts]; next = null; draw() }
      status.textContent = offset ? 'Could not load older workouts. Please try again.' : 'Live Hevy is unavailable. Showing the saved snapshot.'; retry.hidden = offset > 0; return false
    } finally { more.disabled = false; all.disabled = false }
  }
  retry.addEventListener('click', () => void load(), { signal: lifetime.signal })
  more.addEventListener('click', () => { if (next !== null) void load(next) }, { signal: lifetime.signal })
  all.addEventListener('click', async () => {
    all.hidden = true
    while (next !== null && !lifetime.signal.aborted) {
      const offset = next
      if (!await load(offset)) break
    }
  }, { signal: lifetime.signal })
  void load(); return () => lifetime.abort()
}
