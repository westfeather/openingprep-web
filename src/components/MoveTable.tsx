import { useTranslation } from 'react-i18next'
import type { Game, MoveStat } from '../lib/types'

interface Props {
  title: string
  /** Shown to the right of the title, e.g. a filter. */
  titleExtra?: React.ReactNode
  /** Small line under the title, e.g. what a database contains. */
  subtitle?: React.ReactNode
  /** The moves shown belong to the previous position while new ones load: dim them. */
  stale?: boolean
  /** No reserved height (for a column without data yet). */
  compact?: boolean
  /** Opponent's moves your repertoire covers here (null: the repertoire says nothing about this position). */
  prepared?: Set<string> | null
  /** Move number shown before each move, e.g. "5." for White or "5…" for Black. */
  moveNumber: string
  moves: MoveStat[]
  emptyText: string
  onPlay: (san: string) => void
}

const pct = (n: number, total: number) => (total ? Math.round((100 * n) / total) : 0)

const player = (name: string, rating: number | null) => (rating ? `${name} (${rating})` : name)

/** One game in a single line, like "Alice (2119) 0-1 Bob (2029)", with a link to the game if there is one. */
function GameLine({ game }: { game: Game }) {
  const { t } = useTranslation()
  const result = game.result === '1/2-1/2' ? '½-½' : game.result
  return (
    <div className="game-line">
      <span className="game-text" title={[game.event, new Date(game.played_at * 1000).toLocaleDateString()].filter(Boolean).join(' · ')}>
        {player(game.white, game.white_rating)} <strong>{result}</strong> {player(game.black, game.black_rating)}
      </span>
      {game.url && (
        <a href={game.url} target="_blank" rel="noreferrer" title={t('columns.openGame')}
           onClick={(e) => e.stopPropagation()} className="game-link">↗</a>
      )}
    </div>
  )
}

export default function MoveTable({ title, titleExtra, subtitle, stale, compact, prepared, moveNumber, moves, emptyText, onPlay }: Props) {
  const { t } = useTranslation()
  const total = moves.reduce((s, m) => s + m.games, 0)

  return (
    <section className={`card column ${compact ? 'compact' : ''}`}>
      <div className="column-head">
        <h3>{title}</h3>
        {titleExtra}
      </div>
      {subtitle && <p className="subtitle">{subtitle}</p>}
      {/* Fixed height, so the page never jumps when the number of moves changes */}
      <div className={`moves-wrap ${stale ? 'stale' : ''}`}>
        {moves.length === 0 ? (
          <p className="muted empty">{emptyText}</p>
        ) : (
          <table className="moves">
            <thead>
              <tr>
                <th>{t('columns.move')}</th>
                <th className="num">{t('columns.games')}</th>
                <th>{t('columns.result')}</th>
              </tr>
            </thead>
            <tbody>
              {moves.map((m) => {
                const w = pct(m.white, m.games), d = pct(m.draws, m.games), b = 100 - w - d
                return (
                  <tr key={m.san} onClick={() => onPlay(m.san)}
                      title={m.lastPlayed ? t('columns.lastPlayed', { date: new Date(m.lastPlayed * 1000).toLocaleDateString() }) : undefined}>
                    <td className="san">
                      <span className="movenum">{moveNumber}</span>{m.san}
                      {prepared && (prepared.has(m.san)
                        ? <span className="rep-mark ok" title={t('rep.inRep')}>✓</span>
                        : <span className="rep-mark gap" title={t('rep.notInRep')}>!</span>)}
                    </td>
                    <td className="num">
                      {m.games} <span className="muted">({pct(m.games, total)}%)</span>
                    </td>
                    <td>
                      {m.games === 1 ? <GameLine game={m.game} /> : (
                        <div className="bar">
                          <span className="w" style={{ width: `${w}%` }}>{w >= 12 ? `${w}%` : ''}</span>
                          <span className="d" style={{ width: `${d}%` }}>{d >= 12 ? `${d}%` : ''}</span>
                          <span className="b" style={{ width: `${b}%` }}>{b >= 12 ? `${b}%` : ''}</span>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
