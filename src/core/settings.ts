/**
 * The visitor's settings (the ⚙︎ panel), kept in localStorage under one versioned key. They are read when this
 * module loads, before the island is built, so the graphics quality and time of day apply from the first frame.
 * URL options (`?q`, `?time`) still win over them, for shared links and the QA screenshots.
 */
export type QualityChoice = 'auto' | 'low' | 'medium' | 'high'
export type MotionChoice = 'system' | 'reduce' | 'full'
export type TimeChoice = 'clock' | 'day' | 'sunrise' | 'sunset' | 'night'

export interface Settings {
  quality: QualityChoice
  motion: MotionChoice
  muted: boolean
  volume: number     // master, 0..1
  music: number
  ambience: number   // wind, music, birds, crickets and chimes, 0..1
  effects: number    // clicks, hovers and the panel swish, 0..1
  time: TimeChoice
  hints: boolean     // "drag to look around", hover-label hints, the caption on the name
  intro: boolean     // the flight up through the clouds after "step onto the island"
  easyReel: boolean  // fishing (task 42): a bigger catch zone, calmer fish, longer to hook
}

export const DEFAULTS: Readonly<Settings> = {
  quality: 'auto', motion: 'system', muted: false, volume: 1, music: 0.8, ambience: 1, effects: 1, time: 'clock', hints: true, intro: true, easyReel: false,
}

const KEY = 'island-settings-v1'
const CHOICES: Partial<Record<keyof Settings, readonly string[]>> = {
  quality: ['auto', 'low', 'medium', 'high'], motion: ['system', 'reduce', 'full'], time: ['clock', 'day', 'sunrise', 'sunset', 'night'],
}

function load(): Settings {
  let saved: Record<string, unknown> = {}
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {} } catch { /* storage off or corrupt: defaults */ }
  // before settings existed, mute had its own key
  try { if (saved.muted === undefined && localStorage.getItem('island-muted') === '1') saved.muted = true } catch { /* */ }
  const s: Settings = { ...DEFAULTS }
  for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
    const v = saved[k]
    if (typeof v !== typeof DEFAULTS[k]) continue
    if (CHOICES[k] && !CHOICES[k]!.includes(v as string)) continue
    if (typeof v === 'number' && !(v >= 0 && v <= 1)) continue
    ;(s as any)[k] = v
  }
  return s
}

export const settings: Settings = load()

export function saveSettings(patch: Partial<Settings>) {
  Object.assign(settings, patch)
  try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* private mode with storage off: still applies for this visit */ }
}

export const systemReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Whether motion should be reduced: the visitor's choice, or their system's when they haven't made one. */
export const prefersReducedMotion = () => settings.motion === 'reduce' || (settings.motion === 'system' && systemReducedMotion())
