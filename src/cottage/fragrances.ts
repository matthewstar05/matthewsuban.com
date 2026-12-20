import './fragrances.css'
import bottles from '../../roadmap/64-owned-bottles.json'
import details from './fragranceDetails.json'
import { bottleLooks } from './bottleLooks'
import { fetchFragranceOverrides, httpsUrl, readDraft, restoreDraft, saveFragranceOverride, watchCottageAdmin, type FragranceOverride, type FragranceOverrides } from '../shared/cottageConfig'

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

// ------------------------------------------------------------------ Matthew's layer (task 77)
// The sourced details stay as they are; his saved overrides (rating, rank, review, price, size, concentration, year)
// sit on top. `fragrances` always holds the result, so sorting, filters and the 3D cabinet all read the same values.
const sourced = new Map(fragrances.map(fragrance => [fragrance.id, { details: fragrance.details, mine: fragrance.mine }]))
let overrides: FragranceOverrides = {}
const overrideListeners = new Set<() => void>()

function withOverride(base: Details | undefined, o: FragranceOverride | undefined): Details | undefined {
  if (!o) return base
  const out: Details = { ...(base ?? { sourceUrl: '', sourceChecked: '' }) }
  if (o.year !== undefined) out.year = o.year
  if (o.concentration) out.concentration = o.concentration
  if (o.clearPrice) delete out.msrp
  else if (o.msrp) {
    const price = { ...base?.msrp, ...o.msrp }
    if (price.amount !== undefined) {
      out.msrp = { amount: price.amount, currency: price.currency ?? 'USD', size: price.size ?? '', checked: price.checked ?? '' }
      if (price.sourceUrl) out.msrp.sourceUrl = price.sourceUrl
    }
  }
  return out
}
function withMine(base: PersonalFragranceNotes | undefined, o: FragranceOverride | undefined): PersonalFragranceNotes | undefined {
  if (!o || (o.rating === undefined && o.rank === undefined && !o.notes)) return base
  const out: PersonalFragranceNotes = { ...base }
  if (o.rating !== undefined) out.rating = o.rating
  if (o.rank !== undefined) out.rank = o.rank
  if (o.notes) out.notes = o.notes
  return out
}
function applyOverrides(next: FragranceOverrides) {
  overrides = next
  for (const fragrance of fragrances) {
    const base = sourced.get(fragrance.id)!, o = next[String(fragrance.id)]
    fragrance.details = withOverride(base.details, o)
    fragrance.mine = withMine(base.mine, o)
  }
  for (const fn of overrideListeners) fn()
}

const concentrationsNow = () => [...new Set(fragrances.flatMap(({ details }) => details?.concentration ?? []))].sort()
const priceText = (price: Price) => {
  const amount = Intl.NumberFormat('en-US', { style: 'currency', currency: price.currency, maximumFractionDigits: 2 }).format(price.amount)
  return price.size ? `${amount} · ${price.size.replaceAll(' ', '\u00a0')}` : amount
}

function ratingDots(value: number) {
  const score = Math.min(10, Math.max(0, value))
  const dots = Array.from({ length: 10 }, (_, i) => {
    const style = score >= i + 1 ? 'full' : score >= i + 0.5 ? 'half' : 'empty'
    return `<i data-fill="${style}"></i>`
  }).join('')
  return `<span class="fragrance-rating" role="img" aria-label="${score} out of 10">${dots}</span>`
}

// Bottles with rebuilt high-detail close-up prototypes (task 121). Kept here as IDs so the hero module stays lazy.
const PROTOTYPE_BOTTLE_IDS = new Set([53400, 67370, 52802])

