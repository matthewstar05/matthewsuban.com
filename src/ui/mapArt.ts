// The island map's painting (src/ui/map.ts), after Fu Baoshi: the island as a floating mountain in ink and light
// colour on xuan paper, its rock broken up by loose split-brush texture strokes and dissolving into mist, mounted as a
// hanging scroll with a calligraphic inscription and a seal. It's drawn from the island's own layout
// (src/assets/map/drawing.json, written by blender/render_map.py), seen a little from the side.
//
// It's two layers. The painting (paper, washes, rock, trees, water, inscription) is one SVG full of filters, shown as
// an image so the browser rasterises it once. Over it, a light inline SVG holds what moves or can be pointed at: the
// places you can go (each drawing is its own link), their labels, the windmill's sails, the lanterns, the sun or moon.
import drawing from '../assets/map/drawing.json'
import { copyAttr, escCopy, isCopyOverridden } from '../shared/copyOverrides'
import { MAP_STAMPS } from './groveIcons'
import { GLYPHS } from './mapGlyphs'

type P = [number, number]
interface Site { at: P; r?: number; heading?: number; length?: number; width?: number }
interface Drawing {
  size: number; up_deg: number; k: number
  coast: P[]; paths: P[][]; path_w: number; stream: P[]
  pond: [number, number, number]; plaza: [number, number, number]
  sites: Record<string, Site>
  lanterns: P[]; trees: [number, number, number][]; bushes: [number, number, number][]; rocks: P[]
  hills: [number, number, number, number][]
}
const M = drawing as unknown as Drawing

/**
 * A place you can go: drawn by `art` standing on its site, named in a label whose centre is `label` from the site
 * (painting units, the sheet is 1000 across). `sub` (where it goes) sits on the label's far side from the place.
 * `small`: where the label goes instead on a small sheet, where the labels are drawn larger (map.ts fit).
 */
export interface MapPlace { id: string; href: string; name: string; nameKey?: string; sub: string; subKey?: string; aria: string; art: keyof typeof ART; label: P; small?: P; hit: number; icon?: keyof typeof MAP_STAMPS }
export type MapArt = keyof typeof ART

// ------------------------------------------------------------------ the view
// The plan in drawing.json is seen from straight above. The painting looks from lower down: the plan is squashed
// upright and moved up the sheet, which leaves room under the island for the rock it floats on.
const SX = 0.98, SY = 0.82
const T = ([x, y]: P): P => [480 + (x - 500) * SX, 470 + (y - 509) * SY]
const coast = M.coast.map(T)
const site = (id: string) => T(M.sites[id].at)

// ------------------------------------------------------------------ palette: ink, and the light colours of 淺絳
const INK = '#26211d'
const LINE = '#2c2621'            // the fine line of the buildings
const PAPER = '#efe7d3'
const SILK = '#cbc8b5'
const OCHRE = '#c09468'
const OCHRE_LT = '#dbc29c'
const INDIGO = '#566f78'
const INDIGO_LT = '#9fb0b0'
const GREEN = '#7f977f'
const GREEN_LT = '#adbba0'
const VERMILION = '#b4442f'
const SEAL = '#b23a2c'
const ROUGE = '#c35a6e'
const ROUGE_LT = '#e4a3ad'
const WALL = '#f3ecdc'
const WOOD = '#9b7656'
const LAMP = '#e8b65e'

// the painted area, inside the mount
const X0 = 30, Y0 = 38, X1 = 970, Y1 = 962

// ------------------------------------------------------------------ geometry helpers
const n = (v: number) => String(Math.round(v * 10) / 10)
const pt = (p: P) => `${n(p[0])} ${n(p[1])}`

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A smooth path through the points (Catmull-Rom as cubic Béziers). */
function curve(pts: P[], closed = false) {
  const N = pts.length
  if (N < 2) return ''
  const at = (i: number) => (closed ? pts[(i + N) % N] : pts[Math.max(0, Math.min(N - 1, i))])
  let d = `M${pt(pts[0])}`
  for (let i = 0, e = closed ? N : N - 1; i < e; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2)
    d += `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${pt(p2)}`
  }
  return closed ? d + 'Z' : d
}

/** Points every `step` along a polyline. */
function resample(pts: P[], step: number, closed = false): P[] {
  const src = closed ? [...pts, pts[0]] : pts
  const out: P[] = [src[0]]
  let carry = 0
  for (let i = 1; i < src.length; i++) {
    const [ax, ay] = src[i - 1], [bx, by] = src[i]
    const len = Math.hypot(bx - ax, by - ay)
    let t = step - carry
    while (t <= len) { out.push([ax + ((bx - ax) * t) / len, ay + ((by - ay) * t) / len]); t += step }
    carry = len - (t - step)
  }
  if (!closed) out.push(src[src.length - 1])
  else if (out.length > 2) out.pop()
  return out
}

const wobble = (pts: P[], amp: number, R: () => number): P[] => pts.map(([x, y]) => [x + (R() - 0.5) * 2 * amp, y + (R() - 0.5) * 2 * amp])
/** A hand-drawn line: resampled, wobbled and smoothed. */
const hand = (pts: P[], R: () => number, { step = 12, amp = 1.2, closed = false } = {}) => curve(wobble(resample(pts, step, closed), amp, R), closed)

const ellipsePts = (cx: number, cy: number, rx: number, ry: number, k = 28, R?: () => number, rough = 0): P[] =>
  Array.from({ length: k }, (_, i) => {
    const a = (i / k) * Math.PI * 2, f = 1 + (R ? (R() - 0.5) * rough : 0)
    return [cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f]
  })

function segDist([px, py]: P, [ax, ay]: P, [bx, by]: P) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0
  return Math.hypot(px - ax - dx * t, py - ay - dy * t)
}
const lineDist = (p: P, line: P[]) => line.slice(1).reduce((m, b, i) => Math.min(m, segDist(p, line[i], b)), Infinity)
function inside(poly: P[], [x, y]: P) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

// ------------------------------------------------------------------ the brush

/** A brush stroke along `pts`, `w` at its widest: pressed in at the start, lifted off towards the end. A filled shape. */
function brush(pts: P[], w: number, R: () => number, { start = 0.2, end = 0.55, step = 4, jit = 0.25 } = {}) {
  const c = resample(pts, step)
  if (c.length < 3) c.splice(1, 0, [(c[0][0] + c[c.length - 1][0]) / 2, (c[0][1] + c[c.length - 1][1]) / 2])
  const N = c.length, L: P[] = [], Rt: P[] = []
  for (let i = 0; i < N; i++) {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(N - 1, i + 1)]
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1
    const t = i / (N - 1)
    const p = Math.min(1, start > 0 ? t / start : 1) ** 0.5 * Math.min(1, end > 0 ? (1 - t) / end : 1) ** 0.7
    const hw = (w / 2) * (0.12 + 0.88 * p) * (1 + (R() - 0.5) * jit)
    L.push([c[i][0] - (dy / l) * hw, c[i][1] + (dx / l) * hw])
    Rt.push([c[i][0] + (dy / l) * hw, c[i][1] - (dx / l) * hw])
  }
  return curve([...L, ...Rt.reverse()], true)
}

/** The split, half-dry brush of the texture strokes: hairs side by side, each breaking up as the brush runs dry. */
function dry(pts: P[], w: number, R: () => number, hairs = 4) {
  const c = resample(pts, 3.5)
  const N = c.length
  let d = ''
  for (let h = 0; h < hairs; h++) {
    const off = hairs === 1 ? 0 : (h / (hairs - 1) - 0.5) * w
    const drift = (R() - 0.5) * w * 0.6
    let on = R() < 0.9, seg: P[] = []
    for (let i = 0; i < N; i++) {
      const a = c[Math.max(0, i - 1)], b = c[Math.min(N - 1, i + 1)]
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1
      const t = i / Math.max(1, N - 1)
      const o = off * (1 - t * 0.35) + drift * t
      const p: P = [c[i][0] - (dy / l) * o, c[i][1] + (dx / l) * o]
      if (on && R() < 0.04 + t * t * 0.3) { if (seg.length > 1) d += 'M' + seg.map(pt).join('L'); seg = []; on = false }
      else if (!on && R() < 0.4) on = true
      if (on) seg.push(p)
    }
    if (seg.length > 1) d += 'M' + seg.map(pt).join('L')
  }
  return d
}

