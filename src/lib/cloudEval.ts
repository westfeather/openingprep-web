// Evaluations from the Lichess cloud (positions someone already analysed deeply on Lichess).
// Free and instant, but only for positions that are in the cloud: others give "no eval".
// Requests go one at a time, as Lichess asks, and every answer is remembered.
import { useEffect, useState } from 'react'
import { Chess } from 'chess.js'

/** White's view: centipawns, or mate in n (negative: Black mates). null: not in the cloud. */
export type CloudEval = { cp?: number; mate?: number } | null

const cache = new Map<string, CloudEval>()
let queue: Promise<unknown> = Promise.resolve()

const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

async function fetchEval(fen: string, signal: AbortSignal): Promise<CloudEval> {
  const k = key(fen)
  if (cache.has(k)) return cache.get(k)!
  const res = await fetch(`https://lichess.org/api/cloud-eval?${new URLSearchParams({ fen })}`, { signal })
  if (res.status === 404) {
    cache.set(k, null)
    return null
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`) // e.g. rate limited: don't remember, try again later
  const pv = (await res.json()).pvs?.[0]
  const value: CloudEval = pv ? (pv.mate !== undefined ? { mate: pv.mate } : { cp: pv.cp ?? 0 }) : null
  cache.set(k, value)
  return value
}

/** Queued, so only one request to Lichess runs at a time across the whole page. */
function queued(fen: string, signal: AbortSignal): Promise<CloudEval> {
  const run = queue.then(() => (signal.aborted ? Promise.reject(new DOMException('aborted', 'AbortError')) : fetchEval(fen, signal)))
  queue = run.catch(() => {})
  return run
}

/** Pawns from White's view; mate counts as ±100. */
export function pawns(e: CloudEval): number | null {
  if (!e) return null
  if (e.mate !== undefined) return e.mate > 0 ? 100 : -100
  return (e.cp ?? 0) / 100
}

export function formatEval(e: CloudEval): string {
  if (!e) return '–'
  if (e.mate !== undefined) return `${e.mate > 0 ? '+' : '−'}M${Math.abs(e.mate)}`
  const v = (e.cp ?? 0) / 100
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1)
}

export interface MoveEvals {
  /** Eval after each move (by SAN); missing = still loading. */
  after: Map<string, CloudEval>
  /** Eval of the position itself (best play), to judge how much a move gives away. */
  here: CloudEval | undefined
}

/** Cloud evals for the current position and for the position after each of these moves. */
export function useCloudEvals(fen: string, sans: string[], enabled: boolean): MoveEvals {
  const [state, setState] = useState<MoveEvals>({ after: new Map(), here: undefined })
  const sansKey = sans.join(' ')

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const after = new Map<string, CloudEval>()
    let here: CloudEval | undefined
    setState({ after: new Map(after), here })
    const chess = new Chess(fen)
    const targets: [san: string, fen: string][] = []
    for (const san of sansKey ? sansKey.split(' ') : []) {
      try {
        chess.move(san)
        targets.push([san, chess.fen()])
        chess.undo()
      } catch { /* not legal here */ }
    }
    ;(async () => {
      try {
        here = await queued(fen, controller.signal)
        setState({ after: new Map(after), here })
        for (const [san, f] of targets) {
          after.set(san, await queued(f, controller.signal))
          setState({ after: new Map(after), here })
        }
      } catch { /* aborted, offline or rate limited: show what we have */ }
    })()
    return () => controller.abort()
  }, [fen, sansKey, enabled])

  return state
}
