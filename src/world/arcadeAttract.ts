/**
 * The arcade cabinet's attract screen (task 78): what plays on its little CRT while nobody's playing. A title card,
 * then a frame for each minigame on the deck, then the visitor's bests (if any), drawn on canvases in the arcade's
 * colours. Loaded at a quiet moment after the island is up, so it adds nothing to the first load.
 */
import { creative } from '../content'

const W = 768, H = 576
const BG = '#221d31', BG2 = '#3a3058', LIT = '#ffd27a', GLOW = '#ffb84d', LINE = '#a79fc4', TILE = '#3b3352', CORAL = '#e88a6a'
const FONT = '"Fredoka", ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'

function canvas(draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const bg = g.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H / 2, W * 0.7)
  bg.addColorStop(0, BG2)
  bg.addColorStop(1, BG)
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  draw(g)
  return c
}

function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, glow = 0) {
  g.font = `600 ${size}px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.shadowColor = color
  g.shadowBlur = glow
  g.fillStyle = color
  g.fillText(s, x, y)
  g.shadowBlur = 0
}

const angle = (d: number) => ((-90 + 60 * d) * Math.PI) / 180

/** a hex tile with spokes through the edges in `mask`; `lit` spokes glow */
function hex(g: CanvasRenderingContext2D, x: number, y: number, r: number, mask: number, lit: boolean) {
  g.beginPath()
  for (let k = 0; k < 6; k++) g.lineTo(x + Math.cos((k * Math.PI) / 3) * r * 0.93, y + Math.sin((k * Math.PI) / 3) * r * 0.93)
  g.closePath()
  g.fillStyle = TILE
  g.fill()
  g.lineWidth = 3
  g.strokeStyle = '#5c5480'
  g.stroke()
  g.lineCap = 'round'
  for (let d = 0; d < 6; d++) {
    if (!(mask & (1 << d))) continue
    const ex = x + Math.cos(angle(d)) * r * 0.866, ey = y + Math.sin(angle(d)) * r * 0.866
    if (lit) {
      g.strokeStyle = GLOW; g.globalAlpha = 0.3; g.lineWidth = r * 0.34
      g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); g.globalAlpha = 1
    }
    g.strokeStyle = lit ? LIT : LINE
    g.lineWidth = r * 0.15
    g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke()
  }
  g.fillStyle = lit ? LIT : '#6d6590'
  g.beginPath(); g.arc(x, y, r * 0.17, 0, Math.PI * 2); g.fill()
}

function title() {
  return canvas((g) => {
    text(g, 'THE ARCADE', W / 2, H * 0.4, 112, LIT, 28)
    text(g, 'press play', W / 2, H * 0.62, 46, CORAL, 12)
    text(g, '45-second blitz', W / 2, H * 0.78, 34, LINE)
  })
}

function hexMatrix() {
  return canvas((g) => {
    const r = 62, cx = W / 2, cy = H * 0.47, s3 = Math.sqrt(3)
    // a solved honeycomb: every spoke meets another
    const masks = [0b010101, 0b001100, 0b100000, 0b100000, 0, 0b000011, 0b001000]
    const pos = [[0, 0], ...[0, 1, 2, 3, 4, 5].map((d) => [Math.cos(angle(d)) * s3, Math.sin(angle(d)) * s3])]
    pos.forEach(([x, y], p) => hex(g, cx + x * r, cy + y * r, r, masks[p], masks[p] !== 0))
    text(g, 'HEX MATRIX', W / 2, H * 0.9, 54, LIT, 16)
  })
}

function rotaryLock() {
  return canvas((g) => {
    const cx = W / 2, cy = H * 0.46
    const ring = (r: number, color: string, width: number) => {
      g.beginPath()
      g.arc(cx, cy, r, 0, 2 * Math.PI)
      g.strokeStyle = color
      g.lineWidth = width
      g.stroke()
    }
    ring(182, '#a897b2', 6)
    ring(145, '#625678', 8)
    ring(93, '#85748d', 3)
    for (let p = 0; p < 5; p++) {
      const a = ((72 * p - 90) * Math.PI) / 180
      const seated = p === 1 || p === 4
      const r = seated ? 117 : 145
      g.beginPath()
      g.fillStyle = seated ? LIT : '#b4dfc9'
      g.arc(cx + r * Math.cos(a), cy + r * Math.sin(a), 11, 0, 2 * Math.PI)
      g.fill()
    }
    g.save()
    g.translate(cx, cy)
    g.rotate(72 * Math.PI / 180)
    g.fillStyle = LIT
    g.shadowColor = GLOW
    g.shadowBlur = 20
    g.beginPath()
    g.moveTo(0, -189)
    g.lineTo(-13, -157)
    g.lineTo(0, -163)
    g.lineTo(13, -157)
    g.closePath()
    g.fill()
    g.restore()
    text(g, '↻', cx, cy, 86, '#b4dfc9', 10)
    text(g, `ROTARY LOCK · ${creative.games.wip}`, cx, H * 0.9, 48, LIT, 16)
  })
}

function bests() {
  let saved: Record<string, number> = {}
  try { saved = JSON.parse(localStorage.getItem('island.arcade.best') ?? '{}') } catch { /* none */ }
  const rows = [['HEX MATRIX', saved?.hex], ['ROTARY LOCK', saved?.lock]].filter(([, v]) => typeof v === 'number' && v > 0) as [string, number][]
  if (!rows.length) return null
  return canvas((g) => {
    text(g, 'YOUR BEST', W / 2, H * 0.22, 64, CORAL, 14)
    rows.forEach(([name, v], i) => {
      const y = H * 0.46 + i * 104
      g.font = `600 48px ${FONT}`
      g.textBaseline = 'middle'
      g.fillStyle = LINE; g.textAlign = 'left'; g.fillText(name, W * 0.16, y)
      g.fillStyle = LIT; g.textAlign = 'right'; g.fillText(String(v), W * 0.84, y)
    })
  })
}

/** The attract frames, in order: title, each game, and the visitor's bests if there are any. */
export function attractFrames(): HTMLCanvasElement[] {
  return [title(), hexMatrix(), rotaryLock(), bests()].filter((c): c is HTMLCanvasElement => !!c)
}
