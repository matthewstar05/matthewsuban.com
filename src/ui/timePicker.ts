import type { DayPhase } from '../world/DayNight'
import { timePickerWords } from '../content'
import './timePicker.css'

export const TIME_PHASES: readonly DayPhase[] = ['sunrise', 'day', 'sunset', 'night']
/** What a chip picks: 'clock' is the system choice (follow the visitor's real time of day), or one fixed phase. */
export type TimePick = 'clock' | DayPhase
const CHOICES: readonly TimePick[] = ['clock', ...TIME_PHASES]

const IDLE_MS = 3000
const CLOSE_MS = 260
const CLOSE_REDUCED_MS = 160
const EDGE = 10

const ICONS: Record<TimePick, string> = {
  clock: '<circle cx="12" cy="12" r="8.3"/><path d="M12 7.4V12l3.1 2"/>',
  sunrise: '<path d="M12 9V4M9.5 6.5L12 4l2.5 2.5"/><path d="M3 18h18M6.5 21h11M4.8 11.8l1.4 1.4M19.2 11.8l-1.4 1.4M8 18a4 4 0 0 1 8 0"/>',
  day: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
  sunset: '<path d="M12 4v5M9.5 6.5L12 9l2.5-2.5"/><path d="M3 17.5h18M6.5 20.5h11M4.8 11.8l1.4 1.4M19.2 11.8l-1.4 1.4M8 17.5a4 4 0 0 1 8 0"/>',
  night: '<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/><path d="M17 5.2v2.4M15.8 6.4h2.4"/>',
}

type Direction = 'right' | 'left' | 'down' | 'up'
export type CloseReason = 'escape' | 'pick' | 'idle' | 'outside' | 'toggle' | 'programmatic'

export interface TimePickerOptions {
  root: HTMLElement
  button: HTMLButtonElement
  getPhase: () => DayPhase
  isClockMode: () => boolean
  isReducedMotion: () => boolean
  onPick: (choice: TimePick) => void
  onOpen?: () => void
}

export interface TimePickerHandle {
  readonly isOpen: boolean
  sync: () => void
  open: (via?: 'pointer' | 'keyboard') => void
  close: (reason?: CloseReason, refocus?: boolean) => void
  dispose: () => void
}

/**
 * Expanding 4-phase selector anchored to the island's #toggle-time bubble.
 * Supports keyboard radio-group navigation, hover/focus-paused 3s auto-fold,
 * viewport-aware opening direction, and transform-only morph/fan-out animations.
 */
