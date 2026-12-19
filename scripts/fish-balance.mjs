// Validate the shared catalogue and simulate 10,000 bites for each phase and season.
import assert from 'node:assert/strict'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { FISH, pickFish, pickSize, localSeason, SEASONS, STARS, TIMES } from '../src/fishing/species.ts'
import { ECONOMY } from '../src/shared/economy.ts'
import { FISH_BY_ID } from '../src/fishing/saveCatalogue.ts'

const savePath = new URL('../src/fishing/saveCatalogue.ts', import.meta.url)
const marketTime = (fish) => !fish.time.includes('night') ? 'day' : fish.time.length === 1 ? 'night' : 'any'
const seasonMask = (fish) => SEASONS.reduce((mask, season, index) => mask | (fish.seasons.includes(season) ? 1 << index : 0), 0)
const saveRecords = FISH.map((fish) => {
  const { id, size, basePrice, stars } = fish
  return `  ['${id}', ${size.join(', ')}, ${basePrice}, ${stars}, '${marketTime(fish)}', ${seasonMask(fish)}],`
}).join('\n')
if (process.argv.includes('--write-save-data')) {
  const source = readFileSync(savePath, 'utf8')
  writeFileSync(savePath, source.replace(/(?<=\[\]\s*=\s*\[\n)[\s\S]*?(?=^\])/m, `${saveRecords}\n`))
  process.exit(0)
}

const legacySize = {
  minnow: [4, 9], perch: [10, 22], loach: [8, 15], darter: [8, 16], cloudcarp: [25, 50],
  sunscale: [20, 40], petalcarp: [30, 55], guppy: [3, 6], moonkoi: [35, 70], starfin: [40, 90], whiskers: [70, 120],
}
assert.ok(FISH.length >= 100)
assert.equal(new Set(FISH.map((f) => f.id)).size, FISH.length, 'unique ids')
assert.equal(new Set(FISH.map((f) => f.name)).size, FISH.length, 'unique names')
assert.equal(new Set(FISH.map((f) => f.note)).size, FISH.length, 'unique notes')
assert.deepEqual(FISH.filter((f) => f.stars === 6).map((f) => f.id), ['whiskers'])
assert.equal(FISH.find((f) => f.id === 'whiskers').sprite.family, 'catfish')
assert.deepEqual(Object.keys(FISH_BY_ID).sort(), FISH.map((f) => f.id).sort())
const atlas = JSON.parse(readFileSync(new URL('../src/assets/fish/atlas.json', import.meta.url), 'utf8'))
assert.deepEqual(Object.keys(atlas.frames).sort(), FISH.map((f) => f.id).sort())
assert.ok(statSync(new URL('../src/assets/fish/atlas.webp', import.meta.url)).size < 150_000)
for (const fish of FISH) {
  assert.match(fish.id, /^[a-z][a-z0-9_]+$/)
  assert.ok(fish.name && fish.theme && fish.note)
  assert.ok(STARS.includes(fish.stars) && Number.isInteger(fish.weight) && fish.weight > 0)
  assert.ok(fish.time.length && fish.time.every((time) => TIMES.includes(time)))
  assert.ok(fish.seasons.length && fish.seasons.every((season) => SEASONS.includes(season)))
  assert.ok(Number.isInteger(fish.basePrice) && fish.basePrice > 0)
  assert.ok(fish.baits.every((bait) => bait === 'basic'))
  assert.ok(['calm', 'darting', 'floaty', 'sinker', 'stubborn'].includes(fish.temper))
  assert.ok(fish.difficulty >= 0 && fish.difficulty <= 1)
  assert.ok(fish.size.length === 2 && fish.size[0] > 0 && fish.size[1] >= fish.size[0])
  if (Object.hasOwn(legacySize, fish.id)) assert.deepEqual(fish.size, legacySize[fish.id], fish.id)
  assert.deepEqual(FISH_BY_ID[fish.id], {
    size: fish.size, basePrice: fish.basePrice, stars: fish.stars,
    marketTime: marketTime(fish), seasonMask: seasonMask(fish),
  }, fish.id)
  assert.equal(pickSize(fish, () => 0), fish.size[0])
  assert.equal(pickSize(fish, () => 0.999999), fish.size[1])
}
assert.ok(Object.keys(legacySize).every((id) => Object.hasOwn(FISH_BY_ID, id)))
assert.deepEqual(Array.from({ length: 12 }, (_, month) => localSeason(new Date(2026, month, 1))), [
  'winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
])

let state = 101
const rand = () => {
  state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
  return state / 2 ** 32
}
const bites = 10_000
const perHour = ECONOMY.catchMaxPerHour
const totalWeight = STARS.reduce((sum, stars) => sum + ECONOMY.fishBiteWeights[stars], 0)
console.log(`Checked ${FISH.length} species. ${bites.toLocaleString('en-US')} bites per row with plain bait.`)
console.log(`Base pearls/hour assumes ${perHour} landed fish (the server cap), before size bonuses.\n`)
console.log('| Season | Phase | 2★ | 3★ | 4★ | 5★ | 6★ | Base pearls/hour |')
console.log('|---|---|---:|---:|---:|---:|---:|---:|')
const allBaits = Object.keys(ECONOMY.bait)
for (const season of SEASONS) {
  for (const time of TIMES) {
    // Starting at each tier threshold proves that bait and availability cannot erase a tier.
    let weight = 0
    for (const stars of STARS) {
      for (const bait of ['none', 'basic']) {
        const fish = pickFish(time, season, bait, () => (weight + 0.5) / totalWeight)
        assert.equal(fish.stars, stars, `${time}/${season}/${bait}`)
        assert.ok(fish.time.includes(time) && fish.seasons.includes(season))
        if (bait === 'basic') assert.ok(fish.baits.includes(bait))
      }
      weight += ECONOMY.fishBiteWeights[stars]
    }
    for (const bait of allBaits) {
      const fish = pickFish(time, season, bait, () => 0.5)
      assert.ok(fish && FISH_BY_ID[fish.id], `${time}/${season}/${bait}`)
    }

    let pearls = 0
    const counts = [0, 0, 0, 0, 0]
    for (let n = 0; n < bites; n++) {
      const fish = pickFish(time, season, 'none', rand)
      assert.ok(fish.time.includes(time) && fish.seasons.includes(season))
      counts[fish.stars - 2]++
      pearls += fish.basePrice
    }
    const rates = counts.map((count) => `${(100 * count / bites).toFixed(2)}%`)
    console.log(`| ${season} | ${time} | ${rates.join(' | ')} | ${(pearls * perHour / bites).toFixed(0)} |`)
  }
}
