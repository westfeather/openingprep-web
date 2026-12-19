import { useTranslation } from 'react-i18next'
import type { Repertoire, RepertoireMove } from '../lib/repertoire'
import type { Color } from '../lib/types'

interface Props {
  moveNumber: string
  moves: RepertoireMove[]
  repertoires: Repertoire[]
  /** Switch all repertoires of one colour on or off. */
  onToggleSide: (side: Color, on: boolean) => void
  onPlay: (san: string) => void
  onManage: () => void
  /** Shown to the right of the title, e.g. the arrows button. */
  titleExtra?: React.ReactNode
}

/** Third column: what your own repertoire says in this position. */
export default function RepertoireTable({ moveNumber, moves, repertoires, onToggleSide, onPlay, onManage, titleExtra }: Props) {
  const total = repertoires.length
  const { t } = useTranslation()
  const yours = moves.some((m) => m.yours)
  return (
    <section className="card column">
      <div className="column-head">
        <h3>{t('columns.repertoire')}</h3>
        {titleExtra}
      </div>
      <div className="rep-sides">
        {total === 0 && <span className="muted small">{t('rep.none')}</span>}
        {(['white', 'black'] as Color[]).map((c) => {
          const reps = repertoires.filter((r) => r.side === c)
          if (reps.length === 0) return null
          const on = reps.some((r) => r.enabled)
          return (
            <button key={c} type="button" role="switch" aria-checked={on} className={`side-toggle ${on ? 'on' : ''}`}
                    onClick={() => onToggleSide(c, !on)} title={t(on ? 'rep.sideOnHint' : 'rep.sideOffHint')}>
              <span className={`side-dot ${c}`} aria-hidden /> {t(`filters.${c}`)}
            </button>
          )
        })}
        <button className="link-button" onClick={onManage}>{t('rep.manage')}</button>
      </div>
      <div className="moves-wrap">
        {moves.length === 0 ? (
          <p className="muted empty">{total === 0 ? t('rep.emptyNone') : t('rep.outOfBook')}</p>
        ) : (
          <table className="moves">
            <thead>
              <tr>
                <th>{t('columns.move')}</th>
                <th>{yours ? t('rep.yourMove') : t('rep.prepared')}</th>
              </tr>
            </thead>
            <tbody>
              {moves.map((m) => (
                <tr key={m.san} onClick={() => onPlay(m.san)}>
                  <td className="san"><span className="movenum">{moveNumber}</span>{m.san}</td>
                  <td className="rep-info" title={[m.from.join(', '), ...m.comments].join('\n')}>
                    <span className="rep-chip">{m.from.join(', ')}</span>
                    {m.comments.length > 0 && <span className="rep-comment">{m.comments.join(' · ')}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