/** A quick curved stroke from `a`, `len` long, heading `ang`, bending by `bend`. */
function arc(a: P, ang: number, len: number, bend: number): P[] {
  const b: P = [a[0] + Math.cos(ang) * len, a[1] + Math.sin(ang) * len]
  const m: P = [(a[0] + b[0]) / 2 - Math.sin(ang) * bend, (a[1] + b[1]) / 2 + Math.cos(ang) * bend]
  return [a, m, b]
}

/** Moss dots (苔点): small dark flecks, in clusters. */
function dots(at: P[], R: () => number, size = 2) {
  let d = ''
  for (const [x, y] of at) {
    const r = size * (0.3 + R() * 0.45), a = (R() - 0.5) * 0.9
    d += `M${n(x - Math.cos(a) * r)} ${n(y - Math.sin(a) * r)}l${n(Math.cos(a) * r * 2)} ${n(Math.sin(a) * r * 2)}`
  }
  return d
}

// ------------------------------------------------------------------ the painting (static, rasterised once)

function paintingDefs() {
  return `<defs>
    <filter id="fibre" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85 0.55" numOctaves="2" seed="7"/>
      <feColorMatrix values="0 0 0 0 0.42  0 0 0 0 0.35  0 0 0 0 0.24  1.3 0 0 0 -0.72"/></filter>
    <filter id="mottle" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.006" numOctaves="3" seed="2"/>
      <feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.3  1.6 0 0 0 -0.62"/></filter>
    <filter id="weave" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.02 0.9" numOctaves="1" seed="4"/>
      <feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.34  0 0 0 0 0.28  1 0 0 0 -0.4"/></filter>
    <filter id="bleed" x="-15%" y="-15%" width="130%" height="130%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="11" result="t"/>
      <feDisplacementMap in="SourceGraphic" in2="t" scale="16" xChannelSelector="R" yChannelSelector="G"/>
      <feGaussianBlur stdDeviation="3.5"/></filter>
    <filter id="wash" x="-30%" y="-30%" width="160%" height="160%">
      <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="5" result="t"/>
      <feDisplacementMap in="SourceGraphic" in2="t" scale="30" xChannelSelector="R" yChannelSelector="G"/>
      <feGaussianBlur stdDeviation="9"/></filter>
    <filter id="mist" x="-30%" y="-60%" width="160%" height="220%">
      <feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="3" seed="9" result="t"/>
      <feDisplacementMap in="SourceGraphic" in2="t" scale="44" xChannelSelector="R" yChannelSelector="G"/>
      <feGaussianBlur stdDeviation="10"/></filter>
    <filter id="rough" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.3" numOctaves="2" seed="3" result="t"/>
      <feDisplacementMap in="SourceGraphic" in2="t" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter>
    <filter id="seal" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.22" numOctaves="2" seed="21" result="t"/>
      <feDisplacementMap in="SourceGraphic" in2="t" scale="1.8" xChannelSelector="R" yChannelSelector="G"/></filter>
  </defs>`
}

function mount() {
  return `<rect width="1000" height="1000" fill="${SILK}"/>
    <rect width="1000" height="1000" filter="url(#weave)" opacity="0.5"/>
    <rect x="${X0 - 7}" y="${Y0 - 7}" width="${X1 - X0 + 14}" height="${Y1 - Y0 + 14}" fill="#b4ae95"/>
    <rect x="${X0 - 3}" y="${Y0 - 3}" width="${X1 - X0 + 6}" height="${Y1 - Y0 + 6}" fill="#e2dcc8"/>
    <rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" fill="${PAPER}"/>
    <g clip-path="url(#paper)">
      <rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" filter="url(#mottle)" opacity="0.32"/>
      <rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" filter="url(#fibre)" opacity="0.3"/></g>`
}

/** Tone the sky a little where the clouds lie, so the clouds, left as bare paper, show. */
function sky() {
  return `<g filter="url(#wash)" fill="${INDIGO_LT}">
    <ellipse cx="500" cy="790" rx="520" ry="200" opacity="0.22"/>
    <ellipse cx="140" cy="560" rx="150" ry="160" opacity="0.22"/>
    <ellipse cx="880" cy="560" rx="140" ry="150" opacity="0.2"/>
    <ellipse cx="760" cy="120" rx="240" ry="70" opacity="0.1"/></g>`
}

function mist(R: () => number) {
  const banks: [number, number, number, number][] = [
    [470, 905, 430, 52], [210, 818, 210, 30], [760, 846, 240, 34], [120, 660, 120, 22], [880, 640, 120, 24],
    [560, 780, 170, 18], [330, 742, 120, 14], [905, 760, 90, 16],
  ]
  return `<g filter="url(#mist)" fill="${PAPER}">${banks.map(([x, y, rx, ry]) =>
    `<ellipse cx="${n(x + (R() - 0.5) * 20)}" cy="${n(y)}" rx="${rx}" ry="${ry}" opacity="0.96"/>`).join('')}</g>`
}

/** The front of the rim, left to right: the part of the coast with the rock hanging under it. */
function frontRim(): P[] {
  let iL = 0, iR = 0, iB = 0
  coast.forEach(([x, y], i) => {
    if (x < coast[iL][0]) iL = i
    if (x > coast[iR][0]) iR = i
    if (y > coast[iB][1]) iB = i
  })
  const N = coast.length, walk = (a: number, b: number, s: number) => {
    const out: P[] = []
    for (let i = a; ; i = (i + s + N) % N) { out.push(coast[i]); if (i === b) break }
    return out
  }
  const fwd = walk(iL, iR, 1), back = walk(iL, iR, -1)
  return fwd.includes(coast[iB]) ? fwd : back
}

/**
 * The peaks the rock hangs down in, as [x, depth, half-width]: one great one a little left of the middle, lesser ones
 * either side, and crags.
 */
function hangingPeaks(rim: P[], R: () => number): [number, number, number][] {
  const xL = rim[0][0], xR = rim[rim.length - 1][0], W = xR - xL
  const fallX = T(M.stream[M.stream.length - 1])[0]
  const peaks: [number, number, number][] = [[xL + W * 0.47, 250, W * 0.36], [xL + W * 0.25, 130, W * 0.16], [xL + W * 0.74, 165, W * 0.19], [xL + W * 0.6, 120, W * 0.1],
    [fallX + 8, 150, W * 0.09]]
  for (let k = 0; k < 7; k++) peaks.push([xL + W * (0.12 + R() * 0.78), 50 + R() * 50, W * (0.03 + R() * 0.04)])
  return peaks
}
const peakAt = (x: number, [c, d, w]: [number, number, number]) => { const u = Math.abs(x - c) / w; return u < 1 ? d * (1 - u) ** 1.25 : 0 }
function makeDepth(peaks: [number, number, number][]) {
  return (x: number) => Math.max(6, ...peaks.map((p) => peakAt(x, p))) + Math.sin(x * 0.11) * 3 + Math.sin(x * 0.29 + 1) * 2
}

