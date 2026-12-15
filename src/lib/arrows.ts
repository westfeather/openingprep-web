// Arrows on the board: the opponent's moves (green, more opaque = played more often),
// your repertoire (brown) and the engine's lines (blue / grey, drawn on top).
import { Chess } from 'chess.js'
import type { DrawShape } from 'chessground/draw'
import type { DrawBrushes } from 'chessground/draw'
import type { Key } from 'chessground/types'
import type { MoveStat } from './types'

const GREEN = '#3f9b1f'
const BROWN = '#8b5a2b'
export const MIX_PATTERN_ID = 'op-arrow-mix'
export const ARROW_COLORS = { green: GREEN, brown: BROWN }

/** Opponent arrows: share of games -> opacity. Moves below the last step get no arrow. */
const OPPONENT_STEPS: [minShare: number, opacity: number][] = [
  [0.5, 0.95], [0.25, 0.75], [0.1, 0.55], [0.03, 0.35],
]
const MAX_OPPONENT_ARROWS = 8

export const BRUSHES: DrawBrushes = {
  ...Object.fromEntries(OPPONENT_STEPS.map(([, opacity], i) => [
    `opp${i}`, { key: `op${i}`, color: GREEN, opacity, lineWidth: 10 },
  ])),
  // A move that is both the opponent's and in your repertoire: one arrow, striped green/brown
  ...Object.fromEntries(OPPONENT_STEPS.map(([, opacity], i) => [
    `mix${i}`, { key: `mx${i}`, color: `url(#${MIX_PATTERN_ID})`, opacity: Math.max(opacity, 0.75), lineWidth: 10 },
  ])),
  repertoire: { key: 'rep', color: BROWN, opacity: 0.9, lineWidth: 10 },
} as unknown as DrawBrushes

function fromTo(chess: Chess, san: string): { orig: Key; dest: Key } | null {
  try {
    const m = chess.move(san)
    chess.undo()
    return { orig: m.from as Key, dest: m.to as Key }
  } catch {
    return null
  }
}

export function moveArrows(fen: string, opponent: MoveStat[], repertoire: string[]): DrawShape[] {
  const chess = new Chess(fen)
  const reps = new Set(repertoire)
  const total = opponent.reduce((n, m) => n + m.games, 0)
  const shapes: DrawShape[] = []
  const drawn = new Set<string>()

  for (const m of [...opponent].sort((a, b) => b.games - a.games).slice(0, MAX_OPPONENT_ARROWS)) {
    const share = total ? m.games / total : 0
    const step = OPPONENT_STEPS.findIndex(([min]) => share >= min)
    if (step < 0) continue
    const ft = fromTo(chess, m.san)
    if (!ft) continue
    // Also in your repertoire: one striped arrow instead of two on top of each other
    shapes.push({ ...ft, brush: reps.has(m.san) ? `mix${step}` : `opp${step}` })
    drawn.add(m.san)
  }
  for (const san of reps) {
    if (drawn.has(san)) continue
    const ft = fromTo(chess, san)
    if (ft) shapes.push({ ...ft, brush: 'repertoire' })
  }
  return shapes
}

const ENGINE_BRUSHES = ['paleBlue', 'paleGrey']

export function engineArrows(bestMoves: string[]): DrawShape[] {
  return bestMoves.map((uci, i) => ({
    orig: uci.slice(0, 2) as Key,
    dest: uci.slice(2, 4) as Key,
    brush: ENGINE_BRUSHES[i] ?? 'paleGrey',
  }))
}
