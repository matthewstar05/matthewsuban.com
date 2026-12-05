// The island map's drawing (src/ui/map.ts): a hand-inked fantasy map on parchment, drawn in SVG from the island's own
// layout (src/assets/map/drawing.json, written by blender/render_map.py). Ink lines wobble the way a pen does, land and
// water get watercolour washes, the rocky underside hangs below the island, the sea of clouds curls round it, and every
// place you can go is drawn as a little illustration that is itself the link.
import drawing from '../assets/map/drawing.json'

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
const site = (id: string) => M.sites[id].at

/** A place you can go: drawn by `art`, named on a ribbon at `banner` (offset from the site), `sub` shown on hover. */
export interface MapPlace { id: string; href: string; name: string; sub: string; aria: string; art: keyof typeof ART; banner: P; hit: number; scale: number }

// ------------------------------------------------------------------ palette
const INK = '#4a3423'
const PAPER = '#f3e4c2'
const PAPER_HI = '#f9efd8'
const RIBBON = '#f7ebcf'
const RIBBON_DARK = '#e2c995'
const LEAF = '#9db171'
const LEAF_DARK = '#768d50'
const WATER = '#a5cdd2'
const WATER_DARK = '#6e9fa8'
const TRAIL = '#e4cb98'
const PINK = '#ee9fb8'
const RED = '#c4623d'
const TEAL = '#6fa097'
const WOOD = '#b07c4e'
const WOOD_LIGHT = '#d4ab78'
const WARM = '#f6d27c'

// ------------------------------------------------------------------ helpers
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

/** The pen's tremor: each point nudged a little. */
const wobble = (pts: P[], amp: number, R: () => number): P[] => pts.map(([x, y]) => [x + (R() - 0.5) * 2 * amp, y + (R() - 0.5) * 2 * amp])

/** A hand-drawn line: resampled, wobbled and smoothed. */
const hand = (pts: P[], R: () => number, { step = 12, amp = 1.2, closed = false } = {}) => curve(wobble(resample(pts, step, closed), amp, R), closed)

const circlePts = (cx: number, cy: number, r: number, k = 28, R?: () => number, rough = 0): P[] =>
  Array.from({ length: k }, (_, i) => {
    const a = (i / k) * Math.PI * 2, rr = r * (1 + (R ? (R() - 0.5) * rough : 0))
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.98]
  })

function inside(poly: P[], [x, y]: P) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
function segDist([px, py]: P, [ax, ay]: P, [bx, by]: P) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0
  return Math.hypot(px - ax - dx * t, py - ay - dy * t)
}
const lineDist = (p: P, line: P[]) => line.slice(1).reduce((m, b, i) => Math.min(m, segDist(p, line[i], b)), Infinity)

/** A scalloped canopy or cloud outline round (cx, cy). */
function scallop(cx: number, cy: number, r: number, bumps: number, R: () => number, squash = 1) {
  const a0 = R() * Math.PI
  const at = (a: number, rr: number): P => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * squash]
  let d = ''
  for (let i = 0; i <= bumps; i++) {
    const a = a0 + (i / bumps) * Math.PI * 2
    const p = at(a, r * (0.94 + R() * 0.1))
    if (i === 0) { d = `M${pt(p)}`; continue }
    const mid = a - Math.PI / bumps
    const c = at(mid, r * (1.22 + R() * 0.12))
    d += `Q${pt(c)} ${pt(p)}`
  }
  return d + 'Z'
}

// ------------------------------------------------------------------ parchment, frame and the sky round the island

function grainTile() {
  // fine paper grain and a few fibres, painted once into a small tile
  const c = document.createElement('canvas'); c.width = c.height = 160
  const g = c.getContext('2d')
  if (!g) return ''
  const img = g.createImageData(160, 160), R = rng(5)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 255 - R() * 34
    img.data[i] = v; img.data[i + 1] = v * 0.97; img.data[i + 2] = v * 0.92; img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  g.strokeStyle = 'rgba(120, 90, 50, 0.16)'; g.lineWidth = 0.7
  for (let k = 0; k < 22; k++) {
    const x = R() * 160, y = R() * 160, a = R() * Math.PI, l = 6 + R() * 16
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke()
  }
  return c.toDataURL('image/png')
}

function defs(coastD: string) {
  const grain = grainTile()
  return `<defs>
    <pattern id="mp-grain" width="160" height="160" patternUnits="userSpaceOnUse"><image href="${grain}" width="160" height="160"/></pattern>
    <radialGradient id="mp-burn" cx="50%" cy="50%" r="72%">
      <stop offset="0.62" stop-color="#8a5a2b" stop-opacity="0"/><stop offset="0.9" stop-color="#8a5a2b" stop-opacity="0.2"/>
      <stop offset="1" stop-color="#6e4420" stop-opacity="0.42"/></radialGradient>
    <radialGradient id="mp-land" cx="50%" cy="46%" r="52%">
      <stop offset="0" stop-color="#cdd59f"/><stop offset="0.75" stop-color="#b8c68a"/><stop offset="1" stop-color="#a3b676"/></radialGradient>
    <linearGradient id="mp-rock" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#cdb895"/><stop offset="0.55" stop-color="#b39a77"/><stop offset="1" stop-color="#8f775b"/></linearGradient>
    <radialGradient id="mp-halo"><stop offset="0" stop-color="#fff6d9" stop-opacity="0.95"/><stop offset="1" stop-color="#fff6d9" stop-opacity="0"/></radialGradient>
    <radialGradient id="mp-lamp"><stop offset="0" stop-color="#ffd977" stop-opacity="0.9"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
    <filter id="mp-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="7"/></filter>
    <filter id="mp-softer" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
    <clipPath id="mp-isle"><path d="${coastD}"/></clipPath>
  </defs>`
}

function parchment(R: () => number) {
  const stain = (cx: number, cy: number, r: number) => {
    const ring = hand(circlePts(cx, cy, r, 22, R, 0.18), R, { step: 14, amp: 2.5, closed: true })
    return `<path d="${ring}" fill="#a0703a" fill-opacity="0.045" stroke="#9a6a35" stroke-opacity="0.13" stroke-width="2.4"/>`
  }
  return `<rect width="1000" height="1000" fill="${PAPER}"/>
    <rect width="1000" height="1000" fill="url(#mp-grain)" style="mix-blend-mode:multiply" opacity="0.6"/>
    ${stain(860, 140, 46)}${stain(120, 905, 58)}${stain(905, 600, 22)}
    <rect width="1000" height="1000" fill="url(#mp-burn)"/>
    <rect x="20" y="20" width="960" height="960" fill="none" stroke="${INK}" stroke-width="2.4" opacity="0.75"/>
    <rect x="28" y="28" width="944" height="944" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.6"/>
    ${[[28, 28, 1, 1], [972, 28, -1, 1], [28, 972, 1, -1], [972, 972, -1, -1]].map(([x, y, sx, sy]) =>
      `<path d="M${x} ${y + sy * 34}q${sx * 4} ${-sy * 26} ${sx * 34} ${-sy * 34}M${x + sx * 10} ${y + sy * 22}q${sx * 3} ${-sy * 9} ${sx * 12} ${-sy * 12}" fill="none" stroke="${INK}" stroke-width="1.3" opacity="0.6"/>`).join('')}`
}

