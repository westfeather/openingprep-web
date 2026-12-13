// Shared bits for fetching games straight from Lichess / Chess.com in the visitor's browser.
// Each visitor then uses their own rate limit at those sites, instead of everyone sharing our server's.
import type { Color, Game, Speed } from '../types'

export type Period = 'all' | 'year' | 'months3' | 'custom'

export interface Progress {
  loaded: number
  percent: number
}

export interface FetchOptions {
  username: string
  /** Unix seconds; 0 = all time */
  since: number
  speeds: Speed[]
  color: Color
  signal: AbortSignal
}

/** The site couldn't be reached from the browser (blocked by CORS, an extension, a firewall…). */
export class DirectUnavailable extends Error {}

/** A clear message for the user (user not found, rate limited…). */
export class SiteError extends Error {}

export const MAX_PLIES = 40
export const BATCH_SIZE = 50

/** fetch() that turns "the browser couldn't reach it" into DirectUnavailable. */
export async function directFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new DirectUnavailable((err as Error).message)
  }
}

export function periodStart(period: Period, since: string | null): number {
  const now = Math.floor(Date.now() / 1000)
  if (period === 'custom') {
    const t = since ? Date.parse(`${since}T00:00:00Z`) : NaN
    if (Number.isNaN(t)) throw new SiteError('Pick a start date')
    return Math.floor(t / 1000)
  }
  if (period === 'year') return now - 365 * 86400
  if (period === 'months3') return now - 91 * 86400
  return 0
}

/** Collects games into batches and works out how far back in the period we are. */
export class Batcher {
  private batch: Game[] = []
  private loaded = 0
  private readonly now = Date.now() / 1000
  private readonly onBatch: (games: Game[], p: Progress) => void
  private readonly span: number

  constructor(start: number, onBatch: (games: Game[], p: Progress) => void) {
    this.span = Math.max(this.now - start, 1)
    this.onBatch = onBatch
  }

  add(game: Game) {
    this.batch.push(game)
    this.loaded++
    if (this.batch.length >= BATCH_SIZE) {
      // Games arrive newest first: the oldest one so far shows how far back we are
      const percent = Math.min(99, Math.round((100 * (this.now - game.played_at)) / this.span))
      this.onBatch(this.batch, { loaded: this.loaded, percent })
      this.batch = []
    }
  }

  finish(): number {
    this.onBatch(this.batch, { loaded: this.loaded, percent: 100 })
    this.batch = []
    return this.loaded
  }
}

/** Splits a stream of text into lines as it arrives. */
export async function* readLines(body: ReadableStream): AsyncGenerator<string> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    yield* lines
  }
  if (buffer) yield buffer
}
