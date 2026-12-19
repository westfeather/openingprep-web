import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { findAccount, type FindResult, type FoundAccount } from '../lib/api'
import { track } from '../lib/analytics'

interface Props {
  /** Load this account as the opponent. */
  onUse: (site: 'lichess' | 'chesscom', username: string) => void
}

const CODES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ')

/** All countries as [code, English name], sorted by name. */
const COUNTRIES: [string, string][] = (() => {
  let names: Intl.DisplayNames | null = null
  try { names = new Intl.DisplayNames(['en'], { type: 'region' }) } catch { /* very old browser */ }
  return CODES.map((c): [string, string] => [c, names?.of(c) ?? c]).sort((a, b) => a[1].localeCompare(b[1]))
})()

/** Typed text -> country code ("netherlands", "NL", "Netherlands" all give NL). */
function countryCode(text: string): string | null {
  const q = text.trim().toLowerCase()
  if (!q) return ''
  const hit = COUNTRIES.find(([c, n]) => n.toLowerCase() === q || c.toLowerCase() === q)
  return hit ? hit[0] : null
}

/** Finds someone's online account from their real name. */
export default function FindAccount({ onUse }: Props) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [countryText, setCountryText] = useState('')
  const country = countryCode(countryText) ?? ''
  const unknownCountry = countryCode(countryText) === null
  const [rating, setRating] = useState('')
  const [step, setStep] = useState<string | null>(null)
  const [result, setResult] = useState<FindResult | null>(null)
  /** Best guesses so far, shown while the search goes on */
  const [partial, setPartial] = useState<FoundAccount[]>([])
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)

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
            {/* Type to get suggestions, or open the list (sorted A–Z) */}
            <input list="find-countries" value={countryText} onChange={(e) => setCountryText(e.target.value)}
                   placeholder={t('find.anyCountry')} autoComplete="off" aria-invalid={unknownCountry} />
            <datalist id="find-countries">
              {COUNTRIES.map(([c, n]) => <option key={c} value={n} />)}
            </datalist>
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

      {unknownCountry && <p className="muted small">{t('find.unknownCountry')}</p>}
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
