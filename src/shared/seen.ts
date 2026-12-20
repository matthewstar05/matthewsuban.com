import { coversSeen, mergeSeen, normalizeSeen, type SeenVersions } from './seenVersions.ts'

export const SEEN_KEY = 'island-seen-v1'
export const SEEN_CHANGED = 'island-seen-changed'

// The first catalogue ships at version 1. Set a higher version here when a
// shipped interaction changes enough that returning visitors should find it again.
const SINCE: Readonly<SeenVersions> = {}

function readSeen(): SeenVersions {
  try { return normalizeSeen(JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null')) }
  catch { return {} }
}

let local = typeof window === 'undefined' ? {} : readSeen()
let account: SeenVersions = {}

function changed() {
  window.dispatchEvent(new Event(SEEN_CHANGED))
}

function persistLocal() {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(local)) }
  catch { /* keep the visit working when storage is unavailable */ }
}

export function localSeen(): SeenVersions {
  return local
}

export function showAccountSeen(value: SeenVersions = {}) {
  if (coversSeen(account, value) && coversSeen(value, account)) return
  account = value
  changed()
}

export function seen(id: string, since = SINCE[id] ?? 1): boolean {
  return Math.max(local[id] ?? 0, account[id] ?? 0) >= since
}

export function markSeen(id: string, since = SINCE[id] ?? 1) {
  if (seen(id, since)) return
  const entry = normalizeSeen({ [id]: since })
  if (!Object.hasOwn(entry, id)) return
  local = mergeSeen(mergeSeen(readSeen(), local), entry)
  persistLocal()
  changed()
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== SEEN_KEY) return
    const stored = readSeen()
    const before = local
    local = mergeSeen(stored, local)
    // Overlapping writes in two tabs should keep both sets of discoveries.
    if (!coversSeen(stored, local)) persistLocal()
    if (!coversSeen(before, local)) changed()
  })
}