/** A curled cloud motif, as old maps draw wind and weather. */
function cloud(cx: number, cy: number, w: number, flip = false) {
  const s = w / 120, f = flip ? -1 : 1
  const X = (x: number) => n(cx + x * s * f), Y = (y: number) => n(cy + y * s)
  const body = `M${X(-60)} ${Y(8)}C${X(-66)} ${Y(-8)} ${X(-52)} ${Y(-20)} ${X(-38)} ${Y(-14)}C${X(-36)} ${Y(-34)} ${X(-12)} ${Y(-42)} ${X(0)} ${Y(-28)}` +
    `C${X(8)} ${Y(-48)} ${X(40)} ${Y(-46)} ${X(42)} ${Y(-22)}C${X(58)} ${Y(-26)} ${X(70)} ${Y(-10)} ${X(62)} ${Y(4)}C${X(66)} ${Y(14)} ${X(54)} ${Y(20)} ${X(44)} ${Y(14)}` +
    `L${X(-40)} ${Y(14)}C${X(-50)} ${Y(18)} ${X(-62)} ${Y(16)} ${X(-60)} ${Y(8)}Z`
  const curls = `M${X(-38)} ${Y(-14)}c${n(2 * s * f)} ${n(6 * s)} ${n(10 * s * f)} ${n(8 * s)} ${n(14 * s * f)} ${n(2 * s)}` +
    `M${X(0)} ${Y(-28)}c${n(4 * s * f)} ${n(7 * s)} ${n(14 * s * f)} ${n(8 * s)} ${n(18 * s * f)} 0M${X(42)} ${Y(-22)}c${n(1 * s * f)} ${n(7 * s)} ${n(8 * s * f)} ${n(10 * s)} ${n(14 * s * f)} ${n(6 * s)}` +
    `M${X(-30)} ${Y(14)}c${n(-6 * s * f)} ${n(6 * s)} ${n(-2 * s * f)} ${n(14 * s)} ${n(6 * s * f)} ${n(12 * s)}c${n(6 * s * f)} ${n(-2 * s)} ${n(4 * s * f)} ${n(-8 * s)} ${n(-1 * s * f)} ${n(-7 * s)}`
  return `<g class="mp-cloud"><path d="${body}" fill="${PAPER_HI}" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="${curls}" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" opacity="0.6"/>
    <path d="M${X(-44)} ${Y(20)}h${n(70 * s * f)}M${X(-24)} ${Y(26)}h${n(58 * s * f)}" stroke="${INK}" stroke-width="1" opacity="0.35" stroke-linecap="round"/></g>`
}

function birds(x: number, y: number, k: number, R: () => number) {
  let d = ''
  for (let i = 0; i < k; i++) {
    const bx = x + (R() - 0.5) * 70, by = y + (R() - 0.5) * 34, s = 5 + R() * 4
    d += `M${n(bx - s)} ${n(by)}q${n(s * 0.5)} ${n(-s * 0.7)} ${n(s)} 0q${n(s * 0.5)} ${n(-s * 0.7)} ${n(s)} 0`
  }
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>`
}

function swirl(cx: number, cy: number, r: number) {
  const pts: P[] = []
  for (let i = 0; i <= 80; i++) { const a = i * 0.22, rr = (r * i) / 80; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]) }
  return `<path d="${curve(pts)}" fill="none" stroke="${INK}" stroke-width="1.3" opacity="0.55"/>`
}

/** The sea of clouds' echo lines round the coast, offset outwards from the island's middle. */
function echoes(coast: P[], R: () => number) {
  const [cx, cy] = [500, 500]
  return [[14, 0.6, ''], [30, 0.38, ''], [50, 0.24, '7 8']].map(([d, o, dash]) => {
    const pts = coast.map(([x, y]): P => { const l = Math.hypot(x - cx, y - cy); return [cx + ((x - cx) * (l + (d as number))) / l, cy + ((y - cy) * (l + (d as number))) / l] })
    return `<path d="${hand(pts, R, { step: 16, amp: 1.6, closed: true })}" fill="none" stroke="${INK}" stroke-width="1.2" opacity="${o}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
  }).join('')
}

// ------------------------------------------------------------------ the island

/** The rock hanging under the near half of the island: strata, hatching, roots and dripping points. */
function underside(coast: P[], R: () => number) {
  const lower = coast.filter(([, y]) => y > 486).sort((a, b) => a[0] - b[0])
  const depth = (x: number, y: number) => Math.max(0, (y - 486) / 340) ** 0.55 * 92 * (0.85 + 0.3 * Math.sin(x * 0.05))
  const bottom: P[] = []
  for (let i = lower.length - 1; i >= 0; i -= 2) {
    const [x, y] = lower[i]
    const d = depth(x, y)
    bottom.push([x, y + d * 0.8])
    if (d > 26 && R() < 0.45) bottom.push([x - 6, y + d * (1.1 + R() * 0.55)], [x - 12, y + d * 0.82])
  }
  const shape = `M${pt(lower[0])}` + lower.slice(1).map((p) => `L${pt(p)}`).join('') + bottom.map((p) => `L${pt(p)}`).join('') + 'Z'
  let strata = '', hatch = '', roots = ''
  for (const f of [0.3, 0.55]) {
    const line = lower.filter((_, i) => i % 3 === 0).map(([x, y]): P => [x, y + depth(x, y) * f + (R() - 0.5) * 4])
    strata += `<path d="${curve(line)}" fill="none" stroke="${INK}" stroke-width="1.1" opacity="0.42"/>`
  }
  for (let i = 2; i < lower.length - 2; i += 2) {
    const [x, y] = lower[i], d = depth(x, y)
    if (d < 10) continue
    hatch += `M${n(x)} ${n(y + 4)}l${n((R() - 0.5) * 2)} ${n(d * (0.35 + R() * 0.4))}`
    if (R() < 0.12) roots += `M${n(x)} ${n(y + 2)}q${n(6 + R() * 6)} ${n(d * 0.6)} ${n((R() - 0.5) * 10)} ${n(d * (1.1 + R() * 0.5))}`
  }
  return `<g class="mp-under"><path d="${shape}" fill="url(#mp-rock)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    ${strata}<path d="${hatch}" fill="none" stroke="${INK}" stroke-width="1" opacity="0.26"/>
    <path d="${roots}" fill="none" stroke="#6b4a2e" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/></g>`
}

/** Watercolour: a few soft blooms of lighter and deeper green, the way a wash dries unevenly. */
function washes(R: () => number) {
  let out = ''
  for (let i = 0; i < 14; i++) {
    const a = R() * Math.PI * 2, d = 60 + R() * 250, x = 500 + Math.cos(a) * d, y = 500 + Math.sin(a) * d * 0.95
    const light = i % 3 !== 0
    out += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(40 + R() * 60)}" ry="${n(26 + R() * 40)}" fill="${light ? '#e2e3ae' : '#8fa766'}" opacity="${light ? 0.45 : 0.3}"/>`
  }
  return `<g filter="url(#mp-soft)">${out}</g>`
}

function land(coastD: string, coast: P[], R: () => number) {
  // cliff ticks round the far half of the rim, where you look down on it
  let ticks = ''
  coast.forEach(([x, y], i) => {
    if (i % 3 || y > 500) return
    const l = Math.hypot(x - 500, y - 500), ux = (x - 500) / l, uy = (y - 500) / l
    ticks += `M${n(x + ux * 2)} ${n(y + uy * 2)}l${n(ux * (5 + R() * 5))} ${n(uy * (5 + R() * 5))}`
  })
  return `<path d="${coastD}" fill="url(#mp-land)"/>
    <g clip-path="url(#mp-isle)"><path d="${coastD}" fill="none" stroke="#728a4c" stroke-width="34" opacity="0.4" filter="url(#mp-soft)"/>${washes(R)}</g>
    <path d="${ticks}" stroke="${INK}" stroke-width="1.1" opacity="0.5"/>
    <path d="${hand(coast, R, { step: 9, amp: 0.9, closed: true })}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="${hand(coast, R, { step: 14, amp: 1.8, closed: true })}" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.5"/>`
}

