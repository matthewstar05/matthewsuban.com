/** Matthew thinks here, off the page's thread (task 41): a game's moves in, his move out. */
import { chooseMove } from './engine'

const ctx = self as unknown as { postMessage(m: unknown): void; onmessage: ((e: MessageEvent<{ id: number; history: string[] }>) => void) | null }

ctx.onmessage = (e) => {
  const t = performance.now()
  try {
    ctx.postMessage({ id: e.data.id, ...chooseMove(e.data.history), ms: performance.now() - t })
  } catch (err) {
    ctx.postMessage({ id: e.data.id, error: String(err) })
  }
}
