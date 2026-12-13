import { useEffect, useRef } from 'react'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { Key } from 'chessground/types'
import { Chess, SQUARES } from 'chess.js'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'

interface Props {
  fen: string
  lastMove?: [string, string]
  orientation: 'white' | 'black'
  /** Arrows for the engine's lines, best first, as UCI (e.g. "e2e4"). */
  bestMoves: string[]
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

const BRUSHES = ['paleBlue', 'paleGrey']

export default function Board({ fen, lastMove, orientation, bestMoves, onMove }: Props) {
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
      drawable: {
        autoShapes: bestMoves.map((uci, i) => ({
          orig: uci.slice(0, 2) as Key,
          dest: uci.slice(2, 4) as Key,
          brush: BRUSHES[i] ?? 'paleGrey',
        })),
      },
    })
  }, [fen, lastMove, orientation, bestMoves])

  return <div className="board" ref={el} />
}
