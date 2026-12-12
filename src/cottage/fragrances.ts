import './fragrances.css'
import bottles from '../../roadmap/64-owned-bottles.json'
import details from './fragranceDetails.json'
import { bottleLooks } from './bottleLooks'

type Notes = { top?: string[]; heart?: string[]; base?: string[]; flat?: string[] }
type Price = { amount: number; currency: string; size: string; checked: string; sourceUrl?: string }
type Details = {
  year?: number
  concentration?: string
  notes?: Notes
  msrp?: Price
  /** why a bottle has no US list price (not sold in the US, or only priced abroad): shown in place of the price */
  msrpNote?: string
  sourceUrl: string
  sourceChecked: string
}

const verified: Record<string, Details | undefined> = details
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]!))

export interface PersonalFragranceNotes {
  rating?: number
  rank?: number
  notes?: string
}

export interface Fragrance {
  id: number
  order: number
  name: string
  house: string
  fragranticaUrl: string
  photoUrl: string
  details?: Details
  mine?: PersonalFragranceNotes
}

// Add your ratings out of 10, ranks and personal notes under the Fragrantica IDs in your owned list.
const myFragranceNotes: Readonly<Record<number, PersonalFragranceNotes | undefined>> = {}

// The owned list has "House Name" as one string and the house only as a URL slug ("Penhaligon-s"). Split the house off
// the front of the name, spelled as the brand spells it; if the two don't line up, fall back to the slug's words.
const plain = (text: string) => text.normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase()
function splitHouse(display: string, slug: string) {
  const words = display.split(' '), want = plain(slug)
  for (let i = 1; i < words.length; i++) {
    if (plain(words.slice(0, i).join(' ')) === want) return { house: words.slice(0, i).join(' '), name: words.slice(i).join(' ') }
  }
  const [house, ...rest] = display.split(' | ')
  return rest.length ? { house, name: rest.join(' | ') } : { house: slug.replaceAll('-', ' '), name: display }
}

export const fragrances: Fragrance[] = bottles.bottles.map(bottle => ({
  id: bottle.fragranticaId,
  order: bottle.order,
  ...splitHouse(bottle.display, bottle.houseSlug),
  fragranticaUrl: bottle.fragranticaUrl,
  photoUrl: bottle.photoUrl,
  details: verified[String(bottle.fragranticaId)],
  mine: myFragranceNotes[bottle.fragranticaId],
}))

const byId = new Map(fragrances.map(fragrance => [fragrance.id, fragrance]))
const concentrations = [...new Set(fragrances.flatMap(({ details }) => details?.concentration ?? []))].sort()
const priceText = (price: Price) =>
  `${Intl.NumberFormat('en-US', { style: 'currency', currency: price.currency, maximumFractionDigits: 2 }).format(price.amount)} · ${price.size.replaceAll(' ', '\u00a0')}`

function ratingDots(value: number) {
  const score = Math.min(10, Math.max(0, value))
  const dots = Array.from({ length: 10 }, (_, i) => {
    const style = score >= i + 1 ? 'full' : score >= i + 0.5 ? 'half' : 'empty'
    return `<i data-fill="${style}"></i>`
  }).join('')
  return `<span class="fragrance-rating" aria-label="${score} out of 10">${dots}</span>`
}

