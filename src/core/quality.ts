import type { Tier } from './globals'
import { settings } from './settings'

export interface Quality {
  tier: Tier
  dpr: number
  msaa: number
  grassClumps: number
  grassCards: number
  maxPixels: number   // cap on drawing-buffer pixels (Retina + big windows were rendering 12M px a frame)
  leafScale: number   // multiplier on leaves per canopy
  bloom: boolean
  outline: boolean
  shadows: boolean
  polaroidSwipeDurationScale: number
}

/** The tier this device gets when nobody picks one: low for touch and small screens, else by CPU cores. */
export function autoTier(): Tier {
  const coarse = matchMedia('(pointer: coarse)').matches
  const small = Math.min(innerWidth, innerHeight) < 720
  const cores = navigator.hardwareConcurrency || 4
  return coarse || small ? 'low' : cores >= 8 ? 'high' : 'medium'
}

export function detectQuality(): Quality {
  const params = new URLSearchParams(location.search)
  // ?q=… wins (shared links, QA); otherwise the visitor's choice in settings, if they made one
  const forced = (params.get('q') ?? (settings.quality === 'auto' ? null : settings.quality)) as Tier | null
  let tier: Tier = autoTier()
  if (forced === 'low' || forced === 'medium' || forced === 'high') tier = forced
  const dprCap = tier === 'high' ? 1.6 : tier === 'medium' ? 1.35 : 1.25
  return {
    tier,
    dpr: Math.min(devicePixelRatio || 1, dprCap),
    msaa: tier === 'high' ? 4 : tier === 'medium' ? 2 : 0,
    grassClumps: tier === 'high' ? 15000 : tier === 'medium' ? 10500 : 6000,
    grassCards: tier === 'low' ? 3 : 4,
    maxPixels: tier === 'high' ? 3.4e6 : tier === 'medium' ? 2.5e6 : 1.6e6,
    leafScale: tier === 'high' ? 1 : tier === 'medium' ? 0.7 : 0.42,
    bloom: true,
    outline: tier !== 'low',
    shadows: false,
    polaroidSwipeDurationScale: tier === 'low' ? 0.75 : 1,
  }
}
