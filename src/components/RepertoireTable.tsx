import { useTranslation } from 'react-i18next'
import type { RepertoireMove } from '../lib/repertoire'

interface Props {
  moveNumber: string
  moves: RepertoireMove[]
  active: number
  total: number
  onPlay: (san: string) => void
  onManage: () => void
  /** Shown to the right of the title, e.g. the arrows button. */
  titleExtra?: React.ReactNode
}

/** Third column: what your own repertoire says in this position. */
export default function RepertoireTable({ moveNumber, moves, active, total, onPlay, onManage, titleExtra }: Props) {
  const { t } = useTranslation()
  const yours = moves.some((m) => m.yours)
  return (
    <section className="card column">
      <div className="column-head">
        <h3>{t('columns.repertoire')}</h3>
        {titleExtra}
      </div>
      <p className="subtitle">
        {total === 0 ? t('rep.none') : t('rep.active', { active, total })}{' · '}
        <button className="link-button" onClick={onManage}>{t('rep.manage')}</button>
      </p>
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
