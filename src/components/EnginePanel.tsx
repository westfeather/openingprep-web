import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Chess } from 'chess.js'
import { Engine, ENGINE_LINES, formatScore, whiteShare, type EngineInfo } from '../lib/engine'

interface Props {
  fen: string
  on: boolean
  /** First move of each engine line, best first (UCI, e.g. "e2e4"). */
  onBestMoves: (uci: string[]) => void
  /** The best line for the current position (for the eval bar next to the board). */
  onEval: (info: EngineInfo | undefined) => void
}

function pvToSan(fen: string, pv: string[]): string {
  const chess = new Chess(fen)
  const out: string[] = []
  for (const uci of pv.slice(0, 8)) {
    try {
      const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      const num = m.color === 'w' ? `${chess.moveNumber()}. ` : out.length === 0 ? `${chess.moveNumber() - 1}… ` : ''
      out.push(num + m.san)
    } catch {
      break
    }
  }
  return out.join(' ')
}

export default function EnginePanel({ fen, on, onBestMoves, onEval }: Props) {
  const { t } = useTranslation()
  const [lines, setLines] = useState<EngineInfo[]>([])
  const engine = useRef<Engine | null>(null)

  useEffect(() => {
    if (!on) {
      engine.current?.destroy()
      engine.current = null
      setLines([])
      onBestMoves([])
      return
    }
    if (!engine.current) {
      engine.current = new Engine()
      engine.current.onInfo = (info) => {
        setLines((prev) => {
          const next = prev.filter((l) => l.fen === info.fen)
          next[info.multipv - 1] = info
          return next
        })
      }
    }
    setLines([])
    engine.current.analyse(fen)
  }, [on, fen, onBestMoves])

  useEffect(() => () => engine.current?.destroy(), [])

  const current = lines.filter((l) => l && l.fen === fen)
  const arrows = current.map((l) => l.pv[0]).join(',')
  useEffect(() => {
    if (on) onBestMoves(arrows ? arrows.split(',') : [])
  }, [on, arrows, onBestMoves])

  const best = on ? current[0] : undefined
  useEffect(() => onEval(best), [best, onEval])
  const depth = current[0]?.depth

  if (!on) return null

  return (
    <section className="card engine">
      <div className="engine-head">
        <h3>{t('engine.title')}</h3>
        {depth !== undefined && <span className="muted">{t('engine.depth', { depth })}</span>}
      </div>
      <div className="evalbar" aria-hidden><div style={{ width: `${whiteShare(current[0])}%` }} /></div>
      <div className="engine-lines">
        {current.length === 0 ? (
          <p className="muted engine-wait">{t('engine.starting')}</p>
        ) : (
          Array.from({ length: ENGINE_LINES }, (_, i) => current[i]).map((info, i) =>
            info ? (
              <div className="engine-line" key={i}>
                <strong className={`score ${i === 0 ? 'best' : ''}`}>{formatScore(info)}</strong>
                <span className="pv">{pvToSan(fen, info.pv)}</span>
              </div>
            ) : null,
          )
        )}
      </div>
    </section>
  )
}