/** The rock under the island: washes of ochre and indigo, then Fu Baoshi's loose texture strokes, fading into mist. */
function underside(R: () => number) {
  const rim = frontRim(), peaks = hangingPeaks(rim, R), depth = makeDepth(peaks)
  const bottom: P[] = []
  for (let x = rim[rim.length - 1][0]; x >= rim[0][0]; x -= 3) {
    const y = rim.reduce((b, p) => (Math.abs(p[0] - x) < Math.abs(b[0] - x) ? p : b))[1]
    bottom.push([x, y + depth(x)])
  }
  const shape = `M${rim.map(pt).join('L')}L${bottom.map(pt).join('L')}Z`
  const rimAt = (t: number) => rim[Math.min(rim.length - 1, Math.floor(t * rim.length))]
  const [cx] = rimAt(0.5)

  // texture strokes: from the rim, each running down the face of its peak towards the tip
  let cun = '', cunDark = '', crev = '', shadow = ''
  const peakOf = (x: number) => peaks.reduce((b, p) => (peakAt(x, p) > peakAt(x, b) ? p : b))
  for (let k = 0; k < 150; k++) {
    const [x, y] = rimAt(R()), d = depth(x), peak = peakOf(x)
    const y0 = y + 2 + R() * R() * d * 0.7
    const tip: P = [peak[0], rimAt(0.5)[1] + peak[1]]
    const across = R() < 0.25
    const ang = across ? Math.PI / 2 + (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.5)
      : Math.atan2(tip[1] - y0, tip[0] - x) * 0.6 + (Math.PI / 2) * 0.4 + (R() - 0.5) * 0.35
    const len = Math.max(14, (y + d - y0) * (across ? 0.15 + R() * 0.25 : 0.35 + R() * 0.55))
    const s = dry(arc([x + (R() - 0.5) * 6, y0], ang, len, (R() - 0.5) * len * 0.25), 9 + R() * 9, R, 5 + Math.floor(R() * 4))
    // the shaded side of each peak (right of its tip) and the right of the rock take the darker ink
    const dark = x > peak[0] + 4 || x > cx + 60
    if (dark || R() < 0.15) cunDark += s; else cun += s
  }
  let pools = ''
  for (let k = 0; k < 16; k++) {
    const [x, y] = rimAt(0.08 + R() * 0.86), d = depth(x), peak = peakOf(x)
    if (x < peak[0] && R() < 0.6) continue
    pools += `<ellipse cx="${n(x)}" cy="${n(y + 14 + R() * d * 0.45)}" rx="${n(5 + R() * 9)}" ry="${n(12 + R() * 22)}"/>`
  }
  // the shaded faces, massed in a wet wash before the strokes
  for (const [c, d, w] of peaks.slice(0, 5)) {
    shadow += `<path d="M${n(c)} ${n(rimAt(0.5)[1] + d * 0.95)}L${n(c + w * 0.9)} ${n(rimAt(0.5)[1] + 10)}L${n(c + w * 0.15)} ${n(rimAt(0.5)[1] + 4)}Z"/>`
  }
  for (let k = 0; k < 40; k++) {
    const [x, y] = rimAt(0.05 + R() * 0.9), d = depth(x)
    const y0 = y + 5 + R() * d * 0.45
    crev += brush(arc([x, y0], Math.PI / 2 + (R() - 0.5) * 0.7, 10 + R() * 26, (R() - 0.5) * 6), 2 + R() * 3.2, R, { start: 0.1, end: 0.7 })
  }
  // the lip of the rim, in broken strokes, the darkest ink on the sheet
  let lip = ''
  for (let i = 0; i < rim.length - 4;) {
    const j = Math.min(rim.length - 1, i + 4 + Math.floor(R() * 10))
    lip += brush(rim.slice(i, j + 1).map(([x, y]) => [x, y + 1.5] as P), 1.6 + R() * 3.6, R, { start: 0.15, end: 0.45 })
    i = j + (R() < 0.45 ? 1 + Math.floor(R() * 2) : 0)
  }
  // a few vines hanging off the edge
  let vines = ''
  for (const t of [0.14, 0.31, 0.58, 0.83]) {
    const [x, y] = rimAt(t + (R() - 0.5) * 0.04)
    vines += hand([[x, y + 2], [x + 3, y + 16], [x - 1, y + 30 + R() * 16]], R, { step: 5, amp: 0.8 })
  }
  const left = rimAt(0.07), right = rimAt(0.93)
  return `<defs><clipPath id="under"><path d="${shape}"/></clipPath>
      <linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="0" y1="650" x2="0" y2="960">
        <stop offset="0" stop-color="#fff"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <mask id="dissolve"><rect x="0" y="0" width="1000" height="1000" fill="url(#fade)"/></mask></defs>
    <g mask="url(#dissolve)">
      <path d="${shape}" fill="${OCHRE_LT}" opacity="0.6" filter="url(#bleed)"/>
      <g clip-path="url(#under)">
        <g filter="url(#wash)">
          <ellipse cx="${n(cx - 110)}" cy="${n(rimAt(0.5)[1] + 40)}" rx="170" ry="80" fill="${OCHRE}" opacity="0.6"/>
          ${peaks.slice(0, 4).map(([c, d, w]) => `<ellipse cx="${n(c + w * 0.35)}" cy="${n(rimAt(0.5)[1] + d * 0.45)}" rx="${n(w * 0.55)}" ry="${n(d * 0.4)}" fill="${INDIGO}" opacity="0.4"/>`).join('')}
          <ellipse cx="${n(cx + 170)}" cy="${n(rimAt(0.75)[1] + 50)}" rx="150" ry="90" fill="${INDIGO}" opacity="0.38"/>
          <g fill="${INK}" opacity="0.2">${shadow}</g></g>
        <g fill="${INK}" opacity="0.32" filter="url(#bleed)">${pools}</g>
        <g filter="url(#rough)" fill="none" stroke="${INK}" stroke-linecap="round">
          <path d="${cun}" stroke-width="1" opacity="0.45"/><path d="${cunDark}" stroke-width="1.15" opacity="0.72"/></g>
        <path d="${crev}" fill="${INK}" opacity="0.7"/>
      </g>
      <path d="${vines}" fill="none" stroke="${INK}" stroke-width="1" opacity="0.55"/>
    </g>
    <g filter="url(#mist)" fill="${PAPER}">
      <ellipse cx="${n(cx - 150)}" cy="${n(rimAt(0.5)[1] + 92)}" rx="130" ry="13" opacity="0.9"/>
      <ellipse cx="${n(cx + 140)}" cy="${n(rimAt(0.5)[1] + 120)}" rx="120" ry="12" opacity="0.85"/></g>
    ${cliffPine(left[0] + 6, left[1] + 16, -1, R)}${cliffPine(right[0] - 8, right[1] + 22, 1, R)}
    <path d="${lip}" fill="${INK}" opacity="0.8" filter="url(#rough)"/>`
}

/** A pine leaning out from the cliff, as in every mountain painting. */
function cliffPine(x: number, y: number, side: number, R: () => number) {
  const tip: P = [x + side * 34, y - 18]
  const trunk = brush([[x, y], [x + side * 14, y - 2], [x + side * 26, y - 12], tip], 5, R, { start: 0.05, end: 0.5 })
  return `<g><path d="${trunk}" fill="${INK}" opacity="0.85"/>${needles([[tip[0], tip[1] - 2], [x + side * 18, y - 12]], 9, R)}</g>`
}

/** Pine needles: flat wheels of short strokes, layered, over a wash of blue-green. */
function needles(at: P[], r: number, R: () => number) {
  let d = '', wash = ''
  for (const [x, y] of at) {
    wash += `<ellipse cx="${n(x)}" cy="${n(y - r * 0.25)}" rx="${n(r * 1.4)}" ry="${n(r * 0.5)}"/>`
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI * (1 + k / 10) + (R() - 0.5) * 0.12, l = r * (0.8 + R() * 0.3)
      d += `M${n(x)} ${n(y)}l${n(Math.cos(a) * l * 1.2)} ${n(Math.sin(a) * l * 0.55)}`
    }
    d += `M${n(x - r * 1.1)} ${n(y + 0.5)}h${n(r * 2.2)}`
  }
  return `<g fill="${INDIGO}" opacity="0.45" filter="url(#bleed)">${wash}</g>
    <path d="${d}" stroke="${INK}" stroke-width="1" stroke-linecap="round" opacity="0.85"/>`
}

function surface(R: () => number) {
  const coastD = curve(coast, true)
  const xs = coast.map((p) => p[0]), ys = coast.map((p) => p[1])
  const [xmin, xmax, ymin, ymax] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  let greens = ''
  for (let i = 0; i < 22; i++) {
    const x = xmin + 30 + R() * (xmax - xmin - 60), y = ymin + 20 + R() * (ymax - ymin - 40)
    const tone = i % 4 === 0 ? INDIGO_LT : i % 3 ? GREEN_LT : GREEN
    greens += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(40 + R() * 70)}" ry="${n(18 + R() * 26)}" fill="${tone}" opacity="${i % 3 ? 0.5 : 0.36}"/>`
  }
  // the back of the rim: a thin, lighter line (the front is the lip, drawn with the rock)
  const back = coast.filter((p) => !frontRim().includes(p))
  return `<defs><clipPath id="isle"><path d="${coastD}"/></clipPath></defs>
    <path d="${coastD}" fill="${OCHRE_LT}" opacity="0.42" filter="url(#bleed)"/>
    <g clip-path="url(#isle)"><g filter="url(#wash)">${greens}</g>
      <path d="${coastD}" fill="none" stroke="${GREEN}" stroke-width="50" opacity="0.3" filter="url(#wash)"/>
      <path d="${coastD}" fill="none" stroke="${INDIGO}" stroke-width="18" opacity="0.2" filter="url(#wash)"/></g>
    <path d="${hand(back, R, { step: 10, amp: 1 })}" fill="none" stroke="${INK}" stroke-width="1.5" opacity="0.6" filter="url(#rough)"/>`
}

