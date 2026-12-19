import './journal.css'
import { getSave, act } from '../shared/save'
import { FISH, pickFish, pickSize, type Fish, type Temper, type Time } from './species'

export { FISH, pickFish, pickSize, type Fish, type Temper, type Time }

/**
 * The pond's fish (task 42): eleven island species drawn here as small SVG illustrations,
 * and the visitor's fish journal (backed by the v2 save). All original: names, art and numbers.
 */

// ------------------------------------------------------------------ the journal
export interface Entry { n: number; best: number; first: string }
export const JOURNAL_KEY = 'fishing-v1'

export function loadJournal(): Record<string, Entry> {
  return getSave().fishing.journal
}

/** Record a catch; says whether it's a new species or a new best. */
export function record(f: Fish, size: number) {
  const j = loadJournal()
  const e = j[f.id]
  const res = act({ type: 'catch', fishId: f.id, size })
  if (res.ok && (res.delta.isNew !== undefined || res.delta.isBest !== undefined)) {
    return { isNew: Boolean(res.delta.isNew), isBest: Boolean(res.delta.isBest) }
  }
  return { isNew: !e, isBest: !!e && size > e.best }
}

/** How many species are in the journal (the collections counter of task 26 reads this). */
export const speciesCaught = () => Object.keys(loadJournal()).length

// ------------------------------------------------------------------ drawing
/** A side view of the fish, facing left, in a 120 x 64 box. `hidden` draws a silhouette for the journal. */
export function fishSvg(f: Fish, hidden = false) {
  const L = f.look
  const h = Math.min(40, 92 / L.shape * 1.9), w = Math.min(92, h * L.shape)
  const cx = 56, cy = 32, x0 = cx - w / 2, x1 = cx + w / 2
  const id = `f-${f.id}${hidden ? '-h' : ''}`
  const fill = (c: string) => (hidden ? '#5b5468' : c)
  // the body: a teardrop, rounder at the head (left)
  const body = `M ${x0} ${cy} C ${x0 + w * 0.08} ${cy - h * 0.62}, ${x0 + w * 0.62} ${cy - h * 0.6}, ${x1} ${cy - h * 0.08}
    L ${x1} ${cy + h * 0.08} C ${x0 + w * 0.62} ${cy + h * 0.6}, ${x0 + w * 0.08} ${cy + h * 0.62}, ${x0} ${cy} Z`
  const tailH = Math.max(h * 0.75, 16)
  const tail = `M ${x1 - 2} ${cy} L ${x1 + 16} ${cy - tailH / 2} Q ${x1 + 10} ${cy} ${x1 + 16} ${cy + tailH / 2} Z`
  const dorsal = `M ${x0 + w * 0.35} ${cy - h * 0.42} Q ${x0 + w * 0.5} ${cy - h * 0.85} ${x0 + w * 0.68} ${cy - h * 0.3} Z`
  const pelvic = `M ${x0 + w * 0.38} ${cy + h * 0.38} Q ${x0 + w * 0.46} ${cy + h * 0.72} ${x0 + w * 0.56} ${cy + h * 0.36} Z`
  let marks = ''
  if (!hidden && L.pattern && L.mark) {
    const m = L.mark
    if (L.pattern === 'spots') for (let k = 0; k < 7; k++) {
      const t = 0.22 + (k * 0.61) % 0.62, s = (k * 0.37) % 1
      marks += `<circle cx="${x0 + w * t}" cy="${cy - h * (0.28 - s * 0.36)}" r="${1.2 + (k % 3) * 0.6}" fill="${m}" opacity="0.85"/>`
    }
    if (L.pattern === 'stripes') for (let k = 0; k < 4; k++) {
      const x = x0 + w * (0.3 + k * 0.14)
      marks += `<path d="M ${x} ${cy - h * 0.4} q 3 ${h * 0.35} 0 ${h * 0.7}" stroke="${m}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity="0.7"/>`
    }
    if (L.pattern === 'patches') marks += `<ellipse cx="${x0 + w * 0.42}" cy="${cy - h * 0.18}" rx="${w * 0.12}" ry="${h * 0.2}" fill="${m}" opacity="0.75"/>
      <ellipse cx="${x0 + w * 0.68}" cy="${cy - h * 0.08}" rx="${w * 0.08}" ry="${h * 0.15}" fill="${m}" opacity="0.65"/>`
    if (L.pattern === 'scales') for (let k = 0; k < 9; k++) {
      const x = x0 + w * (0.3 + (k % 5) * 0.11), y = cy - h * 0.12 + (k > 4 ? h * 0.18 : 0)
      marks += `<path d="M ${x} ${y} a 3.5 3.5 0 0 1 6 0" stroke="${m}" stroke-width="1.2" fill="none" opacity="0.7"/>`
    }
  }
  const glow = !hidden && L.glow ? `<circle cx="${x1 + 9}" cy="${cy}" r="9" fill="${L.glow}" opacity="0.35" filter="url(#${id}-b)"/>` : ''
  const whisk = L.whiskers ? `<path d="M ${x0 + 3} ${cy + 2} q -6 4 -9 10 M ${x0 + 4} ${cy + 3} q -3 6 -3 12" stroke="${fill('#5a4c3e')}" stroke-width="1.1" fill="none" stroke-linecap="round"/>` : ''
  return `<svg viewBox="0 0 128 64" role="img" aria-label="${hidden ? 'an unknown fish' : f.name}" class="fish-art">
    <defs>
      <linearGradient id="${id}-g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${fill(L.body)}"/><stop offset="0.55" stop-color="${fill(L.body)}"/><stop offset="1" stop-color="${fill(L.belly)}"/>
      </linearGradient>
      <filter id="${id}-b" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="3"/></filter>
    </defs>
    ${glow}
    <path d="${tail}" fill="${fill(L.fin)}"/>
    <path d="${dorsal}" fill="${fill(L.fin)}"/>
    <path d="${body}" fill="url(#${id}-g)" stroke="${hidden ? 'none' : 'rgba(40,30,30,.35)'}" stroke-width="1"/>
    ${marks}
    <path d="${pelvic}" fill="${fill(L.fin)}" opacity="0.9"/>
    <path d="M ${x0 + w * 0.2} ${cy - h * 0.3} q ${w * 0.05} ${h * 0.3} 0 ${h * 0.6}" stroke="${hidden ? 'rgba(255,255,255,.08)' : 'rgba(40,30,30,.28)'}" stroke-width="1.2" fill="none"/>
    ${hidden ? '' : `<circle cx="${x0 + w * 0.11}" cy="${cy - h * 0.1}" r="2.3" fill="#2d2630"/><circle cx="${x0 + w * 0.11 - 0.7}" cy="${cy - h * 0.1 - 0.8}" r="0.8" fill="#fff"/>`}
    ${whisk}
  </svg>`
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** the journal's species, caught ones drawn and described, the rest as silhouettes */
export function journalItems(j = loadJournal()) {
  return FISH.map((f) => {
    const e = j[f.id]
    const when = f.time === 'night' ? 'bites at night' : f.time === 'day' ? 'bites by day' : 'day or night'
    return e
      ? `<li class="caught"><div class="fish-pic">${fishSvg(f)}</div><div><h4>${esc(f.name)}</h4>
          <p class="muted">${esc(f.rarity)} · ${when}</p><p>best ${e.best} cm · ${e.n} caught · first on ${esc(e.first)}</p></div></li>`
      : `<li><div class="fish-pic">${fishSvg(f, true)}</div><div><h4>???</h4><p class="muted">${esc(f.rarity)} · ${when}</p></div></li>`
  }).join('')
}