export function mountTimePicker(opts: TimePickerOptions): TimePickerHandle {
  const { root, button, getPhase, isClockMode, isReducedMotion, onPick, onOpen } = opts

  const pill = document.createElement('div')
  pill.id = 'time-choices'
  pill.className = 'tp-pill'
  pill.setAttribute('role', 'radiogroup')
  pill.setAttribute('aria-label', timePickerWords.group)
  pill.dataset.dir = 'right'
  pill.hidden = true

  const bg = document.createElement('span')
  bg.className = 'tp-bg'
  bg.setAttribute('aria-hidden', 'true')
  pill.appendChild(bg)

  const chips = CHOICES.map((choice, idx) => {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.className = 'tp-chip'
    chip.setAttribute('role', 'radio')
    chip.dataset.choice = choice
    if (choice !== 'clock') chip.dataset.phase = choice
    chip.setAttribute('aria-checked', 'false')
    chip.dataset.auto = 'false'
    chip.tabIndex = -1
    chip.style.setProperty('--i', String(idx))
    const label = choice === 'clock' ? timePickerWords.system : timePickerWords.phases[choice]
    chip.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[choice]}</svg><span>${label}</span><span class="tp-auto" aria-hidden="true"></span>`
    pill.appendChild(chip)
    return chip
  })

  root.appendChild(pill)

  let isOpen = false
  let hovered = false
  let focusedInside = false
  let idleTimer = 0
  let hideTimer = 0

  const clearIdle = () => {
    if (idleTimer) {
      window.clearTimeout(idleTimer)
      idleTimer = 0
    }
  }
  const clearHide = () => {
    if (hideTimer) {
      window.clearTimeout(hideTimer)
      hideTimer = 0
    }
  }
  const scheduleIdle = () => {
    clearIdle()
    if (!isOpen || hovered || focusedInside) return
    idleTimer = window.setTimeout(() => {
      idleTimer = 0
      close('idle')
    }, IDLE_MS)
  }

  const setRovingTab = (index: number) => {
    chips.forEach((chip, i) => {
      chip.tabIndex = i === index ? 0 : -1
    })
  }

  /** The chip that's chosen: system while following the clock, otherwise the fixed phase. */
  const selectedIndex = () => (isClockMode() ? 0 : Math.max(0, CHOICES.indexOf(getPhase())))

  const sync = () => {
    const current = getPhase()
    const auto = isClockMode()
    const currentLabel = timePickerWords.phases[current]
    button.setAttribute('aria-label', timePickerWords.bubble(currentLabel, auto))
    button.title = `${currentLabel}${auto ? ` (${timePickerWords.auto})` : ''} · ${timePickerWords.change}`

    chips.forEach((chip, i) => {
      const choice = CHOICES[i]
      if (choice === 'clock') {
        chip.setAttribute('aria-checked', String(auto))
        chip.setAttribute('aria-label', timePickerWords.systemLabel(currentLabel))
        chip.title = timePickerWords.systemHint
        return
      }
      // following the clock, the phase it's showing right now wears the small dot
      const now = auto && choice === current
      const label = timePickerWords.phases[choice]
      chip.setAttribute('aria-checked', String(!auto && choice === current))
      chip.dataset.auto = String(now)
      chip.setAttribute('aria-label', timePickerWords.chipLabel(label, now))
      chip.title = now ? timePickerWords.autoHint : label
    })
    if (!focusedInside) setRovingTab(selectedIndex())
  }

  const clearPillOffsets = () => {
    pill.style.left = ''
    pill.style.right = ''
    pill.style.top = ''
    pill.style.bottom = ''
  }

  const place = () => {
    const b = button.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const wasMeasuring = pill.classList.contains('tp-measuring')
    pill.classList.add('tp-measuring')
    clearPillOffsets()

    pill.dataset.dir = 'right'
    const hW = pill.offsetWidth
    const hH = pill.offsetHeight

    pill.dataset.dir = 'down'
    const vW = pill.offsetWidth
    const vH = pill.offsetHeight

    const tools = document.querySelector<HTMLElement>('.hud-tools')?.getBoundingClientRect()
    const brand = document.querySelector<HTMLElement>('#hud .brand')?.getBoundingClientRect()
    const sameRowTools = !!tools && b.top < tools.bottom && b.bottom > tools.top
    const sameRowBrand = !!brand && b.top < brand.bottom && b.bottom > brand.top

    const rightEdge = sameRowTools && tools && tools.left > b.left ? tools.left - 8 : vw - EDGE
    const leftEdge = sameRowBrand && brand && brand.right < b.right ? brand.right + 8 : EDGE

    const spaceRight = rightEdge - b.left
    const spaceLeft = b.right - leftEdge
    const detachVert = sameRowBrand || sameRowTools
    const vertGap = detachVert ? b.height + 8 : 0
    const spaceDown = vh - EDGE - (b.top + vertGap)
    const spaceUp = b.bottom - vertGap - EDGE

    let dir: Direction
    if (hW <= spaceRight) dir = 'right'
    else if (hW <= spaceLeft) dir = 'left'
    else if (vH <= spaceDown) dir = 'down'
    else if (vH <= spaceUp) dir = 'up'
    else {
      const candidates: [Direction, number][] = [
        ['down', spaceDown / Math.max(1, vH)],
        ['up', spaceUp / Math.max(1, vH)],
        ['right', spaceRight / Math.max(1, hW)],
        ['left', spaceLeft / Math.max(1, hW)],
      ]
      candidates.sort((a, c) => c[1] - a[1])
      dir = candidates[0][0]
    }

    const detached = detachVert && (dir === 'down' || dir === 'up')
    root.dataset.detach = String(detached)
    pill.dataset.dir = dir
    if (dir === 'right' || dir === 'left') {
      // Vertically center if the pill is taller than the bubble (e.g. touch 50px pill over 44px bubble).
      const dy = Math.round((b.height - hH) / 2)
      if (dy !== 0) pill.style.top = `${dy}px`
      if (dir === 'right') pill.style.left = '0px'
      else pill.style.right = '0px'
    } else {
      // Center under the bubble when detached below the phone top bar; clamp inside viewport edges.
      const desiredLeft = detached ? b.left + b.width / 2 - vW / 2 : b.left
      const clampedLeft = Math.min(Math.max(desiredLeft, EDGE), Math.max(EDGE, vw - EDGE - vW))
      pill.style.left = `${Math.round(clampedLeft - b.left)}px`
      if (dir === 'down') pill.style.top = `${vertGap}px`
      else pill.style.bottom = `${vertGap}px`
    }

    const pRect = pill.getBoundingClientRect()
    const pw = Math.max(1, pill.offsetWidth)
    const ph = Math.max(1, pill.offsetHeight)
    const ox = Math.min(pw, Math.max(0, b.left + b.width / 2 - pRect.left))
    const oy = detached
      ? (dir === 'down' ? 0 : ph)
      : Math.min(ph, Math.max(0, b.top + b.height / 2 - pRect.top))

    pill.style.setProperty('--tp-ox', `${ox.toFixed(1)}px`)
    pill.style.setProperty('--tp-oy', `${oy.toFixed(1)}px`)
    pill.style.setProperty('--tp-sx', (b.width / pw).toFixed(4))
    pill.style.setProperty('--tp-sy', (detached ? 0.14 : b.height / ph).toFixed(4))

    const reverse = dir === 'left' || dir === 'up'
    chips.forEach((chip, idx) => {
      const order = reverse ? chips.length - 1 - idx : idx
      chip.style.setProperty('--i', String(order))
      chip.style.setProperty('--tp-z', String(chips.length - order))
      const dx = dir === 'right' ? -Math.min(44, 18 + order * 10)
        : dir === 'left' ? Math.min(44, 18 + order * 10)
        : 0
      const dy = dir === 'down' ? -Math.min(28, 12 + order * 6)
        : dir === 'up' ? Math.min(28, 12 + order * 6)
        : 0
      chip.style.setProperty('--tp-dx', `${dx}px`)
      chip.style.setProperty('--tp-dy', `${dy}px`)
    })

    if (!wasMeasuring) pill.classList.remove('tp-measuring')
  }

  const open = (via: 'pointer' | 'keyboard' = 'pointer') => {
    clearHide()
    clearIdle()
    sync()
    onOpen?.()

    const alreadyVisible = !pill.hidden
    if (!alreadyVisible) {
      pill.dataset.state = 'closed'
      pill.hidden = false
      place()
      // Commit closed transforms before switching to open so the morph always animates.
      void pill.offsetWidth
    } else {
      place()
    }

    isOpen = true
    root.dataset.open = 'true'
    pill.dataset.state = 'open'
    button.setAttribute('aria-expanded', 'true')

    if (via === 'keyboard') {
      const idx = selectedIndex()
      setRovingTab(idx)
      chips[idx].focus({ preventScroll: true })
    } else {
      scheduleIdle()
    }
  }

  const close = (reason: CloseReason = 'programmatic', refocus?: boolean) => {
    if (!isOpen && pill.hidden) return
    const focusWasInside = root.contains(document.activeElement)
    clearIdle()
    isOpen = false
    focusedInside = false
    root.dataset.open = 'false'
    pill.dataset.state = 'closed'
    button.setAttribute('aria-expanded', 'false')

    const shouldRefocus = refocus ?? (
      reason === 'escape'
      || reason === 'pick'
      || reason === 'toggle'
      || ((reason === 'idle' || reason === 'outside') && focusWasInside)
    )
    if (shouldRefocus) button.focus({ preventScroll: true })

    clearHide()
    const wait = isReducedMotion() ? CLOSE_REDUCED_MS : CLOSE_MS
    hideTimer = window.setTimeout(() => {
      hideTimer = 0
      if (!isOpen) {
        pill.hidden = true
        delete pill.dataset.state
      }
    }, wait)
  }

  // Event listeners
  const onBtnClick = (e: MouseEvent) => {
    if (isOpen) close('toggle', true)
    else open(e.detail === 0 ? 'keyboard' : 'pointer')
  }

  const onBtnKeydown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!isOpen) open('keyboard')
      else {
        const idx = selectedIndex()
        setRovingTab(idx)
        chips[idx].focus({ preventScroll: true })
      }
    } else if (e.key === 'Escape' && isOpen) {
      e.preventDefault()
      e.stopPropagation()
      close('escape', true)
    }
  }

  const onPillClick = (e: MouseEvent) => {
    const chip = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.tp-chip')
    if (!chip) return
    const choice = chip.dataset.choice as TimePick | undefined
    if (!choice) return
    onPick(choice)
    sync()
    close('pick', true)
  }

  const onPillKeydown = (e: KeyboardEvent) => {
    const active = document.activeElement as HTMLButtonElement | null
    const idx = active ? chips.indexOf(active) : -1
    const move = (next: number) => {
      e.preventDefault()
      const target = (next + chips.length) % chips.length
      setRovingTab(target)
      chips[target].focus({ preventScroll: true })
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') move(idx + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') move(idx - 1)
    else if (e.key === 'Home') move(0)
    else if (e.key === 'End') move(chips.length - 1)
    else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close('escape', true)
    }
  }

  const onPointerEnter = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      hovered = true
      clearIdle()
    }
  }

  const onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      hovered = false
      scheduleIdle()
    }
  }

  const onRootPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch') hovered = false
    if (isOpen && pill.contains(e.target as Node)) scheduleIdle()
  }

  const onPillFocusIn = () => {
    focusedInside = true
    clearIdle()
  }

  const onPillFocusOut = (e: FocusEvent) => {
    if (pill.contains(e.relatedTarget as Node | null)) return
    focusedInside = false
    scheduleIdle()
  }

  const onDocPointerDown = (e: PointerEvent) => {
    if (!isOpen) return
    const target = e.target as Element | null
    if (target && root.contains(target)) return
    const interactive = !!target?.closest('a, button, input, select, textarea, summary, [tabindex]')
    const focusWasInside = root.contains(document.activeElement)
    const refocus = !interactive && focusWasInside
    close('outside', refocus)
    if (refocus) {
      // Mousedown on a non-focusable target blurs back to body after pointerdown.
      window.setTimeout(() => {
        if (!isOpen && (document.activeElement === document.body || !document.activeElement)) {
          button.focus({ preventScroll: true })
        }
      }, 0)
    }
  }

  const onResize = () => {
    if (isOpen) place()
  }

  button.addEventListener('click', onBtnClick)
  button.addEventListener('keydown', onBtnKeydown)
  pill.addEventListener('click', onPillClick)
  pill.addEventListener('keydown', onPillKeydown)
  pill.addEventListener('focusin', onPillFocusIn)
  pill.addEventListener('focusout', onPillFocusOut)
  root.addEventListener('pointerenter', onPointerEnter)
  root.addEventListener('pointerleave', onPointerLeave)
  root.addEventListener('pointerdown', onRootPointerDown)
  document.addEventListener('pointerdown', onDocPointerDown)
  window.addEventListener('resize', onResize)

  root.dataset.open = 'false'
  root.dataset.detach = 'false'
  sync()

  return {
    get isOpen() { return isOpen },
    sync,
    open,
    close,
    dispose() {
      clearIdle()
      clearHide()
      button.removeEventListener('click', onBtnClick)
      button.removeEventListener('keydown', onBtnKeydown)
      pill.removeEventListener('click', onPillClick)
      pill.removeEventListener('keydown', onPillKeydown)
      pill.removeEventListener('focusin', onPillFocusIn)
      pill.removeEventListener('focusout', onPillFocusOut)
      root.removeEventListener('pointerenter', onPointerEnter)
      root.removeEventListener('pointerleave', onPointerLeave)
      root.removeEventListener('pointerdown', onRootPointerDown)
      document.removeEventListener('pointerdown', onDocPointerDown)
      window.removeEventListener('resize', onResize)
      pill.remove()
    },
  }
}
