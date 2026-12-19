// Regenerate the sprite atlas and contact sheet with node scripts/fish-sprites.mjs.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { FISH } from '../src/fishing/catalogue.ts'

const cell = 32
const columns = 10

// Whiskers and Wishstar are drawn at full resolution. The six five-star designs double each grid pixel.
const grids = {
  whiskers: [
    '............rrrrrrrr............',
    '.........rrrbbbbbbbbrrr.........',
    '.......rrbbbbbbbbbbbbbbrr.......',
    '......rbbbbbbbhbbbbbbbbbr.......',
    '.....rbbbhbbbbbbbbbhbbbbbr......',
    '....rbbbbbbbbbbbbbbbbbbbbbr.....',
    '...rbbbbbbbbbbbbbbbbbbweebbr....',
    '..rbbbbbbbbbbbbbbbbbbbweeebr....',
    '..rbbbbbbbbbbbbbbbbbbbbbbbbbr...',
    '...rbbbbbbbbbbbbbbbbbbbbbbbbgrgg',
    '....rbbbbbbbbbbbbbbbbbbbbbggr...',
    '.....rrbbbbbbbbbbbbbbbbbbgrgggg.',
    '.......rrrrrrrrrrrrrrrrrrr......',
  ],
  wishstar: [
    '...............gg...............',
    '..............goog..............',
    '..............oooh..............',
    '.............oooooo.............',
    '.....gg.....oooooooo.....gg.....',
    '....gooog..oooooooooo..gooog....',
    '....gooooooooooooooooooooog.....',
    '.....gooooeooooooeooooooog......',
    '......goooeooooooeoooooogg......',
    '.......gooooooooooooooog........',
    '.......goooorooo rooooog........'.replace(' ',''),
    '......goooooorrrrooooooog.......',
    '......goooooooggoooooooog.......',
    '.....gooooog......gooooog.......',
    '.....googg..........ggoog.......',
  ],
};
const legends = {
  baby_leviathan:['....h...h.......','...hbh.hbh......','..hbbbbbbbh.....','.hbbbbbbbbbh....','hbbbhbbbbbewh...','hbbbbbbbbbbbh...','.hbbbbbbbbbho...','..hhhhhhhhho....','....h....h......'],
  aurora_koi:['.....hh.........','....hbbh...hh...','..hhbbbbhhhbbh..','.hbbbhhhbbbhbewh','hbbbbbbbbbbbhhh.','.hbhhhbbbbbh....','..h...hhhhh.....'],
  selene_silverfish:['.......g.g.g....','.......ggggg....','....hhhhhhhh....','..hhbbbbbbbbhh..','.hbbbhbbbbbewh..','hbbbbbbbbbbbh...','.hbbbbbbbbbh....','..hhhhhhhhh.....'],
  windmill_whirler:['.....h..h.......','......hh........','....hhhhhh......','..hhbbbbbbhh....','.hbbbbbbbbbewh..','hbbbbbbbbbbbh...','.hbbbbbbbbbh....','..hhhhhhhh......','.....hh.........','....h..h........'],
  tidal_titan:['......hhhhhh....','...hhhbbbbbbhh..','..hbbbbbbbbbbbh.','.hbbbhbbbbbbbewh','hbbbbbbbbbbbbbh.','hbbbbbbbbbbbbbh.','.hbbbbbbbbbbbh..','..hhhhhhhhhhh...'],
  starlight_sturgeon:['.....h..........','....hbh.........','..hhbbbhhhhh....','.hbbbbhbbbbbhh..','hbbhbbbbbhbbbewh','.hbbbbhbbbbbhhh.','..hhhhhhhhhh....','....h..h........'],
};

