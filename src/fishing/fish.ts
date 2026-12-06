import './journal.css'

/**
 * The pond's fish (task 42): eleven island species, each with its own look, temper and time of day, drawn here as
 * small SVG illustrations, and the visitor's fish journal (localStorage). All original: names, art and numbers.
 */

/** How a fish moves on the reel: calm wanders, darting jumps about, floaty rises, sinker hugs the bottom,
 *  and stubborn mixes the last two with bursts. */
export type Temper = 'calm' | 'darting' | 'floaty' | 'sinker' | 'stubborn'
export type Time = 'any' | 'day' | 'night'

export interface Fish {
  id: string
  name: string
  /** chance weight among the fish that can bite now */
  weight: number
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary'
  /** length range in cm */
  size: [number, number]
  temper: Temper
  /** 0 (easy) .. 1 (hard): how fast and how often it moves */
  difficulty: number
  time: Time
  note: string
  look: Look
}

interface Look {
  body: string
  belly: string
  fin: string
  /** length : height of the body */
  shape: number
  pattern?: 'spots' | 'stripes' | 'patches' | 'scales'
  mark?: string
  whiskers?: boolean
  glow?: string
}

export const FISH: Fish[] = [
  { id: 'minnow', name: 'Mossback Minnow', weight: 30, rarity: 'common', size: [4, 9], temper: 'calm', difficulty: 0.1, time: 'any',
    note: 'Greenish on top so the herons miss it. Comes up for crumbs.', look: { body: '#7d9a5c', belly: '#dfe6c2', fin: '#9db27a', shape: 3.4 } },
  { id: 'perch', name: 'Pebble Perch', weight: 24, rarity: 'common', size: [10, 22], temper: 'calm', difficulty: 0.25, time: 'any',
    note: 'Speckled like the stones at the bottom of the pond.', look: { body: '#b39a74', belly: '#efe2c6', fin: '#d28a5a', shape: 2.6, pattern: 'spots', mark: '#7a6650' } },
  { id: 'loach', name: 'Lily Loach', weight: 18, rarity: 'common', size: [8, 15], temper: 'sinker', difficulty: 0.3, time: 'any',
    note: 'Sleeps under the lily pads and does not want to come up.', look: { body: '#8c7a5a', belly: '#d8c9a2', fin: '#a89266', shape: 5.2, pattern: 'stripes', mark: '#5e5039', whiskers: true } },
  { id: 'darter', name: 'Reed Darter', weight: 14, rarity: 'uncommon', size: [8, 16], temper: 'darting', difficulty: 0.55, time: 'any',
    note: 'Zips between the reeds faster than you can blink.', look: { body: '#5f8fa3', belly: '#d6e7ea', fin: '#88b9c2', shape: 3.9, pattern: 'stripes', mark: '#38606f' } },
  { id: 'cloudcarp', name: 'Cloud Carp', weight: 10, rarity: 'uncommon', size: [25, 50], temper: 'floaty', difficulty: 0.45, time: 'any',
    note: 'White and grey and slow, like the clouds it lives under.', look: { body: '#e8e6e1', belly: '#ffffff', fin: '#c9c7c4', shape: 2.5, pattern: 'patches', mark: '#a9a7ad', whiskers: true } },
  { id: 'sunscale', name: 'Sunscale Trout', weight: 9, rarity: 'uncommon', size: [20, 40], temper: 'darting', difficulty: 0.6, time: 'day',
    note: 'Only bites in daylight, when its scales catch the sun.', look: { body: '#e0b04e', belly: '#fbecc0', fin: '#e7894f', shape: 3.3, pattern: 'scales', mark: '#c98f2e' } },
  { id: 'petalcarp', name: 'Petal Carp', weight: 4, rarity: 'rare', size: [30, 55], temper: 'floaty', difficulty: 0.6, time: 'day',
    note: 'Pink as the blossom that falls from the wishing tree. Some say it eats the petals.', look: { body: '#f4b6c2', belly: '#fff1f3', fin: '#ee8fa4', shape: 2.4, pattern: 'patches', mark: '#e46d8a', whiskers: true } },
  { id: 'guppy', name: 'Lantern Guppy', weight: 12, rarity: 'uncommon', size: [3, 6], temper: 'darting', difficulty: 0.5, time: 'night',
    note: 'A tiny fish with a light in its tail. Follows the lanterns at night.', look: { body: '#58607a', belly: '#c7c3d6', fin: '#ffd56a', shape: 3, glow: '#ffd56a' } },
  { id: 'moonkoi', name: 'Moonlight Koi', weight: 4, rarity: 'rare', size: [35, 70], temper: 'floaty', difficulty: 0.7, time: 'night',
    note: 'Silver-blue, and only rises when the moon is out.', look: { body: '#a9c2e6', belly: '#eef4ff', fin: '#d6e2f7', shape: 2.5, pattern: 'patches', mark: '#6f8fc8', whiskers: true, glow: '#cfe0ff' } },
  { id: 'starfin', name: 'Starfin Eel', weight: 3, rarity: 'rare', size: [40, 90], temper: 'stubborn', difficulty: 0.75, time: 'night',
    note: 'Indigo, with little stars along its back. Slippery.', look: { body: '#3d3f78', belly: '#8e8fc2', fin: '#6466a8', shape: 7.5, pattern: 'spots', mark: '#fff3b0', glow: '#fff3b0' } },
  { id: 'whiskers', name: 'Old Whiskers', weight: 1, rarity: 'legendary', size: [70, 120], temper: 'stubborn', difficulty: 0.95, time: 'any',
    note: 'The oldest thing in the pond. Nobody has kept hold of him for long.', look: { body: '#5b5249', belly: '#b7a892', fin: '#7c6f60', shape: 3.6, pattern: 'spots', mark: '#3e3731', whiskers: true } },
]

/** Pick what bites now: by weight, among the fish of this time of day. */
export function pickFish(night: boolean, rand = Math.random): Fish {
  const pool = FISH.filter((f) => f.time === 'any' || (f.time === 'night') === night)
  let r = rand() * pool.reduce((s, f) => s + f.weight, 0)
  for (const f of pool) if ((r -= f.weight) < 0) return f
  return pool[0]
}

/** A length in its range, big ones rarer (rounded to 0.5 cm). */
export function pickSize(f: Fish, rand = Math.random) {
  const [a, b] = f.size
  return Math.round((a + (b - a) * rand() ** 1.6) * 2) / 2
}

// ------------------------------------------------------------------ the journal
export interface Entry { n: number; best: number; first: string }
export const JOURNAL_KEY = 'fishing-v1'

export function loadJournal(): Record<string, Entry> {
  try { return JSON.parse(localStorage.getItem(JOURNAL_KEY) ?? '{}').caught ?? {} } catch { return {} }
}

/** Record a catch; says whether it's a new species or a new best. */
export function record(f: Fish, size: number) {
  const j = loadJournal()
  const e = j[f.id]
  const result = { isNew: !e, isBest: !!e && size > e.best }
  j[f.id] = e ? { n: e.n + 1, best: Math.max(e.best, size), first: e.first } : { n: 1, best: size, first: new Date().toISOString().slice(0, 10) }
  try { localStorage.setItem(JOURNAL_KEY, JSON.stringify({ caught: j })) } catch { /* private mode: not kept */ }
  return result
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