function trails(R: () => number) {
  const lines = M.paths.map((l) => hand(l.map(T), R, { step: 12, amp: 1 }))
  // a few strokes of grass along each path's edge
  let edge = ''
  for (const l of M.paths) {
    const pts = resample(l.map(T), 11)
    for (let i = 1; i < pts.length - 1; i++) {
      if (R() < 0.8) continue
      const [x, y] = pts[i], [x2, y2] = pts[i + 1], dx = x2 - x, dy = y2 - y, len = Math.hypot(dx, dy) || 1, s = R() < 0.5 ? -1 : 1
      const bx = x - (dy / len) * 10 * s, by = y + (dx / len) * 10 * s
      edge += `M${n(bx - 2)} ${n(by)}l1 -4.5M${n(bx + 1)} ${n(by)}l0 -5.5M${n(bx + 3.5)} ${n(by)}l-0.5 -4`
    }
  }
  const [px, py] = T([M.plaza[0], M.plaza[1]]), pr = M.plaza[2]
  return `<g filter="url(#bleed)" fill="none" stroke="${PAPER}" stroke-linecap="round" stroke-linejoin="round">
      ${lines.map((d) => `<path d="${d}" stroke-width="15" opacity="0.85"/>`).join('')}
      <ellipse cx="${n(px)}" cy="${n(py)}" rx="${n(pr * SX * 0.85)}" ry="${n(pr * SY * 0.85)}" fill="${PAPER}" stroke="none" opacity="0.9"/></g>
    <path d="${edge}" stroke="${INK}" stroke-width="0.8" stroke-linecap="round" opacity="0.45"/>`
}

function water(R: () => number) {
  const [x, y] = T([M.pond[0], M.pond[1]]), rx = M.pond[2] * SX, ry = M.pond[2] * SY
  const rim = ellipsePts(x, y, rx, ry, 26, R, 0.12)
  const stream = M.stream.map(T)
  stream[stream.length - 1] = coast.reduce((b, p) => (Math.hypot(p[0] - stream[stream.length - 1][0], p[1] - stream[stream.length - 1][1]) < Math.hypot(b[0] - stream[stream.length - 1][0], b[1] - stream[stream.length - 1][1]) ? p : b))
  const fall = stream[stream.length - 1]
  // the far shore in broken strokes, the near one left open
  let shore = ''
  for (let i = 0; i < 4; i++) {
    const a0 = Math.PI * (0.95 + i * 0.3 + R() * 0.06), a1 = a0 + Math.PI * (0.16 + R() * 0.08)
    shore += brush(Array.from({ length: 6 }, (_, k): P => { const a = a0 + ((a1 - a0) * k) / 5; return [x + Math.cos(a) * rx * 1.02, y + Math.sin(a) * ry * 1.02] }), 1.8, R, { start: 0.2, end: 0.5 })
  }
  let ripples = ''
  for (const [dx, dy, w] of [[-18, -12, 22], [8, -2, 26], [-6, 12, 18], [20, 18, 14]]) {
    ripples += `M${n(x + dx - w / 2)} ${n(y + dy)}q${n(w / 4)} -3 ${n(w / 2)} 0t${n(w / 2)} 0`
  }
  let reeds = ''
  for (let k = 0; k < 6; k++) {
    const bx = x - rx * 0.95 + k * 4.5, by = y + ry * (0.35 + R() * 0.2)
    reeds += brush([[bx, by], [bx - 2 + R() * 2, by - 10], [bx - 4 + R() * 3, by - 18 - R() * 8]], 1.6, R, { start: 0.05, end: 0.8 })
  }
  // the falls: off the edge, a ribbon of bare paper with a thread of ink either side, into the clouds
  const lip = coast.reduce((b, p) => (Math.hypot(p[0] - fall[0], p[1] - fall[1]) < Math.hypot(b[0] - fall[0], b[1] - fall[1]) ? p : b))
  const drop: P[] = [[lip[0], lip[1]], [lip[0] - 1, lip[1] + 50], [lip[0] - 3, lip[1] + 120], [lip[0] - 4, lip[1] + 190]]
  const ribbon = brush(drop, 12, R, { start: 0.05, end: 0.6, jit: 0.1 })
  let falls = ''
  for (const o of [-7, 6.5, 0.5]) falls += dry(drop.map(([px, py], k): P => [px + o * (1 - k * 0.2), py]), 1, R, 1)
  return `<path d="${hand(stream, R, { step: 8, amp: 0.8 })}" fill="none" stroke="${INDIGO_LT}" stroke-width="7" stroke-linecap="round" opacity="0.85" filter="url(#bleed)"/>
    <path d="${curve(rim, true)}" fill="${INDIGO_LT}" opacity="0.75" filter="url(#bleed)"/>
    <g clip-path="url(#pond)"><path d="${curve(rim, true)}" fill="none" stroke="${INDIGO}" stroke-width="10" opacity="0.35" filter="url(#wash)"/></g>
    <defs><clipPath id="pond"><path d="${curve(rim, true)}"/></clipPath></defs>
    <path d="${shore}" fill="${INK}" opacity="0.45"/>
    <path d="${ripples}" fill="none" stroke="${INDIGO}" stroke-width="0.9" opacity="0.55" stroke-linecap="round"/>
    <path d="${reeds}" fill="${INK}" opacity="0.7"/>
    <path d="${ribbon}" fill="${PAPER}" opacity="0.95" filter="url(#bleed)"/>
    <path d="${falls}" fill="none" stroke="${INK}" stroke-width="1" stroke-linecap="round" opacity="0.55"/>`
}

/** Low hills on the island: a brushed ridge, a wash of blue-green, texture strokes down the shaded side, moss dots. */
function hills(R: () => number) {
  let fill = '', ridge = '', tex = '', moss: P[] = []
  for (const [hx0, hy0, h, spread] of M.hills) {
    const [hx, hy] = T([hx0, hy0 + spread * 0.25])
    const w = spread * 1.25, ht = 12 + h * 7
    const top: P[] = []
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, u = t * 2 - 1
      top.push([hx - w / 2 + t * w, hy - ht * (1 - u * u) ** 1.4 * (1 + 0.18 * Math.sin(t * 7 + hx))])
    }
    fill += `<path d="M${top.map(pt).join('L')}Z"/>`
    ridge += brush(top.slice(1, 11), 2.6, R, { start: 0.2, end: 0.5 })
    for (let k = 0; k < 6 + h * 2; k++) {
      const t = 0.5 + R() * 0.45, [x, y] = top[Math.round(t * 12)]
      tex += dry(arc([x - 2, y + 3], Math.PI * (0.55 + R() * 0.15), 8 + R() * ht * 0.6, (R() - 0.5) * 4), 3, R, 3)
    }
    for (let k = 0; k < 5; k++) { const [x, y] = top[2 + Math.floor(R() * 9)]; moss.push([x + (R() - 0.5) * 4, y + 1], [x + 4, y + 2]) }
  }
  return `<g fill="${GREEN}" opacity="0.4" filter="url(#bleed)">${fill}</g>
    <path d="${tex}" fill="none" stroke="${INK}" stroke-width="0.9" stroke-linecap="round" opacity="0.45" filter="url(#rough)"/>
    <path d="${ridge}" fill="${INK}" opacity="0.62"/>
    <path d="${dots(moss, R, 1.6)}" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>`
}