/** Hills as the old maps draw them: humped outlines, the shadow side hatched, clustered round each rise of the land. */
function hills(R: () => number, avoid: (p: P, r: number) => boolean) {
  let wash = '', fill = '', ink = '', hatch = ''
  for (const [hx, hy, h, spread] of M.hills) {
    wash += `<ellipse cx="${n(hx)}" cy="${n(hy + 6)}" rx="${n(spread * 0.75)}" ry="${n(spread * 0.5)}"/>`
    const count = Math.round(1 + h * 1.2)
    const placed: P[] = []
    for (let i = 0, tries = 0; i < count && tries < 60; tries++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * spread * 0.55
      const p: P = [hx + Math.cos(a) * d, hy + Math.sin(a) * d * 0.6]
      const w = (26 + h * 7) * (i === 0 ? 1.15 : 0.7 + R() * 0.35)
      if (avoid(p, w * 0.45) || placed.some(([x, y]) => Math.abs(x - p[0]) < w * 0.55 && Math.abs(y - p[1]) < 14)) continue
      placed.push(p); i++
    }
    placed.sort((a, b) => a[1] - b[1])
    for (const [x, y] of placed) {
      const w = (26 + h * 7) * (0.75 + R() * 0.35), ht = w * (0.36 + R() * 0.1)
      // a rounded hump: lit on the left, its right flank in shade, a few strokes of hatching down the shaded slope
      const c: P[] = [[x - w / 2, y], [x - w * 0.36, y - ht * 1.3], [x + w * 0.22, y - ht * 1.36], [x + w / 2, y]]
      const at = (t: number): P => {
        const u = 1 - t
        return [u * u * u * c[0][0] + 3 * u * u * t * c[1][0] + 3 * u * t * t * c[2][0] + t * t * t * c[3][0],
          u * u * u * c[0][1] + 3 * u * u * t * c[1][1] + 3 * u * t * t * c[2][1] + t * t * t * c[3][1]]
      }
      const pts = Array.from({ length: 17 }, (_, k) => at(k / 16))
      const top = pts.reduce((b, p, k) => (p[1] < pts[b][1] ? k : b), 0)
      const arc = `M${pt(c[0])}C${pt(c[1])} ${pt(c[2])} ${pt(c[3])}`
      fill += `<path d="${arc}Z" fill="#c9d59a"/><path d="M${pts.slice(top).map(pt).join('L')}L${n(x + w * 0.08)} ${n(y)}Z" fill="#93ab68" opacity="0.6"/>`
      ink += `<path d="${arc}"/>`
      for (let k = top + 2; k < 15; k += 3) {
        const [hx2, hy2] = pts[k]
        hatch += `M${n(hx2 - 2)} ${n(hy2 + 3)}l${n(-w * 0.07)} ${n(ht * 0.32)}`
      }
    }
  }
  return `<g fill="#7f9752" opacity="0.28" filter="url(#mp-soft)">${wash}</g>
    <g>${fill}</g><path d="${hatch}" stroke="${INK}" stroke-width="1" opacity="0.5" stroke-linecap="round"/>
    <g fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round">${ink}</g>`
}

/** Grass in little tufts, gathered in clumps rather than strewn evenly; and here and there a patch of flowers. */
function grassTufts(coast: P[], R: () => number, avoid: (p: P, r: number) => boolean) {
  let d = '', flowers = ''
  const ok = (p: P, r: number) => inside(coast, p) && !avoid(p, r) && !coast.some(([x, y]) => Math.hypot(x - p[0], y - p[1]) < 20)
  for (let c = 0, tries = 0; c < 30 && tries < 600; tries++) {
    const ctr: P = [190 + R() * 620, 190 + R() * 620]
    if (!ok(ctr, 12)) continue
    c++
    for (let k = 0, m = 2 + Math.floor(R() * 4); k < m; k++) {
      const p: P = [ctr[0] + (R() - 0.5) * 34, ctr[1] + (R() - 0.5) * 18]
      if (!ok(p, 10)) continue
      const [x, y] = p, s = 0.75 + R() * 0.45
      d += `M${n(x - 4 * s)} ${n(y)}q${n(-1 * s)} ${n(-3 * s)} ${n(-2 * s)} ${n(-6 * s)}M${n(x)} ${n(y)}l${n(0.4 * s)} ${n(-8 * s)}M${n(x + 4 * s)} ${n(y)}q${n(1 * s)} ${n(-3 * s)} ${n(2 * s)} ${n(-6 * s)}`
    }
  }
  const tones = [PINK, '#fbf6e8', '#f2cf63', '#c9a6e0']
  for (let c = 0, tries = 0; c < 12 && tries < 300; tries++) {
    const ctr: P = [200 + R() * 600, 200 + R() * 600]
    if (!ok(ctr, 16)) continue
    c++
    const tone = tones[c % tones.length]
    for (let k = 0; k < 7; k++) {
      const x = ctr[0] + (R() - 0.5) * 30, y = ctr[1] + (R() - 0.5) * 16
      flowers += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(2 + R() * 1.2)}" fill="${tone}"/>`
    }
  }
  return `<path d="${d}" stroke="${INK}" stroke-width="1.1" stroke-linecap="round" fill="none" opacity="0.55"/>
    <g stroke="${INK}" stroke-width="0.7" stroke-opacity="0.6">${flowers}</g>`
}

function trails(R: () => number) {
  const w = M.path_w * 0.72
  const lines = M.paths.map((p) => hand(p, R, { step: 14, amp: 1.3 }))
  return `<g class="mp-trails" fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${lines.map((d) => `<path d="${d}" stroke="#c9ab74" stroke-width="${n(w + 4)}" opacity="0.5"/>`).join('')}
    ${lines.map((d) => `<path d="${d}" stroke="${TRAIL}" stroke-width="${n(w)}"/>`).join('')}
    ${lines.map((d) => `<path d="${d}" stroke="${INK}" stroke-width="2.6" stroke-dasharray="0.1 9" opacity="0.6"/>`).join('')}</g>`
}

function plaza(R: () => number) {
  const [x, y, r] = M.plaza
  let stones = ''
  // a ring of flagstones round the edge, and a few scattered over the middle
  for (let i = 0, k = 22; i < k; i++) {
    const a = (i / k) * Math.PI * 2 + R() * 0.1, rr = r * (0.8 + R() * 0.06)
    stones += `<ellipse cx="${n(x + Math.cos(a) * rr)}" cy="${n(y + Math.sin(a) * rr)}" rx="${n(5 + R() * 2)}" ry="${n(3.5 + R() * 1.5)}" transform="rotate(${n((a * 180) / Math.PI + 90)} ${n(x + Math.cos(a) * rr)} ${n(y + Math.sin(a) * rr)})"/>`
  }
  for (let i = 0; i < 9; i++) {
    const a = R() * Math.PI * 2, rr = r * (0.25 + R() * 0.35)
    stones += `<ellipse cx="${n(x + Math.cos(a) * rr)}" cy="${n(y + Math.sin(a) * rr)}" rx="${n(4 + R() * 2)}" ry="${n(3 + R())}"/>`
  }
  return `<path d="${hand(circlePts(x, y, r, 30), R, { step: 10, amp: 1, closed: true })}" fill="#e2d3b0" stroke="${INK}" stroke-width="1.8"/>
    <g fill="#d2bf98" stroke="${INK}" stroke-width="0.8" stroke-opacity="0.55">${stones}</g>`
}

