/**
 * Pure fish catalogue data shared between the browser game and the server economy rules.
 * No CSS, DOM, Firebase or save-store imports belong here.
 */

/** How a fish moves on the reel: calm wanders, darting jumps about, floaty rises, sinker hugs the bottom,
 *  and stubborn mixes the last two with bursts. */
export type Temper = 'calm' | 'darting' | 'floaty' | 'sinker' | 'stubborn'
export type Time = 'any' | 'day' | 'night'

export interface FishLook {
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
  look: FishLook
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

export const FISH_IDS: readonly string[] = FISH.map((f) => f.id)
export const FISH_BY_ID: Readonly<Record<string, Fish>> = Object.fromEntries(FISH.map((f) => [f.id, f]))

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