/** The island's trees: pines, and trees of dotted leaves, each with its wash. */
function tree(x: number, y: number, s: number, kind: number, R: () => number) {
  const lean = (R() - 0.5) * 6
  if (kind === 0) {
    const tip: P = [x + lean * s, y - 40 * s]
    const trunk = brush([[x, y], [x + lean * 0.3 * s, y - 16 * s], tip], 4.2 * s, R, { start: 0.05, end: 0.3 })
    const at: P[] = [[tip[0], tip[1] + 2 * s], [tip[0] - 8 * s, tip[1] + 11 * s], [tip[0] + 8 * s, tip[1] + 17 * s], [tip[0] - 3 * s, tip[1] + 24 * s]]
    return `<path d="${trunk}" fill="${INK}" opacity="0.82"/>${needles(at, 9 * s, R)}`
  }
  const cy = y - 30 * s, rx = 17 * s, ry = 13 * s
  const trunk = brush([[x, y], [x + lean * 0.4 * s, y - 14 * s], [x + lean * s, cy]], 3.6 * s, R, { start: 0.05, end: 0.4 })
  const twig = brush([[x + lean * 0.4 * s, y - 14 * s], [x + 8 * s, y - 24 * s]], 1.8 * s, R, { start: 0.05, end: 0.6 })
  const leaf: P[] = []
  for (let k = 0; k < 30; k++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R())
    leaf.push([x + lean * s + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d - (kind === 2 ? 4 * s : 0)])
  }
  return `<ellipse cx="${n(x + lean * s)}" cy="${n(cy)}" rx="${n(rx * 1.25)}" ry="${n(ry * 1.15)}" fill="${kind === 2 ? GREEN : INDIGO}" opacity="0.38" filter="url(#bleed)"/>
    <path d="${trunk}${twig}" fill="${INK}" opacity="0.8"/>
    <path d="${dots(leaf, R, 2.6 * s)}" stroke="${INK}" stroke-width="${n(2.4 * s)}" stroke-linecap="round" opacity="0.78"/>`
}

function bush(x: number, y: number, s: number, R: () => number) {
  const at: P[] = []
  for (let k = 0; k < 14; k++) { const a = R() * Math.PI, d = Math.sqrt(R()); at.push([x + Math.cos(a) * 12 * s * d, y - 4 * s - Math.sin(a) * 8 * s * d]) }
  return `<ellipse cx="${n(x)}" cy="${n(y - 5 * s)}" rx="${n(14 * s)}" ry="${n(8 * s)}" fill="${GREEN}" opacity="0.45" filter="url(#bleed)"/>
    <path d="${dots(at, R, 2 * s)}" stroke="${INK}" stroke-width="${n(2 * s)}" stroke-linecap="round" opacity="0.72"/>`
}

function rock(x: number, y: number, R: () => number) {
  const out = hand([[x - 9, y], [x - 7, y - 7], [x - 1, y - 10], [x + 6, y - 7], [x + 9, y]], R, { step: 3, amp: 0.6 })
  return `<path d="${out}Z" fill="${INDIGO_LT}" opacity="0.6"/><path d="${out}" fill="none" stroke="${INK}" stroke-width="1.3" opacity="0.8"/>
    <path d="${dry([[x + 1, y - 8], [x + 4, y - 2]], 2, R, 2)}" stroke="${INK}" stroke-width="0.8" opacity="0.6"/>`
}

/** Moss dots along the rim and in the grass, kept off the paths and the places. */
function moss(R: () => number, busy: (p: P, r: number) => boolean) {
  const at: P[] = []
  const rim = frontRim()
  for (let c = 0, tries = 0; c < 9 && tries < 400; tries++) {
    const [x, y] = rim[Math.floor(R() * rim.length)]
    const p: P = [x + (480 - x) * 0.04, y - 4 - R() * 6]
    if (busy(p, 10) || !inside(coast, p)) continue
    c++
    for (let k = 0; k < 4 + R() * 4; k++) at.push([p[0] + (R() - 0.5) * 18, p[1] + (R() - 0.5) * 5])
  }
  return `<path d="${dots(at, R, 2)}" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" opacity="0.75"/>`
}

function pier(R: () => number) {
  const s = M.sites.pier, [bx, by] = T(s.at), L = (s.length ?? 110) * SY * 0.55, W = (s.width ?? 36) * SX * 0.7
  let planks = ''
  for (let t = 5; t < L; t += 6.5) planks += `M${n(bx - W / 2)} ${n(by + t)}h${n(W)}`
  let posts = ''
  for (const f of [0.35, 0.7, 1]) for (const sx of [-1, 1]) {
    const x = bx + sx * (W / 2 - 1), y = by + L * f
    posts += `M${n(x)} ${n(y)}v${n(6 + R() * 5)}`
  }
  const boat: P = [bx + 128, by + 150]
  return `<path d="${posts}" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity="0.6"/>
    <path d="M${n(bx - W / 2)} ${n(by)}h${n(W)}v${n(L)}h${n(-W)}Z" fill="${OCHRE_LT}" stroke="${LINE}" stroke-width="1.1"/>
    <path d="${planks}" stroke="${LINE}" stroke-width="0.6" opacity="0.55"/>
    <g transform="translate(${n(boat[0])} ${n(boat[1])})">
      <path d="M-24 0Q-26 -2 -28 -6Q0 -1 28 -6Q26 -2 24 0Q0 7 -24 0Z" fill="${OCHRE}" stroke="${LINE}" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M-8 -3v-9h14v8" fill="${WALL}" stroke="${LINE}" stroke-width="0.9"/>
      <path d="M-8 -12q7 -4 14 0" fill="none" stroke="${LINE}" stroke-width="0.9"/>
      <path d="M14 -3l16 -26" stroke="${LINE}" stroke-width="1"/>
      <path d="M-40 4q10 -2 20 0M22 4q12 -2 22 0" stroke="${INDIGO}" stroke-width="0.8" opacity="0.5" fill="none"/></g>`
}

/** 云中浮岛, in running script down the sky at the top right, and the painter's seal under it. */
function inscription() {
  const s = 0.33, x = 896, y0 = 60, step = 63
  const chars = ['云', '中', '浮', '岛'].map((c, i) => `<path transform="translate(${n(x - 100 * s)} ${n(y0 + i * step)}) scale(${s})" d="${GLYPHS[c]}"/>`).join('')
  // a white-on-red seal (白文), "MS" cut in squared strokes
  const sx = 880, sy = 340, z = 34
  const m = `M${sx + 5} ${sy + 27}V${sy + 7}l5 9 5 -9V${sy + 27}`
  const sS = `M${sx + 29} ${sy + 7}h-8v10h8v10h-8`
  return `<g fill="${INK}" opacity="0.9" filter="url(#rough)">${chars}</g>
    <g filter="url(#seal)"><rect x="${sx}" y="${sy}" width="${z}" height="${z}" rx="1.5" fill="${SEAL}"/>
      <path d="${m}${sS}" fill="none" stroke="${PAPER}" stroke-width="3.4" stroke-linecap="square" stroke-linejoin="miter"/></g>`
}