function water(R: () => number) {
  const [x, y, r] = M.pond
  const rim = hand(circlePts(x, y, r * 1.05, 26, R, 0.14), R, { step: 10, amp: 1.4, closed: true })
  const stream = hand(M.stream, R, { step: 10, amp: 1.2 })
  const fall = M.stream[M.stream.length - 1]
  let ripples = ''
  for (const [dx, dy, w] of [[-14, -10, 16], [10, 6, 20], [-4, 18, 12], [18, -16, 10]]) {
    ripples += `M${n(x + dx - w / 2)} ${n(y + dy)}q${n(w / 4)} -4 ${n(w / 2)} 0q${n(w / 4)} 4 ${n(w / 2)} 0`
  }
  let falls = ''
  for (let i = 0; i < 6; i++) {
    const fx = fall[0] - 8 + i * 3.4 + (R() - 0.5) * 2, l = 54 + R() * 34
    falls += `M${n(fx)} ${n(fall[1] + 2)}c${n((R() - 0.5) * 4)} ${n(l * 0.3)} ${n((R() - 0.5) * 6)} ${n(l * 0.7)} ${n((R() - 0.5) * 3)} ${n(l)}`
  }
  const mist = [0, 1, 2, 3, 4].map((i) => `<circle cx="${n(fall[0] - 12 + i * 6 + (R() - 0.5) * 4)}" cy="${n(fall[1] + 82 + (R() - 0.5) * 8)}" r="${n(3.5 + R() * 3)}"/>`).join('')
  return `<g class="mp-water">
    <path d="${stream}" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round" opacity="0.55"/>
    <path d="${stream}" fill="none" stroke="${WATER}" stroke-width="8" stroke-linecap="round"/>
    <path d="${falls}" fill="none" stroke="#e9f4f3" stroke-width="3" stroke-linecap="round"/>
    <path d="${falls}" fill="none" stroke="${WATER_DARK}" stroke-width="1" stroke-linecap="round" opacity="0.6"/>
    <g fill="#f4f6ef" fill-opacity="0.8" stroke="${INK}" stroke-width="0.7" stroke-opacity="0.25">${mist}</g>
    <path d="${rim}" fill="${WATER}" stroke="${INK}" stroke-width="2"/>
    <g clip-path="url(#mp-isle)"><path d="${rim}" fill="none" stroke="${WATER_DARK}" stroke-width="9" opacity="0.45" filter="url(#mp-softer)"/></g>
    <path d="${ripples}" fill="none" stroke="#f3fbfa" stroke-width="1.6" stroke-linecap="round" opacity="0.9"/>
    <path d="M${n(x + r * 0.45)} ${n(y + r * 0.35)}a6 4.5 0 1 0 1 -2l-4 1z M${n(x - r * 0.55)} ${n(y - r * 0.1)}a5 4 0 1 0 1 -2l-3.5 1z" fill="#8ea96a" stroke="${INK}" stroke-width="0.8"/>
    <path d="M${n(x - r * 0.95)} ${n(y + r * 0.5)}l-2 -14M${n(x - r * 0.88)} ${n(y + r * 0.62)}l1 -12M${n(x - r * 1.02)} ${n(y + r * 0.66)}l-4 -10" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M${n(x - r * 0.95 - 2)} ${n(y + r * 0.5 - 14)}l0 -5M${n(x - r * 0.88 + 1)} ${n(y + r * 0.62 - 12)}l0 -5" stroke="#7a5a3a" stroke-width="3" stroke-linecap="round"/></g>`
}

function pier(R: () => number) {
  const s = M.sites.pier, [bx, by] = s.at, a = s.heading ?? Math.PI / 2, L = s.length ?? 110, W = (s.width ?? 36) * 0.9
  const ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux
  const p = (t: number, w: number): P => [bx + ux * t + vx * w, by + uy * t + vy * w]
  const deck = [p(-6, -W / 2), p(L, -W / 2), p(L, W / 2), p(-6, W / 2)]
  let planks = ''
  for (let t = 4; t < L; t += 8.5) planks += `M${pt(p(t, -W / 2))}L${pt(p(t + (R() - 0.5) * 1.2, W / 2))}`
  const posts = [0.3, 0.62, 0.98].flatMap((f) => [p(L * f, -W / 2 - 2), p(L * f, W / 2 + 2)])
  const [ex, ey] = p(L * 0.78, W / 2 + 24)
  return `<g class="mp-pier">
    <path d="M${deck.map(pt).join('L')}Z" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="${planks}" stroke="${INK}" stroke-width="0.9" opacity="0.55"/>
    ${posts.map(([x, y]) => `<circle cx="${n(x)}" cy="${n(y)}" r="3.2" fill="#7a5233" stroke="${INK}" stroke-width="0.8"/>`).join('')}
    <g transform="translate(${n(ex)} ${n(ey)}) rotate(${n((a * 180) / Math.PI - 90)})">
      <path d="M-9 -20C-12 -6 -11 10 0 22C11 10 12 -6 9 -20Z" fill="${WOOD}" stroke="${INK}" stroke-width="1.5"/>
      <path d="M-8 -6h16M-9 6h18" stroke="${INK}" stroke-width="1.2"/></g>
    <path d="M${pt(p(L * 0.62, W / 2 + 2))}q10 8 ${n(ex - p(L * 0.62, W / 2 + 2)[0] + 2)} ${n(ey - p(L * 0.62, W / 2 + 2)[1] - 14)}" fill="none" stroke="${INK}" stroke-width="0.9" stroke-dasharray="2 2"/></g>`
}

// ------------------------------------------------------------------ upright things: trees, bushes, lamps, landmarks

function tree(x: number, y: number, s: number, R: () => number) {
  const r = 21 * s, cy = y - 12 * s - r * 0.82
  return `<g class="mp-tree"><ellipse cx="${n(x + 3)}" cy="${n(y)}" rx="${n(r * 0.9)}" ry="${n(r * 0.24)}" fill="#4a3423" opacity="0.13"/>
    <path d="M${n(x - 3 * s)} ${n(y)}l${n(1.5 * s)} ${n(-16 * s)}M${n(x + 3 * s)} ${n(y)}l${n(-1.5 * s)} ${n(-16 * s)}" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="${scallop(x, cy, r, 7, R, 0.92)}" fill="${LEAF}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M${n(x + r * 0.1)} ${n(cy + r * 0.75)}a${n(r * 0.85)} ${n(r * 0.75)} 0 0 0 ${n(r * 0.75)} ${n(-r * 0.75)}" fill="none" stroke="${LEAF_DARK}" stroke-width="${n(r * 0.28)}" opacity="0.55" stroke-linecap="round"/>
    <path d="M${n(x + r * 0.3)} ${n(cy + r * 0.1)}l${n(r * 0.18)} ${n(r * 0.18)}M${n(x + r * 0.46)} ${n(cy - r * 0.12)}l${n(r * 0.16)} ${n(r * 0.16)}M${n(x - r * 0.3)} ${n(cy - r * 0.35)}q${n(r * 0.15)} ${n(-r * 0.12)} ${n(r * 0.3)} 0" stroke="${INK}" stroke-width="1" opacity="0.55" fill="none"/></g>`
}

