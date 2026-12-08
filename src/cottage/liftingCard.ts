import './liftingCard.css'
import { FALLBACK_HEVY, HEVY_PROFILE_URL, type HevySummary, type HevyWorkout } from '../shared/hevyData'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function workoutDate(seconds: number): string {
  const date = new Date(seconds * 1000)
  if (seconds <= 0 || !Number.isFinite(date.getTime())) return ''
  return `<time datetime="${date.toISOString()}">${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)}</time>`
}

function renderWorkout(workout: HevyWorkout): string {
  const meta = [
    workoutDate(workout.startTime),
    workout.durationMin ? `${workout.durationMin} min` : '',
  ].filter(Boolean).join(' · ')
  const photos = (workout.photos ?? []).map((url, i) =>
    `<img src="${esc(url)}" alt="Workout photo ${i + 1} from ${esc(workout.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`,
  )
  return `<article class="lift-last">
    <strong>${workout.url ? `<a href="${esc(workout.url)}" target="_blank" rel="noopener">${esc(workout.name)} ↗</a>` : esc(workout.name)}</strong>
    ${meta ? `<p class="lift-meta">${meta}</p>` : ''}
    ${workout.description ? `<p class="lift-description">${esc(workout.description)}</p>` : ''}
    ${photos.length ? `<div class="lift-photos">${photos.join('')}</div>` : ''}
    ${workout.exercises.length ? `<ul class="lift-ex">${workout.exercises.map((e) =>
      `<li><span>${esc(e.title)}</span><strong>${esc(e.bestSet)}</strong></li>`,
    ).join('')}</ul>` : ''}
  </article>`
}

function renderLog(data: HevySummary): string {
  const workouts = data.workouts ?? (data.lastWorkout ? [data.lastWorkout] : [])
  const records = workouts.flatMap((workout) => workout.prs ?? [])
  return `
    <h3 class="lift-sub">Personal records</h3>
    ${records.length ? `<ul class="lift-ex">${records.map((record) =>
      `<li><a href="${esc(record.workoutUrl)}" target="_blank" rel="noopener">${esc(record.exercise)}</a>
          <strong>${esc(record.result)} · ${esc(record.kind)}</strong></li>`,
    ).join('')}</ul>` : '<p class="lift-meta">No verified PRs in the available public workouts.</p>'}
    <h3 class="lift-sub">${workouts.length > 1 ? 'Recent workouts' : 'Latest public workout'}</h3>
    ${workouts.length ? workouts.map(renderWorkout).join('') : '<p class="lift-meta">No public workouts available.</p>'}
    ${data.routines.length ? `<h3 class="lift-sub">Public routines</h3>
      <div class="lift-chips">${data.routines.map((r) =>
        `<a class="lift-chip" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)} ↗</a>`,
      ).join('')}</div>` : ''}`
}

export function mountLiftingCard(root: HTMLElement, note = ''): () => void {
  const lifetime = new AbortController()
  root.innerHTML = `<div class="lift-log">
    ${note ? `<p>${esc(note)}</p>` : ''}
    <p><a href="${HEVY_PROFILE_URL}" target="_blank" rel="noopener">My Hevy profile ↗</a></p>
    <p class="lift-status" role="status" tabindex="-1"></p>
    <button type="button" class="lift-retry" hidden>Retry Hevy sync</button>
    <div class="lift-results"></div>
  </div>`
  const status = root.querySelector<HTMLElement>('.lift-status')!
  const retry = root.querySelector<HTMLButtonElement>('.lift-retry')!
  const results = root.querySelector<HTMLElement>('.lift-results')!
  const load = async () => {
    if (retry === document.activeElement) status.focus({ preventScroll: true })
    retry.hidden = true
    status.textContent = 'Checking Hevy…'
    try {
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(9000)])
      const response = await fetch('/api/hevy', { signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = (await response.json()) as HevySummary
      if (lifetime.signal.aborted) return
      results.innerHTML = renderLog(data)
      status.textContent = data.source === 'live' ? 'Latest from Hevy' : 'Showing the workout archive'
      retry.hidden = data.source !== 'archive'
    } catch {
      if (lifetime.signal.aborted) return
      results.innerHTML = renderLog(FALLBACK_HEVY)
      status.textContent = 'Live Hevy is unavailable. Showing the saved workout.'
      retry.hidden = false
    }
  }
  retry.addEventListener('click', load, { signal: lifetime.signal })
  void load()
  return () => lifetime.abort()
}