function describe(fragrance: Fragrance, admin = false, notice = '', showPreview = false) {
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
  const previewBtn = showPreview
    ? `<button class="fragrance-preview-btn${PROTOTYPE_BOTTLE_IDS.has(fragrance.id) ? ' is-proto' : ''}" type="button" data-preview-bottle="${fragrance.id}">${PROTOTYPE_BOTTLE_IDS.has(fragrance.id) ? 'inspect in 3d · new glass prototype' : 'inspect in 3d'}</button>`
    : ''
  return `<header class="fragrance-title">
    <img src="${escape(fragrance.photoUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">
    <div><p>${escape(fragrance.house)}</p><h2>${escape(fragrance.name)}</h2>${profile ? `<p>${escape(profile)}</p>` : ''}</div>
  </header>
  ${previewBtn}
  <div class="fragrance-my-take"><h3>my take</h3>
    ${admin ? '<button class="fragrance-edit" type="button" data-edit-bottle>Edit bottle</button>' : ''}
    ${mine?.rating !== undefined ? `<p>${ratingDots(mine.rating)}</p>` : ''}
    ${mine?.rank !== undefined ? `<p>#${mine.rank} of ${fragrances.length}</p>` : ''}
    ${mine?.notes ? `<p class="fragrance-handwriting">${escape(mine.notes)}</p>`
      : mine?.rating === undefined && mine?.rank === undefined ? '<p>Matthew hasn’t rated this one yet.</p>' : ''}
    ${admin ? `<p class="fragrance-status" role="status" aria-live="polite">${escape(notice)}</p>` : ''}
  </div>
  <h3>Fragrance notes</h3>${noteList || '<p>Notes are pending verification.</p>'}
  <h3>US list price</h3><p>${msrp ? escape(priceText(msrp)) : escape(msrpNote ?? 'Price pending verification.')}</p>
  ${msrp && priceSource ? `<p class="fragrance-source"><a href="${escape(priceSource)}" target="_blank" rel="noopener">${sharedSource ? 'Scent and price source' : 'Price source'} ↗</a> ${msrp.checked ? `<span>Checked ${escape(msrp.checked)}</span>` : ''}</p>` : ''}
  ${sourceUrl && sourceChecked && !sharedSource && !scentOnFragrantica ? `<p class="fragrance-source"><a href="${escape(sourceUrl)}" target="_blank" rel="noopener">Scent source ↗</a> <span>Checked ${escape(sourceChecked)}</span></p>` : ''}
  ${scentOnFragrantica ? `<p class="fragrance-source"><a href="${escape(fragrance.fragranticaUrl)}" target="_blank" rel="noopener">Scent source: Fragrantica ↗</a>${sourceChecked ? ` <span>Checked ${escape(sourceChecked)}</span>` : ''}</p>
  <p class="fragrance-source"><a href="https://www.fragrantica.com/@starlyfe" target="_blank" rel="noopener">My shelf ↗</a></p>`
    : `<p class="fragrance-source"><a href="${escape(fragrance.fragranticaUrl)}" target="_blank" rel="noopener">On Fragrantica ↗</a> <a href="https://www.fragrantica.com/@starlyfe" target="_blank" rel="noopener">My shelf ↗</a></p>`}
  <p class="fragrance-wip">Bottle models are a work in progress.</p>`
}

/** the admin's form for one bottle, filled with what the page shows now */
function bottleForm(fragrance: Fragrance, saving: boolean, error: string) {
  const { details, mine } = fragrance
  const msrp = details?.msrp
  const edited = overrides[String(fragrance.id)] !== undefined
  const value = (v: string | number | undefined) => v === undefined ? '' : escape(String(v))
  const cleared = overrides[String(fragrance.id)]?.clearPrice === true
  return `<form class="bottle-form" data-bottle-form novalidate aria-labelledby="bottle-form-title">
    <h3 id="bottle-form-title" tabindex="-1">Edit this bottle</h3>
    <fieldset><legend>My take</legend>
      <div class="bottle-row">
        <label>Rating <small>out of 10</small><input name="rating" type="number" min="0" max="10" step="0.5" inputmode="decimal" value="${value(mine?.rating)}" placeholder="—"></label>
        <label>Rank <small>1 = favourite</small><input name="rank" type="number" min="1" max="999" step="1" inputmode="numeric" value="${value(mine?.rank)}" placeholder="—"></label>
      </div>
      <label>Review<textarea name="notes" rows="4" maxlength="2000">${value(mine?.notes)}</textarea></label>
    </fieldset>
    <fieldset><legend>Bottle</legend>
      <div class="bottle-row">
        <label>Concentration<input name="concentration" list="bottle-concentrations" maxlength="60" value="${value(details?.concentration)}"></label>
        <label>Year<input name="year" type="number" min="1700" max="2100" step="1" inputmode="numeric" value="${value(details?.year)}"></label>
      </div>
      <datalist id="bottle-concentrations">${concentrationsNow().map(c => `<option value="${escape(c)}"></option>`).join('')}</datalist>
    </fieldset>
    <fieldset><legend>Price</legend>
      <label class="bottle-check"><input name="clearPrice" type="checkbox"${cleared ? ' checked' : ''}> Show no price</label>
      <div class="bottle-price"${cleared ? ' hidden' : ''}>
        <div class="bottle-row">
          <label>Amount<input name="amount" type="number" min="0" step="0.01" inputmode="decimal" value="${value(msrp?.amount)}"></label>
          <label>Currency<input name="currency" maxlength="3" autocapitalize="characters" value="${value(msrp?.currency ?? 'USD')}"></label>
        </div>
        <label>Bottle size<input name="size" maxlength="40" value="${value(msrp?.size)}" placeholder="100 ml"></label>
        <label>Price source<input name="sourceUrl" type="url" maxlength="500" value="${value(msrp?.sourceUrl)}" placeholder="https://…"></label>
        <label>Checked<input name="checked" type="date" value="${value(msrp?.checked)}"></label>
      </div>
    </fieldset>
    ${error ? `<p class="bottle-error" role="alert" tabindex="-1">${escape(error)}</p>` : ''}
    <div class="bottle-actions">
      <button type="submit"${saving ? ' disabled' : ''}>${saving ? 'Saving…' : 'Save'}</button>
      <button type="button" data-bottle-cancel>Cancel</button>
      ${edited ? `<button type="button" data-bottle-undo${saving ? ' disabled' : ''}>Back to the sourced details</button>` : ''}
    </div>
  </form>`
}

/** Reads the form into an override: only what differs from the sourced details is kept. Returns an error string if a value is out of range. */
function readBottleForm(form: HTMLFormElement, id: number): FragranceOverride | string {
  const field = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value.trim() ?? ''
  const base = sourced.get(id)!
  const o: FragranceOverride = {}
  if (field('rating')) {
    const r = Number(field('rating'))
    if (!Number.isFinite(r) || r < 0 || r > 10 || Math.round(r * 2) !== r * 2) return 'Ratings go from 0 to 10, in halves.'
    o.rating = r
  }
  if (field('rank')) {
    const r = Number(field('rank'))
    if (!Number.isInteger(r) || r < 1 || r > 999) return 'Rank is a whole number from 1.'
    o.rank = r
  }
  if (field('notes')) o.notes = (form.elements.namedItem('notes') as HTMLTextAreaElement).value.trim()
  const concentration = field('concentration')
  if (concentration && concentration !== base.details?.concentration) o.concentration = concentration
  if (field('year')) {
    const y = Number(field('year'))
    if (!Number.isInteger(y) || y < 1700 || y > 2100) return 'Year should be a launch year, like 2019.'
    if (y !== base.details?.year) o.year = y
  }
  if ((form.elements.namedItem('clearPrice') as HTMLInputElement).checked) o.clearPrice = true
  else if (field('amount')) {
    const amount = Number(field('amount'))
    if (!Number.isFinite(amount) || amount < 0 || amount > 100000) return 'The price should be a plain amount, like 135.'
    const currency = (field('currency') || 'USD').toUpperCase()
    if (!/^[A-Z]{3}$/.test(currency)) return 'Currency is a three-letter code, like USD.'
    const sourceUrl = field('sourceUrl')
    if (sourceUrl && !httpsUrl(sourceUrl)) return 'The price source has to be an https link.'
    const checked = field('checked')
    if (checked && !/^\d{4}-\d{2}-\d{2}$/.test(checked)) return 'Checked should be a date.'
    const was = base.details?.msrp
    const same = was && was.amount === amount && was.currency === currency && was.size === field('size')
      && (was.sourceUrl ?? '') === sourceUrl && was.checked === checked
    if (!same) o.msrp = { amount, currency, size: field('size'), ...(sourceUrl ? { sourceUrl } : {}), ...(checked ? { checked } : {}) }
  } else if (base.details?.msrp) return 'Give a price, or tick “Show no price”.'
  return o
}

type CatalogOptions = {
  standalone?: boolean
  selectedId?: number
  onSelect?: (id: number) => void
  onHover?: (id: number | null) => void
  onPreview?: (id: number, opener: HTMLElement) => void
  onClose?: () => void
}
type Tab = 'detail' | 'collection'
const sheetHeights = ['peek', 'half', 'full'] as const

export function mountFragranceCatalog(root: HTMLElement, options: CatalogOptions = {}) {
  let selected = byId.get(options.selectedId ?? 0)?.id ?? fragrances[0].id
  const standalone = options.standalone === true
  root.innerHTML = `<section class="fragrance-catalog${standalone ? ' fragrance-catalog-standalone' : ''}" aria-label="Fragrance collection" data-sheet="half">
    <div class="fragrance-nav">
      <nav role="tablist" aria-label="Collection panels">
        <button id="fragrance-detail-tab" type="button" role="tab" aria-controls="fragrance-detail-panel" data-tab="detail">This bottle</button>
        <button id="fragrance-collection-tab" type="button" role="tab" aria-controls="fragrance-collection-panel" data-tab="collection">Collection · ${fragrances.length}</button>
      </nav>
      ${standalone ? '' : '<button class="fragrance-grip" type="button" aria-label="Resize fragrance panel, half height"><span aria-hidden="true">↕</span></button>'}
      ${options.onClose ? '<button class="fragrance-close" type="button" data-close aria-label="Close fragrance cabinet">×</button>' : ''}
    </div>
    <div class="fragrance-panes">
      <article id="fragrance-detail-panel" class="fragrance-detail" role="region" aria-label="Selected fragrance" tabindex="0"></article>
      <section id="fragrance-collection-panel" class="fragrance-list" role="region" aria-label="Browse fragrances">
        <div class="fragrance-list-head"><h2>My collection <small>${fragrances.length} bottles</small></h2></div>
        ${standalone ? '' : '<a class="fragrance-plain-link" href="/cottage/collection/">Browse without 3D ↗</a>'}
        <label class="fragrance-search">Search collection<input type="search" data-search placeholder="Name, house or note"></label>
        <div class="fragrance-filters">
          <label>Price<select data-price><option value="">Any price</option><option value="under">Under $100</option><option value="100">$100–199</option><option value="200">$200–299</option><option value="300">$300 and up</option><option value="pending">Price pending</option></select></label>
          <label>Rating<select data-rating><option value="">Any rating</option><option value="8">8 and up</option><option value="6">6 and up</option><option value="unrated">Unrated</option></select></label>
          <label>Concentration<select data-concentration><option value="">Any</option>${concentrationsNow().map(value => `<option>${escape(value)}</option>`).join('')}</select></label>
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
  // the admin's editor (task 77)
  let admin = false
  let editing: number | null = null
  let saving = false
  let formError = ''
  let notice = ''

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

  let drawnForm: number | null = null
  function renderDetail() {
    const fragrance = byId.get(selected)!
    // an error or a save re-renders the form: what was typed stays
    const draft = editing !== null && drawnForm === editing ? readDraft(detail.querySelector('[data-bottle-form]')) : null
    detail.innerHTML = editing === selected
      ? `${describe(fragrance, false, '', !!options.onPreview && !standalone).split('<div class="fragrance-my-take">')[0]}${bottleForm(fragrance, saving, formError)}`
      : describe(fragrance, admin, notice, !!options.onPreview && !standalone)
    drawnForm = editing === selected ? editing : null
    const form = detail.querySelector<HTMLFormElement>('[data-bottle-form]')
    restoreDraft(form, draft)
    if (form) form.querySelector<HTMLElement>('.bottle-price')!.hidden = (form.elements.namedItem('clearPrice') as HTMLInputElement).checked
  }
  function select(id: number, scroll = true) {
    const fragrance = byId.get(id)
    if (!fragrance) return
    if (id !== selected) { editing = null; formError = ''; notice = '' }
    selected = id
    renderDetail()
    detail.scrollTop = 0
    markSelection(scroll)
    options.onSelect?.(id)
  }
  function refreshConcentrations() {
    const keep = concentration.value
    concentration.innerHTML = `<option value="">Any</option>${concentrationsNow().map(value => `<option>${escape(value)}</option>`).join('')}`
    concentration.value = concentrationsNow().includes(keep) ? keep : ''
  }
  function openEditor() {
    editing = selected
    formError = notice = ''
    // on a phone the cabinet's sheet opens all the way, so the form has room
    if (compact.matches && !standalone) resizeSheet(sheetHeights.length - 1)
    renderDetail()
    detail.querySelector<HTMLInputElement>('[name="rating"]')?.focus()
  }
  function closeEditor(message = '') {
    editing = null
    formError = ''
    notice = message
    renderDetail()
    detail.querySelector<HTMLElement>('[data-edit-bottle]')?.focus()
  }
  async function store(id: number, override: FragranceOverride | null, message: string) {
    saving = true
    formError = ''
    renderDetail()
    // the buttons are disabled while it saves: the form's heading holds the focus
    detail.querySelector<HTMLElement>('#bottle-form-title')?.focus()
    try {
      applyOverrides(await saveFragranceOverride(id, override))
      saving = false
      closeEditor(message)
    } catch (err) {
      saving = false
      formError = err instanceof Error ? err.message : 'Could not save.'
      renderDetail()
      detail.querySelector<HTMLElement>('.bottle-error')?.focus()
    }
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
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-id], [data-tab], [data-close], [data-reset], [data-edit-bottle], [data-bottle-cancel], [data-bottle-undo], [data-preview-bottle]')
    if (!target) return
    if (target.hasAttribute('data-preview-bottle')) {
      options.onPreview?.(Number(target.dataset.previewBottle), target)
      return
    }
    if (target.hasAttribute('data-edit-bottle')) { if (admin) openEditor(); return }
    if (target.hasAttribute('data-bottle-cancel')) { closeEditor(); return }
    if (target.hasAttribute('data-bottle-undo')) {
      if (admin && !saving) void store(selected, null, 'Back to the sourced details.')
      return
    }
    if (target.dataset.id) {
      chooseTab('detail')
      select(Number(target.dataset.id))
      if (compact.matches) detail.focus({ preventScroll: true })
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
      if (editing !== null) return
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
  detail.onsubmit = event => {
    const form = (event.target as HTMLElement).closest<HTMLFormElement>('[data-bottle-form]')
    if (!form) return
    event.preventDefault()
    if (!admin || saving || editing === null) return
    const read = readBottleForm(form, editing)
    if (typeof read === 'string') {
      formError = read
      renderDetail()
      detail.querySelector<HTMLElement>('.bottle-error')?.focus()
      return
    }
    void store(editing, Object.keys(read).length ? read : null, 'Saved.')
  }
  detail.onchange = event => {
    const box = event.target as HTMLInputElement
    if (box.name === 'clearPrice') detail.querySelector<HTMLElement>('.bottle-price')!.hidden = box.checked
  }
  detail.onkeydown = event => {
    // Escape in the editor cancels the edit (the cottage leaves it to the form)
    if (event.key === 'Escape' && editing !== null && (event.target as HTMLElement).closest('[data-bottle-form]')) {
      event.preventDefault()
      closeEditor()
    }
  }
  const redraw = () => {
    refreshConcentrations()
    showList()
    if (editing === null) renderDetail()
  }
  overrideListeners.add(redraw)
  void fetchFragranceOverrides().then(saved => { if (saved && root.isConnected) applyOverrides(saved) })
  // the cottage already loads auth for its menu; the plain collection page only does if someone has signed in here
  const stopAdmin = watchCottageAdmin(isAdmin => {
    admin = isAdmin
    if (!admin) editing = null
    renderDetail()
  }, !standalone)
  showList()
  select(selected, false)
  chooseTab(standalone ? 'collection' : 'detail')
  return {
    destroy() { overrideListeners.delete(redraw); stopAdmin(); root.replaceChildren() },
    select(id: number) { chooseTab('detail'); select(id) },
    get selectedId() { return selected },
  }
}