function bush(x: number, y: number, s: number, R: () => number) {
  const r = 12 * s
  return `<g class="mp-bush"><ellipse cx="${n(x + 2)}" cy="${n(y)}" rx="${n(r)}" ry="${n(r * 0.28)}" fill="#4a3423" opacity="0.12"/>
    <path d="${scallop(x, y - r * 0.62, r, 5, R, 0.78)}" fill="#8aa262" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M${n(x)} ${n(y - r * 0.3)}l${n(r * 0.3)} ${n(r * 0.1)}" stroke="${INK}" stroke-width="0.9" opacity="0.5"/></g>`
}

function lantern(x: number, y: number) {
  return `<g class="mp-lamp"><circle class="mp-night" cx="${n(x)}" cy="${n(y - 15)}" r="16" fill="url(#mp-lamp)"/>
    <path d="M${n(x)} ${n(y)}v-13" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>
    <rect x="${n(x - 3)}" y="${n(y - 19)}" width="6" height="7" rx="1.5" fill="${WARM}" stroke="${INK}" stroke-width="1"/></g>`
}

function rocks(x: number, y: number, R: () => number) {
  return `<g class="mp-rocks">${[[0, 0, 8], [10, 3, 6], [-8, 4, 5]].map(([dx, dy, r]) =>
    `<path d="${hand(circlePts(x + dx, y + dy - r * 0.6, r, 10, R, 0.3), R, { step: 5, amp: 0.6, closed: true })}" fill="#cdbfa3" stroke="${INK}" stroke-width="1.2"/>`).join('')}
    <path d="M${n(x + 2)} ${n(y - 4)}l4 3" stroke="${INK}" stroke-width="0.9" opacity="0.5"/></g>`
}

/** The windmill: a stone tower on its hill with sails that turn. Not a place to go, just a landmark. */
function windmill() {
  const [x, y] = site('windmill')
  return `<g class="mp-windmill"><ellipse cx="${x + 4}" cy="${y}" rx="26" ry="6" fill="${INK}" opacity="0.14"/>
    <path d="M${x - 17} ${y}L${x - 11} ${y - 62}L${x + 11} ${y - 62}L${x + 17} ${y}Z" fill="#efe3cb" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M${x - 16} ${y - 12}h32M${x - 14} ${y - 28}h28M${x - 13} ${y - 44}h26M${x + 6} ${y - 6}v-12M${x - 4} ${y - 22}v-10M${x + 4} ${y - 40}v-8" stroke="${INK}" stroke-width="0.9" opacity="0.45"/>
    <path d="M${x - 5} ${y}v-11a5 5 0 0 1 10 0v11" fill="${WOOD}" stroke="${INK}" stroke-width="1.3"/>
    <rect class="mp-window" x="${x - 4}" y="${y - 40}" width="8" height="9" rx="4" fill="#5a4a3a" stroke="${INK}" stroke-width="1"/>
    <path d="M${x - 15} ${y - 61}Q${x} ${y - 90} ${x + 15} ${y - 61}Z" fill="${RED}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M${x - 8} ${y - 66}q${8} -7 ${16} 0" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.5"/>
    <g class="mp-sails" style="transform-origin:${x}px ${y - 68}px">${[0, 90, 180, 270].map((r) =>
      `<g transform="rotate(${r + 20} ${x} ${y - 68})"><path d="M${x} ${y - 68}v-44" stroke="${INK}" stroke-width="2"/>
        <path d="M${x + 1} ${y - 78}h9v-32h-9" fill="#f6ecd6" stroke="${INK}" stroke-width="1.2"/><path d="M${x + 1} ${y - 88}h9M${x + 1} ${y - 98}h9M${x + 5.5} ${y - 78}v-32" stroke="${INK}" stroke-width="0.7" opacity="0.7"/></g>`).join('')}
      <circle cx="${x}" cy="${y - 68}" r="3.4" fill="${WOOD}" stroke="${INK}" stroke-width="1.2"/></g></g>`
}

/** A hot-air balloon drifting past, as a sky island's map should have. */
function balloon(x: number, y: number) {
  const gores = [-14, -5, 5, 14].map((dx) => `M${x} ${y - 34}C${x + dx * 1.6} ${y - 30} ${x + dx * 1.5} ${y - 6} ${x + dx * 0.3} ${y + 12}`).join('')
  return `<g class="mp-balloon"><path d="M${x} ${y - 34}C${x + 30} ${y - 34} ${x + 30} ${y - 4} ${x + 6} ${y + 13}H${x - 6}C${x - 30} ${y - 4} ${x - 30} ${y - 34} ${x} ${y - 34}Z" fill="#e9a07f" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M${x - 9} ${y - 31}C${x - 13} ${y - 22} ${x - 12} ${y - 2} ${x - 3} ${y + 12}H${x + 3}C${x + 12} ${y - 2} ${x + 13} ${y - 22} ${x + 9} ${y - 31}Q${x} ${y - 35} ${x - 9} ${y - 31}Z" fill="${RIBBON}"/>
    <path d="${gores}" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.6"/>
    <path d="M${x - 22} ${y - 12}q${22} 7 ${44} 0" fill="none" stroke="${INK}" stroke-width="1" opacity="0.6"/>
    <path d="M${x - 5} ${y + 13}l-1 9M${x + 5} ${y + 13}l1 9" stroke="${INK}" stroke-width="0.9"/>
    <path d="M${x - 7} ${y + 22}h14l-2 8h-10z" fill="${WOOD}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/></g>`
}

/** "You are here": the signpost on the plaza where the map is unrolled. */
function signpost() {
  const [x, y] = site('map')
  return `<g class="mp-here"><path d="M${x - 8} ${y + 22}l16 16M${x + 8} ${y + 22}l-16 16" stroke="#b5432f" stroke-width="4" stroke-linecap="round"/>
    <path d="M${x} ${y + 4}v-40" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M${x - 2} ${y - 34}h22l6 5-6 5h-22z" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M${x + 2} ${y - 20}h-22l-6 5 6 5h22z" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
    <text x="${x}" y="${y + 58}" class="mp-here-text">you are here</text></g>`
}

