import './rotaryLock.css'
import type { GameIO, GameRun, Minigame } from './types'

const wrap = (angle: number) => (angle % 360 + 360) % 360
const distance = (a: number, b: number) => Math.abs((a - b + 540) % 360 - 180)
const RAD = Math.PI / 180
const REVERSAL_LEVEL = 3

function create(board: HTMLElement, io: GameIO): GameRun {
  board.classList.add('rl')
  board.innerHTML = `<button class="rl-dial" type="button" aria-label="Rotary Lock. Press Space or click when the moving hand reaches an open pin.">
    <svg class="rl-face" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="rl-rim" cx="50" cy="50" r="43" />
      <circle class="rl-track" cx="50" cy="50" r="34" />
      <circle class="rl-inner" cx="50" cy="50" r="22" />
      <g class="rl-pins"></g>
      <g class="rl-hand">
        <path d="M 50 7 L 46.8 15 L 50 13 L 53.2 15 Z" />
        <path class="rl-hand-stem" d="M 50 13 L 50 20" />
        <path class="rl-hand-direction" d="M 53 7.5 L 57 11 L 53 14.5" />
      </g>
      <circle class="rl-hub" cx="50" cy="50" r="13" />
      <path class="rl-star" d="M50 40 L52.2 47.8 L60 50 L52.2 52.2 L50 60 L47.8 52.2 L40 50 L47.8 47.8 Z" />
    </svg>
    <span class="rl-direction" aria-hidden="true"></span>
    <span class="rl-progress" aria-hidden="true"></span>
  </button>`
  const dial = board.querySelector<HTMLButtonElement>('.rl-dial')!
  const pins = board.querySelector<SVGGElement>('.rl-pins')!
  const hand = board.querySelector<SVGGElement>('.rl-hand')!
  const directionLabel = board.querySelector<HTMLElement>('.rl-direction')!
  const progress = board.querySelector<HTMLElement>('.rl-progress')!
  let level = 0, angle = 45, direction = 1, count = 3, raf = 0, last = 0
  let highlighted = -1
  let pinNodes: SVGGElement[] = []
  let seated: number[] = []
  let active = false, destroyed = false

  const speed = () => Math.min(170, 65 + level * 7 + (level >= REVERSAL_LEVEL ? seated.length * 6 : 0))
  const halfWindow = () => Math.min(13, 110 / count)
  function slotUnderHand() {
    const spacing = 360 / count
    const index = Math.round(angle / spacing) % count
    return distance(angle, index * spacing) <= halfWindow() ? index : -1
  }
  function drawNeedle() {
    board.dataset.angle = angle.toFixed(2)
    hand.setAttribute('transform', `rotate(${angle} 50 50)`)
    const slot = active ? slotUnderHand() : -1
    const next = seated.includes(slot) ? -1 : slot
    if (next === highlighted) return
    pinNodes[highlighted]?.classList.remove('in-window')
    pinNodes[next]?.classList.add('in-window')
    highlighted = next
  }
  function drawState() {
    board.dataset.direction = direction === 1 ? 'cw' : 'ccw'
    board.dataset.speed = speed().toFixed(1)
    board.dataset.active = String(active)
    directionLabel.textContent = direction === 1 ? '↻ CLOCKWISE' : '↺ COUNTERCLOCKWISE'
    progress.textContent = `${seated.length} / ${count} PINS`
    pinNodes.forEach((pin, index) => {
      const isSeated = seated.includes(index)
      pin.dataset.seated = String(isSeated)
      pin.classList.toggle('seated', isSeated)
    })
    drawNeedle()
  }
  function tick(time: number) {
    if (!active || destroyed) return
    if (last && !document.hidden) angle = wrap(angle + direction * speed() * (time - last) / 1000)
    last = time
    drawNeedle()
    raf = requestAnimationFrame(tick)
  }
  function onVisibility() { last = 0 }
  function press() {
    if (!active || destroyed) return
    const index = slotUnderHand()
    if (index >= 0 && !seated.includes(index)) {
      seated.push(index)
      board.classList.remove('rl-miss')
      io.sfx('pin')
      if (level >= REVERSAL_LEVEL) direction *= -1
      if (seated.length === count) {
        active = false
        cancelAnimationFrame(raf)
        board.classList.add('rl-solved')
        drawState()
        io.solved()
      } else {
        drawState()
        io.say(`Pin ${seated.length} of ${count} seated. ${direction === 1 ? 'Clockwise' : 'Counterclockwise'}.`)
      }
    } else {
      if (seated.length) {
        seated.pop()
        io.sfx('eject')
        if (level >= REVERSAL_LEVEL) direction *= -1
        io.say(`Pin ejected. ${seated.length} of ${count} seated. ${direction === 1 ? 'Clockwise' : 'Counterclockwise'}.`)
      } else {
        io.sfx('miss')
        io.say('Missed. No pins seated yet.')
      }
      board.classList.add('rl-miss')
      drawState()
    }
  }
  dial.addEventListener('click', press)
  document.addEventListener('visibilitychange', onVisibility)
  return {
    deal(n) {
      cancelAnimationFrame(raf)
      level = Math.max(0, n)
      count = Math.min(8, 3 + Math.max(0, level - 1))
      angle = 45
      direction = 1
      seated = []
      last = 0
      highlighted = -1
      active = true
      board.dataset.level = String(level)
      board.classList.remove('rl-solved', 'rl-miss')
      const dx = 39 * Math.sin(halfWindow() * RAD), y = 50 - 39 * Math.cos(halfWindow() * RAD)
      pins.innerHTML = Array.from({ length: count }, (_, index) => {
        const pinAngle = index * 360 / count
        return `<g class="rl-pin" data-index="${index}" data-angle="${pinAngle}" data-seated="false" transform="rotate(${pinAngle} 50 50)">
          <path class="rl-window" d="M ${50 - dx} ${y} A 39 39 0 0 1 ${50 + dx} ${y}" />
          <path class="rl-socket" d="M 46.8 12.5 L 53.2 12.5 L 52 22 L 48 22 Z" />
          <circle class="rl-pin-head" cx="50" cy="16" r="2.6" />
        </g>`
      }).join('')
      pinNodes = [...pins.querySelectorAll<SVGGElement>('.rl-pin')]
      dial.disabled = false
      drawState()
      raf = requestAnimationFrame(tick)
    },
    freeze() { active = false; cancelAnimationFrame(raf); last = 0; dial.disabled = true; drawState() },
    focus() { dial.focus({ preventScroll: true }) },
    destroy() {
      destroyed = true
      active = false
      cancelAnimationFrame(raf)
      dial.removeEventListener('click', press)
      document.removeEventListener('visibilitychange', onVisibility)
      board.replaceChildren()
      board.classList.remove('rl', 'rl-solved', 'rl-miss')
      for (const key of ['level', 'direction', 'angle', 'speed', 'active']) delete board.dataset[key]
    },
  }
}

export const ROTARY_LOCK: Minigame = {
  id: 'lock',
  title: 'Rotary Lock',
  adminOnly: true,
  tagline: 'Catch the pins as the hand circles.',
  rules: 'Set every pin by tapping as the hand crosses it. A mistimed tap ejects the last pin. Later locks speed up and reverse direction.',
  controls: ['click the dial or press Space to set a pin'],
  touch: ['tap the dial to set a pin'],
  icon: `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="39" fill="#302840" stroke="#b1a3bd" stroke-width="3"/><circle cx="50" cy="50" r="28" fill="none" stroke="#665b78" stroke-width="3"/><circle cx="50" cy="50" r="14" fill="#52445f" stroke="#e9c581" stroke-width="2"/><path d="M50 7 L46 18 L50 15 L54 18 Z" fill="#ffd27a"/><g fill="#a8d7c6"><circle cx="50" cy="22" r="4"/><circle cx="76.6" cy="59" r="4"/><circle cx="23.4" cy="59" r="4"/></g><path d="M50 41 L52 48 L59 50 L52 52 L50 59 L48 52 L41 50 L48 48 Z" fill="#ffd27a"/></svg>`,
  create,
}