function describe(fragrance: Fragrance) {
  const { concentration, year, notes, msrp, msrpNote, sourceUrl, sourceChecked } = fragrance.details ?? {}
  const mine = fragrance.mine
  const profile = [year, concentration].filter(Boolean).join(' · ')
  const priceSource = msrp?.sourceUrl ?? sourceUrl
  const sharedSource = !!msrp && !!sourceUrl && priceSource === sourceUrl && msrp.checked === sourceChecked
  // when the notes came from Fragrantica itself, its link below says so rather than appearing twice
  const scentOnFragrantica = sourceUrl === fragrance.fragranticaUrl
  const tiers = [['Top', notes?.top], ['Heart', notes?.heart], ['Base', notes?.base], ['Notes', notes?.flat]] as const
  const noteList = tiers.filter(([, items]) => items?.length).map(([name, items]) =>
    `<div class="fragrance-notes"><strong>${name}</strong><ul>${items!.map(note => `<li>${escape(note)}</li>`).join('')}</ul></div>`).join('')
  return `<header class="fragrance-title">
    <img src="${escape(fragrance.photoUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">
    <div><p>${escape(fragrance.house)}</p><h2>${escape(fragrance.name)}</h2>${profile ? `<p>${escape(profile)}</p>` : ''}</div>
  </header>
  <div class="fragrance-my-take"><h3>my take</h3>
    ${mine?.rating !== undefined ? `<p>${ratingDots(mine.rating)}</p>` : ''}
    ${mine?.rank !== undefined ? `<p>#${mine.rank} of ${fragrances.length}</p>` : ''}
    ${mine?.notes ? `<p class="fragrance-handwriting">${escape(mine.notes)}</p>`
      : mine?.rating === undefined && mine?.rank === undefined ? '<p>Matthew hasn’t rated this one yet.</p>' : ''}
  </div>
  <h3>Fragrance notes</h3>${noteList || '<p>Notes are pending verification.</p>'}
  <h3>US list price</h3><p>${msrp ? escape(priceText(msrp)) : escape(msrpNote ?? 'Price pending verification.')}</p>
  ${msrp && priceSource ? `<p class="fragrance-source"><a href="${escape(priceSource)}" target="_blank" rel="noopener">${sharedSource ? 'Scent and price source' : 'Price source'} ↗</a> <span>Checked ${escape(msrp.checked)}</span></p>` : ''}
  ${sourceUrl && sourceChecked && !sharedSource && !scentOnFragrantica ? `<p class="fragrance-source"><a href="${escape(sourceUrl)}" target="_blank" rel="noopener">Scent source ↗</a> <span>Checked ${escape(sourceChecked)}</span></p>` : ''}
  ${scentOnFragrantica ? `<p class="fragrance-source"><a href="${escape(fragrance.fragranticaUrl)}" target="_blank" rel="noopener">Scent source: Fragrantica ↗</a>${sourceChecked ? ` <span>Checked ${escape(sourceChecked)}</span>` : ''}</p>
  <p class="fragrance-source"><a href="https://www.fragrantica.com/@starlyfe" target="_blank" rel="noopener">My shelf ↗</a></p>`
    : `<p class="fragrance-source"><a href="${escape(fragrance.fragranticaUrl)}" target="_blank" rel="noopener">On Fragrantica ↗</a> <a href="https://www.fragrantica.com/@starlyfe" target="_blank" rel="noopener">My shelf ↗</a></p>`}
  <p class="fragrance-wip">Bottle models are a work in progress.</p>`
}

type CatalogOptions = {
  standalone?: boolean
  selectedId?: number
  onSelect?: (id: number) => void
  onHover?: (id: number | null) => void
  onClose?: () => void
}
type Tab = 'detail' | 'collection'
const sheetHeights = ['peek', 'half', 'full'] as const

export function mountFragranceCatalog(root: HTMLElement, options: CatalogOptions = {}) {
  let selected = byId.get(options.selectedId ?? 0)?.id ?? fragrances[0].id
  const standalone = options.standalone === true
  root.innerHTML = `<section class="fragrance-catalog${standalone ? ' fragrance-catalog-standalone' : ''}" aria-label="Fragrance collection" data-sheet="half">
    <div class="fragrance-nav">
      ${standalone ? '' : '<button class="fragrance-grip" type="button" aria-label="Resize fragrance panel, half height"></button>'}
      <nav role="tablist" aria-label="Collection panels">
        <button id="fragrance-detail-tab" type="button" role="tab" aria-controls="fragrance-detail-panel" data-tab="detail">This bottle</button>
        <button id="fragrance-collection-tab" type="button" role="tab" aria-controls="fragrance-collection-panel" data-tab="collection">Collection · ${fragrances.length}</button>
      </nav>
      ${options.onClose ? '<button class="fragrance-close" type="button" data-close aria-label="Close fragrance cabinet">×</button>' : ''}
    </div>
    <div class="fragrance-panes">
      <article id="fragrance-detail-panel" class="fragrance-detail" role="region" aria-label="Selected fragrance" tabindex="-1"></article>
      <section id="fragrance-collection-panel" class="fragrance-list" role="region" aria-label="Browse fragrances">
        <div class="fragrance-list-head"><h2>My collection <small>${fragrances.length} bottles</small></h2></div>
        ${standalone ? '' : '<a class="fragrance-plain-link" href="/cottage/collection/">Browse without 3D ↗</a>'}
        <label class="fragrance-search">Search collection<input type="search" data-search placeholder="Name, house or note"></label>
        <div class="fragrance-filters">
          <label>Price<select data-price><option value="">Any price</option><option value="under">Under $100</option><option value="100">$100–199</option><option value="200">$200–299</option><option value="300">$300 and up</option><option value="pending">Price pending</option></select></label>
          <label>Rating<select data-rating><option value="">Any rating</option><option value="8">8 and up</option><option value="6">6 and up</option><option value="unrated">Unrated</option></select></label>
          <label>Concentration<select data-concentration><option value="">Any</option>${concentrations.map(value => `<option>${escape(value)}</option>`).join('')}</select></label>
          <label>Sort<select data-sort><option value="rank">My ranking</option><option value="rating">Highest rating</option><option value="lower">Lowest price</option><option value="higher">Highest price</option><option value="house">House</option><option value="newest">Newest</option></select></label>
        </div>
        <ul role="listbox" aria-label="Owned fragrances" tabindex="0"></ul>
        <p class="fragrance-empty" hidden>No bottles match. <button type="button" data-reset>Clear filters</button></p>
      </section>
    </div>
  </section>`
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  const catalog = $('.fragrance-catalog'), detail = $('.fragrance-detail'), list = $<HTMLUListElement>('[role="listbox"]')
  const search = $<HTMLInputElement>('[data-search]')
  const price = $<HTMLSelectElement>('[data-price]'), rating = $<HTMLSelectElement>('[data-rating]'), sort = $<HTMLSelectElement>('[data-sort]')
  const concentration = $<HTMLSelectElement>('[data-concentration]')
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-tab]'))
  const grip = root.querySelector<HTMLButtonElement>('.fragrance-grip')
  const compact = matchMedia('(max-width: 850px)')
  let height = 1
  let shown: Fragrance[] = []

  function matchesPrice(fragrance: Fragrance) {
    const amount = fragrance.details?.msrp?.amount
    if (!price.value) return true
    if (price.value === 'pending') return amount === undefined
    if (amount === undefined) return false
    if (price.value === 'under') return amount < 100
    const lower = Number(price.value)
    return amount >= lower && (lower === 300 || amount < lower + 100)
  }
  function compare(a: Fragrance, b: Fragrance) {
    const byHouse = a.house.localeCompare(b.house) || a.name.localeCompare(b.name)
    const low = a.details?.msrp?.amount, high = b.details?.msrp?.amount
    if (sort.value === 'house') return byHouse
    if (sort.value === 'rating') return (b.mine?.rating ?? -1) - (a.mine?.rating ?? -1) || byHouse
    if (sort.value === 'lower') return (low ?? Infinity) - (high ?? Infinity) || byHouse
    if (sort.value === 'higher') return (high ?? -1) - (low ?? -1) || byHouse
    if (sort.value === 'newest') return (b.details?.year ?? 0) - (a.details?.year ?? 0) || byHouse
    return (a.mine?.rank ?? Infinity) - (b.mine?.rank ?? Infinity) || byHouse
  }

  function markSelection(scroll = false) {
    const old = list.querySelector('[aria-selected="true"]')
    const current = list.querySelector<HTMLElement>(`[data-id="${selected}"]`)
    if (old !== current) old?.setAttribute('aria-selected', 'false')
    if (current) {
      current.setAttribute('aria-selected', 'true')
      list.setAttribute('aria-activedescendant', current.id)
      if (scroll) current.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    } else list.removeAttribute('aria-activedescendant')
  }

  function showList() {
    const term = search.value.trim().toLocaleLowerCase()
    shown = fragrances.filter(fragrance => {
      const words = [fragrance.name, fragrance.house, ...Object.values(fragrance.details?.notes ?? {}).flat()].join(' ')
      const value = fragrance.mine?.rating
      const matchesRating = !rating.value || (rating.value === 'unrated' ? value === undefined : (value ?? -1) >= Number(rating.value))
      const matchesConcentration = !concentration.value || fragrance.details?.concentration === concentration.value
      return words.toLocaleLowerCase().includes(term) && matchesPrice(fragrance) && matchesRating && matchesConcentration
    }).sort(compare)
    list.innerHTML = shown.map(fragrance => {
      const look = bottleLooks[fragrance.id]
      const { rating, rank } = fragrance.mine ?? {}
      return `<li role="option" aria-selected="false" id="fragrance-${fragrance.id}" data-id="${fragrance.id}">
        <i class="fragrance-swatch" style="--bottle-glass:${look?.[1] ?? '#b47769'};--bottle-cap:${look?.[2] ?? '#65485b'}" aria-hidden="true"></i>
        <span><strong>${escape(fragrance.name)}</strong>
        <small><span class="fragrance-house">${escape(fragrance.house)}</span>${fragrance.details?.msrp ? ` · ${escape(priceText(fragrance.details.msrp))}` : ''}${rank === undefined ? '' : ` · #${rank}`}</small>
        ${rating === undefined ? '' : ratingDots(rating)}</span>
      </li>`
    }).join('')
    $('.fragrance-empty').hidden = shown.length > 0
    markSelection()
  }

  function select(id: number, scroll = true) {
    const fragrance = byId.get(id)
    if (!fragrance) return
    selected = id
    detail.innerHTML = describe(fragrance)
    detail.scrollTop = 0
    markSelection(scroll)
    options.onSelect?.(id)
  }
  function resizeSheet(index: number) {
    height = Math.max(0, Math.min(sheetHeights.length - 1, index))
    catalog.dataset.sheet = sheetHeights[height]
    grip?.setAttribute('aria-label', `Resize fragrance panel, ${sheetHeights[height]} height`)
  }
  function chooseTab(tab: Tab) {
    catalog.dataset.activeTab = tab
    for (const button of tabs) {
      const active = button.dataset.tab === tab
      button.setAttribute('aria-selected', String(active))
      button.tabIndex = active ? 0 : -1
    }
    if (tab === 'collection' && height === 0) resizeSheet(1)
  }

  catalog.onclick = event => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-id], [data-tab], [data-close], [data-reset]')
    if (!target) return
    if (target.dataset.id) {
      select(Number(target.dataset.id))
      chooseTab('detail')
      if (compact.matches) {
        if (!standalone) resizeSheet(0)
        detail.focus()
      }
      return
    }
    if (target.dataset.tab) { chooseTab(target.dataset.tab as Tab); return }
    if (target.hasAttribute('data-close')) options.onClose?.()
    if (target.hasAttribute('data-reset')) { search.value = price.value = rating.value = concentration.value = ''; showList(); search.focus() }
  }
  $('.fragrance-nav nav').onkeydown = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const other = tabs.find(button => button.dataset.tab !== catalog.dataset.activeTab)!
    chooseTab(other.dataset.tab as Tab)
    other.focus()
  }
  if (grip) {
    let startY = 0
    grip.onpointerdown = event => {
      startY = event.clientY
      grip.setPointerCapture(event.pointerId)
    }
    grip.onpointerup = event => {
      const distance = event.clientY - startY
      if (Math.abs(distance) >= 24) resizeSheet(height + (distance < 0 ? 1 : -1))
      else resizeSheet((height + 1) % sheetHeights.length)
    }
    grip.onclick = event => { if (event.detail === 0) resizeSheet((height + 1) % sheetHeights.length) }
    let touchX = 0, touchY = 0
    detail.ontouchstart = event => { touchX = event.touches[0].clientX; touchY = event.touches[0].clientY }
    detail.ontouchend = event => {
      const touch = event.changedTouches[0]
      const distance = touch.clientX - touchX
      if (height !== 0 || Math.abs(distance) < 44 || Math.abs(distance) < Math.abs(touch.clientY - touchY)) return
      const current = fragrances.findIndex(item => item.id === selected)
      const next = (current + (distance < 0 ? 1 : -1) + fragrances.length) % fragrances.length
      select(fragrances[next].id)
    }
  }
  list.onpointerover = event => {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id
    options.onHover?.(id ? Number(id) : null)
  }
  list.onpointerleave = () => options.onHover?.(null)
  list.onkeydown = event => {
    const current = shown.findIndex(fragrance => fragrance.id === selected)
    const move = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    const index = move ? Math.min(shown.length - 1, Math.max(0, current + move))
      : event.key === 'Home' ? 0 : event.key === 'End' ? shown.length - 1 : -1
    if (index >= 0 && shown[index]) { event.preventDefault(); select(shown[index].id) }
  }
  search.oninput = showList
  price.onchange = rating.onchange = sort.onchange = concentration.onchange = showList
  showList()
  select(selected, false)
  chooseTab(standalone ? 'collection' : 'detail')
  return { destroy() { root.replaceChildren() }, select, get selectedId() { return selected } }
}