// Each landmark is drawn standing on its site (x, y), about 1:1 with the island's own buildings.
const ART = {
  cottage(x: number, y: number) {
    return `<ellipse cx="${x + 6}" cy="${y}" rx="50" ry="9" fill="${INK}" opacity="0.15"/>
      <path d="M${x - 36} ${y}V${y - 36}H${x + 36}V${y}Z" fill="#f2e3c6" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="M${x - 36} ${y - 18}h20M${x + 16} ${y - 18}h20M${x - 26} ${y - 36}l10 18M${x + 26} ${y - 36}l-10 18" stroke="#7d5638" stroke-width="2"/>
      <path d="M${x - 9} ${y}v-17a9 9 0 0 1 18 0v17" fill="#9a6a43" stroke="${INK}" stroke-width="1.5"/>
      <circle cx="${x + 5}" cy="${y - 9}" r="1.2" fill="${INK}"/>
      <g class="mp-window"><rect x="${x - 31}" y="${y - 31}" width="13" height="11" rx="1.5" fill="#f7da8c" stroke="${INK}" stroke-width="1.3"/>
        <rect x="${x + 18}" y="${y - 31}" width="13" height="11" rx="1.5" fill="#f7da8c" stroke="${INK}" stroke-width="1.3"/></g>
      <path d="M${x - 24.5} ${y - 31}v11M${x - 31} ${y - 25.5}h13M${x + 24.5} ${y - 31}v11M${x + 18} ${y - 25.5}h13" stroke="${INK}" stroke-width="0.9"/>
      <path d="M${x - 33} ${y - 19}h17M${x + 16} ${y - 19}h17" stroke="#8e6a48" stroke-width="3" stroke-linecap="round"/>
      <path d="M${x - 31} ${y - 21}m0 0h0M${x - 27} ${y - 22}h0M${x - 22} ${y - 21}h0M${x + 20} ${y - 22}h0M${x + 25} ${y - 21}h0M${x + 30} ${y - 22}h0" stroke="${PINK}" stroke-width="4" stroke-linecap="round"/>
      <path d="M${x + 14} ${y - 60}v-20h11v26" fill="#b98c6a" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path class="mp-smoke" d="M${x + 19} ${y - 84}c-7 -6 5 -10 -1 -17c-6 -6 6 -9 2 -16" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" opacity="0.45"/>
      <path d="M${x - 45} ${y - 33}L${x - 27} ${y - 72}H${x + 27}L${x + 45} ${y - 33}Z" fill="${RED}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M${x - 40} ${y - 44}q6 -4 12 0t12 0t12 0t12 0t12 0t12 0t12 0M${x - 35} ${y - 55}q5.6 -4 11.2 0t11.2 0t11.2 0t11.2 0t11.2 0t11.2 0M${x - 30} ${y - 65}q5 -3.5 10 0t10 0t10 0t10 0t10 0t10 0" fill="none" stroke="${INK}" stroke-width="1" opacity="0.55"/>
      <path d="M${x - 8} ${y - 72}v-6h16v6" fill="${RED}" stroke="${INK}" stroke-width="1.4"/>`
  },
  tree(x: number, y: number) {
    const R = rng(77)
    const blossom = Array.from({ length: 30 }, () => {
      const a = R() * Math.PI * 2, d = Math.sqrt(R())
      const bx = x + Math.cos(a) * d * 62, by = y - 84 + Math.sin(a) * d * 40
      return `<circle cx="${n(bx)}" cy="${n(by)}" r="${n(2.6 + R() * 2)}"/>`
    }).join('')
    return `<ellipse cx="${x + 6}" cy="${y}" rx="62" ry="11" fill="${INK}" opacity="0.15"/>
      <path d="M${x - 22} ${y}C${x - 12} ${y - 6} ${x - 12} ${y - 22} ${x - 10} ${y - 44}L${x + 10} ${y - 44}C${x + 12} ${y - 22} ${x + 14} ${y - 6} ${x + 24} ${y}C${x + 12} ${y + 3} ${x - 10} ${y + 3} ${x - 22} ${y}Z" fill="#a8744b" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="M${x - 4} ${y - 4}c2 -12 -2 -22 0 -34M${x + 5} ${y - 8}c1 -8 -1 -14 1 -22M${x - 16} ${y - 1}q6 -4 9 -12M${x + 18} ${y - 1}q-6 -4 -8 -11" fill="none" stroke="${INK}" stroke-width="1" opacity="0.55"/>
      <path d="M${x + 8} ${y - 40}C${x + 26} ${y - 46} ${x + 40} ${y - 42} ${x + 50} ${y - 34}" fill="none" stroke="#7d5638" stroke-width="4" stroke-linecap="round"/>
      <path d="${scallop(x - 34, y - 72, 36, 7, R, 0.86)}" fill="${LEAF}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="${scallop(x + 34, y - 76, 38, 7, R, 0.86)}" fill="${LEAF}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="${scallop(x, y - 100, 40, 8, R, 0.84)}" fill="#a6b97a" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M${x + 8} ${y - 50}a52 34 0 0 0 58 -26M${x - 64} ${y - 58}a40 28 0 0 0 40 14" fill="none" stroke="${LEAF_DARK}" stroke-width="9" opacity="0.5" stroke-linecap="round"/>
      <g fill="${PINK}" stroke="#b05a78" stroke-width="0.6">${blossom}</g>
      <path d="M${x + 40} ${y - 37}v26M${x + 50} ${y - 34}v24" stroke="${INK}" stroke-width="1"/>
      <path d="M${x + 36} ${y - 11}h18" stroke="#7d5638" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M${x - 40} ${y - 50}v12M${x - 26} ${y - 46}v15M${x - 52} ${y - 56}v10" stroke="${INK}" stroke-width="0.8"/>
      <rect x="${x - 43.5}" y="${y - 38}" width="7" height="6" fill="#f6efe0" stroke="${INK}" stroke-width="0.8"/>
      <circle cx="${x - 26}" cy="${y - 28}" r="3.3" fill="${WARM}" stroke="${INK}" stroke-width="0.8"/>
      <path d="M${x - 52} ${y - 46}l3 6h-6z" fill="${TEAL}" stroke="${INK}" stroke-width="0.8"/>`
  },
  workshop(x: number, y: number) {
    return `<ellipse cx="${x + 6}" cy="${y}" rx="48" ry="9" fill="${INK}" opacity="0.15"/>
      <path d="M${x - 38} ${y}V${y - 34}H${x + 38}V${y}Z" fill="#c9996a" stroke="${INK}" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="M${x - 30} ${y}v-34M${x - 21} ${y}v-34M${x + 21} ${y}v-34M${x + 30} ${y}v-34" stroke="${INK}" stroke-width="0.9" opacity="0.45"/>
      <path d="M${x - 14} ${y}V${y - 26}H${x + 14}V${y}" fill="#5e4430" stroke="${INK}" stroke-width="1.5"/>
      <path d="M${x - 12} ${y - 9}h24v-4h-24z" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="1"/>
      <path d="M${x - 8} ${y - 13}v-8M${x - 11} ${y - 21}h6" stroke="#e8d2a8" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M${x + 1} ${y - 14}l9 -5v3l-8 3z" fill="#e8d2a8"/>
      <path d="M${x - 46} ${y - 32}L${x - 34} ${y - 64}H${x + 34}L${x + 46} ${y - 32}Z" fill="${TEAL}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M${x - 30} ${y - 64}l-10 30M${x - 15} ${y - 64}l-5 30M${x} ${y - 64}v30M${x + 15} ${y - 64}l5 30M${x + 30} ${y - 64}l10 30" stroke="${INK}" stroke-width="1" opacity="0.5"/>
      <g transform="translate(${x + 28} ${y - 20})"><circle r="8" fill="#e6d2a6" stroke="${INK}" stroke-width="1.3"/>
        <path d="M-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M0 -8v-3M0 8v3M-8 0h-3M8 0h3M-6 -6l-2 -2M6 6l2 2M6 -6l2 -2M-6 6l-2 2" fill="none" stroke="${INK}" stroke-width="1.3"/></g>
      <path d="M${x - 44} ${y}l4 -14h10l4 14" fill="${WOOD}" stroke="${INK}" stroke-width="1.2"/>`
  },
  mailbox(x: number, y: number) {
    return `<ellipse cx="${x + 3}" cy="${y}" rx="17" ry="4.5" fill="${INK}" opacity="0.15"/>
      <path d="M${x} ${y}v-26" stroke="#7d5638" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M${x - 13} ${y - 24}v-12a8 8 0 0 1 8 -8h10a8 8 0 0 1 8 8v12z" fill="${RED}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M${x - 5} ${y - 44}a8 8 0 0 0 -8 8" fill="none" stroke="${INK}" stroke-width="1" opacity="0.5"/>
      <path d="M${x + 13} ${y - 34}h4v-14h7v6h-7" fill="#f0c24c" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M${x - 16} ${y - 33}l-6 -10h12l2 10" fill="#fbf4e3" stroke="${INK}" stroke-width="1.1"/>
      <path d="M${x - 20} ${y - 41}l5 3.5 4 -3.5" fill="none" stroke="${INK}" stroke-width="0.9"/>`
  },
  chess(x: number, y: number) {
    let cells = ''
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      if ((i + j) % 2) continue
      const x0 = x - 18 + i * 9 + j * 2, y0 = y - 22 + j * 5
      cells += `M${x0} ${y0}h9l1 5h-9z`
    }
    return `<ellipse cx="${x + 3}" cy="${y}" rx="30" ry="6" fill="${INK}" opacity="0.15"/>
      <path d="M${x - 12} ${y - 12}l-2 12M${x + 12} ${y - 12}l2 12" stroke="#7d5638" stroke-width="3" stroke-linecap="round"/>
      <path d="M${x - 20} ${y - 22}h36l4 10h-36z" fill="#efe2c4" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="${cells}" fill="#6b5240"/>
      <path d="M${x - 20} ${y - 22}l-1 4h36l1 -4" fill="none" stroke="${INK}" stroke-width="0" />
      <path d="M${x - 9} ${y - 25}v-7m-3 0h6M${x - 9} ${y - 36}v4" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
      <circle cx="${x + 8}" cy="${y - 28}" r="2.8" fill="#fbf4e3" stroke="${INK}" stroke-width="1.1"/>
      <path d="M${x + 5} ${y - 24}h6" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
      <ellipse cx="${x - 30}" cy="${y - 7}" rx="6" ry="3" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="1.1"/><path d="M${x - 30} ${y - 4}v4" stroke="${INK}" stroke-width="1.6"/>
      <ellipse cx="${x + 32}" cy="${y - 7}" rx="6" ry="3" fill="${WOOD_LIGHT}" stroke="${INK}" stroke-width="1.1"/><path d="M${x + 32} ${y - 4}v4" stroke="${INK}" stroke-width="1.6"/>`
  },
  arcade(x: number, y: number) {
    return `<ellipse cx="${x + 3}" cy="${y}" rx="19" ry="4.5" fill="${INK}" opacity="0.15"/>
      <path d="M${x - 13} ${y}V${y - 30}l-2 -16h30l-2 16V${y}Z" fill="#7896c4" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M${x - 15} ${y - 46}h30v-7h-30z" fill="#f2c94c" stroke="${INK}" stroke-width="1.4"/>
      <rect class="mp-screen" x="${x - 10}" y="${y - 42}" width="20" height="13" rx="2" fill="#a8e6d4" stroke="${INK}" stroke-width="1.2"/>
      <path d="M${x - 6} ${y - 34}h4M${x + 2} ${y - 38}h3" stroke="#4d7f74" stroke-width="2" stroke-linecap="round"/>
      <path d="M${x - 13} ${y - 26}h26l2 5h-30z" fill="#5d79a6" stroke="${INK}" stroke-width="1.2"/>
      <path d="M${x - 5} ${y - 25}v-4" stroke="${INK}" stroke-width="1.4"/><circle cx="${x - 5}" cy="${y - 29.5}" r="1.8" fill="${RED}"/>
      <circle cx="${x + 4}" cy="${y - 23.5}" r="1.5" fill="${WARM}"/><circle cx="${x + 8}" cy="${y - 23.5}" r="1.5" fill="${PINK}"/>`
  },
}

