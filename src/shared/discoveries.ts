import { getGameRecords, type SecretId } from './gameRecords'
export { recordDiscovery as markDiscovered } from './gameRecords'

/**
 * Both pages read from the same private records, including fishing and chess milestones.
 */
export type DiscoveryId = SecretId | 'fishing' | 'chess'

export interface DiscoveryItem {
  id: DiscoveryId
  label: string
  where: string
  found: boolean
  detail?: string
}

export function readDiscoveries({ secrets, fish, chess } = getGameRecords()): { count: number; total: number; items: DiscoveryItem[] } {
  const fishCount = Object.keys(fish).length
  const chessWins = chess.won
  const items: DiscoveryItem[] = [
    { id: 'fragrances', label: 'Fragrance cabinet', where: 'inside the cottage', found: secrets.includes('fragrances') },
    { id: 'lifting', label: 'Lifting corner', where: 'inside the cottage', found: secrets.includes('lifting') },
    { id: 'selene', label: 'Selene on the swing', where: 'on the wishing tree', found: secrets.includes('selene') },
    { id: 'fishing', label: 'Pond fish journal', where: 'by the pier pond', found: fishCount > 0, detail: fishCount > 0 ? `${fishCount} caught` : undefined },
    { id: 'chess', label: 'Beat Matthew at chess', where: 'at the chess board', found: chessWins > 0, detail: chessWins > 0 ? `${chessWins} won` : undefined },
  ]
  return { count: items.filter((i) => i.found).length, total: items.length, items }
}

export function discoveryLabel(): string {
  const { count, total } = readDiscoveries()
  return `secrets found: ${count} / ${total}`
}
