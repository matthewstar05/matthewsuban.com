import { BIG_THREE_LIFTS, cleanSelfReportedPrs, type BigThreeLift, type SelfReportedPrs } from './hevyData'

const PRS_DOC_ID = 'hevyPrs'

interface FirestoreField {
  integerValue?: string
  doubleValue?: number
  mapValue?: { fields?: Record<string, FirestoreField> }
}

const num = (f?: FirestoreField) =>
  f?.doubleValue !== undefined ? f.doubleValue : f?.integerValue !== undefined ? Number(f.integerValue) : undefined

function firestoreNamespace(): string {
  const ns = import.meta.env.VITE_FIRESTORE_NAMESPACE?.trim()
  return ns === '' ? '' : ns ?? 'main'
}

function emulatorHost(): string | null {
  if (typeof location === 'undefined') return null
  const override = (globalThis as { __FIREBASE_EMULATOR_HOST__?: string }).__FIREBASE_EMULATOR_HOST__
  if (override) return override
  const envFlag = import.meta.env.VITE_USE_FIREBASE_EMULATOR
  if (envFlag === '1' || envFlag === 'true') return '127.0.0.1'
  return null
}

/**
 * Reads public self-reported SBD PRs from Firestore (`sites/{ns}/config/hevyPrs`) over REST
 * so the lifting card loads zero Firestore SDK bytes for visitors and bypasses CDN cache.
 * Returns `null` when Firestore is unconfigured or unreachable.
 */
export async function fetchSelfReportedPrs(): Promise<SelfReportedPrs | null> {
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim()
  if (!projectId) return null
  const ns = firestoreNamespace()
  const path = ns ? `sites/${encodeURIComponent(ns)}/config/${PRS_DOC_ID}` : `config/${PRS_DOC_ID}`
  const host = emulatorHost()
  const base = host
    ? `http://${host}:8080/v1`
    : 'https://firestore.googleapis.com/v1'
  const url = `${base}/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}`
  try {
    const res = await fetch(url, { cache: 'no-store' })
    if (res.status === 404) return {}
    if (!res.ok) return null
    const body = await res.json() as { fields?: Record<string, FirestoreField> }
    const fields = body.fields ?? {}
    const parsed: Record<string, unknown> = {}
    for (const { key } of BIG_THREE_LIFTS) {
      const entry = fields[key]?.mapValue?.fields
      if (!entry) continue
      parsed[key] = { lbs: num(entry.lbs), reps: num(entry.reps), updatedAt: num(entry.updatedAt) }
    }
    return cleanSelfReportedPrs(parsed)
  } catch {
    return null
  }
}

/** Renders Bench/Squat/Deadlift weight × reps input rows with consistent attributes and labels. */
export function renderSelfReportedPrRows(
  prs: SelfReportedPrs,
  opts: {
    rowClass: string
    labelClass: string
    fieldClass: string
    timesClass: string
    clearClass: string
    disabled: boolean
  },
): string {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
  const dis = opts.disabled ? ' disabled' : ''
  return BIG_THREE_LIFTS.map(({ key, label }) => {
    const cur = prs[key]
    return `<div class="${opts.rowClass}">
      <span class="${opts.labelClass}">${label}</span>
      <label class="${opts.fieldClass}"><span>lb</span><input name="lbs-${key}" type="number" min="0" max="5000" step="0.5" inputmode="decimal" placeholder="—" value="${cur ? esc(String(cur.lbs)) : ''}" aria-label="${label} weight in pounds"${dis}></label>
      <span class="${opts.timesClass}" aria-hidden="true">×</span>
      <label class="${opts.fieldClass}"><span>reps</span><input name="reps-${key}" type="number" min="1" max="10000" step="1" inputmode="numeric" placeholder="1" value="${cur ? esc(String(cur.reps)) : ''}" aria-label="${label} reps"${dis}></label>
      <button type="button" class="${opts.clearClass}" data-clear-pr="${key}" aria-label="Clear self-reported ${label} PR"${dis}>Clear</button>
    </div>`
  }).join('')
}

/** Parses and validates Bench/Squat/Deadlift form inputs into a clean PR map. */
export function parseSelfReportedPrForm(
  read: (lift: BigThreeLift) => { lbs: string; reps: string },
  existing: SelfReportedPrs = {},
): { prs: SelfReportedPrs } | { error: string } {
  const next: SelfReportedPrs = {}
  const now = Math.floor(Date.now() / 1000)
  for (const { key, label } of BIG_THREE_LIFTS) {
    const raw = read(key)
    const lbsText = raw.lbs.trim()
    const repsText = raw.reps.trim()
    if (!lbsText && !repsText) continue
    if (!lbsText) return { error: `Enter a weight in lb for ${label}, or clear both fields.` }
    const lbs = Number(lbsText)
    if (!Number.isFinite(lbs) || lbs <= 0 || lbs > 5000) {
      return { error: `Enter a valid weight in lb for ${label} (1–5000).` }
    }
    const reps = repsText === '' ? 1 : Number(repsText)
    if (!Number.isInteger(reps) || reps < 1 || reps > 10000) {
      return { error: `Enter whole-number reps for ${label} (1 or more).` }
    }
    const roundedLbs = Math.round(lbs * 10) / 10
    const prev = existing[key]
    const unchanged = prev && prev.lbs === roundedLbs && prev.reps === reps
    next[key] = { lbs: roundedLbs, reps, updatedAt: unchanged && prev.updatedAt ? prev.updatedAt : now }
  }
  return { prs: next }
}

/** Saves self-reported SBD PRs to Firestore (requires an admin session per Firestore rules). */
export async function saveSelfReportedPrs(prs: SelfReportedPrs): Promise<SelfReportedPrs> {
  const cleaned = cleanSelfReportedPrs(prs)
  const [{ doc, setDoc }, { getFirebaseDb }, { getCollections }] = await Promise.all([
    import('firebase/firestore'),
    import('./firebase'),
    import('./collections'),
  ])
  await setDoc(doc(getCollections(getFirebaseDb()).config, PRS_DOC_ID), cleaned)
  return cleaned
}