// ------------------------------------------------------------------ labels

/** A ribbon banner with the name on it, as the old maps label their towns. */
const ribbonWidth = (text: string, size: number) => Math.max(70, text.length * size * 0.55 + 30)
function ribbon(x: number, y: number, text: string, size: number, cls = '') {
  const w = ribbonWidth(text, size), h = size * 1.55, l = x - w / 2, r = x + w / 2, t = y - h / 2, b = y + h / 2
  const tail = (sx: number, e: number) => `M${n(e)} ${n(t + 6)}h${n(sx * 15)}l${n(-sx * 7)} ${n(h / 2)}l${n(sx * 7)} ${n(h / 2)}h${n(-sx * 15)}z`
  return `<g class="mp-ribbon ${cls}">
    <path d="${tail(-1, l + 6)}${tail(1, r - 6)}" fill="${RIBBON_DARK}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" transform="translate(0 3)"/>
    <path d="M${n(l)} ${n(t)}Q${n(x)} ${n(t - 5)} ${n(r)} ${n(t)}V${n(b)}Q${n(x)} ${n(b - 5)} ${n(l)} ${n(b)}Z" fill="${RIBBON}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <text x="${n(x)}" y="${n(y + size * 0.05)}" font-size="${size}" class="mp-ribbon-text">${text}</text></g>`
}

function compass() {
  const [cx, cy, r] = [868, 862, 56]
  let ticks = ''
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2, l = i % 4 ? 4 : 8
    ticks += `M${n(Math.sin(a) * r)} ${n(-Math.cos(a) * r)}l${n(Math.sin(a) * -l)} ${n(-Math.cos(a) * -l)}`
  }
  const point = (a: number, len: number, w: number, dark: boolean) => {
    const s = Math.sin(a), c = -Math.cos(a), ps = Math.sin(a + Math.PI / 2), pc = -Math.cos(a + Math.PI / 2)
    const tip = `${n(s * len)} ${n(c * len)}`
    return `<path d="M0 0L${tip}L${n(ps * w)} ${n(pc * w)}Z" fill="${dark ? INK : PAPER_HI}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>` +
      `<path d="M0 0L${tip}L${n(-ps * w)} ${n(-pc * w)}Z" fill="${dark ? PAPER_HI : INK}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`
  }
  let star = ''
  for (let i = 0; i < 4; i++) star += point(((i * 90 + 45) * Math.PI) / 180, r * 0.66, 7, i % 2 === 0)
  for (let i = 0; i < 4; i++) star += point((i * 90 * Math.PI) / 180, r * 1.32, 11, i % 2 === 0)
  let rays = ''
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    rays += `M${n(Math.sin(a) * 15)} ${n(-Math.cos(a) * 15)}L${n(Math.sin(a + 0.13) * 22)} ${n(-Math.cos(a + 0.13) * 22)}L${n(Math.sin(a + 0.26) * 15)} ${n(-Math.cos(a + 0.26) * 15)}`
  }
  return `<g class="mp-compass" transform="translate(${cx} ${cy}) rotate(${M.up_deg})">
    <circle r="${r}" fill="${PAPER_HI}" fill-opacity="0.6" stroke="${INK}" stroke-width="2"/><circle r="${r - 6}" fill="none" stroke="${INK}" stroke-width="0.8"/>
    <path d="${ticks}" stroke="${INK}" stroke-width="1"/>${star}
    <path d="${rays}" fill="#f1cf7a" stroke="${INK}" stroke-width="0.9" stroke-linejoin="round"/>
    <circle r="14" fill="#f6dc8e" stroke="${INK}" stroke-width="1.3"/>
    <path d="M-7 -3q2.5 -2.4 5 0M2 -3q2.5 -2.4 5 0M-5 4.5q5 4 10 0" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>
    <circle cx="-7.5" cy="2" r="1.8" fill="${PINK}" opacity="0.7"/><circle cx="7.5" cy="2" r="1.8" fill="${PINK}" opacity="0.7"/>
    <text y="${-r * 1.32 - 9}" class="mp-n">N</text></g>`
}

