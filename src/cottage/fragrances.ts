import './fragrances.css'
import bottles from '../../roadmap/64-owned-bottles.json'
import details from './fragranceDetails.json'

type Notes = { top?: string[]; heart?: string[]; base?: string[]; flat?: string[] }
type Price = { amount: number; currency: string; size: string; checked: string }
type Details = {
  year?: number
  concentration?: string
  notes?: Notes
  msrp?: Price
  sourceUrl: string
  sourceChecked: string
}

const verified: Record<string, Details | undefined> = details
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]!))

export interface Fragrance {
  id: number
  order: number
  name: string
  house: string
  fragranticaUrl: string
  photoUrl: string
  details?: Details
  mine?: { rating?: number; rank?: number; notes?: string }
}

export const fragrances: Fragrance[] = bottles.bottles.map(bottle => ({
  id: bottle.fragranticaId,
  order: bottle.order,
  name: bottle.display,
  house: bottle.houseSlug.replaceAll('-', ' '),
  fragranticaUrl: bottle.fragranticaUrl,
  photoUrl: bottle.photoUrl,
  details: verified[String(bottle.fragranticaId)],
}))

const byId = new Map(fragrances.map(fragrance => [fragrance.id, fragrance]))
const priceText = (price: Price) =>
  `${Intl.NumberFormat('en-US', { style: 'currency', currency: price.currency, maximumFractionDigits: 2 }).format(price.amount)} · ${price.size}`

function describe(fragrance: Fragrance) {
  const { concentration, year, notes, msrp, sourceUrl, sourceChecked } = fragrance.details ?? {}
  const mine = fragrance.mine
  const profile = [year, concentration].filter(Boolean).join(' · ')
  const tiers = [['Top', notes?.top], ['Heart', notes?.heart], ['Base', notes?.base], ['Notes', notes?.flat]] as const
  const noteList = tiers.filter(([, items]) => items?.length).map(([name, items]) =>
    `<div class="fragrance-notes"><strong>${name}</strong><ul>${items!.map(note => `<li>${escape(note)}</li>`).join('')}</ul></div>`).join('')
  return `<header class="fragrance-title">
    <img src="${escape(fragrance.photoUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">
    <div><p>${escape(fragrance.house)}</p><h2>${escape(fragrance.name)}</h2>${profile ? `<p>${escape(profile)}</p>` : ''}</div>
  </header>
  <div class="fragrance-my-take"><h3>my take</h3>
    ${mine?.rating !== undefined ? `<p>${mine.rating}/10</p>` : ''}
    ${mine?.rank !== undefined ? `<p>#${mine.rank} of ${fragrances.length}</p>` : ''}
    <p>${mine?.notes ? escape(mine.notes) : 'Matthew hasn’t rated this one yet.'}</p>
  </div>
  <h3>Fragrance notes</h3>${noteList || '<p>Notes are pending verification.</p>'}
  <h3>US list price</h3><p>${msrp ? escape(priceText(msrp)) : 'Price pending verification.'}</p>
  ${sourceUrl && sourceChecked ? `<p class="fragrance-source"><a href="${escape(sourceUrl)}" target="_blank" rel="noopener">Brand details ↗</a> <span>Checked ${escape(sourceChecked)}</span></p>` : ''}
  <p class="fragrance-source"><a href="${escape(fragrance.fragranticaUrl)}" target="_blank" rel="noopener">On Fragrantica ↗</a> <a href="https://www.fragrantica.com/@starlyfe" target="_blank" rel="noopener">My shelf ↗</a></p>
  <p class="fragrance-wip">Bottle models are a work in progress.</p>`
}

type CatalogOptions = {
  selectedId?: number
  onSelect?: (id: number) => void
  onHover?: (id: number | null) => void
  onClose?: () => void
}
type Tab = 'detail' | 'collection'

export function mountFragranceCatalog(root: HTMLElement, options: CatalogOptions = {}) {
  let selected = byId.get(options.selectedId ?? 0)?.id ?? fragrances[0].id
  root.innerHTML = `<section class="fragrance-catalog" aria-label="Fragrance collection" data-active-tab="detail">
    <div class="fragrance-nav">
      <nav role="tablist" aria-label="Collection panels">
        <button role="tab" aria-selected="true" data-tab="detail">This bottle</button>
        <button role="tab" aria-selected="false" data-tab="collection">Collection · ${fragrances.length}</button>
      </nav>
      <button class="fragrance-close" type="button" data-close aria-label="Close fragrance cabinet">×</button>
    </div>
    <div class="fragrance-panes">
      <article class="fragrance-detail" role="region" aria-label="Selected fragrance"></article>
      <section class="fragrance-list" role="region" aria-label="Browse fragrances">
        <div class="fragrance-list-head"><h2>My collection <small>${fragrances.length} bottles</small></h2></div>
        <label class="fragrance-search">Search collection<input type="search" data-search placeholder="Name, house or note"></label>
        <div class="fragrance-filters">
          <label>Price<select data-price><option value="">Any price</option><option value="under">Under $100</option><option value="100">$100–199</option><option value="200">$200–299</option><option value="300">$300 and up</option><option value="pending">Price pending</option></select></label>
          <label>Rating<select data-rating><option value="">Any rating</option><option value="8">8 and up</option><option value="6">6 and up</option><option value="unrated">Unrated</option></select></label>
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
      return words.toLocaleLowerCase().includes(term) && matchesPrice(fragrance) && matchesRating
    }).sort(compare)
    list.innerHTML = shown.map(fragrance => `<li role="option" aria-selected="false" id="fragrance-${fragrance.id}" data-id="${fragrance.id}">
      <i aria-hidden="true"></i><span><strong>${escape(fragrance.name)}</strong>
      <small>${escape(fragrance.house)}${fragrance.details?.msrp ? ` · ${escape(priceText(fragrance.details.msrp))}` : ''}</small></span>
    </li>`).join('')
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
  function chooseTab(tab: Tab) {
    catalog.dataset.activeTab = tab
    root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(button =>
      button.setAttribute('aria-selected', String(button.dataset.tab === tab)))
  }

  catalog.onclick = event => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-id], [data-tab], [data-close], [data-reset]')
    if (!target) return
    if (target.dataset.id) { select(Number(target.dataset.id)); chooseTab('detail'); return }
    if (target.dataset.tab) { chooseTab(target.dataset.tab as Tab); return }
    if (target.hasAttribute('data-close')) options.onClose?.()
    if (target.hasAttribute('data-reset')) { search.value = price.value = rating.value = ''; showList() }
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
  price.onchange = rating.onchange = sort.onchange = showList
  showList()
  select(selected, false)
  return { destroy() { root.replaceChildren() }, select, get selectedId() { return selected } }
}
