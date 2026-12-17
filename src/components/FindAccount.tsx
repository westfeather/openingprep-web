import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { findAccount, type FindResult, type FoundAccount } from '../lib/api'
import { track } from '../lib/analytics'

interface Props {
  /** Load this account as the opponent. */
  onUse: (site: 'lichess' | 'chesscom', username: string) => void
}

const COUNTRIES = ['NL', 'BE', 'DE', 'FR', 'GB', 'US', 'ES', 'IT', 'PL', 'NO', 'SE', 'DK', 'CH', 'AT', 'IN', 'RU', 'UA']

/** Finds someone's online account from their real name. */
export default function FindAccount({ onUse }: Props) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [country, setCountry] = useState('')
  const [rating, setRating] = useState('')
  const [step, setStep] = useState<string | null>(null)
  const [result, setResult] = useState<FindResult | null>(null)
  /** Best guesses so far, shown while the search goes on */
  const [partial, setPartial] = useState<FoundAccount[]>([])
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const regionName = (code: string) => {
    try {
      return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code
    } catch {
      return code
    }
  }

  async function search(e: React.FormEvent) {
    e.preventDefault()
    if (name.trim().length < 3) return
    abort.current?.abort()
    const controller = (abort.current = new AbortController())
    setResult(null)
    setPartial([])
    setError(null)
    setStep(t('find.starting'))
    track('find_account', { country: country || 'any', rating: rating ? 'yes' : 'no' })
    try {
      const r = await findAccount(name.trim(), country, rating, setStep, setPartial, controller.signal)
      setResult(r)
      track('find_account_result', { found: r.candidates.length })
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError((err as Error).message)
    } finally {
      setStep(null)
    }
  }

  const searching = step !== null

  return (
    <div className="find">
      <p className="find-beta"><span className="beta-badge">{t('find.beta')}</span> {t('find.betaNote')}</p>
      <p className="muted small">{t('find.intro')}</p>
      <form onSubmit={search} className="form">
        <label>
          {t('find.name')}
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('find.namePlaceholder')} autoComplete="off" />
        </label>
        <div className="row">
          <label style={{ flex: 1 }}>
            {t('find.country')}
            <select value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="">{t('find.anyCountry')}</option>
              {COUNTRIES.map((c) => <option key={c} value={c}>{regionName(c)}</option>)}
            </select>
          </label>
          <label style={{ flex: 1 }}>
            {t('find.rating')}
            <input type="number" inputMode="numeric" min={100} max={3000} value={rating}
                   onChange={(e) => setRating(e.target.value)} placeholder={t('find.ratingPlaceholder')} />
          </label>
        </div>
        {searching ? (
          <button type="button" className="secondary" onClick={() => abort.current?.abort()}>{t('find.stop')}</button>
        ) : (
          <button type="submit" disabled={name.trim().length < 3}>{t('find.search')}</button>
        )}
      </form>

      {searching && <p className="muted small find-step"><span className="spinner" aria-hidden />{step}</p>}
      {error && <p className="status error">{error}</p>}

      {(result || partial.length > 0) && (
        <div className="find-results">
          {result?.fide && (
            <p className="muted small">
              {t('find.fide', { name: result.fide.name, fed: result.fide.federation, rating: result.fide.standard ?? '–' })}
            </p>
          )}
          {result && result.candidates.length === 0 ? (
            <p className="muted">{t('find.none')}</p>
          ) : (
            (result?.candidates ?? partial).map((c: FoundAccount) => (
              <div key={`${c.site}:${c.username}`} className="find-card">
                <div className="find-card-head">
                  <span className={`site-badge ${c.site}`}>{c.site === 'lichess' ? 'Lichess' : 'Chess.com'}</span>
                  <a href={c.url} target="_blank" rel="noreferrer" className="find-user">
                    {c.title && <span className="find-title">{c.title}</span>}{c.username}
                  </a>
                  <span className={`find-score ${c.score >= 70 ? 'high' : c.score >= 50 ? 'mid' : 'low'}`}>{c.score}%</span>
                </div>
                <ul className="find-reasons">
                  {c.reasons.map((r) => <li key={r}>{r}</li>)}
                </ul>
                <button type="button" className="find-use" onClick={() => { track('find_account_use', { site: c.site }); onUse(c.site, c.username) }}>
                  {t('find.use')}
                </button>
              </div>
            ))
          )}
          {result ? (
            <p className="muted small">{result.web ? t('find.note') : t('find.noteNoWeb')}</p>
          ) : (
            <p className="muted small">{t('find.soFar')}</p>
          )}
        </div>
      )}
    </div>
  )
}
