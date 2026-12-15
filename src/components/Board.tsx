import { useEffect, useRef } from 'react'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { Key } from 'chessground/types'
import type { DrawShape } from 'chessground/draw'
import { Chess, SQUARES } from 'chess.js'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import { ARROW_COLORS, BRUSHES, MIX_PATTERN_ID } from '../lib/arrows'

interface Props {
  fen: string
  lastMove?: [string, string]
  orientation: 'white' | 'black'
  /** Arrows to draw (opponent, repertoire, engine). */
  shapes: DrawShape[]
  onMove: (from: string, to: string) => void
}

function legalDests(chess: Chess): Map<Key, Key[]> {
  const dests = new Map<Key, Key[]>()
  for (const sq of SQUARES) {
    const moves = chess.moves({ square: sq, verbose: true })
    if (moves.length) dests.set(sq, moves.map((m) => m.to))
  }
  return dests
}

export default function Board({ fen, lastMove, orientation, shapes, onMove }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const api = useRef<Api | null>(null)
  const onMoveRef = useRef(onMove)
  onMoveRef.current = onMove

  useEffect(() => {
    if (!el.current) return
    api.current = Chessground(el.current, {
      movable: { free: false, showDests: true, events: { after: (o, d) => onMoveRef.current(o, d) } },
      draggable: { showGhost: true },
      highlight: { lastMove: true, check: true },
      drawable: { brushes: BRUSHES },
    })
    return () => api.current?.destroy()
  }, [])

  useEffect(() => {
    const chess = new Chess(fen)
    const turn = chess.turn() === 'w' ? 'white' : 'black'
    api.current?.set({
      fen,
      orientation,
      turnColor: turn,
      check: chess.inCheck(),
      lastMove: lastMove as Key[] | undefined,
      movable: { color: turn, dests: legalDests(chess) },
      drawable: { autoShapes: shapes },
    })
  }, [fen, lastMove, orientation, shapes])

  return (
    <>
      <div className="board" ref={el} />
      {/* Striped fill for arrows that are both the opponent's move and your repertoire move.
          Board units: one square = 1, so each stripe is ~1/8 of a square. */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
        <defs>
          <pattern id={MIX_PATTERN_ID} patternUnits="userSpaceOnUse" width="0.25" height="0.25" patternTransform="rotate(45)">
            <rect width="0.125" height="0.25" fill={ARROW_COLORS.green} />
            <rect x="0.125" width="0.125" height="0.25" fill={ARROW_COLORS.brown} />
          </pattern>
        </defs>
      </svg>
    </>
  )
}
