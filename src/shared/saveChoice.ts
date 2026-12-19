import './saveChoice.css'
import { saveChoiceWords } from '../content'
import type { Save } from './economy'
import { FISH_BY_ID } from '../fishing/species'
import { detectQuality } from '../core/quality'
import { prefersReducedMotion } from '../core/settings'

export interface SaveChoiceOptions {
  signal: AbortSignal
  select: (side: 'browser' | 'account') => Promise<boolean>
}

function relativeTime(timestamp: number): string {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000))
  if (minutes < 1) return saveChoiceWords.justNow
  if (minutes < 60) return saveChoiceWords.minutesAgo(minutes)
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return saveChoiceWords.hoursAgo(hours)
  const days = Math.floor(hours / 24)
  return saveChoiceWords.daysAgo(days)
}

function card(label: string, save: Save, side: 'browser' | 'account'): string {
  const species = Object.keys(save.fishing.journal).length
  const catches = Object.values(save.fishing.journal).reduce((sum, fish) => sum + fish.n, 0)
  const best = Object.entries(save.fishing.journal).sort((a, b) => b[1].best - a[1].best)[0]
  const speciesMatch = best && FISH_BY_ID[best[0]]
  const bestFish = speciesMatch
    ? saveChoiceWords.fishSize(speciesMatch.name, best[1].best.toLocaleString(undefined, { maximumFractionDigits: 1 }))
    : saveChoiceWords.noFish
  const metric = (n: number) => `<dd><span class="save-choice-sr">${n.toLocaleString()}</span><span aria-hidden="true" data-count="${n}">${n.toLocaleString()}</span></dd>`
  return `<article class="save-choice-card" data-side="${side}">
    <h3>${label}</h3><p class="save-choice-played">${saveChoiceWords.played(relativeTime(save.meta.updatedAt))}</p>
    <dl><div><dt>${saveChoiceWords.pearls}</dt>${metric(save.wallet.pearls)}</div>
    <div><dt>${saveChoiceWords.starlights}</dt>${metric(save.wallet.starlights)}</div>
    <div><dt>${saveChoiceWords.fish}</dt>${metric(catches)}</div>
    <div><dt>${saveChoiceWords.species}</dt>${metric(species)}</div></dl>
    <p class="save-choice-best"><span>${saveChoiceWords.bestFish}</span><strong>${bestFish}</strong></p>
    <p class="save-choice-effect">${side === 'browser' ? saveChoiceWords.browserEffect : saveChoiceWords.accountEffect}</p>
    <button type="button" data-select="${side}" aria-label="${saveChoiceWords.keep} · ${label}">${saveChoiceWords.keep}</button>
  </article>`
}