function drawSprites({ fish, cell, columns, grids, legends }) {
  const rows = Math.ceil(fish.length / columns)
  const canvas = (width, height) => {
    const image = document.createElement('canvas')
    image.width = width
    image.height = height
    return image
  }
  const atlas = canvas(columns * cell, rows * cell)
  const sheet = canvas(columns * 100, rows * 115 + 80)
  const atlasContext = atlas.getContext('2d')
  const sheetContext = sheet.getContext('2d')
  sheetContext.fillStyle = '#f4ead9'
  sheetContext.fillRect(0, 0, sheet.width, sheet.height)
  sheetContext.fillStyle = '#483b3c'
  sheetContext.font = 'bold 22px Georgia'
  sheetContext.fillText('the pond catalogue', 24, 35)
  sheetContext.font = '12px Georgia'
  sheetContext.fillText(`${fish.length} species · 2★ to 6★`, 24, 56)
  sheetContext.imageSmoothingEnabled = false

  const sprite = canvas(cell, cell)
  const ctx = sprite.getContext('2d')
  const outline = '#393440'
  const pixel = (x, y, color) => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
  }

  function handDrawn(species) {
    const [body, shade, light] = species.sprite.palette
    const { id } = species
    if (grids[id]) {
      const colors = {
        r: '#8f4240', b: '#966849', h: '#c79a6b', w: '#fff3ce',
        e: '#34313b', g: id === 'wishstar' ? '#536d62' : '#f4c86d', o: '#f3b75b',
      }
      grids[id].forEach((row, y) => [...row].forEach((code, x) => {
        if (colors[code]) pixel(x, y + 8, colors[code])
      }))
      if (id === 'wishstar') {
        pixel(16, 8, '#9acbb3')
        pixel(15, 9, '#9acbb3')
        pixel(16, 9, '#9acbb3')
      }
      return
    }
    const colors = { b: body, h: light, e: '#292b38', w: '#fff8e5', g: '#f5c95d', o: shade }
    legends[id].forEach((row, y) => [...row].forEach((code, x) => {
      if (!colors[code]) return
      const edge = code === 'h' && row[x - 1] !== 'b' && row[x + 1] !== 'b'
      ctx.fillStyle = edge ? shade : colors[code]
      ctx.fillRect(x * 2, y * 2 + 6, 2, 2)
    }))
  }

  function drawAccessory(accessory, light) {
    switch (accessory) {
      case 'crown':
        for (let x = 12; x < 20; x++) pixel(x, 8, '#49363a')
        for (let x = 13; x < 19; x++) {
          pixel(x, 7, '#f5c95d')
          if (x % 2) pixel(x, 5, '#f5c95d')
        }
        break
      case 'headphones':
        for (let x = 15; x < 24; x++) pixel(x, 9, outline)
        for (let y = 10; y < 15; y++) {
          pixel(14, y, outline)
          pixel(24, y, outline)
        }
        break
      case 'camera':
        ctx.fillStyle = outline
        ctx.fillRect(12, 18, 7, 5)
        pixel(15, 20, light)
        break
      case 'dumbbell':
        for (let x = 8; x < 18; x++) pixel(x, 24, outline)
        for (let y = 22; y < 27; y++) {
          pixel(8, y, outline)
          pixel(17, y, outline)
        }
        break
      case 'map':
        for (let x = 0; x < 6; x++) pixel(12 + x, x % 3 === 0 ? 16 : 15, light)
        break
    }
  }

  function patternedFish(species) {
    const { family, pattern, accessory, palette: [body, shade, light] } = species.sprite
    const patternSeed = [...species.id].reduce((seed, letter) => (seed * 31 + letter.charCodeAt(0)) >>> 0, 7)
    const rx = { long: 10, flat: 12, puffer: 8, catfish: 11, round: 9 }[family]
    const ry = { long: 4, flat: 4, puffer: 9, catfish: 6, round: 7 }[family]
    const hasFins = family !== 'puffer'
    const dorsalHeight = family === 'long' ? 6 : family === 'flat' ? 5 : ry + 2

    // Integer coordinates give the fins and stepped outline crisp silhouettes.
    const inside = (x, y) => {
      const dx = x - 16, dy = y - 16
      if (family === 'star') {
        const angle = Math.atan2(dy, dx)
        return Math.hypot(dx, dy) < 7 + 5 * Math.max(0, Math.cos(5 * (angle + Math.PI / 2))) ** 5
      }
      if (family === 'ray') return Math.abs(dx) / 13 + Math.abs(dy) / 8 < 1 || (x > 18 && x < 29 && y === 18)
      if (family === 'eel') {
        const spine = 16 + Math.round(3 * Math.sin(x / 4))
        const width = x < 11 ? 1 + (x - 3) / 5 : 3.4
        return x > 2 && x < 29 && Math.abs(y - spine) < width
      }
      const tail = x >= 3 && x <= 10 && Math.abs(dy) < (11 - x) * 0.64 && (x > 5 || Math.abs(dy) >= 2)
      const dorsal = x >= 10 && x <= 18 && dy < 0 && dy >= -dorsalHeight + (x - 10) / 2
      const pelvic = x >= 14 && x <= 20 && dy > 0 && dy <= ry + 2 - Math.abs(x - 17) * 0.9
      return (dx / rx) ** 2 + (dy / ry) ** 2 < 1 || tail || (hasFins && (dorsal || pelvic))
    }
    for (let y = 3; y < 29; y++) {
      for (let x = 2; x < 30; x++) {
        if (!inside(x, y)) continue
        const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)
        if (edge) {
          pixel(x, y, outline)
          continue
        }
        let color = body
        if (y >= 18 || x < 8) color = shade
        if (y <= 13 && x > 10 && x < 23) color = light
        if (pattern === 'stripes' && (x + Math.floor(y / 3) + patternSeed % 4) % 7 < 2) color = shade
        if (pattern === 'spots' && (x + patternSeed % 5) % 6 === 0 && (y + patternSeed % 3) % 5 === 0) color = light
        if (pattern === 'glow' && (x + y + patternSeed % 4) % 8 === 0) color = light
        pixel(x, y, color)
      }
    }

    if (family === 'puffer') {
      for (let k = 0; k < 8; k++) {
        const angle = k * Math.PI / 4
        pixel(16 + 10 * Math.cos(angle), 16 + 10 * Math.sin(angle), outline)
      }
    }
    if (family === 'star') {
      pixel(13, 15, outline)
      pixel(19, 15, outline)
      for (let x = 14; x <= 18; x++) pixel(x, x === 14 || x === 18 ? 18 : 19, '#a55d62')
    } else if (family === 'ray') {
      pixel(20, 14, outline)
      pixel(22, 16, outline)
    } else {
      const eyeY = family === 'eel' ? 14 : 15
      pixel(22, eyeY, '#fff8e8')
      pixel(23, eyeY, outline)
    }
    if (family === 'catfish') {
      for (let x = 0; x < 6; x++) {
        pixel(24 + x, 19 + x % 2, outline)
        pixel(24 + x, 21 + Math.floor(x / 3), outline)
      }
    }
    drawAccessory(accessory, light)
    // Small scale flecks distinguish neighboring species that share a palette and body.
    for (let bit = 0; bit < 12; bit++) {
      if (patternSeed & (1 << bit)) pixel(10 + bit % 6, 15 + Math.floor(bit / 6), light)
    }
  }

  const signatures = new Set()
  for (const [i, species] of fish.entries()) {
    ctx.clearRect(0, 0, cell, cell)
    if (grids[species.id] || legends[species.id]) handDrawn(species)
    else if (species.stars >= 5) throw new Error(`Missing hand-drawn grid for ${species.id}`)
    else patternedFish(species)

    const signature = sprite.toDataURL()
    if (signatures.has(signature)) throw new Error(`Duplicate sprite ${species.id}`)
    signatures.add(signature)
    const column = i % columns, row = Math.floor(i / columns)
    atlasContext.drawImage(sprite, column * cell, row * cell)
    const x = column * 100, y = row * 115 + 75
    sheetContext.drawImage(sprite, x + 18, y, 64, 64)
    sheetContext.fillStyle = '#483b3c'
    sheetContext.textAlign = 'center'
    sheetContext.font = '11px Georgia'
    sheetContext.fillText(species.name, x + 50, y + 79, 95)
    sheetContext.fillStyle = '#9a7550'
    sheetContext.font = '10px sans-serif'
    sheetContext.fillText('★'.repeat(species.stars), x + 50, y + 94)
  }
  return { atlas: atlas.toDataURL().split(',')[1], sheet: sheet.toDataURL().split(',')[1], width: atlas.width, height: atlas.height }
}

const browser = await chromium.launch({ headless: true, channel: 'chrome' })
let result
try {
  const page = await browser.newPage()
  result = await page.evaluate(drawSprites, { fish: FISH, cell, columns, grids, legends })
} finally {
  await browser.close()
}
const scratch = mkdtempSync(join(tmpdir(), 'fish-atlas-'))
try {
  mkdirSync('src/assets/fish', { recursive: true })
  const png = join(scratch, 'atlas.png')
  writeFileSync(png, Buffer.from(result.atlas, 'base64'))
  execFileSync('cwebp', ['-quiet', '-lossless', '-exact', png, '-o', 'src/assets/fish/atlas.webp'])
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
const frames = Object.fromEntries(FISH.map((fish, i) => [fish.id, [i % columns * cell, Math.floor(i / columns) * cell]]))
writeFileSync('src/assets/fish/atlas.json', JSON.stringify({ width: result.width, height: result.height, cell, frames }, null, 2) + '\n')
mkdirSync('roadmap/img', { recursive: true })
writeFileSync('roadmap/img/101-fish-sheet.png', Buffer.from(result.sheet, 'base64'))
console.log(`Generated ${FISH.length} unique sprites`)
