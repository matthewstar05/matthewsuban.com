import './tackleShack.css'
import { fishingWords as words } from '../content'
import {
  ECONOMY,
  ROD_IDS,
  SHOP_ITEMS,
  equippedRodId,
  fishSaleQuote,
  pearlExchangeStatus,
  rodConfig,
  type FishSaleQuote,
  type InventoryFish,
  type RodId,
  type Save,
  type ShopItem,
} from '../shared/economy'
import { SAVE_REJECTED_EVENT, act, canEarnStarlights, getSave } from '../shared/save'
import { PEARL_ICON_SVG, STARLIGHT_ICON_SVG, emitCurrencyEarned } from '../shared/currencyCounter'
import { fishArt, fishStars, mountFishJournal } from './fish'
import { rodPreviews } from './rodPreview'
import { FISH, FISH_BY_ID, STARS, type Fish } from './species'

export type ShackTab = 'inventory' | 'shop' | 'journal' | 'stats'

type SortMode = 'newest' | 'oldest' | 'highPrice' | 'lowPrice' | 'biggest' | 'stars' | 'name'
type StateFilter = 'all' | 'unlocked' | 'locked' | 'bonus'

interface PendingConfirm {
  title: string
  body: string
  confirmLabel: string
  run: (origin?: DOMRect) => void
}

interface Options {
  onVisibility?: (open: boolean) => void
  low?: boolean
  reducedMotion?: () => boolean
}

const TABS: readonly ShackTab[] = ['inventory', 'shop', 'journal', 'stats']
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const PEARL_SVG = `<svg class="tackle-pearl-icon" viewBox="0 0 24 24" aria-hidden="true">
  <defs><radialGradient id="pearl-g" cx="35%" cy="32%" r="65%">
    <stop offset="0%" stop-color="#fffdf8"/><stop offset="55%" stop-color="#f2e6f0"/><stop offset="100%" stop-color="#c3b4d0"/>
  </radialGradient></defs>
  <circle cx="12" cy="12" r="9.5" fill="url(#pearl-g)" stroke="#9e8dae" stroke-width="1.2"/>
  <ellipse cx="9" cy="8.5" rx="3" ry="1.8" transform="rotate(-24 9 8.5)" fill="#fff" opacity="0.88"/>
</svg>`

const fmtMult = (m: number) => `${Number(m.toFixed(2))}×`
const hasMarketBonus = (q: FishSaleQuote) => q.timeMultiplier > 1 || q.seasonMultiplier > 1

/** Fishing home base (Inventory · Shop · Journal · Stats). */
export class TackleShack {
  private opener?: HTMLElement
  private tab: ShackTab = 'inventory'
  private sort: SortMode = 'newest'
  private filterStars = 'all'
  private filterSpecies = 'all'
  private filterState: StateFilter = 'all'
  private selectedBulkSpecies = ''
  private selectedBulkUnder = '4'
  private openBreakdownId: string | null = null
  private exchangeQty = 1
  private confirm: PendingConfirm | null = null
  private confirmOpenerSelector: string | null = null
  private notice = ''
  private themeObserver: MutationObserver | null = null
  private onSaveChanged = () => this.refreshFromSave()
  private onVisibilityChange = () => {
    if (!this.isOpen) return
    if (document.hidden) rodPreviews.stop()
    else this.syncPreviews()
  }
  private onSaveRejected = (e: Event) => {
    const detail = (e as CustomEvent<{ message?: string }>).detail
    if (this.isOpen && detail?.message) {
      this.notice = detail.message
      this.updateStatus()
    }
  }

  constructor(private root: HTMLElement, private options: Options = {}) {
    root.classList.add('tackle-shack-root')
    root.addEventListener('click', (e) => this.onClick(e))
    root.addEventListener('input', (e) => this.onInput(e))
    root.addEventListener('change', (e) => this.onChange(e))
    root.addEventListener('keydown', (e) => this.onKey(e))
    addEventListener('island-save-changed', this.onSaveChanged)
    addEventListener(SAVE_REJECTED_EVENT, this.onSaveRejected)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
  }

  get isOpen() { return !!this.root.querySelector('[role="dialog"]') }

