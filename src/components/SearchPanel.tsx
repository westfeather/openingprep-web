import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import FindAccount from './FindAccount'
import { track } from '../lib/analytics'
import { searchMastersPlayers, streamGames, type MastersPlayer, type Period, type Progress, type Site } from '../lib/api'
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
  const [site, setSite] = useState<Site>('chesscom')
  /** Load games, or find an account from a real name */
  const [mode, setMode] = useState<'load' | 'find'>('load')
  const [username, setUsername] = useState('')
  // Masters database: search by real name, pick a player from the suggestions
  const [picked, setPicked] = useState<MastersPlayer | null>(null)
  const [suggestions, setSuggestions] = useState<MastersPlayer[] | null>(null)
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const [pickError, setPickError] = useState(false)
  /** Message right under the name field: empty name, or an account that doesn't exist */
  const [nameError, setNameError] = useState<string | null>(null)
  const [period, setPeriod] = useState<Period>('year')
  const [since, setSince] = useState(yearAgo())
  // Each colour loads separately: the chosen colour first, the other one in the background.
  const [loads, setLoads] = useState<Record<Color, ColorLoad>>({ white: IDLE, black: IDLE })
  const abort = useRef<AbortController | null>(null)

  const masters = site === 'masters'

  useEffect(() => {
    const q = username.trim()
    if (!masters || q.length < 2 || picked?.name === username) {
      setSuggestions(null)
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchMastersPlayers(q, controller.signal)
        .then((list) => { setSuggestions(list); setHighlight(list.length ? 0 : -1) })
        .catch(() => {})
    }, 200)
    return () => { clearTimeout(timer); controller.abort() }
  }, [masters, username, picked])

  function chooseSite(s: Site) {
    if (s === site) return
    setSite(s)
    setUsername('')
    setPicked(null)
    setPickError(false)
    // OTB games are few compared to online ones: look at all of them by default
    if (s === 'masters') setPeriod('all')
  }

  function pick(p: MastersPlayer) {
    setPicked(p)
    setUsername(p.name)
    setOpen(false)
    setPickError(false)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const list = suggestions ?? []
    if (!masters || !open || !list.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setHighlight((h) => Math.min(list.length - 1, h + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlight((h) => Math.max(0, h - 1)) }
    else if (e.key === 'Enter' && highlight >= 0) { e.preventDefault(); pick(list[highlight]) }
    else if (e.key === 'Escape') setOpen(false)
  }

  const year = (ts: number | null) => (ts ? new Date(ts * 1000).getUTCFullYear() : '')

  const update = (c: Color, patch: Partial<ColorLoad>) =>
    setLoads((prev) => ({ ...prev, [c]: { ...prev[c], ...patch } }))

  async function load(e: React.FormEvent) {
    e.preventDefault()
    const name = username.trim()
    if (!name) {
      setNameError(t(masters ? 'search.enterPlayer' : 'search.enterUsername'))
      return
    }
    if (!masters && speeds.size === 0) return
    if (masters && picked?.name !== username) {
      setPickError(true)
      setOpen(true)
      return
    }
    setOpen(false)
    setNameError(null)
    const id = masters ? picked!.key : name
    abort.current?.abort()
    const controller = (abort.current = new AbortController())
    onStart(name)
    setLoads({ white: IDLE, black: IDLE })
    const chosen = SPEEDS.filter((sp) => speeds.has(sp))
    track('load_games', { site, period, color: opponentColor, speeds: chosen.join(',') })
    const order: Color[] = opponentColor === 'white' ? ['white', 'black'] : ['black', 'white']

    for (const c of order) {
      if (controller.signal.aborted) {
        update(c, { progress: null, status: { kind: 'ok', text: t('search.cancelled') } })
        continue
      }
      update(c, { progress: { loaded: 0, percent: 0 }, status: null })
      let total = 0
      try {
        const { capped } = await streamGames(site, id, period, since, chosen, c, (games, p) => {
          total = p.loaded
          onGames(games)
          update(c, { progress: p })
        }, controller.signal)
        update(c, { progress: null, status: { kind: 'ok', text: t(capped ? 'search.capped' : 'search.loaded', { count: total, username: name, color: t(`filters.${c}`) }) } })
      } catch (err) {
        const aborted = (err as Error).name === 'AbortError'
        // An account that doesn't exist: say so at the name field, and stop (the other colour would fail too)
        if (!aborted && /not found/i.test((err as Error).message)) {
          setNameError(t('search.invalidUsername'))
          update(c, { progress: null, status: null })
          controller.abort()
          return
        }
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
      <div className="tabs search-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'load'} className={mode === 'load' ? 'active' : ''} onClick={() => setMode('load')}>
          {t('search.title')}
        </button>
        <button type="button" role="tab" aria-selected={mode === 'find'} className={mode === 'find' ? 'active' : ''} onClick={() => setMode('find')}>
          {t('find.tab')} <span className="beta-badge">{t('find.beta')}</span>
        </button>
      </div>
      {mode === 'find' ? (
        <FindAccount onUse={(s, u) => { setSite(s); setUsername(u); setPicked(null); setPickError(false); setMode('load') }} />
      ) : (
      <>
      <form onSubmit={load} className="form">
        <div className="segmented sites" role="radiogroup" aria-label={t('search.site')}>
          {(['chesscom', 'lichess', 'masters'] as Site[]).map((s) => (
            <button type="button" key={s} role="radio" aria-checked={site === s}
                    className={site === s ? 'active' : ''} onClick={() => chooseSite(s)}>
              {t(`search.sites.${s}`)}
            </button>
          ))}
        </div>
        <div className="search-box">
          <input value={username}
                 onChange={(e) => { setUsername(e.target.value); setOpen(true); setPickError(false); setNameError(null) }}
                 aria-invalid={nameError !== null}
                 onFocus={() => setOpen(true)}
                 onBlur={() => setTimeout(() => setOpen(false), 150)}
                 onKeyDown={onKeyDown}
                 placeholder={t(masters ? 'search.namePlaceholder' : 'search.usernamePlaceholder')}
                 aria-label={t('search.username')} autoComplete="off" spellCheck={false} />
          {masters && open && suggestions && (
            <ul className="suggestions" role="listbox">
              {suggestions.length === 0 && <li className="muted hint">{t('search.noPlayers')}</li>}
              {suggestions.map((p, i) => (
                <li key={p.key} role="option" aria-selected={i === highlight} className={i === highlight ? 'active' : ''}
                    onMouseDown={(e) => { e.preventDefault(); pick(p) }} onMouseEnter={() => setHighlight(i)}>
                  <span className="s-name">{p.name}</span>
                  <span className="s-detail muted">
                    {t('search.playerGames', { count: p.games })}
                    {p.first_played ? ` · ${year(p.first_played)}–${year(p.last_played)}` : ''}
                    {p.max_elo ? ` · max ${p.max_elo}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {pickError && <p className="status error">{t('search.pickPlayer')}</p>}
        {nameError && <p className="field-error" role="alert">{nameError}</p>}
        {!masters && (
          <p className="muted small find-link">
            {t('find.linkText')}{' '}
            <button type="button" className="link-button" onClick={() => setMode('find')}>{t('find.linkAction')}</button>
          </p>
        )}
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
        {masters ? (
          <p className="muted small">{t('search.otbOnly')}</p>
        ) : (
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
        )}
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
          <button type="submit" disabled={!masters && speeds.size === 0}>{t('search.load')}</button>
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
      </>
      )}
    </section>
  )
}