export function openSaveChoice(choice: { browser: Save; account: Save }, options: SaveChoiceOptions): Promise<void> {
  if (options.signal.aborted) return Promise.resolve()
  const dialog = document.createElement('dialog')
  dialog.className = 'save-choice'
  dialog.setAttribute('aria-labelledby', 'save-choice-title')
  dialog.innerHTML = `<div class="save-choice-inner"><h2 id="save-choice-title">${saveChoiceWords.title}</h2>
    <p>${saveChoiceWords.intro}</p><p class="save-choice-error" role="status" aria-live="polite"></p>
    <div class="save-choice-cards">${card(saveChoiceWords.browser, choice.browser, 'browser')}${card(saveChoiceWords.account, choice.account, 'account')}</div>
    <button type="button" class="save-choice-later">${saveChoiceWords.later}</button></div>`
  document.body.append(dialog)
  const calm = prefersReducedMotion() || detectQuality().tier === 'low'
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
  dialog.classList.toggle('save-choice-calm', calm)
  dialog.showModal()
  const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('button')]
  buttons[0].focus()
  let roll: number | undefined
  if (!calm) {
    const counts = [...dialog.querySelectorAll<HTMLElement>('[data-count]')]
    const start = performance.now()
    const tick = () => {
      const ratio = Math.min(1, (performance.now() - start) / 680)
      for (const number of counts) {
        number.textContent = Math.round(Number(number.dataset.count) * (1 - (1 - ratio) ** 3)).toLocaleString()
      }
      if (ratio === 1) window.clearInterval(roll)
    }
    tick()
    roll = window.setInterval(tick, 40)
  }
  return new Promise((resolve) => {
    let finished = false
    let busy = false
    const finish = () => {
      if (finished) return
      finished = true
      window.clearInterval(roll)
      options.signal.removeEventListener('abort', finish)
      dialog.close()
      dialog.remove()
      if (previous?.isConnected && previous !== document.body) previous.focus()
      else document.querySelector<HTMLElement>('[data-profile-toggle], [data-auth-out]')?.focus()
      resolve()
    }
    options.signal.addEventListener('abort', finish, { once: true })
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); if (!busy) finish() })
    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') event.stopPropagation()
      if (event.key !== 'Tab') return
      if (event.shiftKey && document.activeElement === buttons[0]) {
        event.preventDefault()
        buttons.at(-1)?.focus()
      } else if (!event.shiftKey && document.activeElement === buttons.at(-1)) {
        event.preventDefault()
        buttons[0].focus()
      }
    })
    const status = dialog.querySelector<HTMLElement>('.save-choice-error')!
    buttons.at(-1)?.addEventListener('click', () => { if (!busy) finish() })
    dialog.querySelectorAll<HTMLButtonElement>('[data-select]').forEach((button) => button.addEventListener('click', async () => {
      if (busy) return
      busy = true
      for (const control of buttons) control.setAttribute('aria-disabled', 'true')
      status.textContent = saveChoiceWords.saving
      const side = button.dataset.select as 'browser' | 'account'
      const selected = await options.select(side).catch(() => false)
      if (finished) return
      if (selected) {
        status.textContent = ''
        await animateSelection(dialog, button.closest<HTMLElement>('.save-choice-card')!, calm)
        finish()
      } else {
        busy = false
        status.textContent = saveChoiceWords.error
        for (const control of buttons) control.removeAttribute('aria-disabled')
      }
    }))
  })
}

async function animateSelection(dialog: HTMLDialogElement, card: HTMLElement, calm: boolean): Promise<void> {
  if (calm) {
    await dialog.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' }).finished.catch(() => {})
    return
  }
  const rect = card.getBoundingClientRect()
  const target = document.querySelector<HTMLElement>('[data-currency-toggle], [data-profile-toggle], .ms-auth-avatar')?.getBoundingClientRect()
  const dx = (target?.width ? target.x + target.width / 2 : window.innerWidth - 35) - (rect.x + rect.width / 2)
  const dy = (target?.height ? target.y + target.height / 2 : 35) - (rect.y + rect.height / 2)

  const flying = card.cloneNode(true) as HTMLElement
  flying.classList.add('save-choice-flying')
  flying.inert = true
  flying.setAttribute('aria-hidden', 'true')
  Object.assign(flying.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` })
  card.classList.add('save-choice-departing')
  dialog.classList.add('save-choice-settling')
  dialog.append(flying)
  await flying.animate([
    { transform: 'scale(1)', opacity: 1, offset: 0 },
    { transform: 'scale(1.025)', opacity: 1, offset: .18 },
    { transform: `translate(${dx * .81}px, ${dy * .81}px) scale(.25)`, opacity: 1, offset: .68 },
    { transform: `translate(${dx}px, ${dy}px) scale(.08)`, opacity: 0, offset: 1 },
  ], { duration: 620, easing: 'cubic-bezier(.42, 0, .18, 1)', fill: 'forwards' }).finished.catch(() => {})
}

export function showSaveImported(): void {
  const toast = document.createElement('div')
  toast.className = 'save-import-toast'
  if (prefersReducedMotion() || detectQuality().tier === 'low') toast.classList.add('save-choice-calm')
  toast.setAttribute('role', 'status')
  document.body.append(toast)
  requestAnimationFrame(() => {
    toast.textContent = saveChoiceWords.imported
    toast.classList.add('save-import-toast-visible')
  })
  setTimeout(() => { toast.classList.remove('save-import-toast-visible'); setTimeout(() => toast.remove(), 250) }, 4000)
}
