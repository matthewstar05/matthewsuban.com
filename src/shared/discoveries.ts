/**
 * Shared discovery tracker (task 26): tracks secrets found across the island and /cottage/
 * plus milestones from the fishing journal ('fishing-v1') and chess game ('chess-v1').
 * Deliberately avoids importing chess/ or fishing/ so initial island chunks stay tiny.
 */

export const DISCOVERIES_KEY = 'island-discoveries-v1'
const FISHING_STORAGE_KEY = 'fishing-v1'
const CHESS_STORAGE_KEY = 'chess-v1'

export type SecretId = 'fragrances' | 'lifting' | 'selene'
export type DiscoveryId = SecretId | 'fishing' | 'chess'

export interface DiscoveryItem {
  id: DiscoveryId
  label: string
  where: string
  found: boolean
  detail?: string
}

const MANUAL_SECRETS: readonly SecretId[] = ['fragrances', 'lifting', 'selene']

function readStored(): Set<SecretId> {
  try {
    const raw = JSON.parse(localStorage.getItem(DISCOVERIES_KEY) ?? '{}')
    const arr = Array.isArray(raw?.found) ? raw.found : []
    return new Set(arr.filter((x: unknown): x is SecretId => typeof x === 'string' && MANUAL_SECRETS.includes(x as SecretId)))
  } catch {
    return new Set()
  }
}

export function markDiscovered(id: SecretId): boolean {
  const found = readStored()
  if (found.has(id)) return false
  found.add(id)
  try {
    localStorage.setItem(DISCOVERIES_KEY, JSON.stringify({ found: [...found].sort() }))
  } catch {
    /* private mode */
  }
  return true
}

function readFishingCount(): number {
  try {
    const caught = JSON.parse(localStorage.getItem(FISHING_STORAGE_KEY) ?? '{}')?.caught
    return caught && typeof caught === 'object' ? Object.keys(caught).length : 0
  } catch {
    return 0
  }
}

function readChessWins(): number {
  try {
    const won = JSON.parse(localStorage.getItem(CHESS_STORAGE_KEY) ?? '{}')?.record?.won
    return typeof won === 'number' && Number.isFinite(won) ? won : 0
  } catch {
    return 0
  }
}

export function readDiscoveries(): { count: number; total: number; items: DiscoveryItem[] } {
  const manual = readStored()
  const fishCount = readFishingCount()
  const chessWins = readChessWins()
  const items: DiscoveryItem[] = [
    { id: 'fragrances', label: 'Fragrance cabinet', where: 'inside the cottage', found: manual.has('fragrances') },
    { id: 'lifting', label: 'Lifting corner', where: 'inside the cottage', found: manual.has('lifting') },
    { id: 'selene', label: 'Selene on the swing', where: 'on the wishing tree', found: manual.has('selene') },
    { id: 'fishing', label: 'Pond fish journal', where: 'by the pier pond', found: fishCount > 0, detail: fishCount > 0 ? `${fishCount} caught` : undefined },
    { id: 'chess', label: 'Beat Matthew at chess', where: 'at the chess board', found: chessWins > 0, detail: chessWins > 0 ? `${chessWins} won` : undefined },
  ]
  return { count: items.filter((i) => i.found).length, total: items.length, items }
}

export function discoveryLabel(): string {
  const { count, total } = readDiscoveries()
  return `secrets found: ${count} / ${total}`
}