export function mapPainting() {
  const R = rng(29)
  const places: [P, number][] = [[site('about'), 64], [site('projects'), 62], [site('creative'), 70], [site('windmill'), 34],
    [site('chess'), 34], [site('games'), 22], [site('contact'), 24], [site('map'), 40], [T([M.pond[0], M.pond[1]]), M.pond[2] + 6]]
  const busy = (p: P, r: number) =>
    places.some(([q, rr]) => Math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.2) < rr + r) ||
    M.paths.some((l) => lineDist(p, l.map(T)) < 12 + r)

  // things that stand up, back to front
  const ups: { y: number; svg: string }[] = []
  M.trees.forEach(([x, y, s], i) => { const [tx, ty] = T([x, y]); ups.push({ y: ty, svg: tree(tx, ty, s * 1.1, i % 3, R) }) })
  for (const [x, y, s] of M.bushes) { const [bx, by] = T([x, y]); ups.push({ y: by, svg: bush(bx, by, s * 1.2, R) }) }
  for (const p of M.rocks) { const [x, y] = T(p); ups.push({ y, svg: rock(x, y, R) }) }
  ups.sort((a, b) => a.y - b.y)

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">
    ${paintingDefs()}<defs><clipPath id="paper"><rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}"/></clipPath></defs>
    ${mount()}
    <g clip-path="url(#paper)">
      ${sky()}
      ${underside(R)}
      ${surface(R)}
      ${hills(R)}${trails(R)}${water(R)}${moss(R, busy)}
      ${ups.map((u) => u.svg).join('')}
      ${mist(R)}
      ${pier(R)}
      ${inscription()}
    </g>
  </svg>`
}

// ------------------------------------------------------------------ the live layer: what moves or can be pointed at

function liveDefs() {
  return `<defs>
    <radialGradient id="mp-sun"><stop offset="0.7" stop-color="${VERMILION}" stop-opacity="0.82"/><stop offset="1" stop-color="${VERMILION}" stop-opacity="0"/></radialGradient>
    <radialGradient id="mp-moonhalo"><stop offset="0.35" stop-color="#3b4a63" stop-opacity="0.35"/><stop offset="1" stop-color="#3b4a63" stop-opacity="0"/></radialGradient>
    <radialGradient id="mp-lamp"><stop offset="0" stop-color="#ffd98a" stop-opacity="0.85"/><stop offset="1" stop-color="#ffb04a" stop-opacity="0"/></radialGradient>
    <radialGradient id="mp-halo"><stop offset="0" stop-color="${VERMILION}" stop-opacity="0.2"/><stop offset="1" stop-color="${VERMILION}" stop-opacity="0"/></radialGradient>
    <radialGradient id="mp-shade"><stop offset="0" stop-color="${INK}" stop-opacity="0.22"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></radialGradient>
    <radialGradient id="mp-bloom"><stop offset="0" stop-color="${ROUGE_LT}" stop-opacity="0.55"/><stop offset="1" stop-color="${ROUGE_LT}" stop-opacity="0"/></radialGradient>
  </defs>`
}

const shade = (x: number, y: number, rx: number) => `<ellipse cx="${n(x + 3)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(rx * 0.22)}" fill="url(#mp-shade)"/>`
/** A few strokes of grass either side of a thing's foot, so it stands in the ground rather than on it. */
const tufts = (x: number, y: number, w: number) =>
  `<path d="M${n(x - w - 6)} ${n(y + 1)}l2 -5M${n(x - w - 2)} ${n(y + 1)}l-1 -6M${n(x - w + 1)} ${n(y + 1)}l2.5 -4M${n(x + w - 1)} ${n(y + 1)}l-2 -5M${n(x + w + 3)} ${n(y + 1)}l1 -6M${n(x + w + 6)} ${n(y + 1)}l-2.5 -4" stroke="${INK}" stroke-width="0.9" stroke-linecap="round" opacity="0.6"/>`

function lantern(x: number, y: number) {
  return `<g class="mp-lamp"><circle class="mp-night" cx="${n(x)}" cy="${n(y - 11)}" r="14" fill="url(#mp-lamp)"/>
    <circle class="mp-night" cx="${n(x)}" cy="${n(y - 11)}" r="2.2" fill="#ffe3a0"/></g>`
}

/** The windmill on its hill, its sails turning slowly. A landmark, not a place to go. */
function windmill() {
  const [x, y] = site('windmill'), hy = y - 64
  const sails = [0, 90, 180, 270].map((r) => `<g transform="rotate(${r + 24} ${n(x)} ${n(hy)})">
      <path d="M${n(x)} ${n(hy)}v-40" stroke="${LINE}" stroke-width="1.3"/>
      <path d="M${n(x + 1)} ${n(hy - 9)}h7v-30h-7M${n(x + 1)} ${n(hy - 19)}h7M${n(x + 1)} ${n(hy - 29)}h7" fill="${WALL}" fill-opacity="0.85" stroke="${LINE}" stroke-width="0.8"/></g>`).join('')
  return `<g class="mp-windmill">${shade(x, y, 22)}
    <path d="M${n(x - 14)} ${n(y)}L${n(x - 9)} ${n(y - 58)}H${n(x + 9)}L${n(x + 14)} ${n(y)}Z" fill="${WALL}" stroke="${LINE}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M${n(x - 13)} ${n(y - 14)}h26M${n(x - 12)} ${n(y - 29)}h24M${n(x - 11)} ${n(y - 44)}h22" stroke="${LINE}" stroke-width="0.6" opacity="0.45"/>
    <path d="M${n(x + 2)} ${n(y - 58)}L${n(x + 4)} ${n(y)}" stroke="${OCHRE}" stroke-width="7" opacity="0.25"/>
    <path d="M${n(x - 4)} ${n(y)}v-9a4 4 0 0 1 8 0v9" fill="${WOOD}" stroke="${LINE}" stroke-width="0.9"/>
    <rect class="mp-window" x="${n(x - 3)}" y="${n(y - 40)}" width="6" height="7" rx="3" fill="#6b5a48" stroke="${LINE}" stroke-width="0.8"/>
    <path d="M${n(x - 12)} ${n(y - 57)}Q${n(x)} ${n(y - 82)} ${n(x + 12)} ${n(y - 57)}Z" fill="#a95a43" stroke="${LINE}" stroke-width="1.2" stroke-linejoin="round"/>
    <g class="mp-sails" style="transform-origin:${n(x)}px ${n(hy)}px">${sails}
      <circle cx="${n(x)}" cy="${n(hy)}" r="2.6" fill="${WOOD}" stroke="${LINE}" stroke-width="0.9"/></g></g>`
}

/** "You are here": the signpost on the plaza, where the map is unrolled. */
function signpost() {
  const [x, y] = site('map')
  return `<g class="mp-here">
    <ellipse cx="${n(x)}" cy="${n(y + 1)}" rx="11" ry="3.6" fill="none" stroke="${VERMILION}" stroke-width="1.4"/>
    <path d="M${n(x)} ${n(y)}v-34" stroke="${LINE}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M${n(x - 1)} ${n(y - 31)}h17l4 4 -4 4h-17z M${n(x + 1)} ${n(y - 19)}h-17l-4 4 4 4h17z" fill="${OCHRE_LT}" stroke="${LINE}" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M${n(x - 4)} ${n(y - 36)}h8l-4 -5z" fill="#a95a43" stroke="${LINE}" stroke-width="0.8"/>
    <text x="${n(x)}" y="${n(y + 18)}" class="mp-here-text">you are here</text></g>`
}

/** The sun by day (the red disc of 江山如此多娇), the moon by night, top left. */
function sunMoon() {
  const [x, y] = [150, 132]
  return `<circle class="mp-sun" cx="${x}" cy="${y}" r="24" fill="url(#mp-sun)"/>
    <g class="mp-moon"><circle cx="${x}" cy="${y}" r="70" fill="url(#mp-moonhalo)"/>
      <circle cx="${x}" cy="${y}" r="22" fill="#f6f1e2"/><circle cx="${x}" cy="${y}" r="22" fill="none" stroke="${INK}" stroke-width="0.6" opacity="0.3"/></g>`
}

// Each place drawn standing on its site in fine line (白描) with a light wash, about the size of the island's own.
const ART = {
  cottage(x: number, y: number) {
    return `${shade(x, y, 46)}${tufts(x, y, 34)}
      <path d="M${x - 34} ${y}V${y - 33}H${x + 34}V${y}Z" fill="${WALL}" stroke="${LINE}" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M${x + 16} ${y}V${y - 33}H${x + 34}V${y}Z" fill="${OCHRE_LT}" opacity="0.45"/>
      <path d="M${x - 34} ${y - 17}h18M${x + 16} ${y - 17}h18M${x - 25} ${y - 33}l9 16M${x + 25} ${y - 33}l-9 16M${x - 16} ${y}v-33M${x + 16} ${y}v-33" stroke="${WOOD}" stroke-width="1.4"/>
      <path d="M${x - 8} ${y}v-15a8 8 0 0 1 16 0v15" fill="#9b7a5c" stroke="${LINE}" stroke-width="1.1"/>
      <g class="mp-window"><rect x="${x - 29}" y="${y - 29}" width="10" height="9" fill="#e8d6a8" stroke="${LINE}" stroke-width="0.9"/>
        <rect x="${x + 19}" y="${y - 29}" width="10" height="9" fill="#e8d6a8" stroke="${LINE}" stroke-width="0.9"/></g>
      <path d="M${x - 24} ${y - 29}v9M${x + 24} ${y - 29}v9" stroke="${LINE}" stroke-width="0.6"/>
      <path d="M${x + 14} ${y - 56}v-18h9v22" fill="#c6ab8e" stroke="${LINE}" stroke-width="1.1" stroke-linejoin="round"/>
      <path class="mp-smoke" d="M${x + 18} ${y - 78}c-5 -5 4 -9 -1 -15c-4 -5 4 -8 1 -14" fill="none" stroke="${INK}" stroke-width="0.9" stroke-linecap="round" opacity="0.35"/>
      <path d="M${x - 42} ${y - 31}L${x - 25} ${y - 66}H${x + 25}L${x + 42} ${y - 31}Z" fill="#b8604a" fill-opacity="0.85" stroke="${LINE}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M${x - 37} ${y - 41}h74M${x - 32} ${y - 51}h64M${x - 28} ${y - 60}h56" stroke="${LINE}" stroke-width="0.6" opacity="0.45"/>
      <path d="M${x - 30} ${y - 31}l4 -10M${x - 18} ${y - 31}l3 -10M${x - 6} ${y - 31}l1 -10M${x + 6} ${y - 31}l-1 -10M${x + 18} ${y - 31}l-3 -10M${x + 30} ${y - 31}l-4 -10" stroke="${LINE}" stroke-width="0.5" opacity="0.4"/>
      <path d="M${x - 42} ${y - 31}L${x - 25} ${y - 66}" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>`
  },
  tree(x: number, y: number) {
    const R = rng(77)
    // the trunk and limbs in dark, half-dry ink
    const limbs: P[][] = [
      [[x - 2, y], [x - 4, y - 18], [x - 8, y - 34], [x - 30, y - 54], [x - 54, y - 60]],
      [[x - 5, y - 26], [x + 10, y - 44], [x + 36, y - 58], [x + 58, y - 60]],
      [[x - 7, y - 32], [x - 4, y - 56], [x + 4, y - 80]],
    ]
    const trunk = brush([[x - 1, y + 1], [x - 4, y - 16], [x - 7, y - 32]], 13, R, { start: 0.02, end: 0.2, jit: 0.15 })
    const limbD = limbs.map((l, i) => brush(l, [8, 7, 6][i], R, { start: 0.02, end: 0.75, jit: 0.2 })).join('')
    let twigs = ''
    for (const l of limbs) {
      const end = l[l.length - 1]
      for (let k = 0; k < 4; k++) twigs += brush(arc(end, -Math.PI / 2 + (R() - 0.5) * 2.6, 9 + R() * 14, (R() - 0.5) * 5), 1.5, R, { start: 0.05, end: 0.8 })
    }
    // blossom in rouge, a few white, a dark eye in some
    const clusters: [number, number, number, number][] = [[x - 40, y - 66, 30, 18], [x + 40, y - 66, 32, 18], [x + 2, y - 86, 34, 18], [x - 2, y - 62, 30, 14]]
    let bloom = '', petals = '', eyes = ''
    for (const [cx, cy, rx, ry] of clusters) {
      bloom += `<ellipse cx="${cx}" cy="${cy}" rx="${rx * 1.4}" ry="${ry * 1.5}" fill="url(#mp-bloom)"/>`
      for (let k = 0; k < 26; k++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()), bx = cx + Math.cos(a) * rx * d, by = cy + Math.sin(a) * ry * d, r = 1.8 + R() * 1.8
        const c = R() < 0.62 ? ROUGE : R() < 0.75 ? ROUGE_LT : '#f7efe9'
        petals += `<circle cx="${n(bx)}" cy="${n(by)}" r="${n(r)}" fill="${c}"/>`
        if (R() < 0.25) eyes += `<circle cx="${n(bx)}" cy="${n(by)}" r="0.7"/>`
      }
    }
    return `${shade(x, y, 58)}${bloom}
      <path d="${trunk}${limbD}${twigs}" fill="${INK}" opacity="0.88"/>
      <path d="${dry([[x + 2, y - 2], [x - 2, y - 20], [x - 5, y - 30]], 7, R, 3)}" stroke="${PAPER}" stroke-width="0.8" opacity="0.5"/>
      <g opacity="0.9">${petals}</g><g fill="${INK}" opacity="0.7">${eyes}</g>`
  },
  /** The Arcade's cabinet, on its own site beside the tree (task 78): its own place on the map, with its own name. */
  arcade(x: number, y: number) {
    return `<g class="mp-arcade">${shade(x, y, 15)}${tufts(x, y, 12)}
      <path d="M${x - 10} ${y}V${y - 24}l-2 -14h24l-2 14V${y}Z" fill="#8193a6" stroke="${LINE}" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M${x - 12} ${y - 38}h24v-5h-24z" fill="${OCHRE_LT}" stroke="${LINE}" stroke-width="0.9"/>
      <rect class="mp-screen" x="${x - 7}" y="${y - 35}" width="14" height="10" rx="1" fill="#c6dfd2" stroke="${LINE}" stroke-width="0.8"/>
      <path d="M${x - 10} ${y - 21}h20l2 4h-24z" fill="#6c7f93" stroke="${LINE}" stroke-width="0.8"/>
      <circle cx="${x - 4}" cy="${y - 19.5}" r="1.2" fill="${VERMILION}"/><circle cx="${x + 3}" cy="${y - 19.5}" r="1.1" fill="${LAMP}"/></g>`
  },
  workshop(x: number, y: number) {
    return `${shade(x, y, 46)}${tufts(x, y, 36)}
      <path d="M${x - 36} ${y}V${y - 32}H${x + 36}V${y}Z" fill="#e2d1b0" stroke="${LINE}" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M${x + 18} ${y}V${y - 32}H${x + 36}V${y}Z" fill="${OCHRE}" opacity="0.3"/>
      <path d="M${x - 28} ${y}v-32M${x - 20} ${y}v-32M${x + 20} ${y}v-32M${x + 28} ${y}v-32" stroke="${LINE}" stroke-width="0.6" opacity="0.4"/>
      <path d="M${x - 13} ${y}V${y - 24}H${x + 13}V${y}" fill="#6b5442" stroke="${LINE}" stroke-width="1.1"/>
      <path d="M${x - 11} ${y - 8}h22v-3h-22z" fill="${OCHRE_LT}" stroke="${LINE}" stroke-width="0.7"/>
      <path d="M${x - 44} ${y - 30}L${x - 32} ${y - 60}H${x + 32}L${x + 44} ${y - 30}Z" fill="#6e9590" fill-opacity="0.85" stroke="${LINE}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M${x - 28} ${y - 60}l-9 29M${x - 14} ${y - 60}l-5 29M${x} ${y - 60}v29M${x + 14} ${y - 60}l5 29M${x + 28} ${y - 60}l9 29" stroke="${LINE}" stroke-width="0.7" opacity="0.5"/>
      <path d="M${x - 44} ${y - 30}L${x - 32} ${y - 60}" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
      <g transform="translate(${x + 26} ${y - 18})"><circle r="6" fill="${WALL}" stroke="${LINE}" stroke-width="0.9"/>
        <circle r="2.2" fill="none" stroke="${LINE}" stroke-width="0.9"/><path d="M0 -6v-2.5M0 6v2.5M-6 0h-2.5M6 0h2.5M-4.3 -4.3l-1.7 -1.7M4.3 4.3l1.7 1.7M4.3 -4.3l1.7 -1.7M-4.3 4.3l-1.7 1.7" stroke="${LINE}" stroke-width="1"/></g>`
  },
  mailbox(x: number, y: number) {
    return `${shade(x, y, 14)}${tufts(x, y, 5)}
      <path d="M${x} ${y}v-24" stroke="${WOOD}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M${x - 11} ${y - 22}v-11a7 7 0 0 1 7 -7h8a7 7 0 0 1 7 7v11z" fill="${VERMILION}" stroke="${LINE}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M${x - 4} ${y - 40}a7 7 0 0 0 -7 7" fill="none" stroke="${WALL}" stroke-width="1" opacity="0.6"/>
      <path d="M${x + 11} ${y - 31}h3v-12h6v5h-6" fill="#d6a64c" stroke="${LINE}" stroke-width="0.9" stroke-linejoin="round"/>`
  },
  chess(x: number, y: number) {
    let cells = ''
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      if ((i + j) % 2) continue
      cells += `M${x - 16 + i * 8 + j * 2} ${y - 20 + j * 4.5}h8l1 4.5h-8z`
    }
    return `${shade(x, y, 28)}${tufts(x, y, 30)}
      <path d="M${x - 11} ${y - 11}l-2 11M${x + 11} ${y - 11}l2 11" stroke="${WOOD}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M${x - 18} ${y - 20}h32l4 9h-32z" fill="${WALL}" stroke="${LINE}" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="${cells}" fill="${INK}" opacity="0.7"/>
      <path d="M${x - 8} ${y - 22}v-6m-2.5 0h5M${x - 8} ${y - 31}v3" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="${x + 7}" cy="${y - 25}" r="2.2" fill="${WALL}" stroke="${LINE}" stroke-width="0.9"/><path d="M${x + 4.5} ${y - 22}h5" stroke="${LINE}" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M${x - 33} ${y - 8}a5 2.4 0 0 0 10 0a5 2.4 0 0 0 -10 0v6a5 2.4 0 0 0 10 0v-6" fill="${OCHRE_LT}" stroke="${LINE}" stroke-width="0.9"/>
      <path d="M${x + 23} ${y - 8}a5 2.4 0 0 0 10 0a5 2.4 0 0 0 -10 0v6a5 2.4 0 0 0 10 0v-6" fill="${OCHRE_LT}" stroke="${LINE}" stroke-width="0.9"/>`
  },
}

// ------------------------------------------------------------------ labels

/**
 * A place's name in a small ruled cartouche, as old Chinese maps label their towns and temples, and where it goes in
 * italics under it. `label` is the cartouche's centre from the place's foot; a label to one side (|x| > |y|) is
 * instead pinned by its near edge, `x` from the place, so it keeps its distance whatever the name's length.
 */
const LABEL_H = 25, LABEL_SIZE = 13.5, PAD = 12, STAMP_PAD = 14
const guessWidth = (text: string, hasStamp = false) => text.length * LABEL_SIZE * 0.82 + PAD * 2 + (hasStamp ? STAMP_PAD : 0)
function label(p: MapPlace, x: number, y: number, off: P, cls: string) {
  const side = Math.abs(off[0]) > Math.abs(off[1]) ? Math.sign(off[0]) : 0
  const stamp = p.icon ? MAP_STAMPS[p.icon] : undefined
  const ly = y + off[1], w = guessWidth(p.name, !!stamp)
  const pin = x + off[0]                                     // the centre, or for a side label its near edge
  const lx = side ? pin + side * (w / 2) : pin
  const tx = stamp ? lx + 8 : lx
  // on a small sheet the label grows (--fs) away from its place, from the edge nearest it, so it never covers it
  const [ax, ay] = side ? [pin, ly] : [lx, ly + (off[1] < 0 ? LABEL_H / 2 : -LABEL_H / 2)]
  const subY = off[1] < 0 && !side ? ly - LABEL_H / 2 - 11 : ly + LABEL_H / 2 + 12
  return `<g class="mp-label ${cls}" style="--bx:${n(ax)}px;--by:${n(ay)}px" data-pin="${n(pin)}" data-side="${side}"${stamp ? ' data-stamp="1"' : ''}>
      <rect class="mp-box" x="${n(lx - w / 2)}" y="${n(ly - LABEL_H / 2)}" width="${n(w)}" height="${LABEL_H}"/>
      <rect class="mp-box-in" x="${n(lx - w / 2 + 2.5)}" y="${n(ly - LABEL_H / 2 + 2.5)}" width="${n(w - 5)}" height="${LABEL_H - 5}"/>
      ${stamp ? `<g class="mp-stamp" transform="translate(${n(lx - w / 2 + 14.5)} ${n(ly)})">${stamp}</g>` : ''}
      <text class="mp-label-text" x="${n(tx)}" y="${n(ly + 0.5)}" font-size="${LABEL_SIZE}"${p.nameKey ? ` ${copyAttr(p.nameKey)}` : ''}>${escCopy(p.name.toUpperCase())}</text>
      <text class="mp-sub" x="${n(lx)}" y="${n(subY)}"${p.subKey ? ` ${copyAttr(p.subKey)}` : ''}>${escCopy(p.sub.toLowerCase())}</text></g>`
}
const tag = (p: MapPlace, x: number, y: number) => `<a class="mp-tag" href="${p.href}" data-place="${p.id}" tabindex="-1" aria-hidden="true">
    ${label(p, x, y, p.label, 'mp-big')}${label(p, x, y, p.small ?? p.label, 'mp-small')}</a>`

/**
 * Size each cartouche to its lettering, once the font is in. Only the labels on show are measured (hidden text has no
 * size), so call it again when the layout changes.
 */
export function fitLabels(root: Element) {
  const labels = [...root.querySelectorAll<SVGGElement>('.mp-label')].map((group) => {
    const [name, sub] = group.querySelectorAll<SVGTextElement>('text')
    const stamp = group.querySelector<SVGGElement>('.mp-stamp')
    return { group, name, sub, stamp, tw: name.getComputedTextLength() }
  })
  for (const { group, name, sub, stamp, tw } of labels) {
    if (!tw) continue
    const w = tw + PAD * 2 + (stamp ? STAMP_PAD : 0), pin = Number(group.dataset.pin), side = Number(group.dataset.side)
    const cx = side ? pin + side * (w / 2) : pin
    const [box, inner] = group.querySelectorAll('rect')
    box.setAttribute('x', n(cx - w / 2)); box.setAttribute('width', n(w))
    inner.setAttribute('x', n(cx - w / 2 + 2.5)); inner.setAttribute('width', n(w - 5))
    name.setAttribute('x', n(stamp ? cx + 8 : cx)); sub.setAttribute('x', n(cx))
    if (stamp) {
      const ly = Number(name.getAttribute('y')) - 0.5
      stamp.setAttribute('transform', `translate(${n(cx - w / 2 + 14.5)} ${n(ly)})`)
    }
  }
}

// ------------------------------------------------------------------ the whole sheet

export function drawMap(places: MapPlace[], paintingUrl: string, titleText = "Matthew's Island") {
  const ups: { y: number; svg: string }[] = []
  for (const p of M.lanterns) { const [x, y] = T(p); ups.push({ y, svg: lantern(x, y) }) }
  ups.push({ y: site('windmill')[1], svg: windmill() })
  ups.push({ y: site('map')[1], svg: signpost() })
  // a place's drawing stands among the other things; its label is in a layer above everything, so nothing hides it
  // (a second, unfocusable link to the same place: map.ts lights both together)
  let tags = ''
  for (const p of places) {
    const [x, y] = site(p.id), h = p.hit
    ups.push({
      y, svg: `<g role="listitem"><a class="mp" href="${p.href}" data-place="${p.id}" aria-label="${escCopy(p.aria)}" style="--fx:${n(x)}px;--fy:${n(y)}px">
        <g class="mp-pop">
          <ellipse class="mp-glow" cx="${n(x)}" cy="${n(y - h * 0.3)}" rx="${n(h * 1.5)}" ry="${n(h * 1.05)}" fill="url(#mp-halo)"/>
          <ellipse class="mp-ring" cx="${n(x)}" cy="${n(y + 1)}" rx="${n(h * 0.85)}" ry="${n(h * 0.2)}" fill="none"/>
          <g class="mp-art"><g class="mp-sway">${ART[p.art](x, y)}</g></g>
          <ellipse class="mp-hit" cx="${n(x)}" cy="${n(y - h * 0.55)}" rx="${h}" ry="${n(h * 0.85)}" data-hit="${h}"${p.art === 'arcade' ? ' data-cap="34"' : ''}/>
        </g></a></g>`,
    })
    tags += tag(p, x, y)
  }
  ups.sort((a, b) => a.y - b.y)

  return `<svg class="map-svg" viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg">
    ${liveDefs()}
    <image href="${paintingUrl}" width="1000" height="1000" preserveAspectRatio="none"/>
    <rect class="mp-dusk" x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}"/>
    ${sunMoon()}
    <text class="mp-colophon" transform="translate(852 66) rotate(90)"${isCopyOverridden('mapLabels.title') ? ' data-copy-edited="1"' : ''}>${escCopy(titleText)}</text>
    <g role="list" aria-label="Places on the island">${ups.map((u) => u.svg).join('')}</g>
    <g class="mp-tags">${tags}</g>
  </svg>`
}
