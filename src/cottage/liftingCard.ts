/**
 * Interactive lifting log card for the cottage's weight bench corner (task 26).
 * Fetches live stats from /api/hevy (proxying public matthesu profile), falling back gracefully
 * to the verified cached snapshot if offline or upstream is unreachable.
 */
import { FALLBACK_HEVY, HEVY_PROFILE_URL, type HevySummary } from '../shared/hevyData'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function renderHevyBody(data: HevySummary, note: string, offlineError?: string): string {
  const status = offlineError
    ? `<p class="lift-status muted">Live sync unavailable (${esc(offlineError)}). Showing saved log <button type="button" class="link-btn" data-hevy-retry>Retry</button></p>`
    : `<p class="lift-status"><span class="dot ${data.source}"></span> ${data.source === 'live' ? 'Live from Hevy' : 'Saved snapshot'} · @${esc(data.username)}</p>`

  const last = data.lastWorkout
    ? `<div class="lift-last">
        <div class="lift-last-head">
          <strong>${esc(data.lastWorkout.name)}</strong>
          <span>#${data.lastWorkout.nthWorkout}${data.lastWorkout.durationMin ? ` · ${data.lastWorkout.durationMin}m` : ''}</span>
        </div>
        <ul class="lift-ex">
          ${data.lastWorkout.exercises.slice(0, 4).map((e) => `<li><span>${esc(e.title)}</span><em>${esc(e.bestSet)}</em></li>`).join('')}
        </ul>
      </div>`
    : ''

  const routines = data.routines.length
    ? `<div class="lift-routines">
        <span class="lift-sub">Splits</span>
        <div class="lift-chips">
          ${data.routines.map((r) => `<a class="lift-chip" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)} ↗</a>`).join('')}
        </div>
      </div>`
    : ''

  return `<p>${esc(note)}</p>
    ${status}
    <div class="lift-stats">
      <div><strong>${data.workoutCount}</strong><span>workouts</span></div>
      <div><strong>${data.routines.length}</strong><span>splits</span></div>
      <div><strong>${esc(data.bio || 'matthesu')}</strong><span>tag</span></div>
    </div>
    ${last}
    ${routines}
    <div class="acts"><a class="act" href="${esc(data.profileUrl || HEVY_PROFILE_URL)}" target="_blank" rel="noopener">my Hevy log ↗</a></div>`
}

export function mountLiftingCard(root: HTMLElement, note: string): () => void {
  const ac = new AbortController()
  const load = async () => {
    root.innerHTML = `<p>${esc(note)}</p><p class="lift-status muted">Checking live Hevy stats…</p>`
    try {
      const res = await fetch('/api/hevy', { signal: AbortSignal.any([ac.signal, AbortSignal.timeout(6500)]) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as HevySummary
      if (!ac.signal.aborted) root.innerHTML = renderHevyBody(data, note)
    } catch (err) {
      if (ac.signal.aborted) return
      const msg = err instanceof Error ? err.message : 'offline'
      root.innerHTML = renderHevyBody(FALLBACK_HEVY, note, msg)
    }
  }

  const onClick = (e: Event) => {
    if ((e.target as HTMLElement).closest('[data-hevy-retry]')) void load()
  }
  root.addEventListener('click', onClick)
  void load()

  return () => {
    ac.abort()
    root.removeEventListener('click', onClick)
  }
}
