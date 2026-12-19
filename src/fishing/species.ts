import { ECONOMY, rodConfig, type RodId } from '../shared/economy.ts'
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

/** Apply the tier odds first (adjusted by bait and rod), then pick by species weight among the eligible fish. */
export function pickFish(
  time: Time,
  season: Season,
  bait: Bait = 'none',
  rand = Math.random,
  rod: RodId = 'starter',
): Fish {
  const cfg = ECONOMY.bait[bait] as {
    favours?: readonly Time[]
    phaseAffinity?: number
    season?: Season
    seasonAffinity?: number
    rarity?: Partial<Record<Stars, number>>
  }
  const rCfg = rodConfig(rod)
  const eligible = FISH.filter((fish) => {
    const timeOk = fish.time.includes(time)
      || (cfg.favours !== undefined && fish.time.some((t) => cfg.favours!.includes(t)))
    const seasonOk = fish.seasons.includes(season)
      || (cfg.season !== undefined && fish.seasons.includes(cfg.season))
    const baitOk = bait !== 'basic' || fish.baits.includes('basic')
    return timeOk && seasonOk && baitOk
  })
  const tiers = STARS.filter((stars) => eligible.some((fish) => fish.stars === stars))
  if (!tiers.length) throw new Error(`No fish for ${time}, ${season}, ${bait}`)
  const stars = weighted(
    tiers,
    (tier) => ECONOMY.fishBiteWeights[tier] * (cfg.rarity?.[tier] ?? 1) * (rCfg.rarity[tier] ?? 1),
    rand,
  )
  const speciesWeight = (fish: Fish) => {
    let w = fish.weight
    if (cfg.favours && cfg.phaseAffinity && fish.time.every((t) => cfg.favours!.includes(t))) {
      w *= cfg.phaseAffinity
    }
    if (cfg.season && cfg.seasonAffinity && fish.seasons.includes(cfg.season) && fish.seasons.length < SEASONS.length) {
      w *= fish.seasons.includes(season) ? 2 : cfg.seasonAffinity
    }
    return w
  }
  return weighted(eligible.filter((fish) => fish.stars === stars), speciesWeight, rand)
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