  open(opener?: HTMLElement, tab: ShackTab = 'inventory') {
    this.opener = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : undefined)
    this.tab = tab
    this.confirm = null
    this.notice = ''
    this.openBreakdownId = null
    if (!this.themeObserver && typeof MutationObserver !== 'undefined') {
      this.themeObserver = new MutationObserver(() => {
        if (this.isOpen) this.syncPreviews()
      })
      this.themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-phase'] })
    }
    this.render()
    this.options.onVisibility?.(true)
    this.focusActiveTab()
  }

  close(restore = true) {
    if (!this.isOpen) return
    rodPreviews.stop()
    this.themeObserver?.disconnect()
    this.themeObserver = null
    this.confirm = null
    this.openBreakdownId = null
    this.notice = ''
    this.root.replaceChildren()
    this.options.onVisibility?.(false)
    if (restore) this.opener?.focus?.({ preventScroll: true })
  }

  escape(): boolean {
    if (!this.isOpen) return false
    if (this.confirm) {
      const sel = this.confirmOpenerSelector
      this.confirm = null
      this.confirmOpenerSelector = null
      this.renderConfirm(sel)
      return true
    }
    if (this.openBreakdownId) {
      const id = this.openBreakdownId
      this.openBreakdownId = null
      this.render()
      this.root.querySelector<HTMLElement>(`[data-action="breakdown"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true })
      return true
    }
    this.close()
    return true
  }

  dispose() {
    removeEventListener('island-save-changed', this.onSaveChanged)
    removeEventListener(SAVE_REJECTED_EVENT, this.onSaveRejected)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.close(false)
    rodPreviews.dispose()
  }

  private syncPreviews() {
    const panel = this.root.querySelector<HTMLElement>('[data-panel]')
    if (!panel) { rodPreviews.stop(); return }
    const reduced = this.options.reducedMotion?.() ?? document.body.classList.contains('reduce-motion')
    rodPreviews.sync(panel, {
      low: Boolean(this.options.low),
      reducedMotion: reduced,
      night: document.body.classList.contains('night'),
      sunset: document.body.dataset.phase === 'sunset',
    })
  }

  private refreshFromSave() {
    if (!this.isOpen) return
    this.updateHeader(getSave())
    if (this.tab === 'journal') {
      const box = this.root.querySelector('[data-journal-box]')
      if (box) mountFishJournal(box)
      return
    }
    const panel = this.root.querySelector<HTMLElement>('[data-panel]')
    const scrollTop = panel?.scrollTop ?? 0
    this.render({ preservePanelScroll: scrollTop, skipFocus: true })
  }

  private focusActiveTab() {
    this.root.querySelector<HTMLButtonElement>(`[role="tab"][data-shack-tab="${this.tab}"]`)?.focus({ preventScroll: true })
  }

  private updateStatus() {
    const el = this.root.querySelector<HTMLElement>('[data-status]')
    if (el) el.textContent = this.notice
  }

  private onKey(e: KeyboardEvent) {
    if (!this.isOpen) return
    if (e.key === 'Escape') {
      if (this.escape()) { e.preventDefault(); e.stopPropagation() }
      return
    }
    if (e.target instanceof HTMLButtonElement && e.target.matches('[role="tab"]') && !this.confirm) {
      const tabs = [...this.root.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
      const idx = tabs.indexOf(e.target)
      let nextIdx = -1
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length
      else if (e.key === 'Home') nextIdx = 0
      else if (e.key === 'End') nextIdx = tabs.length - 1
      if (nextIdx >= 0) {
        e.preventDefault()
        this.tab = tabs[nextIdx].dataset.shackTab as ShackTab
        this.openBreakdownId = null
        this.notice = ''
        this.render({ preservePanelScroll: 0 })
        this.focusActiveTab()
        return
      }
    }
    if (e.key === 'Tab') {
      const scope = this.root.querySelector<HTMLElement>('[role="alertdialog"]')
        ?? this.root.querySelector<HTMLElement>('[role="dialog"]')
      if (!scope) return
      const focusable = [...scope.querySelectorAll<HTMLElement>(
        'button:not(:disabled), select:not(:disabled), input:not(:disabled), [tabindex="0"]',
      )].filter((el) => el.offsetParent !== null)
      if (!focusable.length) return
      const first = focusable[0], last = focusable[focusable.length - 1]
      if (e.shiftKey && (document.activeElement === first || !scope.contains(document.activeElement))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !scope.contains(document.activeElement))) {
        e.preventDefault()
        first.focus()
      }
    }
  }

  private exchangeBounds(save: Save) {
    const rate = ECONOMY.pearlExchangeRate
    const maxByPearls = Math.floor(save.wallet.pearls / rate)
    const maxByCap = Math.max(0, ECONOMY.maxCurrency - save.wallet.starlights)
    const max = Math.min(ECONOMY.pearlExchangeMaxBatch, maxByPearls, maxByCap)
    const qty = max === 0 ? 0 : Math.min(max, Math.max(1, Math.trunc(this.exchangeQty || 1)))
    return { rate, max, qty }
  }

  private syncExchangeDom(save: Save, source?: 'range' | 'number' | 'stepper', rawValue?: string) {
    const box = this.root.querySelector<HTMLElement>('[data-exchange-box]')
    if (!box) return
    const { rate, max } = this.exchangeBounds(save)
    const qty = max === 0 ? 0 : Math.min(max, Math.max(1, Math.trunc(this.exchangeQty || 1)))
    const cost = qty * rate
    const pearlsAfter = Math.max(0, save.wallet.pearls - cost)
    const starlightsAfter = Math.min(ECONOMY.maxCurrency, save.wallet.starlights + qty)

    const rangeEl = box.querySelector<HTMLInputElement>('[data-exchange-input="range"]')
    if (rangeEl && source !== 'range') rangeEl.value = String(max > 0 ? qty : 0)
    const numEl = box.querySelector<HTMLInputElement>('[data-exchange-input="number"]')
    if (numEl && source !== 'number') numEl.value = String(qty)
    else if (numEl && rawValue !== undefined && rawValue === '') { /* let user finish typing */ }

    const spendEl = box.querySelector<HTMLElement>('[data-exchange-spend]')
    if (spendEl) spendEl.textContent = words.exchange.previewSpend(cost)
    const getEl = box.querySelector<HTMLElement>('[data-exchange-get]')
    if (getEl) getEl.textContent = words.exchange.previewGet(qty)
    const afterEl = box.querySelector<HTMLElement>('[data-exchange-after]')
    if (afterEl) afterEl.textContent = words.exchange.previewAfter(pearlsAfter, starlightsAfter)

    const decBtn = box.querySelector<HTMLButtonElement>('[data-action="exchangeStep"][data-step="dec"]')
    if (decBtn) decBtn.disabled = max === 0 || qty <= 1
    const incBtn = box.querySelector<HTMLButtonElement>('[data-action="exchangeStep"][data-step="inc"]')
    if (incBtn) incBtn.disabled = max === 0 || qty >= max
    const maxBtn = box.querySelector<HTMLButtonElement>('[data-action="exchangeStep"][data-step="max"]')
    if (maxBtn) maxBtn.disabled = max === 0 || qty >= max
    const submitBtn = box.querySelector<HTMLButtonElement>('[data-action="exchange"]')
    if (submitBtn) {
      submitBtn.disabled = max === 0 || qty < 1
      submitBtn.textContent = words.exchange.action(qty)
    }
  }

  private onInput(e: Event) {
    const el = e.target as HTMLInputElement
    const kind = el.dataset.exchangeInput
    if (kind !== 'range' && kind !== 'number') return
    const save = getSave()
    const { max } = this.exchangeBounds(save)
    if (max === 0) return
    if (el.value === '') return
    const parsed = Number(el.value)
    if (!Number.isFinite(parsed)) return
    this.exchangeQty = Math.min(max, Math.max(1, Math.trunc(parsed)))
    this.syncExchangeDom(save, kind, el.value)
  }

  private onChange(e: Event) {
    const el = e.target as HTMLInputElement | HTMLSelectElement
    if (el.dataset.exchangeInput) {
      const save = getSave()
      const { max } = this.exchangeBounds(save)
      const parsed = Number(el.value)
      this.exchangeQty = max === 0 ? 0 : Math.min(max, Math.max(1, Number.isFinite(parsed) ? Math.trunc(parsed) : 1))
      this.syncExchangeDom(save, 'stepper')
      return
    }
    const filter = el.dataset.filter
    if (!filter) return
    if (filter === 'sort') this.sort = el.value as SortMode
    else if (filter === 'stars') this.filterStars = el.value
    else if (filter === 'species') this.filterSpecies = el.value
    else if (filter === 'state') this.filterState = el.value as StateFilter
    else if (filter === 'bulkSpecies') this.selectedBulkSpecies = el.value
    else if (filter === 'bulkUnder') this.selectedBulkUnder = el.value
    this.render({ skipFocus: true, refocusSelector: `[data-filter="${filter}"]` })
  }

  private onClick(e: Event) {
    const target = e.target as HTMLElement
    if (target.classList.contains('tackle-backdrop') && !this.confirm) {
      this.close()
      return
    }
    if (target.classList.contains('tackle-confirm-backdrop')) {
      const sel = this.confirmOpenerSelector
      this.confirm = null
      this.confirmOpenerSelector = null
      this.renderConfirm(sel)
      return
    }
    const btn = target.closest<HTMLButtonElement>('button')
    if (!btn) return

    if (btn.dataset.close !== undefined) { this.close(); return }
    if (btn.dataset.shackTab) {
      const next = btn.dataset.shackTab as ShackTab
      if (next !== this.tab) {
        this.tab = next
        this.openBreakdownId = null
        this.notice = ''
        this.render({ preservePanelScroll: 0 })
      }
      this.focusActiveTab()
      return
    }
    if (btn.dataset.confirmChoice === 'cancel') {
      const sel = this.confirmOpenerSelector
      this.confirm = null
      this.confirmOpenerSelector = null
      this.renderConfirm(sel)
      return
    }
    if (btn.dataset.confirmChoice === 'yes') {
      const origin = btn.getBoundingClientRect()
      const run = this.confirm?.run
      this.confirm = null
      this.confirmOpenerSelector = null
      this.renderConfirm()
      run?.(origin)
      return
    }

    const action = btn.dataset.action
    if (!action) return
    this.notice = ''

    if (action === 'breakdown') {
      const id = btn.dataset.id ?? null
      this.openBreakdownId = this.openBreakdownId === id ? null : id
      this.render({
        preservePanelScroll: this.root.querySelector<HTMLElement>('[data-panel]')?.scrollTop ?? 0,
        skipFocus: true,
        refocusSelector: id ? `[data-action="breakdown"][data-id="${CSS.escape(id)}"]` : undefined,
      })
      return
    }

    if (action === 'lock') {
      const id = btn.dataset.id
      if (!id) return
      const res = act({ type: 'lockFish', itemId: id, locked: btn.dataset.locked === 'true' })
      if (!res.ok) this.notice = res.message
      this.render({
        preservePanelScroll: this.root.querySelector<HTMLElement>('[data-panel]')?.scrollTop ?? 0,
        skipFocus: true,
        refocusSelector: `[data-action="lock"][data-id="${CSS.escape(id)}"]`,
      })
      return
    }

    if (action === 'sell') {
      const id = btn.dataset.id
      if (!id) return
      const save = getSave()
      const item = save.fishing.inventory.find((f) => f.id === id)
        ?? (save.fishing.overflow?.id === id ? save.fishing.overflow : undefined)
      if (!item) return
      const fish = FISH_BY_ID[item.fishId]
      const quote = fishSaleQuote(item.fishId, item.size)
      const execute = (confirmRare = false, origin?: DOMRect) => {
        const res = act({ type: 'sell', itemId: item.id, ...(confirmRare ? { confirmRare: true } : {}) })
        if (!res.ok) { this.notice = res.message; this.updateStatus(); return }
        emitCurrencyEarned('pearls', res.delta.pearls ?? quote.price, origin ?? btn.getBoundingClientRect())
        this.openBreakdownId = null
        this.refreshFromSave()
      }
      if (fish && fish.stars >= ECONOMY.rareSaleStars) {
        this.confirmOpenerSelector = `[data-action="sell"][data-id="${CSS.escape(item.id)}"]`
        this.confirm = {
          title: words.confirmRareTitle,
          body: words.confirmRareSingle(fish.name, fish.stars, quote.price),
          confirmLabel: words.sell,
          run: (origin) => execute(true, origin),
        }
        this.renderConfirm()
      } else {
        execute(false, btn.getBoundingClientRect())
      }
      return
    }

    if (action === 'release') {
      const id = btn.dataset.id
      if (!id) return
      const res = act({ type: 'releaseFish', itemId: id })
      if (!res.ok) this.notice = res.message
      this.refreshFromSave()
      return
    }

    if (action === 'sellSpecies') {
      const save = getSave()
      const speciesId = this.selectedBulkSpecies
      const items = save.fishing.inventory.filter((item) => !item.locked && item.fishId === speciesId)
      this.sellBatch(items, btn.getBoundingClientRect())
      return
    }

    if (action === 'sellUnder') {
      const save = getSave()
      const maxStars = Number(this.selectedBulkUnder)
      const items = save.fishing.inventory.filter((item) => {
        if (item.locked) return false
        const fish = FISH_BY_ID[item.fishId]
        return !!fish && fish.stars < maxStars
      })
      this.sellBatch(items, btn.getBoundingClientRect())
      return
    }

    if (action === 'buy') {
      const itemId = btn.dataset.id
      const qty = Number(btn.dataset.qty ?? 1)
      if (!itemId) return
      const res = act({ type: 'buy', itemId, qty })
      if (!res.ok) this.notice = res.message
      else if (SHOP_ITEMS[itemId]?.kind === 'rod') {
        this.notice = words.rodBought(words.rodNames[itemId] ?? itemId)
      }
      const selector = res.ok && SHOP_ITEMS[itemId]?.kind === 'rod'
        ? `[data-action="equip"][data-slot="rod"][data-id="${CSS.escape(itemId)}"]`
        : `[data-action="buy"][data-id="${CSS.escape(itemId)}"][data-qty="${qty}"]:not(:disabled)`
      this.render({
        preservePanelScroll: this.root.querySelector<HTMLElement>('[data-panel]')?.scrollTop ?? 0,
        skipFocus: true,
        refocusSelector: selector,
      })
      if (!this.root.contains(document.activeElement)) this.focusActiveTab()
      return
    }

    if (action === 'exchangeStep') {
      const save = getSave()
      const { max, qty } = this.exchangeBounds(save)
      if (max === 0) return
      const step = btn.dataset.step
      if (step === 'dec') this.exchangeQty = Math.max(1, qty - 1)
      else if (step === 'inc') this.exchangeQty = Math.min(max, qty + 1)
      else if (step === 'max') this.exchangeQty = max
      this.syncExchangeDom(save, 'stepper')
      return
    }

    if (action === 'exchange') {
      const save = getSave()
      const status = pearlExchangeStatus(save)
      if (!status.unlocked) {
        this.notice = words.exchange.lockedDesc
        this.updateStatus()
        return
      }
      const { rate, max, qty } = this.exchangeBounds(save)
      if (max === 0 || qty < 1) {
        this.notice = words.exchange.needMore(rate)
        this.updateStatus()
        return
      }
      const cost = qty * rate
      this.confirmOpenerSelector = '[data-action="exchange"]'
      this.confirm = {
        title: words.exchange.confirmTitle,
        body: words.exchange.confirmBody(cost, qty),
        confirmLabel: words.exchange.confirmAction,
        run: (origin) => {
          const res = act({ type: 'exchangePearls', starlights: qty })
          if (!res.ok) {
            this.notice = res.message
            this.updateStatus()
            return
          }
          emitCurrencyEarned('starlights', qty, origin ?? btn.getBoundingClientRect())
          this.exchangeQty = 1
          this.notice = words.exchange.done(cost, qty)
          this.render({
            preservePanelScroll: this.root.querySelector<HTMLElement>('[data-panel]')?.scrollTop ?? 0,
            skipFocus: true,
            refocusSelector: '[data-action="exchange"]:not(:disabled)',
          })
          if (!this.root.contains(document.activeElement)) this.focusActiveTab()
        },
      }
      this.renderConfirm()
      return
    }

    if (action === 'equip') {
      const slot = btn.dataset.slot as 'bait' | 'rod'
      const itemId = btn.dataset.id
      if (!slot || !itemId) return
      const res = act({ type: 'equip', slot, itemId })
      if (!res.ok) this.notice = res.message
      else if (slot === 'rod') this.notice = words.rodEquipped(words.rodNames[itemId] ?? itemId)
      this.render({
        preservePanelScroll: this.root.querySelector<HTMLElement>('[data-panel]')?.scrollTop ?? 0,
        skipFocus: true,
        refocusSelector: slot === 'rod' ? `[data-action="equip"][data-slot="rod"][data-id="${CSS.escape(itemId)}"]` : undefined,
      })
      if (!this.root.contains(document.activeElement)) this.focusActiveTab()
    }
  }

  private sellBatch(items: InventoryFish[], triggerOrigin?: DOMRect) {
    if (!items.length) return
    const now = Date.now()
    const total = items.reduce((sum, item) => sum + fishSaleQuote(item.fishId, item.size, now).price, 0)
    const hasRare = items.some((item) => (FISH_BY_ID[item.fishId]?.stars ?? 0) >= ECONOMY.rareSaleStars)
    const execute = (confirmRare = false, origin?: DOMRect) => {
      const res = act({
        type: 'sellMany',
        itemIds: items.map((item) => item.id),
        ...(confirmRare ? { confirmRare: true } : {}),
      })
      if (!res.ok) { this.notice = res.message; this.updateStatus(); return }
      emitCurrencyEarned('pearls', res.delta.pearls ?? total, origin ?? triggerOrigin)
      this.openBreakdownId = null
      this.refreshFromSave()
    }
    if (hasRare) {
      this.confirmOpenerSelector = null
      this.confirm = {
        title: words.confirmRareTitle,
        body: words.confirmRareMany(items.length, total),
        confirmLabel: words.sell,
        run: (origin) => execute(true, origin),
      }
      this.renderConfirm()
    } else {
      execute(false, triggerOrigin)
    }
  }

  private equippedBaitLabel(save: Save): string {
    const raw = save.fishing.gear['equipped:bait']
    if (typeof raw !== 'string' || !raw.startsWith('bait:')) return words.baitShort.none
    const id = raw.slice(5)
    const count = save.fishing.gear[raw]
    if (typeof count !== 'number' || count < 1) return words.baitShort.none
    return `${words.baitShort[id] ?? id} (${count})`
  }

  private updateHeader(save: Save) {
    const pearls = this.root.querySelector('[data-pearls]')
    if (pearls) pearls.textContent = words.pearlCount(save.wallet.pearls)
    const rod = this.root.querySelector('[data-equipped-rod]')
    if (rod) {
      const rodId = equippedRodId(save)
      rod.textContent = words.rodHeaderHint(words.rodNames[rodId] ?? rodId)
    }
    const bait = this.root.querySelector('[data-equipped-bait]')
    if (bait) bait.textContent = words.equipHint(this.equippedBaitLabel(save))
  }

  private render(opts: { preservePanelScroll?: number; skipFocus?: boolean; refocusSelector?: string } = {}) {
    const save = getSave()
    const existingPanel = this.root.querySelector<HTMLElement>('[data-panel]')
    const alreadyOpen = !!this.root.querySelector('[role="dialog"]')
    if (!alreadyOpen) {
      this.root.innerHTML = `<div class="tackle-backdrop">
        <section class="tackle-sheet" role="dialog" aria-modal="true" aria-labelledby="tackle-title">
          <header class="tackle-header">
            <div class="tackle-heading">
              <p class="tackle-kicker">${esc(words.tackleKicker)}</p>
              <h2 id="tackle-title">${esc(words.tackleTitle)}</h2>
              <div class="tackle-header-pills">
                <span class="tackle-bait-pill" data-equipped-rod></span>
                <span class="tackle-bait-pill" data-equipped-bait></span>
              </div>
            </div>
            <strong class="tackle-pearls" aria-live="polite">${PEARL_SVG}<span data-pearls></span></strong>
            <button type="button" class="tackle-close" data-close aria-label="${esc(words.closeShack)}">✕</button>
          </header>
          <div class="tackle-tabs" role="tablist" aria-label="${esc(words.tackleTitle)}">
            ${TABS.map((t) => `<button type="button" role="tab" id="tackle-tab-${t}" data-shack-tab="${t}" aria-controls="tackle-panel-${t}">${esc(words.tabs[t])}</button>`).join('')}
          </div>
          <main class="tackle-panel" role="tabpanel" data-panel></main>
          <p class="tackle-status" role="status" aria-live="polite" data-status></p>
          <div data-confirm-slot></div>
        </section>
      </div>`
    }

    this.updateHeader(save)
    for (const btn of this.root.querySelectorAll<HTMLButtonElement>('[role="tab"]')) {
      const active = btn.dataset.shackTab === this.tab
      btn.setAttribute('aria-selected', String(active))
      btn.tabIndex = active ? 0 : -1
    }

    const panel = existingPanel ?? this.root.querySelector<HTMLElement>('[data-panel]')!
    panel.id = `tackle-panel-${this.tab}`
    panel.setAttribute('aria-labelledby', `tackle-tab-${this.tab}`)

    if (this.tab === 'inventory') panel.innerHTML = this.renderInventory(save)
    else if (this.tab === 'shop') panel.innerHTML = this.renderShop(save)
    else if (this.tab === 'journal') {
      panel.innerHTML = `<div data-journal-box></div>`
      mountFishJournal(panel.querySelector('[data-journal-box]')!)
    } else {
      panel.innerHTML = this.renderStats(save)
    }

    this.updateStatus()
    this.renderConfirm()
    this.syncPreviews()

    if (opts.preservePanelScroll !== undefined) panel.scrollTop = opts.preservePanelScroll
    if (opts.refocusSelector) {
      this.root.querySelector<HTMLElement>(opts.refocusSelector)?.focus({ preventScroll: true })
    } else if (!opts.skipFocus && !alreadyOpen) {
      this.focusActiveTab()
    }
  }

  private renderConfirm(restoreSelector?: string | null) {
    const slot = this.root.querySelector<HTMLElement>('[data-confirm-slot]')
    if (!slot) return
    if (!this.confirm) {
      slot.replaceChildren()
      if (restoreSelector) {
        this.root.querySelector<HTMLElement>(restoreSelector)?.focus({ preventScroll: true })
      }
      return
    }
    slot.innerHTML = `<div class="tackle-confirm-backdrop">
      <div class="tackle-confirm" role="alertdialog" aria-modal="true" aria-labelledby="tackle-confirm-title">
        <h3 id="tackle-confirm-title">${esc(this.confirm.title)}</h3>
        <p>${esc(this.confirm.body)}</p>
        <div class="tackle-confirm-actions">
          <button type="button" class="tackle-btn" data-confirm-choice="cancel">${esc(words.cancel)}</button>
          <button type="button" class="tackle-btn accent" data-confirm-choice="yes">${esc(this.confirm.confirmLabel)}</button>
        </div>
      </div>
    </div>`
    slot.querySelector<HTMLButtonElement>('[data-confirm-choice="cancel"]')?.focus({ preventScroll: true })
  }

  private breakdownText(q: FishSaleQuote): string {
    const parts = [
      `base ${q.base}`,
      `× ${fmtMult(q.sizeMultiplier)} (${words.sizeBonus(q.sizeMultiplier)})`,
    ]
    if (q.timeMultiplier > 1 && q.timeLabel) parts.push(`× ${fmtMult(q.timeMultiplier)} (${words.timeBonus(q.timeLabel)})`)
    if (q.seasonMultiplier > 1) parts.push(`× ${fmtMult(q.seasonMultiplier)} (${words.seasonBonus})`)
    return `${parts.join(' ')} = ${words.pearlCount(q.price)}`
  }

  private breakdownHtml(fish: Fish, q: FishSaleQuote): string {
    return `<strong>${esc(fish.name)}</strong>: ${esc(this.breakdownText(q))}`
  }

  private renderInventory(save: Save): string {
    const now = Date.now()
    const inv = save.fishing.inventory
    const sampleQuote = fishSaleQuote('minnow', 5, now)
    const enriched = inv
      .map((item) => {
        const fish = FISH_BY_ID[item.fishId]
        if (!fish) return null
        return { item, fish, quote: fishSaleQuote(item.fishId, item.size, now) }
      })
      .filter((row): row is { item: InventoryFish; fish: Fish; quote: FishSaleQuote } => row !== null)

    const speciesInBag = new Map<string, { fish: Fish; unlockedCount: number; unlockedPearls: number; totalCount: number }>()
    for (const row of enriched) {
      const prev = speciesInBag.get(row.fish.id) ?? { fish: row.fish, unlockedCount: 0, unlockedPearls: 0, totalCount: 0 }
      prev.totalCount++
      if (!row.item.locked) {
        prev.unlockedCount++
        prev.unlockedPearls += row.quote.price
      }
      speciesInBag.set(row.fish.id, prev)
    }

    if (this.filterSpecies !== 'all' && !speciesInBag.has(this.filterSpecies)) this.filterSpecies = 'all'
    const speciesOptions = [...speciesInBag.values()].sort((a, b) => a.fish.name.localeCompare(b.fish.name))
    const unlockedSpecies = speciesOptions.filter((s) => s.unlockedCount > 0)
    if (!unlockedSpecies.some((s) => s.fish.id === this.selectedBulkSpecies)) {
      this.selectedBulkSpecies = unlockedSpecies[0]?.fish.id ?? ''
    }

    const underThreshold = Number(this.selectedBulkUnder)
    const underItems = enriched.filter((r) => !r.item.locked && r.fish.stars < underThreshold)
    const underPearls = underItems.reduce((sum, r) => sum + r.quote.price, 0)
    const selectedSp = unlockedSpecies.find((s) => s.fish.id === this.selectedBulkSpecies)

    const filtered = enriched.filter(({ item, fish, quote }) => {
      if (this.filterStars !== 'all' && fish.stars !== Number(this.filterStars)) return false
      if (this.filterSpecies !== 'all' && fish.id !== this.filterSpecies) return false
      if (this.filterState === 'locked' && !item.locked) return false
      if (this.filterState === 'unlocked' && item.locked) return false
      if (this.filterState === 'bonus' && !hasMarketBonus(quote)) return false
      return true
    })

    filtered.sort((a, b) => {
      switch (this.sort) {
        case 'oldest': return a.item.caughtAt - b.item.caughtAt
        case 'highPrice': return b.quote.price - a.quote.price || b.fish.stars - a.fish.stars
        case 'lowPrice': return a.quote.price - b.quote.price || a.fish.stars - b.fish.stars
        case 'biggest': return b.item.size - a.item.size
        case 'stars': return b.fish.stars - a.fish.stars || b.quote.price - a.quote.price
        case 'name': return a.fish.name.localeCompare(b.fish.name)
        default: return b.item.caughtAt - a.item.caughtAt
      }
    })

    const overflow = save.fishing.overflow
    const overflowFish = overflow ? FISH_BY_ID[overflow.fishId] : undefined
    const overflowHtml = overflow && overflowFish ? (() => {
      const q = fishSaleQuote(overflow.fishId, overflow.size, now)
      return `<div class="tackle-overflow">
        <h3>${esc(words.overflowTitle)}</h3>
        <p>${esc(words.overflowNote)}</p>
        <div class="tackle-overflow-row">
          <div class="fish-pic">${fishArt(overflowFish)}</div>
          <div>
            <strong>${esc(overflowFish.name)}</strong> ${fishStars(overflowFish)}
            <p>${esc(words.size(overflow.size))} · ${esc(words.pearlCount(q.price))}</p>
          </div>
        </div>
        <div class="tackle-overflow-actions">
          <button type="button" class="tackle-btn accent" data-action="sell" data-id="${esc(overflow.id)}">${esc(words.sellNow)} (${q.price})</button>
          <button type="button" class="tackle-btn" data-action="release" data-id="${esc(overflow.id)}">${esc(words.release)}</button>
        </div>
      </div>`
    })() : ''

    const bulkHtml = unlockedSpecies.length ? `<div class="tackle-bulk">
      <div class="tackle-bulk-group">
        <label>${esc(words.bulkSpecies)}
          <select class="tackle-select" data-filter="bulkSpecies">
            ${unlockedSpecies.map((s) => `<option value="${esc(s.fish.id)}"${s.fish.id === this.selectedBulkSpecies ? ' selected' : ''}>${esc(s.fish.name)} (${s.unlockedCount} · ${s.unlockedPearls})</option>`).join('')}
          </select>
        </label>
        <button type="button" class="tackle-btn small" data-action="sellSpecies"${selectedSp ? '' : ' disabled'}>${selectedSp ? esc(words.sellSpeciesAction(selectedSp.unlockedCount, selectedSp.unlockedPearls)) : esc(words.sell)}</button>
      </div>
      <div class="tackle-bulk-group">
        <label>${esc(words.bulkUnder)}
          <select class="tackle-select" data-filter="bulkUnder">
            ${[3, 4, 5, 6].map((st) => `<option value="${st}"${underThreshold === st ? ' selected' : ''}>${esc(words.sellUnderOption(st))}</option>`).join('')}
          </select>
        </label>
        <button type="button" class="tackle-btn small" data-action="sellUnder"${underItems.length ? '' : ' disabled'}>${esc(words.sellSpeciesAction(underItems.length, underPearls))}</button>
      </div>
    </div>` : ''

    const cards = filtered.map(({ item, fish, quote }) => {
      const breakdownOpen = this.openBreakdownId === item.id
      const bdId = `bd-${esc(item.id)}`
      const badges = [
        item.locked ? `<span class="tackle-badge locked">${esc(words.lockedBadge)}</span>` : '',
        quote.timeMultiplier > 1 && quote.timeLabel ? `<span class="tackle-badge bonus">${esc(words.timeBonus(quote.timeLabel))}</span>` : '',
        quote.seasonMultiplier > 1 ? `<span class="tackle-badge bonus">${esc(words.seasonBonus)}</span>` : '',
      ].filter(Boolean).join('')
      return `<article class="tackle-fish${item.locked ? ' is-locked' : ''}">
        <div class="tackle-fish-main">
          <div class="fish-pic">${fishArt(fish)}</div>
          <div class="tackle-fish-info">
            <div class="tackle-fish-title"><h3>${esc(fish.name)}</h3>${fishStars(fish)}</div>
            <div class="tackle-fish-meta">
              <span>${esc(words.size(item.size))}</span>
              <button type="button" class="tackle-price-btn" data-action="breakdown" data-id="${esc(item.id)}" aria-expanded="${breakdownOpen}" aria-controls="${bdId}" title="${esc(this.breakdownText(quote))}" aria-label="${esc(`${words.pearlCount(quote.price)} — ${words.priceBreakdownLabel}`)}">${esc(words.pearlCount(quote.price))} <span aria-hidden="true">ⓘ</span></button>
            </div>
            ${badges ? `<div class="tackle-badges">${badges}</div>` : ''}
          </div>
          <div class="tackle-fish-actions">
            <button type="button" class="tackle-btn small" data-action="lock" data-id="${esc(item.id)}" data-locked="${!item.locked}" aria-pressed="${Boolean(item.locked)}">${esc(item.locked ? words.unlock : words.lock)}</button>
            <button type="button" class="tackle-btn small primary" data-action="sell" data-id="${esc(item.id)}"${item.locked ? ' disabled' : ''}>${esc(words.sell)}</button>
          </div>
        </div>
        ${breakdownOpen ? `<div class="tackle-breakdown" id="${bdId}">${this.breakdownHtml(fish, quote)}</div>` : ''}
      </article>`
    }).join('')

    const activeRod = equippedRodId(save)
    const ownedRods = ROD_IDS.filter((id) => id === 'starter' || save.fishing.gear[id] === true)
    const rodStripHtml = `<section class="tackle-rod-strip" aria-label="${esc(words.rodGearTitle)}">
      <div class="tackle-rod-preview compact" data-rod-theme="${esc(activeRod.replace(':', '-'))}">
        <canvas class="tackle-rod-canvas" data-rod-preview="${esc(activeRod)}" data-compact="true" width="160" height="114" aria-hidden="true"></canvas>
      </div>
      <div class="tackle-rod-strip-info">
        <div class="tackle-rod-strip-head">
          <span class="tackle-kicker">${esc(words.rodGearTitle)}</span>
          <strong>${esc(words.rodNames[activeRod] ?? activeRod)}</strong>
          <span class="tackle-badge">${esc(words.bobberBadge(words.bobberNames[activeRod] ?? activeRod))}</span>
        </div>
        ${this.rodStatsHtml(activeRod)}
        <div class="tackle-rod-switcher">
          ${ownedRods.length > 1
            ? ownedRods.map((id) => `<button type="button" class="tackle-btn small${id === activeRod ? ' primary' : ''}" data-action="equip" data-slot="rod" data-id="${esc(id)}" aria-pressed="${id === activeRod}">${esc(words.rodNames[id] ?? id)}</button>`).join('')
            : `<span class="muted">${esc(words.rodMoreInShop)}</span>`}
        </div>
      </div>
    </section>`

    return `<div class="tackle-market">
        <strong>${esc(words.marketBanner(sampleQuote.marketTime, sampleQuote.marketSeason))}</strong>
        <span>${esc(words.bagCount(inv.length, ECONOMY.inventoryCap))}</span>
        <span class="muted">${esc(words.marketHint)}</span>
      </div>
      ${rodStripHtml}
      ${overflowHtml}
      <div class="tackle-toolbar">
        <label>${esc(words.sort)}
          <select class="tackle-select" data-filter="sort">
            ${(Object.keys(words.sortOptions) as SortMode[]).map((k) => `<option value="${k}"${this.sort === k ? ' selected' : ''}>${esc(words.sortOptions[k])}</option>`).join('')}
          </select>
        </label>
        <label>${esc(words.filterStars)}
          <select class="tackle-select" data-filter="stars">
            <option value="all"${this.filterStars === 'all' ? ' selected' : ''}>${esc(words.filterAll)}</option>
            ${STARS.map((st) => `<option value="${st}"${this.filterStars === String(st) ? ' selected' : ''}>${esc(words.starLabel(st))}</option>`).join('')}
          </select>
        </label>
        <label>${esc(words.filterSpecies)}
          <select class="tackle-select" data-filter="species">
            <option value="all"${this.filterSpecies === 'all' ? ' selected' : ''}>${esc(words.filterAll)}</option>
            ${speciesOptions.map((s) => `<option value="${esc(s.fish.id)}"${this.filterSpecies === s.fish.id ? ' selected' : ''}>${esc(s.fish.name)} (${s.totalCount})</option>`).join('')}
          </select>
        </label>
        <label>${esc(words.filterState)}
          <select class="tackle-select" data-filter="state">
            <option value="all"${this.filterState === 'all' ? ' selected' : ''}>${esc(words.filterAll)}</option>
            <option value="unlocked"${this.filterState === 'unlocked' ? ' selected' : ''}>${esc(words.filterUnlocked)}</option>
            <option value="locked"${this.filterState === 'locked' ? ' selected' : ''}>${esc(words.filterLocked)}</option>
            <option value="bonus"${this.filterState === 'bonus' ? ' selected' : ''}>${esc(words.filterBonus)}</option>
          </select>
        </label>
      </div>
      ${bulkHtml}
      ${cards ? `<div class="tackle-list">${cards}</div>` : `<p class="tackle-empty">${esc(inv.length ? words.emptyFiltered : words.emptyInventory)}</p>`}`
  }

  private rodStatsHtml(id: RodId): string {
    const cfg = rodConfig(id)
    const chips: string[] = []
    if (cfg.wait < 1) chips.push(`<span class="tackle-badge bonus">${esc(words.rodWaitStat(cfg.wait))}</span>`)
    if (cfg.zoneBonus > 0) chips.push(`<span class="tackle-badge bonus">${esc(words.rodBandStat(cfg.zoneBonus))}</span>`)
    if (cfg.reelGain > 1) chips.push(`<span class="tackle-badge bonus">${esc(words.rodReelStat(cfg.reelGain))}</span>`)
    const odds = words.rodOddsStat(cfg.rarity)
    if (odds) chips.push(`<span class="tackle-badge limited">${esc(odds)}</span>`)
    return chips.length ? `<div class="tackle-badges">${chips.join('')}</div>` : ''
  }

  private renderShop(save: Save): string {
    const items = Object.values(SHOP_ITEMS)
    const equippedBait = typeof save.fishing.gear['equipped:bait'] === 'string' ? save.fishing.gear['equipped:bait'] : 'none'
    const equippedBaitValid = equippedBait === 'none'
      || (typeof save.fishing.gear[equippedBait] === 'number' && (save.fishing.gear[equippedBait] as number) > 0)
    const activeBait = equippedBaitValid ? equippedBait : 'none'
    const equippedRod = equippedRodId(save)

    const baitItems = items.filter((item) => item.kind === 'bait')
    const rodItems = items.filter((item) => item.kind === 'rod')
    const cosmeticItems = items.filter((item) => item.kind === 'cosmetic')

    const plainBaitHtml = `<article class="tackle-item${activeBait === 'none' ? ' is-equipped' : ''}">
      <div class="tackle-item-head">
        <div>
          <h3>${esc(words.plainBaitName)}</h3>
          <p>${esc(words.plainBaitDesc)}</p>
        </div>
        <span class="tackle-item-price">${esc(words.freeUnlimited)}</span>
      </div>
      <div class="tackle-item-foot">
        <div class="tackle-badges">${activeBait === 'none' ? `<span class="tackle-badge equipped">${esc(words.equipped)}</span>` : ''}</div>
        <div class="tackle-item-actions">
          ${activeBait === 'none' ? '' : `<button type="button" class="tackle-btn small" data-action="equip" data-slot="bait" data-id="none">${esc(words.equip)}</button>`}
        </div>
      </div>
    </article>`

    const baitCard = (item: ShopItem) => {
      const meta = words.shopItems[item.id] ?? { name: item.id, desc: '' }
      const owned = typeof save.fishing.gear[item.id] === 'number' ? save.fishing.gear[item.id] as number : 0
      const max = item.maxOwned ?? 99
      const isEquipped = activeBait === item.id
      const canBuy1 = save.wallet.pearls >= item.price && owned + 1 <= max
      const canBuy5 = save.wallet.pearls >= item.price * 5 && owned + 5 <= max
      return `<article class="tackle-item${isEquipped ? ' is-equipped' : ''}">
        <div class="tackle-item-head">
          <div>
            <h3>${esc(meta.name)}</h3>
            <p>${esc(meta.desc)}</p>
          </div>
          <span class="tackle-item-price">${esc(words.pearlCount(item.price))}</span>
        </div>
        <div class="tackle-item-foot">
          <div class="tackle-badges">
            ${owned > 0 ? `<span class="tackle-badge">${esc(words.inBag(owned))}</span>` : ''}
            ${isEquipped ? `<span class="tackle-badge equipped">${esc(words.equipped)}</span>` : ''}
          </div>
          <div class="tackle-item-actions">
            ${owned > 0 && !isEquipped ? `<button type="button" class="tackle-btn small" data-action="equip" data-slot="bait" data-id="${esc(item.id)}">${esc(words.equip)}</button>` : ''}
            <button type="button" class="tackle-btn small primary" data-action="buy" data-id="${esc(item.id)}" data-qty="1"${canBuy1 ? '' : ' disabled'}>${esc(words.buyQty(1, item.price))}</button>
            <button type="button" class="tackle-btn small" data-action="buy" data-id="${esc(item.id)}" data-qty="5"${canBuy5 ? '' : ' disabled'}>${esc(words.buyQty(5, item.price * 5))}</button>
          </div>
        </div>
      </article>`
    }

    const rodShopCard = (id: RodId, item?: ShopItem) => {
      const owned = id === 'starter' || save.fishing.gear[id] === true
      const isEquipped = equippedRod === id
      const name = words.rodNames[id] ?? id
      const desc = id === 'starter' ? words.starterRodDesc : (words.shopItems[id]?.desc ?? '')
      const canBuy = !!item && !owned && save.wallet.pearls >= item.price
      const bobberName = words.bobberNames[id] ?? id
      return `<article class="tackle-item tackle-rod-item${isEquipped ? ' is-equipped' : ''}">
        <div class="tackle-rod-row">
          <div class="tackle-rod-preview" data-rod-theme="${esc(id.replace(':', '-'))}">
            <canvas class="tackle-rod-canvas" data-rod-preview="${esc(id)}" width="216" height="156" aria-hidden="true"></canvas>
          </div>
          <div class="tackle-rod-body">
            <div class="tackle-item-head">
              <div>
                <h3>${esc(name)}</h3>
                <p>${esc(desc)}</p>
              </div>
              <span class="tackle-item-price">${owned || !item ? esc(words.owned) : esc(words.pearlCount(item.price))}</span>
            </div>
            ${this.rodStatsHtml(id)}
            <div class="tackle-item-foot">
              <div class="tackle-badges">
                <span class="tackle-badge">${esc(words.bobberBadge(bobberName))}</span>
                ${item?.limited ? `<span class="tackle-badge limited">${esc(words.limitedBadge)}</span>` : ''}
                ${isEquipped ? `<span class="tackle-badge equipped">${esc(words.equipped)}</span>` : owned && id !== 'starter' ? `<span class="tackle-badge">${esc(words.owned)}</span>` : ''}
              </div>
              <div class="tackle-item-actions">
                ${owned && !isEquipped
                  ? `<button type="button" class="tackle-btn small" data-action="equip" data-slot="rod" data-id="${esc(id)}">${esc(words.equip)}</button>`
                  : !owned && item
                    ? `<button type="button" class="tackle-btn small primary" data-action="buy" data-id="${esc(item.id)}" data-qty="1"${canBuy ? '' : ' disabled'}>${esc(words.buy)}</button>`
                    : ''}
              </div>
            </div>
          </div>
        </div>
      </article>`
    }

    const cosmeticCard = (item: ShopItem) => {
      const meta = words.shopItems[item.id] ?? { name: item.id, desc: '' }
      const owned = save.fishing.gear[item.id] === true
      const canBuy = !owned && save.wallet.pearls >= item.price
      return `<article class="tackle-item">
        <div class="tackle-item-head">
          <div>
            <h3>${esc(meta.name)}</h3>
            <p>${esc(meta.desc)}</p>
          </div>
          <span class="tackle-item-price">${owned ? esc(words.owned) : esc(words.pearlCount(item.price))}</span>
        </div>
        <div class="tackle-item-foot">
          <div class="tackle-badges">
            ${item.limited ? `<span class="tackle-badge limited">${esc(words.limitedBadge)}</span>` : ''}
            ${owned ? `<span class="tackle-badge equipped">${esc(words.owned)}</span>` : ''}
          </div>
          <div class="tackle-item-actions">
            ${owned ? '' : `<button type="button" class="tackle-btn small primary" data-action="buy" data-id="${esc(item.id)}" data-qty="1"${canBuy ? '' : ' disabled'}>${esc(words.buy)}</button>`}
          </div>
        </div>
      </article>`
    }

    const rodsHtml = ROD_IDS.map((id) => rodShopCard(id, id === 'starter' ? undefined : rodItems.find((r) => r.id === id))).join('')
    const cosmeticsHtml = cosmeticItems.length
      ? `<h3 class="tackle-section-title">${esc(words.shopSections.cosmetic)}</h3>
         <div class="tackle-shop-list">${cosmeticItems.map(cosmeticCard).join('')}</div>`
      : ''

    return `<h3 class="tackle-section-title">${esc(words.shopSections.bait)}</h3>
      <div class="tackle-shop-list">${plainBaitHtml}${baitItems.map(baitCard).join('')}</div>
      <h3 class="tackle-section-title">${esc(words.shopSections.rod)}</h3>
      <div class="tackle-shop-list">${rodsHtml}</div>
      ${cosmeticsHtml}
      ${this.renderExchange(save)}`
  }

  private renderExchange(save: Save): string {
    const status = pearlExchangeStatus(save)
    const rate = ECONOMY.pearlExchangeRate
    const progressLabel = status.rodsOnly
      ? words.exchange.progressRods(status.ownedRods, status.totalRods)
      : words.exchange.progressItems(status.ownedLimited, status.totalLimited)
    const progressValue = status.rodsOnly ? status.ownedRods : status.ownedLimited
    const progressTotal = status.rodsOnly ? status.totalRods : status.totalLimited
    const pct = progressTotal > 0 ? Math.min(100, Math.round((progressValue / progressTotal) * 100)) : 0

    if (!status.unlocked || !canEarnStarlights()) {
      return `<h3 class="tackle-section-title">${esc(words.shopSections.exchange)}</h3>
        <article class="tackle-item tackle-exchange is-locked" data-exchange-state="locked">
          <div class="tackle-item-head">
            <div>
              <h3>${esc(words.exchange.title)}</h3>
              <p>${esc(status.unlocked ? words.exchange.guestDesc : words.exchange.lockedDesc)}</p>
            </div>
            <span class="tackle-badge locked">${esc(words.exchange.lockedBadge)}</span>
          </div>
          <div class="tackle-exchange-progress">
            <div class="tackle-exchange-progress-head">
              <strong data-exchange-progress>${esc(progressLabel)}</strong>
              <span class="muted">${esc(words.exchange.ratePill(rate))}</span>
            </div>
            <div class="tackle-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="${progressTotal}" aria-valuenow="${progressValue}" aria-label="${esc(progressLabel)}">
              <span class="tackle-progress-fill" style="width:${pct}%"></span>
            </div>
          </div>
        </article>`
    }

    const { max, qty } = this.exchangeBounds(save)
    this.exchangeQty = max === 0 ? 1 : qty
    const cost = qty * rate
    const pearlsAfter = Math.max(0, save.wallet.pearls - cost)
    const starlightsAfter = Math.min(ECONOMY.maxCurrency, save.wallet.starlights + qty)
    const canStep = max > 0

    return `<h3 class="tackle-section-title">${esc(words.shopSections.exchange)}</h3>
      <article class="tackle-item tackle-exchange is-unlocked" data-exchange-state="unlocked" data-exchange-box>
        <div class="tackle-item-head">
          <div>
            <h3>${esc(words.exchange.title)}</h3>
            <p>${esc(words.exchange.unlockedDesc(rate))}</p>
          </div>
          <span class="tackle-badge bonus">${esc(words.exchange.unlockedBadge)}</span>
        </div>
        <div class="tackle-exchange-meta">
          <span class="tackle-badge">${esc(progressLabel)}</span>
          <span class="tackle-item-price">${esc(words.exchange.ratePill(rate))}</span>
        </div>
        <div class="tackle-exchange-controls">
          <label class="tackle-exchange-label" for="tackle-exchange-qty">${esc(words.exchange.amountLabel)}</label>
          <div class="tackle-stepper">
            <button type="button" class="tackle-btn small" data-action="exchangeStep" data-step="dec" aria-label="${esc(words.exchange.decrease)}"${canStep && qty > 1 ? '' : ' disabled'}>−</button>
            <input id="tackle-exchange-qty" class="tackle-exchange-num" type="number" inputmode="numeric" min="${canStep ? 1 : 0}" max="${max}" step="1" value="${qty}" data-exchange-input="number"${canStep ? '' : ' disabled'}>
            <button type="button" class="tackle-btn small" data-action="exchangeStep" data-step="inc" aria-label="${esc(words.exchange.increase)}"${canStep && qty < max ? '' : ' disabled'}>+</button>
            <button type="button" class="tackle-btn small" data-action="exchangeStep" data-step="max"${canStep && qty < max ? '' : ' disabled'}>${esc(words.exchange.max)}</button>
          </div>
          <input class="tackle-exchange-slider" type="range" min="${canStep ? 1 : 0}" max="${Math.max(1, max)}" step="1" value="${canStep ? qty : 0}" data-exchange-input="range" aria-label="${esc(words.exchange.amountLabel)}"${max >= 2 ? '' : ' disabled'}>
        </div>
        <div class="tackle-exchange-preview" aria-live="polite">
          <div class="tackle-exchange-swap">
            <span class="tackle-exchange-coin">${PEARL_ICON_SVG}<strong data-exchange-spend>${esc(words.exchange.previewSpend(cost))}</strong></span>
            <span class="tackle-exchange-arrow" aria-hidden="true">→</span>
            <span class="tackle-exchange-coin">${STARLIGHT_ICON_SVG}<strong data-exchange-get>${esc(words.exchange.previewGet(qty))}</strong></span>
          </div>
          <p class="tackle-exchange-after" data-exchange-after>${esc(words.exchange.previewAfter(pearlsAfter, starlightsAfter))}</p>
        </div>
        ${canStep ? '' : `<p class="tackle-exchange-hint">${esc(words.exchange.needMore(rate))}</p>`}
        <div class="tackle-exchange-submit">
          <button type="button" class="tackle-btn primary" data-action="exchange"${canStep ? '' : ' disabled'}>${esc(words.exchange.action(qty))}</button>
        </div>
      </article>`
  }

  private renderStats(save: Save): string {
    const journal = save.fishing.journal
    const entries = Object.entries(journal).filter(([id]) => !!FISH_BY_ID[id])
    const totalFromJournal = entries.reduce((sum, [, e]) => sum + e.n, 0)
    const caughtTotal = Math.max(totalFromJournal, save.fishing.stats.catches ?? 0)
    const speciesFound = entries.length
    const casts = save.fishing.stats.casts ?? 0
    const pearlsEarned = save.wallet.earned.pearls
    const pearlsSpent = save.fishing.stats.pearlsSpent ?? 0
    const firstDate = entries.reduce<string | null>((earliest, [, e]) =>
      !earliest || e.first < earliest ? e.first : earliest, null)

    const starRows = STARS.map((star) => {
      const pool = FISH.filter((f) => f.stars === star)
      const found = pool.filter((f) => !!journal[f.id])
      const count = found.reduce((sum, f) => sum + journal[f.id].n, 0)
      return `<li>
        <span class="fish-stars stars-${star}"><span class="visually-hidden">${esc(words.starLabel(star))}</span><span aria-hidden="true">${'★'.repeat(star)}</span></span>
        <span class="muted">${esc(words.statsLabels.starSpecies(found.length, pool.length))}</span>
        <strong>${count.toLocaleString('en-US')}</strong>
      </li>`
    }).join('')

    const sortedRecords = entries
      .map(([id, entry]) => ({ fish: FISH_BY_ID[id]!, entry }))
      .sort((a, b) => b.entry.best - a.entry.best || b.fish.stars - a.fish.stars)
    const biggest = sortedRecords[0]

    const trophyHtml = biggest
      ? `<div class="tackle-trophy">
          <div class="fish-pic">${fishArt(biggest.fish)}</div>
          <div>
            ${fishStars(biggest.fish)}
            <h4>${esc(biggest.fish.name)}</h4>
            <p>${esc(words.best(biggest.entry.best, biggest.entry.n))} · ${esc(words.first(biggest.entry.first))}</p>
          </div>
        </div>`
      : `<p class="tackle-empty">${esc(words.statsLabels.emptyStats)}</p>`

    const recordsHtml = sortedRecords.length
      ? `<ul class="tackle-records">${sortedRecords.map(({ fish, entry }) => `<li>
          <div class="fish-pic">${fishArt(fish)}</div>
          <div><strong>${esc(fish.name)}</strong><span class="muted">${fishStars(fish)} · ${esc(words.first(entry.first))}</span></div>
          <span class="record-size">${esc(words.size(entry.best))}</span>
        </li>`).join('')}</ul>`
      : `<p class="tackle-empty">${esc(words.statsLabels.emptyStats)}</p>`

    return `<dl class="tackle-stats-grid">
        <div class="tackle-stat-card"><dt>${esc(words.statsLabels.caught)}</dt><dd>${caughtTotal.toLocaleString('en-US')}</dd></div>
        <div class="tackle-stat-card"><dt>${esc(words.statsLabels.species)}</dt><dd>${speciesFound} / ${FISH.length}</dd></div>
        <div class="tackle-stat-card"><dt>${esc(words.statsLabels.casts)}</dt><dd>${casts.toLocaleString('en-US')}</dd></div>
        <div class="tackle-stat-card"><dt>${esc(words.statsLabels.firstCatch)}</dt><dd>${esc(firstDate ?? words.statsLabels.noneYet)}</dd></div>
        <div class="tackle-stat-card"><dt>${esc(words.statsLabels.pearlsEarned)}</dt><dd>${pearlsEarned.toLocaleString('en-US')}</dd></div>
        <div class="tackle-stat-card"><dt>${esc(words.statsLabels.pearlsSpent)}</dt><dd>${pearlsSpent.toLocaleString('en-US')}</dd></div>
      </dl>
      <h3 class="tackle-section-title">${esc(words.statsLabels.byStar)}</h3>
      <ul class="tackle-star-stats">${starRows}</ul>
      <h3 class="tackle-section-title">${esc(words.statsLabels.biggestOverall)}</h3>
      ${trophyHtml}
      <h3 class="tackle-section-title">${esc(words.statsLabels.biggestSpecies)}</h3>
      ${recordsHtml}`
  }
}
