import './signInNudge.css'
import { signInNudgeWords as words } from '../content'
import { signInWithGoogle, subscribeAuth } from './auth'
import { initSaveSync, subscribeSave } from './save'
import { NUDGE_HISTORY_KEY, readNudgeHistory, rememberNudge } from './signInNudgeHistory'

const WELCOME_DELAY = 25_000
type Progress = 'fish' | 'starlights'
type Note = 'welcome' | Progress

interface Options {
  calm: boolean
  arrived?: () => boolean
  canShow: (note: Note) => boolean
}

/** Mounted after the scene loads, alongside the existing lazy account UI. */
export function mountSignInNudge({ calm, arrived, canShow }: Options) {
  let history = readNudgeHistory()
  let welcomeAt = 0
  let progress: Progress | undefined
  let active: Note | undefined
  let guest = false
  let busy = false
  let previousFocus: HTMLElement | null = null

  const toast = document.createElement('div')
  toast.className = 'sign-in-nudge'
  toast.classList.toggle('sign-in-nudge-calm', calm)
  toast.hidden = true
  const message = document.createElement('span')
  message.setAttribute('role', 'status')
  const signIn = document.createElement('button')
  signIn.type = 'button'
  signIn.textContent = words.signIn
  const dismiss = document.createElement('button')
  dismiss.type = 'button'
  dismiss.className = 'sign-in-nudge-dismiss'
  dismiss.setAttribute('aria-label', words.notNow)
  dismiss.textContent = '×'
  toast.append(message, signIn, dismiss)
  document.body.append(toast)

  function close() {
    const hadFocus = toast.contains(document.activeElement)
    active = undefined
    toast.hidden = true
    if (!hadFocus) return
    previousFocus?.focus({ preventScroll: true })
    if (document.activeElement !== previousFocus) {
      document.querySelector<HTMLElement>('[data-profile-toggle]')?.focus({ preventScroll: true })
    }
  }

  function update() {
    if (!welcomeAt && (arrived?.() ?? true)) welcomeAt = performance.now() + WELCOME_DELAY
    if (history.signedIn || history.dismissals >= 2 || !guest) {
      if (active) close()
      return
    }

    const next = !history.progress && progress ? progress
      : !history.welcome && welcomeAt && performance.now() >= welcomeAt ? 'welcome' : undefined
    // A catch can take priority over a welcome that was already tucked away for a flight or panel.
    const replacingWelcome = active === 'welcome' && toast.hidden && next && next !== 'welcome'
    const note = replacingWelcome ? next : active ?? next
    if (!note) return
    if (!canShow(note) || document.hidden) {
      toast.hidden = true
      return
    }
    if (active !== note) {
      history = rememberNudge(note === 'welcome' ? { welcome: true } : { progress: true })
      active = note
      message.textContent = ''
      // Add the text after revealing the live region so assistive technology can announce it.
      requestAnimationFrame(() => { if (active === note) message.textContent = words[note] })
    }
    toast.hidden = false
  }

  function notNow() {
    history = rememberNudge({ dismissals: readNudgeHistory().dismissals + 1 })
    close()
  }

  toast.addEventListener('focusin', (event) => {
    if (event.relatedTarget instanceof HTMLElement && !toast.contains(event.relatedTarget)) {
      previousFocus = event.relatedTarget
    }
  })
  dismiss.addEventListener('click', notNow)
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented || toast.hidden || !active || !canShow(active)) return
    event.preventDefault()
    notNow()
  }, { capture: true })
  signIn.addEventListener('click', async () => {
    if (busy) return
    busy = true
    signIn.setAttribute('aria-disabled', 'true')
    const note = active
    try { await signInWithGoogle() }
    catch (error) {
      if (note && active === note && (error as { code?: string })?.code !== 'auth/popup-closed-by-user') {
        message.textContent = words.error
      }
    } finally {
      busy = false
      signIn.removeAttribute('aria-disabled')
    }
  })
  window.addEventListener('storage', (event) => {
    if (event.key !== NUDGE_HISTORY_KEY) return
    history = readNudgeHistory()
    update()
  })
  initSaveSync(subscribeAuth)
  subscribeAuth((state) => {
    guest = state.configured && !state.loading && !state.user
    if (state.user) history = readNudgeHistory()
    update()
  })
  subscribeSave((save) => {
    if (Object.values(save.fishing.journal).some((fish) => fish.n > 0)) progress = 'fish'
    else if (save.wallet.earned.starlights > 0 || save.wallet.starlights > 0) progress = 'starlights'
  })

  return { update }
}
