export type SeenVersions = Record<string, number>
const MAX_ITEMS = 512
const validId = /^(?:island|cottage):[a-z0-9][a-z0-9:-]{0,62}$/

export function normalizeSeen(value: unknown): SeenVersions {
  const result: SeenVersions = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result
  let remaining = MAX_ITEMS
  for (const [id, version] of Object.entries(value)) {
    if (!validId.test(id) || typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1 || version > 65_535) continue
    result[id] = version
    if (--remaining === 0) break
  }
  return result
}

export function coversSeen(versions: SeenVersions | undefined, other: SeenVersions): boolean {
  return Object.entries(other).every(([id, version]) => (versions?.[id] ?? 0) >= version)
}

export function mergeSeen(current: SeenVersions, incoming: SeenVersions): SeenVersions {
  const merged = { ...current }
  let remaining = MAX_ITEMS - Object.keys(current).length
  for (const [id, version] of Object.entries(incoming)) {
    if (Object.hasOwn(merged, id)) merged[id] = Math.max(merged[id], version)
    else if (remaining > 0) {
      merged[id] = version
      remaining--
    }
  }
  return merged
}
