import './journal.css'
import atlas from '../assets/fish/atlas.json'
import { fishingWords as words } from '../content'
import { localDateKey } from '../shared/economy'
import { getSave, act } from '../shared/save'
import { FISH, SEASONS, STARS, TIMES, type Fish } from './species'

export { FISH, localSeason, pickFish, pickSize, type Fish } from './species'

export interface Entry { n: number; best: number; first: string }
export const JOURNAL_KEY = 'fishing-v1'

export function loadJournal(): Record<string, Entry> {
  return getSave().fishing.journal
}

/** Record a catch; says whether it's a new species, a new best, whether the bag was full, and any starlights earned. */
export function record(f: Fish, size: number, opts?: { holdOverflow?: boolean }) {
  const j = loadJournal()
  const e = j[f.id]
  const itemId = globalThis.crypto?.randomUUID?.() ?? `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const res = act({
    type: 'catch',
    fishId: f.id,
    size,
    itemId,
    day: localDateKey(),
    ...(opts?.holdOverflow ? { holdOverflow: true as const } : {}),
  })
  if (res.ok && (res.delta.isNew !== undefined || res.delta.isBest !== undefined)) {
    return {
      isNew: Boolean(res.delta.isNew),
      isBest: Boolean(res.delta.isBest),
      inventoryFull: Boolean(res.delta.inventoryFull),
      itemId,
      starlights: res.delta.starlights ?? 0,
      speciesStarlights: res.delta.speciesStarlights ?? 0,
      dailyFirstCatch: Boolean(res.delta.dailyFirstCatch),
    }
  }
  return {
    isNew: !e,
    isBest: !!e && size > e.best,
    inventoryFull: false,
    itemId,
    starlights: 0,
    speciesStarlights: 0,
    dailyFirstCatch: false,
  }
}

/** How many species are in the journal (the collections counter of task 26 reads this). */
export const speciesCaught = () => Object.keys(loadJournal()).length

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const frames: Record<string, number[]> = atlas.frames

/** The heading supplies the fish name. The same sprite's alpha draws its unknown silhouette. */
export function fishArt(fish: Fish, hidden = false) {
  const [x, y] = frames[fish.id]
  const { width, height, cell } = atlas
  return `<span class="fish-art${hidden ? ' silhouette' : ''}" aria-hidden="true"
    style="--sprite-x:${100 * x / (width - cell)}%;--sprite-y:${100 * y / (height - cell)}%;
    --atlas-size:${100 * width / cell}% ${100 * height / cell}%"></span>`
}

export function fishStars(fish: Fish) {
  return `<span class="fish-stars stars-${fish.stars}"><span class="visually-hidden">${words.starLabel(fish.stars)}</span>
    <span aria-hidden="true">${'★'.repeat(fish.stars)}</span></span>`
}

function journalItem(fish: Fish, entry?: Entry) {
  const time = fish.time.length === TIMES.length ? words.allTimes : fish.time.join(', ')
  const season = fish.seasons.length === SEASONS.length ? words.allSeasons : fish.seasons.join(', ')
  return `<li${entry ? ' class="caught"' : ''}>
    <div class="fish-pic">${fishArt(fish, !entry)}</div>
    <div>
      <h4>${entry ? esc(fish.name) : words.unknown}</h4>
      ${fishStars(fish)}
      <p class="muted">${time} · ${season}</p>
      ${entry ? `<p>${words.best(entry.best, entry.n)} · ${words.first(esc(entry.first))}</p>` : ''}
    </div></li>`
}

const filter = (name: string, label: string, values: readonly (string | number)[]) => `<label>
  <span>${label}</span><select name="${name}"><option value="all">${words.all}</option>
  ${values.map((value) => `<option value="${value}">${typeof value === 'number' ? words.starLabel(value) : value}</option>`).join('')}
  </select></label>`

/** Mount once per open; on save changes update rows without moving focus or resetting filters. */
export function mountFishJournal(root: Element) {
  if (!root.querySelector('[data-fish-count]')) {
    root.innerHTML = `<p class="muted fish-count" data-fish-count></p>
      <div class="fish-filters">
        ${filter('stars', words.stars, STARS)}
        ${filter('season', words.season, SEASONS)}
        ${filter('time', words.time, TIMES)}
      </div>
      <p class="muted fish-results" role="status" data-fish-results></p>
      <ul class="fishing-species" aria-label="${words.journal}"></ul>`
    root.querySelector('.fish-filters')!.addEventListener('change', () => renderJournal(root))
  }
  renderJournal(root)
}

function renderJournal(root: Element) {
  const journal = loadJournal()
  const value = (name: string) => root.querySelector<HTMLSelectElement>(`select[name="${name}"]`)!.value
  const stars = value('stars'), season = value('season'), time = value('time')
  const visible = FISH.filter((fish) => (stars === 'all' || Number(stars) === fish.stars)
    && (season === 'all' || fish.seasons.some((s) => s === season))
    && (time === 'all' || fish.time.some((t) => t === time)))
  root.querySelector('[data-fish-count]')!.textContent = words.count(FISH.filter((fish) => journal[fish.id]).length, FISH.length)
  const results = root.querySelector('[data-fish-results]')!
  const summary = visible.length ? words.results(visible.length) : words.noMatches
  if (results.textContent !== summary) results.textContent = summary
  root.querySelector('.fishing-species')!.innerHTML = visible.map((fish) => journalItem(fish, journal[fish.id])).join('')
}
