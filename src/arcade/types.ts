/** The sounds a minigame can ask for (Ambient.arcade). */
export type Sfx = 'turn' | 'turnBack' | 'clear' | 'lockClear' | 'start' | 'tick' | 'end' | 'best' | 'pin' | 'eject' | 'miss'

/** What the deck hands a game. */
export interface GameIO {
  sfx(kind: Sfx): void
  reduced: boolean
  /** the dealt puzzle is cleared (call once; the deck deals the next one) */
  solved(): void
  /** a line for screen readers */
  say(text: string): void
}

/** A game in play, on the board the deck gave it. */
export interface GameRun {
  /** deal a fresh puzzle at this level (0 is the first of a run) and take input */
  deal(level: number): void
  /** stop taking input (time's up, or the preview before a run) */
  freeze(): void
  /** put the keyboard focus on the board */
  focus?(): void
  destroy(): void
}

/** A minigame on the deck's shelf. */
export interface Minigame {
  id: string
  title: string
  /** A work-in-progress game playable by signed-in admins only. */
  adminOnly?: boolean
  tagline: string
  rules: string
  /** how to play it with a mouse and keyboard */
  controls: string[]
  /** how to play it on a touch screen (shown instead of `controls` there) */
  touch: string[]
  /** a small SVG for its card */
  icon: string
  create(board: HTMLElement, io: GameIO): GameRun
}
