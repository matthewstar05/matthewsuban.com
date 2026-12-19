import { ECONOMY } from '../shared/economy.ts'
import { FISH, type Bait, type Fish, type Season, type Stars, type Time } from './catalogue.ts'

export { FISH, type Fish }
export const FISH_BY_ID: Readonly<Partial<Record<string, Fish>>> =
  Object.fromEntries(FISH.map((fish) => [fish.id, fish]))

export const STARS = [2, 3, 4, 5, 6] as const satisfies readonly Stars[]
export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const satisfies readonly Season[]
export const TIMES = ['sunrise', 'day', 'sunset', 'night'] as const satisfies readonly Time[]

/** Northern Hemisphere seasons, using the local date of the visitor. */
export function localSeason(date = new Date()): Season {
  return SEASONS[Math.floor(((date.getMonth() + 1) % 12) / 3)]
}

/** Apply the tier odds first, then pick by species weight among the eligible fish. */
export function pickFish(time: Time, season: Season, bait: Bait = 'none', rand = Math.random): Fish {
  const eligible = FISH.filter((fish) => fish.time.includes(time) && fish.seasons.includes(season)
    && (bait === 'none' || fish.baits.includes(bait)))
  const tiers = STARS.filter((stars) => eligible.some((fish) => fish.stars === stars))
  if (!tiers.length) throw new Error(`No fish for ${time}, ${season}, ${bait}`)
  const stars = weighted(tiers, (tier) => ECONOMY.fishBiteWeights[tier], rand)
  return weighted(eligible.filter((fish) => fish.stars === stars), (fish) => fish.weight, rand)
}

function weighted<T>(items: readonly T[], weight: (item: T) => number, rand: () => number): T {
  let roll = rand() * items.reduce((total, item) => total + weight(item), 0)
  for (const item of items) {
    roll -= weight(item)
    if (roll < 0) return item
  }
  return items[items.length - 1]
}

/** A length in its range, big ones rarer (rounded to 0.5 cm). */
export function pickSize(fish: Fish, rand = Math.random) {
  const [min, max] = fish.size
  return Math.round((min + (max - min) * rand() ** 1.6) * 2) / 2
}