function scaleBar() {
  const x = 58, y = 948, m = M.k                     // five metres, a block each
  let blocks = ''
  for (let i = 0; i < 5; i++) blocks += `<rect x="${n(x + i * m)}" y="${y}" width="${n(m)}" height="6" fill="${i % 2 ? PAPER_HI : INK}" stroke="${INK}" stroke-width="1"/>`
  return `<g class="mp-scale">${blocks}<text x="${n(x)}" y="${y - 7}" class="mp-small">0</text><text x="${n(x + 5 * m)}" y="${y - 7}" class="mp-small">5 m</text>
    <text x="${n(x + 5 * m + 12)}" y="${y + 6}" class="mp-small mp-left">· a stone's throw</text></g>`
}

// ------------------------------------------------------------------ the whole sheet

export function drawMap(places: MapPlace[]) {
  const R = rng(29)
  const coast = M.coast
  const coastD = curve(coast, true)
  const big: [P, number][] = [[site('about'), 70], [site('projects'), 66], [site('creative'), 74], [site('windmill'), 36], [site('chess'), 34],
    [site('games'), 24], [site('contact'), 24], [M.plaza.slice(0, 2) as P, M.plaza[2] + 10], [M.pond.slice(0, 2) as P, M.pond[2] + 14]]
  const busy = (p: P, r: number) =>
    big.some(([q, rr]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < rr + r) ||
    M.paths.some((line) => lineDist(p, line) < M.path_w / 2 + r) || lineDist(p, M.stream) < 10 + r ||
    M.trees.some(([x, y]) => Math.hypot(p[0] - x, p[1] - y + 20) < 26 + r * 0.5)

  // everything that stands up, drawn back to front so nearer things overlap farther ones
  type Upright = { y: number; svg: string }
  const ups: Upright[] = []
  for (const [x, y, s] of M.trees) ups.push({ y, svg: tree(x, y, s * 1.15, R) })
  for (const [x, y, s] of M.bushes) ups.push({ y, svg: bush(x, y, s * 1.2, R) })
  for (const [x, y] of M.lanterns) ups.push({ y, svg: lantern(x, y) })
  for (const [x, y] of M.rocks) ups.push({ y, svg: rocks(x, y, R) })
  ups.push({ y: site('windmill')[1], svg: windmill() })
  ups.push({ y: site('map')[1], svg: signpost() })
  // a place's drawing stands among the trees; its name hangs on a ribbon in a layer above everything, so nothing hides it
  // (a second, unfocusable link to the same place: map.ts lights both together)
  let tags = ''
  for (const p of places) {
    const [x, y] = site(p.id), s = p.scale, h = p.hit
    const [bx, by] = [x + p.banner[0], y + p.banner[1]]
    const art = s === 1 ? ART[p.art](x, y) : `<g transform="translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})">${ART[p.art](x, y)}</g>`
    ups.push({
      y, svg: `<g role="listitem"><a class="mp" href="${p.href}" data-place="${p.id}" aria-label="${p.aria}" style="--fx:${x}px;--fy:${y}px">
        <g class="mp-pop">
          <ellipse class="mp-glow" cx="${x}" cy="${n(y - h * 0.5)}" rx="${n(h * 1.35)}" ry="${n(h * 1.15)}" fill="url(#mp-halo)"/>
          <ellipse class="mp-ring" cx="${x}" cy="${y + 1}" rx="${n(h * 0.95)}" ry="${n(h * 0.28)}" fill="none"/>
          <g class="mp-art"><g class="mp-wig">${art}</g></g>
          <ellipse class="mp-hit" cx="${x}" cy="${n(y - h * 0.5)}" rx="${h}" ry="${n(h * 0.9)}" data-hit="${h}"/>
        </g></a></g>`,
    })
    // on a small sheet the ribbon grows (--fs) away from its place, from the edge nearest it, so it never covers it
    const [dx, dy] = p.banner, w = ribbonWidth(p.name, 19), side = Math.abs(dx) > Math.abs(dy)
    const [ax, ay] = side ? [bx - Math.sign(dx) * w / 2, by] : [bx, by - Math.sign(dy) * 15]
    tags += `<a class="mp-tag" href="${p.href}" data-place="${p.id}" tabindex="-1" aria-hidden="true">
      <g class="mp-label" style="--bx:${n(ax)}px;--by:${n(ay)}px">${ribbon(bx, by, p.name, 19)}
        <text class="mp-sub" x="${n(bx)}" y="${n(by + 29)}">${p.sub}</text></g></a>`
  }
  ups.sort((a, b) => a.y - b.y)

  const seaLabel = `<path id="mp-sea-arc" d="M752 812C800 760 868 712 950 690" fill="none"/>
    <text class="mp-sea"><textPath href="#mp-sea-arc">the Sea of Clouds</textPath></text>`
  const wayUp = `<path id="mp-way" d="M40 846C120 936 300 980 468 946" fill="none" stroke="${INK}" stroke-width="1.6" stroke-dasharray="2 7" stroke-linecap="round" opacity="0.7"/>
    <text class="mp-small mp-way" dy="-7"><textPath href="#mp-way" startOffset="22%">the way up</textPath></text>
    <path d="M462 940l9 5-9 5" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>`

  return `<svg class="map-svg" viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg">
    ${defs(coastD)}
    ${parchment(R)}
    <g class="mp-sky">${echoes(coast, R)}
      ${cloud(150, 176, 150)}${cloud(862, 196, 124, true)}${cloud(90, 470, 100, true)}${cloud(918, 476, 92)}
      ${cloud(104, 800, 110)}${cloud(890, 690, 96, true)}${cloud(690, 942, 112)}
      ${birds(292, 150, 3, R)}${birds(720, 132, 4, R)}${swirl(102, 300, 26)}${balloon(905, 318)}
      <text x="102" y="352" class="mp-small">where the winds turn</text>
      ${seaLabel}${wayUp}${scaleBar()}${compass()}</g>
    ${underside(coast, R)}
    ${land(coastD, coast, R)}
    <g clip-path="url(#mp-isle)">${grassTufts(coast, R, busy)}${hills(R, busy)}</g>
    ${trails(R)}${plaza(R)}${water(R)}${pier(R)}
    <g role="list" aria-label="Places on the island">${ups.map((u) => u.svg).join('')}</g>
    <g class="mp-tags">${tags}</g>
    <text x="${n(M.pond[0])}" y="${n(M.pond[1] + M.pond[2] + 26)}" class="mp-name">the pond</text>
    <text x="${n(site('windmill')[0] + 40)}" y="${n(site('windmill')[1] + 22)}" class="mp-name">the windmill</text>
    <text x="${n(M.sites.pier.at[0] + 74)}" y="${n(M.sites.pier.at[1] + 70)}" class="mp-name">the pier</text>
    <text x="${n(M.stream[M.stream.length - 1][0] - 70)}" y="${n(M.stream[M.stream.length - 1][1] + 40)}" class="mp-name">the falls</text>
    ${ribbon(500, 74, "Matthew's Island", 34, 'mp-title')}
    <text x="500" y="124" class="mp-subtitle">a little floating island, and where everything is</text>
  </svg>`
}
