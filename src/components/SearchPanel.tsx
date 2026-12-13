import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { streamGames, type Period, type Progress, type Site } from '../lib/api'
import type { Color, Game, Speed } from '../lib/types'

interface Props {
  /** A new opponent: clear the old games. */
  onStart: (username: string | null) => void
  /** More games arrived while loading. */
  onGames: (games: Game[]) => void
  opponentColor: Color
  onColorChange: (c: Color) => void
  speeds: Set<Speed>
  onToggleSpeed: (s: Speed) => void
  /** Games that pass the filters, once something is loaded. */
  matching: number | null
  /** Games still being processed in the background. */
  pending: number
}

export const SPEEDS: Speed[] = ['bullet', 'blitz', 'rapid', 'classical', 'correspondence']

interface ColorLoad {
  progress: Progress | null
  status: { kind: 'ok' | 'error'; text: string } | null
}
const IDLE: ColorLoad = { progress: null, status: null }

const today = () => new Date().toISOString().slice(0, 10)
const yearAgo = () => new Date(Date.now() - 365 * 86400e3).toISOString().slice(0, 10)

export default function SearchPanel({ onStart, onGames, opponentColor, onColorChange, speeds, onToggleSpeed, matching, pending }: Props) {
  const { t } = useTranslation()
  const [site, setSite] = useState<Site>('lichess')
  const [username, setUsername] = useState('')
  const [period, setPeriod] = useState<Period>('year')
  const [since, setSince] = useState(yearAgo())
  // Each colour loads separately: the chosen colour first, the other one in the background.
  const [loads, setLoads] = useState<Record<Color, ColorLoad>>({ white: IDLE, black: IDLE })
  const abort = useRef<AbortController | null>(null)

  const update = (c: Color, patch: Partial<ColorLoad>) =>
    setLoads((prev) => ({ ...prev, [c]: { ...prev[c], ...patch } }))

  async function load(e: React.FormEvent) {
    e.preventDefault()
    const name = username.trim()
    if (!name || speeds.size === 0) return
    abort.current?.abort()
    const controller = (abort.current = new AbortController())
    onStart(name)
    setLoads({ white: IDLE, black: IDLE })
    const chosen = SPEEDS.filter((sp) => speeds.has(sp))
    const order: Color[] = opponentColor === 'white' ? ['white', 'black'] : ['black', 'white']

    for (const c of order) {
      if (controller.signal.aborted) {
        update(c, { progress: null, status: { kind: 'ok', text: t('search.cancelled') } })
        continue
      }
      update(c, { progress: { loaded: 0, percent: 0 }, status: null })
      let total = 0
      try {
        const { capped } = await streamGames(site, name, period, since, chosen, c, (games, p) => {
          total = p.loaded
          onGames(games)
          update(c, { progress: p })
        }, controller.signal)
        update(c, { progress: null, status: { kind: 'ok', text: t(capped ? 'search.capped' : 'search.loaded', { count: total, username: name, color: t(`filters.${c}`) }) } })
      } catch (err) {
        const aborted = (err as Error).name === 'AbortError'
        update(c, {
          progress: null,
          status: aborted
            ? { kind: 'ok', text: t('search.cancelled') }
            : { kind: 'error', text: t('errors.generic', { message: (err as Error).message }) },
        })
        if (aborted) controller.abort()
      }
    }
  }

  // Only the colour on screen shows its progress; the other one loads quietly.
  const { progress, status } = loads[opponentColor]
  const loading = progress !== null

  return (
    <section className="card">
      <h3>{t('search.title')}</h3>
      <form onSubmit={load} className="form">
        <select value={site} onChange={(e) => setSite(e.target.value as Site)} aria-label={t('search.site')}>
          <option value="lichess">Lichess</option>
          <option value="chesscom">Chess.com</option>
        </select>
        <input value={username} onChange={(e) => setUsername(e.target.value)}
               placeholder={t('search.usernamePlaceholder')} aria-label={t('search.username')} />
        <div className="inline-field">
          <span>{t('search.opponentPlays')}</span>
          <div className="segmented">
            {(['white', 'black'] as Color[]).map((c) => (
              <button type="button" key={c} className={opponentColor === c ? 'active' : ''} onClick={() => onColorChange(c)}>
                {t(`filters.${c}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="filter">
          <span>{t('filters.speeds')}</span>
          <div className="chips">
            {SPEEDS.map((sp) => (
              <label key={sp} className={`chip ${speeds.has(sp) ? 'on' : ''}`}>
                <input type="checkbox" checked={speeds.has(sp)} onChange={() => onToggleSpeed(sp)} />
                {t(`speed.${sp}`)}
              </label>
            ))}
          </div>
        </div>
        <label>
          {t('search.period')}
          <select value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            <option value="all">{t('search.all')}</option>
            <option value="year">{t('search.year')}</option>
            <option value="months3">{t('search.months3')}</option>
            <option value="custom">{t('search.custom')}</option>
          </select>
        </label>
        {period === 'custom' && (
          <label>
            {t('search.since')}
            <input type="date" value={since} max={today()} onChange={(e) => setSince(e.target.value)} />
          </label>
        )}
        {loading ? (
          <button type="button" className="secondary" onClick={() => abort.current?.abort()}>{t('search.cancel')}</button>
        ) : (
          <button type="submit" disabled={speeds.size === 0}>{t('search.load')}</button>
        )}
      </form>

      {loading && (
        <div className="progress" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-track"><div className="progress-fill" style={{ width: `${progress.percent}%` }} /></div>
          <span className="muted">{t('search.progress', { count: progress.loaded, percent: progress.percent, color: t(`filters.${opponentColor}`).toLowerCase() })}</span>
        </div>
      )}
      {status && <p className={`status ${status.kind}`}>{status.text}</p>}
      {matching !== null && (
        <p className="muted matching">
          {t('filters.matching', { count: matching })}
          {pending > 0 && ` · ${t('filters.processing', { count: pending })}`}
        </p>
      )}
    </section>
  )
}
